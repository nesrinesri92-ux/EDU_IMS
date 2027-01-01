export const DEFAULT_SLA_HOURS = 48;
export const WARNING_SLA_HOURS = 36;

const TERMINAL_STATUSES = new Set([
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
  "RECEIVED",
  "SUPPLIER_REJECTED",
  "SUPPLIER_UNAVAILABLE",
]);

export interface SlaResult {
  hoursElapsed: number;
  hoursOverdue: number;
  isOverdue: boolean;
  level: "OK" | "WARNING" | "OVERDUE";
}

/**
 * Computes approval/fulfillment SLA status for any request or Purchase Order.
 * Flags items waiting >= 36h as WARNING and >= 48h as OVERDUE.
 */
export function computeSlaStatus(params: {
  sinceDate: Date | string;
  status: string;
  now?: Date;
  thresholdHours?: number;
}): SlaResult {
  if (TERMINAL_STATUSES.has(params.status)) {
    return { hoursElapsed: 0, hoursOverdue: 0, isOverdue: false, level: "OK" };
  }

  const startMs = new Date(params.sinceDate).getTime();
  const nowMs = (params.now ?? new Date()).getTime();
  const threshold = params.thresholdHours ?? DEFAULT_SLA_HOURS;

  const hoursElapsed = Math.max(0, Math.floor((nowMs - startMs) / 3600000));
  const isOverdue = hoursElapsed >= threshold;
  const hoursOverdue = isOverdue ? hoursElapsed - threshold : 0;

  let level: SlaResult["level"] = "OK";
  if (isOverdue) level = "OVERDUE";
  else if (hoursElapsed >= Math.min(WARNING_SLA_HOURS, threshold - 6)) level = "WARNING";

  return { hoursElapsed, hoursOverdue, isOverdue, level };
}