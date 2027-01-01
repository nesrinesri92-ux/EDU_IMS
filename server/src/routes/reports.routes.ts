import { Router } from "express";
import {
  MaintenanceStatus,
  MovementType,
  PurchaseOrderStatus,
  RequestStatus,
  Role,
} from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { recordAudit } from "../lib/audit.js";
import { AppError } from "../lib/errors.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";
import { computeSlaStatus } from "../services/sla.service.js";
const router = Router();
router.use(requireAuth);

function csvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildLast6Months() {
  const now = new Date();
  const months: Array<{ y: number; m: number; label: string }> = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      y: d.getFullYear(),
      m: d.getMonth(),
      label: d.toLocaleString("en-US", { month: "short", year: "2-digit" }),
    });
  }
  return months;
}

router.get("/dashboard", async (req, res, next) => {
  try {
    const user = req.user!;
    const dateFrom =
      typeof req.query.from === "string" && req.query.from ? new Date(req.query.from) : null;
    const dateTo =
      typeof req.query.to === "string" && req.query.to
        ? new Date(`${req.query.to}T23:59:59.999Z`)
        : null;
    const filterCollegeId =
      typeof req.query.collegeId === "string" && req.query.collegeId ? req.query.collegeId : "";

    const months = buildLast6Months();

    const notifications: Array<{
      id: string;
      title: string;
      detail: string;
      targetTab:
        | "requests"
        | "procurement"
        | "catalogue"
        | "assets"
        | "maintenance"
        | "finance"
        | "supplierPortal";
      severity: "info" | "warning";
    }> = [];

// Notify respective College/Dept when a pooled distribution batch is ready/distributed
    const recentBatches = await prisma.requisitionBatch.findMany({
      where: { status: { in: ["MODEL_21_APPROVED", "DISTRIBUTED"] } },
      include: { item: { select: { name: true } }, allocations: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    for (const b of recentBatches) {
      const match = b.allocations.find(
        (a) =>
          (user.role === Role.COLLEGE_APPROVER && a.targetCollegeId === user.collegeId) ||
          (user.role === Role.DEPT_HEAD && a.targetDepartmentId === user.departmentId)
      );
      if (match) {
        notifications.push({
          id: `dist-${b.id}-${match.unitCode}`,
          title: `Distribution Available: ${match.allocatedQty}x ${b.item.name}`,
          detail: `Batch ${b.batchNumber} (${b.voucherModel}) allocated to ${match.unitName}.`,
          targetTab: "requests", // Or add "distribution" to DashboardTarget union
          severity: "info",
        });
      }
    }
    // ==================== 1. SUPPLIER DASHBOARD ====================
    if (user.role === Role.SUPPLIER) {
      const supplierVisibleStatuses: PurchaseOrderStatus[] = [
        PurchaseOrderStatus.PENDING_SUPPLIER_CHECK,
        PurchaseOrderStatus.ORDERED,
        PurchaseOrderStatus.DELIVERY_REQUESTED,
        PurchaseOrderStatus.SUPPLIER_DELIVERED,
        PurchaseOrderStatus.PARTIALLY_RECEIVED,
        PurchaseOrderStatus.RECEIVED,
        PurchaseOrderStatus.SUPPLIER_REJECTED,
        PurchaseOrderStatus.CANCELLED,
      ];

      const [allOrders, unreadMsgs] = user.supplierId
        ? await Promise.all([
            prisma.purchaseOrder.findMany({
              where: {
                supplierId: user.supplierId,
                status: { in: supplierVisibleStatuses },
              },
              include: { lines: { include: { item: { select: { name: true, unit: true } } } } },
              orderBy: { createdAt: "desc" },
            }),
            prisma.orderMessage.findMany({
              where: {
                readAt: null,
                purchaseOrder: { supplierId: user.supplierId },
                sender: { role: { not: Role.SUPPLIER } },
              },
              include: {
                sender: { select: { fullName: true } },
                purchaseOrder: { select: { poNumber: true } },
              },
              take: 8,
            }),
          ])
        : [[], []];

      const orders = allOrders.filter((o) => {
        if (dateFrom && o.createdAt < dateFrom) return false;
        if (dateTo && o.createdAt > dateTo) return false;
        return true;
      });

      const notifications: Array<{
        id: string;
        title: string;
        detail: string;
        targetTab: "supplierPortal";
        severity: "info" | "warning";
      }> = [];

      const availabilityChecks = orders.filter(
        (o) => o.status === PurchaseOrderStatus.PENDING_SUPPLIER_CHECK
      );
      for (const o of availabilityChecks) {
        notifications.push({
          id: `sup-chk-${o.id}`,
          title: `Availability Check Needed: ${o.poNumber}`,
          detail: `Procurement asks if ${o.lines.map((l) => `${l.item.name} × ${l.quantityOrdered}`).join(", ")} is available.`,
          targetTab: "supplierPortal",
          severity: "warning",
        });
      }

      const readyToDeliver = orders.filter(
        (o) =>
          (o.status === PurchaseOrderStatus.ORDERED ||
            o.status === PurchaseOrderStatus.DELIVERY_REQUESTED) &&
          !o.supplierDispatchedAt
      );
      for (const o of readyToDeliver) {
        notifications.push({
          id: `sup-ord-${o.id}`,
          title: `Order Ready for Dispatch: ${o.poNumber}`,
          detail: `Total ${Number(o.totalCost).toLocaleString()} ETB — dispatch with Car & Driver details.`,
          targetTab: "supplierPortal",
          severity: "warning",
        });
      }

      for (const m of unreadMsgs) {
        notifications.push({
          id: `sup-msg-${m.id}`,
          title: `New Message on ${m.purchaseOrder.poNumber}`,
          detail: `${m.sender.fullName}: "${m.message}"`,
          targetTab: "supplierPortal",
          severity: "info",
        });
      }

      const completedPos = orders.filter((o) => o.status === PurchaseOrderStatus.RECEIVED);
      const totalValue = orders.reduce((s, o) => s + Number(o.totalCost), 0);
      const deliveredOrDone = orders.filter(
        (o) =>
          o.status === PurchaseOrderStatus.SUPPLIER_DELIVERED ||
          o.status === PurchaseOrderStatus.RECEIVED
      );

      const barRows = orders.slice(0, 6).map((o) => ({
        code: o.poNumber,
        name: o.poNumber,
        allocated: totalValue || 1,
        spent: Number(o.totalCost),
        requestedValue: Number(o.totalCost),
      }));

      const pieSlices = [
        { label: "Availability Check", count: availabilityChecks.length, color: "#E67E22" },
        { label: "Pending Dispatch", count: readyToDeliver.length, color: "#1A73E8" },
        {
          label: "In Transit / Delivered",
          count: orders.filter((o) => o.status === PurchaseOrderStatus.SUPPLIER_DELIVERED).length,
          color: "#1ABC9C",
        },
        { label: "Completed", count: completedPos.length, color: "#1E8449" },
        {
          label: "Rejected / Cancelled",
          count: orders.filter(
            (o) =>
              o.status === PurchaseOrderStatus.SUPPLIER_REJECTED ||
              o.status === PurchaseOrderStatus.CANCELLED
          ).length,
          color: "#E74C3C",
        },
      ].filter((x) => x.count > 0);

      const monthlySeries = months.map(({ y, m, label }) => {
        const list = orders.filter(
          (o) => o.createdAt.getFullYear() === y && o.createdAt.getMonth() === m
        );
        const ok = list.filter(
          (o) =>
            o.status !== PurchaseOrderStatus.SUPPLIER_REJECTED &&
            o.status !== PurchaseOrderStatus.CANCELLED
        ).length;
        return { month: label, approved: ok, rejected: list.length - ok, total: list.length };
      });

      const stageTreemap = [
        { label: "Checks", count: availabilityChecks.length, color: "#E67E22" },
        { label: "To Dispatch", count: readyToDeliver.length, color: "#1A73E8" },
        { label: "Delivered", count: deliveredOrDone.length, color: "#1ABC9C" },
        { label: "Completed", count: completedPos.length, color: "#1E8449" },
      ];

      return res.json({
        role: user.role,
        notifications,
        roleAnalytics: {
          showCollegeFilter: false,
          collegesList: [],
          chartTitles: {
            bar: "Order Value by Purchase Order (ETB)",
            pie: "My Orders by Status",
            combo: "Monthly Purchase Orders Received",
            treemap: "My Vendor Fulfillment Pipeline",
          },
          kpis: [
            { label: "Assigned POs", value: orders.length, sub: "All orders", pct: 100 },
            { label: "Stock Checks", value: availabilityChecks.length, sub: "Confirm availability", pct: orders.length ? Math.round((availabilityChecks.length / orders.length) * 100) : 0 },
            { label: "Ready to Dispatch", value: readyToDeliver.length, sub: "Send car & driver", pct: orders.length ? Math.round((readyToDeliver.length / orders.length) * 100) : 0 },
            { label: "Completed", value: completedPos.length, sub: "Received by store", pct: orders.length ? Math.round((completedPos.length / orders.length) * 100) : 0 },
            { label: "Total PO Value", value: `${(totalValue / 1000).toFixed(1)}K`, sub: "ETB contracted", pct: 85 },
          ],
          barRows,
          pieSlices,
          monthlySeries,
          stageTreemap,
        },
      });
    }

    // ==================== 2. INTERNAL UNIVERSITY ROLES ====================
    const activeMaintenanceStatuses: MaintenanceStatus[] = [
      MaintenanceStatus.OPEN,
      MaintenanceStatus.IN_PROGRESS,
      MaintenanceStatus.RECEIVED,
      MaintenanceStatus.IN_REPAIR,
    ];

    const [
      items,
      colleges,
      allRequests,
      purchaseOrders,
      heldAssets,
      openMaintenanceCount,
      unreadSupplierMessages,
      stockMovements,
    ] = await Promise.all([
      prisma.item.findMany({
        where: { isActive: true },
        include: { category: { select: { name: true } } },
        orderBy: { name: "asc" },
      }),
      prisma.college.findMany({
        orderBy: { code: "asc" },
        include: { departments: { orderBy: { name: "asc" } } },
      }),
      prisma.request.findMany({
        include: {
          requester: { select: { id: true, fullName: true } },
          college: { select: { id: true, code: true, name: true } },
          department: { select: { id: true, code: true, name: true } },
          lines: { include: { item: { select: { name: true, unit: true } } } },
        },
        orderBy: { submittedAt: "desc" },
      }),
      prisma.purchaseOrder.findMany({
        include: {
          supplier: { select: { name: true } },
          receipts: { select: { id: true } },
          lines: { include: { item: { select: { name: true, unit: true } } } },
        },
        orderBy: { createdAt: "desc" },
      }),
      user.role === Role.STAFF
        ? prisma.asset.findMany({
            where: { currentHolderId: user.id },
            include: { item: { select: { name: true, sku: true } } },
          })
        : Promise.resolve([]),
      prisma.maintenanceRecord.count({
        where: { status: { in: activeMaintenanceStatuses } },
      }),
      prisma.orderMessage.findMany({
        where: {
          readAt: null,
          sender: { role: Role.SUPPLIER },
          purchaseOrder: {
            status: {
              notIn: [
                PurchaseOrderStatus.RECEIVED,
                PurchaseOrderStatus.CANCELLED,
                PurchaseOrderStatus.SUPPLIER_REJECTED,
              ],
            },
          },
        },
        include: {
          sender: { select: { fullName: true } },
          purchaseOrder: { select: { poNumber: true } },
        },
        take: 8,
      }),
      user.role === Role.STORE_KEEPER
        ? prisma.stockMovement.findMany({ orderBy: { createdAt: "desc" }, take: 300 })
        : Promise.resolve([]),
    ]);

    const lowStockItems = items.filter((i) => i.currentStock <= i.reorderLevel);

    const hiddenUnapproved: RequestStatus[] = [
      RequestStatus.PENDING_DEPT_HEAD,
      RequestStatus.CHANGES_REQUESTED,
    ];
    let scopedRequests = allRequests;
    if (user.role === Role.STAFF) {
      scopedRequests = allRequests.filter((r) => r.requesterId === user.id);
    } else if (user.role === Role.DEPT_HEAD) {
      scopedRequests = allRequests.filter((r) => r.departmentId === user.departmentId);
    } else if (user.role === Role.COLLEGE_APPROVER) {
      scopedRequests = allRequests.filter(
        (r) => r.collegeId === user.collegeId && !hiddenUnapproved.includes(r.status)
      );
    } else if (user.role !== Role.ADMIN) {
      scopedRequests = allRequests.filter((r) => !hiddenUnapproved.includes(r.status));
    }

    if (user.role === Role.DEPT_HEAD && user.departmentId) {
      for (const r of scopedRequests.filter((x) => x.status === RequestStatus.PENDING_DEPT_HEAD)) {
        notifications.push({
          id: `req-${r.id}`,
          title: `[${r.priority}] Approval needed: ${r.requestNumber}`,
          detail: `${r.requester.fullName} — ${Number(r.totalEstimatedCost).toLocaleString()} ETB ("${r.purpose}")`,
          targetTab: "requests",
          severity: "warning",
        });
      }
    }

    if (user.role === Role.COLLEGE_APPROVER && user.collegeId) {
      for (const r of scopedRequests.filter((x) => x.status === RequestStatus.PENDING_COLLEGE)) {
        notifications.push({
          id: `req-${r.id}`,
          title: `[${r.priority}] College approval needed: ${r.requestNumber}`,
          detail: `${r.department?.name ?? "Unknown department"} — ${Number(r.totalEstimatedCost).toLocaleString()} ETB`,
          targetTab: "requests",
          severity: "warning",
        });
      }
    }

    if (user.role === Role.UNIVERSITY_APPROVER) {
      for (const r of allRequests) {
  const sla = computeSlaStatus({ sinceDate: r.submittedAt, status: r.status });
  if (sla.isOverdue && (user.role === Role.UNIVERSITY_APPROVER || user.role === Role.ADMIN)) {
    notifications.push({
      id: `sla-${r.id}`,
      title: `OVERDUE (${sla.hoursElapsed}h): ${r.requestNumber}`,
      detail: `Stuck in ${r.status} for ${sla.hoursOverdue}h past 48h SLA.`,
      targetTab: "requests",
      severity: "warning",
    });
  }
}
      for (const r of scopedRequests.filter((x) => x.status === RequestStatus.PENDING_UNIVERSITY)) {
        notifications.push({
          id: `req-${r.id}`,
          title: `[${r.priority}] University approval needed: ${r.requestNumber}`,
          detail: `${r.college?.code ?? "Unknown college"} / ${r.department?.name ?? "Unknown department"} — ${Number(r.totalEstimatedCost).toLocaleString()} ETB`,
          targetTab: "requests",
          severity: "warning",
        });
      }
    }

    if (user.role === Role.ADMIN) {
      for (const r of allRequests.filter((x) => x.status === RequestStatus.PENDING_ADMIN_PURCHASE)) {
        notifications.push({
          id: `adm-po-${r.id}`,
          title: `Admin Purchase Approval Needed: ${r.requestNumber}`,
          detail: `Procurement asks approval to purchase for ${r.college?.code ?? "Unknown college"} (${Number(r.totalEstimatedCost).toLocaleString()} ETB).`,
          targetTab: "requests",
          severity: "warning",
        });
      }
      for (const po of purchaseOrders.filter(
        (p) => p.receipts.length > 0 && p.adminPaymentRequestedAt && !p.adminPaymentApprovedAt
      )) {
        notifications.push({
          id: `adm-pay-${po.id}`,
          title: `Finance Asks Approval to Transfer: ${po.poNumber}`,
          detail: `Goods received in store. Approve ${po.supplier.name} (${Number(po.totalCost).toLocaleString()} ETB).`,
          targetTab: "procurement",
          severity: "warning",
        });
      }
      
    }

    if (user.role === Role.FINANCE) {
      for (const po of purchaseOrders.filter(
        (p) => p.receipts.length > 0 && p.procurementVerifiedReceiptAt && !p.adminPaymentRequestedAt
      )) {
        notifications.push({
          id: `fin-ask-${po.id}`,
          title: `Procurement Asks Payment (Ask Admin): ${po.poNumber}`,
          detail: `${po.supplier.name} — ${Number(po.totalCost).toLocaleString()} ETB`,
          targetTab: "finance",
          severity: "warning",
        });
      }
      for (const po of purchaseOrders.filter(
        (p) => p.adminPaymentApprovedAt && !p.financeTransferredAt
      )) {
        notifications.push({
          id: `fin-trf-${po.id}`,
          title: `Admin Approved — Transfer Funds: ${po.poNumber}`,
          detail: `Transfer ${Number(po.totalCost).toLocaleString()} ETB to Procurement.`,
          targetTab: "finance",
          severity: "info",
        });
      }
      for (const po of purchaseOrders.filter(
        (p) =>
          p.supplierPaymentRequestedAt &&
          !p.supplierPaidAt &&
          p.status !== PurchaseOrderStatus.CANCELLED &&
          p.status !== PurchaseOrderStatus.SUPPLIER_REJECTED
      )) {
        notifications.push({
          id: `fin-payreq-${po.id}`,
          title: `Supplier Requests Payment: ${po.poNumber}`,
          detail: po.paymentIssueNote || `${po.supplier.name} requests payment.`,
          targetTab: "finance",
          severity: "warning",
        });
      }
    }

    const storeActionStatuses: RequestStatus[] = [
      RequestStatus.APPROVED_FOR_STORE,
      RequestStatus.PARTIALLY_ISSUED,
      RequestStatus.READY_FOR_ISSUE,
    ];
    const storeIssueRequests = allRequests.filter((x) => storeActionStatuses.includes(x.status));
    const storeDeliveries = purchaseOrders.filter(
      (p) =>
        p.status === PurchaseOrderStatus.SUPPLIER_DELIVERED ||
        p.status === PurchaseOrderStatus.DELIVERY_REQUESTED ||
        p.status === PurchaseOrderStatus.ORDERED ||
        p.status === PurchaseOrderStatus.PARTIALLY_RECEIVED
    );

    if (user.role === Role.STORE_KEEPER) {
      for (const r of storeIssueRequests) {
        notifications.push({
          id: `store-${r.id}`,
          title: `Issue Inventory: ${r.requestNumber}`,
          detail: `Requester: ${r.requester.fullName} (${r.college?.code ?? "Unassigned"})`,
          targetTab: "requests",
          severity: "warning",
        });
      }
      for (const po of storeDeliveries.filter(
        (p) =>
          p.status === PurchaseOrderStatus.SUPPLIER_DELIVERED ||
          p.status === PurchaseOrderStatus.DELIVERY_REQUESTED ||
          p.status === PurchaseOrderStatus.ORDERED
      )) {
        notifications.push({
          id: `deliv-${po.id}-${po.status}`,
          title:
            po.status === PurchaseOrderStatus.SUPPLIER_DELIVERED || po.supplierDispatchedAt
              ? `Incoming Delivery Truck: ${po.poNumber}`
              : `Expected Delivery Order: ${po.poNumber}`,
          detail: `${po.deliveryVehicleType || "Supplier Delivery"} (${po.deliveryVehiclePlate || "Pending Plate"}) — Driver: ${po.deliveryDriverName || po.supplier.name}`,
          targetTab: "procurement",
          severity: po.status === PurchaseOrderStatus.SUPPLIER_DELIVERED ? "warning" : "info",
        });
      }
      if (lowStockItems.length > 0) {
        notifications.push({
          id: "low-stock-summary",
          title: `${lowStockItems.length} item(s) at or below reorder level`,
          detail: lowStockItems.map((i) => `${i.name} (${i.currentStock}/${i.reorderLevel})`).join(", "),
          targetTab: "catalogue",
          severity: "warning",
        });
      }
      if (openMaintenanceCount > 0) {
        notifications.push({
          id: "maint-summary",
          title: `${openMaintenanceCount} open service/garage maintenance ticket(s)`,
          detail: "Click to view Maintenance Reception & Garage Care logs.",
          targetTab: "maintenance",
          severity: "info",
        });
      }
    }

    if (user.role === Role.PROCUREMENT) {
      for (const r of allRequests.filter(
        (x) =>
          x.status === RequestStatus.ADMIN_APPROVED_FOR_PO &&
          x.lines.some((l) => l.quantityRequested - l.quantityIssued - l.quantityProcured > 0)
      )) {
        notifications.push({
          id: `adm-ok-${r.id}`,
          title: `Admin Approved Purchase: ${r.requestNumber}`,
          detail: "You can now create a Purchase Order to a Supplier.",
          targetTab: "procurement",
          severity: "info",
        });
      }
      for (const po of purchaseOrders.filter(
        (p) => p.receipts.length > 0 && !p.procurementVerifiedReceiptAt && !p.supplierPaidAt
      )) {
        notifications.push({
          id: `ask-fin-${po.id}`,
          title: `Storekeeper Received ${po.poNumber} — Ask Finance`,
          detail: "Goods arrived in store. Click Ask Finance for Payment.",
          targetTab: "procurement",
          severity: "info",
        });
      }
      for (const po of purchaseOrders.filter(
        (p) => p.financeTransferredAt && !p.supplierPaidAt
      )) {
        notifications.push({
          id: `pay-now-${po.id}`,
          title: `Finance Transferred Funds — Pay Supplier: ${po.poNumber}`,
          detail: `Ref ${po.financeTransferRef}. Click Pay Supplier.`,
          targetTab: "procurement",
          severity: "info",
        });
      }
      for (const po of purchaseOrders.filter(
        (p) =>
          p.supplierPaymentRequestedAt &&
          !p.supplierPaidAt &&
          p.status !== PurchaseOrderStatus.CANCELLED &&
          p.status !== PurchaseOrderStatus.SUPPLIER_REJECTED
      )) {
        notifications.push({
          id: `proc-payreq-${po.id}`,
          title: `Supplier Requests Payment: ${po.poNumber}`,
          detail: po.paymentIssueNote || `${po.supplier.name} asks for payment.`,
          targetTab: "procurement",
          severity: "warning",
        });
      }
      for (const po of purchaseOrders.filter((p) => p.status === PurchaseOrderStatus.SUPPLIER_REJECTED)) {
        notifications.push({
          id: `srej-${po.id}`,
          title: `Supplier Rejected ${po.poNumber}`,
          detail: po.supplierRejectionReason || "Re-order with another supplier.",
          targetTab: "procurement",
          severity: "warning",
        });
      }
      const shortages = allRequests.filter(
        (r) =>
          (r.status === RequestStatus.AWAITING_PROCUREMENT ||
            r.status === RequestStatus.PARTIALLY_ISSUED) &&
          r.lines.some((l) => l.quantityRequested - l.quantityIssued - l.quantityProcured > 0)
      );
      for (const r of shortages) {
        notifications.push({
          id: `proc-${r.id}`,
          title: `Procurement shortage: ${r.requestNumber}`,
          detail: `${r.college?.code ?? "Unknown college"} / ${r.department?.name ?? "Unknown department"} needs Admin approval / supplier ordering.`,
          targetTab: "procurement",
          severity: "warning",
        });
      }
      for (const m of unreadSupplierMessages) {
        notifications.push({
          id: `smsg-${m.id}`,
          title: `Message from Supplier (${m.purchaseOrder.poNumber})`,
          detail: `${m.sender.fullName}: "${m.message}"`,
          targetTab: "procurement",
          severity: "info",
        });
      }
    }

    for (const r of scopedRequests.filter(
      (x) => x.requesterId === user.id && x.status === RequestStatus.CHANGES_REQUESTED
    )) {
      notifications.push({
        id: `ret-${r.id}`,
        title: `Changes requested on ${r.requestNumber}`,
        detail: "An approver returned your request for updates.",
        targetTab: "requests",
        severity: "warning",
      });
    }
    for (const r of scopedRequests.filter(
      (x) => x.requesterId === user.id && x.status === RequestStatus.READY_FOR_ISSUE && x.reminderNotifiedAt
    )) {
      notifications.push({
        id: `rem-${r.id}`,
        title: `Material Now Available: ${r.requestNumber}`,
        detail: "The item you requested has arrived in store.",
        targetTab: "requests",
        severity: "info",
      });
    }
    for (const r of scopedRequests.filter(
      (x) => x.requesterId === user.id && x.status === RequestStatus.ISSUED_PENDING_CONFIRMATION
    )) {
      notifications.push({
        id: `conf-${r.id}`,
        title: `Confirm physical receipt for ${r.requestNumber}`,
        detail: "Central Store issued your items. Please confirm receipt.",
        targetTab: "requests",
        severity: "info",
      });
    }

    const issuedStatuses: RequestStatus[] = [
      RequestStatus.PARTIALLY_ISSUED,
      RequestStatus.PAYMENT_AND_DRIVER,
      RequestStatus.ISSUED_PENDING_CONFIRMATION,
      RequestStatus.COMPLETED,
    ];

    const usageBreakdown =
      user.role === Role.DEPT_HEAD
        ? colleges
            .flatMap((c) => c.departments)
            .filter((d) => d.id === user.departmentId)
            .map((dept) => {
              const deptReqs = scopedRequests.filter((r) => r.departmentId === dept.id);
              const issuedReqs = deptReqs.filter((r) => issuedStatuses.includes(r.status));
              let units = 0;
              let value = 0;
              for (const r of issuedReqs) {
                for (const l of r.lines) {
                  units += l.quantityIssued;
                  value += l.quantityIssued * Number(l.estimatedUnitCost);
                }
              }
              return {
                id: dept.id,
                code: dept.code,
                name: `${dept.name} (My Dept)`,
                totalRequests: deptReqs.length,
                completedRequests: deptReqs.filter((r) => r.status === RequestStatus.COMPLETED).length,
                totalUnitsIssued: units,
                totalIssuedValue: value,
              };
            })
        : user.role === Role.COLLEGE_APPROVER
        ? colleges
            .filter((c) => c.id === user.collegeId)
            .flatMap((c) => c.departments)
            .map((dept) => {
              const deptReqs = scopedRequests.filter((r) => r.departmentId === dept.id);
              const issuedReqs = deptReqs.filter((r) => issuedStatuses.includes(r.status));
              let units = 0;
              let value = 0;
              for (const r of issuedReqs) {
                for (const l of r.lines) {
                  units += l.quantityIssued;
                  value += l.quantityIssued * Number(l.estimatedUnitCost);
                }
              }
              return {
                id: dept.id,
                code: dept.code,
                name: dept.name,
                totalRequests: deptReqs.length,
                completedRequests: deptReqs.filter((r) => r.status === RequestStatus.COMPLETED).length,
                totalUnitsIssued: units,
                totalIssuedValue: value,
              };
            })
        : user.role === Role.STORE_KEEPER
        ? []
        : colleges.map((col) => {
            const colReqs = allRequests.filter((r) => r.collegeId === col.id);
            const issuedReqs = colReqs.filter((r) => issuedStatuses.includes(r.status));
            let units = 0;
            let value = 0;
            for (const r of issuedReqs) {
              for (const l of r.lines) {
                units += l.quantityIssued;
                value += l.quantityIssued * Number(l.estimatedUnitCost);
              }
            }
            return {
              id: col.id,
              code: col.code,
              name: col.name,
              totalRequests: colReqs.length,
              completedRequests: colReqs.filter((r) => r.status === RequestStatus.COMPLETED).length,
              totalUnitsIssued: units,
              totalIssuedValue: value,
            };
          });

    // ==================== UNIVERSAL ROLE-RESPECTING ANALYTICS ====================
    const filteredReqs = scopedRequests.filter((r) => {
      if (filterCollegeId && r.collegeId !== filterCollegeId) return false;
      if (dateFrom && r.submittedAt < dateFrom) return false;
      if (dateTo && r.submittedAt > dateTo) return false;
      return true;
    });

    const filteredPos = purchaseOrders.filter((p) => {
      if (dateFrom && p.createdAt < dateFrom) return false;
      if (dateTo && p.createdAt > dateTo) return false;
      return true;
    });

    const completedReqs = filteredReqs.filter((r) => r.status === RequestStatus.COMPLETED);
    const rejectedReqs = filteredReqs.filter(
      (r) => r.status === RequestStatus.REJECTED || r.status === RequestStatus.CANCELLED
    );
    const excludedStatuses: RequestStatus[] = [
      RequestStatus.PENDING_DEPT_HEAD,
      RequestStatus.CHANGES_REQUESTED,
      RequestStatus.REJECTED,
      RequestStatus.CANCELLED,
    ];
    const approvedOrDone = filteredReqs.filter((r) => !excludedStatuses.includes(r.status));
    const approvalRatePct =
      filteredReqs.length > 0 ? Math.round((approvedOrDone.length / filteredReqs.length) * 100) : 100;

    const avgHours =
      completedReqs.length > 0
        ? Math.round(
            completedReqs.reduce((sum, r) => {
              const end = r.completedAt ? r.completedAt.getTime() : r.updatedAt.getTime();
              return sum + Math.max(1, (end - r.submittedAt.getTime()) / 3600000);
            }, 0) / completedReqs.length
          )
        : 0;
    const avgTurnaroundLabel = avgHours >= 24 ? `${Math.round(avgHours / 24)} Days` : `${avgHours} Hrs`;

    const inApprovalStatuses: RequestStatus[] = [
      RequestStatus.PENDING_DEPT_HEAD,
      RequestStatus.PENDING_COLLEGE,
      RequestStatus.PENDING_UNIVERSITY,
      RequestStatus.PENDING_ADMIN_PURCHASE,
    ];
    const inProcStatuses: RequestStatus[] = [
      RequestStatus.AWAITING_PROCUREMENT,
      RequestStatus.PARTIALLY_ISSUED,
      RequestStatus.ADMIN_APPROVED_FOR_PO,
    ];
    const inStoreStatuses: RequestStatus[] = [
      RequestStatus.APPROVED_FOR_STORE,
      RequestStatus.READY_FOR_ISSUE,
      RequestStatus.ISSUED_PENDING_CONFIRMATION,
      RequestStatus.PAYMENT_AND_DRIVER,
    ];

    const inApprovalCount = filteredReqs.filter((r) => inApprovalStatuses.includes(r.status)).length;
    const inProcCount = filteredReqs.filter((r) => inProcStatuses.includes(r.status)).length;
    const inStoreCount = filteredReqs.filter((r) => inStoreStatuses.includes(r.status)).length;

    const defaultPie = [
      { label: "Completed", count: completedReqs.length, color: "#1E8449" },
      { label: "In Approvals", count: inApprovalCount, color: "#F1C40F" },
      { label: "In Store", count: inStoreCount, color: "#1A73E8" },
      { label: "Procurement", count: inProcCount, color: "#E67E22" },
      { label: "Rejected", count: rejectedReqs.length, color: "#E74C3C" },
    ].filter((x) => x.count > 0);

    const defaultMonthly = months.map(({ y, m, label }) => {
      const list = filteredReqs.filter(
        (r) => r.submittedAt.getFullYear() === y && r.submittedAt.getMonth() === m
      );
      const approved = list.filter(
        (r) => r.status !== RequestStatus.REJECTED && r.status !== RequestStatus.CANCELLED
      ).length;
      return { month: label, approved, rejected: list.length - approved, total: list.length };
    });

    let roleAnalytics;

    if (user.role === Role.STORE_KEEPER) {
      const catCounts = new Map<string, number>();
      for (const it of items) {
        catCounts.set(it.category.name, (catCounts.get(it.category.name) ?? 0) + it.currentStock);
      }
      const barRows = Array.from(catCounts.entries()).map(([cat, qty]) => ({
        code: cat.slice(0, 8),
        name: cat,
        allocated: qty || 1,
        spent: qty,
        requestedValue: qty,
      }));
      const healthyCount = items.length - lowStockItems.length;
      const pieSlices = [
        { label: "Healthy Stock", count: healthyCount, color: "#1E8449" },
        { label: "Low Stock", count: lowStockItems.length, color: "#E74C3C" },
      ].filter((x) => x.count > 0);
      const movSeries = months.map(({ y, m, label }) => {
        const list = stockMovements.filter(
          (mv) => mv.createdAt.getFullYear() === y && mv.createdAt.getMonth() === m
        );
        const inCnt = list.filter((mv) => mv.type === MovementType.IN || mv.type === MovementType.RETURN).length;
        const outCnt = list.filter((mv) => mv.type === MovementType.OUT || mv.type === MovementType.DAMAGE).length;
        return { month: label, approved: inCnt, rejected: outCnt, total: list.length };
      });
      const healthPct = items.length > 0 ? Math.round((healthyCount / items.length) * 100) : 100;

      roleAnalytics = {
        showCollegeFilter: false,
        collegesList: [],
        chartTitles: {
          bar: "Current Stock Units by Category",
          pie: "Inventory Health Status",
          combo: "Monthly Stock Movements (IN vs OUT)",
          treemap: "Storekeeper Daily Workload",
        },
        kpis: [
          { label: "Ready to Issue", value: storeIssueRequests.length, sub: "Staff requests", pct: storeIssueRequests.length ? 80 : 15 },
          { label: "Incoming Trucks", value: storeDeliveries.length, sub: "Physical deliveries", pct: storeDeliveries.length ? 75 : 15 },
          { label: "Stock Health", value: `${healthPct}%`, sub: `${healthyCount}/${items.length} OK`, pct: healthPct },
          { label: "Low-Stock Alerts", value: lowStockItems.length, sub: "Need restocking", pct: items.length ? Math.round((lowStockItems.length / items.length) * 100) : 0 },
          { label: "Open Maintenance", value: openMaintenanceCount, sub: "Garage & service", pct: openMaintenanceCount ? 60 : 10 },
        ],
        barRows,
        pieSlices,
        monthlySeries: movSeries,
        stageTreemap: [
          { label: "To Issue", count: storeIssueRequests.length, color: "#1A73E8" },
          { label: "Deliveries", count: storeDeliveries.length, color: "#1ABC9C" },
          { label: "Low Stock", count: lowStockItems.length, color: "#E74C3C" },
          { label: "Maintenance", count: openMaintenanceCount, color: "#E67E22" },
        ],
      };
    } else if (user.role === Role.PROCUREMENT) {
      const supTotals = new Map<string, number>();
      for (const po of filteredPos) {
        supTotals.set(po.supplier.name, (supTotals.get(po.supplier.name) ?? 0) + Number(po.totalCost));
      }
      const barRows = Array.from(supTotals.entries()).map(([sup, val]) => ({
        code: sup.split(" ")[0],
        name: sup,
        allocated: val || 1,
        spent: val,
        requestedValue: val,
      }));
      const openShortages = allRequests.filter(
        (r) =>
          (r.status === RequestStatus.AWAITING_PROCUREMENT ||
            r.status === RequestStatus.PARTIALLY_ISSUED ||
            r.status === RequestStatus.ADMIN_APPROVED_FOR_PO) &&
          r.lines.some((l) => l.quantityRequested - l.quantityIssued - l.quantityProcured > 0)
      ).length;
      const readyToPay = filteredPos.filter((p) => p.financeTransferredAt && !p.supplierPaidAt).length;
      const paidPos = filteredPos.filter((p) => Boolean(p.supplierPaidAt)).length;
      const totalPoVal = filteredPos.reduce((s, p) => s + Number(p.totalCost), 0);

      const poPie = [
        { label: "Supplier Check", count: filteredPos.filter((p) => p.status === PurchaseOrderStatus.PENDING_SUPPLIER_CHECK).length, color: "#E67E22" },
        { label: "Ordered / Transit", count: filteredPos.filter((p) => p.status === PurchaseOrderStatus.ORDERED || p.status === PurchaseOrderStatus.SUPPLIER_DELIVERED).length, color: "#9B59B6" },
        { label: "Store Received", count: filteredPos.filter((p) => p.receipts.length > 0 && !p.supplierPaidAt).length, color: "#1ABC9C" },
        { label: "Paid to Supplier", count: paidPos, color: "#1E8449" },
      ].filter((x) => x.count > 0);

      const poMonthly = months.map(({ y, m, label }) => {
        const list = filteredPos.filter((p) => p.createdAt.getFullYear() === y && p.createdAt.getMonth() === m);
        const ok = list.filter((p) => p.status !== PurchaseOrderStatus.CANCELLED && p.status !== PurchaseOrderStatus.SUPPLIER_REJECTED).length;
        return { month: label, approved: ok, rejected: list.length - ok, total: list.length };
      });

      roleAnalytics = {
        showCollegeFilter: false,
        collegesList: [],
        chartTitles: {
          bar: "Purchase Order Spend by Supplier (ETB)",
          pie: "Purchase Orders by Stage",
          combo: "Monthly Purchase Order Volume",
          treemap: "Procurement Action Funnel",
        },
        kpis: [
          { label: "Open Shortages", value: openShortages, sub: "Need Admin / PO", pct: openShortages ? 75 : 15 },
          { label: "Total POs", value: filteredPos.length, sub: "All orders", pct: 100 },
          { label: "Ready to Pay", value: readyToPay, sub: "Funds ready", pct: filteredPos.length ? Math.round((readyToPay / filteredPos.length) * 100) : 0 },
          { label: "Paid Orders", value: paidPos, sub: "Settled after GRN", pct: filteredPos.length ? Math.round((paidPos / filteredPos.length) * 100) : 0 },
          { label: "Total PO Spend", value: `${(totalPoVal / 1000).toFixed(1)}K`, sub: "ETB contracted", pct: 80 },
        ],
        barRows,
        pieSlices: poPie,
        monthlySeries: poMonthly,
        stageTreemap: [
          { label: "Shortages", count: openShortages, color: "#E67E22" },
          { label: "Supplier Check", count: filteredPos.filter((p) => p.status === PurchaseOrderStatus.PENDING_SUPPLIER_CHECK).length, color: "#312E81" },
          { label: "Ordered", count: filteredPos.filter((p) => p.status === PurchaseOrderStatus.ORDERED || p.status === PurchaseOrderStatus.SUPPLIER_DELIVERED).length, color: "#9B59B6" },
          { label: "Store GRN", count: filteredPos.filter((p) => p.receipts.length > 0 && !p.supplierPaidAt).length, color: "#1ABC9C" },
          { label: "Paid", count: paidPos, color: "#1E8449" },
        ],
      };
    } else if (user.role === Role.STAFF) {
      const itemMap = new Map<string, number>();
      for (const r of filteredReqs) {
        for (const l of r.lines) {
          itemMap.set(l.item.name, (itemMap.get(l.item.name) ?? 0) + l.quantityRequested * Number(l.estimatedUnitCost));
        }
      }
      const barRows = Array.from(itemMap.entries())
        .slice(0, 6)
        .map(([name, val]) => ({
          code: name.slice(0, 10),
          name,
          allocated: val || 1,
          spent: val,
          requestedValue: val,
        }));

      roleAnalytics = {
        showCollegeFilter: false,
        collegesList: [],
        chartTitles: {
          bar: "My Requested Value by Item (ETB)",
          pie: "My Requests by Status",
          combo: "My Monthly Request Activity",
          treemap: "My Request Pipeline",
        },
        kpis: [
          { label: "My Requests", value: filteredReqs.length, sub: "Submitted by me", pct: 100 },
          { label: "Completed", value: completedReqs.length, sub: "Received & closed", pct: filteredReqs.length ? Math.round((completedReqs.length / filteredReqs.length) * 100) : 0 },
          { label: "Pending Store / PO", value: inStoreCount + inProcCount, sub: "Being fulfilled", pct: filteredReqs.length ? Math.round(((inStoreCount + inProcCount) / filteredReqs.length) * 100) : 0 },
          { label: "Approval Rate", value: `${approvalRatePct}%`, sub: "Approved requests", pct: approvalRatePct },
          { label: "Held Assets", value: heldAssets.length, sub: "Assigned to me", pct: heldAssets.length ? 70 : 10 },
        ],
        barRows,
        pieSlices: defaultPie,
        monthlySeries: defaultMonthly,
        stageTreemap: [
          { label: "Approvals", count: inApprovalCount, color: "#F1C40F" },
          { label: "Store", count: inStoreCount, color: "#1A73E8" },
          { label: "Procurement", count: inProcCount, color: "#E67E22" },
          { label: "Completed", count: completedReqs.length, color: "#1E8449" },
        ],
      };
    } else if (user.role === Role.DEPT_HEAD) {
      const byStaff = new Map<string, number>();
      for (const r of filteredReqs) {
        byStaff.set(r.requester.fullName, (byStaff.get(r.requester.fullName) ?? 0) + Number(r.totalEstimatedCost));
      }
      const barRows = Array.from(byStaff.entries())
        .slice(0, 6)
        .map(([person, val]) => ({
          code: person.split(" ")[0],
          name: person,
          allocated: val || 1,
          spent: val,
          requestedValue: val,
        }));
      const pendingMy = filteredReqs.filter((r) => r.status === RequestStatus.PENDING_DEPT_HEAD).length;
      const totalDeptVal = filteredReqs.reduce((s, r) => s + Number(r.totalEstimatedCost), 0);

      roleAnalytics = {
        showCollegeFilter: false,
        collegesList: [],
        chartTitles: {
          bar: "My Department Requested Value by Staff (ETB)",
          pie: "Department Requests by Status",
          combo: "Department Monthly Approved vs Rejected",
          treemap: "Department Request Stages",
        },
        kpis: [
          { label: "Dept Requests", value: filteredReqs.length, sub: "My dept only", pct: 100 },
          { label: "Needs My Approval", value: pendingMy, sub: "Waiting on Dept Head", pct: filteredReqs.length ? Math.round((pendingMy / filteredReqs.length) * 100) : 0 },
          { label: "Dept Completed", value: completedReqs.length, sub: "Fulfilled", pct: filteredReqs.length ? Math.round((completedReqs.length / filteredReqs.length) * 100) : 0 },
          { label: "Approval Ratio", value: `${approvalRatePct}%`, sub: "Passed dept gate", pct: approvalRatePct },
          { label: "Avg Turnaround", value: avgTurnaroundLabel, sub: "Submit to close", pct: 70 },
          { label: "Dept Est. Value", value: `${(totalDeptVal / 1000).toFixed(1)}K`, sub: "ETB requested", pct: 78 },
        ],
        barRows,
        pieSlices: defaultPie,
        monthlySeries: defaultMonthly,
        stageTreemap: [
          { label: "Dept Review", count: pendingMy, color: "#F1C40F" },
          { label: "Higher Approval", count: inApprovalCount - pendingMy, color: "#4F46E5" },
          { label: "Store / PO", count: inStoreCount + inProcCount, color: "#1A73E8" },
          { label: "Completed", count: completedReqs.length, color: "#1E8449" },
        ],
      };
    } else if (user.role === Role.COLLEGE_APPROVER) {
      const myCollege = colleges.find((c) => c.id === user.collegeId);
      const barRows = (myCollege?.departments ?? []).map((d) => {
        const val = filteredReqs
          .filter((r) => r.departmentId === d.id)
          .reduce((s, r) => s + Number(r.totalEstimatedCost), 0);
        return { code: d.code, name: d.name, allocated: val || 1, spent: val, requestedValue: val };
      });
      const colAllocated = Number(myCollege?.allocatedBudget ?? 0);
      const colSpent = Number(myCollege?.spentBudget ?? 0);
      const colPct = colAllocated > 0 ? Math.round((colSpent / colAllocated) * 100) : 0;
      const pendingCol = filteredReqs.filter((r) => r.status === RequestStatus.PENDING_COLLEGE).length;

      roleAnalytics = {
        showCollegeFilter: false,
        collegesList: [],
        chartTitles: {
          bar: `${myCollege?.code || "College"} Requested Value by Department`,
          pie: "College Requests by Status",
          combo: "College Monthly Approved vs Rejected",
          treemap: "College Request Pipeline",
        },
        kpis: [
          { label: "College Requests", value: filteredReqs.length, sub: "My college only", pct: 100 },
          { label: "Pending College", value: pendingCol, sub: "Needs my approval", pct: filteredReqs.length ? Math.round((pendingCol / filteredReqs.length) * 100) : 0 },
          { label: "Completed", value: completedReqs.length, sub: "Fulfilled", pct: filteredReqs.length ? Math.round((completedReqs.length / filteredReqs.length) * 100) : 0 },
          { label: "Approval Ratio", value: `${approvalRatePct}%`, sub: "Approved rate", pct: approvalRatePct },
          { label: "College Budget", value: `${(colAllocated / 1000).toFixed(0)}K`, sub: `${colPct}% used`, pct: colPct },
        ],
        barRows,
        pieSlices: defaultPie,
        monthlySeries: defaultMonthly,
        stageTreemap: [
          { label: "College Review", count: pendingCol, color: "#F1C40F" },
          { label: "University", count: filteredReqs.filter((r) => r.status === RequestStatus.PENDING_UNIVERSITY).length, color: "#4F46E5" },
          { label: "Store / PO", count: inStoreCount + inProcCount, color: "#1A73E8" },
          { label: "Completed", count: completedReqs.length, color: "#1E8449" },
        ],
      };
    } else {
      const scopedColleges = colleges.filter((c) => !filterCollegeId || c.id === filterCollegeId);
      const totalAllocatedBudget = scopedColleges.reduce((s, c) => s + Number(c.allocatedBudget), 0);
      const totalSpentBudget = scopedColleges.reduce((s, c) => s + Number(c.spentBudget), 0);
      const totalPoSpend = filteredPos.reduce((s, p) => s + Number(p.totalCost), 0);
      const budgetUsedPct =
        totalAllocatedBudget > 0 ? Math.round((totalSpentBudget / totalAllocatedBudget) * 100) : 0;

      const barRows = colleges.map((c) => {
        const reqCost = filteredReqs
          .filter((r) => r.collegeId === c.id)
          .reduce((s, r) => s + Number(r.totalEstimatedCost), 0);
        return {
          code: c.code,
          name: c.name,
          allocated: Number(c.allocatedBudget),
          spent: Number(c.spentBudget),
          requestedValue: reqCost,
        };
      });

      const activePoCount = filteredPos.filter(
        (p) => p.status !== PurchaseOrderStatus.RECEIVED && p.status !== PurchaseOrderStatus.CANCELLED
      ).length;

      roleAnalytics = {
        showCollegeFilter: true,
        collegesList: colleges.map((c) => ({ id: c.id, code: c.code, name: c.name })),
        chartTitles: {
          bar: "Cost / Budget Spend by College (ETB)",
          pie: "Requests by Status Category",
          combo: "Monthly Approved vs Rejected",
          treemap: "Live Pipeline Distribution by Stage",
        },
        kpis: [
          { label: "Total Requests", value: filteredReqs.length, sub: "All tracked", pct: 100 },
          { label: "Completed", value: completedReqs.length, sub: "Fulfilled end-to-end", pct: filteredReqs.length ? Math.round((completedReqs.length / filteredReqs.length) * 100) : 0 },
          { label: "Approval Ratio", value: `${approvalRatePct}%`, sub: "Passed gate", pct: approvalRatePct },
          { label: "Avg Turnaround", value: avgTurnaroundLabel, sub: "Submit to close", pct: 72 },
          { label: "Allocated Budget", value: `${(totalAllocatedBudget / 1000).toFixed(0)}K`, sub: "ETB total", pct: 100 },
          { label: "Budget Used", value: `${budgetUsedPct}%`, sub: `${totalSpentBudget.toLocaleString()} ETB`, pct: budgetUsedPct },
          { label: "PO Spend", value: `${(totalPoSpend / 1000).toFixed(1)}K`, sub: `${activePoCount} active POs`, pct: 65 },
        ],
        barRows,
        pieSlices: defaultPie,
        monthlySeries: defaultMonthly,
        stageTreemap: [
          { label: "Approvals", count: inApprovalCount, color: "#312E81" },
          { label: "Store Queue", count: inStoreCount, color: "#4F46E5" },
          { label: "Procurement", count: inProcCount, color: "#6366F1" },
          { label: "Completed", count: completedReqs.length, color: "#2563EB" },
          { label: "POs Open", count: activePoCount, color: "#0284C7" },
        ],
      };
    }
if (user.role === Role.COLLEGE_APPROVER && user.collegeId) {
      const colBatches = await prisma.distributionAllocation.findMany({
        where: {
          targetCollegeId: user.collegeId,
          batch: { status: { in: ["MODEL_21_APPROVED", "DISTRIBUTED"] } },
        },
        include: { batch: { include: { item: { select: { name: true, unit: true } } } } },
        take: 5,
      });
      for (const a of colBatches) {
        notifications.push({
          id: `dist-col-${a.id}-${a.batch.status}`,
          title: `Distribution Available: ${a.batch.batchNumber}`,
          detail: `${a.allocatedQty} ${a.batch.item.unit} of ${a.batch.item.name} allocated to ${a.unitCode}.`,
          targetTab: "requests", // or "distribution"
          severity: "info",
        });
      }
    }

    if (user.role === Role.DEPT_HEAD && user.departmentId) {
      const deptBatches = await prisma.distributionAllocation.findMany({
        where: {
          targetDepartmentId: user.departmentId,
          batch: { status: { in: ["MODEL_21_APPROVED", "DISTRIBUTED"] } },
        },
        include: { batch: { include: { item: { select: { name: true, unit: true } } } } },
        take: 5,
      });
      for (const a of deptBatches) {
        notifications.push({
          id: `dist-dept-${a.id}-${a.batch.status}`,
          title: `Distribution Available: ${a.batch.batchNumber}`,
          detail: `${a.allocatedQty} ${a.batch.item.unit} of ${a.batch.item.name} allocated to your department (${a.unitCode}).`,
          targetTab: "requests",
          severity: "info",
        });
      }
    }
    res.json({
      role: user.role,
      notifications,
      usageBreakdown,
      roleAnalytics,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/export/stock.csv", async (req, res, next) => {
  try {
    if (req.user!.role === Role.SUPPLIER) {
      throw new AppError(403, "Forbidden");
    }
    const items = await prisma.item.findMany({
      where: { isActive: true },
      include: { category: { select: { name: true } } },
      orderBy: { name: "asc" },
    });

    const header = [
      "SKU", "Name", "Type", "Category", "Location", "Unit",
      "CurrentStock", "ReorderLevel", "LowStockFlag", "EstimatedUnitCost",
    ].join(",");

    const rows = items.map((i) =>
      [
        csvCell(i.sku), csvCell(i.name), csvCell(i.type), csvCell(i.category.name),
        csvCell(i.storageLocation), csvCell(i.unit), csvCell(i.currentStock),
        csvCell(i.reorderLevel), csvCell(i.currentStock <= i.reorderLevel ? "LOW" : "OK"),
        csvCell(Number(i.estimatedUnitCost).toFixed(2)),
      ].join(",")
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="inventory-stock-report.csv"');
    res.send([header, ...rows].join("\r\n"));
  } catch (err) {
    next(err);
  }
});

router.get("/export/usage-by-college.csv", async (req, res, next) => {
  try {
    const user = req.user!;
    if (user.role === Role.SUPPLIER || user.role === Role.STORE_KEEPER) {
      throw new AppError(403, "Forbidden");
    }

    const requestWhere: Record<string, unknown> = {};
    if (user.role === Role.DEPT_HEAD) requestWhere.departmentId = user.departmentId ?? "__none__";
    else if (user.role === Role.COLLEGE_APPROVER) requestWhere.collegeId = user.collegeId ?? "__none__";
    else if (user.role === Role.STAFF) requestWhere.requesterId = user.id;

    const lines = await prisma.requestLine.findMany({
      where: { quantityIssued: { gt: 0 }, request: requestWhere },
      include: {
        item: { select: { sku: true, name: true, unit: true } },
        request: {
          include: {
            college: { select: { code: true, name: true } },
            department: { select: { name: true } },
            requester: { select: { fullName: true } },
          },
        },
      },
      orderBy: { request: { submittedAt: "desc" } },
    });

    const header = [
      "RequestNumber", "SubmittedAt", "College", "Department", "Requester",
      "ItemSKU", "ItemName", "QuantityIssued", "Unit", "EstimatedValueETB", "Status",
    ].join(",");

    const rows = lines.map((l) =>
      [
        csvCell(l.request.requestNumber), csvCell(l.request.submittedAt.toISOString()),
        csvCell(l.request.college?.name ?? ""), csvCell(l.request.department?.name ?? ""),
        csvCell(l.request.requester.fullName), csvCell(l.item.sku), csvCell(l.item.name),
        csvCell(l.quantityIssued), csvCell(l.item.unit),
        csvCell((l.quantityIssued * Number(l.estimatedUnitCost)).toFixed(2)),
        csvCell(l.request.status),
      ].join(",")
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="usage-report.csv"');
    res.send([header, ...rows].join("\r\n"));
  } catch (err) {
    next(err);
  }
});

router.get("/backup", requireRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const [
      colleges, departments, users, categories, items, assets,
      requests, requestLines, approvalSteps, suppliers,
      purchaseOrders, purchaseOrderLines, goodsReceipts, stockMovements,
      maintenanceRecords, budgetTransactions, orderMessages, systemSettings,
    ] = await Promise.all([
      prisma.college.findMany(),
      prisma.department.findMany(),
      prisma.user.findMany({
        select: {
          id: true, username: true, fullName: true, email: true, phone: true,
          jobTitle: true, avatarUrl: true, role: true, isActive: true,
          isDemoAccount: true, collegeId: true, departmentId: true,
          supplierId: true, createdAt: true,
        },
      }),
      prisma.category.findMany(),
      prisma.item.findMany(),
      prisma.asset.findMany(),
      prisma.request.findMany(),
      prisma.requestLine.findMany(),
      prisma.approvalStep.findMany(),
      prisma.supplier.findMany(),
      prisma.purchaseOrder.findMany(),
      prisma.purchaseOrderLine.findMany(),
      prisma.goodsReceipt.findMany(),
      prisma.stockMovement.findMany(),
      prisma.maintenanceRecord.findMany(),
      prisma.budgetTransaction.findMany(),
      prisma.orderMessage.findMany(),
      prisma.systemSetting.findMany(),
    ]);

    await recordAudit({ actorId: req.user!.id, action: "BACKUP_DOWNLOADED", entityType: "System" });

    const dateTag = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="inventory-backup-${dateTag}.json"`);
    res.send(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          colleges, departments, users, categories, items, assets,
          requests, requestLines, approvalSteps, suppliers,
          purchaseOrders, purchaseOrderLines, goodsReceipts, stockMovements,
          maintenanceRecords, budgetTransactions, orderMessages, systemSettings,
        },
        null,
        2
      )
    );
  } catch (err) {
    next(err);
  }
});

export default router;