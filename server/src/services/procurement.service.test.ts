import { describe, expect, it } from "vitest";
import {
  assertCanFinanceTransfer,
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

  it("blocks Finance transfer until Storekeeper GRN, Procurement ask, and Admin approval", () => {
    expect(() =>
      assertCanFinanceTransfer({ hasStoreReceipt: false, procurementVerifiedReceiptAt: new Date(), adminPaymentApprovedAt: new Date() })
    ).toThrow(/Storekeeper GRN/);

    expect(() =>
      assertCanFinanceTransfer({ hasStoreReceipt: true, procurementVerifiedReceiptAt: new Date(), adminPaymentApprovedAt: null })
    ).toThrow(/Admin must approve/);
  });

  it("blocks paying supplier until Storekeeper receives goods, Admin approves & Finance transfers", () => {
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