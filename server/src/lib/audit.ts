import type { OrgUnitLevel } from "../generated/prisma/client.js";
import { prisma } from "./prisma.js";

/**
 * Records an immutable activity entry in AuditLog.
 * Stores optional unitLevel / collegeId / departmentId so that:
 *  - Departments ONLY see activity inside their own department.
 *  - Colleges see their own college activity + their child departments' activity.
 *  - University / Admin see university-wide activity.
 */
export async function recordAudit(params: {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  unitLevel?: OrgUnitLevel | null;
  collegeId?: string | null;
  departmentId?: string | null;
  details?: Record<string, unknown>;
}) {
  try {
    // Automatically infer unitLevel if not explicitly provided
    const inferredLevel: OrgUnitLevel | null =
      params.unitLevel ??
      (params.departmentId
        ? "DEPARTMENT"
        : params.collegeId
        ? "COLLEGE"
        : "UNIVERSITY");

    await prisma.auditLog.create({
      data: {
        actorId: params.actorId ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        unitLevel: inferredLevel,
        collegeId: params.collegeId ?? null,
        departmentId: params.departmentId ?? null,
        details: params.details ? (params.details as object) : undefined,
      },
    });
  } catch (err) {
    // Never crash the main business request if audit logging fails
    console.error("Failed to write audit log:", err);
  }
}