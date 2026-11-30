import { useEffect } from "react";
import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { Link, useFetcher, useLoaderData, useNavigate } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import {
  ExecutionMode,
  ExecutionStatus,
  Frequency,
  ScheduleStatus,
  normalizeExecutionMode,
} from "../lib/scheduleTypes";
import { boundary } from "@shopify/shopify-app-react-router/server";
import prisma from "../db.server";
import { authenticate } from "../shopify.server";
import {
  buildManagedPricingUrl,
  getActivePlan,
  getActivePlanSafe,
  hasAnyB2BCompanies,
} from "../services/shopifyB2B.server";
import { executeSchedule } from "../services/scheduleRunner.server";

function formatDateUtc(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [schedules, ordersExecutedLast30Days, planResult, b2bStatus] =
    await Promise.all([
      prisma.recurringSchedule.findMany({
        where: { shop: session.shop },
        orderBy: [{ status: "asc" }, { nextRunAt: "asc" }],
        include: {
          _count: {
            select: { lineItems: true },
          },
        },
      }),
      prisma.executionLog.count({
        where: {
          shop: session.shop,
          status: ExecutionStatus.SUCCESS,
          executedAt: { gte: thirtyDaysAgo },
        },
      }),
      getActivePlanSafe(admin, { requestUrl: request.url }),
      hasAnyB2BCompanies(admin)
        .then((hasCompanies) => ({ hasCompanies, error: null as string | null }))
        .catch((err: unknown) => ({
          hasCompanies: false,
          error:
            err instanceof Error
              ? err.message
              : "Unable to query Shopify B2B Companies.",
        })),
    ]);

  const planInfo = planResult.plan;

  const activeSchedulesCount = schedules.filter(
    (s) => s.status === ScheduleStatus.ACTIVE,
  ).length;
  const overdueHoldsCount = schedules.filter(
    (s) => s.status === ScheduleStatus.OVERDUE_HOLD,
  ).length;

  const appHandle = process.env.SHOPIFY_APP_HANDLE?.trim() || "cadenceb2b";
  const storeHandle = session.shop.replace(/\.myshopify\.com$/i, "");
  const pricingUrl = buildManagedPricingUrl(session.shop, appHandle);
  const companiesAdminUrl = `https://admin.shopify.com/store/${storeHandle}/companies`;

  return {
    appHandle,
    storeHandle,
    schedules: schedules.map((s) => ({
      id: s.id,
      name: s.name,
      companyName: s.companyName,
      companyLocationName: s.companyLocationName,
      frequency: s.frequency,
      intervalDays: s.intervalDays,
      nextRunAt: s.nextRunAt.toISOString(),
      nextRunAtFormatted: formatDateUtc(s.nextRunAt),
      executionMode: normalizeExecutionMode(s.executionMode),
      status: s.status,
      lineItemCount: s._count.lineItems,
    })),
    kpis: {
      activeSchedulesCount,
      overdueHoldsCount,
      ordersExecutedLast30Days,
    },
    plan: {
      tier: planInfo.tier,
      planName: planInfo.planName,
      maxActiveSchedules: planInfo.maxActiveSchedules,
      appHandle,
      storeHandle,
      pricingUrl,
    },
    planCheckError: planResult.error,
    hasB2BCompanies: b2bStatus.hasCompanies,
    b2bCheckError: b2bStatus.error,
    companiesAdminUrl,
  };
};

interface ActionResponse {
  ok: boolean;
  intent: string;
  message: string;
  tone: "success" | "warning" | "critical";
  appHandle?: string;
  storeHandle?: string;
  pricingUrl?: string;
}

