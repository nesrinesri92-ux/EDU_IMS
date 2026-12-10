import { describe, expect, it } from "vitest";
import { MovementType } from "../generated/prisma/client.js";
import { computeConsumableDelta } from "./stock.service.js";

describe("Double-Entry Stock Ledger Math", () => {
  it("adds stock on IN movements", () => {
    const res = computeConsumableDelta({
      type: MovementType.IN,
      quantity: 15,
      currentStock: 10,
    });
    expect(res).toEqual({ delta: 15, nextBalance: 25 });
  });

  it("subtracts stock on OUT movements when sufficient stock exists", () => {
    const res = computeConsumableDelta({
      type: MovementType.OUT,
      quantity: 4,
      currentStock: 10,
    });
    expect(res).toEqual({ delta: -4, nextBalance: 6 });
  });

  it("blocks OUT movements that would cause negative stock", () => {
    expect(() =>
      computeConsumableDelta({
        type: MovementType.OUT,
        quantity: 12,
        currentStock: 10,
      })
    ).toThrow(/Insufficient stock/);
  });

  it("calculates positive or negative delta on ADJUST (physical stock count)", () => {
    const surplus = computeConsumableDelta({
      type: MovementType.ADJUST,
      quantity: 14,
      currentStock: 10,
    });
    expect(surplus).toEqual({ delta: 4, nextBalance: 14 });

    const shortage = computeConsumableDelta({
      type: MovementType.ADJUST,
      quantity: 7,
      currentStock: 10,
    });
    expect(shortage).toEqual({ delta: -3, nextBalance: 7 });
  });

  it("rejects negative quantities", () => {
    expect(() =>
      computeConsumableDelta({
        type: MovementType.IN,
        quantity: -5,
        currentStock: 10,
      })
    ).toThrow(/non-negative/);
  });
});