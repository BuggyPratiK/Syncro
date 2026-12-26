/** What scripts/prerender.mjs renders after the build: one entry, so that all pages share one server build. */

export { render as renderHome } from "./home/prerender";
export { renderNotFound, renderSite } from "./site/prerender";
