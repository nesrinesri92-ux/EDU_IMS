import { Router } from "express";
import { z } from "zod";
import { RequestPriority, RequestStatus, Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";
import {
  actOnApproval,
  cancelRequest,
  confirmRequestReceipt,
  createRequest,
  dispatchPaymentAndDriver,
  getSmallRequestMaxCost,
  processStoreFulfillment,
  resubmitRequest,
  adminDecidePurchase,
   requestAdminPurchaseApproval,
} from "../services/workflow.service.js";


const router = Router();
router.use(requireAuth);

router.use((req, _res, next) => {
  if (req.user!.role === Role.SUPPLIER) {
    return next(new AppError(403, "Suppliers cannot access internal department requests."));
  }
  next();
});

router.get("/settings", async (_req, res, next) => {
  try {
    const smallRequestMaxCost = await getSmallRequestMaxCost();
    res.json({ smallRequestMaxCost });
  } catch (err) {
    next(err);
  }
});

router.patch("/settings", requireRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const { smallRequestMaxCost } = z
      .object({ smallRequestMaxCost: z.coerce.number().min(0) })
      .parse(req.body);

    await prisma.systemSetting.upsert({
      where: { key: "SMALL_REQUEST_MAX_COST" },
      update: { value: String(smallRequestMaxCost) },
      create: {
        key: "SMALL_REQUEST_MAX_COST",
        value: String(smallRequestMaxCost),
        description: "Max estimated cost for small consumable requests to skip College & University approval.",
      },
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "SETTING_UPDATED",
      entityType: "SystemSetting",
      entityId: "SMALL_REQUEST_MAX_COST",
      details: { smallRequestMaxCost },
    });

    res.json({ smallRequestMaxCost });
  } catch (err) {
    next(err);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const user = req.user!;

    // Strict scoping: unapproved department requests are never broadcast outside the department
    let whereClause: Record<string, unknown> = {};
    if (user.role === Role.STAFF) {
      whereClause = { requesterId: user.id };
    } else if (user.role === Role.DEPT_HEAD) {
      whereClause = { departmentId: user.departmentId ?? "__none__" };
    } else if (user.role === Role.COLLEGE_APPROVER) {
      whereClause = {
        collegeId: user.collegeId ?? "__none__",
        status: { notIn: [RequestStatus.PENDING_DEPT_HEAD, RequestStatus.CHANGES_REQUESTED] },
      };
    } else if (
      user.role === Role.UNIVERSITY_APPROVER ||
      user.role === Role.STORE_KEEPER ||
      user.role === Role.PROCUREMENT
    ) {
      whereClause = {
        status: { notIn: [RequestStatus.PENDING_DEPT_HEAD, RequestStatus.CHANGES_REQUESTED] },
      };
    }

    const requests = await prisma.request.findMany({
      where: whereClause,
      orderBy: [{ priority: "desc" }, { submittedAt: "desc" }],
      take: 100,
      include: {
        requester: { select: { id: true, username: true, fullName: true } },
        college: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        lines: {
          include: {
            item: {
              select: { id: true, sku: true, name: true, type: true, unit: true, currentStock: true },
            },
          },
        },
        approvalSteps: {
          orderBy: { createdAt: "asc" },
          include: { actor: { select: { username: true, fullName: true, role: true } } },
        },
      },
    });

    const mapped = requests.map((r) => ({
      ...r,
      totalEstimatedCost: Number(r.totalEstimatedCost),
      lines: r.lines.map((l) => ({
        ...l,
        estimatedUnitCost: Number(l.estimatedUnitCost),
      })),
    }));

    res.json({ requests: mapped });
  } catch (err) {
    next(err);
  }
});

// Enforce request form path only and validate necessity justification & reminder flag
const requestBodySchema = z.object({
  source: z.literal("REQUEST_FORM"),
  purpose: z.string().trim().min(5, "Please describe the purpose (min 5 chars)").max(400),
  necessityJustification: z.string().trim().min(5, "Please justify the necessity (min 5 chars)"),
  remindWhenAvailable: z.boolean().default(false),
  priority: z.enum(["LOW", "NORMAL", "URGENT"]).default("NORMAL"),
  neededByDate: z.string().optional(),
  lines: z
    .array(
      z.object({
        itemId: z.string().min(1),
        quantityRequested: z.coerce.number().int().min(1),
        notes: z.string().trim().max(200).optional(),
      })
    )
    .min(1, "Add at least one item"),
});

