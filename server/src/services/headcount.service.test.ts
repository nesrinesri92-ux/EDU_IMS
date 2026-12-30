import { describe, expect, it } from "vitest";
import { OrgUnitLevel, Role } from "../generated/prisma/client.js";
import {
  assertCanEditUnitHeadcount,
  computeHierarchyHeadcounts,
  filterVisibleHierarchy,
  type OrgUnitHeadcountRow,
} from "./headcount.service.js";

const SAMPLE_ROWS: OrgUnitHeadcountRow[] = [
  {
    orgUnitExtensionId: "ext-univ",
    unitLevel: OrgUnitLevel.UNIVERSITY,
    code: "EDU-UNIV",
    name: "Ethiopian Defence University",
    facilityProfile: "CENTRAL_ADMIN",
    collegeId: null,
    departmentId: null,
    own: { academicStaffCount: 5, labAssistantCount: 0, adminStaffCount: 40, studentCount: 0, postgradCount: 0, otherEmployeeCount: 15 },
    verifiedBy: "Admin",
    effectiveDate: null,
  },
  {
    orgUnitExtensionId: "ext-coe",
    unitLevel: OrgUnitLevel.COLLEGE,
    code: "CoE",
    name: "College of Engineering",
    facilityProfile: "CENTRAL_ADMIN",
    collegeId: "col-coe",
    departmentId: null,
    own: { academicStaffCount: 4, labAssistantCount: 2, adminStaffCount: 12, studentCount: 0, postgradCount: 0, otherEmployeeCount: 3 },
    verifiedBy: "Dean",
    effectiveDate: null,
  },
  {
    orgUnitExtensionId: "ext-cse",
    unitLevel: OrgUnitLevel.DEPARTMENT,
    code: "CSE",
    name: "Computer Science & Engineering",
    facilityProfile: "COMPUTER_LAB",
    collegeId: "col-coe",
    departmentId: "dept-cse",
    own: { academicStaffCount: 20, labAssistantCount: 6, adminStaffCount: 4, studentCount: 300, postgradCount: 20, otherEmployeeCount: 0 },
    verifiedBy: "CSE Head",
    effectiveDate: null,
  },
  {
    orgUnitExtensionId: "ext-civ",
    unitLevel: OrgUnitLevel.DEPARTMENT,
    code: "CIV",
    name: "Civil Engineering",
    facilityProfile: "WORKSHOP_LAB",
    collegeId: "col-coe",
    departmentId: "dept-civ",
    own: { academicStaffCount: 18, labAssistantCount: 5, adminStaffCount: 3, studentCount: 250, postgradCount: 10, otherEmployeeCount: 0 },
    verifiedBy: "CIV Head",
    effectiveDate: null,
  },
  {
    orgUnitExtensionId: "ext-cbss",
    unitLevel: OrgUnitLevel.COLLEGE,
    code: "CBSS",
    name: "College of Business and Social Studies",
    facilityProfile: "CENTRAL_ADMIN",
    collegeId: "col-cbss",
    departmentId: null,
    own: { academicStaffCount: 2, labAssistantCount: 0, adminStaffCount: 8, studentCount: 0, postgradCount: 0, otherEmployeeCount: 2 },
    verifiedBy: "CBSS Dean",
    effectiveDate: null,
  },
];

describe("3-Tier Headcount Roll-Up & Strict Unit Isolation", () => {
  it("computes College own vs departments separately and University grand total with zero double-counting", () => {
    const h = computeHierarchyHeadcounts(SAMPLE_ROWS);
    const coe = h.colleges.find((c) => c.code === "CoE")!;

    // CoE own staff: 4 + 2 + 12 + 3 = 21
    expect(coe.own.totalStaff).toBe(21);
    // CoE from departments: CSE (30) + CIV (26) = 56
    expect(coe.fromDepartments.totalStaff).toBe(56);
    expect(coe.fromDepartments.totalStudents).toBe(580);
    // CoE grand total: 21 + 56 = 77
    expect(coe.grandTotal.totalStaff).toBe(77);

    // University own central staff: 5 + 40 + 15 = 60
    expect(h.universityOwn.totalStaff).toBe(60);
    // From colleges own: CoE (21) + CBSS (12) = 33
    expect(h.fromCollegesOwn.totalStaff).toBe(33);
    // From departments: 56
    expect(h.fromDepartments.totalStaff).toBe(56);
    // Whole University Total: 60 + 33 + 56 = 149
    expect(h.grandTotal.totalStaff).toBe(149);
    expect(h.grandTotal.totalStudents).toBe(580);
  });

  it("allows each unit to register ONLY its own staff/students", () => {
    // Dept Head CAN edit own dept, CANNOT edit another dept or college
    expect(() =>
      assertCanEditUnitHeadcount(
        { role: Role.DEPT_HEAD, collegeId: "col-coe", departmentId: "dept-cse" },
        { unitLevel: OrgUnitLevel.DEPARTMENT, collegeId: "col-coe", departmentId: "dept-cse" }
      )
    ).not.toThrow();

    expect(() =>
      assertCanEditUnitHeadcount(
        { role: Role.DEPT_HEAD, collegeId: "col-coe", departmentId: "dept-cse" },
        { unitLevel: OrgUnitLevel.DEPARTMENT, collegeId: "col-coe", departmentId: "dept-civ" }
      )
    ).toThrow(/own department/);

    // College Approver CAN edit own college, CANNOT overwrite department or university
    expect(() =>
      assertCanEditUnitHeadcount(
        { role: Role.COLLEGE_APPROVER, collegeId: "col-coe", departmentId: null },
        { unitLevel: OrgUnitLevel.COLLEGE, collegeId: "col-coe", departmentId: null }
      )
    ).not.toThrow();

    expect(() =>
      assertCanEditUnitHeadcount(
        { role: Role.COLLEGE_APPROVER, collegeId: "col-coe", departmentId: null },
        { unitLevel: OrgUnitLevel.DEPARTMENT, collegeId: "col-coe", departmentId: "dept-cse" }
      )
    ).toThrow(/college-level staff/);

    // University Approver CAN edit central university only
    expect(() =>
      assertCanEditUnitHeadcount(
        { role: Role.UNIVERSITY_APPROVER, collegeId: null, departmentId: null },
        { unitLevel: OrgUnitLevel.UNIVERSITY, collegeId: null, departmentId: null }
      )
    ).not.toThrow();

    expect(() =>
      assertCanEditUnitHeadcount(
        { role: Role.UNIVERSITY_APPROVER, collegeId: null, departmentId: null },
        { unitLevel: OrgUnitLevel.COLLEGE, collegeId: "col-coe", departmentId: null }
      )
    ).toThrow(/central university/);
  });

  it("filters visible hierarchy strictly to each role's boundary", () => {
    const full = computeHierarchyHeadcounts(SAMPLE_ROWS);

    const collegeView = filterVisibleHierarchy(full, {
      role: Role.COLLEGE_APPROVER,
      collegeId: "col-coe",
      departmentId: null,
    });
    expect(collegeView.university).toBeNull();
    expect(collegeView.colleges.map((c) => c.code)).toEqual(["CoE"]);
    expect(collegeView.colleges[0].departments.map((d) => d.code)).toEqual(["CIV", "CSE"]);

    const deptView = filterVisibleHierarchy(full, {
      role: Role.DEPT_HEAD,
      collegeId: "col-coe",
      departmentId: "dept-cse",
    });
    expect(deptView.university).toBeNull();
    expect(deptView.colleges).toEqual([]);
    expect(deptView.myDepartment?.code).toBe("CSE");
  });
});