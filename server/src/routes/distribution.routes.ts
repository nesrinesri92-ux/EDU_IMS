import { Router } from "express";
import { z } from "zod";
import {
  AssetCondition,
  AssetStatus,
  BatchStatus,
  FacilityProfile,
  ItemType,
  MovementType,
  OrgUnitLevel,
  Role,
  VoucherModel,
} from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";
import { computeHamiltonDistribution, type HeadcountUnitInput } from "../services/hamilton.service.js";
import {
  assertCanEditUnitHeadcount,
  computeHierarchyHeadcounts,
  filterVisibleHierarchy,
  type OrgUnitHeadcountRow,
} from "../services/headcount.service.js";
import { applyConsumableMovement, type TxClient } from "../services/stock.service.js";

const router = Router();
router.use(requireAuth);

router.use((req, _res, next) => {
  if (req.user!.role === Role.SUPPLIER) {
    return next(new AppError(403, "Suppliers cannot access internal distribution."));
  }
  next();
});

async function ensureCallerUnitExtensions(user: {
  collegeId: string | null;
  departmentId: string | null;
}) {
  await prisma.orgUnitExtension.upsert({
    where: { code: "EDU-UNIV" },
    update: {},
    create: {
      unitLevel: OrgUnitLevel.UNIVERSITY,
      code: "EDU-UNIV",
      name: "Ethiopian Defence University",
      facilityProfile: FacilityProfile.CENTRAL_ADMIN,
    },
  });

  if (user.collegeId) {
    const col = await prisma.college.findUnique({ where: { id: user.collegeId } });
    if (col) {
      await prisma.orgUnitExtension.upsert({
        where: { code: col.code },
        update: { collegeId: col.id, name: col.name },
        create: {
          unitLevel: OrgUnitLevel.COLLEGE,
          code: col.code,
          name: col.name,
          facilityProfile: FacilityProfile.CENTRAL_ADMIN,
          collegeId: col.id,
        },
      });
    }
  }

  if (user.departmentId) {
    const dept = await prisma.department.findUnique({ where: { id: user.departmentId } });
    if (dept) {
      await prisma.orgUnitExtension.upsert({
        where: { code: dept.code },
        update: { departmentId: dept.id, collegeId: dept.collegeId, name: dept.name },
        create: {
          unitLevel: OrgUnitLevel.DEPARTMENT,
          code: dept.code,
          name: dept.name,
          facilityProfile: FacilityProfile.CLASSROOM_ADMIN,
          collegeId: dept.collegeId,
          departmentId: dept.id,
        },
      });
    }
  }
}

async function loadOrgHeadcountRows(fiscalYearEFY: string, semester: number): Promise<OrgUnitHeadcountRow[]> {
  const units = await prisma.orgUnitExtension.findMany({
    where: { isActive: true },
    orderBy: [{ unitLevel: "asc" }, { code: "asc" }],
    include: {
      headcounts: {
        where: { fiscalYearEFY, semester },
        take: 1,
      },
    },
  });

  return units.map((u) => {
    const hc = u.headcounts[0];
    return {
      orgUnitExtensionId: u.id,
      unitLevel: u.unitLevel,
      code: u.code,
      name: u.name,
      facilityProfile: u.facilityProfile,
      collegeId: u.collegeId,
      departmentId: u.departmentId,
      own: {
        academicStaffCount: hc?.academicStaffCount ?? 0,
        labAssistantCount: hc?.labAssistantCount ?? 0,
        adminStaffCount: hc?.adminStaffCount ?? 0,
        studentCount: hc?.studentCount ?? 0,
        postgradCount: hc?.postgradCount ?? 0,
        otherEmployeeCount: hc?.otherEmployeeCount ?? 0,
      },
      verifiedBy: hc?.verifiedBy ?? null,
      effectiveDate: hc?.effectiveDate ?? null,
    };
  });
}

