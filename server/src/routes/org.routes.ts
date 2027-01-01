import { Router } from "express";
import { z } from "zod";
import { Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";
import { removeStoredImageIfLocal } from "../services/upload.service.js";

const router = Router();
router.use(requireAuth);

router.use((req, _res, next) => {
  if (req.user!.role === Role.SUPPLIER) {
    return next(new AppError(403, "Suppliers cannot access university organization directories."));
  }
  next();
});

router.get("/colleges", async (_req, res, next) => {
  try {
    const colleges = await prisma.college.findMany({
      orderBy: { code: "asc" },
      include: {
        departments: { orderBy: { name: "asc" } },
      },
    });
    res.json({
      colleges: colleges.map((c) => ({
        ...c,
        allocatedBudget: Number(c.allocatedBudget),
        spentBudget: Number(c.spentBudget),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/branding", requireRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const { universityName, logoUrl } = z
      .object({
        universityName: z.string().trim().min(2).max(120),
        logoUrl: z.string().nullable().optional(),
      })
      .parse(req.body);

    const prevLogo = await prisma.systemSetting.findUnique({ where: { key: "UNIVERSITY_LOGO_URL" } });
    const nextLogo = logoUrl || "";
    if (prevLogo?.value && prevLogo.value !== nextLogo) {
      removeStoredImageIfLocal(prevLogo.value);
    }
 
    await prisma.$transaction([
      prisma.systemSetting.upsert({
        where: { key: "UNIVERSITY_NAME" },
        update: { value: universityName },
        create: { key: "UNIVERSITY_NAME", value: universityName },
      }),
      prisma.systemSetting.upsert({
        where: { key: "UNIVERSITY_LOGO_URL" },
        update: { value: nextLogo },
        create: { key: "UNIVERSITY_LOGO_URL", value: nextLogo },
      }),
    ]);

    await recordAudit({
      actorId: req.user!.id,
      action: "BRANDING_UPDATED",
      entityType: "SystemSetting",
      details: { universityName, hasLogo: Boolean(nextLogo) },
    });

    res.json({ universityName, logoUrl: nextLogo || null });
  } catch (err) {
    next(err);
  }
});

router.patch("/colleges/:id", requireRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const data = z
      .object({
        code: z.string().trim().min(2).max(12).optional(),
        name: z.string().trim().min(2).max(120).optional(),
      })
      .parse(req.body);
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

router.post(
  "/colleges/:id/budget",
  requireRoles(Role.FINANCE),
  async (req, res, next) => {
    try {
      const collegeId = String(req.params.id);
      const { amount, description } = z
        .object({
          amount: z.coerce.number().positive("Allocation must be positive"),
          description: z.string().trim().min(3).max(200),
        })
        .parse(req.body);

      const updated = await prisma.$transaction(async (tx) => {
        const col = await tx.college.update({
          where: { id: collegeId },
          data: { allocatedBudget: { increment: amount.toFixed(2) } },
        });
        const count = await tx.budgetTransaction.count();
        await tx.budgetTransaction.create({
          data: {
            transactionNumber: `TXN-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`,
            type: "ALLOCATION",
            amount: amount.toFixed(2),
            description,
            collegeId: col.id,
            createdById: req.user!.id,
          },
        });
        return col;
      });

      res.json({ college: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.get("/budget-transactions", async (req, res, next) => {
  try {
    const user = req.user!;
    const where: Record<string, unknown> = {};
    if (user.role === Role.COLLEGE_APPROVER && user.collegeId) {
      where.collegeId = user.collegeId;
    } else if (user.role === Role.DEPT_HEAD || user.role === Role.STAFF) {
      return res.json({ transactions: [] });
    }

    const txns = await prisma.budgetTransaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        college: { select: { code: true, name: true } },
        supplier: { select: { name: true } },
        request: { select: { requestNumber: true } },
        purchaseOrder: { select: { poNumber: true } },
      },
    });
    res.json({
      transactions: txns.map((t) => ({ ...t, amount: Number(t.amount) })),
    });
  } catch (err) {
    next(err);
  }
});

router.post("/departments", requireRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const data = z
      .object({
        collegeId: z.string().min(1),
        code: z.string().trim().min(2).max(12).transform((v) => v.toUpperCase()),
        name: z.string().trim().min(2).max(120),
      })
      .parse(req.body);
    const created = await prisma.department.create({ data });
    res.status(201).json({ department: created });
  } catch (err) {
    next(err);
  }
});

router.patch("/departments/:id", requireRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const data = z
      .object({
        code: z.string().trim().min(2).max(12).transform((v) => v.toUpperCase()).optional(),
        name: z.string().trim().min(2).max(120).optional(),
      })
      .parse(req.body);
    const updated = await prisma.department.update({
      where: { id: String(req.params.id) },
      data,
    });
    res.json({ department: updated });
  } catch (err) {
    next(err);
  }
});

router.get(
  "/directory",
  requireRoles(Role.ADMIN, Role.STORE_KEEPER, Role.PROCUREMENT, Role.UNIVERSITY_APPROVER),
  async (_req, res, next) => {
    try {
      const users = await prisma.user.findMany({
        where: { isActive: true, role: { not: Role.SUPPLIER } },
        orderBy: { fullName: "asc" },
        select: {
          id: true,
          username: true,
          fullName: true,
          role: true,
          avatarUrl: true,
          college: { select: { code: true } },
          department: { select: { name: true } },
        },
      });
      res.json({ users });
    } catch (err) {
      next(err);
    }
  }
);
/**
 * GET /api/org/activity
 * Returns activity logs strictly scoped to the caller's own organizational boundary:
 *  - DEPT_HEAD / STAFF -> ONLY their own Department's activity
 *  - COLLEGE_APPROVER  -> ONLY their own College + its Departments' activity
 *  - UNIVERSITY_APPROVER / ADMIN / FINANCE / PROCUREMENT / STORE_KEEPER -> All activity
 */
router.get("/activity", async (req, res, next) => {
  try {
    const user = req.user!;
    const where: Record<string, unknown> = {};

    if (user.role === Role.DEPT_HEAD || user.role === Role.STAFF) {
      where.departmentId = user.departmentId ?? "__none__";
    } else if (user.role === Role.COLLEGE_APPROVER) {
      where.collegeId = user.collegeId ?? "__none__";
    }

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        actor: { select: { username: true, fullName: true, role: true, avatarUrl: true } },
      },
    });

    res.json({ logs });
  } catch (err) {
    next(err);
  }
});
export default router;