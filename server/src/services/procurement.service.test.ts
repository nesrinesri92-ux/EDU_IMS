import { describe, expect, it } from "vitest";
import {
  assertCanPaySupplierAfterArrival,
  validateReceiveLineQuantity,
} from "./procurement.service.js";

describe("Procurement Pay-On-Delivery & Receiving Rules", () => {
  it("accepts partial deliveries within ordered quantity", () => {
    const remaining = validateReceiveLineQuantity({
      quantityOrdered: 10,
      quantityAlreadyReceived: 2,
      quantityGoodNow: 5,
      quantityDamagedNow: 1,
    });
    expect(remaining).toBe(3);
  });

  it("blocks receiving more than ordered quantity", () => {
    expect(() =>
      validateReceiveLineQuantity({
        quantityOrdered: 5,
        quantityAlreadyReceived: 3,
        quantityGoodNow: 3,
        quantityDamagedNow: 0,
      })
    ).toThrow(/Cannot receive more than remaining/);
  });

  it("blocks paying supplier until Storekeeper receives goods, Finance transfers & Admin approves", () => {
    expect(() =>
      assertCanPaySupplierAfterArrival({
        hasStoreReceipt: false,
        financeTransferredAt: new Date(),
        adminPaymentApprovedAt: new Date(),
      })
    ).toThrow(/Storekeeper/);

    expect(() =>
      assertCanPaySupplierAfterArrival({
        hasStoreReceipt: true,
        financeTransferredAt: null,
        adminPaymentApprovedAt: new Date(),
      })
    ).toThrow(/Finance must transfer/);

    expect(() =>
      assertCanPaySupplierAfterArrival({
        hasStoreReceipt: true,
        financeTransferredAt: new Date(),
        adminPaymentApprovedAt: null,
      })
    ).toThrow(/Admin Approval/);

    expect(() =>
      assertCanPaySupplierAfterArrival({
        hasStoreReceipt: true,
        financeTransferredAt: new Date(),
        adminPaymentApprovedAt: new Date(),
      })
    ).not.toThrow();
  });
});