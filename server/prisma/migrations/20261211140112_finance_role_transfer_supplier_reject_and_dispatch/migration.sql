-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'PENDING_FINANCE';
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'FUNDS_TRANSFERRED';
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'SUPPLIER_REJECTED';

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'FINANCE';

-- AlterTable
ALTER TABLE "OrderMessage" ADD COLUMN     "readAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN     "deliveryDriverName" TEXT,
ADD COLUMN     "deliveryDriverPhone" TEXT,
ADD COLUMN     "deliveryVehiclePlate" TEXT,
ADD COLUMN     "financeTransferRef" TEXT,
ADD COLUMN     "financeTransferredAt" TIMESTAMP(3),
ADD COLUMN     "financeTransferredById" TEXT,
ADD COLUMN     "supplierDispatchedAt" TIMESTAMP(3),
ADD COLUMN     "supplierRejectedAt" TIMESTAMP(3),
ADD COLUMN     "supplierRejectionReason" TEXT;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_financeTransferredById_fkey" FOREIGN KEY ("financeTransferredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