router.get("/hierarchy", async (req, res, next) => {
  try {
    const fiscalYearEFY =
      typeof req.query.efy === "string" && req.query.efy ? req.query.efy : "2019 EFY";
    const semester = Number(req.query.semester) || 1;

    await ensureCallerUnitExtensions(req.user!);
// Auto-ensure University, College & Department extensions exist (prevents blank screen)
    const user = req.user!;
    if (user.collegeId) {
      const col = await prisma.college.findUnique({ where: { id: user.collegeId } });
      if (col) {
        await prisma.orgUnitExtension.upsert({
          where: { code: col.code },
          update: { collegeId: col.id, name: col.name },
          create: {
            unitLevel: OrgUnitLevel.COLLEGE,
            code: col.code,
            name: col.name,
            facilityProfile: FacilityProfile.CENTRAL_ADMIN,
            collegeId: col.id,
          },
        });
      }
    }
    if (user.departmentId) {
      const dept = await prisma.department.findUnique({ where: { id: user.departmentId } });
      if (dept) {
        await prisma.orgUnitExtension.upsert({
          where: { code: dept.code },
          update: { departmentId: dept.id, collegeId: dept.collegeId, name: dept.name },
          create: {
            unitLevel: OrgUnitLevel.DEPARTMENT,
            code: dept.code,
            name: dept.name,
            facilityProfile: FacilityProfile.CLASSROOM_ADMIN,
            collegeId: dept.collegeId,
            departmentId: dept.id,
          },
        });
      }
    }
    const rows = await loadOrgHeadcountRows(fiscalYearEFY, semester);
    const full = computeHierarchyHeadcounts(rows);
    const visible = filterVisibleHierarchy(full, req.user!);

    res.json({ fiscalYearEFY, semester, ...visible });
  } catch (err) {
    next(err);
  }
});

router.get("/taxonomy", async (req, res, next) => {
  try {
    const fiscalYearEFY =
      typeof req.query.efy === "string" && req.query.efy ? req.query.efy : "2019 EFY";
    const semester = Number(req.query.semester) || 1;
    const user = req.user!;

    await ensureCallerUnitExtensions(user);

    const where: Record<string, unknown> = { isActive: true };
    if (user.role === Role.DEPT_HEAD || user.role === Role.STAFF) {
      where.departmentId = user.departmentId ?? "__none__";
    } else if (user.role === Role.COLLEGE_APPROVER) {
      where.collegeId = user.collegeId ?? "__none__";
    }

    const units = await prisma.orgUnitExtension.findMany({
      where,
      orderBy: [{ unitLevel: "asc" }, { code: "asc" }],
      include: {
        college: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true, collegeId: true } },
        headcounts: {
          where: { fiscalYearEFY, semester },
          take: 1,
        },
      },
    });

    res.json({ fiscalYearEFY, semester, units });
  } catch (err) {
    next(err);
  }
});

const headcountSchema = z.object({
  orgUnitExtensionId: z.string().optional(),
  collegeId: z.string().nullable().optional(),
  departmentId: z.string().nullable().optional(),
  unitLevel: z.enum(["UNIVERSITY", "COLLEGE", "DEPARTMENT"]).default("DEPARTMENT"),
  code: z.string().trim().min(2).max(20).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  facilityProfile: z
    .enum([
      "CLASSROOM_ADMIN",
      "MEDIA_LAB",
      "CLINICAL_LAB",
      "CLINICAL_PG",
      "CLINICAL_FIELD",
      "LAB_INTENSIVE",
      "WORKSHOP_LAB",
      "LAB_CLASSROOM",
      "COMPUTER_LAB",
      "CENTRAL_ADMIN",
    ])
    .default("CLASSROOM_ADMIN"),
  fiscalYearEFY: z.string().trim().default("2019 EFY"),
  semester: z.coerce.number().int().min(1).max(3).default(1),
  academicStaffCount: z.coerce.number().int().min(0).default(0),
  labAssistantCount: z.coerce.number().int().min(0).default(0),
  adminStaffCount: z.coerce.number().int().min(0).default(0),
  studentCount: z.coerce.number().int().min(0).default(0),
  postgradCount: z.coerce.number().int().min(0).default(0),
  otherEmployeeCount: z.coerce.number().int().min(0).default(0),
});

