-- AlterTable
ALTER TABLE "BudgetTransaction" ADD COLUMN     "departmentId" TEXT;

-- AlterTable
ALTER TABLE "Department" ADD COLUMN     "allocatedBudget" DECIMAL(14,2) NOT NULL DEFAULT 150000,
ADD COLUMN     "spentBudget" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "BudgetTransaction_departmentId_idx" ON "BudgetTransaction"("departmentId");

-- AddForeignKey
ALTER TABLE "BudgetTransaction" ADD CONSTRAINT "BudgetTransaction_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
