-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "RequestStatus" ADD VALUE 'PENDING_ADMIN_PURCHASE';
ALTER TYPE "RequestStatus" ADD VALUE 'ADMIN_APPROVED_FOR_PO';

-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN     "procurementVerifiedReceiptAt" TIMESTAMP(3),
ADD COLUMN     "procurementVerifiedReceiptById" TEXT;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_procurementVerifiedReceiptById_fkey" FOREIGN KEY ("procurementVerifiedReceiptById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
