import { OrgUnitLevel, Role } from "../generated/prisma/client.js";
import { AppError } from "../lib/errors.js";

/**
 * One organizational unit's OWN directly registered staff & student counts.
 * Never store rolled-up sums in a unit's own row — roll-ups are always computed live!
 */
export interface HeadcountNumbers {
  academicStaffCount: number;
  labAssistantCount: number;
  adminStaffCount: number;
  studentCount: number;
  postgradCount: number;
  otherEmployeeCount: number;
  totalStaff: number;
  totalStudents: number;
}

export interface RawHeadcount {
  academicStaffCount: number;
  labAssistantCount: number;
  adminStaffCount: number;
  studentCount: number;
  postgradCount: number;
  otherEmployeeCount: number;
}

export interface OrgUnitHeadcountRow {
  orgUnitExtensionId: string;
  unitLevel: OrgUnitLevel;
  code: string;
  name: string;
  facilityProfile: string;
  collegeId: string | null;
  departmentId: string | null;
  own: RawHeadcount;
  verifiedBy: string | null;
  effectiveDate: Date | null;
}

export interface DepartmentRollupView {
  orgUnitExtensionId: string;
  code: string;
  name: string;
  facilityProfile: string;
  collegeId: string | null;
  departmentId: string | null;
  own: HeadcountNumbers;
  verifiedBy: string | null;
}

export interface CollegeRollupView {
  orgUnitExtensionId: string;
  code: string;
  name: string;
  collegeId: string | null;
  own: HeadcountNumbers;
  fromDepartments: HeadcountNumbers;
  grandTotal: HeadcountNumbers;
  departments: DepartmentRollupView[];
}

export interface UniversityHierarchyView {
  universityOwn: HeadcountNumbers;
  fromCollegesOwn: HeadcountNumbers;
  fromDepartments: HeadcountNumbers;
  grandTotal: HeadcountNumbers;
  universityUnitId: string | null;
  colleges: CollegeRollupView[];
}

export function zeroCounts(): HeadcountNumbers {
  return {
    academicStaffCount: 0,
    labAssistantCount: 0,
    adminStaffCount: 0,
    studentCount: 0,
    postgradCount: 0,
    otherEmployeeCount: 0,
    totalStaff: 0,
    totalStudents: 0,
  };
}

export function toHeadcountNumbers(raw?: Partial<RawHeadcount> | null): HeadcountNumbers {
  const academic = raw?.academicStaffCount ?? 0;
  const lab = raw?.labAssistantCount ?? 0;
  const admin = raw?.adminStaffCount ?? 0;
  const student = raw?.studentCount ?? 0;
  const postgrad = raw?.postgradCount ?? 0;
  const other = raw?.otherEmployeeCount ?? 0;

  return {
    academicStaffCount: academic,
    labAssistantCount: lab,
    adminStaffCount: admin,
    studentCount: student,
    postgradCount: postgrad,
    otherEmployeeCount: other,
    totalStaff: academic + lab + admin + other,
    totalStudents: student + postgrad,
  };
}

export function addCounts(a: HeadcountNumbers, b: HeadcountNumbers): HeadcountNumbers {
  return toHeadcountNumbers({
    academicStaffCount: a.academicStaffCount + b.academicStaffCount,
    labAssistantCount: a.labAssistantCount + b.labAssistantCount,
    adminStaffCount: a.adminStaffCount + b.adminStaffCount,
    studentCount: a.studentCount + b.studentCount,
    postgradCount: a.postgradCount + b.postgradCount,
    otherEmployeeCount: a.otherEmployeeCount + b.otherEmployeeCount,
  });
}

