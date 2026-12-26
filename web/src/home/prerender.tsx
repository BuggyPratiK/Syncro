/** Build-time entry of the landing page: its HTML, for scripts/prerender.mjs. */

import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { HomePage } from "./HomePage";

export function render(): string {
  return renderToString(
    <StrictMode>
      <HomePage />
    </StrictMode>,
  );
}
