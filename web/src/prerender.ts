/** What scripts/prerender.mjs renders after the build: one entry, so that both share one server build. */

export { renderDocs } from "./docs/prerender";
export { render as renderHome } from "./home/prerender";
