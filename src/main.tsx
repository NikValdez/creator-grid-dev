import "./index.css";

import * as Sentry from "@sentry/react";

import App from "@/app";
import ReactDOM from "react-dom/client";
import { StrictMode } from "react";

Sentry.init({
  dsn: "https://45486df4872f1db92e79a13b69f9fdcf@o4509485400981504.ingest.de.sentry.io/4509485778272336",
  // Setting this option to true will send default PII data to Sentry.
  // For example, automatic IP address collection on events
  sendDefaultPii: true,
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
