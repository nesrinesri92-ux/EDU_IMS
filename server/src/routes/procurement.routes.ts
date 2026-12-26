import { Router } from "express";
import { z } from "zod";
import { PurchaseOrderStatus, Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";
import {
  adminDecidePoPayment,
  cancelOrRejectPurchaseOrder,
  createPurchaseOrder,
  financeAskAdminApproval,
  getProcurementShortages,
  paySupplierAfterDelivery,
  procurementAskFinanceForPayment,
  receivePurchaseOrderGoods,
  transferFundsByFinance,
} from "../services/procurement.service.js";

const router = Router();
router.use(
  requireAuth,
  requireRoles(
    Role.ADMIN,
    Role.PROCUREMENT,
    Role.FINANCE,
    Role.STORE_KEEPER,
    Role.UNIVERSITY_APPROVER
  )
);

router.get(
  "/shortages",
  requireRoles(Role.ADMIN, Role.PROCUREMENT, Role.FINANCE, Role.UNIVERSITY_APPROVER),
  async (_req, res, next) => {
    try {
      const shortages = await getProcurementShortages();
      res.json({ shortages });
    } catch (err) {
      next(err);
    }
  }
);

router.get("/orders", async (req, res, next) => {
  try {
    const isStoreKeeper = req.user!.role === Role.STORE_KEEPER;

    const storeVisibleStatuses: PurchaseOrderStatus[] = [
      PurchaseOrderStatus.ORDERED,
      PurchaseOrderStatus.DELIVERY_REQUESTED,
      PurchaseOrderStatus.SUPPLIER_DELIVERED,
      PurchaseOrderStatus.PARTIALLY_RECEIVED,
      PurchaseOrderStatus.RECEIVED,
    ];

    const orders = await prisma.purchaseOrder.findMany({
      where: isStoreKeeper ? { status: { in: storeVisibleStatuses } } : undefined,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        supplier: { select: { id: true, name: true, phone: true, cityRegion: true } },
        createdBy: { select: { username: true, fullName: true } },
        financeTransferredBy: { select: { fullName: true } },
        procurementVerifiedReceiptBy: { select: { fullName: true } },
        lines: {
          include: {
            item: { select: { id: true, sku: true, name: true, type: true, unit: true } },
            requestLine: {
              select: {
                request: { select: { requestNumber: true, collegeId: true } },
              },
            },
          },
        },
        receipts: {
          orderBy: { receivedAt: "desc" },
          include: { receivedBy: { select: { fullName: true } } },
        },
        _count: { select: { messages: true } },
      },
    });

    const mapped = orders.map((o) => ({
      ...o,
      totalCost: isStoreKeeper ? 0 : Number(o.totalCost),
      financeTransferRef: isStoreKeeper ? null : o.financeTransferRef,
      financeTransferredAt: isStoreKeeper ? null : o.financeTransferredAt,
      financeTransferredBy: isStoreKeeper ? null : o.financeTransferredBy,
      paymentVerifiedAt: isStoreKeeper ? null : o.paymentVerifiedAt,
      paymentIssueNote: isStoreKeeper ? null : o.paymentIssueNote,
      lines: o.lines.map((l) => ({
        ...l,
        unitCost: isStoreKeeper ? 0 : Number(l.unitCost),
      })),
    }));

    res.json({ orders: mapped });
  } catch (err) {
    next(err);
  }
});

const createPoSchema = z.object({
  supplierId: z.string().min(1),
  expectedDate: z.string().optional(),
  notes: z.string().trim().max(300).optional(),
  submitForFinance: z.boolean().default(true),
  lines: z
    .array(
      z.object({
        itemId: z.string().min(1),
        requestLineId: z.string().optional(),
        quantityOrdered: z.coerce.number().int().min(1),
        unitCost: z.coerce.number().min(0),
      })
    )
    .min(1),
});

