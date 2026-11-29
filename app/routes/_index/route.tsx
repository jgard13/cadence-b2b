import type {
  LinksFunction,
  LoaderFunctionArgs,
  MetaFunction,
} from "react-router";
import { redirect } from "react-router";
import landingStylesHref from "../../styles/landing.css?url";

export const links: LinksFunction = () => [
  { rel: "stylesheet", href: landingStylesHref },
];

export const meta: MetaFunction = () => {
  return [
    { title: "CadenceB2B — Shopify B2B Recurring Orders" },
    {
      name: "description",
      content:
        "Automated B2B recurring orders & overdue invoice protection for Shopify.",
    },
  ];
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return null;
};

export default function Index() {
  return (
    <main
      style={{
        minHeight: "100vh",
        width: "100%",
        boxSizing: "border-box",
        backgroundColor: "#f6f6f7",
        color: "#202223",
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif',
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 16px",
        margin: 0,
      }}
    >
      <section
        className="cadence-landing-card"
        style={{
          width: "100%",
          maxWidth: "460px",
          backgroundColor: "#ffffff",
          border: "1px solid #e1e3e5",
          borderRadius: "12px",
          boxShadow: "0 4px 16px rgba(0, 0, 0, 0.06)",
          padding: "32px",
          boxSizing: "border-box",
          minWidth: 0,
        }}
      >
        <header style={{ marginBottom: "20px" }}>
          <h1
            style={{
              margin: "0 0 8px 0",
              fontSize: "24px",
              lineHeight: 1.25,
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: "#111213",
            }}
          >
            CadenceB2B
          </h1>
          <p
            style={{
              margin: 0,
              fontSize: "14px",
              lineHeight: 1.5,
              color: "#616a73",
            }}
          >
            Automated B2B recurring orders &amp; overdue invoice protection for
            Shopify.
          </p>
        </header>

        <div style={{ display: "grid", gap: "16px" }}>
          <p
            style={{
              margin: 0,
              fontSize: "14px",
              lineHeight: 1.6,
              color: "#202223",
            }}
          >
            CadenceB2B runs directly inside your Shopify Admin. To get started,
            install CadenceB2B from the Shopify App Store or open it from the{" "}
            <strong>Apps</strong> section of your Shopify Admin.
          </p>

          <a
            className="cadence-cta-link"
            href="https://cadenceb2b.app"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "block",
              width: "100%",
              boxSizing: "border-box",
              textAlign: "center",
              padding: "11px 16px",
              fontSize: "14px",
              fontWeight: 600,
              lineHeight: 1.4,
              color: "#ffffff",
              backgroundColor: "#1f1f1f",
              borderRadius: "8px",
              textDecoration: "none",
              transition: "background-color 0.15s ease",
            }}
          >
            Visit cadenceb2b.app
          </a>
        </div>
      </section>

      <footer
        className="cadence-landing-footer"
        style={{
          marginTop: "20px",
          fontSize: "12px",
          color: "#6d7175",
          display: "flex",
          alignItems: "center",
          gap: "8px",
          flexWrap: "wrap",
          justifyContent: "center",
        }}
      >
        <a
          href="https://cadenceb2b.app"
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: "#6d7175", textDecoration: "none" }}
        >
          cadenceb2b.app
        </a>
        <span aria-hidden="true">&middot;</span>
        <a
          href="mailto:support@cadenceb2b.app"
          style={{ color: "#6d7175", textDecoration: "none" }}
        >
          support@cadenceb2b.app
        </a>
      </footer>
    </main>
  );
}
