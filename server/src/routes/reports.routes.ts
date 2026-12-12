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

    const unreadMessages = await prisma.orderMessage.findMany({
      where: { readAt: null },
      include: {
        sender: { select: { fullName: true, role: true } },
        purchaseOrder: { select: { id: true, poNumber: true, supplierId: true } },
      },
    });

    if (user.role === Role.SUPPLIER) {
      const orders = user.supplierId
        ? await prisma.purchaseOrder.findMany({
            where: { supplierId: user.supplierId, status: { not: PurchaseOrderStatus.DRAFT } },
            include: { lines: true, receipts: true },
            orderBy: { createdAt: "desc" },
          })
        : [];

      const unacknowledged = orders.filter(
        (o) => !o.supplierAcknowledgedAt && o.status === PurchaseOrderStatus.ORDERED
      );
Role.FINANCE 
      const notifications: Array<{
        id: string;
        title: string;
        detail: string;
        targetTab: "supplierPortal";
        severity: "info" | "warning";
        
      }> = unacknowledged.map((o) => ({
        id: `sup-po-${o.id}`,
        title: `New Purchase Order: ${o.poNumber}`,
        detail: `Total ${Number(o.totalCost).toLocaleString()} ETB — please acknowledge and confirm delivery date.`,
        targetTab: "supplierPortal" as const,
        severity: "warning" as const,
        
      }));

      for (const m of unreadMessages) {
        if (
          m.sender.role !== Role.SUPPLIER &&
          user.supplierId &&
          m.purchaseOrder.supplierId === user.supplierId
        ) {
          notifications.push({
            id: `msg-${m.id}`,
            title: `New Message on ${m.purchaseOrder.poNumber}`,
            detail: `${m.sender.fullName}: "${m.message}"`,
            targetTab: "supplierPortal",
            severity: "info",
          });
        }
      }
      const unreadMsgs = user.supplierId
        ? await prisma.orderMessage.findMany({
            where: {
              readAt: null,
              purchaseOrder: { supplierId: user.supplierId },
              sender: { role: { not: Role.SUPPLIER } },
            },
            include: {
              sender: { select: { fullName: true } },
              purchaseOrder: { select: { poNumber: true } },
            },
            take: 5,
          })
        : [];
      for (const m of unreadMsgs) {
        notifications.push({
          id: `msg-${m.id}`,
          title: `New message on ${m.purchaseOrder.poNumber}`,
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
          awaitingAcknowledgement: unacknowledged.length,
          inDelivery: orders.filter(
            (o) =>
              o.status === PurchaseOrderStatus.ORDERED ||
              o.status === PurchaseOrderStatus.PARTIALLY_RECEIVED
          ).length,
          completedOrders: orders.filter((o) => o.status === PurchaseOrderStatus.RECEIVED).length,
          totalOrderValue: orders.reduce((s, o) => s + Number(o.totalCost), 0),
          recentOrders: orders.slice(0, 5).map((o) => ({
            id: o.id,
            poNumber: o.poNumber,
            status: o.status,
            totalCost: Number(o.totalCost),
            acknowledged: Boolean(o.supplierAcknowledgedAt),
            expectedDelivery: o.supplierExpectedDelivery,
          })),
        },
      });
    }

    const [
      items,
      colleges,
      allRequests,
      purchaseOrders,
      heldAssets,
      recentAudits,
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
        include: { supplier: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      }),
      user.role === Role.STAFF
        ? prisma.asset.findMany({
            where: { currentHolderId: user.id },
            include: { item: { select: { name: true, sku: true } } },
          })
        : Promise.resolve([]),
      user.role === Role.ADMIN
        ? prisma.auditLog.findMany({
            take: 6,
            orderBy: { createdAt: "desc" },
            include: { actor: { select: { username: true } } },
          })
        : Promise.resolve([]),
      prisma.maintenanceRecord.count({
        where: { status: { in: [MaintenanceStatus.OPEN, MaintenanceStatus.IN_PROGRESS] } },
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

    void unreadSupplierMessages;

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

    let scopedRequests = allRequests;
    if (user.role === Role.STAFF) {
      scopedRequests = allRequests.filter((r) => r.requesterId === user.id);
    } else if (user.role === Role.DEPT_HEAD) {
      scopedRequests = allRequests.filter((r) => r.departmentId === user.departmentId);
    } else if (user.role === Role.COLLEGE_APPROVER) {
      scopedRequests = allRequests.filter((r) => r.collegeId === user.collegeId);
    }

    const notifications: Array<{
      id: string;
      title: string;
      detail: string;
      targetTab: "requests" | "procurement" | "catalogue" | "assets" | "maintenance" | "finance";
      severity: "info" | "warning";
    }> = [];

    if (
      user.role === Role.PROCUREMENT ||
      user.role === Role.FINANCE ||
      user.role === Role.ADMIN ||
      user.role === Role.STORE_KEEPER
    ) {
      for (const m of unreadMessages) {
        if (m.sender.role === Role.SUPPLIER) {
          notifications.push({
            id: `sup-msg-${m.id}`,
            title: `Message from Supplier on ${m.purchaseOrder.poNumber}`,
            detail: `${m.sender.fullName}: "${m.message}"`,
            targetTab: "procurement",
            severity: "info",
          });
        }
      }
    }

    if (user.role === Role.FINANCE || user.role === Role.ADMIN) {
      for (const po of purchaseOrders.filter((p) => p.status === PurchaseOrderStatus.PENDING_FINANCE || p.status === PurchaseOrderStatus.PAYMENT_UNVERIFIED)) {
        notifications.push({
          id: `fin-po-${po.id}`,
          title: `Finance Transfer Needed: ${po.poNumber}`,
          detail: `${po.supplier.name} — ${Number(po.totalCost).toLocaleString()} ETB`,
          targetTab: "finance",
          severity: "warning",
        });
      }
      for (const po of purchaseOrders.filter((p) => p.supplierPaymentRequestedAt && !p.paymentVerifiedAt)) {
        notifications.push({
          id: `payreq-fin-${po.id}`,
          title: `Supplier Requests Payment: ${po.poNumber}`,
          detail: po.paymentIssueNote || `${po.supplier.name} reports payment not yet in their account.`,
          targetTab: "finance",
          severity: "warning",
        });
      }
      for (const r of allRequests.filter((x) => x.status === RequestStatus.PAYMENT_AND_DRIVER)) {
        notifications.push({
          id: `fin-req-${r.id}`,
          title: `Payment & Driver action: ${r.requestNumber}`,
          detail: `${r.college.code} / ${r.department.name} — ${Number(r.totalEstimatedCost).toLocaleString()} ETB`,
          targetTab: "requests",
          severity: "warning",
        });
      }
    }

    if (user.role === Role.PROCUREMENT || user.role === Role.ADMIN) {
      for (const po of purchaseOrders.filter((p) => p.status === PurchaseOrderStatus.FUNDS_TRANSFERRED)) {
        notifications.push({
          id: `proc-ft-${po.id}`,
          title: `Funds Transferred — Place Order with Supplier: ${po.poNumber}`,
          detail: `${po.supplier.name} — ${Number(po.totalCost).toLocaleString()} ETB`,
          targetTab: "procurement",
          severity: "info",
        });
      }
      for (const po of purchaseOrders.filter((p) => p.status === PurchaseOrderStatus.SUPPLIER_REJECTED)) {
        notifications.push({
          id: `proc-rej-${po.id}`,
          title: `Supplier Rejected ${po.poNumber}`,
          detail: `${po.supplier.name} rejected the purchase order.`,
          targetTab: "procurement",
          severity: "warning",
        });
      }
      for (const po of purchaseOrders.filter((p) => p.supplierPaymentRequestedAt && !p.paymentVerifiedAt)) {
        notifications.push({
          id: `payreq-proc-${po.id}`,
          title: `Supplier Requests Payment: ${po.poNumber}`,
          detail: po.paymentIssueNote || `${po.supplier.name} reports payment not yet in their account.`,
          targetTab: "procurement",
          severity: "warning",
        });
      }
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
 
    const storeActionStatuses: RequestStatus[] = [
      RequestStatus.APPROVED_FOR_STORE,
      RequestStatus.PARTIALLY_ISSUED,
      RequestStatus.READY_FOR_ISSUE,
    ];
    if (user.role === Role.STORE_KEEPER || user.role === Role.ADMIN) {
      for (const po of purchaseOrders.filter((p) => p.status === PurchaseOrderStatus.SUPPLIER_DELIVERED)) {
     notifications.push({
       id: `truck-${po.id}`,
       title: `Incoming Delivery Truck: ${po.deliveryVehiclePlate || "Delivery Arrived"}`,
       detail: `${po.poNumber} — Driver: ${po.deliveryDriverName || "Vendor"} (${po.deliveryDriverPhone || ""})`,
       targetTab: "procurement",
       severity: "warning",
     });
   }
      for (const r of allRequests.filter((x) => storeActionStatuses.includes(x.status))) {
        notifications.push({
          id: `store-${r.id}`,
          title: `Store action needed: ${r.requestNumber} (${r.status})`,
          detail: `From ${r.requester.fullName} (${r.college.code})`,
          targetTab: "requests",
          severity: "warning",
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
          detail: "Click to view Service Care & Garage Maintenance logs.",
          targetTab: "maintenance",
          severity: "info",
        });
      }
      for (const po of purchaseOrders.filter(
  (p) => (p.status === PurchaseOrderStatus.ORDERED || p.status === PurchaseOrderStatus.PARTIALLY_RECEIVED) && p.supplierDispatchedAt
)) {
  notifications.push({
    id: `deliv-${po.id}`,
    title: `Incoming Delivery Truck: ${po.poNumber}`,
    detail: `${po.deliveryVehicleType || "Vehicle"} (${po.deliveryVehiclePlate || "-"}) — Driver: ${po.deliveryDriverName || "-"}. Click to receive into inventory.`,
    targetTab: "procurement",
    severity: "info",
  });
}
    }

    
    if (user.role === Role.PROCUREMENT || user.role === Role.ADMIN) {
      for (const po of purchaseOrders.filter((p) => p.status === PurchaseOrderStatus.PAYMENT_UNVERIFIED)) {
     notifications.push({
       id: `punp-${po.id}`,
       title: `Supplier Requests Payment: ${po.poNumber}`,
       detail: `${po.supplier.name} reported payment not received.`,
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
          detail: `${r.college.code} / ${r.department.name} needs supplier ordering`,
          targetTab: "procurement",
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
    for (const r of scopedRequests.filter(
      (x) =>
        x.requesterId === user.id &&
        x.status === RequestStatus.READY_FOR_ISSUE &&
        Boolean(x.reminderNotifiedAt)
    )) {
      notifications.push({
        id: `rem-${r.id}`,
        title: `Material Available Reminder: ${r.requestNumber}`,
        detail: `Requested items are now available and ready for issue.`,
        targetTab: "requests",
        severity: "info",
      });
    }

    const issuedStatuses: RequestStatus[] = [
      RequestStatus.PARTIALLY_ISSUED,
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

    const openPoStatuses: PurchaseOrderStatus[] = [
      PurchaseOrderStatus.DRAFT,
      PurchaseOrderStatus.ORDERED,
      PurchaseOrderStatus.PARTIALLY_RECEIVED,
    ];

    res.json({
      role: user.role,
      notifications,
      lowStockItems: user.role === Role.STAFF ? [] : lowStockItems,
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
      poSummary: ["ADMIN", "PROCUREMENT", "UNIVERSITY_APPROVER"].includes(user.role)
        ? {
            openCount: purchaseOrders.filter((p) => openPoStatuses.includes(p.status)).length,
            acknowledgedCount: purchaseOrders.filter((p) => Boolean(p.supplierAcknowledgedAt)).length,
            recentOrders: purchaseOrders.slice(0, 5).map((p) => ({
              id: p.id,
              poNumber: p.poNumber,
              supplierName: p.supplier.name,
              status: p.status,
              totalCost: Number(p.totalCost),
              acknowledged: Boolean(p.supplierAcknowledgedAt),
              expectedDelivery: p.supplierExpectedDelivery,
            })),
          }
        : null,
      recentAudits: recentAudits.map((a) => ({
        id: a.id,
        action: a.action,
        entityType: a.entityType,
        actor: a.actor?.username ?? "System",
        createdAt: a.createdAt,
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
        completedRequestsCount: scopedRequests.filter(
          (r) => r.status === RequestStatus.COMPLETED
        ).length,
        urgentPendingCount: scopedRequests.filter(
          (r) =>
            r.priority === "URGENT" &&
            r.status !== RequestStatus.COMPLETED &&
            r.status !== RequestStatus.REJECTED &&
            r.status !== RequestStatus.CANCELLED
        ).length,
        openPoCount: purchaseOrders.filter((p) => openPoStatuses.includes(p.status)).length,
        openMaintenanceCount,
      },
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
    if (user.role === Role.SUPPLIER) throw new AppError(403, "Forbidden");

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
      maintenanceRecords, systemSettings,
      budgetTransactions, orderMessages,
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
      prisma.systemSetting.findMany(),
       
      prisma.maintenanceRecord.findMany(),
      prisma.budgetTransaction.findMany(),
      prisma.orderMessage.findMany(),
      prisma.systemSetting.findMany(),
    ] );

    await recordAudit({ actorId: req.user!.id, action: "BACKUP_DOWNLOADED", entityType: "System" });

    const dateTag = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="inventory-backup-${dateTag}.json"`);
    res.send(JSON.stringify({ exportedAt: new Date().toISOString(), colleges, departments, users, categories, items, assets, requests, requestLines, approvalSteps, suppliers, purchaseOrders, purchaseOrderLines, goodsReceipts, stockMovements, maintenanceRecords, systemSettings }, null, 2));
  } catch (err) {
    next(err);
  }
});


export default router;