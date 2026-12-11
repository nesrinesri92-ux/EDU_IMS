import { Router } from "express";
import { z } from "zod";
import {
  AssetStatus,
  MaintenanceCategory,
  MaintenanceStatus,
  MovementType,
  Role,
} from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";

const router = Router();
router.use(requireAuth);
router.use((req, _res, next) => {
  if (req.user!.role === Role.SUPPLIER) {
    return next(new AppError(403, "Suppliers cannot access internal maintenance records."));
  }
  next();
});

router.get("/", async (req, res, next) => {
  try {
    const statusParam = typeof req.query.status === "string" ? req.query.status : "";
    const catParam = typeof req.query.category === "string" ? req.query.category : "";

    const records = await prisma.maintenanceRecord.findMany({
      where: {
        ...(Object.values(MaintenanceStatus).includes(statusParam as MaintenanceStatus)
          ? { status: statusParam as MaintenanceStatus }
          : {}),
        ...(Object.values(MaintenanceCategory).includes(catParam as MaintenanceCategory)
          ? { category: catParam as MaintenanceCategory }
          : {}),
      },
      orderBy: [{ serviceDate: "desc" }, { createdAt: "desc" }],
      include: {
        item: { select: { id: true, sku: true, name: true, imageUrl: true } },
        asset: { select: { id: true, assetTag: true, serialNumber: true, status: true } },
        loggedBy: { select: { id: true, username: true, fullName: true, avatarUrl: true } },
      },
    });

    res.json({
      records: records.map((r) => ({ ...r, cost: Number(r.cost) })),
    });
  } catch (err) {
    next(err);
  }
});

// Maintenance intake schema including responsible person and intake date
const createMaintenanceSchema = z.object({
  category: z.enum(["SERVICE_CARE", "GARAGE_MAINTENANCE", "REPAIR", "INSPECTION"]),
  itemId: z.string().nullable().optional(),
  assetId: z.string().nullable().optional(),
  vehicleOrUnitLabel: z.string().trim().max(120).optional(),
  odometerOrHours: z.string().trim().max(60).optional(),
  responsiblePersonName: z.string().trim().max(120).optional(),
  intakeDate: z.string().optional(),
  issueDescription: z.string().trim().min(3, "Description is required").max(400),
  actionTaken: z.string().trim().max(400).optional(),
  cost: z.coerce.number().min(0).default(0),
  performedByName: z.string().trim().max(100).optional(),
  serviceDate: z.string().optional(),
  nextServiceDate: z.string().optional(),
  setAssetMaintenance: z.boolean().default(false),
});

