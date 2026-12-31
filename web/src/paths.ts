/** Addresses of the site. `/callback` and `/github/setup` must match the Logto and GitHub App settings exactly. */
export const PATHS = {
  /** The landing page: a separate HTML page, so link to it with a plain <a>. */
  home: "/",
  /** Where a signed-in user starts: onboarding or Repositories. */
  app: "/app",
  signIn: "/sign-in",
  callback: "/callback",
  githubSetup: "/github/setup",
  onboarding: "/onboarding",
  repositories: "/repositories",
  addRepositories: "/repositories/add",
  activity: "/activity",
  destinations: "/destinations",
  account: "/account",
  docs: "/docs",
  privacy: "/privacy",
  terms: "/terms",
} as const;

/** Docs pages the app and the landing page link to. A test checks that each page and heading exists. */
export const DOCS_LINKS = {
  comparison: `${PATHS.docs}/syncro-or-discord-webhook`,
  webhook: `${PATHS.docs}/discord-webhook`,
  noWelcomeMessage: `${PATHS.docs}/discord-problems#no-welcome-message`,
  webhookNameAndPicture: `${PATHS.docs}/discord-webhook#set-them-yourself`,
} as const;

/** Pages rendered at build time. They are outside the app: link to them with a plain <a>. */
const STATIC_PATHS: string[] = [PATHS.home, PATHS.docs, PATHS.privacy, PATHS.terms];

/**
 * Addresses the app's page (app.html) answers. The rewrites in vercel.json must
 * list exactly these; the build checks it. Any other address is "not found".
 */
export const APP_PATHS: string[] = Object.values(PATHS).filter((path) => !STATIC_PATHS.includes(path));
