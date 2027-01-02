/**
 * Counts visits to the landing page and the docs with Vercel Web Analytics. It
 * is a file of its own because the Content Security Policy allows no inline
 * script.
 *
 * The privacy notice says what is counted, so change the two together. The app
 * never loads this file: its addresses can carry sign-in codes.
 */
(() => {
  // Previews, local builds and copies of the site run elsewhere and count nothing.
  if (location.hostname !== "syncro.pratikdev.me") return;
  // The legal pages and "not found" share a template with the docs.
  if (!/^\/(docs(\/.*)?)?$/.test(location.pathname)) return;

  // Vercel's script reads this queue when it starts.
  window.vaq = [
    [
      "beforeSend",
      // Whatever a link adds after the path stays in the browser.
      (event) => ({ ...event, url: event.url.split(/[?#]/)[0] }),
    ],
  ];
  const script = document.createElement("script");
  script.src = "/_vercel/insights/script.js";
  script.defer = true;
  document.head.append(script);
})();
