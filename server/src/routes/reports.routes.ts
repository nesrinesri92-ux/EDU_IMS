import { Router } from "express";
import { PurchaseOrderStatus, RequestStatus, Role } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { recordAudit } from "../lib/audit.js";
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

    const [items, colleges, requests, openPoCount] = await Promise.all([
      prisma.item.findMany({
        where: { isActive: true },
        include: { category: { select: { name: true } } },
        orderBy: { name: "asc" },
      }),
      prisma.college.findMany({
        orderBy: { code: "asc" },
        include: { departments: true },
      }),
      prisma.request.findMany({
        include: {
          requester: { select: { fullName: true } },
          college: { select: { id: true, code: true, name: true } },
          department: { select: { id: true, name: true } },
          lines: true,
        },
        orderBy: { submittedAt: "desc" },
      }),
      prisma.purchaseOrder.count({
        where: {
          status: {
            in: [PurchaseOrderStatus.DRAFT, PurchaseOrderStatus.ORDERED, PurchaseOrderStatus.PARTIALLY_RECEIVED],
          },
        },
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

    // Build role-specific notifications
    const notifications: Array<{
      id: string;
      title: string;
      detail: string;
      targetTab: "requests" | "procurement" | "catalogue";
      severity: "info" | "warning";
    }> = [];

    if (user.role === Role.DEPT_HEAD && user.departmentId) {
      const pending = requests.filter(
        (r) => r.status === RequestStatus.PENDING_DEPT_HEAD && r.departmentId === user.departmentId
      );
      for (const r of pending) {
        notifications.push({
          id: `req-${r.id}`,
          title: `Approval needed: ${r.requestNumber}`,
          detail: `${r.requester.fullName} requested items (${Number(r.totalEstimatedCost).toLocaleString()} ETB) — "${r.purpose}"`,
          targetTab: "requests",
          severity: "warning",
        });
      }
    }

    if (user.role === Role.COLLEGE_APPROVER && user.collegeId) {
      const pending = requests.filter(
        (r) => r.status === RequestStatus.PENDING_COLLEGE && r.collegeId === user.collegeId
      );
      for (const r of pending) {
        notifications.push({
          id: `req-${r.id}`,
          title: `College approval needed: ${r.requestNumber}`,
          detail: `${r.department.name} — ${Number(r.totalEstimatedCost).toLocaleString()} ETB`,
          targetTab: "requests",
          severity: "warning",
        });
      }
    }

    if (user.role === Role.UNIVERSITY_APPROVER) {
      const pending = requests.filter((r) => r.status === RequestStatus.PENDING_UNIVERSITY);
      for (const r of pending) {
        notifications.push({
          id: `req-${r.id}`,
          title: `University approval needed: ${r.requestNumber}`,
          detail: `${r.college.code} / ${r.department.name} — ${Number(r.totalEstimatedCost).toLocaleString()} ETB`,
          targetTab: "requests",
          severity: "warning",
        });
      }
    }

    if (user.role === Role.STORE_KEEPER || user.role === Role.ADMIN) {
   const storeActionStatuses: RequestStatus[] = [
     RequestStatus.APPROVED_FOR_STORE,
     RequestStatus.PARTIALLY_ISSUED,
     RequestStatus.READY_FOR_ISSUE,
   ];
   const toIssue = requests.filter((r) => storeActionStatuses.includes(r.status));
      for (const r of toIssue) {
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
    }

    if (user.role === Role.PROCUREMENT || user.role === Role.ADMIN) {
      const shortages = requests.filter((r) =>
        (r.status === RequestStatus.AWAITING_PROCUREMENT || r.status === RequestStatus.PARTIALLY_ISSUED) &&
        r.lines.some((l) => l.quantityRequested - l.quantityIssued - l.quantityProcured > 0)
      );
      for (const r of shortages) {
        notifications.push({
          id: `proc-${r.id}`,
          title: `Procurement shortage: ${r.requestNumber}`,
          detail: `${r.college.code} / ${r.department.name} needs items ordered from supplier`,
          targetTab: "procurement",
          severity: "warning",
        });
      }
    }

    // Staff / requester notifications (changes requested OR ready to confirm receipt)
    const myReturned = requests.filter(
      (r) => r.requesterId === user.id && r.status === RequestStatus.CHANGES_REQUESTED
    );
    for (const r of myReturned) {
      notifications.push({
        id: `ret-${r.id}`,
        title: `Changes requested on ${r.requestNumber}`,
        detail: "An approver returned your request for updates.",
        targetTab: "requests",
        severity: "warning",
      });
    }

    const myConfirm = requests.filter(
      (r) => r.requesterId === user.id && r.status === RequestStatus.ISSUED_PENDING_CONFIRMATION
    );
    for (const r of myConfirm) {
      notifications.push({
        id: `conf-${r.id}`,
        title: `Confirm physical receipt for ${r.requestNumber}`,
        detail: "Central Store issued your items. Please confirm receipt.",
        targetTab: "requests",
        severity: "info",
      });
    }

    // Usage by College aggregation
    const collegeUsage = colleges.map((col) => {
      const colReqs = requests.filter((r) => r.collegeId === col.id);
      const issuedStatuses: RequestStatus[] = [
     RequestStatus.PARTIALLY_ISSUED,
     RequestStatus.ISSUED_PENDING_CONFIRMATION,
     RequestStatus.COMPLETED,
   ];
   const issuedReqs = colReqs.filter((r) => issuedStatuses.includes(r.status));
      let totalUnitsIssued = 0;
      let totalIssuedValue = 0;
      for (const r of issuedReqs) {
        for (const l of r.lines) {
          totalUnitsIssued += l.quantityIssued;
          totalIssuedValue += l.quantityIssued * Number(l.estimatedUnitCost);
        }
      }
      return {
        collegeId: col.id,
        code: col.code,
        name: col.name,
        totalRequests: colReqs.length,
        completedRequests: colReqs.filter((r) => r.status === RequestStatus.COMPLETED).length,
        totalUnitsIssued,
        totalIssuedValue,
      };
    });

    res.json({
      notifications,
      lowStockItems,
      collegeUsage,
      summary: {
        totalItems: items.length,
        lowStockCount: lowStockItems.length,
        openRequestsCount: requests.filter(
          (r) =>
            r.status !== RequestStatus.COMPLETED &&
            r.status !== RequestStatus.REJECTED &&
            r.status !== RequestStatus.CANCELLED
        ).length,
        completedRequestsCount: requests.filter((r) => r.status === RequestStatus.COMPLETED).length,
        openPoCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/export/stock.csv", async (_req, res, next) => {
  try {
    const items = await prisma.item.findMany({
      where: { isActive: true },
      include: { category: { select: { name: true } } },
      orderBy: { name: "asc" },
    });

    const header = [
      "SKU",
      "Name",
      "Type",
      "Category",
      "Location",
      "Unit",
      "CurrentStock",
      "ReorderLevel",
      "LowStockFlag",
      "EstimatedUnitCost",
    ].join(",");

    const rows = items.map((i) =>
      [
        csvCell(i.sku),
        csvCell(i.name),
        csvCell(i.type),
        csvCell(i.category.name),
        csvCell(i.storageLocation),
        csvCell(i.unit),
        csvCell(i.currentStock),
        csvCell(i.reorderLevel),
        csvCell(i.currentStock <= i.reorderLevel ? "LOW" : "OK"),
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

router.get("/export/usage-by-college.csv", async (_req, res, next) => {
  try {
    const lines = await prisma.requestLine.findMany({
      where: { quantityIssued: { gt: 0 } },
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
      "RequestNumber",
      "SubmittedAt",
      "College",
      "Department",
      "Requester",
      "ItemSKU",
      "ItemName",
      "QuantityIssued",
      "Unit",
      "EstimatedValueETB",
      "Status",
    ].join(",");

    const rows = lines.map((l) =>
      [
        csvCell(l.request.requestNumber),
        csvCell(l.request.submittedAt.toISOString()),
        csvCell(l.request.college.name),
        csvCell(l.request.department.name),
        csvCell(l.request.requester.fullName),
        csvCell(l.item.sku),
        csvCell(l.item.name),
        csvCell(l.quantityIssued),
        csvCell(l.item.unit),
        csvCell((l.quantityIssued * Number(l.estimatedUnitCost)).toFixed(2)),
        csvCell(l.request.status),
      ].join(",")
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="usage-by-college.csv"');
    res.send([header, ...rows].join("\r\n"));
  } catch (err) {
    next(err);
  }
});

router.get("/backup", requireRoles(Role.ADMIN), async (req, res, next) => {
  try {
    const [
      colleges,
      departments,
      users,
      categories,
      items,
      assets,
      requests,
      requestLines,
      approvalSteps,
      suppliers,
      purchaseOrders,
      purchaseOrderLines,
      goodsReceipts,
      stockMovements,
      systemSettings,
    ] = await Promise.all([
      prisma.college.findMany(),
      prisma.department.findMany(),
      prisma.user.findMany({
        select: {
          id: true,
          username: true,
          fullName: true,
          email: true,
          role: true,
          isActive: true,
          collegeId: true,
          departmentId: true,
          createdAt: true,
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
      prisma.systemSetting.findMany(),
    ]);

    await recordAudit({
      actorId: req.user!.id,
      action: "BACKUP_DOWNLOADED",
      entityType: "System",
    });

    const dateTag = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="inventory-backup-${dateTag}.json"`
    );
    res.send(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          colleges,
          departments,
          users,
          categories,
          items,
          assets,
          requests,
          requestLines,
          approvalSteps,
          suppliers,
          purchaseOrders,
          purchaseOrderLines,
          goodsReceipts,
          stockMovements,
          systemSettings,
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