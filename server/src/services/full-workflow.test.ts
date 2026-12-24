import { describe, expect, it } from "vitest";
import {
  MovementType,
  PurchaseOrderStatus,
  RequestStatus,
} from "../generated/prisma/client.js";
import {
  canBroadcastRequest,
  checkCollegeBudget,
  evaluateDeptHeadApprovalTransition,
  evaluateRequestRouting,
} from "./workflow.service.js";
import {
  assertCanPlaceOrderWithSupplier,
  validateReceiveLineQuantity,
} from "./procurement.service.js";
import { computeConsumableDelta } from "./stock.service.js";
import { normalizeOptionalImageUrl, validateImageUpload } from "./upload.service.js";

describe("Full University Procurement & Inventory Workflow Rules", () => {
  it("1. Enforces Department Approval Gate before broadcasting outside department", () => {
    expect(canBroadcastRequest(RequestStatus.PENDING_DEPT_HEAD)).toBe(false);
    expect(canBroadcastRequest(RequestStatus.CHANGES_REQUESTED)).toBe(false);
    expect(canBroadcastRequest(RequestStatus.PENDING_COLLEGE)).toBe(true);
    expect(canBroadcastRequest(RequestStatus.APPROVED_FOR_STORE)).toBe(true);
  });

  it("2. Routes small consumables fast-track vs large/asset requests up the chain", () => {
    const small = evaluateDeptHeadApprovalTransition({
      hasAnyAsset: false,
      totalEstimatedCost: 2500,
      smallRequestMaxCost: 5000,
    });
    expect(small.nextStatus).toBe(RequestStatus.APPROVED_FOR_STORE);
    expect(small.skippedCollegeAndUniversity).toBe(true);

    const large = evaluateDeptHeadApprovalTransition({
      hasAnyAsset: false,
      totalEstimatedCost: 18000,
      smallRequestMaxCost: 5000,
    });
    expect(large.nextStatus).toBe(RequestStatus.PENDING_COLLEGE);
    expect(large.skippedCollegeAndUniversity).toBe(false);
  });

  it("3. Routes in-store requests vs out-of-stock procurement requests", () => {
    expect(evaluateRequestRouting({ allLinesInStore: true })).toBe("STORE_PAYMENT_DRIVER");
    expect(evaluateRequestRouting({ allLinesInStore: false })).toBe("UNIVERSITY_PROCUREMENT");
  });

  it("4. Blocks requests exceeding remaining college budget", () => {
    expect(
      checkCollegeBudget({ allocatedBudget: 500000, spentBudget: 495000, requestCost: 10000 })
    ).toEqual({ remainingBudget: 5000, exceedsBudget: true });

    expect(
      checkCollegeBudget({ allocatedBudget: 500000, spentBudget: 100000, requestCost: 10000 })
    ).toEqual({ remainingBudget: 400000, exceedsBudget: false });
  });

  it("5. Blocks Procurement from paying supplier until Finance transfers AND Admin approves", () => {
    expect(() =>
      assertCanPlaceOrderWithSupplier(PurchaseOrderStatus.PENDING_FINANCE, null)
    ).toThrow(/Finance must transfer funds/);

    expect(() =>
      assertCanPlaceOrderWithSupplier(PurchaseOrderStatus.FUNDS_TRANSFERRED, null)
    ).toThrow(/Admin Approval/);

    expect(() =>
      assertCanPlaceOrderWithSupplier(PurchaseOrderStatus.FUNDS_TRANSFERRED, new Date())
    ).not.toThrow();
  });

  it("6. Prevents negative stock and over-receiving goods", () => {
    expect(() =>
      computeConsumableDelta({ type: MovementType.OUT, quantity: 20, currentStock: 5 })
    ).toThrow(/Insufficient stock/);

    expect(() =>
      validateReceiveLineQuantity({
        quantityOrdered: 10,
        quantityAlreadyReceived: 6,
        quantityGoodNow: 5,
        quantityDamagedNow: 0,
      })
    ).toThrow(/Cannot receive more than remaining/);
  });

  it("7. Validates image uploads and handles no-image fallback", () => {
    expect(normalizeOptionalImageUrl(null)).toBeNull();
    expect(() =>
      validateImageUpload({ mimeType: "text/plain", sizeBytes: 100, originalName: "bad.txt" })
    ).toThrow(/Only JPG, PNG, and WebP/);
  });
});