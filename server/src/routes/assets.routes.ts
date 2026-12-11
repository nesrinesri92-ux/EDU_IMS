import { Router } from "express";
import { z } from "zod";
import {
  AssetCondition,
  AssetStatus,
  ItemType,
  MovementType,
  Role,
} from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";

const router = Router();
router.use(requireAuth);
router.use(
  requireRoles(
    Role.ADMIN,
    Role.STORE_KEEPER,
    Role.STAFF,
    Role.DEPT_HEAD,
    Role.COLLEGE_APPROVER,
    Role.UNIVERSITY_APPROVER,
    Role.PROCUREMENT
  )
);

router.get("/", async (req, res, next) => {
  try {
    const itemId = typeof req.query.itemId === "string" ? req.query.itemId : undefined;
    const status = typeof req.query.status === "string" ? (req.query.status as AssetStatus) : undefined;

    const assets = await prisma.asset.findMany({
      where: {
        ...(itemId ? { itemId } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { assetTag: "asc" },
      include: {
        item: { select: { id: true, sku: true, name: true } },
        currentHolder: { select: { id: true, username: true, fullName: true } },
      },
    });
    res.json({ assets });
  } catch (err) {
    next(err);
  }
});

const createAssetSchema = z.object({
  itemId: z.string().min(1),
  assetTag: z.string().trim().min(2).max(50).transform((v) => v.toUpperCase()),
  serialNumber: z.string().trim().min(2).max(80),
  condition: z.nativeEnum(AssetCondition).default(AssetCondition.NEW),
  notes: z.string().trim().max(250).optional(),
});

router.post("/", requireRoles(Role.ADMIN, Role.STORE_KEEPER), async (req, res, next) => {
  try {
    const input = createAssetSchema.parse(req.body);

    const created = await prisma.$transaction(async (tx) => {
      const item = await tx.item.findUnique({ where: { id: input.itemId } });
      if (!item) throw new AppError(404, "Parent item not found");
      if (item.type !== ItemType.ASSET) {
        throw new AppError(400, "Serial numbers can only be registered for ASSET items.");
      }

      const asset = await tx.asset.create({
        data: {
          itemId: item.id,
          assetTag: input.assetTag,
          serialNumber: input.serialNumber,
          condition: input.condition,
          status: AssetStatus.AVAILABLE,
          notes: input.notes || null,
          purchasedAt: new Date(),
        },
      });

      const updatedItem = await tx.item.update({
        where: { id: item.id },
        data: { currentStock: { increment: 1 } },
      });

      await tx.stockMovement.create({
        data: {
          itemId: item.id,
          assetId: asset.id,
          type: MovementType.IN,
          quantityDelta: 1,
          balanceAfter: updatedItem.currentStock,
          reason: `Registered asset ${asset.assetTag} (S/N: ${asset.serialNumber})`,
          performedById: req.user!.id,
        },
      });

      return asset;
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "ASSET_REGISTERED",
      entityType: "Asset",
      entityId: created.id,
      details: { assetTag: created.assetTag, serialNumber: created.serialNumber },
    });

    res.status(201).json({ asset: created });
  } catch (err) {
    next(err);
  }
});

const updateAssetSchema = z.object({
  condition: z.nativeEnum(AssetCondition).optional(),
  status: z.enum(["AVAILABLE", "MAINTENANCE", "RETIRED"]).optional(),
  notes: z.string().trim().max(250).nullable().optional(),
});

router.patch("/:id", requireRoles(Role.ADMIN, Role.STORE_KEEPER), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const input = updateAssetSchema.parse(req.body);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.asset.findUnique({ where: { id } });
      if (!existing) throw new AppError(404, "Asset not found");

      if (existing.status === AssetStatus.ISSUED && input.status) {
        throw new AppError(400, "Cannot change status while asset is ISSUED. Return it first.");
      }

      const nextStatus = input.status ? (input.status as AssetStatus) : existing.status;
      const wasAvailable = existing.status === AssetStatus.AVAILABLE;
      const nowAvailable = nextStatus === AssetStatus.AVAILABLE;

    const asset = await tx.asset.update({
     where: { id },
     data: {
       ...(input.condition !== undefined ? { condition: input.condition } : {}),
       status: nextStatus,
       ...(input.notes !== undefined ? { notes: input.notes } : {}),
     },
   });

      // Keep Item.currentStock synchronized with AVAILABLE asset units
      if (wasAvailable !== nowAvailable) {
        const delta = nowAvailable ? 1 : -1;
        const item = await tx.item.update({
          where: { id: existing.itemId },
          data: { currentStock: { increment: delta } },
        });

        await tx.stockMovement.create({
          data: {
            itemId: existing.itemId,
            assetId: asset.id,
            type: nextStatus === AssetStatus.RETIRED ? MovementType.DAMAGE : MovementType.ADJUST,
            quantityDelta: delta,
            balanceAfter: item.currentStock,
            reason: `Asset ${asset.assetTag} status changed: ${existing.status} -> ${nextStatus}`,
            performedById: req.user!.id,
          },
        });
      }

      return asset;
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "ASSET_UPDATED",
      entityType: "Asset",
      entityId: updated.id,
      details: input as Record<string, unknown>,
    });

    res.json({ asset: updated });
  } catch (err) {
    next(err);
  }
});

export default router;