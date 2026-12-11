import { Router } from "express";
import { z } from "zod";
import { Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";

const router = Router();
router.use(requireAuth);

// Roles allowed to read/post order messages (SUPPLIER is also checked per-PO below)
const orderMessageRoles = [
  Role.SUPPLIER,
  Role.ADMIN,
  Role.PROCUREMENT,
  Role.COLLEGE_APPROVER,
  Role.UNIVERSITY_APPROVER,
  Role.STORE_KEEPER,
];

router.get(
  "/",
  requireRoles(Role.ADMIN, Role.PROCUREMENT, Role.STORE_KEEPER,
    Role.FINANCE , Role.UNIVERSITY_APPROVER),
  async (_req, res, next) => {
    try {
      const suppliers = await prisma.supplier.findMany({
        orderBy: { name: "asc" },
        include: { _count: { select: { purchaseOrders: true } } },
      });
      res.json({ suppliers });
    } catch (err) {
      next(err);
    }
  }
);

// Supplier validation schema including location and external supplier flag
const supplierSchema = z.object({
  name: z.string().trim().min(2).max(120),
  contactPerson: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
  address: z.string().trim().max(200).optional(),
  cityRegion: z.string().trim().max(100).optional(),
  isExternal: z.boolean().default(true),
  tinNumber: z.string().trim().max(40).optional(),
});

router.post("/", requireRoles(Role.ADMIN, Role.PROCUREMENT), async (req, res, next) => {
  try {
    const input = supplierSchema.parse(req.body);
    const supplier = await prisma.supplier.create({
      data: {
        name: input.name,
        contactPerson: input.contactPerson || null,
        phone: input.phone || null,
        email: input.email || null,
        address: input.address || null,
        cityRegion: input.cityRegion || null,
        isExternal: input.isExternal,
        tinNumber: input.tinNumber || null,
      },
    });

    await recordAudit({
      actorId: req.user!.id,
      action: "SUPPLIER_CREATED",
      entityType: "Supplier",
      entityId: supplier.id,
      details: { name: supplier.name },
    });

    res.status(201).json({ supplier });
  } catch (err) {
    next(err);
  }
});
 
router.patch("/:id", requireRoles(Role.ADMIN, Role.PROCUREMENT), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const input = supplierSchema
      .partial()
      .extend({ isActive: z.boolean().optional() })
      .parse(req.body);
    const supplier = await prisma.supplier.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.contactPerson !== undefined ? { contactPerson: input.contactPerson } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.email !== undefined ? { email: input.email || null } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.cityRegion !== undefined ? { cityRegion: input.cityRegion } : {}),
        ...(input.isExternal !== undefined ? { isExternal: input.isExternal } : {}),
        ...(input.tinNumber !== undefined ? { tinNumber: input.tinNumber } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    res.json({ supplier });
  } catch (err) {
    next(err);
  }
});

