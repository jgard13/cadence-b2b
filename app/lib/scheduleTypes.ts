export const Frequency = {
  WEEKLY: "WEEKLY",
  BIWEEKLY: "BIWEEKLY",
  MONTHLY: "MONTHLY",
  CUSTOM_DAYS: "CUSTOM_DAYS",
} as const;

export type Frequency = (typeof Frequency)[keyof typeof Frequency];

export const ExecutionMode = {
  SEND_INVOICE: "SEND_INVOICE",
  DRAFT_ONLY: "DRAFT_ONLY",
} as const;

export type ExecutionMode = (typeof ExecutionMode)[keyof typeof ExecutionMode];

const LEGACY_SEND_INVOICE_MODES = new Set<string>([
  "COMPLETE_NET_TERMS",
  "AUTO_COMPLETE",
]);

/**
 * Normalizes any persisted execution mode (including legacy auto-complete values
 * stored in PostgreSQL before the Shopify Checkout-only update) to a valid mode.
 */
export function normalizeExecutionMode(
  mode: string | null | undefined,
): ExecutionMode {
  if (mode === ExecutionMode.DRAFT_ONLY) {
    return ExecutionMode.DRAFT_ONLY;
  }
  return ExecutionMode.SEND_INVOICE;
}

/**
 * Parses and validates an execution mode submitted from a form/API request.
 * Legacy auto-complete values normalize to SEND_INVOICE; any other unknown
 * value returns null so callers can reject it.
 */
export function parseExecutionModeInput(
  rawMode: string | null | undefined,
): ExecutionMode | null {
  const trimmed = String(rawMode || "").trim();
  if (trimmed === ExecutionMode.SEND_INVOICE) {
    return ExecutionMode.SEND_INVOICE;
  }
  if (trimmed === ExecutionMode.DRAFT_ONLY) {
    return ExecutionMode.DRAFT_ONLY;
  }
  if (LEGACY_SEND_INVOICE_MODES.has(trimmed)) {
    return ExecutionMode.SEND_INVOICE;
  }
  return null;
}

export const ScheduleStatus = {
  ACTIVE: "ACTIVE",
  PAUSED: "PAUSED",
  OVERDUE_HOLD: "OVERDUE_HOLD",
} as const;

export type ScheduleStatus =
  (typeof ScheduleStatus)[keyof typeof ScheduleStatus];

export const ExecutionStatus = {
  SUCCESS: "SUCCESS",
  SKIPPED_OVERDUE: "SKIPPED_OVERDUE",
  FAILED: "FAILED",
} as const;

export type ExecutionStatus =
  (typeof ExecutionStatus)[keyof typeof ExecutionStatus];
