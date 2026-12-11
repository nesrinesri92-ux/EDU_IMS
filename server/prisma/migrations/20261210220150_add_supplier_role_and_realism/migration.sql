-- CreateEnum
CREATE TYPE "RequestPriority" AS ENUM ('LOW', 'NORMAL', 'URGENT');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'SUPPLIER';

-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN     "supplierAcknowledgedAt" TIMESTAMP(3),
ADD COLUMN     "supplierDispatchNote" TEXT,
ADD COLUMN     "supplierDispatchedAt" TIMESTAMP(3),
ADD COLUMN     "supplierExpectedDelivery" TIMESTAMP(3),
ADD COLUMN     "supplierNote" TEXT,
ADD COLUMN     "supplierReference" TEXT;

-- AlterTable
ALTER TABLE "Request" ADD COLUMN     "neededByDate" TIMESTAMP(3),
ADD COLUMN     "priority" "RequestPriority" NOT NULL DEFAULT 'NORMAL';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isDemoAccount" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "supplierId" TEXT;

-- CreateIndex
CREATE INDEX "User_supplierId_idx" ON "User"("supplierId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