router.post(
  "/headcounts",
  requireRoles(Role.ADMIN, Role.UNIVERSITY_APPROVER, Role.COLLEGE_APPROVER, Role.DEPT_HEAD),
  async (req, res, next) => {
    try {
      const input = headcountSchema.parse(req.body);

      let extId = input.orgUnitExtensionId;
      let targetLevel: OrgUnitLevel = input.unitLevel as OrgUnitLevel;
      let resolvedCollegeId = input.collegeId ?? null;
      let resolvedDeptId = input.departmentId ?? null;

      if (extId) {
        const existingExt = await prisma.orgUnitExtension.findUniqueOrThrow({
          where: { id: extId },
        });
        targetLevel = existingExt.unitLevel;
        resolvedCollegeId = existingExt.collegeId;
        resolvedDeptId = existingExt.departmentId;
      }

      assertCanEditUnitHeadcount(req.user!, {
        unitLevel: targetLevel,
        collegeId: resolvedCollegeId,
        departmentId: resolvedDeptId,
      });

      if (!extId) {
        if (!input.code || !input.name) {
          throw new AppError(400, "Provide orgUnitExtensionId or code + name.");
        }
        const ext = await prisma.orgUnitExtension.upsert({
          where: { code: input.code.toUpperCase() },
          update: {
            name: input.name,
            facilityProfile: input.facilityProfile as FacilityProfile,
          },
          create: {
            unitLevel: targetLevel,
            code: input.code.toUpperCase(),
            name: input.name,
            facilityProfile: input.facilityProfile as FacilityProfile,
            collegeId: resolvedCollegeId,
            departmentId: resolvedDeptId,
          },
        });
        extId = ext.id;
      }

      const ledger = await prisma.unitHeadcountLedger.upsert({
        where: {
          orgUnitExtensionId_fiscalYearEFY_semester: {
            orgUnitExtensionId: extId,
            fiscalYearEFY: input.fiscalYearEFY,
            semester: input.semester,
          },
        },
        update: {
          academicStaffCount: input.academicStaffCount,
          labAssistantCount: input.labAssistantCount,
          adminStaffCount: input.adminStaffCount,
          studentCount: input.studentCount,
          postgradCount: input.postgradCount,
          otherEmployeeCount: input.otherEmployeeCount,
          verifiedBy: req.user!.fullName,
          effectiveDate: new Date(),
        },
        create: {
          orgUnitExtensionId: extId,
          collegeId: resolvedCollegeId,
          departmentId: resolvedDeptId,
          fiscalYearEFY: input.fiscalYearEFY,
          semester: input.semester,
          academicStaffCount: input.academicStaffCount,
          labAssistantCount: input.labAssistantCount,
          adminStaffCount: input.adminStaffCount,
          studentCount: input.studentCount,
          postgradCount: input.postgradCount,
          otherEmployeeCount: input.otherEmployeeCount,
          verifiedBy: req.user!.fullName,
        },
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "HEADCOUNT_UPDATED",
        entityType: "UnitHeadcountLedger",
        entityId: ledger.id,
        unitLevel: targetLevel,
        collegeId: resolvedCollegeId,
        departmentId: resolvedDeptId,
        details: {
          fiscalYearEFY: input.fiscalYearEFY,
          academicStaffCount: input.academicStaffCount,
          labAssistantCount: input.labAssistantCount,
          adminStaffCount: input.adminStaffCount,
          studentCount: input.studentCount,
        },
      });

      res.status(201).json({ headcount: ledger });
    } catch (err) {
      next(err);
    }
  }
);

router.get("/rules", async (_req, res, next) => {
  try {
    const rules = await prisma.itemDistributionRule.findMany({
      orderBy: { name: "asc" },
      include: { category: { select: { id: true, name: true } } },
    });
    res.json({ rules });
  } catch (err) {
    next(err);
  }
});