router.post("/orders", requireRoles(Role.PROCUREMENT), async (req, res, next) => {
  try {
    const input = createPoSchema.parse(req.body);
    const po = await createPurchaseOrder({
      ...input,
      createdById: req.user!.id,
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "PO_CREATED",
      entityType: "PurchaseOrder",
      entityId: po.id,
      details: { poNumber: po.poNumber, status: po.status },
    });

    res.status(201).json({ order: po });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/orders/:id/ask-finance",
  requireRoles(Role.PROCUREMENT),
  async (req, res, next) => {
    try {
      const order = await procurementAskFinanceForPayment(String(req.params.id), req.user!.id);
      await recordAudit({
        actorId: req.user!.id,
        action: "PROCUREMENT_ASKED_FINANCE_PAYMENT",
        entityType: "PurchaseOrder",
        entityId: order.id,
        details: { poNumber: order.poNumber },
      });
      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/orders/:id/finance-ask-admin",
  requireRoles(Role.FINANCE),
  async (req, res, next) => {
    try {
      const order = await financeAskAdminApproval(String(req.params.id), req.user!.id);
      await recordAudit({
        actorId: req.user!.id,
        action: "FINANCE_ASKED_ADMIN_APPROVAL",
        entityType: "PurchaseOrder",
        entityId: order.id,
        details: { poNumber: order.poNumber },
      });
      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/orders/:id/admin-approve-payment",
  requireRoles(Role.ADMIN),
  async (req, res, next) => {
    try {
      const { approve, reason } = z
        .object({ approve: z.boolean(), reason: z.string().trim().max(300).optional() })
        .parse(req.body);
      const order = await adminDecidePoPayment(
        String(req.params.id),
        req.user!.id,
        approve,
        reason
      );
      await recordAudit({
        actorId: req.user!.id,
        action: approve ? "ADMIN_APPROVED_PO_PAYMENT" : "ADMIN_REJECTED_PO_PAYMENT",
        entityType: "PurchaseOrder",
        entityId: order.id,
        details: { poNumber: order.poNumber, reason },
      });
      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/orders/:id/finance-transfer",
  requireRoles(Role.FINANCE),
  async (req, res, next) => {
    try {
      const { collegeId, note } = z
        .object({
          collegeId: z.string().nullable().optional(),
          note: z.string().trim().max(300).optional(),
        })
        .parse(req.body ?? {});

      const result = await transferFundsByFinance({
        poId: String(req.params.id),
        financeUserId: req.user!.id,
        collegeId,
        note,
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "FINANCE_FUNDS_TRANSFERRED_TO_PROCUREMENT",
        entityType: "PurchaseOrder",
        entityId: result.order.id,
        details: { poNumber: result.order.poNumber, transferRef: result.transferRef },
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/orders/:id/pay-supplier",
  requireRoles(Role.PROCUREMENT),
  async (req, res, next) => {
    try {
      const order = await paySupplierAfterDelivery(String(req.params.id), req.user!.id);
      await recordAudit({
        actorId: req.user!.id,
        action: "PROCUREMENT_PAID_SUPPLIER_AFTER_DELIVERY",
        entityType: "PurchaseOrder",
        entityId: order.id,
        details: { poNumber: order.poNumber },
      });
      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/orders/:id/cancel",
  requireRoles(Role.PROCUREMENT),
  async (req, res, next) => {
    try {
      const order = await cancelOrRejectPurchaseOrder({
        poId: String(req.params.id),
        actorId: req.user!.id,
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "PO_CANCELLED",
        entityType: "PurchaseOrder",
        entityId: order.id,
        details: { poNumber: order.poNumber },
      });

      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

const receiveSchema = z.object({
  notes: z.string().trim().max(300).optional(),
  lines: z
    .array(
      z.object({
        poLineId: z.string().min(1),
        quantityGood: z.coerce.number().int().min(0),
        quantityDamaged: z.coerce.number().int().min(0).default(0),
        assets: z
          .array(
            z.object({
              assetTag: z.string().trim().min(2),
              serialNumber: z.string().trim().min(2),
            })
          )
          .optional(),
      })
    )
    .min(1),
});

router.post(
  "/orders/:id/receive",
  requireRoles(Role.STORE_KEEPER),
  async (req, res, next) => {
    try {
      const input = receiveSchema.parse(req.body);
      const result = await receivePurchaseOrderGoods({
        poId: String(req.params.id),
        receivedById: req.user!.id,
        notes: input.notes,
        lines: input.lines,
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "GOODS_RECEIVED",
        entityType: "GoodsReceipt",
        entityId: result.receipt.id,
        details: {
          receiptNumber: result.receipt.receiptNumber,
          poNumber: result.purchaseOrder.poNumber,
          poStatus: result.purchaseOrder.status,
        },
      });

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

export default router;