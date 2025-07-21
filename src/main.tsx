import "./index.css";

import * as Sentry from "@sentry/react";

import App from "@/app";
import ReactDOM from "react-dom/client";
import { StrictMode } from "react";

Sentry.init({
  dsn: "https://356648c869b2831c8ba8fe47198fdde9@o4509678469185536.ingest.de.sentry.io/4509684858224720",
  // Setting this option to true will send default PII data to Sentry.
  // For example, automatic IP address collection on events
  sendDefaultPii: true,
  environment:
    import.meta.env.VITE_CONVEX_URL.includes("frugal-fly") ||
    import.meta.env.VITE_CONVEX_URL.includes("creatorgrid")
      ? "production"
      : "development",
});

// Render the app
// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
const rootElement = document.getElementById("root")!;
if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
