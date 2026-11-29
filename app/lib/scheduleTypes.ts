export const Frequency = {
  WEEKLY: "WEEKLY",
  BIWEEKLY: "BIWEEKLY",
  MONTHLY: "MONTHLY",
  CUSTOM_DAYS: "CUSTOM_DAYS",
} as const;

export type Frequency = (typeof Frequency)[keyof typeof Frequency];

export const ExecutionMode = {
  DRAFT_ONLY: "DRAFT_ONLY",
  SEND_INVOICE: "SEND_INVOICE",
  COMPLETE_NET_TERMS: "COMPLETE_NET_TERMS",
} as const;

export type ExecutionMode = (typeof ExecutionMode)[keyof typeof ExecutionMode];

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
