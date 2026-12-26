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

const roleEnum = z.enum([
  "ADMIN",
  "STORE_KEEPER",
  "STAFF",
  "DEPT_HEAD",
  "COLLEGE_APPROVER",
  "UNIVERSITY_APPROVER",
  "PROCUREMENT",
  "SUPPLIER",
  "FINANCE",
]);

const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(40)
    .regex(/^[a-zA-Z0-9_.@-]+$/, "Username cannot contain spaces (use letters, numbers, _, ., @, -)"),
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
  email: z.string().trim().email("Invalid email address").optional().or(z.literal("")),
  password: z.string().min(8, "Password must be at least 8 characters"),
  role: roleEnum,
  isDemoAccount: z.boolean().default(true),
  collegeId: z.string().nullable().optional(),
  departmentId: z.string().nullable().optional(),
  supplierId: z.string().nullable().optional(),
});

async function resolveScope(
  role: Role,
  collegeId?: string | null,
  departmentId?: string | null,
  supplierId?: string | null
) {
  if (role === Role.STAFF || role === Role.DEPT_HEAD) {
    if (!departmentId) {
      throw new AppError(400, `${role} must be assigned to a department.`);
    }
    const dept = await prisma.department.findUnique({ where: { id: departmentId } });
    if (!dept) throw new AppError(400, "Selected department does not exist.");
    return { collegeId: dept.collegeId, departmentId: dept.id, supplierId: null };
  }

  if (role === Role.COLLEGE_APPROVER) {
    if (!collegeId) {
      throw new AppError(400, "COLLEGE_APPROVER must be assigned to a college.");
    }
    const col = await prisma.college.findUnique({ where: { id: collegeId } });
    if (!col) throw new AppError(400, "Selected college does not exist.");
    return { collegeId: col.id, departmentId: null, supplierId: null };
  }

  if (role === Role.SUPPLIER) {
    if (!supplierId) {
      throw new AppError(400, "SUPPLIER account must be linked to a Supplier.");
    }
    const sup = await prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!sup) throw new AppError(400, "Selected supplier does not exist.");
    return { collegeId: null, departmentId: null, supplierId: sup.id };
  }

  return { collegeId: null, departmentId: null, supplierId: null };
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
        isDemoAccount: true,
        lockedUntil: true,
        lastLoginAt: true,
        collegeId: true,
        departmentId: true,
        supplierId: true,
        college: { select: { id: true, code: true, name: true , createdAt: true} },
        department: { select: { id: true, code: true, name: true } },
        supplier: { select: { id: true, name: true } },
       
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
    const scope = await resolveScope(
      input.role as Role,
      input.collegeId,
      input.departmentId,
      input.supplierId
    );

    const created = await prisma.user.create({
      data: {
        username: input.username,
        fullName: input.fullName,
        email: input.email || null,
        passwordHash: hashPassword(input.password),
        role: input.role as Role,
        isDemoAccount: input.isDemoAccount,
        collegeId: scope.collegeId,
        departmentId: scope.departmentId,
        supplierId: scope.supplierId,
      },
      select: { id: true, username: true, fullName: true, role: true, isDemoAccount: true },
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "USER_CREATED",
      entityType: "User",
      entityId: created.id,
      details: {
        username: created.username,
        role: created.role,
        isDemoAccount: created.isDemoAccount,
      },
    });

    res.status(201).json({ user: created });
  } catch (err) {
    next(err);
  }
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().nullable().optional().or(z.literal("")),
  role: roleEnum.optional(),
  isActive: z.boolean().optional(),
  isDemoAccount: z.boolean().optional(),
  collegeId: z.string().nullable().optional(),
  departmentId: z.string().nullable().optional(),
  supplierId: z.string().nullable().optional(),
});

router.patch("/:id", async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const input = updateUserSchema.parse(req.body);
    const existing = await prisma.user.findUniqueOrThrow({ where: { id } });

    if (existing.id === req.user!.id && input.isActive === false) {
      throw new AppError(400, "You cannot disable your own admin account.");
    }

    const nextRole = (input.role as Role | undefined) ?? existing.role;
    const scope = await resolveScope(
      nextRole,
      input.collegeId !== undefined ? input.collegeId : existing.collegeId,
      input.departmentId !== undefined ? input.departmentId : existing.departmentId,
      input.supplierId !== undefined ? input.supplierId : existing.supplierId
    );

    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.email !== undefined ? { email: input.email === "" ? null : input.email } : {}),
        role: nextRole,
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.isDemoAccount !== undefined ? { isDemoAccount: input.isDemoAccount } : {}),
        collegeId: scope.collegeId,
        departmentId: scope.departmentId,
        supplierId: scope.supplierId,
      },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
        isDemoAccount: true,
        avatarUrl: true,
      },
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
    const id = String(req.params.id);
    const { newPassword } = z
      .object({ newPassword: z.string().min(8, "Password must be at least 8 characters") })
      .parse(req.body);

    const updated = await prisma.user.update({
      where: { id },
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