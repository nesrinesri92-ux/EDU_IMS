import { Router } from "express";
import { z } from "zod";
import { PurchaseOrderStatus, Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";
 
import {
  cancelOrRejectPurchaseOrder,
  createPurchaseOrder,
  getProcurementShortages,
  markPurchaseOrderOrdered,
  receivePurchaseOrderGoods,
  transferFundsByFinance,
  adminDecidePoPayment,
 requestAdminPoPaymentApproval,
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
const storeVisibleStatuses: PurchaseOrderStatus[] = [
      PurchaseOrderStatus.ORDERED,
      PurchaseOrderStatus.DELIVERY_REQUESTED,
      PurchaseOrderStatus.SUPPLIER_DELIVERED,
      PurchaseOrderStatus.PARTIALLY_RECEIVED,
      PurchaseOrderStatus.RECEIVED,
    ];
router.get("/orders", async (req, res, next) => {
  try {
    const isStorekeeper = req.user!.role === Role.STORE_KEEPER;
    const storeStatuses: PurchaseOrderStatus[] = [
      PurchaseOrderStatus.ORDERED,
      PurchaseOrderStatus.DELIVERY_REQUESTED,
      PurchaseOrderStatus.SUPPLIER_DELIVERED,
      PurchaseOrderStatus.PARTIALLY_RECEIVED,
      PurchaseOrderStatus.RECEIVED,
      

    ];
 
    const orders = await prisma.purchaseOrder.findMany({
      where: isStorekeeper ? { status: { in: storeStatuses } } : undefined,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        procurementVerifiedReceiptBy: { select: { fullName: true } },
        supplier: { select: { id: true, name: true, phone: true, cityRegion: true } },
        createdBy: { select: { username: true, fullName: true } },
        financeTransferredBy: { select: { fullName: true } },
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
      totalCost: isStorekeeper ? 0 : Number(o.totalCost),
      financeTransferRef: isStorekeeper ? null : o.financeTransferRef,
      lines: o.lines.map((l) => ({
        ...l,
        unitCost: isStorekeeper ? 0 : Number(l.unitCost),
      })),
    }));

    res.json({ orders: mapped });
  } catch (err) {
    next(err);
  }
});

const createPoSchema = z.object({
  askSupplierFirst: z.boolean().default(false),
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
 
router.post("/orders", requireRoles(Role.ADMIN, Role.PROCUREMENT), async (req, res, next) => {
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
  "/orders/:id/mark-ordered",
  requireRoles(Role.PROCUREMENT),
  async (req, res, next) => {
    try {
      const order = await markPurchaseOrderOrdered(String(req.params.id), req.user!.id);

      await recordAudit({
        actorId: req.user!.id,
        action: "PO_PLACED_WITH_SUPPLIER",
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
  "/orders/:id/verify-payment",
  requireRoles(Role.ADMIN, Role.PROCUREMENT),
  async (req, res, next) => {
    try {
      const poId = String(req.params.id);
      const { paidConfirmed, note } = z
        .object({
          paidConfirmed: z.boolean(),
          note: z.string().trim().max(300).optional(),
        })
        .parse(req.body);

      const po = await prisma.purchaseOrder.findUnique({
        where: { id: poId },
        include: { supplier: true },
      });
      if (!po) {
        return res.status(404).json({ error: "Purchase Order not found." });
      }

      const updated = await prisma.purchaseOrder.update({
        where: { id: po.id },
        data: paidConfirmed
          ? {
              paymentVerifiedAt: new Date(),
              paymentIssueNote: null,
              supplierPaymentRequestedAt: null,
              messages: {
                create: {
                  senderId: req.user!.id,
                  message: `Payment confirmed with ${po.supplier.name}. Please deliver the order. ${note || ""}`.trim(),
                },
              },
            }
          : {
              paymentVerifiedAt: null,
              paymentIssueNote: note || "Supplier reports payment not received yet.",
              messages: {
                create: {
                  senderId: req.user!.id,
                  message: `PAYMENT NOT RECEIVED by ${po.supplier.name}. Finance: please verify/send transfer. ${note || ""}`.trim(),
                },
              },
            },
      });

      await recordAudit({
        actorId: req.user!.id,
        action: paidConfirmed ? "PO_PAYMENT_CONFIRMED" : "PO_PAYMENT_NOT_RECEIVED",
        entityType: "PurchaseOrder",
        entityId: po.id,
        details: { poNumber: po.poNumber, paidConfirmed, note },
      });

      res.json({ order: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/orders/:id/cancel",
  requireRoles(Role.ADMIN, Role.PROCUREMENT),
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
  requireRoles(Role.ADMIN, Role.STORE_KEEPER),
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
router.post(
  "/orders/:id/verify-store-receipt",
  requireRoles(Role.PROCUREMENT),
  async (req, res, next) => {
    try {
      const poId = String(req.params.id);
      const po = await prisma.purchaseOrder.findUnique({
        where: { id: poId },
        include: { receipts: true },
      });
      if (!po) return res.status(404).json({ error: "Purchase Order not found." });
      if (po.receipts.length === 0) {
        return res.status(409).json({ error: "Storekeeper has not recorded any delivery receipt yet." });
      }

      const updated = await prisma.purchaseOrder.update({
        where: { id: po.id },
        data: {
          procurementVerifiedReceiptAt: new Date(),
          procurementVerifiedReceiptById: req.user!.id,
          messages: {
            create: {
              senderId: req.user!.id,
              message: `Procurement verified Storekeeper received goods (${po.receipts[0].receiptNumber}).`,
            },
          },
        },
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "PROCUREMENT_VERIFIED_STORE_RECEIPT",
        entityType: "PurchaseOrder",
        entityId: po.id,
        details: { poNumber: po.poNumber },
      });

      res.json({ order: updated });
    } catch (err) {
      next(err);
    }
  }
);
router.post(
  "/orders/:id/ask-admin-payment",
  requireRoles(Role.PROCUREMENT),
  async (req, res, next) => {
    try {
      const order = await requestAdminPoPaymentApproval(String(req.params.id), req.user!.id);
      await recordAudit({
        actorId: req.user!.id,
        action: "PROCUREMENT_ASKED_ADMIN_PO_PAYMENT",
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
export default router;