import { describe, expect, it } from "vitest";
import { RequestStatus } from "../generated/prisma/client.js";
import { evaluateDeptHeadApprovalTransition } from "./workflow.service.js";

describe("Approval Skip-Level Engine", () => {
  it("skips College and University approval for small consumable requests", () => {
    const res = evaluateDeptHeadApprovalTransition({
      hasAnyAsset: false,
      totalEstimatedCost: 3500,
      smallRequestMaxCost: 5000,
    });
    expect(res).toEqual({
      nextStatus: RequestStatus.APPROVED_FOR_STORE,
      skippedCollegeAndUniversity: true,
    });
  });

  it("requires College and University approval if cost exceeds threshold", () => {
    const res = evaluateDeptHeadApprovalTransition({
      hasAnyAsset: false,
      totalEstimatedCost: 6500,
      smallRequestMaxCost: 5000,
    });
    expect(res).toEqual({
      nextStatus: RequestStatus.PENDING_COLLEGE,
      skippedCollegeAndUniversity: false,
    });
  });

  it("NEVER skips College and University approval if request includes an ASSET", () => {
    const res = evaluateDeptHeadApprovalTransition({
      hasAnyAsset: true,
      totalEstimatedCost: 1000,
      smallRequestMaxCost: 5000,
    });
    expect(res).toEqual({
      nextStatus: RequestStatus.PENDING_COLLEGE,
      skippedCollegeAndUniversity: false,
    });
  });
});