-- DropForeignKey
ALTER TABLE "Request" DROP CONSTRAINT "Request_collegeId_fkey";

-- DropForeignKey
ALTER TABLE "Request" DROP CONSTRAINT "Request_departmentId_fkey";

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "collegeId" TEXT,
ADD COLUMN     "departmentId" TEXT,
ADD COLUMN     "unitLevel" "OrgUnitLevel";

-- AlterTable
ALTER TABLE "Request" ADD COLUMN     "requestLevel" "OrgUnitLevel" NOT NULL DEFAULT 'DEPARTMENT',
ALTER COLUMN "collegeId" DROP NOT NULL,
ALTER COLUMN "departmentId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "AuditLog_collegeId_createdAt_idx" ON "AuditLog"("collegeId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_departmentId_createdAt_idx" ON "AuditLog"("departmentId", "createdAt");

-- CreateIndex
CREATE INDEX "Request_requestLevel_idx" ON "Request"("requestLevel");

-- AddForeignKey
ALTER TABLE "Request" ADD CONSTRAINT "Request_collegeId_fkey" FOREIGN KEY ("collegeId") REFERENCES "College"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Request" ADD CONSTRAINT "Request_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