export const action = async ({
  request,
}: ActionFunctionArgs): Promise<ActionResponse> => {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = String(formData.get("intent") || "");
  const scheduleId = String(formData.get("scheduleId") || "");

  if (!scheduleId) {
    return {
      ok: false,
      intent,
      message: "Missing schedule ID.",
      tone: "critical",
    };
  }

  const schedule = await prisma.recurringSchedule.findFirst({
    where: {
      id: scheduleId,
      shop: session.shop,
    },
  });

  if (!schedule) {
    return {
      ok: false,
      intent,
      message: "Schedule not found for this store.",
      tone: "critical",
    };
  }

  if (intent === "toggle_status") {
    const targetStatus =
      schedule.status === ScheduleStatus.ACTIVE
        ? ScheduleStatus.PAUSED
        : ScheduleStatus.ACTIVE;

    if (targetStatus === ScheduleStatus.ACTIVE) {
      let planInfo: Awaited<ReturnType<typeof getActivePlan>>;
      let currentActiveCount: number;
      try {
        [planInfo, currentActiveCount] = await Promise.all([
          getActivePlan(admin, { requestUrl: request.url }),
          prisma.recurringSchedule.count({
            where: {
              shop: session.shop,
              status: ScheduleStatus.ACTIVE,
            },
          }),
        ]);
      } catch (error) {
        console.error("[Billing] Failed to verify active subscription:", error);
        return {
          ok: false,
          intent,
          message:
            "Unable to verify your subscription plan with Shopify right now. Please try again in a moment.",
          tone: "critical",
        };
      }

      if (
        planInfo.maxActiveSchedules !== null &&
        currentActiveCount >= planInfo.maxActiveSchedules
      ) {
        const appHandle =
          process.env.SHOPIFY_APP_HANDLE?.trim() || "cadenceb2b";
        const storeHandle = session.shop.replace(/\.myshopify\.com$/i, "");
        const pricingUrl = buildManagedPricingUrl(session.shop, appHandle);
        return {
          ok: false,
          intent,
          message: `Your ${planInfo.planName} plan allows up to ${planInfo.maxActiveSchedules} active recurring ${planInfo.maxActiveSchedules === 1 ? "schedule" : "schedules"}. Upgrade your plan or pause another schedule first.`,
          tone: "warning",
          appHandle,
          storeHandle,
          pricingUrl,
        };
      }
    }

    await prisma.recurringSchedule.update({
      where: { id: schedule.id },
      data: { status: targetStatus },
    });

    return {
      ok: true,
      intent,
      message:
        targetStatus === ScheduleStatus.ACTIVE
          ? `Resumed "${schedule.name}".`
          : `Paused "${schedule.name}".`,
      tone: "success",
    };
  }

  if (intent === "run_now") {
    const result = await executeSchedule(admin, schedule.id, true);
    return {
      ok: result.ok,
      intent,
      message: result.message,
      tone:
        result.status === "SUCCESS"
          ? "success"
          : result.status === "SKIPPED_OVERDUE"
            ? "warning"
            : "critical",
    };
  }

  return {
    ok: false,
    intent,
    message: "Unsupported action.",
    tone: "critical",
  };
};

function formatFrequency(
  frequency: Frequency,
  intervalDays: number | null,
): string {
  switch (frequency) {
    case Frequency.WEEKLY:
      return "Weekly";
    case Frequency.BIWEEKLY:
      return "Biweekly";
    case Frequency.MONTHLY:
      return "Monthly";
    case Frequency.CUSTOM_DAYS:
      return `Every ${intervalDays ?? 30} days`;
    default:
      return frequency;
  }
}

function formatExecutionMode(mode: ExecutionMode | string): string {
  const normalized = normalizeExecutionMode(mode);
  switch (normalized) {
    case ExecutionMode.DRAFT_ONLY:
      return "Draft Only";
    case ExecutionMode.SEND_INVOICE:
    default:
      return "Send Invoice";
  }
}

function getStatusBadgeProps(status: ScheduleStatus): {
  label: string;
  tone: "success" | "neutral" | "critical";
} {
  switch (status) {
    case ScheduleStatus.ACTIVE:
      return { label: "Active", tone: "success" };
    case ScheduleStatus.PAUSED:
      return { label: "Paused", tone: "neutral" };
    case ScheduleStatus.OVERDUE_HOLD:
      return { label: "Overdue Hold", tone: "critical" };
    default:
      return { label: status, tone: "neutral" };
  }
}

