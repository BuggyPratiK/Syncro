/**
 * Runs before the landing page's own script, and without it. It is a file of its
 * own, loaded in <head>, because the Content Security Policy allows no inline
 * script.
 *
 * First, it sends a visitor with a sign-in session to the app before anything is
 * painted.
 * Only the presence of the Logto SDK's session entry is checked; its value is
 * never read. If that session has expired, the app asks to sign in again.
 */
try {
  // eslint-disable-next-line no-restricted-globals -- checks key names only
  if (Object.keys(localStorage).some((key) => /^logto:.+:idToken$/.test(key))) location.replace("/app");
} catch {
  // Storage can be blocked. The landing page then shows, with its sign-in link.
}

/*
 * Second, it makes the page readable if its script never ran. The browser waits
 * for that script before "load", so by then it has either started or failed,
 * whatever the reason: a dropped connection, a missing file, an old browser.
 */
addEventListener("load", () => {
  const root = document.getElementById("root");
  if (!root || root.hasAttribute("data-started")) return;
  root.firstElementChild?.setAttribute("data-plain", "");
  root.firstElementChild?.setAttribute("data-static", "");
});
