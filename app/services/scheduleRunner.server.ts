import {
  ExecutionStatus,
  Frequency,
  ScheduleStatus,
} from "@prisma/client";
import prisma from "../db.server";
import {
  ExecutionMode,
  normalizeExecutionMode,
} from "../lib/scheduleTypes";
import {
  MISSING_COMPANY_CONTACT_ERROR,
  checkLocationOverdueOrders,
  createB2BDraftOrder,
  formatUserErrors,
  resolveCompanyContactId,
  sendDraftOrderInvoice,
  type AdminClient,
} from "./shopifyB2B.server";

const IDEMPOTENCY_WINDOW_MS = 12 * 60 * 60 * 1000;

export type ExecuteScheduleOutcome =
  | "SUCCESS"
  | "SKIPPED_OVERDUE"
  | "SKIPPED_IDEMPOTENT"
  | "FAILED"
  | "NOT_FOUND";

export interface ExecuteScheduleResult {
  ok: boolean;
  status: ExecuteScheduleOutcome;
  message: string;
  draftOrderId?: string | null;
  draftOrderName?: string | null;
  invoiceUrl?: string | null;
  overdueOrderNames?: string[];
}

function formatUtcYyyymmdd(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

export function computeNextRunAt(
  fromDate: Date,
  frequency: Frequency,
  intervalDays?: number | null,
): Date {
  const next = new Date(fromDate.getTime());

  switch (frequency) {
    case Frequency.WEEKLY:
      next.setUTCDate(next.getUTCDate() + 7);
      return next;
    case Frequency.BIWEEKLY:
      next.setUTCDate(next.getUTCDate() + 14);
      return next;
    case Frequency.MONTHLY: {
      const targetYear = next.getUTCFullYear();
      const targetMonth = next.getUTCMonth() + 1;
      const originalDay = next.getUTCDate();
      // Clamp day to the last day of the target month to avoid overflow (e.g. Jan 31 -> Feb 28/29)
      const lastDayOfTargetMonth = new Date(
        Date.UTC(targetYear, targetMonth + 1, 0),
      ).getUTCDate();
      next.setUTCDate(1);
      next.setUTCMonth(targetMonth);
      next.setUTCDate(Math.min(originalDay, lastDayOfTargetMonth));
      return next;
    }
    case Frequency.CUSTOM_DAYS: {
      const days =
        typeof intervalDays === "number" && intervalDays > 0
          ? Math.floor(intervalDays)
          : 30;
      next.setUTCDate(next.getUTCDate() + days);
      return next;
    }
    default:
      next.setUTCDate(next.getUTCDate() + 30);
      return next;
  }
}

export async function executeSchedule(
  admin: AdminClient,
  scheduleId: string,
  isManualTest = false,
): Promise<ExecuteScheduleResult> {
  const schedule = await prisma.recurringSchedule.findUnique({
    where: { id: scheduleId },
    include: { lineItems: true },
  });

  if (!schedule) {
    return {
      ok: false,
      status: "NOT_FOUND",
      message: "Recurring schedule not found.",
    };
  }

  const now = new Date();

  // 1. Idempotency check (for scheduled/automated runs)
  if (!isManualTest && schedule.lastRunAt) {
    const elapsedMs = now.getTime() - schedule.lastRunAt.getTime();
    if (elapsedMs < IDEMPOTENCY_WINDOW_MS) {
      return {
        ok: true,
        status: "SKIPPED_IDEMPOTENT",
        message: "Skipped: schedule already executed within the last 12 hours.",
      };
    }
  }

  if (schedule.lineItems.length === 0) {
    const errorMessage = "Schedule has no line items configured.";
    await prisma.executionLog.create({
      data: {
        scheduleId: schedule.id,
        shop: schedule.shop,
        status: ExecutionStatus.FAILED,
        errorMessage,
      },
    });
    return {
      ok: false,
      status: "FAILED",
      message: errorMessage,
    };
  }

  let draftOrderId: string | null = null;
  let draftOrderName: string | null = null;
  let invoiceUrl: string | null = null;

  try {
    // 2. Overdue invoice hold check
    if (schedule.pauseOnOverdue) {
      const overdueCheck = await checkLocationOverdueOrders(
        admin,
        schedule.companyLocationId,
      );

      if (overdueCheck.hasOverdue) {
        const overdueOrderNames = overdueCheck.overdueOrders.map((o) => o.name);
        const orderRefs = overdueOrderNames.join(", ");
        const holdMessage = `Held due to overdue invoice(s) on ${schedule.companyLocationName}: ${orderRefs}`;

        await prisma.$transaction([
          prisma.recurringSchedule.update({
            where: { id: schedule.id },
            data: { status: ScheduleStatus.OVERDUE_HOLD },
          }),
          prisma.executionLog.create({
            data: {
              scheduleId: schedule.id,
              shop: schedule.shop,
              status: ExecutionStatus.SKIPPED_OVERDUE,
              errorMessage: holdMessage,
            },
          }),
        ]);

        return {
          ok: false,
          status: "SKIPPED_OVERDUE",
          message: holdMessage,
          overdueOrderNames,
        };
      }
    }

    // 3. Ensure a non-null Company Contact ID (Shopify PurchasingCompanyInput.companyContactId is ID!)
    let resolvedCompanyContactId = schedule.companyContactId?.trim() || null;

    if (!resolvedCompanyContactId) {
      resolvedCompanyContactId = await resolveCompanyContactId(
        admin,
        schedule.companyId,
        schedule.companyLocationId,
      );

      if (resolvedCompanyContactId) {
        await prisma.recurringSchedule.update({
          where: { id: schedule.id },
          data: { companyContactId: resolvedCompanyContactId },
        });
      }
    }

    if (!resolvedCompanyContactId) {
      await prisma.executionLog.create({
        data: {
          scheduleId: schedule.id,
          shop: schedule.shop,
          status: ExecutionStatus.FAILED,
          errorMessage: MISSING_COMPANY_CONTACT_ERROR,
        },
      });

      return {
        ok: false,
        status: "FAILED",
        message: MISSING_COMPANY_CONTACT_ERROR,
      };
    }

    // 4. Create B2B Draft Order
    const trimmedPrefix = schedule.poNumberPrefix?.trim();
    const poNumber = trimmedPrefix
      ? `${trimmedPrefix}-${formatUtcYyyymmdd(now)}`
      : null;

    const draftResult = await createB2BDraftOrder(admin, {
      companyId: schedule.companyId,
      companyLocationId: schedule.companyLocationId,
      companyContactId: resolvedCompanyContactId,
      lineItems: schedule.lineItems.map((item) => ({
        variantId: item.variantId,
        quantity: item.quantity,
      })),
      tags: ["cadence-b2b", "recurring-order"],
      note: schedule.note,
      poNumber,
    });

    if (draftResult.userErrors.length > 0 || !draftResult.draftOrderId) {
      const errorMessage =
        draftResult.userErrors.length > 0
          ? formatUserErrors(draftResult.userErrors)
          : "Shopify did not return a Draft Order ID.";

      await prisma.executionLog.create({
        data: {
          scheduleId: schedule.id,
          shop: schedule.shop,
          status: ExecutionStatus.FAILED,
          errorMessage,
        },
      });

      return {
        ok: false,
        status: "FAILED",
        message: errorMessage,
      };
    }

    draftOrderId = draftResult.draftOrderId;
    draftOrderName = draftResult.draftOrderName;
    invoiceUrl = draftResult.invoiceUrl;
    const draftOrderLabel = draftOrderName || draftOrderId;

    // 5. Follow-up step based on effective executionMode (all executions flow through Shopify Draft Orders & Checkout)
    const effectiveMode = normalizeExecutionMode(schedule.executionMode);
    let successMessage = `Draft Order ${draftOrderLabel} created in Shopify Admin.`;

    if (effectiveMode === ExecutionMode.SEND_INVOICE) {
      const invoiceResult = await sendDraftOrderInvoice(admin, draftOrderId);
      if (invoiceResult.userErrors.length > 0) {
        const errorMessage = formatUserErrors(invoiceResult.userErrors);
        await prisma.executionLog.create({
          data: {
            scheduleId: schedule.id,
            shop: schedule.shop,
            status: ExecutionStatus.FAILED,
            shopifyDraftOrderId: draftOrderId,
            errorMessage,
          },
        });
        return {
          ok: false,
          status: "FAILED",
          message: errorMessage,
          draftOrderId,
          draftOrderName,
          invoiceUrl,
        };
      }
      if (invoiceResult.draftOrderName) {
        draftOrderName = invoiceResult.draftOrderName;
      }
      if (invoiceResult.invoiceUrl) {
        invoiceUrl = invoiceResult.invoiceUrl;
      }
      successMessage = `Draft Order ${draftOrderName || draftOrderLabel} created and Shopify Checkout invoice sent.`;
    }

    // 6. Record SUCCESS execution log (orders are only created when the buyer completes Shopify Checkout)
    await prisma.executionLog.create({
      data: {
        scheduleId: schedule.id,
        shop: schedule.shop,
        status: ExecutionStatus.SUCCESS,
        shopifyDraftOrderId: draftOrderId,
        shopifyOrderId: null,
      },
    });

    // 7. Update schedule timestamps on non-test successful runs
    if (!isManualTest) {
      const nextRunAt = computeNextRunAt(
        now,
        schedule.frequency,
        schedule.intervalDays,
      );
      await prisma.recurringSchedule.update({
        where: { id: schedule.id },
        data: {
          lastRunAt: now,
          nextRunAt,
        },
      });
    }

    return {
      ok: true,
      status: "SUCCESS",
      message: isManualTest ? `[Test Run] ${successMessage}` : successMessage,
      draftOrderId,
      draftOrderName,
      invoiceUrl,
    };
  } catch (error) {
    const errorMessage =
      error instanceof Error
        ? error.message
        : "Unexpected error while executing recurring schedule.";

    await prisma.executionLog.create({
      data: {
        scheduleId: schedule.id,
        shop: schedule.shop,
        status: ExecutionStatus.FAILED,
        shopifyDraftOrderId: draftOrderId,
        shopifyOrderId: null,
        errorMessage,
      },
    });

    return {
      ok: false,
      status: "FAILED",
      message: errorMessage,
      draftOrderId,
      draftOrderName,
      invoiceUrl,
    };
  }
}