export default function DashboardPage() {
  const {
    appHandle,
    schedules,
    kpis,
    plan,
    planCheckError,
    hasB2BCompanies,
    b2bCheckError,
    companiesAdminUrl,
  } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<ActionResponse>();
  const navigate = useNavigate();
  const shopify = useAppBridge();

  const isSubmitting = fetcher.state !== "idle";
  const pendingScheduleId = isSubmitting
    ? String(fetcher.formData?.get("scheduleId") || "")
    : "";
  const pendingIntent = isSubmitting
    ? String(fetcher.formData?.get("intent") || "")
    : "";

  useEffect(() => {
    if (fetcher.data?.message) {
      shopify.toast.show(fetcher.data.message, {
        isError: !fetcher.data.ok,
      });
    }
  }, [fetcher.data, shopify]);

  const isAtPlanLimit =
    plan.maxActiveSchedules !== null &&
    kpis.activeSchedulesCount >= plan.maxActiveSchedules;

  const submitAction = (intent: string, scheduleId: string) => {
    fetcher.submit({ intent, scheduleId }, { method: "POST" });
  };

  return (
    <s-page heading="CadenceB2B" inlineSize="large">
      <s-button
        slot="primary-action"
        type="button"
        variant="primary"
        onClick={() => navigate("/app/schedules/new")}
      >
        Create schedule
      </s-button>
      <s-button
        slot="secondary-actions"
        variant="secondary"
        href={`shopify://admin/charges/${appHandle}/pricing_plans`}
        target="_top"
      >
        Manage plan
      </s-button>

      <s-stack direction="block" gap="base">
        {planCheckError && (
          <s-banner
            tone="warning"
            heading="Unable to verify your subscription plan right now"
          >
            <s-paragraph>
              We temporarily could not reach Shopify to confirm your active plan.
              Your existing schedules will continue to display normally; refresh
              or manage your plan in Shopify Admin if needed.
            </s-paragraph>
            <s-button
              slot="secondary-actions"
              variant="secondary"
              href={`shopify://admin/charges/${appHandle}/pricing_plans`}
              target="_top"
            >
              Manage plan
            </s-button>
          </s-banner>
        )}

        {!hasB2BCompanies && (
          <s-banner
            tone="warning"
            heading={
              b2bCheckError
                ? "Unable to access Shopify B2B Companies"
                : "No Shopify B2B Companies found"
            }
          >
            <s-paragraph>
              {b2bCheckError
                ? `We could not load B2B Companies from Shopify (${b2bCheckError}). Confirm your store has Shopify B2B enabled and the required scopes granted.`
                : "CadenceB2B automates standing orders for native Shopify B2B Company Locations. Create at least one Company and Location in Shopify Admin before setting up a schedule."}
            </s-paragraph>
            <s-button
              slot="secondary-actions"
              variant="secondary"
              href={companiesAdminUrl}
              target="_blank"
            >
              Manage B2B Companies
            </s-button>
          </s-banner>
        )}

        {isAtPlanLimit && (
          <s-banner
            tone="info"
            heading={`${plan.planName} plan limit reached (${kpis.activeSchedulesCount}/${plan.maxActiveSchedules} active ${plan.maxActiveSchedules === 1 ? "schedule" : "schedules"})`}
          >
            <s-paragraph>
              {`You have reached the maximum number of active recurring schedules for your ${plan.planName} plan. Upgrade via Shopify Managed Pricing to unlock up to 30 active schedules (Growth) or unlimited schedules (Scale).`}
            </s-paragraph>
            <s-button
              slot="secondary-actions"
              variant="secondary"
              href={`shopify://admin/charges/${appHandle}/pricing_plans`}
              target="_top"
            >
              View pricing plans
            </s-button>
          </s-banner>
        )}

        {fetcher.data && !fetcher.data.ok && (
          <s-banner
            tone={fetcher.data.tone === "warning" ? "warning" : "critical"}
            heading={
              fetcher.data.tone === "warning"
                ? "Action paused"
                : "Execution failed"
            }
          >
            <s-paragraph>{fetcher.data.message}</s-paragraph>
            {fetcher.data.pricingUrl && (
              <s-button
                slot="secondary-actions"
                variant="secondary"
                href={`shopify://admin/charges/${fetcher.data.appHandle || appHandle}/pricing_plans`}
                target="_top"
              >
                Upgrade plan
              </s-button>
            )}
          </s-banner>
        )}

        <div className="cadence-kpi-grid">
          <s-section heading="Active Schedules">
            <s-stack direction="block" gap="small-200">
              <s-heading>{kpis.activeSchedulesCount}</s-heading>
              <s-text color="subdued">
                {plan.maxActiveSchedules !== null
                  ? `${kpis.activeSchedulesCount} of ${plan.maxActiveSchedules} allowed on ${plan.planName} plan`
                  : `Unlimited on ${plan.planName} plan`}
              </s-text>
            </s-stack>
          </s-section>

          <s-section heading="Overdue Holds">
            <s-stack direction="block" gap="small-200">
              <s-heading>{kpis.overdueHoldsCount}</s-heading>
              <s-text
                tone={kpis.overdueHoldsCount > 0 ? "critical" : "auto"}
                color={kpis.overdueHoldsCount > 0 ? "base" : "subdued"}
              >
                {kpis.overdueHoldsCount > 0
                  ? "Paused automatically for overdue invoices"
                  : "All locations in good standing"}
              </s-text>
            </s-stack>
          </s-section>

          <s-section heading="Orders Executed (Last 30 Days)">
            <s-stack direction="block" gap="small-200">
              <s-heading>{kpis.ordersExecutedLast30Days}</s-heading>
              <s-text color="subdued">
                Successful recurring order runs
              </s-text>
            </s-stack>
          </s-section>
        </div>

        {schedules.length === 0 ? (
          <s-section>
            <s-empty-state heading="No recurring B2B schedules yet">
              <s-text slot="subheading">
                Create your first standing order schedule for a B2B Company
                Location to automate B2B draft orders and Shopify Checkout
                invoices with automatic Overdue Invoice Hold protection.
              </s-text>
              <s-button
                slot="primary-action"
                type="button"
                variant="primary"
                onClick={() => navigate("/app/schedules/new")}
              >
                Create schedule
              </s-button>
            </s-empty-state>
          </s-section>
        ) : (
          <s-section heading="Recurring Schedules" padding="none">
            <div className="cadence-desktop-table">
              <div className="cadence-table-scroll">
                <div className="cadence-table-min-wide">
                  <s-table variant="auto">
                    <s-table-header-row>
                      <s-table-header listSlot="primary">Company</s-table-header>
                      <s-table-header listSlot="secondary">
                        Location
                      </s-table-header>
                      <s-table-header>Frequency</s-table-header>
                      <s-table-header>Next Run Date</s-table-header>
                      <s-table-header>Mode</s-table-header>
                      <s-table-header>Status</s-table-header>
                      <s-table-header>Actions</s-table-header>
                    </s-table-header-row>
                    <s-table-body>
                      {schedules.map((schedule) => {
                        const badge = getStatusBadgeProps(schedule.status);
                        const isRunningThis =
                          fetcher.state !== "idle" &&
                          pendingScheduleId === schedule.id &&
                          pendingIntent === "run_now";
                        const isTogglingThis =
                          fetcher.state !== "idle" &&
                          pendingScheduleId === schedule.id &&
                          pendingIntent === "toggle_status";

                        return (
                          <s-table-row key={schedule.id}>
                            <s-table-cell>
                              <s-stack direction="block" gap="small-300">
                                <Link
                                  to={`/app/schedules/${schedule.id}`}
                                  className="cadence-router-link"
                                >
                                  <s-text type="strong">
                                    {schedule.companyName}
                                  </s-text>
                                </Link>
                                <s-text color="subdued">
                                  {`${schedule.name} (${schedule.lineItemCount} ${schedule.lineItemCount === 1 ? "item" : "items"})`}
                                </s-text>
                              </s-stack>
                            </s-table-cell>
                            <s-table-cell>
                              <s-text>{schedule.companyLocationName}</s-text>
                            </s-table-cell>
                            <s-table-cell>
                              <s-text>
                                {formatFrequency(
                                  schedule.frequency,
                                  schedule.intervalDays,
                                )}
                              </s-text>
                            </s-table-cell>
                            <s-table-cell>
                              <s-text>{schedule.nextRunAtFormatted}</s-text>
                            </s-table-cell>
                            <s-table-cell>
                              <s-text>
                                {formatExecutionMode(schedule.executionMode)}
                              </s-text>
                            </s-table-cell>
                            <s-table-cell>
                              <s-badge tone={badge.tone}>{badge.label}</s-badge>
                            </s-table-cell>
                            <s-table-cell>
                              <div className="cadence-table-actions">
                                <s-button
                                  type="button"
                                  variant="tertiary"
                                  onClick={() =>
                                    navigate(`/app/schedules/${schedule.id}`)
                                  }
                                >
                                  Edit
                                </s-button>
                                <s-button
                                  variant="secondary"
                                  loading={isTogglingThis ? true : undefined}
                                  disabled={isSubmitting ? true : undefined}
                                  onClick={() =>
                                    submitAction("toggle_status", schedule.id)
                                  }
                                >
                                  {schedule.status === ScheduleStatus.ACTIVE
                                    ? "Pause"
                                    : "Resume"}
                                </s-button>
                                <s-button
                                  variant="primary"
                                  loading={isRunningThis ? true : undefined}
                                  disabled={isSubmitting ? true : undefined}
                                  onClick={() =>
                                    submitAction("run_now", schedule.id)
                                  }
                                >
                                  Run Now (Test)
                                </s-button>
                              </div>
                            </s-table-cell>
                          </s-table-row>
                        );
                      })}
                    </s-table-body>
                  </s-table>
                </div>
              </div>
            </div>

            <div className="cadence-mobile-cards">
              {schedules.map((schedule) => {
                const badge = getStatusBadgeProps(schedule.status);
                const isRunningThis =
                  fetcher.state !== "idle" &&
                  pendingScheduleId === schedule.id &&
                  pendingIntent === "run_now";
                const isTogglingThis =
                  fetcher.state !== "idle" &&
                  pendingScheduleId === schedule.id &&
                  pendingIntent === "toggle_status";

                return (
                  <div key={schedule.id} className="cadence-mobile-card">
                    <div className="cadence-mobile-card-header">
                      <div className="cadence-mobile-card-title">
                        <Link
                          to={`/app/schedules/${schedule.id}`}
                          className="cadence-router-link"
                        >
                          <s-text type="strong">{schedule.companyName}</s-text>
                        </Link>
                        <s-text color="subdued">
                          {`${schedule.name} (${schedule.lineItemCount} ${schedule.lineItemCount === 1 ? "item" : "items"})`}
                        </s-text>
                      </div>
                      <s-badge tone={badge.tone}>{badge.label}</s-badge>
                    </div>

                    <div className="cadence-mobile-meta-grid">
                      <div className="cadence-mobile-meta-item">
                        <s-text color="subdued">Location</s-text>
                        <s-text>{schedule.companyLocationName}</s-text>
                      </div>
                      <div className="cadence-mobile-meta-item">
                        <s-text color="subdued">Frequency</s-text>
                        <s-text>
                          {formatFrequency(
                            schedule.frequency,
                            schedule.intervalDays,
                          )}
                        </s-text>
                      </div>
                      <div className="cadence-mobile-meta-item">
                        <s-text color="subdued">Next Run Date</s-text>
                        <s-text>{schedule.nextRunAtFormatted}</s-text>
                      </div>
                      <div className="cadence-mobile-meta-item">
                        <s-text color="subdued">Mode</s-text>
                        <s-text>
                          {formatExecutionMode(schedule.executionMode)}
                        </s-text>
                      </div>
                    </div>

                    <div className="cadence-table-actions">
                      <s-button
                        type="button"
                        variant="tertiary"
                        onClick={() =>
                          navigate(`/app/schedules/${schedule.id}`)
                        }
                      >
                        Edit
                      </s-button>
                      <s-button
                        variant="secondary"
                        loading={isTogglingThis ? true : undefined}
                        disabled={isSubmitting ? true : undefined}
                        onClick={() =>
                          submitAction("toggle_status", schedule.id)
                        }
                      >
                        {schedule.status === ScheduleStatus.ACTIVE
                          ? "Pause"
                          : "Resume"}
                      </s-button>
                      <s-button
                        variant="primary"
                        loading={isRunningThis ? true : undefined}
                        disabled={isSubmitting ? true : undefined}
                        onClick={() => submitAction("run_now", schedule.id)}
                      >
                        Run Now (Test)
                      </s-button>
                    </div>
                  </div>
                );
              })}
            </div>
          </s-section>
        )}
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
