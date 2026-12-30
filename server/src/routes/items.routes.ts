import { Router } from "express";
import { z } from "zod";
import { ItemType, MovementType, Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";
import { normalizeOptionalImageUrl, removeStoredImageIfLocal } from "../services/upload.service.js";

const router = Router();
router.use(requireAuth);

router.use((req, _res, next) => {
  if (req.user!.role === Role.SUPPLIER) {
    return next(new AppError(403, "Suppliers cannot access internal university catalogue."));
  }
  next();
});

router.get("/", async (req, res, next) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const categoryId = typeof req.query.categoryId === "string" ? req.query.categoryId : "";
    const typeParam = typeof req.query.type === "string" ? req.query.type : "";
    const lowStockOnly = req.query.lowStockOnly === "true";
    const includeInactive = req.query.includeInactive === "true";

    const typeFilter =
      typeParam === ItemType.CONSUMABLE || typeParam === ItemType.ASSET ? typeParam : undefined;

    const items = await prisma.item.findMany({
      where: {
        ...(includeInactive ? {} : { isActive: true }),
        ...(categoryId ? { categoryId } : {}),
        ...(typeFilter ? { type: typeFilter } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { sku: { contains: search, mode: "insensitive" } },
                { storageLocation: { contains: search, mode: "insensitive" } },
                { brandOrMaterial: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: [{ name: "asc" }],
      include: {
        category: { select: { id: true, name: true } },
        _count: { select: { assets: true } },
      },
    });

    const mapped = items
      .map((item) => ({
        ...item,
        estimatedUnitCost: Number(item.estimatedUnitCost),
        isLowStock: item.currentStock <= item.reorderLevel,
      }))
      .filter((item) => (lowStockOnly ? item.isLowStock : true));

    res.json({ items: mapped });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const item = await prisma.item.findUnique({
      where: { id },
      include: {
        category: true,
        assets: {
          orderBy: { assetTag: "asc" },
          include: {
            currentHolder: {
              select: { id: true, username: true, fullName: true, avatarUrl: true },
            },
          },
        },
      },
    });

    if (!item) throw new AppError(404, "Item not found");

    res.json({
      item: {
        ...item,
        estimatedUnitCost: Number(item.estimatedUnitCost),
        isLowStock: item.currentStock <= item.reorderLevel,
      },
    });
  } catch (err) {
    next(err);
  }
});

const createItemSchema = z.object({
  sku: z.string().trim().min(2).max(40).transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).optional(),
  imageUrl: z.string().nullable().optional(),
  type: z.enum(["CONSUMABLE", "ASSET"]),
  unit: z.string().trim().min(1).max(30).default("pcs"),
  storageLocation: z.string().trim().min(2).max(100).default("Central Store"),
  reorderLevel: z.coerce.number().int().min(0).default(5),
  estimatedUnitCost: z.coerce.number().min(0).default(0),
  categoryId: z.string().min(1, "Please select a category"),
  openingStock: z.coerce.number().int().min(0).default(0),
  isApparel: z.boolean().default(false),
  sizeOptions: z.string().trim().max(150).nullable().optional(),
  color: z.string().trim().max(80).nullable().optional(),
  brandOrMaterial: z.string().trim().max(120).nullable().optional(),
  specifications: z.string().trim().max(400).nullable().optional(),
});

router.post("/", requireRoles(Role.ADMIN, Role.STORE_KEEPER), async (req, res, next) => {
  try {
    const input = createItemSchema.parse(req.body);

    if (input.type === ItemType.ASSET && input.openingStock > 0) {
      throw new AppError(
        400,
        "Assets are tracked by serial number. Create the item with 0 stock, then register individual asset units."
      );
    }

    const category = await prisma.category.findUnique({ where: { id: input.categoryId } });
    if (!category) throw new AppError(400, "Selected category does not exist.");

    const created = await prisma.$transaction(async (tx) => {
      const item = await tx.item.create({
        data: {
          sku: input.sku,
          name: input.name,
          description: input.description || null,
          imageUrl: normalizeOptionalImageUrl(input.imageUrl),
          type: input.type,
          unit: input.unit,
          storageLocation: input.storageLocation,
          reorderLevel: input.reorderLevel,
          estimatedUnitCost: input.estimatedUnitCost.toFixed(2),
          categoryId: input.categoryId,
          currentStock: input.openingStock,
          isApparel: input.isApparel,
          sizeOptions: input.sizeOptions || null,
          color: input.color || null,
          brandOrMaterial: input.brandOrMaterial || null,
          specifications: input.specifications || null,
        },
      });

      if (input.openingStock > 0) {
        await tx.stockMovement.create({
          data: {
            itemId: item.id,
            type: MovementType.IN,
            quantityDelta: input.openingStock,
            balanceAfter: input.openingStock,
            reason: "Opening stock on item creation",
            performedById: req.user!.id,
          },
        });
      }

      return item;
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "ITEM_CREATED",
      entityType: "Item",
      entityId: created.id,
      details: { sku: created.sku, type: created.type, openingStock: input.openingStock },
    });

    res.status(201).json({
      item: { ...created, estimatedUnitCost: Number(created.estimatedUnitCost) },
    });
  } catch (err) {
    next(err);
  }
});

const updateItemSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(400).nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  unit: z.string().trim().min(1).max(30).optional(),
  storageLocation: z.string().trim().min(2).max(100).optional(),
  reorderLevel: z.coerce.number().int().min(0).optional(),
  estimatedUnitCost: z.coerce.number().min(0).optional(),
  categoryId: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
  isApparel: z.boolean().optional(),
  sizeOptions: z.string().trim().max(150).nullable().optional(),
  color: z.string().trim().max(80).nullable().optional(),
  brandOrMaterial: z.string().trim().max(120).nullable().optional(),
  specifications: z.string().trim().max(400).nullable().optional(),
});

router.patch("/:id", requireRoles(Role.ADMIN, Role.STORE_KEEPER), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const input = updateItemSchema.parse(req.body);

    const existing = await prisma.item.findUniqueOrThrow({ where: { id } });
    const nextImageUrl =
      input.imageUrl !== undefined ? normalizeOptionalImageUrl(input.imageUrl) : existing.imageUrl;

    if (input.imageUrl !== undefined && existing.imageUrl && existing.imageUrl !== nextImageUrl) {
      removeStoredImageIfLocal(existing.imageUrl);
    }

    const updated = await prisma.item.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: nextImageUrl } : {}),
        ...(input.unit !== undefined ? { unit: input.unit } : {}),
        ...(input.storageLocation !== undefined ? { storageLocation: input.storageLocation } : {}),
        ...(input.reorderLevel !== undefined ? { reorderLevel: input.reorderLevel } : {}),
        ...(input.estimatedUnitCost !== undefined
          ? { estimatedUnitCost: input.estimatedUnitCost.toFixed(2) }
          : {}),
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.isApparel !== undefined ? { isApparel: input.isApparel } : {}),
        ...(input.sizeOptions !== undefined ? { sizeOptions: input.sizeOptions } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.brandOrMaterial !== undefined ? { brandOrMaterial: input.brandOrMaterial } : {}),
        ...(input.specifications !== undefined ? { specifications: input.specifications } : {}),
      },
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "ITEM_UPDATED",
      entityType: "Item",
      entityId: updated.id,
      details: input as Record<string, unknown>,
    });

    res.json({
      item: { ...updated, estimatedUnitCost: Number(updated.estimatedUnitCost) },
    });
  } catch (err) {
    next(err);
  }
});

export default router;