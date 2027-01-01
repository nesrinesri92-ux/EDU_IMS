import { describe, expect, it } from "vitest";
import { computeSlaStatus } from "./sla.service.js";

describe("Approval SLA Alert Engine", () => {
  const now = new Date("2027-01-03T12:00:00Z");

  it("marks recent pending requests as OK", () => {
    const res = computeSlaStatus({
      sinceDate: new Date("2027-01-03T02:00:00Z"), // 10h ago
      status: "PENDING_DEPT_HEAD",
      now,
    });
    expect(res).toEqual({ hoursElapsed: 10, hoursOverdue: 0, isOverdue: false, level: "OK" });
  });

  it("marks requests waiting 36-47h as WARNING", () => {
    const res = computeSlaStatus({
      sinceDate: new Date("2027-01-01T22:00:00Z"), // 38h ago
      status: "PENDING_COLLEGE",
      now,
    });
    expect(res.level).toBe("WARNING");
    expect(res.isOverdue).toBe(false);
  });

  it("marks requests waiting >= 48h as OVERDUE", () => {
    const res = computeSlaStatus({
      sinceDate: new Date("2027-01-01T06:00:00Z"), // 54h ago
      status: "PENDING_UNIVERSITY",
      now,
    });
    expect(res).toEqual({ hoursElapsed: 54, hoursOverdue: 6, isOverdue: true, level: "OVERDUE" });
  });

  it("never flags terminal statuses as overdue", () => {
    const res = computeSlaStatus({
      sinceDate: new Date("2026-01-01T00:00:00Z"),
      status: "COMPLETED",
      now,
    });
    expect(res.isOverdue).toBe(false);
    expect(res.level).toBe("OK");
  });
});