// Supplier Portal: view ONLY POs addressed to this supplier in active/post-order states
router.get("/portal/orders", requireRoles(Role.SUPPLIER), async (req, res, next) => {
  try {
    if (!req.user!.supplierId) {
      throw new AppError(400, "Account is not linked to a supplier profile.");
    }

    const orders = await prisma.purchaseOrder.findMany({
      where: {
        supplierId: req.user!.supplierId,
        status: {
          in: [
            "ORDERED",
            "PARTIALLY_RECEIVED",
            "RECEIVED",
            "SUPPLIER_REJECTED",
            "CANCELLED",
          ],
        },
      },
      
      orderBy: { createdAt: "desc" },
      include: {
        supplier: { select: { id: true, name: true, phone: true, email: true } },
        lines: {
          include: {
            item: { select: { sku: true, name: true, unit: true, type: true } },
          },
        },
        receipts: {
          orderBy: { receivedAt: "desc" },
          include: {
            receivedBy: { select: { fullName: true } },
            stockMovements: {
              select: { quantityDelta: true, reason: true, item: { select: { name: true } } },
            },
          },
        },
      },
    });

    res.json({
      orders: orders.map((o) => ({
        ...o,
        totalCost: Number(o.totalCost),
        lines: o.lines.map((l) => ({ ...l, unitCost: Number(l.unitCost) })),
      })),
    });
  } catch (err) {
    next(err);
  }
});
router.post(
  "/portal/orders/:id/reject",
  requireRoles(Role.SUPPLIER),
  async (req, res, next) => {
    try {
      const poId = String(req.params.id);
      const { reason } = z
        .object({ reason: z.string().trim().min(3, "Rejection reason is required").max(300) })
        .parse(req.body);

      const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
      if (!po || po.supplierId !== req.user!.supplierId) {
        throw new AppError(404, "Purchase Order not found for your supplier account.");
      }

      const updated = await cancelOrRejectPurchaseOrder({
        poId,
        actorId: req.user!.id,
        isSupplierRejection: true,
        reason,
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "PO_REJECTED_BY_SUPPLIER",
        entityType: "PurchaseOrder",
        entityId: updated.id,
        details: { poNumber: updated.poNumber, reason },
      });

      res.json({ order: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/portal/orders/:id/dispatch",
  requireRoles(Role.SUPPLIER),
  async (req, res, next) => {
    try {
      const poId = String(req.params.id);
      const input = z
        .object({
          driverName: z.string().trim().min(2),
          driverPhone: z.string().trim().min(5),
          vehiclePlate: z.string().trim().min(2),
          note: z.string().trim().max(300).optional(),
        })
        .parse(req.body);

      const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
      if (!po || po.supplierId !== req.user!.supplierId) {
        throw new AppError(404, "Purchase Order not found for your supplier account.");
      }
      if (po.status !== "ORDERED" && po.status !== "PARTIALLY_RECEIVED") {
        throw new AppError(409, `Cannot dispatch order with status ${po.status}.`);
      }

      const updated = await prisma.purchaseOrder.update({
        where: { id: po.id },
        data: {
          supplierDispatchedAt: new Date(),
          deliveryDriverName: input.driverName,
          deliveryDriverPhone: input.driverPhone,
          deliveryVehiclePlate: input.vehiclePlate,
          supplierDispatchNote: input.note || po.supplierDispatchNote,
          messages: {
            create: {
              senderId: req.user!.id,
              message: `Goods dispatched! Driver: ${input.driverName} (${input.driverPhone}), Plate: ${input.vehiclePlate}. ${input.note || ""}`.trim(),
            },
          },
        },
      });

      res.json({ order: updated });
    } catch (err) {
      next(err);
    }
  }
);
// Supplier Portal: Acknowledge PO & set Delivery ETA
router.post(
  "/portal/orders/:id/acknowledge",
  requireRoles(Role.SUPPLIER),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const { expectedDeliveryDate, dispatchNote } = z
        .object({
          expectedDeliveryDate: z.string().min(1, "Expected delivery date is required"),
          dispatchNote: z.string().trim().min(2).max(300),
        })
        .parse(req.body);

      const po = await prisma.purchaseOrder.findUnique({ where: { id } });
      if (!po || po.supplierId !== req.user!.supplierId) {
        throw new AppError(404, "Purchase Order not found for your supplier account.");
      }
      if (po.status !== "ORDERED" && po.status !== "PARTIALLY_RECEIVED") {
        throw new AppError(409, `Cannot acknowledge a PO with status ${po.status}.`);
      }

      const updated = await prisma.purchaseOrder.update({
        where: { id: po.id },
        data: {
          supplierAcknowledgedAt: new Date(),
          supplierExpectedDelivery: new Date(expectedDeliveryDate),
          supplierDispatchNote: dispatchNote,
        },
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "PO_ACKNOWLEDGED_BY_SUPPLIER",
        entityType: "PurchaseOrder",
        entityId: po.id,
        details: { poNumber: po.poNumber, expectedDeliveryDate, dispatchNote },
      });

      res.json({ order: updated });
    } catch (err) {
      next(err);
    }
  }
);

// Order communication: list messages for a PO and mark opposite-party unread messages as read
router.get(
  "/orders/:id/messages",
  requireRoles(...orderMessageRoles),
  async (req, res, next) => {
    try {
      const poId = String(req.params.id);
      const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
      if (!po) throw new AppError(404, "Purchase order not found.");
      if (req.user!.role === Role.SUPPLIER && po.supplierId !== req.user!.supplierId) {
        throw new AppError(403, "Forbidden");
      }
      await prisma.orderMessage.updateMany({
        where: { purchaseOrderId: poId, readAt: null, senderId: { not: req.user!.id } },
        data: { readAt: new Date() },
      });
      const messages = await prisma.orderMessage.findMany({
        where: { purchaseOrderId: poId },
        orderBy: { createdAt: "asc" },
        include: {
          sender: { select: { id: true, fullName: true, role: true, avatarUrl: true } },
        },
      });
      res.json({ messages });
    } catch (err) {
      next(err);
    }
  }
);

// Order communication: post a new message on a PO across authorized internal/supplier roles
router.post(
  "/orders/:id/messages",
  requireRoles(...orderMessageRoles),
  async (req, res, next) => {
    try {
      const poId = String(req.params.id);
      const { message } = z.object({ message: z.string().trim().min(1).max(500) }).parse(req.body);
      const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
      if (!po) throw new AppError(404, "Purchase order not found.");
      if (req.user!.role === Role.SUPPLIER && po.supplierId !== req.user!.supplierId) {
        throw new AppError(403, "Forbidden");
      }
      const created = await prisma.orderMessage.create({
        data: { purchaseOrderId: poId, senderId: req.user!.id, message },
        include: {
          sender: { select: { id: true, fullName: true, role: true, avatarUrl: true } },
        },
      });
      res.status(201).json({ message: created });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

async function cancelOrRejectPurchaseOrder(arg: {
  poId: string;
  actorId: string;
  isSupplierRejection: boolean;
  reason: string;
}) {
  const updated = await prisma.purchaseOrder.update({
    where: { id: arg.poId },
    data: {
      status: "CANCELLED",
      supplierDispatchNote: arg.reason,
    },
  });

  await prisma.orderMessage.create({
    data: {
      purchaseOrderId: arg.poId,
      senderId: arg.actorId,
      message: arg.isSupplierRejection
        ? `Supplier rejected purchase order: ${arg.reason}`
        : `Purchase order cancelled: ${arg.reason}`,
    },
  });

  return updated;
}