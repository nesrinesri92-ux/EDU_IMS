import { Router } from "express";
import {
  MaintenanceStatus,
  PurchaseOrderStatus,
  RequestStatus,
  Role,
} from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { recordAudit } from "../lib/audit.js";
import { AppError } from "../lib/errors.js";
import { requireAuth, requireRoles } from "../middleware/auth.middleware.js";

const router = Router();
router.use(requireAuth);

function csvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

router.get("/dashboard", async (req, res, next) => {
  try {
    const user = req.user!;

    // ==================== 1. SUPPLIER DASHBOARD ====================
    if (user.role === Role.SUPPLIER) {
      const supplierVisibleStatuses: PurchaseOrderStatus[] = [
        PurchaseOrderStatus.PENDING_SUPPLIER_CHECK,
        PurchaseOrderStatus.ORDERED,
        PurchaseOrderStatus.DELIVERY_REQUESTED,
        PurchaseOrderStatus.SUPPLIER_DELIVERED,
        PurchaseOrderStatus.PARTIALLY_RECEIVED,
        PurchaseOrderStatus.RECEIVED,
        PurchaseOrderStatus.PAYMENT_UNVERIFIED,
        PurchaseOrderStatus.SUPPLIER_REJECTED,
        PurchaseOrderStatus.SUPPLIER_UNAVAILABLE,
        PurchaseOrderStatus.CANCELLED,
      ];

      const [orders, unreadMsgs] = user.supplierId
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
              take: 10,
            }),
          ])
        : [[], []];

      const needsCheck = orders.filter(
        (o) =>
          o.status === PurchaseOrderStatus.PENDING_SUPPLIER_CHECK ||
          (!o.supplierAcknowledgedAt && o.status === PurchaseOrderStatus.ORDERED)
      );
      const readyToDeliver = orders.filter(
        (o) =>
          o.status === PurchaseOrderStatus.ORDERED ||
          o.status === PurchaseOrderStatus.DELIVERY_REQUESTED ||
          o.status === PurchaseOrderStatus.PARTIALLY_RECEIVED
      );

      const notifications: Array<{
        id: string;
        title: string;
        detail: string;
        targetTab: "supplierPortal";
        severity: "info" | "warning";
      }> = [];

      for (const o of needsCheck) {
        notifications.push({
          id: `sup-chk-${o.id}`,
          title: `Action Needed on ${o.poNumber}`,
          detail: `Total ${Number(o.totalCost).toLocaleString()} ETB — confirm availability / ETA or reject.`,
          targetTab: "supplierPortal",
          severity: "warning",
        });
      }
      for (const o of orders.filter((x) => x.status === PurchaseOrderStatus.DELIVERY_REQUESTED)) {
        notifications.push({
          id: `sup-del-${o.id}`,
          title: `Ready to Deliver: ${o.poNumber}`,
          detail: "Payment confirmed. Submit Car / Driver details to deliver.",
          targetTab: "supplierPortal",
          severity: "info",
        });
      }
      for (const m of unreadMsgs) {
        notifications.push({
          id: `sup-msg-${m.id}`,
          title: `Message on ${m.purchaseOrder.poNumber}`,
          detail: `${m.sender.fullName}: "${m.message}"`,
          targetTab: "supplierPortal",
          severity: "info",
        });
      }

      return res.json({
        role: user.role,
        notifications,
        supplierMetrics: {
          totalOrders: orders.length,
          needsConfirmation: needsCheck.length,
          readyToDeliver: readyToDeliver.length,
          completedOrders: orders.filter((o) => o.status === PurchaseOrderStatus.RECEIVED).length,
          unreadMessagesCount: unreadMsgs.length,
          totalOrderValue: orders.reduce((s, o) => s + Number(o.totalCost), 0),
          recentOrders: orders.slice(0, 6).map((o) => ({
            id: o.id,
            poNumber: o.poNumber,
            status: o.status,
            totalCost: Number(o.totalCost),
            paid: Boolean(o.financeTransferRef),
            carInfo: o.deliveryVehiclePlate,
            itemsSummary: o.lines.map((l) => `${l.item.name} × ${l.quantityOrdered}`).join(", "),
          })),
        },
      });
    }

    // ==================== 2. ADMIN DASHBOARD (SYSTEM GOVERNANCE ONLY) ====================
    if (user.role === Role.ADMIN) {
      const [totalUsers, activeUsers, lockedUsers, totalColleges, totalDepartments, totalAuditEvents, recentAudits, purchaseOrders] =
        await Promise.all([
          prisma.user.count(),
          prisma.user.count({ where: { isActive: true } }),
          prisma.user.count({ where: { lockedUntil: { gt: new Date() } } }),
          prisma.college.count(),
          prisma.department.count(),
          prisma.auditLog.count(),
          prisma.auditLog.findMany({
            take: 8,
            orderBy: { createdAt: "desc" },
            include: { actor: { select: { username: true } } },
          }),
          prisma.purchaseOrder.findMany({
            where: {
              adminPaymentRequestedAt: { not: null },
              adminPaymentApprovedAt: null,
            },
            include: { supplier: { select: { name: true } } },
            orderBy: { createdAt: "desc" },
          }),
        ]);

      const notifications: Array<{
        id: string;
        title: string;
        detail: string;
        targetTab: "users" | "audit" | "procurement";
        severity: "info" | "warning";
      }> = [];

      if (lockedUsers > 0) {
        notifications.push({
          id: "admin-locked",
          title: `${lockedUsers} user account(s) currently locked`,
          detail: "Open Users to reset password and clear lockouts.",
          targetTab: "users",
          severity: "warning",
        });
      }
for (const po of purchaseOrders.filter(
      (p) => p.adminPaymentRequestedAt && !p.adminPaymentApprovedAt
    )) {
      notifications.push({
        id: `adm-pay-${po.id}`,
        title: `Admin Approval Needed to Pay Supplier: ${po.poNumber}`,
        detail: `${po.supplier.name} — ${Number(po.totalCost).toLocaleString()} ETB`,
        targetTab: "procurement",
        severity: "warning",
      });
    }
      return res.json({
        role: user.role,
        notifications,
        adminMetrics: {
          totalUsers,
          activeUsers,
          lockedUsers,
          totalColleges,
          totalDepartments,
          totalAuditEvents,
        },
        recentAudits: recentAudits.map((a) => ({
          id: a.id,
          action: a.action,
          entityType: a.entityType,
          actor: a.actor?.username ?? "System",
          createdAt: a.createdAt,
        })),
      });
    }

    // ==================== 3. SHARED DATA FOR OPERATIONAL INTERNAL ROLES ====================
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
        where: { readAt: null, sender: { role: Role.SUPPLIER } },
        include: {
          sender: { select: { fullName: true } },
          purchaseOrder: { select: { poNumber: true } },
        },
        take: 8,
      }),
    ]);

    const lowStockItems = items
      .filter((i) => i.currentStock <= i.reorderLevel)
      .map((i) => ({
        id: i.id,
        sku: i.sku,
        name: i.name,
        type: i.type,
        unit: i.unit,
        currentStock: i.currentStock,
        reorderLevel: i.reorderLevel,
        categoryName: i.category.name,
      }));

    // ==================== 4. STOREKEEPER DASHBOARD (INVENTORY ONLY, ZERO PRICES/FINANCE) ====================
    if (user.role === Role.STORE_KEEPER) {
      const storeIssueStatuses: RequestStatus[] = [
        RequestStatus.APPROVED_FOR_STORE,
        RequestStatus.PARTIALLY_ISSUED,
        RequestStatus.READY_FOR_ISSUE,
      ];
      const incomingPoStatuses: PurchaseOrderStatus[] = [
        PurchaseOrderStatus.ORDERED,
        PurchaseOrderStatus.DELIVERY_REQUESTED,
        PurchaseOrderStatus.SUPPLIER_DELIVERED,
        PurchaseOrderStatus.PARTIALLY_RECEIVED,
      ];

      const requestsToIssue = allRequests.filter((r) => storeIssueStatuses.includes(r.status));
      const incomingDeliveries = purchaseOrders.filter((p) => incomingPoStatuses.includes(p.status));
      const deliveredTrucks = purchaseOrders.filter((p) => p.status === PurchaseOrderStatus.SUPPLIER_DELIVERED);

      const notifications: Array<{
        id: string;
        title: string;
        detail: string;
        targetTab: "requests" | "procurement" | "catalogue" | "maintenance";
        severity: "info" | "warning";
      }> = [];

      for (const po of deliveredTrucks) {
        notifications.push({
          id: `truck-${po.id}`,
          title: `Incoming Delivery Truck: ${po.deliveryVehiclePlate || "Arrived"}`,
          detail: `${po.poNumber} — Driver: ${po.deliveryDriverName || "Vendor"} (${po.deliveryDriverPhone || ""})`,
          targetTab: "procurement",
          severity: "warning",
        });
      }
      for (const r of requestsToIssue) {
        notifications.push({
          id: `st-req-${r.id}`,
          title: `Issue Request: ${r.requestNumber}`,
          detail: `${r.requester.fullName} (${r.college.code} / ${r.department.name})`,
          targetTab: "requests",
          severity: "warning",
        });
      }
      
      for (const r of allRequests.filter((x) => x.status === RequestStatus.PENDING_ADMIN_PURCHASE)) {
    notifications.push({
      id: `adm-po-${r.id}`,
      title: `Admin Purchase Approval Needed: ${r.requestNumber}`,
      detail: `Procurement asks approval to purchase for ${r.college.code} (${Number(r.totalEstimatedCost).toLocaleString()} ETB).`,
      targetTab: "requests",
      severity: "warning",
    });
  }
      if (lowStockItems.length > 0) {
        notifications.push({
          id: "st-low",
          title: `${lowStockItems.length} item(s) at or below reorder level`,
          detail: lowStockItems.map((i) => `${i.name} (${i.currentStock}/${i.reorderLevel})`).join(", "),
          targetTab: "catalogue",
          severity: "warning",
        });
      }
      if (openMaintenanceCount > 0) {
        notifications.push({
          id: "st-mnt",
          title: `${openMaintenanceCount} open maintenance ticket(s)`,
          detail: "Open Service & Garage to track repair status.",
          targetTab: "maintenance",
          severity: "info",
        });
      }

      return res.json({
        role: user.role,
        notifications,
        lowStockItems,
        storeMetrics: {
          totalItems: items.length,
          lowStockCount: lowStockItems.length,
          requestsToIssueCount: requestsToIssue.length,
          incomingDeliveriesCount: incomingDeliveries.length,
          openMaintenanceCount,
          incomingTrucks: incomingDeliveries.slice(0, 6).map((p) => ({
            id: p.id,
            poNumber: p.poNumber,
            supplierName: p.supplier.name,
            status: p.status,
            carInfo: p.deliveryVehiclePlate,
            driverName: p.deliveryDriverName,
            itemsSummary: p.lines.map((l) => `${l.item.name} (${l.quantityReceived}/${l.quantityOrdered} ${l.item.unit})`).join(", "),
          })),
        },
      });
    }
 
    // ==================== 5. FINANCE DASHBOARD ====================
    if (user.role === Role.FINANCE) {
      const pendingPos = purchaseOrders.filter(
        (p) =>
          p.status === PurchaseOrderStatus.PENDING_FINANCE ||
          p.status === PurchaseOrderStatus.PAYMENT_UNVERIFIED ||
          p.status === PurchaseOrderStatus.DRAFT
      );
      const unpaidAlerts = purchaseOrders.filter((p) => p.status === PurchaseOrderStatus.PAYMENT_UNVERIFIED);

      const notifications: Array<{
        id: string;
        title: string;
        detail: string;
        targetTab: "finance";
        severity: "info" | "warning";
      }> = [];

      for (const po of pendingPos) {
        notifications.push({
          id: `fin-po-${po.id}`,
          title:
            po.status === PurchaseOrderStatus.PAYMENT_UNVERIFIED
              ? `URGENT Unpaid Alert: ${po.poNumber}`
              : `Finance Transfer Needed: ${po.poNumber}`,
          detail: `${po.supplier.name} — ${Number(po.totalCost).toLocaleString()} ETB`,
          targetTab: "finance",
          severity: "warning",
        });
      }

      const totalAllocated = colleges.reduce((s, c) => s + Number(c.allocatedBudget), 0);
      const totalSpent = colleges.reduce((s, c) => s + Number(c.spentBudget), 0);

      return res.json({
        role: user.role,
        notifications,
        financeMetrics: {
          pendingTransfersCount: pendingPos.length,
          unpaidAlertsCount: unpaidAlerts.length,
          totalAllocated,
          totalSpent,
          totalRemaining: totalAllocated - totalSpent,
          collegeBudgets: colleges.map((c) => ({
            id: c.id,
            code: c.code,
            name: c.name,
            allocatedBudget: Number(c.allocatedBudget),
            spentBudget: Number(c.spentBudget),
          })),
          pendingOrders: pendingPos.slice(0, 6).map((p) => ({
            id: p.id,
            poNumber: p.poNumber,
            supplierName: p.supplier.name,
            status: p.status,
            totalCost: Number(p.totalCost),
          })),
        },
      });
    }

    // ==================== 6. PROCUREMENT DASHBOARD ====================
    if (user.role === Role.PROCUREMENT) {
      
      const shortages = allRequests.filter(
        (r) =>
          (r.status === RequestStatus.AWAITING_PROCUREMENT ||
            r.status === RequestStatus.PARTIALLY_ISSUED) &&
          r.lines.some((l) => l.quantityRequested - l.quantityIssued - l.quantityProcured > 0)
      );
      const readyToSend = purchaseOrders.filter((p) => p.status === PurchaseOrderStatus.FUNDS_TRANSFERRED);
      const awaitingFinance = purchaseOrders.filter((p) => p.status === PurchaseOrderStatus.PENDING_FINANCE);
      const supplierAlerts = purchaseOrders.filter((p) =>
        ([
          PurchaseOrderStatus.PAYMENT_UNVERIFIED,
          PurchaseOrderStatus.SUPPLIER_REJECTED,
          PurchaseOrderStatus.SUPPLIER_UNAVAILABLE,
        ] as PurchaseOrderStatus[]).includes(p.status)
      );
      const openPoStatuses: PurchaseOrderStatus[] = [
        PurchaseOrderStatus.DRAFT,
        PurchaseOrderStatus.PENDING_SUPPLIER_CHECK,
        PurchaseOrderStatus.PENDING_FINANCE,
        PurchaseOrderStatus.FUNDS_TRANSFERRED,
        PurchaseOrderStatus.PAYMENT_UNVERIFIED,
        PurchaseOrderStatus.ORDERED,
        PurchaseOrderStatus.DELIVERY_REQUESTED,
        PurchaseOrderStatus.SUPPLIER_DELIVERED,
        PurchaseOrderStatus.PARTIALLY_RECEIVED,
      ];

      const notifications: Array<{
        id: string;
        title: string;
        detail: string;
        targetTab: "procurement";
        severity: "info" | "warning";
      }> = [];

      for (const po of readyToSend) {
        notifications.push({
          id: `pr-send-${po.id}`,
          title: `Funds Transferred — Send Order: ${po.poNumber}`,
          detail: `Finance Ref ${po.financeTransferRef}. Send order to ${po.supplier.name}.`,
          targetTab: "procurement",
          severity: "info",
        });
      }
      for (const po of supplierAlerts) {
        notifications.push({
          id: `pr-al-${po.id}`,
          title: `Supplier Alert (${po.status}): ${po.poNumber}`,
          detail: po.supplierRejectionReason || `${po.supplier.name} requires attention.`,
          targetTab: "procurement",
          severity: "warning",
        });
      }
      for (const r of shortages) {
        notifications.push({
          id: `pr-sh-${r.id}`,
          title: `Shortage Ready for PO: ${r.requestNumber}`,
          detail: `${r.college.code} / ${r.department.name}`,
          targetTab: "procurement",
          severity: "warning",
        });
      }
      for (const m of unreadSupplierMessages) {
        notifications.push({
          id: `pr-msg-${m.id}`,
          title: `Message from Supplier (${m.purchaseOrder.poNumber})`,
          detail: `${m.sender.fullName}: "${m.message}"`,
          targetTab: "procurement",
          severity: "info",
        });
      }
for (const r of allRequests.filter((x) => x.status === RequestStatus.ADMIN_APPROVED_FOR_PO)) {
  notifications.push({
    id: `adm-ok-${r.id}`,
    title: `Admin Approved Purchase: ${r.requestNumber}`,
    detail: "You can now create a Purchase Order to a Supplier.",
    targetTab: "procurement",
    severity: "info",
  });
}
for (const po of purchaseOrders.filter(
  (p) => (p.status === PurchaseOrderStatus.RECEIVED || p.status === PurchaseOrderStatus.PARTIALLY_RECEIVED) && !p.procurementVerifiedReceiptAt
)) {
  notifications.push({
    id: `chk-rec-${po.id}`,
    title: `Verify Storekeeper Received ${po.poNumber}`,
    detail: "Storekeeper logged delivery into inventory. Confirm receipt in Procurement.",
    targetTab: "procurement",
    severity: "info",
  });
}
      return res.json({
        role: user.role,
        notifications,
        procurementMetrics: {
          shortagesCount: shortages.length,
          awaitingFinanceCount: awaitingFinance.length,
          readyToSendCount: readyToSend.length,
          supplierAlertsCount: supplierAlerts.length,
          activePoCount: purchaseOrders.filter((p) => openPoStatuses.includes(p.status)).length,
        },
        poSummary: {
          openCount: purchaseOrders.filter((p) => openPoStatuses.includes(p.status)).length,
          acknowledgedCount: purchaseOrders.filter((p) => Boolean(p.supplierAcknowledgedAt)).length,
          recentOrders: purchaseOrders.slice(0, 6).map((p) => ({
            id: p.id,
            poNumber: p.poNumber,
            supplierName: p.supplier.name,
            status: p.status,
            totalCost: Number(p.totalCost),
            acknowledged: Boolean(p.supplierAcknowledgedAt),
            expectedDelivery: p.supplierExpectedDelivery,
          })),
        },
      });
    }

    // ==================== 7. STAFF / DEPT_HEAD / COLLEGE_APPROVER / UNIVERSITY_APPROVER ====================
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
    } else if (user.role === Role.UNIVERSITY_APPROVER) {
      scopedRequests = allRequests.filter((r) => !hiddenUnapproved.includes(r.status));
    }

    const notifications: Array<{
      id: string;
      title: string;
      detail: string;
      targetTab: "requests";
      severity: "info" | "warning";
    }> = [];

    if (user.role === Role.DEPT_HEAD && user.departmentId) {
      for (const r of scopedRequests.filter((x) => x.status === RequestStatus.PENDING_DEPT_HEAD)) {
        notifications.push({
          id: `req-${r.id}`,
          title: `[${r.priority}] Approval needed: ${r.requestNumber}`,
          detail: `${r.requester.fullName} — ${Number(r.totalEstimatedCost).toLocaleString()} ETB`,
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
          detail: `${r.department.name} — ${Number(r.totalEstimatedCost).toLocaleString()} ETB`,
          targetTab: "requests",
          severity: "warning",
        });
      }
    }
    if (user.role === Role.UNIVERSITY_APPROVER) {
      for (const r of scopedRequests.filter((x) => x.status === RequestStatus.PENDING_UNIVERSITY)) {
        notifications.push({
          id: `req-${r.id}`,
          title: `[${r.priority}] University approval needed: ${r.requestNumber}`,
          detail: `${r.college.code} / ${r.department.name} — ${Number(r.totalEstimatedCost).toLocaleString()} ETB`,
          targetTab: "requests",
          severity: "warning",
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
        detail: "Your requested item has arrived in store.",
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

    res.json({
      role: user.role,
      notifications,
      lowStockItems: user.role === Role.UNIVERSITY_APPROVER ? lowStockItems : [],
      usageBreakdown,
      heldAssets: heldAssets.map((a) => ({
        id: a.id,
        assetTag: a.assetTag,
        serialNumber: a.serialNumber,
        condition: a.condition,
        itemName: a.item.name,
      })),
      recentRequests: scopedRequests.slice(0, 6).map((r) => ({
        id: r.id,
        requestNumber: r.requestNumber,
        purpose: r.purpose,
        priority: r.priority,
        status: r.status,
        totalEstimatedCost: Number(r.totalEstimatedCost),
        departmentName: r.department.name,
        requesterName: r.requester.fullName,
        submittedAt: r.submittedAt,
      })),
      summary: {
        totalItems: items.length,
        lowStockCount: lowStockItems.length,
        scopedRequestsTotal: scopedRequests.length,
        openRequestsCount: scopedRequests.filter(
          (r) =>
            r.status !== RequestStatus.COMPLETED &&
            r.status !== RequestStatus.REJECTED &&
            r.status !== RequestStatus.CANCELLED
        ).length,
        completedRequestsCount: scopedRequests.filter((r) => r.status === RequestStatus.COMPLETED).length,
        urgentPendingCount: scopedRequests.filter(
          (r) =>
            r.priority === "URGENT" &&
            r.status !== RequestStatus.COMPLETED &&
            r.status !== RequestStatus.REJECTED &&
            r.status !== RequestStatus.CANCELLED
        ).length,
        openPoCount: 0,
        openMaintenanceCount: 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/export/stock.csv", async (req, res, next) => {
  try {
    if (req.user!.role === Role.SUPPLIER) throw new AppError(403, "Forbidden");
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
    if (user.role === Role.SUPPLIER || user.role === Role.STORE_KEEPER) throw new AppError(403, "Forbidden");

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
        csvCell(l.request.college.name), csvCell(l.request.department.name),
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