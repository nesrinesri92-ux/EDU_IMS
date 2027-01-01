import { Router } from "express";
import { z } from "zod";
import { MovementType, Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";
import type { TxClient } from "../services/stock.service.js";

const router = Router();
router.use(requireAuth);

router.use((req, _res, next) => {
  if (req.user!.role === Role.SUPPLIER) {
    return next(new AppError(403, "Suppliers cannot access internal inventory variants."));
  }
  next();
});

// GET /api/variants/:itemId — list all Size/Color variants for an item
router.get("/:itemId", async (req, res, next) => {
  try {
    const itemId = String(req.params.itemId);
    const variants = await prisma.itemVariant.findMany({
      where: { itemId },
      orderBy: [{ size: "asc" }, { color: "asc" }],
    });
    res.json({ variants });
  } catch (err) {
    next(err);
  }
});

const createVariantSchema = z.object({
  variantSku: z.string().trim().min(2).max(50).transform((v) => v.toUpperCase()),
  size: z.string().trim().max(30).default(""),
  color: z.string().trim().max(30).default(""),
  currentStock: z.coerce.number().int().min(0).default(0),
  reorderLevel: z.coerce.number().int().min(0).default(2),
});

// POST /api/variants/:itemId — create Size/Color variant & sync parent item stock
router.post("/:itemId", requireRoles(Role.STORE_KEEPER, Role.ADMIN), async (req, res, next) => {
  try {
    const itemId = String(req.params.itemId);
    const input = createVariantSchema.parse(req.body);

    const created = await prisma.$transaction(async (tx: TxClient) => {
      const item = await tx.item.findUnique({ where: { id: itemId } });
      if (!item) throw new AppError(404, "Parent item not found.");

      const variant = await tx.itemVariant.create({
        data: {
          itemId,
          variantSku: input.variantSku,
          size: input.size,
          color: input.color,
          currentStock: input.currentStock,
          reorderLevel: input.reorderLevel,
        },
      });

      const agg = await tx.itemVariant.aggregate({
        where: { itemId },
        _sum: { currentStock: true },
      });
      const totalStock = agg._sum.currentStock ?? 0;

      await tx.item.update({
        where: { id: itemId },
        data: { currentStock: totalStock },
      });

      if (input.currentStock > 0) {
        await tx.stockMovement.create({
          data: {
            itemId,
            type: MovementType.IN,
            quantityDelta: input.currentStock,
            balanceAfter: totalStock,
            reason: `Variant added: ${input.variantSku} (${input.size || "-"} / ${input.color || "-"})`,
            performedById: req.user!.id,
          },
        });
      }

      return variant;
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "ITEM_VARIANT_CREATED",
      entityType: "ItemVariant",
      entityId: created.id,
      details: { variantSku: created.variantSku, size: created.size, color: created.color },
    });

    res.status(201).json({ variant: created });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/variants/:itemId/:variantId — adjust variant stock & re-sync parent total
router.patch(
  "/:itemId/:variantId",
  requireRoles(Role.STORE_KEEPER, Role.ADMIN),
  async (req, res, next) => {
    try {
      const itemId = String(req.params.itemId);
      const variantId = String(req.params.variantId);
      const { currentStock, reorderLevel } = z
        .object({
          currentStock: z.coerce.number().int().min(0),
          reorderLevel: z.coerce.number().int().min(0).optional(),
        })
        .parse(req.body);

      const updated = await prisma.$transaction(async (tx: TxClient) => {
        const existing = await tx.itemVariant.findUnique({ where: { id: variantId } });
        if (!existing || existing.itemId !== itemId) {
          throw new AppError(404, "Variant not found.");
        }

        const delta = currentStock - existing.currentStock;
        const variant = await tx.itemVariant.update({
          where: { id: variantId },
          data: {
            currentStock,
            ...(reorderLevel !== undefined ? { reorderLevel } : {}),
          },
        });

        const agg = await tx.itemVariant.aggregate({
          where: { itemId },
          _sum: { currentStock: true },
        });
        const totalStock = agg._sum.currentStock ?? 0;

        await tx.item.update({
          where: { id: itemId },
          data: { currentStock: totalStock },
        });

        if (delta !== 0) {
          await tx.stockMovement.create({
            data: {
              itemId,
              type: MovementType.ADJUST,
              quantityDelta: delta,
              balanceAfter: totalStock,
              reason: `Variant count adjusted: ${existing.variantSku} (${existing.currentStock} -> ${currentStock})`,
              performedById: req.user!.id,
            },
          });
        }

        return variant;
      });

      res.json({ variant: updated });
    } catch (err) {
      next(err);
    }
  }
);

export default router;