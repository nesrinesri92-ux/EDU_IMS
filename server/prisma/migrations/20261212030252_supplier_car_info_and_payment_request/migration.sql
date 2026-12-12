-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN     "deliveryExtraInfo" TEXT,
ADD COLUMN     "deliveryVehicleType" TEXT,
ADD COLUMN     "supplierPaymentRequestedAt" TIMESTAMP(3);
