import { describe, expect, it } from "vitest";
import { FacilityProfile } from "../generated/prisma/client.js";
import { computeHamiltonDistribution, type HeadcountUnitInput } from "./hamilton.service.js";

const SAMPLE_UNITS: HeadcountUnitInput[] = [
  {
    unitCode: "ACC",
    unitName: "Accounting and Finance",
    facilityProfile: FacilityProfile.CLASSROOM_ADMIN,
    academicStaffCount: 20,
    labAssistantCount: 0,
    adminStaffCount: 5,
    studentCount: 200,
  },
  {
    unitCode: "CSE",
    unitName: "Computer Science & Engineering",
    facilityProfile: FacilityProfile.COMPUTER_LAB,
    academicStaffCount: 25,
    labAssistantCount: 6,
    adminStaffCount: 4,
    studentCount: 300,
  },
  {
    unitCode: "PHR",
    unitName: "Pharmacy",
    facilityProfile: FacilityProfile.LAB_INTENSIVE,
    academicStaffCount: 18,
    labAssistantCount: 10,
    adminStaffCount: 3,
    studentCount: 160,
  },
];

describe("Hamilton (Largest Remainder) Distribution Engine", () => {
  it("distributes discrete items proportionally with deterministic remainder tie-breaking", () => {
    const result = computeHamiltonDistribution({
      totalQuantity: 10,
      units: [
        { ...SAMPLE_UNITS[0], unitCode: "B", academicStaffCount: 1, labAssistantCount: 0, adminStaffCount: 0, studentCount: 0 },
        { ...SAMPLE_UNITS[0], unitCode: "A", academicStaffCount: 1, labAssistantCount: 0, adminStaffCount: 0, studentCount: 0 },
        { ...SAMPLE_UNITS[0], unitCode: "C", academicStaffCount: 1, labAssistantCount: 0, adminStaffCount: 0, studentCount: 0 },
      ],
      rule: {
        eligibleProfiles: [],
        weightAcademic: 1,
        weightLabAssistant: 0,
        weightAdmin: 0,
        weightStudent: 0,
        strictExcludeZeroRole: true,
        minFloorPerUnit: 0,
      },
    });

    const sum = result.allocations.reduce((s, a) => s + a.allocatedQty, 0);
    expect(sum).toBe(10);
    // All 3 have equal remainder 0.3333; tie-breaker gives the extra +1 to ascending unitCode "A"
    expect(result.allocations.find((a) => a.unitCode === "A")?.allocatedQty).toBe(4);
    expect(result.allocations.find((a) => a.unitCode === "B")?.allocatedQty).toBe(3);
    expect(result.allocations.find((a) => a.unitCode === "C")?.allocatedQty).toBe(3);
  });

  it("strictly excludes zero-role units BEFORE applying minFloorPerUnit (e.g., Lab Coats)", () => {
    const result = computeHamiltonDistribution({
      totalQuantity: 20,
      units: SAMPLE_UNITS,
      rule: {
        eligibleProfiles: [
          FacilityProfile.COMPUTER_LAB,
          FacilityProfile.LAB_INTENSIVE,
          FacilityProfile.CLASSROOM_ADMIN,
        ],
        weightAcademic: 0,
        weightLabAssistant: 1,
        weightAdmin: 0,
        weightStudent: 0,
        strictExcludeZeroRole: true,
        minFloorPerUnit: 2,
      },
    });

    expect(result.excludedUnitCodes).toEqual(["ACC"]);
    expect(result.eligibleUnitCount).toBe(2);
    // CSE (6) vs PHR (10): floor=2 each (4 used), R=16 -> CSE=2+6=8, PHR=2+10=12
    expect(result.allocations.find((a) => a.unitCode === "CSE")?.allocatedQty).toBe(8);
    expect(result.allocations.find((a) => a.unitCode === "PHR")?.allocatedQty).toBe(12);
  });

  it("rejects allocation when stock is below n * minFloorPerUnit", () => {
    expect(() =>
      computeHamiltonDistribution({
        totalQuantity: 4,
        units: SAMPLE_UNITS,
        rule: {
          eligibleProfiles: [],
          weightAcademic: 1,
          weightLabAssistant: 0,
          weightAdmin: 0,
          weightStudent: 0,
          strictExcludeZeroRole: true,
          minFloorPerUnit: 2,
        },
      })
    ).toThrow(/Insufficient quantity/);
  });
});