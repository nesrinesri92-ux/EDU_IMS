/*
  Warnings:

  - You are about to drop the column `supplierDispatchedAt` on the `PurchaseOrder` table. All the data in the column will be lost.
  - You are about to drop the column `supplierNote` on the `PurchaseOrder` table. All the data in the column will be lost.
  - You are about to drop the column `supplierReference` on the `PurchaseOrder` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "MaintenanceCategory" AS ENUM ('SERVICE_CARE', 'GARAGE_MAINTENANCE', 'REPAIR', 'INSPECTION');

-- CreateEnum
CREATE TYPE "MaintenanceStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- AlterTable
ALTER TABLE "Item" ADD COLUMN     "imageUrl" TEXT;

-- AlterTable
ALTER TABLE "PurchaseOrder" DROP COLUMN "supplierDispatchedAt",
DROP COLUMN "supplierNote",
DROP COLUMN "supplierReference";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "avatarUrl" TEXT,
ADD COLUMN     "jobTitle" TEXT,
ADD COLUMN     "phone" TEXT;

-- CreateTable
CREATE TABLE "MaintenanceRecord" (
    "id" TEXT NOT NULL,
    "recordNumber" TEXT NOT NULL,
    "category" "MaintenanceCategory" NOT NULL DEFAULT 'SERVICE_CARE',
    "status" "MaintenanceStatus" NOT NULL DEFAULT 'OPEN',
    "itemId" TEXT,
    "assetId" TEXT,
    "vehicleOrUnitLabel" TEXT,
    "odometerOrHours" TEXT,
    "issueDescription" TEXT NOT NULL,
    "actionTaken" TEXT,
    "cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "performedByName" TEXT,
    "serviceDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextServiceDate" TIMESTAMP(3),
    "loggedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MaintenanceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MaintenanceRecord_recordNumber_key" ON "MaintenanceRecord"("recordNumber");

-- CreateIndex
CREATE INDEX "MaintenanceRecord_status_idx" ON "MaintenanceRecord"("status");

-- CreateIndex
CREATE INDEX "MaintenanceRecord_category_idx" ON "MaintenanceRecord"("category");

-- CreateIndex
CREATE INDEX "MaintenanceRecord_itemId_idx" ON "MaintenanceRecord"("itemId");

-- CreateIndex
CREATE INDEX "MaintenanceRecord_assetId_idx" ON "MaintenanceRecord"("assetId");

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_loggedById_fkey" FOREIGN KEY ("loggedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
