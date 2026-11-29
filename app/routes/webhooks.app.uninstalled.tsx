import { ScheduleStatus } from "@prisma/client";
import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { invalidateActiveSubscriptionCache } from "../services/partnerApi.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  // Always clean up sessions and pause active schedules unconditionally
  // (idempotent; also works when expiring offline tokens fail refresh on uninstall).
  await db.$transaction([
    db.recurringSchedule.updateMany({
      where: {
        shop,
        status: ScheduleStatus.ACTIVE,
      },
      data: {
        status: ScheduleStatus.PAUSED,
      },
    }),
    db.session.deleteMany({ where: { shop } }),
  ]);

  invalidateActiveSubscriptionCache();

  return new Response(null, { status: 200 });
};
