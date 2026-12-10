import { Router } from "express";
import { z } from "zod";
import { Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { hashPassword } from "../lib/password.js";
import { AppError } from "../lib/errors.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";

const router = Router();
router.use(requireAuth, requireRoles(Role.ADMIN));

const createUserSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/, "Letters, numbers, _, ., - only"),
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().optional().or(z.literal("")),
  password: z.string().min(8),
  role: z.nativeEnum(Role),
  collegeId: z.string().nullable().optional(),
  departmentId: z.string().nullable().optional(),
});

async function resolveScope(role: Role, collegeId?: string | null, departmentId?: string | null) {
  if (role === Role.STAFF || role === Role.DEPT_HEAD) {
    if (!departmentId) {
      throw new AppError(400, `${role} must be assigned to a department.`);
    }
    const dept = await prisma.department.findUnique({ where: { id: departmentId } });
    if (!dept) throw new AppError(400, "Selected department does not exist.");
    return { collegeId: dept.collegeId, departmentId: dept.id };
  }

  if (role === Role.COLLEGE_APPROVER) {
    if (!collegeId) {
      throw new AppError(400, "COLLEGE_APPROVER must be assigned to a college.");
    }
    return { collegeId, departmentId: null };
  }

  // University-wide roles
  return { collegeId: null, departmentId: null };
}

router.get("/", async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: [{ role: "asc" }, { fullName: "asc" }],
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        lockedUntil: true,
        lastLoginAt: true,
        collegeId: true,
        departmentId: true,
        college: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
      },
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const input = createUserSchema.parse(req.body);
    const scope = await resolveScope(input.role, input.collegeId, input.departmentId);

    const created = await prisma.user.create({
      data: {
        username: input.username,
        fullName: input.fullName,
        email: input.email || null,
        passwordHash: hashPassword(input.password),
        role: input.role,
        collegeId: scope.collegeId,
        departmentId: scope.departmentId,
      },
      select: { id: true, username: true, fullName: true, role: true },
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "USER_CREATED",
      entityType: "User",
      entityId: created.id,
      details: { username: created.username, role: created.role },
    });

    res.status(201).json({ user: created });
  } catch (err) {
    next(err);
  }
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().nullable().optional().or(z.literal("")),
  role: z.nativeEnum(Role).optional(),
  isActive: z.boolean().optional(),
  collegeId: z.string().nullable().optional(),
  departmentId: z.string().nullable().optional(),
});

router.patch("/:id", async (req, res, next) => {
  try {
    const input = updateUserSchema.parse(req.body);
    const existing = await prisma.user.findUniqueOrThrow({ where: { id: req.params.id } });

    if (existing.id === req.user!.id && input.isActive === false) {
      throw new AppError(400, "You cannot disable your own admin account.");
    }

    const nextRole = input.role ?? existing.role;
    const scope = await resolveScope(
      nextRole,
      input.collegeId !== undefined ? input.collegeId : existing.collegeId,
      input.departmentId !== undefined ? input.departmentId : existing.departmentId
    );

    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        fullName: input.fullName,
        email: input.email === "" ? null : input.email,
        role: nextRole,
        isActive: input.isActive,
        collegeId: scope.collegeId,
        departmentId: scope.departmentId,
      },
      select: { id: true, username: true, fullName: true, role: true, isActive: true },
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "USER_UPDATED",
      entityType: "User",
      entityId: updated.id,
      details: input as Record<string, unknown>,
    });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/reset-password", async (req, res, next) => {
  try {
    const { newPassword } = z.object({ newPassword: z.string().min(8) }).parse(req.body);
    const updated = await prisma.user.update({
      where: { id: req.params.id },
      data: {
        passwordHash: hashPassword(newPassword),
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
      select: { id: true, username: true },
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "PASSWORD_RESET_BY_ADMIN",
      entityType: "User",
      entityId: updated.id,
    });

    res.json({ message: `Password reset and lockout cleared for ${updated.username}` });
  } catch (err) {
    next(err);
  }
});

router.get("/audit-logs", async (_req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        actor: { select: { username: true, fullName: true, role: true } },
      },
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

export default router;