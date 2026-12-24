-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN     "adminPaymentApprovedAt" TIMESTAMP(3),
ADD COLUMN     "adminPaymentRequestedAt" TIMESTAMP(3),
ADD COLUMN     "supplierPaidAt" TIMESTAMP(3);
