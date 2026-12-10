import { describe, expect, it } from "vitest";
import { validateReceiveLineQuantity } from "./procurement.service.js";

describe("Goods Receipt Quantity Guard", () => {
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
});