async function loadTargetUnits(params: {
  targetLevel: "COLLEGE" | "DEPARTMENT";
  parentCollegeId?: string | null;
  targetCodes?: string[];
  fiscalYearEFY: string;
  semester: number;
}): Promise<HeadcountUnitInput[]> {
  const extensions = await prisma.orgUnitExtension.findMany({
    where: {
      isActive: true,
      unitLevel: params.targetLevel === "COLLEGE" ? OrgUnitLevel.COLLEGE : OrgUnitLevel.DEPARTMENT,
      ...(params.parentCollegeId ? { collegeId: params.parentCollegeId } : {}),
      ...(params.targetCodes && params.targetCodes.length > 0
        ? { code: { in: params.targetCodes } }
        : {}),
    },
    orderBy: { code: "asc" },
    include: {
      headcounts: {
        where: { fiscalYearEFY: params.fiscalYearEFY, semester: params.semester },
        take: 1,
      },
    },
  });

  return extensions.map((u) => {
    const hc = u.headcounts[0];
    return {
      unitCode: u.code,
      unitName: u.name,
      collegeId: u.collegeId,
      departmentId: u.departmentId,
      facilityProfile: u.facilityProfile,
      academicStaffCount: hc?.academicStaffCount ?? 0,
      labAssistantCount: hc?.labAssistantCount ?? 0,
      adminStaffCount: hc?.adminStaffCount ?? 0,
      studentCount: hc?.studentCount ?? 0,
      postgradCount: hc?.postgradCount ?? 0,
    };
  });
}

const profileEnum = z.enum([
  "CLASSROOM_ADMIN",
  "MEDIA_LAB",
  "CLINICAL_LAB",
  "CLINICAL_PG",
  "CLINICAL_FIELD",
  "LAB_INTENSIVE",
  "WORKSHOP_LAB",
  "LAB_CLASSROOM",
  "COMPUTER_LAB",
  "CENTRAL_ADMIN",
]);

const previewSchema = z.object({
  totalQuantity: z.coerce.number().int().min(1),
  targetLevel: z.enum(["COLLEGE", "DEPARTMENT"]),
  parentCollegeId: z.string().nullable().optional(),
  targetCodes: z.array(z.string()).optional(),
  fiscalYearEFY: z.string().default("2019 EFY"),
  semester: z.coerce.number().int().default(1),
  ruleId: z.string().nullable().optional(),
  customRule: z
    .object({
      eligibleProfiles: z.array(profileEnum).default([]),
      weightAcademic: z.coerce.number().min(0).default(1),
      weightLabAssistant: z.coerce.number().min(0).default(0),
      weightAdmin: z.coerce.number().min(0).default(0),
      weightStudent: z.coerce.number().min(0).default(0),
      strictExcludeZeroRole: z.boolean().default(true),
      minFloorPerUnit: z.coerce.number().int().min(0).default(0),
      maxCapPerUnit: z.coerce.number().int().min(1).nullable().optional(),
    })
    .optional(),
});

router.post("/preview", async (req, res, next) => {
  try {
    const input = previewSchema.parse(req.body);

    let rule = input.customRule ?? {
      eligibleProfiles: [] as FacilityProfile[],
      weightAcademic: 1,
      weightLabAssistant: 0,
      weightAdmin: 0,
      weightStudent: 0,
      strictExcludeZeroRole: true,
      minFloorPerUnit: 0,
      maxCapPerUnit: null,
    };

    if (input.ruleId) {
      const dbRule = await prisma.itemDistributionRule.findUniqueOrThrow({
        where: { id: input.ruleId },
      });
      rule = {
        eligibleProfiles: dbRule.eligibleProfiles,
        weightAcademic: dbRule.weightAcademic,
        weightLabAssistant: dbRule.weightLabAssistant,
        weightAdmin: dbRule.weightAdmin,
        weightStudent: dbRule.weightStudent,
        strictExcludeZeroRole: dbRule.strictExcludeZeroRole,
        minFloorPerUnit: dbRule.minFloorPerUnit,
        maxCapPerUnit: dbRule.maxCapPerUnit,
      };
    }

    const units = await loadTargetUnits({
      targetLevel: input.targetLevel,
      parentCollegeId: input.parentCollegeId,
      targetCodes: input.targetCodes,
      fiscalYearEFY: input.fiscalYearEFY,
      semester: input.semester,
    });

    const preview = computeHamiltonDistribution({
      totalQuantity: input.totalQuantity,
      units,
      rule: { ...rule, eligibleProfiles: rule.eligibleProfiles as FacilityProfile[] },
    });

    res.json(preview);
  } catch (err) {
    next(err);
  }
});

