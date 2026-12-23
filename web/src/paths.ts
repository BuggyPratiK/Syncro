/** Client-side routes. `/callback` and `/github/setup` must match the Logto and GitHub App settings exactly. */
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
  privacy: "/privacy",
  terms: "/terms",
} as const;
