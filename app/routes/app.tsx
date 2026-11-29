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
        .cadence-router-link {
          color: #005bd3;
          text-decoration: none;
          cursor: pointer;
        }
        .cadence-router-link:hover {
          color: #004299;
          text-decoration: underline;
        }
        .cadence-field {
          display: flex;
          flex-direction: column;
          gap: 4px;
          min-width: 0;
          width: 100%;
        }
        .cadence-field-label {
          font-size: 13px;
          font-weight: 500;
          line-height: 1.4;
          color: #303030;
        }
        .cadence-select {
          appearance: none;
          -webkit-appearance: none;
          width: 100%;
          box-sizing: border-box;
          min-height: 36px;
          padding: 6px 32px 6px 12px;
          font-family: inherit;
          font-size: 13px;
          line-height: 1.45;
          color: #303030;
          background-color: #ffffff;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 20 20' fill='none'%3E%3Cpath d='M6 8l4 4 4-4' stroke='%235c5f62' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
          background-repeat: no-repeat;
          background-position: right 10px center;
          background-size: 16px 16px;
          border: 1px solid #8a8a8a;
          border-radius: 8px;
          cursor: pointer;
          transition: border-color 0.12s ease, box-shadow 0.12s ease;
        }
        .cadence-select:focus {
          outline: none;
          border-color: #005bd3;
          box-shadow: 0 0 0 2px rgba(0, 91, 211, 0.25);
        }
        .cadence-select:disabled {
          background-color: #f1f1f1;
          color: #8c9196;
          border-color: #c9cccf;
          cursor: not-allowed;
        }
        .cadence-select-error {
          border-color: #d72c0d;
          background-color: #fff4f4;
        }
        .cadence-field-details {
          font-size: 12px;
          line-height: 1.4;
          color: #616161;
          overflow-wrap: anywhere;
        }
        .cadence-field-error {
          font-size: 12px;
          line-height: 1.4;
          color: #d72c0d;
          overflow-wrap: anywhere;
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