router.post(
  "/",
  requireRoles(Role.ADMIN, Role.STORE_KEEPER, Role.PROCUREMENT),
  async (req, res, next) => {
    try {
      const input = createMaintenanceSchema.parse(req.body);
      if (!input.itemId && !input.assetId && !input.vehicleOrUnitLabel) {
        throw new AppError(400, "Select an Item/Asset or enter a Garage Vehicle / Unit label.");
      }

      const created = await prisma.$transaction(async (tx) => {
        let resolvedItemId = input.itemId || null;

        if (input.assetId) {
          const asset = await tx.asset.findUnique({ where: { id: input.assetId } });
          if (!asset) throw new AppError(404, "Linked asset not found.");
          resolvedItemId = asset.itemId;

          if (input.setAssetMaintenance && asset.status === AssetStatus.AVAILABLE) {
            await tx.asset.update({
              where: { id: asset.id },
              data: { status: AssetStatus.MAINTENANCE },
            });
            const updatedItem = await tx.item.update({
              where: { id: asset.itemId },
              data: { currentStock: { decrement: 1 } },
            });
            await tx.stockMovement.create({
              data: {
                itemId: asset.itemId,
                assetId: asset.id,
                type: MovementType.ADJUST,
                quantityDelta: -1,
                balanceAfter: updatedItem.currentStock,
                reason: `Sent to ${input.category}: ${input.issueDescription}`,
                performedById: req.user!.id,
              },
            });
          }
        }

        const count = await tx.maintenanceRecord.count();
        const recordNumber = `MNT-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;

        // Default new maintenance records to RECEIVED status with intake metadata
        return tx.maintenanceRecord.create({
          data: {
            recordNumber,
            category: input.category as MaintenanceCategory,
            status: MaintenanceStatus.RECEIVED,
            itemId: resolvedItemId,
            assetId: input.assetId || null,
            vehicleOrUnitLabel: input.vehicleOrUnitLabel || null,
            odometerOrHours: input.odometerOrHours || null,
            responsiblePersonName: input.responsiblePersonName || null,
            intakeDate: input.intakeDate ? new Date(input.intakeDate) : new Date(),
            issueDescription: input.issueDescription,
            actionTaken: input.actionTaken || null,
            cost: input.cost.toFixed(2),
            performedByName: input.performedByName || null,
            serviceDate: input.serviceDate ? new Date(input.serviceDate) : new Date(),
            nextServiceDate: input.nextServiceDate ? new Date(input.nextServiceDate) : null,
            loggedById: req.user!.id,
          },
        });
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "MAINTENANCE_LOGGED",
        entityType: "MaintenanceRecord",
        entityId: created.id,
        details: { recordNumber: created.recordNumber, category: created.category },
      });

      res.status(201).json({ record: { ...created, cost: Number(created.cost) } });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  "/:id",
  requireRoles(Role.ADMIN, Role.STORE_KEEPER, Role.PROCUREMENT),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      // Support RECEIVED -> IN_REPAIR -> FIXED -> RETURNED status transitions and return details
      const input = z
        .object({
          status: z.enum(["RECEIVED", "IN_REPAIR", "FIXED", "RETURNED", "CANCELLED"]).optional(),
          returnedToName: z.string().trim().max(120).optional(),
          actionTaken: z.string().trim().max(400).optional(),
          cost: z.coerce.number().min(0).optional(),
          nextServiceDate: z.string().nullable().optional(),
          restoreAssetAvailable: z.boolean().default(false),
        })
        .parse(req.body);

      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.maintenanceRecord.findUnique({ where: { id } });
        if (!existing) throw new AppError(404, "Maintenance record not found.");

        // Stamp return date and recipient when transitioning to RETURNED
        const isReturning = input.status === "RETURNED";
        const resolvedReturnedToName = isReturning
          ? input.returnedToName || existing.responsiblePersonName || "Responsible Staff"
          : undefined;

        const record = await tx.maintenanceRecord.update({
          where: { id },
          data: {
            ...(input.status !== undefined ? { status: input.status as MaintenanceStatus } : {}),
            ...(isReturning
              ? {
                  returnedAt: new Date(),
                  returnedToName: resolvedReturnedToName,
                }
              : {}),
            ...(input.actionTaken !== undefined ? { actionTaken: input.actionTaken } : {}),
            ...(input.cost !== undefined ? { cost: input.cost.toFixed(2) } : {}),
            ...(input.nextServiceDate !== undefined
              ? { nextServiceDate: input.nextServiceDate ? new Date(input.nextServiceDate) : null }
              : {}),
          },
        });

        if (
          input.restoreAssetAvailable &&
          (input.status === "FIXED" || input.status === "RETURNED") &&
          existing.assetId
        ) {
          const asset = await tx.asset.findUnique({ where: { id: existing.assetId } });
          if (asset && asset.status === AssetStatus.MAINTENANCE) {
            await tx.asset.update({
              where: { id: asset.id },
              data: { status: AssetStatus.AVAILABLE },
            });
            const updatedItem = await tx.item.update({
              where: { id: asset.itemId },
              data: { currentStock: { increment: 1 } },
            });
            await tx.stockMovement.create({
              data: {
                itemId: asset.itemId,
                assetId: asset.id,
                type: MovementType.ADJUST,
                quantityDelta: 1,
                balanceAfter: updatedItem.currentStock,
                reason: `Completed ${existing.recordNumber} -> Asset restored AVAILABLE`,
                performedById: req.user!.id,
              },
            });
          }
        }

        return record;
      });

      res.json({ record: { ...updated, cost: Number(updated.cost) } });
    } catch (err) {
      next(err);
    }
  }
);

export default router;