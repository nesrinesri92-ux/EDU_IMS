import { Router } from "express";
import { z } from "zod";
import { Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";

const router = Router();
router.use(requireAuth);

router.get("/colleges", async (_req, res, next) => {
  try {
    const colleges = await prisma.college.findMany({
      orderBy: { code: "asc" },
      include: {
        departments: { orderBy: { name: "asc" } },
      },
    });
    res.json({ colleges });
  } catch (err) {
    next(err);
  }
});

const updateCollegeSchema = z.object({
  code: z.string().trim().min(2).max(12).optional(),
  name: z.string().trim().min(2).max(120).optional(),
});

router.patch("/colleges/:id", requireRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const data = updateCollegeSchema.parse(req.body);
    const updated = await prisma.college.update({
      where: { id: String(req.params.id) },
      data,
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "COLLEGE_UPDATED",
      entityType: "College",
      entityId: updated.id,
      details: data,
    });

    res.json({ college: updated });
  } catch (err) {
    next(err);
  }
});

const createDeptSchema = z.object({
  collegeId: z.string().min(1),
  code: z.string().trim().min(2).max(12).transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(120),
});

router.post("/departments", requireRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const data = createDeptSchema.parse(req.body);
    const created = await prisma.department.create({ data });

    await recordAudit({
      actorId: req.user!.id,
      action: "DEPARTMENT_CREATED",
      entityType: "Department",
      entityId: created.id,
      details: data,
    });

    res.status(201).json({ department: created });
  } catch (err) {
    next(err);
  }
});

router.patch("/departments/:id", requireRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const data = z.object({
      code: z.string().trim().min(2).max(12).transform((v) => v.toUpperCase()).optional(),
      name: z.string().trim().min(2).max(120).optional(),
    }).parse(req.body);

    const updated = await prisma.department.update({
      where: { id: String(req.params.id) },
      data,
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "DEPARTMENT_UPDATED",
      entityType: "Department",
      entityId: updated.id,
      details: data,
    });

    res.json({ department: updated });
  } catch (err) {
    next(err);
  }
});
router.get("/directory", async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      where: { isActive: true },
      orderBy: { fullName: "asc" },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        college: { select: { code: true } },
        department: { select: { name: true } },
      },
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});
export default router;