export function computeHierarchyHeadcounts(
  rows: OrgUnitHeadcountRow[]
): UniversityHierarchyView {
  const univRow = rows.find((r) => r.unitLevel === OrgUnitLevel.UNIVERSITY);
  const collegeRows = rows
    .filter((r) => r.unitLevel === OrgUnitLevel.COLLEGE)
    .sort((a, b) => a.code.localeCompare(b.code));
  const deptRows = rows
    .filter((r) => r.unitLevel === OrgUnitLevel.DEPARTMENT)
    .sort((a, b) => a.code.localeCompare(b.code));

  const universityOwn = toHeadcountNumbers(univRow?.own);
  let fromCollegesOwn = zeroCounts();
  let fromDepartmentsAll = zeroCounts();

  const colleges: CollegeRollupView[] = collegeRows.map((col) => {
    const colOwn = toHeadcountNumbers(col.own);
    fromCollegesOwn = addCounts(fromCollegesOwn, colOwn);

    const childDepts: DepartmentRollupView[] = deptRows
      .filter((d) => d.collegeId && col.collegeId && d.collegeId === col.collegeId)
      .map((d) => ({
        orgUnitExtensionId: d.orgUnitExtensionId,
        code: d.code,
        name: d.name,
        facilityProfile: d.facilityProfile,
        collegeId: d.collegeId,
        departmentId: d.departmentId,
        own: toHeadcountNumbers(d.own),
        verifiedBy: d.verifiedBy,
      }));

    const fromDepts = childDepts.reduce(
      (acc, d) => addCounts(acc, d.own),
      zeroCounts()
    );
    fromDepartmentsAll = addCounts(fromDepartmentsAll, fromDepts);

    return {
      orgUnitExtensionId: col.orgUnitExtensionId,
      code: col.code,
      name: col.name,
      collegeId: col.collegeId,
      own: colOwn,
      fromDepartments: fromDepts,
      grandTotal: addCounts(colOwn, fromDepts),
      departments: childDepts,
    };
  });

  const grandTotal = addCounts(
    universityOwn,
    addCounts(fromCollegesOwn, fromDepartmentsAll)
  );

  return {
    universityOwn,
    fromCollegesOwn,
    fromDepartments: fromDepartmentsAll,
    grandTotal,
    universityUnitId: univRow?.orgUnitExtensionId ?? null,
    colleges,
  };
}

/**
 * Edit permissions:
 *  - DEPT_HEAD           -> ONLY their own department
 *  - COLLEGE_APPROVER    -> ONLY their own college-level staff
 *  - UNIVERSITY_APPROVER -> ONLY central university-level staff
 *  - ADMIN               -> can enter/seed any unit during system onboarding
 */
export function assertCanEditUnitHeadcount(
  actor: { role: Role; collegeId: string | null; departmentId: string | null },
  target: { unitLevel: OrgUnitLevel; collegeId: string | null; departmentId: string | null }
) {
  if (actor.role === Role.ADMIN) {
    return;
  }

  if (actor.role === Role.DEPT_HEAD) {
    if (
      target.unitLevel !== OrgUnitLevel.DEPARTMENT ||
      !actor.departmentId ||
      target.departmentId !== actor.departmentId
    ) {
      throw new AppError(
        403,
        "Department Head can only register and edit their own department's staff and students."
      );
    }
    return;
  }

  if (actor.role === Role.COLLEGE_APPROVER) {
    if (
      target.unitLevel !== OrgUnitLevel.COLLEGE ||
      !actor.collegeId ||
      target.collegeId !== actor.collegeId
    ) {
      throw new AppError(
        403,
        "College can only register its own college-level staff (departments manage their own counts)."
      );
    }
    return;
  }

  if (actor.role === Role.UNIVERSITY_APPROVER) {
    if (target.unitLevel !== OrgUnitLevel.UNIVERSITY) {
      throw new AppError(
        403,
        "University level can only register its own central university staff (colleges and departments register their own)."
      );
    }
    return;
  }

  throw new AppError(403, "You do not have permission to register staff or student counts.");
}

export function filterVisibleHierarchy(
  full: UniversityHierarchyView,
  actor: { role: Role; collegeId: string | null; departmentId: string | null }
) {
  if (actor.role === Role.DEPT_HEAD || actor.role === Role.STAFF) {
    const myDept = full.colleges
      .flatMap((c) => c.departments)
      .find((d) => d.departmentId === actor.departmentId) ?? null;

    return {
      scope: "DEPARTMENT" as const,
      university: null,
      colleges: [],
      myDepartment: myDept,
    };
  }

  if (actor.role === Role.COLLEGE_APPROVER) {
    const myColleges = full.colleges.filter((c) => c.collegeId === actor.collegeId);
    return {
      scope: "COLLEGE" as const,
      university: null,
      colleges: myColleges,
      myDepartment: null,
    };
  }

  return {
    scope: "UNIVERSITY" as const,
    university: {
      unitId: full.universityUnitId,
      own: full.universityOwn,
      fromCollegesOwn: full.fromCollegesOwn,
      fromDepartments: full.fromDepartments,
      grandTotal: full.grandTotal,
    },
    colleges: full.colleges,
    myDepartment: null,
  };
}