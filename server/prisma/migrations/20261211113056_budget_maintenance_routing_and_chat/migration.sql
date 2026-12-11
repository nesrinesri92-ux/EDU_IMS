-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('ALLOCATION', 'REQUEST_COMMITMENT', 'PO_PAYMENT', 'REFUND');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MaintenanceStatus" ADD VALUE 'RECEIVED';
ALTER TYPE "MaintenanceStatus" ADD VALUE 'IN_REPAIR';
ALTER TYPE "MaintenanceStatus" ADD VALUE 'FIXED';
ALTER TYPE "MaintenanceStatus" ADD VALUE 'RETURNED';

-- AlterEnum
ALTER TYPE "RequestStatus" ADD VALUE 'PAYMENT_AND_DRIVER';

-- AlterTable
ALTER TABLE "College" ADD COLUMN     "allocatedBudget" DECIMAL(14,2) NOT NULL DEFAULT 500000,
ADD COLUMN     "spentBudget" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "MaintenanceRecord" ADD COLUMN     "intakeDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "responsiblePersonId" TEXT,
ADD COLUMN     "responsiblePersonName" TEXT,
ADD COLUMN     "returnedAt" TIMESTAMP(3),
ADD COLUMN     "returnedToName" TEXT;

-- AlterTable
ALTER TABLE "Request" ADD COLUMN     "driverName" TEXT,
ADD COLUMN     "driverPlate" TEXT,
ADD COLUMN     "exceedsBudget" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "fulfillmentRoute" TEXT,
ADD COLUMN     "necessityJustification" TEXT,
ADD COLUMN     "paymentClearedAt" TIMESTAMP(3),
ADD COLUMN     "paymentReference" TEXT,
ADD COLUMN     "remindWhenAvailable" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reminderNotifiedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Supplier" ADD COLUMN     "cityRegion" TEXT,
ADD COLUMN     "isExternal" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "BudgetTransaction" (
    "id" TEXT NOT NULL,
    "transactionNumber" TEXT NOT NULL,
    "type" "TransactionType" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "description" TEXT NOT NULL,
    "collegeId" TEXT,
    "supplierId" TEXT,
    "requestId" TEXT,
    "purchaseOrderId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BudgetTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderMessage" (
    "id" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BudgetTransaction_transactionNumber_key" ON "BudgetTransaction"("transactionNumber");

-- CreateIndex
CREATE INDEX "BudgetTransaction_collegeId_idx" ON "BudgetTransaction"("collegeId");

-- CreateIndex
CREATE INDEX "BudgetTransaction_supplierId_idx" ON "BudgetTransaction"("supplierId");

-- CreateIndex
CREATE INDEX "OrderMessage_purchaseOrderId_createdAt_idx" ON "OrderMessage"("purchaseOrderId", "createdAt");

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_responsiblePersonId_fkey" FOREIGN KEY ("responsiblePersonId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BudgetTransaction" ADD CONSTRAINT "BudgetTransaction_collegeId_fkey" FOREIGN KEY ("collegeId") REFERENCES "College"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BudgetTransaction" ADD CONSTRAINT "BudgetTransaction_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BudgetTransaction" ADD CONSTRAINT "BudgetTransaction_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BudgetTransaction" ADD CONSTRAINT "BudgetTransaction_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BudgetTransaction" ADD CONSTRAINT "BudgetTransaction_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderMessage" ADD CONSTRAINT "OrderMessage_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderMessage" ADD CONSTRAINT "OrderMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
