import { Router } from "express";
import { z } from "zod";
import { PurchaseOrderStatus, Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { recordAudit } from "../lib/audit.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";
import {
  cancelOrRejectPurchaseOrder,
  supplierConfirmAvailability,
  supplierReportPaymentMissing,
} from "../services/procurement.service.js";

const router = Router();
router.use(requireAuth);

router.get(
  "/",
  requireRoles(Role.ADMIN, Role.PROCUREMENT, Role.FINANCE, Role.UNIVERSITY_APPROVER),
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

const supplierSchema = z.object({
  name: z.string().trim().min(2).max(120),
  contactPerson: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
  address: z.string().trim().max(200).optional(),
  cityRegion: z.string().trim().max(100).optional(),
  tinNumber: z.string().trim().max(40).optional(),
  isExternal: z.boolean().default(true),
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
        tinNumber: input.tinNumber || null,
        isExternal: input.isExternal,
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
        ...(input.tinNumber !== undefined ? { tinNumber: input.tinNumber } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    res.json({ supplier });
  } catch (err) {
    next(err);
  }
});

// ==================== SUPPLIER PORTAL ====================

router.get("/portal/orders", requireRoles(Role.SUPPLIER), async (req, res, next) => {
  try {
    if (!req.user!.supplierId) {
      throw new AppError(400, "Account is not linked to a supplier profile.");
    }

    const visibleStatuses: PurchaseOrderStatus[] = [
   PurchaseOrderStatus.PENDING_SUPPLIER_CHECK,
   PurchaseOrderStatus.PENDING_FINANCE,
   PurchaseOrderStatus.FUNDS_TRANSFERRED,
   PurchaseOrderStatus.ORDERED,
   PurchaseOrderStatus.SUPPLIER_DELIVERED,
   PurchaseOrderStatus.PARTIALLY_RECEIVED,
   PurchaseOrderStatus.RECEIVED,
   PurchaseOrderStatus.SUPPLIER_REJECTED,
   PurchaseOrderStatus.CANCELLED,
 ];

    const orders = await prisma.purchaseOrder.findMany({
      where: {
        supplierId: req.user!.supplierId,
        status: { in: visibleStatuses },
      },
      orderBy: { createdAt: "desc" },
      include: {
        supplier: { select: { id: true, name: true, phone: true, email: true, cityRegion: true } },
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
        _count: { select: { messages: true } },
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
  "/portal/orders/:id/unpaid",
  requireRoles(Role.SUPPLIER),
  async (req, res, next) => {
    try {
      const poId = String(req.params.id);
      const { note } = z
        .object({ note: z.string().trim().min(3, "Please explain what is missing").max(300) })
        .parse(req.body);
      const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
      if (!po || po.supplierId !== req.user!.supplierId) {
        throw new AppError(404, "Purchase Order not found for your supplier account.");
      }
      const order = await supplierReportPaymentMissing({
        poId,
        actorId: req.user!.id,
        note,
      });
      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);
router.post(
  "/portal/orders/:id/confirm-available",
  requireRoles(Role.SUPPLIER),
  async (req, res, next) => {
    try {
      const poId = String(req.params.id);
      const { note } = z
        .object({ note: z.string().trim().max(300).optional() })
        .parse(req.body ?? {});

      const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
      if (!po || po.supplierId !== req.user!.supplierId) {
        throw new AppError(404, "Purchase Order not found for your supplier account.");
      }
      if (po.status !== PurchaseOrderStatus.PENDING_SUPPLIER_CHECK) {
        throw new AppError(409, `PO status is ${po.status}, not awaiting availability check.`);
      }

      const updated = await prisma.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: PurchaseOrderStatus.PENDING_FINANCE,
          supplierAcknowledgedAt: new Date(),
          supplierDispatchNote: note || "Available in supplier stock — requesting Finance payment.",
          messages: {
            create: {
              senderId: req.user!.id,
              message: `CONFIRMED AVAILABLE: ${note || "Item is in our stock. Please ask Finance to send payment."}`,
            },
          },
        },
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "SUPPLIER_CONFIRMED_AVAILABILITY",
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
          messages: {
            create: {
              senderId: req.user!.id,
              message: `Order available & acknowledged. Expected delivery: ${expectedDeliveryDate}. Note: ${dispatchNote}`,
            },
          },
        },
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "PO_ACKNOWLEDGED_BY_SUPPLIER",
        entityType: "PurchaseOrder",
        entityId: po.id,
        details: { poNumber: po.poNumber, expectedDeliveryDate },
      });

      res.json({ order: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/portal/orders/:id/request-payment",
  requireRoles(Role.SUPPLIER),
  async (req, res, next) => {
    try {
      const poId = String(req.params.id);
      const { note } = z
        .object({
          note: z
            .string()
            .trim()
            .min(3)
            .max(300)
            .default("Payment has not reached our account yet — please send payment."),
        })
        .parse(req.body ?? {});

      const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
      if (!po || po.supplierId !== req.user!.supplierId) {
        throw new AppError(404, "Purchase Order not found for your supplier account.");
      }
      if (po.status !== "ORDERED" && po.status !== "PARTIALLY_RECEIVED") {
        throw new AppError(409, `Cannot request payment for PO with status ${po.status}.`);
      }

      const updated = await prisma.purchaseOrder.update({
        where: { id: po.id },
        data: {
          supplierPaymentRequestedAt: new Date(),
          paymentIssueNote: note,
          messages: {
            create: {
              senderId: req.user!.id,
              message: `PAYMENT NOT IN BOX / REQUEST PAYMENT: ${note}`,
            },
          },
        },
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "SUPPLIER_REQUESTED_PAYMENT",
        entityType: "PurchaseOrder",
        entityId: po.id,
        details: { poNumber: po.poNumber, note },
      });

      res.json({ order: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/portal/orders/:id/reject",
  requireRoles(Role.SUPPLIER),
  async (req, res, next) => {
    try {
      const poId = String(req.params.id);
      const { reason } = z
        .object({
          reason: z.string().trim().min(3, "Rejection reason is required").max(300),
        })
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
data:
router.post(
  "/portal/orders/:id/dispatch",
  requireRoles(Role.SUPPLIER),
  async (req, res, next) => {
    try {
      const poId = String(req.params.id);
      const input = z
        .object({
          vehicleType: z.string().trim().min(2, "Car / vehicle type is required").max(80),
          vehiclePlate: z.string().trim().min(2, "Vehicle plate is required").max(40),
          driverName: z.string().trim().min(2, "Driver name is required").max(100),
          driverPhone: z.string().trim().min(5, "Driver phone is required").max(40),
          extraInfo: z.string().trim().max(300).optional(),
        })
        .parse(req.body);

      const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
      if (!po || po.supplierId !== req.user!.supplierId) {
        throw new AppError(404, "Purchase Order not found for your supplier account.");
      }
      if (
        po.status !== "ORDERED" &&
        po.status !== "DELIVERY_REQUESTED" &&
        po.status !=="SUPPLIER_DELIVERED"&&
        po.status !== "PARTIALLY_RECEIVED"
      ) {
        throw new AppError(409, `Cannot dispatch order with status ${po.status}.`);
      }

      const carVehicleAndPlate = `${input.vehicleType} - ${input.vehiclePlate}`;

      const updated = await prisma.purchaseOrder.update({
        where: { id: po.id },
        data: {
         
          status: PurchaseOrderStatus.SUPPLIER_DELIVERED,
          supplierDispatchedAt: new Date(),
          deliveryVehicleType: input.vehicleType,
          deliveryVehiclePlate: carVehicleAndPlate,
          deliveryDriverName: input.driverName,
          deliveryDriverPhone: input.driverPhone,
          deliveryExtraInfo: input.extraInfo || null,
          supplierDispatchNote: input.extraInfo || po.supplierDispatchNote,
           
 
          messages: {
            create: {
              senderId: req.user!.id,
              message: `Goods dispatched by ${input.vehicleType} (Plate: ${input.vehiclePlate}) | Driver: ${input.driverName} (${input.driverPhone}). ${input.extraInfo ? `Info: ${input.extraInfo}` : ""}`.trim(),
            },
            
          },
          
        },
      });

      await recordAudit({
        actorId: req.user!.id,
        action: "PO_DISPATCHED_BY_SUPPLIER",
        entityType: "PurchaseOrder",
        entityId: po.id,
        details: { poNumber: po.poNumber, vehicleType: input.vehicleType, vehiclePlate: input.vehiclePlate },
      });

      res.json({ order: updated });
    } catch (err) {
      next(err);
    }
  }
);

// ==================== ORDER COMMUNICATION MESSAGES ====================

router.get("/orders/:id/messages", async (req, res, next) => {
  try {
    if (req.user!.role === Role.STORE_KEEPER) {
      throw new AppError(403, "Storekeeper handles internal inventory only.");
    }
    const poId = String(req.params.id);
    const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
    if (!po) throw new AppError(404, "Purchase order not found.");
    if (req.user!.role === Role.SUPPLIER && po.supplierId !== req.user!.supplierId) {
      throw new AppError(403, "Forbidden");
    }

    await prisma.orderMessage.updateMany({
      where: {
        purchaseOrderId: poId,
        readAt: null,
        senderId: { not: req.user!.id },
      },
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
});

router.post("/orders/:id/messages", async (req, res, next) => {
  try {
    if (req.user!.role === Role.STORE_KEEPER) {
      throw new AppError(403, "Storekeeper handles internal inventory only.");
    }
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
});

export default router;