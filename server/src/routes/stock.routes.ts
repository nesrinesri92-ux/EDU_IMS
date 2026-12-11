import { Router } from "express";
import { z } from "zod";
import { AssetCondition, MovementType, Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";
import {
  issueAssetUnit,
  recordManualConsumableMovement,
  returnAssetUnit,
} from "../services/stock.service.js";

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

router.get("/movements", async (req, res, next) => {
  try {
    const itemId = typeof req.query.itemId === "string" ? req.query.itemId : undefined;
    const type = typeof req.query.type === "string" ? (req.query.type as MovementType) : undefined;

    const movements = await prisma.stockMovement.findMany({
      where: {
        ...(itemId ? { itemId } : {}),
        ...(type ? { type } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 150,
      include: {
        item: { select: { id: true, sku: true, name: true, unit: true, type: true } },
        asset: { select: { id: true, assetTag: true, serialNumber: true } },
        performedBy: { select: { id: true, username: true, fullName: true } },
        request: { select: { id: true, requestNumber: true } },
        goodsReceipt: { select: { id: true, receiptNumber: true } },
      },
    });

    res.json({ movements });
  } catch (err) {
    next(err);
  }
});

const consumableMoveSchema = z.object({
  itemId: z.string().min(1),
  type: z.nativeEnum(MovementType),
  quantity: z.coerce.number().int().min(0),
  reason: z.string().trim().min(3, "Please provide a clear reason (min 3 chars)").max(250),
});

router.post(
  "/consumable",
  requireRoles(Role.ADMIN, Role.STORE_KEEPER),
  async (req, res, next) => {
    try {
      const input = consumableMoveSchema.parse(req.body);
      const result = await recordManualConsumableMovement({
        ...input,
        performedById: req.user!.id,
      });

      await recordAudit({
        actorId: req.user!.id,
        action: `STOCK_${input.type}`,
        entityType: "Item",
        entityId: input.itemId,
        details: {
          quantity: input.quantity,
          balanceAfter: result.balanceAfter,
          reason: input.reason,
        },
      });

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

const issueAssetSchema = z.object({
  assetId: z.string().min(1),
  holderId: z.string().min(1),
  reason: z.string().trim().min(3).max(250),
});

router.post(
  "/asset/issue",
  requireRoles(Role.ADMIN, Role.STORE_KEEPER),
  async (req, res, next) => {
    try {
      const input = issueAssetSchema.parse(req.body);
      const result = await prisma.$transaction((tx) =>
        issueAssetUnit(tx, { ...input, performedById: req.user!.id })
      );

      await recordAudit({
        actorId: req.user!.id,
        action: "ASSET_ISSUED",
        entityType: "Asset",
        entityId: input.assetId,
        details: { holderId: input.holderId, reason: input.reason },
      });

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

const returnAssetSchema = z.object({
  assetId: z.string().min(1),
  condition: z.nativeEnum(AssetCondition),
  reason: z.string().trim().min(3).max(250),
});

router.post(
  "/asset/return",
  requireRoles(Role.ADMIN, Role.STORE_KEEPER),
  async (req, res, next) => {
    try {
      const input = returnAssetSchema.parse(req.body);
      const result = await prisma.$transaction((tx) =>
        returnAssetUnit(tx, { ...input, performedById: req.user!.id })
      );

      await recordAudit({
        actorId: req.user!.id,
        action: "ASSET_RETURNED",
        entityType: "Asset",
        entityId: input.assetId,
        details: { condition: input.condition, reason: input.reason },
      });

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

export default router;