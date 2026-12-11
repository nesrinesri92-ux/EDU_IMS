import { Router } from "express";
import { z } from "zod";
import { Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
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
router.get("/", async (_req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { items: true } } },
    });
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(250).optional(),
});

router.post("/", requireRoles(Role.ADMIN, Role.STORE_KEEPER), async (req, res, next) => {
  try {
    const data = categorySchema.parse(req.body);
    const category = await prisma.category.create({ data });

    await recordAudit({
      actorId: req.user!.id,
      action: "CATEGORY_CREATED",
      entityType: "Category",
      entityId: category.id,
      details: data,
    });

    res.status(201).json({ category });
  } catch (err) {
    next(err);
  }
});

export default router;