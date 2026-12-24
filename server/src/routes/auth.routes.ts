import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { verifyPassword, hashPassword } from "../lib/password.js";
import { signAuthToken } from "../lib/jwt.js";
import { AppError } from "../lib/errors.js";
import { recordAudit } from "../lib/audit.js";
import { AUTH_COOKIE_NAME, requireAuth } from "../middleware/auth.middleware.js";
import { removeStoredImageIfLocal } from "../services/upload.service.js";

const router = Router();

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, "New password must be at least 8 characters"),
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email("Invalid email").nullable().optional().or(z.literal("")),
  phone: z.string().trim().max(40).nullable().optional(),
  jobTitle: z.string().trim().max(80).nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
});

function formatUserResponse(user: {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  avatarUrl: string | null;
  role: string;
  college: { id: string; code: string; name: string } | null;
  department: { id: string; code: string; name: string } | null;
  supplier: { id: string; name: string } | null;
}) {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone ?? null,
    jobTitle: user.jobTitle ?? null,
    avatarUrl: user.avatarUrl ?? null,
    role: user.role,
    college: user.college ? { id: user.college.id, code: user.college.code, name: user.college.name } : null,
    department: user.department ? { id: user.department.id, code: user.department.code, name: user.department.name } : null,
    supplier: user.supplier ? { id: user.supplier.id, name: user.supplier.name } : null,
  };
}

router.get("/branding", async (_req, res, next) => {
  try {
    const settings = await prisma.systemSetting.findMany({
      where: { key: { in: ["UNIVERSITY_NAME", "UNIVERSITY_LOGO_URL"] } },
    });
    const map = new Map(settings.map((s) => [s.key, s.value]));
    res.json({
      universityName: map.get("UNIVERSITY_NAME") || "University Inventory System",
      logoUrl: map.get("UNIVERSITY_LOGO_URL") || null,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/demo-accounts", async (_req, res, next) => {
  try {
    const setting = await prisma.systemSetting.findUnique({
      where: { key: "SHOW_DEMO_ACCOUNTS" },
    });
    if (setting?.value === "false") {
      return res.json({ accounts: [] });
    }

    let users = await prisma.user.findMany({
      where: { isActive: true, isDemoAccount: true },
      orderBy: [{ role: "asc" }, { username: "asc" }],
      select: {
        username: true,
        fullName: true,
        role: true,
        college: { select: { code: true } },
        department: { select: { name: true } },
        supplier: { select: { name: true } },
      },
    });

    // Fallback if DB hasn't been re-seeded after adding isDemoAccount
    if (users.length === 0) {
      users = await prisma.user.findMany({
        where: { isActive: true },
        orderBy: [{ role: "asc" }, { username: "asc" }],
        take: 15,
        select: {
          username: true,
          fullName: true,
          role: true,
          college: { select: { code: true } },
          department: { select: { name: true } },
          supplier: { select: { name: true } },
        },
      });
    }

    res.json({ accounts: users });
  } catch (err) {
    next(err);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const { username, password } = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { username },
      include: { college: true, department: true, supplier: true },
    });

    if (!user) {
      throw new AppError(401, "Invalid username or password");
    }
    if (!user.isActive) {
      throw new AppError(403, "This account has been disabled by an Administrator");
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minsLeft = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      throw new AppError(423, `Account locked after failed attempts. Try again in ${minsLeft} minute(s).`);
    }

    const valid = verifyPassword(password, user.passwordHash);
    if (!valid) {
      const attempts = user.failedLoginAttempts + 1;
      const shouldLock = attempts >= 5;
      const lockedUntil = shouldLock ? new Date(Date.now() + 5 * 60 * 1000) : null;

      await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: attempts, lockedUntil },
      });

      await recordAudit({
        actorId: user.id,
        action: shouldLock ? "ACCOUNT_LOCKED" : "LOGIN_FAILED",
        entityType: "User",
        entityId: user.id,
        details: { attempts },
      });

      if (shouldLock) {
        throw new AppError(423, "Too many wrong passwords. Account locked for 5 minutes.");
      }
      throw new AppError(401, `Invalid username or password (${5 - attempts} attempts remaining)`);
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    const token = signAuthToken(user.id);
    res.cookie(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      maxAge: 8 * 60 * 60 * 1000,
    });

    await recordAudit({
      actorId: user.id,
      action: "LOGIN_SUCCESS",
      entityType: "User",
      entityId: user.id,
    });

    res.json({ user: formatUserResponse(user) });
  } catch (err) {
    next(err);
  }
});

router.post("/logout", (_req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME);
  res.json({ ok: true });
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const [user, timeoutSetting] = await Promise.all([
      prisma.user.findUniqueOrThrow({
        where: { id: req.user!.id },
        include: { college: true, department: true, supplier: true },
      }),
      prisma.systemSetting.findUnique({ where: { key: "AUTO_LOGOUT_MINUTES" } }),
    ]);

    res.json({
      user: formatUserResponse(user),
      autoLogoutMinutes: Number(timeoutSetting?.value ?? 15),
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/profile", requireAuth, async (req, res, next) => {
  try {
    const input = updateProfileSchema.parse(req.body);
    const existing = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });

    const nextAvatar =
      input.avatarUrl !== undefined ? input.avatarUrl || null : existing.avatarUrl;

    if (input.avatarUrl !== undefined && existing.avatarUrl && existing.avatarUrl !== nextAvatar) {
      removeStoredImageIfLocal(existing.avatarUrl);
    }

    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        fullName: input.fullName,
        email: input.email ? input.email : null,
        phone: input.phone || null,
        jobTitle: input.jobTitle || null,
        avatarUrl: nextAvatar,
      },
      include: { college: true, department: true, supplier: true },
    });

    await recordAudit({
      actorId: existing.id,
      action: "PROFILE_UPDATED",
      entityType: "User",
      entityId: existing.id,
    });

    res.json({ user: formatUserResponse(updated) });
  } catch (err) {
    next(err);
  }
});

router.post("/change-password", requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });

    if (!verifyPassword(currentPassword, user.passwordHash)) {
      throw new AppError(400, "Current password is incorrect");
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(newPassword) },
    });

    await recordAudit({
      actorId: user.id,
      action: "PASSWORD_CHANGED",
      entityType: "User",
      entityId: user.id,
    });

    res.json({ message: "Password updated successfully" });
  } catch (err) {
    next(err);
  }
});

export default router;