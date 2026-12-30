import { OrgUnitLevel } from "../../generated/prisma/client.js";
import { prisma } from "../prisma.js";

export interface HeadcountVector {
  academic: number;
  labAssistant: number;
  admin: number;
  students: number;
}

export interface RollupResult {
  code: string;
  name: string;
  level: OrgUnitLevel;
  direct: HeadcountVector;
  fromChildren: HeadcountVector;
  total: HeadcountVector;
}

const zeroVec = (): HeadcountVector => ({
  academic: 0,
  labAssistant: 0,
  admin: 0,
  students: 0,
});

const addVec = (a: HeadcountVector, b: HeadcountVector): HeadcountVector => ({
  academic: a.academic + b.academic,
  labAssistant: a.labAssistant + b.labAssistant,
  admin: a.admin + b.admin,
  students: a.students + b.students,
});

/**
 * Computes exact Direct, From-Children, and Total Rolled-Up headcounts
 * for University, Colleges, and Departments with ZERO double-counting.
 */
export async function getHeadcountRollup(fiscalYearEFY: string, semester = 1) {
  const units = await prisma.orgUnitExtension.findMany();
  const ledgers = await (prisma as any).headcountLedger.findMany({
    where: { fiscalYearEFY, semester },
  });

  const ledgerByUnit = new Map<string, (typeof ledgers)[number]>();
  for (const ledger of ledgers) {
    const unitKeys = [
      ledger.orgUnitId,
      ledger.orgUnitExtensionId,
      ledger.unitId,
      ledger.orgUnitCode,
      ledger.code,
    ].filter((key): key is string => typeof key === "string");

    for (const key of unitKeys) {
      if (!ledgerByUnit.has(key)) ledgerByUnit.set(key, ledger);
    }
  }

  const getDirect = (u: (typeof units)[number]): HeadcountVector => {
    const unitKeys = [
      u.id,
      u.code,
      (u as any).orgUnitId,
    ].filter((key): key is string => typeof key === "string");
    const l = unitKeys.map((key) => ledgerByUnit.get(key)).find(Boolean);
    if (!l) return zeroVec();
    return {
      academic: l.academicStaffCount,
      labAssistant: l.labAssistantCount,
      admin: l.adminStaffCount,
      students: l.studentCount,
    };
  };

  const deptUnits = units.filter((u) => u.unitLevel === OrgUnitLevel.DEPARTMENT);
  const collegeUnits = units.filter((u) => u.unitLevel === OrgUnitLevel.COLLEGE);
  const univUnit = units.find((u) => u.unitLevel === OrgUnitLevel.UNIVERSITY);

  // 1. Departments: Direct = Total
  const departments: RollupResult[] = deptUnits.map((d) => {
    const direct = getDirect(d);
    return {
      code: d.code,
      name: d.name,
      level: OrgUnitLevel.DEPARTMENT,
      direct,
      fromChildren: zeroVec(),
      total: direct,
    };
  });

  // 2. Colleges: Direct + SUM(their Departments)
  const colleges: RollupResult[] = collegeUnits.map((c) => {
    const direct = getDirect(c);
    const childDepts = deptUnits.filter((d) => d.collegeId === c.collegeId);
    const fromChildren = childDepts.reduce((acc, d) => addVec(acc, getDirect(d)), zeroVec());
    return {
      code: c.code,
      name: c.name,
      level: OrgUnitLevel.COLLEGE,
      direct,
      fromChildren,
      total: addVec(direct, fromChildren),
    };
  });

  // 3. University: Direct + SUM(all Colleges' rolled-up totals)
  const univDirect = univUnit ? getDirect(univUnit) : zeroVec();
  const univFromChildren = colleges.reduce((acc, c) => addVec(acc, c.total), zeroVec());

  const university: RollupResult = {
    code: univUnit?.code ?? "EDU-UNIV",
    name: univUnit?.name ?? "University",
    level: OrgUnitLevel.UNIVERSITY,
    direct: univDirect,
    fromChildren: univFromChildren,
    total: addVec(univDirect, univFromChildren),
  };

  return { university, colleges, departments };
}