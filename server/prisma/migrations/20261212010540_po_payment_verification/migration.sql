-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN     "paymentIssueNote" TEXT,
ADD COLUMN     "paymentVerifiedAt" TIMESTAMP(3);
