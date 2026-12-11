import type { Role } from "../generated/prisma/client.js";

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  collegeId: string | null;
  departmentId: string | null;
  supplierId: string | null;
}
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}