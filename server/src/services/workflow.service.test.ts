import { describe, expect, it } from "vitest";
import { RequestStatus } from "../generated/prisma/client.js";
import {
  canBroadcastRequest,
  checkCollegeBudget,
  evaluateDeptHeadApprovalTransition,
  evaluateRequestRouting,
} from "./workflow.service.js";

describe("Workflow Routing, Dept Gate & Budget Checks", () => {
  it("skips College and University approval for small consumable requests", () => {
    const res = evaluateDeptHeadApprovalTransition({
      hasAnyAsset: false,
      totalEstimatedCost: 3500,
      smallRequestMaxCost: 5000,
    });
    expect(res.nextStatus).toBe(RequestStatus.APPROVED_FOR_STORE);
    expect(res.skippedCollegeAndUniversity).toBe(true);
  });

  it("routes stocked requests to STORE_PAYMENT_DRIVER and out-of-stock to UNIVERSITY_PROCUREMENT", () => {
    expect(evaluateRequestRouting({ allLinesInStore: true })).toBe("STORE_PAYMENT_DRIVER");
    expect(evaluateRequestRouting({ allLinesInStore: false })).toBe("UNIVERSITY_PROCUREMENT");
  });

  it("blocks broadcasting unapproved department requests", () => {
    expect(canBroadcastRequest(RequestStatus.PENDING_DEPT_HEAD)).toBe(false);
    expect(canBroadcastRequest(RequestStatus.CHANGES_REQUESTED)).toBe(false);
    expect(canBroadcastRequest(RequestStatus.PENDING_COLLEGE)).toBe(true);
    expect(canBroadcastRequest(RequestStatus.APPROVED_FOR_STORE)).toBe(true);
  });

  it("checks college remaining budget and flags over-budget requests", () => {
    const ok = checkCollegeBudget({ allocatedBudget: 500000, spentBudget: 100000, requestCost: 25000 });
    expect(ok).toEqual({ remainingBudget: 400000, exceedsBudget: false });

    const over = checkCollegeBudget({ allocatedBudget: 500000, spentBudget: 490000, requestCost: 25000 });
    expect(over).toEqual({ remainingBudget: 10000, exceedsBudget: true });
  });
});