router.post("/", async (req, res, next) => {
  try {
    const input = requestBodySchema.parse(req.body);
    const created = await createRequest({
      requesterId: req.user!.id,
      purpose: input.purpose,
      necessityJustification: input.necessityJustification,
      remindWhenAvailable: input.remindWhenAvailable,
      priority: input.priority as RequestPriority,
      neededByDate: input.neededByDate,
      lines: input.lines,
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "REQUEST_SUBMITTED",
      entityType: "Request",
      entityId: created.id,
      details: { requestNumber: created.requestNumber, priority: input.priority },
    });

    res.status(201).json({ request: created });
  } catch (err) {
    next(err);
  }
});

router.put("/:id/resubmit", async (req, res, next) => {
  try {
    const input = requestBodySchema.parse(req.body);
    const updated = await resubmitRequest({
      requestId: String(req.params.id),
      requesterId: req.user!.id,
      purpose: input.purpose,
      priority: input.priority as RequestPriority,
      neededByDate: input.neededByDate,
      lines: input.lines,
    });
    res.json({ request: updated });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/act", async (req, res, next) => {
  try {
    const { action, comment } = z
      .object({
        action: z.enum(["APPROVE", "RETURN", "REJECT"]),
        comment: z.string().trim().max(400).optional(),
      })
      .parse(req.body);

    const updated = await actOnApproval({
      requestId: String(req.params.id),
      actor: req.user!,
      action,
      comment,
    });

    await recordAudit({
      actorId: req.user!.id,
      action: `REQUEST_${action}`,
      entityType: "Request",
      entityId: updated.id,
      details: { nextStatus: updated.status, comment },
    });

    res.json({ request: updated });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/cancel", async (req, res, next) => {
  try {
    const updated = await cancelRequest(String(req.params.id), req.user!.id);
    res.json({ request: updated });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/:id/store-process",
  requireRoles(Role.ADMIN, Role.STORE_KEEPER),
  async (req, res, next) => {
    try {
      const input = z
        .object({
          selectedAssetIdsByLine: z.record(z.string(), z.array(z.string())).optional(),
          comment: z.string().trim().max(300).optional(),
        })
        .parse(req.body ?? {});

      const updated = await processStoreFulfillment({
        requestId: String(req.params.id),
        storeKeeperId: req.user!.id,
        selectedAssetIdsByLine: input.selectedAssetIdsByLine,
        comment: input.comment,
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "STORE_FULFILLMENT_PROCESSED",
        entityType: "Request",
        entityId: updated.id,
        details: { nextStatus: updated.status },
      });

      res.json({ request: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post("/:id/confirm-receipt", async (req, res, next) => {
  try {
    const updated = await confirmRequestReceipt(String(req.params.id), req.user!.id);
    res.json({ request: updated });
  } catch (err) {
    next(err);
  }
});

// Payment & driver dispatch handling for stocked requests
router.post(
  "/:id/payment-driver",
  requireRoles(Role.ADMIN, Role.STORE_KEEPER, Role.PROCUREMENT),
  async (req, res, next) => {
    try {
      const input = z
        .object({
          paymentReference: z.string().trim().min(2),
          driverName: z.string().trim().min(2),
          driverPlate: z.string().trim().min(2),
        })
        .parse(req.body);
      const updated = await dispatchPaymentAndDriver({
        requestId: String(req.params.id),
        actorId: req.user!.id,
        ...input,
      });
      res.json({ request: updated });
    } catch (err) {
      next(err);
    }
  }
);
router.post(
  "/:id/ask-admin-purchase",
  requireRoles(Role.PROCUREMENT),
  async (req, res, next) => {
    try {
      const { comment } = z.object({ comment: z.string().trim().max(300).optional() }).parse(req.body ?? {});
      const updated = await requestAdminPurchaseApproval(String(req.params.id), req.user!.id, comment);
      await recordAudit({
        actorId: req.user!.id,
        action: "PROCUREMENT_ASKED_ADMIN_PURCHASE",
        entityType: "Request",
        entityId: updated.id,
      });
      res.json({ request: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/:id/admin-purchase-decision",
  requireRoles(Role.ADMIN),
  async (req, res, next) => {
    try {
      const { approve, comment } = z
        .object({ approve: z.boolean(), comment: z.string().trim().max(300).optional() })
        .parse(req.body);
      const updated = await adminDecidePurchase(String(req.params.id), req.user!.id, approve, comment);
      await recordAudit({
        actorId: req.user!.id,
        action: approve ? "ADMIN_APPROVED_PURCHASE" : "ADMIN_REJECTED_PURCHASE",
        entityType: "Request",
        entityId: updated.id,
        details: { comment },
      });
      res.json({ request: updated });
    } catch (err) {
      next(err);
    }
  }
);
export default router;