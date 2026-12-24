import { describe, expect, it } from "vitest";
import { PurchaseOrderStatus } from "../generated/prisma/client.js";
import {
  assertCanPlaceOrderWithSupplier,
  validateReceiveLineQuantity,
} from "./procurement.service.js";

describe("Procurement & Finance Gate Rules", () => {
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

 it("blocks paying supplier before Finance transfer AND Admin approval", () => {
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
});