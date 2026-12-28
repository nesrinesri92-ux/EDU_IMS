/*
  Warnings:

  - A unique constraint covering the columns `[pinCode]` on the table `Asset` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "OrgUnitLevel" AS ENUM ('UNIVERSITY', 'COLLEGE', 'DEPARTMENT');

-- CreateEnum
CREATE TYPE "FacilityProfile" AS ENUM ('CLASSROOM_ADMIN', 'MEDIA_LAB', 'CLINICAL_LAB', 'CLINICAL_PG', 'CLINICAL_FIELD', 'LAB_INTENSIVE', 'WORKSHOP_LAB', 'LAB_CLASSROOM', 'COMPUTER_LAB', 'CENTRAL_ADMIN');

-- CreateEnum
CREATE TYPE "VoucherModel" AS ENUM ('MODEL_19', 'MODEL_20', 'MODEL_21', 'MODEL_22');

-- CreateEnum
CREATE TYPE "BatchStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'MODEL_21_APPROVED', 'DISTRIBUTED', 'CANCELLED');

-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "pinCode" TEXT;

-- AlterTable
ALTER TABLE "StockMovement" ADD COLUMN     "expiryDate" TIMESTAMP(3),
ADD COLUMN     "lotNumber" TEXT,
ADD COLUMN     "voucherModel" TEXT;

-- CreateTable
CREATE TABLE "OrgUnitExtension" (
    "id" TEXT NOT NULL,
    "unitLevel" "OrgUnitLevel" NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "facilityProfile" "FacilityProfile" NOT NULL DEFAULT 'CLASSROOM_ADMIN',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "collegeId" TEXT,
    "departmentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrgUnitExtension_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UnitHeadcountLedger" (
    "id" TEXT NOT NULL,
    "orgUnitExtensionId" TEXT NOT NULL,
    "collegeId" TEXT,
    "departmentId" TEXT,
    "fiscalYearEFY" TEXT NOT NULL,
    "semester" INTEGER NOT NULL DEFAULT 1,
    "academicStaffCount" INTEGER NOT NULL DEFAULT 0,
    "labAssistantCount" INTEGER NOT NULL DEFAULT 0,
    "adminStaffCount" INTEGER NOT NULL DEFAULT 0,
    "studentCount" INTEGER NOT NULL DEFAULT 0,
    "postgradCount" INTEGER NOT NULL DEFAULT 0,
    "otherEmployeeCount" INTEGER NOT NULL DEFAULT 0,
    "effectiveDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UnitHeadcountLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemDistributionRule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "eligibleProfiles" "FacilityProfile"[],
    "weightAcademic" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "weightLabAssistant" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "weightAdmin" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "weightStudent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "strictExcludeZeroRole" BOOLEAN NOT NULL DEFAULT false,
    "minFloorPerUnit" INTEGER NOT NULL DEFAULT 0,
    "maxCapPerUnit" INTEGER,
    "roundingMethod" TEXT NOT NULL DEFAULT 'HAMILTON',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ItemDistributionRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequisitionBatch" (
    "id" TEXT NOT NULL,
    "batchNumber" TEXT NOT NULL,
    "parentReqId" TEXT,
    "reqLevel" "OrgUnitLevel" NOT NULL,
    "voucherModel" "VoucherModel" NOT NULL DEFAULT 'MODEL_20',
    "fiscalYearEFY" TEXT NOT NULL,
    "semester" INTEGER NOT NULL DEFAULT 1,
    "status" "BatchStatus" NOT NULL DEFAULT 'DRAFT',
    "totalQuantity" INTEGER NOT NULL,
    "unitCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "collegeId" TEXT,
    "departmentId" TEXT,
    "itemId" TEXT NOT NULL,
    "ruleId" TEXT,
    "createdById" TEXT NOT NULL,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RequisitionBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DistributionAllocation" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "targetCollegeId" TEXT,
    "targetDepartmentId" TEXT,
    "unitCode" TEXT NOT NULL,
    "unitName" TEXT NOT NULL,
    "eligibleWeight" DOUBLE PRECISION NOT NULL,
    "exactQuota" DOUBLE PRECISION NOT NULL,
    "remainder" DOUBLE PRECISION NOT NULL,
    "allocatedQty" INTEGER NOT NULL,
    "issuedQty" INTEGER NOT NULL DEFAULT 0,
    "voucherRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DistributionAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EfyBudgetAllocation" (
    "id" TEXT NOT NULL,
    "unitKey" TEXT NOT NULL,
    "unitLevel" "OrgUnitLevel" NOT NULL,
    "fiscalYearEFY" TEXT NOT NULL,
    "approvedBudget" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "preEncumbered" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "encumbered" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "actualExpenditure" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "collegeId" TEXT,
    "departmentId" TEXT,
    "allocatedById" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EfyBudgetAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OrgUnitExtension_code_key" ON "OrgUnitExtension"("code");

-- CreateIndex
CREATE INDEX "OrgUnitExtension_unitLevel_idx" ON "OrgUnitExtension"("unitLevel");

-- CreateIndex
CREATE INDEX "OrgUnitExtension_collegeId_idx" ON "OrgUnitExtension"("collegeId");

-- CreateIndex
CREATE INDEX "OrgUnitExtension_departmentId_idx" ON "OrgUnitExtension"("departmentId");

-- CreateIndex
CREATE INDEX "UnitHeadcountLedger_fiscalYearEFY_semester_idx" ON "UnitHeadcountLedger"("fiscalYearEFY", "semester");

-- CreateIndex
CREATE UNIQUE INDEX "UnitHeadcountLedger_orgUnitExtensionId_fiscalYearEFY_semest_key" ON "UnitHeadcountLedger"("orgUnitExtensionId", "fiscalYearEFY", "semester");

-- CreateIndex
CREATE UNIQUE INDEX "ItemDistributionRule_name_key" ON "ItemDistributionRule"("name");

-- CreateIndex
CREATE UNIQUE INDEX "RequisitionBatch_batchNumber_key" ON "RequisitionBatch"("batchNumber");

-- CreateIndex
CREATE INDEX "RequisitionBatch_fiscalYearEFY_reqLevel_idx" ON "RequisitionBatch"("fiscalYearEFY", "reqLevel");

-- CreateIndex
CREATE INDEX "RequisitionBatch_status_idx" ON "RequisitionBatch"("status");

-- CreateIndex
CREATE INDEX "DistributionAllocation_batchId_idx" ON "DistributionAllocation"("batchId");

-- CreateIndex
CREATE UNIQUE INDEX "DistributionAllocation_batchId_unitCode_key" ON "DistributionAllocation"("batchId", "unitCode");

-- CreateIndex
CREATE INDEX "EfyBudgetAllocation_fiscalYearEFY_unitLevel_idx" ON "EfyBudgetAllocation"("fiscalYearEFY", "unitLevel");

-- CreateIndex
CREATE UNIQUE INDEX "EfyBudgetAllocation_unitKey_fiscalYearEFY_key" ON "EfyBudgetAllocation"("unitKey", "fiscalYearEFY");

-- CreateIndex
CREATE UNIQUE INDEX "Asset_pinCode_key" ON "Asset"("pinCode");

-- AddForeignKey
ALTER TABLE "OrgUnitExtension" ADD CONSTRAINT "OrgUnitExtension_collegeId_fkey" FOREIGN KEY ("collegeId") REFERENCES "College"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgUnitExtension" ADD CONSTRAINT "OrgUnitExtension_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnitHeadcountLedger" ADD CONSTRAINT "UnitHeadcountLedger_orgUnitExtensionId_fkey" FOREIGN KEY ("orgUnitExtensionId") REFERENCES "OrgUnitExtension"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnitHeadcountLedger" ADD CONSTRAINT "UnitHeadcountLedger_collegeId_fkey" FOREIGN KEY ("collegeId") REFERENCES "College"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnitHeadcountLedger" ADD CONSTRAINT "UnitHeadcountLedger_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemDistributionRule" ADD CONSTRAINT "ItemDistributionRule_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequisitionBatch" ADD CONSTRAINT "RequisitionBatch_parentReqId_fkey" FOREIGN KEY ("parentReqId") REFERENCES "RequisitionBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequisitionBatch" ADD CONSTRAINT "RequisitionBatch_collegeId_fkey" FOREIGN KEY ("collegeId") REFERENCES "College"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequisitionBatch" ADD CONSTRAINT "RequisitionBatch_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequisitionBatch" ADD CONSTRAINT "RequisitionBatch_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequisitionBatch" ADD CONSTRAINT "RequisitionBatch_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "ItemDistributionRule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequisitionBatch" ADD CONSTRAINT "RequisitionBatch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DistributionAllocation" ADD CONSTRAINT "DistributionAllocation_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "RequisitionBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DistributionAllocation" ADD CONSTRAINT "DistributionAllocation_targetCollegeId_fkey" FOREIGN KEY ("targetCollegeId") REFERENCES "College"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DistributionAllocation" ADD CONSTRAINT "DistributionAllocation_targetDepartmentId_fkey" FOREIGN KEY ("targetDepartmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EfyBudgetAllocation" ADD CONSTRAINT "EfyBudgetAllocation_collegeId_fkey" FOREIGN KEY ("collegeId") REFERENCES "College"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EfyBudgetAllocation" ADD CONSTRAINT "EfyBudgetAllocation_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EfyBudgetAllocation" ADD CONSTRAINT "EfyBudgetAllocation_allocatedById_fkey" FOREIGN KEY ("allocatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