router.get("/batches", async (req, res, next) => {
  try {
    const user = req.user!;
    const where: Record<string, unknown> = {};
    if (user.role === Role.DEPT_HEAD && user.departmentId) {
      where.departmentId = user.departmentId;
    } else if (user.role === Role.COLLEGE_APPROVER && user.collegeId) {
      where.OR = [{ collegeId: user.collegeId }, { reqLevel: OrgUnitLevel.UNIVERSITY }];
    }

    const batches = await prisma.requisitionBatch.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 60,
      include: {
        item: { select: { id: true, sku: true, name: true, type: true, unit: true, currentStock: true } },
        college: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        rule: { select: { id: true, name: true } },
        createdBy: { select: { fullName: true, role: true } },
        allocations: { orderBy: { unitCode: "asc" } },
      },
    });

    res.json({
      batches: batches.map((b) => ({ ...b, unitCost: Number(b.unitCost) })),
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/batches",
  requireRoles(Role.ADMIN, Role.UNIVERSITY_APPROVER, Role.COLLEGE_APPROVER, Role.DEPT_HEAD),
  async (req, res, next) => {
    try {
      const input = previewSchema
        .extend({
          itemId: z.string().min(1),
          reqLevel: z.enum(["UNIVERSITY", "COLLEGE", "DEPARTMENT"]),
          parentReqId: z.string().nullable().optional(),
          notes: z.string().trim().max(300).optional(),
        })
        .parse(req.body);

      const item = await prisma.item.findUniqueOrThrow({ where: { id: input.itemId } });

      let rule = input.customRule ?? {
        eligibleProfiles: [] as FacilityProfile[],
        weightAcademic: 1,
        weightLabAssistant: 0,
        weightAdmin: 0,
        weightStudent: 0,
        strictExcludeZeroRole: true,
        minFloorPerUnit: 0,
        maxCapPerUnit: null,
      };
      if (input.ruleId) {
        const dbRule = await prisma.itemDistributionRule.findUniqueOrThrow({
          where: { id: input.ruleId },
        });
        rule = {
          eligibleProfiles: dbRule.eligibleProfiles,
          weightAcademic: dbRule.weightAcademic,
          weightLabAssistant: dbRule.weightLabAssistant,
          weightAdmin: dbRule.weightAdmin,
          weightStudent: dbRule.weightStudent,
          strictExcludeZeroRole: dbRule.strictExcludeZeroRole,
          minFloorPerUnit: dbRule.minFloorPerUnit,
          maxCapPerUnit: dbRule.maxCapPerUnit,
        };
      }

      const units = await loadTargetUnits({
        targetLevel: input.targetLevel,
        parentCollegeId: input.parentCollegeId,
        targetCodes: input.targetCodes,
        fiscalYearEFY: input.fiscalYearEFY,
        semester: input.semester,
      });

      const computed = computeHamiltonDistribution({
        totalQuantity: input.totalQuantity,
        units,
        rule: { ...rule, eligibleProfiles: rule.eligibleProfiles as FacilityProfile[] },
      });

      const batch = await prisma.$transaction(async (tx: TxClient) => {
        const cnt = await tx.requisitionBatch.count();
        const batchNumber = `M20-${new Date().getFullYear()}-${String(cnt + 1).padStart(4, "0")}`;
        const estimatedCost = Number(item.estimatedUnitCost) * input.totalQuantity;

        const unitKey =
          input.reqLevel === "DEPARTMENT" && req.user!.departmentId
            ? `DEPT:${req.user!.departmentId}`
            : input.parentCollegeId
            ? `COL:${input.parentCollegeId}`
            : "UNIV";

        const budget = await tx.efyBudgetAllocation.findUnique({
          where: { unitKey_fiscalYearEFY: { unitKey, fiscalYearEFY: input.fiscalYearEFY } },
        });
        if (budget) {
          const avail =
            Number(budget.approvedBudget) -
            Number(budget.actualExpenditure) -
            Number(budget.preEncumbered) -
            Number(budget.encumbered);
          if (avail < estimatedCost) {
            throw new AppError(
              409,
              `Insufficient EFY available appropriation in ${unitKey}. Available: ${avail.toLocaleString()} ETB, Required: ${estimatedCost.toLocaleString()} ETB.`
            );
          }
          await tx.efyBudgetAllocation.update({
            where: { id: budget.id },
            data: { preEncumbered: { increment: estimatedCost.toFixed(2) } },
          });
        }

        return tx.requisitionBatch.create({
          data: {
            batchNumber,
            parentReqId: input.parentReqId ?? null,
            reqLevel: input.reqLevel as OrgUnitLevel,
            voucherModel: VoucherModel.MODEL_20,
            fiscalYearEFY: input.fiscalYearEFY,
            semester: input.semester,
            status: BatchStatus.SUBMITTED,
            totalQuantity: input.totalQuantity,
            unitCost: item.estimatedUnitCost,
            notes: input.notes || null,
            collegeId: input.parentCollegeId ?? req.user!.collegeId,
            departmentId: input.reqLevel === "DEPARTMENT" ? req.user!.departmentId : null,
            itemId: item.id,
            ruleId: input.ruleId ?? null,
            createdById: req.user!.id,
            allocations: {
              create: computed.allocations.map((a) => ({
                targetCollegeId: a.collegeId,
                targetDepartmentId: a.departmentId,
                unitCode: a.unitCode,
                unitName: a.unitName,
                eligibleWeight: a.eligibleWeight,
                exactQuota: a.exactQuota,
                remainder: a.remainder,
                allocatedQty: a.allocatedQty,
              })),
            },
          },
          include: { allocations: true, item: true },
        });
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "DISTRIBUTION_BATCH_CREATED",
        entityType: "RequisitionBatch",
        entityId: batch.id,
        unitLevel: batch.reqLevel,
        collegeId: batch.collegeId,
        departmentId: batch.departmentId,
        details: { batchNumber: batch.batchNumber, totalQuantity: batch.totalQuantity },
      });

      res.status(201).json({ batch });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/batches/:id/approve",
  requireRoles(Role.ADMIN, Role.UNIVERSITY_APPROVER, Role.COLLEGE_APPROVER),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const updated = await prisma.$transaction(async (tx: TxClient) => {
        const batch = await tx.requisitionBatch.findUniqueOrThrow({ where: { id } });
        if (batch.status !== BatchStatus.SUBMITTED) {
          throw new AppError(409, `Batch is ${batch.status}, not awaiting Model 21 approval.`);
        }

        const totalVal = Number(batch.unitCost) * batch.totalQuantity;
        const unitKey = batch.departmentId
          ? `DEPT:${batch.departmentId}`
          : batch.collegeId
          ? `COL:${batch.collegeId}`
          : "UNIV";

        const budget = await tx.efyBudgetAllocation.findUnique({
          where: { unitKey_fiscalYearEFY: { unitKey, fiscalYearEFY: batch.fiscalYearEFY } },
        });
        if (budget && Number(budget.preEncumbered) >= totalVal) {
          await tx.efyBudgetAllocation.update({
            where: { id: budget.id },
            data: {
              preEncumbered: { decrement: totalVal.toFixed(2) },
              encumbered: { increment: totalVal.toFixed(2) },
            },
          });
        }

        return tx.requisitionBatch.update({
          where: { id: batch.id },
          data: {
            status: BatchStatus.MODEL_21_APPROVED,
            voucherModel: VoucherModel.MODEL_21,
            approvedBy: req.user!.fullName,
            approvedAt: new Date(),
          },
        });
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "MODEL_21_APPROVED",
        entityType: "RequisitionBatch",
        entityId: updated.id,
        unitLevel: updated.reqLevel,
        collegeId: updated.collegeId,
        departmentId: updated.departmentId,
      });

      res.json({ batch: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/batches/:id/issue",
  requireRoles(Role.STORE_KEEPER, Role.COLLEGE_APPROVER, Role.ADMIN),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const thresholdSetting = await prisma.systemSetting.findUnique({
        where: { key: "FIXED_ASSET_UNIT_THRESHOLD_ETB" },
      });
      const assetThreshold = Number(thresholdSetting?.value ?? 1000);

      const result = await prisma.$transaction(async (tx: TxClient) => {
        const batch = await tx.requisitionBatch.findUniqueOrThrow({
          where: { id },
          include: { item: true, allocations: true },
        });
        if (batch.status !== BatchStatus.MODEL_21_APPROVED) {
          throw new AppError(409, "Batch must have Model 21 approval before Model 22 issue.");
        }
        if (batch.item.type === ItemType.CONSUMABLE && batch.item.currentStock < batch.totalQuantity) {
          throw new AppError(
            409,
            `Insufficient stock in Central Store. Available: ${batch.item.currentStock}, Needed: ${batch.totalQuantity}.`
          );
        }

        const pinsAssigned: string[] = [];
        let assetSeq = await tx.asset.count();

        for (const alloc of batch.allocations) {
          const voucherRef = `M22-${batch.batchNumber.replace("M20-", "")}-${alloc.unitCode}`;

          if (batch.item.type === ItemType.CONSUMABLE) {
            await applyConsumableMovement(tx, {
              itemId: batch.itemId,
              type: MovementType.OUT,
              quantity: alloc.allocatedQty,
              reason: `Model 22 Distribution to ${alloc.unitCode} (${batch.batchNumber})`,
              performedById: req.user!.id,
            });
          } else {
            const existingAvail = await tx.asset.findMany({
              where: { itemId: batch.itemId, status: AssetStatus.AVAILABLE },
              take: alloc.allocatedQty,
            });

            for (let i = 0; i < alloc.allocatedQty; i++) {
              const needsPin = Number(batch.unitCost) >= assetThreshold;
              const pin = needsPin
                ? `EDU-PIN-${String(++assetSeq).padStart(5, "0")}`
                : undefined;

              if (existingAvail[i]) {
                await tx.asset.update({
                  where: { id: existingAvail[i].id },
                  data: {
                    status: AssetStatus.ISSUED,
                    notes: `Issued to ${alloc.unitName} via ${voucherRef}`,
                    ...(pin ? { pinCode: pin } : {}),
                  },
                });
                await tx.item.update({
                  where: { id: batch.itemId },
                  data: { currentStock: { decrement: 1 } },
                });
              } else {
                const createdAsset = await tx.asset.create({
                  data: {
                    itemId: batch.itemId,
                    assetTag: `TAG-${alloc.unitCode}-${Date.now().toString().slice(-4)}-${i + 1}`,
                    serialNumber: `SN-${voucherRef}-${i + 1}`,
                    condition: AssetCondition.NEW,
                    status: AssetStatus.ISSUED,
                    notes: `Issued to ${alloc.unitName} via ${voucherRef}`,
                    ...(pin ? { pinCode: pin } : {}),
                  },
                });
                await tx.stockMovement.create({
                  data: {
                    itemId: batch.itemId,
                    assetId: createdAsset.id,
                    type: MovementType.OUT,
                    quantityDelta: -1,
                    balanceAfter: batch.item.currentStock,
                    reason: `Model 22 Asset Issue (${voucherRef})`,
                    performedById: req.user!.id,
                    voucherModel: "MODEL_22",
                  },
                });
              }
              if (pin) pinsAssigned.push(pin);
            }
          }

          await tx.distributionAllocation.update({
            where: { id: alloc.id },
            data: { issuedQty: alloc.allocatedQty, voucherRef },
          });
        }

        const totalVal = Number(batch.unitCost) * batch.totalQuantity;
        const unitKey = batch.departmentId
          ? `DEPT:${batch.departmentId}`
          : batch.collegeId
          ? `COL:${batch.collegeId}`
          : "UNIV";

        const budget = await tx.efyBudgetAllocation.findUnique({
          where: { unitKey_fiscalYearEFY: { unitKey, fiscalYearEFY: batch.fiscalYearEFY } },
        });
        if (budget) {
          await tx.efyBudgetAllocation.update({
            where: { id: budget.id },
            data: {
              ...(Number(budget.encumbered) >= totalVal
                ? { encumbered: { decrement: totalVal.toFixed(2) } }
                : {}),
              actualExpenditure: { increment: totalVal.toFixed(2) },
            },
          });
        }

        const updatedBatch = await tx.requisitionBatch.update({
          where: { id: batch.id },
          data: { status: BatchStatus.DISTRIBUTED, voucherModel: VoucherModel.MODEL_22 },
          include: { allocations: true },
        });

        return { batch: updatedBatch, pinsAssigned };
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "MODEL_22_BATCH_DISTRIBUTED",
        entityType: "RequisitionBatch",
        entityId: id,
        unitLevel: result.batch.reqLevel,
        collegeId: result.batch.collegeId,
        departmentId: result.batch.departmentId,
        details: { pinsAssignedCount: result.pinsAssigned.length },
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

export default router;