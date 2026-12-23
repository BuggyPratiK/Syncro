/**
 * Sends a visitor with a sign-in session from the landing page to the app
 * before anything is painted. It is a file of its own, loaded in <head>, because
 * the Content Security Policy allows no inline script.
 *
 * Only the presence of the Logto SDK's session entry is checked; its value is
 * never read. If that session has expired, the app asks to sign in again.
 */
try {
  // eslint-disable-next-line no-restricted-globals -- checks key names only
  if (Object.keys(localStorage).some((key) => /^logto:.+:idToken$/.test(key))) location.replace("/app");
} catch {
  // Storage can be blocked. The landing page then shows, with its sign-in link.
}
