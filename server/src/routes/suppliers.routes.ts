import { Router } from "express";
import { z } from "zod";
import { Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (_req, res, next) => {
  try {
    const suppliers = await prisma.supplier.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { purchaseOrders: true } } },
    });
    res.json({ suppliers });
  } catch (err) {
    next(err);
  }
});

const supplierSchema = z.object({
  name: z.string().trim().min(2).max(120),
  contactPerson: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
  address: z.string().trim().max(200).optional(),
  tinNumber: z.string().trim().max(40).optional(),
});

router.post("/", requireRoles(Role.ADMIN, Role.PROCUREMENT), async (req, res, next) => {
  try {
    const input = supplierSchema.parse(req.body);
    const supplier = await prisma.supplier.create({
      data: {
        name: input.name,
        contactPerson: input.contactPerson || null,
        phone: input.phone || null,
        email: input.email || null,
        address: input.address || null,
        tinNumber: input.tinNumber || null,
      },
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "SUPPLIER_CREATED",
      entityType: "Supplier",
      entityId: supplier.id,
      details: { name: supplier.name },
    });

    res.status(201).json({ supplier });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", requireRoles(Role.ADMIN, Role.PROCUREMENT), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const input = supplierSchema.partial().extend({ isActive: z.boolean().optional() }).parse(req.body);
    const supplier = await prisma.supplier.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.contactPerson !== undefined ? { contactPerson: input.contactPerson } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.email !== undefined ? { email: input.email || null } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.tinNumber !== undefined ? { tinNumber: input.tinNumber } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    res.json({ supplier });
  } catch (err) {
    next(err);
  }
});

export default router;