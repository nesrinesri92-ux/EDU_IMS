import type { NextFunction, Request, Response } from "express";
import type { Role } from "../generated/prisma/client.js";
import { verifyAuthToken } from "../lib/jwt.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";

export const AUTH_COOKIE_NAME = "inv_token";

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
   const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token) {
      throw new AppError(401, "Authentication required (missing cookie)", "UNAUTHORIZED");
    }

    const { sub } = verifyAuthToken(token);

   const user = await prisma.user.findUnique({
      where: { id: sub },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
        collegeId: true,
        departmentId: true,
        supplierId: true,
        
      },
    });

    if (!user || !user.isActive) {
      throw new AppError(401, "Session invalid or account disabled", "UNAUTHORIZED");
    }

    req.user = {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      collegeId: user.collegeId,
      departmentId: user.departmentId,
      supplierId: user.supplierId,
      
    };
    next();
 } catch (err) {
    if (err instanceof AppError) return next(err);
    const detail = err instanceof Error ? err.message : "unknown";
    next(new AppError(401, `Invalid or expired session (${detail})`, "UNAUTHORIZED"));
  }
}

export function requireRoles(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError(401, "Authentication required", "UNAUTHORIZED"));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError(403, "You do not have permission for this action", "FORBIDDEN"));
    }
    next();
  };
}