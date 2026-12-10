import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/prisma.js";

async function main() {
  const backupsDir = path.resolve(process.cwd(), "../backups");
  fs.mkdirSync(backupsDir, { recursive: true });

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
    auditLogs,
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
    prisma.auditLog.findMany(),
    prisma.systemSetting.findMany(),
  ]);

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const filePath = path.join(backupsDir, `inventory-backup-${stamp}.json`);

  fs.writeFileSync(
    filePath,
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
        auditLogs,
        systemSettings,
      },
      null,
      2
    ),
    "utf-8"
  );

  console.log(`Backup saved to: ${filePath}`);
}

main()
  .catch((err) => {
    console.error("Backup failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });