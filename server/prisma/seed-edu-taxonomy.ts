import "dotenv/config";
import { FacilityProfile, OrgUnitLevel } from "../src/generated/prisma/client.js";
import { prisma } from "../src/lib/prisma.js";

const EDU_COLLEGES = [
  {
    code: "CBSS",
    name: "College of Business and Social Studies",
    allocatedBudget: "1200000.00",
    departments: [
      { code: "ACC", name: "Accounting and Finance", profile: FacilityProfile.CLASSROOM_ADMIN, ac: 18, lab: 0, adm: 4, stu: 210 },
      { code: "MGT", name: "Management", profile: FacilityProfile.CLASSROOM_ADMIN, ac: 20, lab: 0, adm: 4, stu: 230 },
      { code: "LSCM", name: "Logistics and Supply Chain Management", profile: FacilityProfile.CLASSROOM_ADMIN, ac: 16, lab: 0, adm: 4, stu: 190 },
      { code: "LAW", name: "Law", profile: FacilityProfile.CLASSROOM_ADMIN, ac: 22, lab: 0, adm: 5, stu: 240 },
      { code: "JMC", name: "Journalism and Communication", profile: FacilityProfile.MEDIA_LAB, ac: 14, lab: 3, adm: 3, stu: 150 },
    ],
  },
  {
    code: "CoHS",
    name: "College of Health & Medical Sciences",
    allocatedBudget: "2400000.00",
    departments: [
      { code: "MID", name: "Midwifery", profile: FacilityProfile.CLINICAL_LAB, ac: 16, lab: 5, adm: 3, stu: 140 },
      { code: "IESO", name: "Integrated Emergency Surgery and Obstetrics", profile: FacilityProfile.CLINICAL_PG, ac: 12, lab: 4, adm: 2, stu: 65 },
      { code: "PHR", name: "Pharmacy", profile: FacilityProfile.LAB_INTENSIVE, ac: 18, lab: 9, adm: 3, stu: 180 },
      { code: "MED", name: "Medicine", profile: FacilityProfile.CLINICAL_LAB, ac: 30, lab: 10, adm: 6, stu: 310 },
      { code: "MLR", name: "Medical Laboratory and Radiology", profile: FacilityProfile.LAB_INTENSIVE, ac: 15, lab: 8, adm: 3, stu: 160 },
      { code: "PBH", name: "Public Health", profile: FacilityProfile.CLINICAL_FIELD, ac: 14, lab: 2, adm: 3, stu: 170 },
      { code: "SGA", name: "Surgery and Anesthesia", profile: FacilityProfile.CLINICAL_LAB, ac: 14, lab: 6, adm: 3, stu: 95 },
      { code: "NUR", name: "Nursing", profile: FacilityProfile.CLINICAL_LAB, ac: 20, lab: 6, adm: 4, stu: 220 },
    ],
  },
  {
    code: "CoE",
    name: "College of Engineering",
    allocatedBudget: "3200000.00",
    departments: [
      { code: "MME", name: "Metallurgical and Materials Engineering", profile: FacilityProfile.WORKSHOP_LAB, ac: 16, lab: 7, adm: 3, stu: 130 },
      { code: "BSH", name: "Basic Sciences and Humanities", profile: FacilityProfile.LAB_CLASSROOM, ac: 24, lab: 6, adm: 4, stu: 360 },
      { code: "MVE", name: "Motor Vehicle Engineering", profile: FacilityProfile.WORKSHOP_LAB, ac: 18, lab: 8, adm: 4, stu: 155 },
      { code: "PRE", name: "Production Engineering", profile: FacilityProfile.WORKSHOP_LAB, ac: 16, lab: 7, adm: 3, stu: 140 },
      { code: "ELE", name: "Electronics Engineering", profile: FacilityProfile.LAB_INTENSIVE, ac: 20, lab: 8, adm: 3, stu: 185 },
      { code: "ELP", name: "Electrical Engineering", profile: FacilityProfile.LAB_INTENSIVE, ac: 22, lab: 8, adm: 4, stu: 210 },
      { code: "CSE", name: "Computer Science & Engineering", profile: FacilityProfile.COMPUTER_LAB, ac: 26, lab: 6, adm: 4, stu: 320 },
      { code: "CHE", name: "Chemical Engineering", profile: FacilityProfile.LAB_INTENSIVE, ac: 18, lab: 9, adm: 3, stu: 160 },
      { code: "CIV", name: "Civil Engineering", profile: FacilityProfile.WORKSHOP_LAB, ac: 24, lab: 7, adm: 4, stu: 260 },
      { code: "ARM", name: "Armament Engineering", profile: FacilityProfile.WORKSHOP_LAB, ac: 15, lab: 6, adm: 3, stu: 110 },
      { code: "AER", name: "Aerospace Engineering", profile: FacilityProfile.WORKSHOP_LAB, ac: 16, lab: 6, adm: 3, stu: 120 },
    ],
  },
];

async function main() {
  const fiscalYearEFY = "2019 EFY";
  console.log(`Seeding EDU 3 Colleges & 24 Departments (${fiscalYearEFY}) and replacing old placeholders...`);

  await prisma.systemSetting.upsert({
    where: { key: "FIXED_ASSET_UNIT_THRESHOLD_ETB" },
    update: {},
    create: {
      key: "FIXED_ASSET_UNIT_THRESHOLD_ETB",
      value: "1000",
      description: "Unit cost threshold (ETB) triggering automatic PIN assignment (Proclamation No. 1333/2024).",
    },
  });
  await prisma.systemSetting.upsert({
    where: { key: "CURRENT_FISCAL_YEAR_EFY" },
    update: {},
    create: {
      key: "CURRENT_FISCAL_YEAR_EFY",
      value: fiscalYearEFY,
      description: "Active Ethiopian Fiscal Year (July 1 – June 30).",
    },
  });

  await prisma.orgUnitExtension.upsert({
    where: { code: "EDU-UNIV" },
    update: { name: "Ethiopian Defence University" },
    create: {
      unitLevel: OrgUnitLevel.UNIVERSITY,
      code: "EDU-UNIV",
      name: "Ethiopian Defence University",
      facilityProfile: FacilityProfile.CENTRAL_ADMIN,
    },
  });

  await prisma.efyBudgetAllocation.upsert({
    where: { unitKey_fiscalYearEFY: { unitKey: "UNIV", fiscalYearEFY } },
    update: {},
    create: {
      unitKey: "UNIV",
      unitLevel: OrgUnitLevel.UNIVERSITY,
      fiscalYearEFY,
      approvedBudget: "12000000.00",
      notes: "University central appropriation",
    },
  });

  const savedColleges: Record<string, string> = {};
  const savedDepts: Record<string, string> = {};

  for (const colDef of EDU_COLLEGES) {
    let col = await prisma.college.findFirst({
      where: { OR: [{ code: colDef.code }, { name: colDef.name }] },
    });
    if (col) {
      col = await prisma.college.update({
        where: { id: col.id },
        data: { code: colDef.code, name: colDef.name },
      });
    } else {
      col = await prisma.college.create({
        data: {
          code: colDef.code,
          name: colDef.name,
          allocatedBudget: colDef.allocatedBudget,
        },
      });
    }
    savedColleges[colDef.code] = col.id;

    const colExt = await prisma.orgUnitExtension.upsert({
      where: { code: colDef.code },
      update: { name: colDef.name, collegeId: col.id },
      create: {
        unitLevel: OrgUnitLevel.COLLEGE,
        code: colDef.code,
        name: colDef.name,
        facilityProfile: FacilityProfile.CENTRAL_ADMIN,
        collegeId: col.id,
      },
    });

    await prisma.efyBudgetAllocation.upsert({
      where: { unitKey_fiscalYearEFY: { unitKey: `COL:${col.id}`, fiscalYearEFY } },
      update: {},
      create: {
        unitKey: `COL:${col.id}`,
        unitLevel: OrgUnitLevel.COLLEGE,
        fiscalYearEFY,
        approvedBudget: colDef.allocatedBudget,
        collegeId: col.id,
        notes: `College appropriation for ${col.code}`,
      },
    });

    const deptBudgetShare = ((Number(colDef.allocatedBudget) * 0.75) / colDef.departments.length).toFixed(2);
    let sumAc = 0, sumLab = 0, sumAdm = 0, sumStu = 0;

    for (const dDef of colDef.departments) {
      sumAc += dDef.ac;
      sumLab += dDef.lab;
      sumAdm += dDef.adm;
      sumStu += dDef.stu;

      let dept = await prisma.department.findFirst({
        where: {
          OR: [
            { code: dDef.code },
            { collegeId: col.id, name: dDef.name },
          ],
        },
      });
      if (dept) {
        dept = await prisma.department.update({
          where: { id: dept.id },
          data: { code: dDef.code, name: dDef.name, collegeId: col.id },
        });
      } else {
        dept = await prisma.department.create({
          data: {
            code: dDef.code,
            name: dDef.name,
            collegeId: col.id,
            allocatedBudget: deptBudgetShare,
          },
        });
      }
      savedDepts[dDef.code] = dept.id;

      const deptExt = await prisma.orgUnitExtension.upsert({
        where: { code: dDef.code },
        update: { name: dDef.name, facilityProfile: dDef.profile, collegeId: col.id, departmentId: dept.id },
        create: {
          unitLevel: OrgUnitLevel.DEPARTMENT,
          code: dDef.code,
          name: dDef.name,
          facilityProfile: dDef.profile,
          collegeId: col.id,
          departmentId: dept.id,
        },
      });

      await prisma.unitHeadcountLedger.upsert({
        where: {
          orgUnitExtensionId_fiscalYearEFY_semester: {
            orgUnitExtensionId: deptExt.id,
            fiscalYearEFY,
            semester: 1,
          },
        },
        update: {},
        create: {
          orgUnitExtensionId: deptExt.id,
          collegeId: col.id,
          departmentId: dept.id,
          fiscalYearEFY,
          semester: 1,
          academicStaffCount: dDef.ac,
          labAssistantCount: dDef.lab,
          adminStaffCount: dDef.adm,
          studentCount: dDef.stu,
          verifiedBy: "System Seed",
        },
      });

      await prisma.efyBudgetAllocation.upsert({
        where: { unitKey_fiscalYearEFY: { unitKey: `DEPT:${dept.id}`, fiscalYearEFY } },
        update: {},
        create: {
          unitKey: `DEPT:${dept.id}`,
          unitLevel: OrgUnitLevel.DEPARTMENT,
          fiscalYearEFY,
          approvedBudget: deptBudgetShare,
          collegeId: col.id,
          departmentId: dept.id,
          notes: `Department allocation for ${dept.code}`,
        },
      });
    }

    await prisma.unitHeadcountLedger.upsert({
      where: {
        orgUnitExtensionId_fiscalYearEFY_semester: {
          orgUnitExtensionId: colExt.id,
          fiscalYearEFY,
          semester: 1,
        },
      },
      update: {
        academicStaffCount: sumAc,
        labAssistantCount: sumLab,
        adminStaffCount: sumAdm,
        studentCount: sumStu,
      },
      create: {
        orgUnitExtensionId: colExt.id,
        collegeId: col.id,
        fiscalYearEFY,
        semester: 1,
        academicStaffCount: sumAc,
        labAssistantCount: sumLab,
        adminStaffCount: sumAdm,
        studentCount: sumStu,
        verifiedBy: "System Seed",
      },
    });
  }

  // Migrate any remaining users/requests off old placeholders & remove old placeholders
  const oldColMap: Record<string, string> = {
    CCI: savedColleges["CoE"],
    CNCS: savedColleges["CoHS"],
    CET: savedColleges["CoE"],
  };
  const oldDeptMap: Record<string, string> = {
    CS: savedDepts["CSE"],
    IS: savedDepts["ACC"],
    CHEM: savedDepts["CHE"],
    PHYS: savedDepts["BSH"],
    ECE: savedDepts["ELE"],
    ME: savedDepts["MVE"],
  };

  for (const [oldCode, newDeptId] of Object.entries(oldDeptMap)) {
    const oldDept = await prisma.department.findUnique({ where: { code: oldCode } });
    if (!oldDept || oldDept.id === newDeptId) continue;
    const newDept = await prisma.department.findUniqueOrThrow({ where: { id: newDeptId } });

    await prisma.user.updateMany({
      where: { departmentId: oldDept.id },
      data: { departmentId: newDept.id, collegeId: newDept.collegeId },
    });
    await prisma.request.updateMany({
      where: { departmentId: oldDept.id },
      data: { departmentId: newDept.id, collegeId: newDept.collegeId },
    });
    await prisma.requisitionBatch.updateMany({
      where: { departmentId: oldDept.id },
      data: { departmentId: newDept.id, collegeId: newDept.collegeId },
    });
    await prisma.efyBudgetAllocation.deleteMany({ where: { departmentId: oldDept.id } });
    await prisma.orgUnitExtension.deleteMany({ where: { departmentId: oldDept.id } });
    await prisma.department.delete({ where: { id: oldDept.id } }).catch(() => {});
  }

  for (const [oldCode, newColId] of Object.entries(oldColMap)) {
    const oldCol = await prisma.college.findUnique({ where: { code: oldCode } });
    if (!oldCol || oldCol.id === newColId) continue;

    await prisma.user.updateMany({ where: { collegeId: oldCol.id }, data: { collegeId: newColId } });
    await prisma.request.updateMany({ where: { collegeId: oldCol.id }, data: { collegeId: newColId } });
    await prisma.budgetTransaction.updateMany({ where: { collegeId: oldCol.id }, data: { collegeId: newColId } });
    await prisma.requisitionBatch.updateMany({ where: { collegeId: oldCol.id }, data: { collegeId: newColId } });
    await prisma.efyBudgetAllocation.deleteMany({ where: { collegeId: oldCol.id } });
    await prisma.orgUnitExtension.deleteMany({ where: { collegeId: oldCol.id } });
    await prisma.college.delete({ where: { id: oldCol.id } }).catch(() => {});
  }

  await prisma.orgUnitExtension.deleteMany({
    where: { code: { in: ["CCI", "CNCS", "CET", "CS", "IS", "CHEM", "PHYS", "ECE", "ME"] } },
  });

  // Distribution Rules
  const stationery = await prisma.category.upsert({
    where: { name: "Office Stationery" },
    update: {},
    create: { name: "Office Stationery" },
  });
  const labCons = await prisma.category.upsert({
    where: { name: "Laboratory Consumables" },
    update: {},
    create: { name: "Laboratory Consumables" },
  });

  await prisma.itemDistributionRule.upsert({
    where: { name: "Lab Coats & Protective Gear (Strict Lab Staff)" },
    update: {},
    create: {
      name: "Lab Coats & Protective Gear (Strict Lab Staff)",
      categoryId: labCons.id,
      eligibleProfiles: [
        FacilityProfile.CLINICAL_LAB,
        FacilityProfile.CLINICAL_PG,
        FacilityProfile.LAB_INTENSIVE,
        FacilityProfile.WORKSHOP_LAB,
        FacilityProfile.LAB_CLASSROOM,
        FacilityProfile.COMPUTER_LAB,
      ],
      weightAcademic: 0,
      weightLabAssistant: 1,
      weightAdmin: 0,
      weightStudent: 0,
      strictExcludeZeroRole: true,
      minFloorPerUnit: 1,
    },
  });

  await prisma.itemDistributionRule.upsert({
    where: { name: "Academic Stationery (Staff + Students Weighted)" },
    update: {},
    create: {
      name: "Academic Stationery (Staff + Students Weighted)",
      categoryId: stationery.id,
      eligibleProfiles: [],
      weightAcademic: 2,
      weightLabAssistant: 1,
      weightAdmin: 1,
      weightStudent: 0.1,
      strictExcludeZeroRole: true,
      minFloorPerUnit: 2,
    },
  });

  console.log("EDU Taxonomy active: CBSS (5), CoHS (8), CoE (11) — old placeholders removed!");
}

main()
  .catch((err) => {
    console.error("EDU seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });