import { Router } from "express";
import { z } from "zod";
import { OrgUnitLevel, Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";
import type { TxClient } from "../services/stock.service.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const fiscalYearEFY =
      typeof req.query.efy === "string" && req.query.efy ? req.query.efy : "2019 EFY";

    const user = req.user!;
    const where: Record<string, unknown> = { fiscalYearEFY };
    if (user.role === Role.DEPT_HEAD && user.departmentId) {
      where.departmentId = user.departmentId;
    } else if (user.role === Role.COLLEGE_APPROVER && user.collegeId) {
      where.collegeId = user.collegeId;
    }

    const [allocations, thresholdSetting] = await Promise.all([
      prisma.efyBudgetAllocation.findMany({
        where,
        orderBy: [{ unitLevel: "asc" }, { unitKey: "asc" }],
        include: {
          college: { select: { id: true, code: true, name: true } },
          department: { select: { id: true, code: true, name: true, collegeId: true } },
        },
      }),
      prisma.systemSetting.findUnique({ where: { key: "FIXED_ASSET_UNIT_THRESHOLD_ETB" } }),
    ]);

    const mapped = allocations.map((a) => {
      const approvedBudget = Number(a.approvedBudget);
      const preEncumbered = Number(a.preEncumbered);
      const encumbered = Number(a.encumbered);
      const actualExpenditure = Number(a.actualExpenditure);
      const availableAppropriation =
        approvedBudget - actualExpenditure - preEncumbered - encumbered;

      return {
        ...a,
        approvedBudget,
        preEncumbered,
        encumbered,
        actualExpenditure,
        availableAppropriation,
      };
    });

    res.json({
      fiscalYearEFY,
      fixedAssetThresholdEtb: Number(thresholdSetting?.value ?? 1000),
      allocations: mapped,
    });
  } catch (err) {
    next(err);
  }
});

const allocateSchema = z.object({
  fiscalYearEFY: z.string().default("2019 EFY"),
  unitLevel: z.enum(["UNIVERSITY", "COLLEGE", "DEPARTMENT"]),
  collegeId: z.string().nullable().optional(),
  departmentId: z.string().nullable().optional(),
  amount: z.coerce.number().positive("Amount must be positive"),
  notes: z.string().trim().max(250).optional(),
});

router.post(
  "/allocate",
  requireRoles(Role.FINANCE, Role.UNIVERSITY_APPROVER, Role.COLLEGE_APPROVER),
  async (req, res, next) => {
    try {
      const input = allocateSchema.parse(req.body);

      const unitKey =
        input.unitLevel === "UNIVERSITY"
          ? "UNIV"
          : input.unitLevel === "COLLEGE"
          ? `COL:${input.collegeId}`
          : `DEPT:${input.departmentId}`;

      const saved = await prisma.$transaction(async (tx: TxClient) => {
        // Deduct from parent unit if allocating University -> College or College -> Dept
        if (input.unitLevel === "COLLEGE") {
          const univ = await tx.efyBudgetAllocation.findUnique({
            where: { unitKey_fiscalYearEFY: { unitKey: "UNIV", fiscalYearEFY: input.fiscalYearEFY } },
          });
          if (univ) {
            const avail =
              Number(univ.approvedBudget) -
              Number(univ.actualExpenditure) -
              Number(univ.preEncumbered) -
              Number(univ.encumbered);
            if (avail < input.amount) {
              throw new AppError(409, `University central EFY budget only has ${avail.toLocaleString()} ETB available.`);
            }
          }
        } else if (input.unitLevel === "DEPARTMENT" && input.collegeId) {
          const col = await tx.efyBudgetAllocation.findUnique({
            where: {
              unitKey_fiscalYearEFY: {
                unitKey: `COL:${input.collegeId}`,
                fiscalYearEFY: input.fiscalYearEFY,
              },
            },
          });
          if (col) {
            const avail =
              Number(col.approvedBudget) -
              Number(col.actualExpenditure) -
              Number(col.preEncumbered) -
              Number(col.encumbered);
            if (avail < input.amount) {
              throw new AppError(409, `Parent College EFY budget only has ${avail.toLocaleString()} ETB available.`);
            }
          }
        }

        return tx.efyBudgetAllocation.upsert({
          where: { unitKey_fiscalYearEFY: { unitKey, fiscalYearEFY: input.fiscalYearEFY } },
          update: {
            approvedBudget: { increment: input.amount.toFixed(2) },
            allocatedById: req.user!.id,
            ...(input.notes ? { notes: input.notes } : {}),
          },
          create: {
            unitKey,
            unitLevel: input.unitLevel as OrgUnitLevel,
            fiscalYearEFY: input.fiscalYearEFY,
            approvedBudget: input.amount.toFixed(2),
            collegeId: input.collegeId ?? null,
            departmentId: input.departmentId ?? null,
            allocatedById: req.user!.id,
            notes: input.notes || null,
          },
        });
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "EFY_BUDGET_ALLOCATED",
        entityType: "EfyBudgetAllocation",
        entityId: saved.id,
        details: { unitKey, amount: input.amount, fiscalYearEFY: input.fiscalYearEFY },
      });

      res.status(201).json({ allocation: saved });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  "/settings/threshold",
  requireRoles(Role.ADMIN, Role.FINANCE),
  async (req, res, next) => {
    try {
      const { fixedAssetThresholdEtb } = z
        .object({ fixedAssetThresholdEtb: z.coerce.number().min(0) })
        .parse(req.body);

      await prisma.systemSetting.upsert({
        where: { key: "FIXED_ASSET_UNIT_THRESHOLD_ETB" },
        update: { value: String(fixedAssetThresholdEtb) },
        create: {
          key: "FIXED_ASSET_UNIT_THRESHOLD_ETB",
          value: String(fixedAssetThresholdEtb),
          description: "Unit cost threshold triggering automatic PIN assignment.",
        },
      });

      res.json({ fixedAssetThresholdEtb });
    } catch (err) {
      next(err);
    }
  }
);

export default router;