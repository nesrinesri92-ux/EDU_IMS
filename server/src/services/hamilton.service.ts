import type { FacilityProfile } from "../generated/prisma/client.js";
import { AppError } from "../lib/errors.js";

export interface HeadcountUnitInput {
  unitCode: string;
  unitName: string;
  collegeId?: string | null;
  departmentId?: string | null;
  facilityProfile: FacilityProfile;
  academicStaffCount: number;
  labAssistantCount: number;
  adminStaffCount: number;
  studentCount: number;
  postgradCount?: number;
}

export interface DistributionRuleInput {
  eligibleProfiles: FacilityProfile[];
  weightAcademic: number;
  weightLabAssistant: number;
  weightAdmin: number;
  weightStudent: number;
  strictExcludeZeroRole: boolean;
  minFloorPerUnit: number;
  maxCapPerUnit?: number | null;
}

export interface HamiltonAllocationResultItem {
  unitCode: string;
  unitName: string;
  collegeId: string | null;
  departmentId: string | null;
  eligibleWeight: number;
  exactQuota: number;
  remainder: number;
  allocatedQty: number;
}

export interface HamiltonAllocationOutput {
  totalQuantity: number;
  floorApplied: number;
  totalEligibleWeight: number;
  eligibleUnitCount: number;
  excludedUnitCodes: string[];
  allocations: HamiltonAllocationResultItem[];
}

/**
 * Pure Largest-Remainder (Hamilton) allocator for discrete university inventory distribution.
 * - Filters ineligible facilityProfiles & zero-weight units (when strictExcludeZeroRole = true) BEFORE floor.
 * - Guards against insufficient quantity (Q < n * floor) and over-capacity (Q > n * maxCap).
 * - Assigns integer floors + proportional base + top L remainders (deterministic ascending unitCode tie-break).
 */
export function computeHamiltonDistribution(params: {
  totalQuantity: number;
  units: HeadcountUnitInput[];
  rule: DistributionRuleInput;
}): HamiltonAllocationOutput {
  const { totalQuantity, units, rule } = params;

  if (!Number.isInteger(totalQuantity) || totalQuantity <= 0) {
    throw new AppError(400, "Total quantity to distribute must be a positive whole number.");
  }
  if (rule.minFloorPerUnit < 0 || !Number.isInteger(rule.minFloorPerUnit)) {
    throw new AppError(400, "Minimum floor per unit must be a non-negative integer.");
  }
  if (
    rule.maxCapPerUnit !== undefined &&
    rule.maxCapPerUnit !== null &&
    rule.maxCapPerUnit < rule.minFloorPerUnit
  ) {
    throw new AppError(400, "Max cap per unit cannot be less than min floor per unit.");
  }

  const excludedUnitCodes: string[] = [];
  const eligible: Array<{ unit: HeadcountUnitInput; weight: number }> = [];

  for (const u of units) {
    const profileAllowed =
      rule.eligibleProfiles.length === 0 || rule.eligibleProfiles.includes(u.facilityProfile);

    const weight =
      u.academicStaffCount * rule.weightAcademic +
      u.labAssistantCount * rule.weightLabAssistant +
      u.adminStaffCount * rule.weightAdmin +
      (u.studentCount + (u.postgradCount ?? 0)) * rule.weightStudent;

    if (!profileAllowed || (rule.strictExcludeZeroRole && weight <= 0)) {
      excludedUnitCodes.push(u.unitCode);
      continue;
    }

    eligible.push({ unit: u, weight });
  }

  const n = eligible.length;
  if (n === 0) {
    throw new AppError(400, "No eligible organizational units match this distribution rule.");
  }

  const floor = rule.minFloorPerUnit;
  if (totalQuantity < n * floor) {
    throw new AppError(
      409,
      `Insufficient quantity (${totalQuantity}) to guarantee minimum floor of ${floor} across ${n} eligible units (needs at least ${n * floor}).`
    );
  }

  const cap = rule.maxCapPerUnit ?? null;
  if (cap !== null && totalQuantity > n * cap) {
    throw new AppError(
      409,
      `Total quantity (${totalQuantity}) exceeds max cap (${cap}) across ${n} eligible units (max capacity ${n * cap}).`
    );
  }

  const remainingPool = totalQuantity - n * floor;
  const totalWeight = eligible.reduce((s, e) => s + e.weight, 0);

  const working = eligible.map(({ unit, weight }) => {
    const exactQuota =
      totalWeight > 0 ? (weight / totalWeight) * remainingPool : remainingPool / n;
    const maxExtra = cap !== null ? Math.max(0, cap - floor) : Infinity;
    const baseExtra = Math.min(maxExtra, Math.floor(exactQuota));
    const remainder = exactQuota - Math.floor(exactQuota);

    return {
      unitCode: unit.unitCode,
      unitName: unit.unitName,
      collegeId: unit.collegeId ?? null,
      departmentId: unit.departmentId ?? null,
      eligibleWeight: Number(weight.toFixed(4)),
      exactQuota: Number((floor + exactQuota).toFixed(4)),
      remainder: Number(remainder.toFixed(6)),
      allocatedQty: floor + baseExtra,
      maxCap: cap,
    };
  });

  // Sort copy by remainder DESC, deterministic tie-break by ascending unitCode
  const ranked = [...working].sort((a, b) => {
    if (Math.abs(b.remainder - a.remainder) > 1e-9) {
      return b.remainder - a.remainder;
    }
    return a.unitCode.localeCompare(b.unitCode);
  });

  const assignedSum = working.reduce((s, w) => s + w.allocatedQty, 0);
  let leftover = totalQuantity - assignedSum;

  // Distribute leftover 1-by-1 respecting maxCap
  let pass = 0;
  while (leftover > 0 && pass < 2) {
    for (const item of ranked) {
      if (leftover === 0) break;
      if (item.maxCap !== null && item.allocatedQty >= item.maxCap) continue;
      item.allocatedQty += 1;
      leftover -= 1;
    }
    pass += 1;
  }

  // Return sorted cleanly by ascending unitCode for display
  const allocations: HamiltonAllocationResultItem[] = working
    .sort((a, b) => a.unitCode.localeCompare(b.unitCode))
    .map(({ maxCap: _cap, ...rest }) => rest);

  return {
    totalQuantity,
    floorApplied: floor,
    totalEligibleWeight: Number(totalWeight.toFixed(4)),
    eligibleUnitCount: n,
    excludedUnitCodes,
    allocations,
  };
}