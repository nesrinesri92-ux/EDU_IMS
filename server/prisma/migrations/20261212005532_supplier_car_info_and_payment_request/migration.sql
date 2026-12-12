-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'PENDING_SUPPLIER_CHECK';
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'DELIVERY_REQUESTED';
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'SUPPLIER_DELIVERED';
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'PAYMENT_UNVERIFIED';
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'SUPPLIER_UNAVAILABLE';
