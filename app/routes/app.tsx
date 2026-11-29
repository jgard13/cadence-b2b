import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";

import { authenticate } from "../shopify.server";
import {
  hasPlanHandleParam,
  invalidateActiveSubscriptionCache,
} from "../services/partnerApi.server";
import { getShopId } from "../services/shopifyB2B.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);

  if (hasPlanHandleParam(request)) {
    try {
      const shopId = await getShopId(admin);
      invalidateActiveSubscriptionCache(shopId);
    } catch {
      invalidateActiveSubscriptionCache();
    }
  }

  // eslint-disable-next-line no-undef
  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

export default function App() {
  const { apiKey } = useLoaderData<typeof loader>();

  return (
    <AppProvider apiKey={apiKey}>
      <style>{`
        .cadence-kpi-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
          width: 100%;
          box-sizing: border-box;
        }
        .cadence-form-grid-2 {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
          width: 100%;
          box-sizing: border-box;
        }
        .cadence-kpi-grid > *,
        .cadence-form-grid-2 > * {
          min-width: 0;
        }
        .cadence-table-scroll {
          width: 100%;
          max-width: 100%;
          overflow-x: auto;
          -webkit-overflow-scrolling: touch;
        }
        .cadence-table-min-wide {
          min-width: 720px;
        }
        .cadence-table-actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
        }
        .cadence-actions-wrap {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 12px;
        }
        .cadence-actions-wrap-end {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: flex-end;
          gap: 12px;
        }
        .cadence-desktop-table {
          display: block;
        }
        .cadence-mobile-cards {
          display: none;
        }
        .cadence-mobile-card {
          padding: 16px;
          border-top: 1px solid #e1e3e5;
          display: flex;
          flex-direction: column;
          gap: 12px;
          min-width: 0;
          box-sizing: border-box;
        }
        .cadence-mobile-card:first-child {
          border-top: none;
        }
        .cadence-mobile-card-header {
          display: flex;
          flex-wrap: wrap;
          align-items: flex-start;
          justify-content: space-between;
          gap: 8px;
          min-width: 0;
        }
        .cadence-mobile-card-title {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
          flex: 1 1 180px;
          overflow-wrap: anywhere;
        }
        .cadence-mobile-meta-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px 12px;
          min-width: 0;
        }
        .cadence-mobile-meta-item {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
          overflow-wrap: anywhere;
        }
        .cadence-break-word {
          overflow-wrap: anywhere;
          word-break: break-word;
        }
        @media (max-width: 767px) {
          .cadence-kpi-grid {
            grid-template-columns: minmax(0, 1fr);
          }
          .cadence-form-grid-2 {
            grid-template-columns: minmax(0, 1fr);
          }
          .cadence-desktop-table {
            display: none;
          }
          .cadence-mobile-cards {
            display: block;
          }
          .cadence-actions-wrap-end {
            justify-content: flex-start;
          }
        }
        @media (max-width: 400px) {
          .cadence-mobile-meta-grid {
            grid-template-columns: minmax(0, 1fr);
          }
        }
      `}</style>
      <s-app-nav>
        <s-link href="/app">Home</s-link>
        <s-link href="/app/settings">Settings</s-link>
      </s-app-nav>
      <Outlet />
    </AppProvider>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
