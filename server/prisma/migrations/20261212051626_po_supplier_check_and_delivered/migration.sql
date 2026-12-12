/*
  Warnings:

  - The values [DELIVERY_REQUESTED,PAYMENT_UNVERIFIED,SUPPLIER_UNAVAILABLE] on the enum `PurchaseOrderStatus` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "PurchaseOrderStatus_new" AS ENUM ('DRAFT', 'PENDING_SUPPLIER_CHECK', 'PENDING_FINANCE', 'FUNDS_TRANSFERRED', 'ORDERED', 'SUPPLIER_DELIVERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'SUPPLIER_REJECTED', 'CANCELLED');
ALTER TABLE "public"."PurchaseOrder" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "PurchaseOrder" ALTER COLUMN "status" TYPE "PurchaseOrderStatus_new" USING ("status"::text::"PurchaseOrderStatus_new");
ALTER TYPE "PurchaseOrderStatus" RENAME TO "PurchaseOrderStatus_old";
ALTER TYPE "PurchaseOrderStatus_new" RENAME TO "PurchaseOrderStatus";
DROP TYPE "public"."PurchaseOrderStatus_old";
ALTER TABLE "PurchaseOrder" ALTER COLUMN "status" SET DEFAULT 'DRAFT';
COMMIT;
