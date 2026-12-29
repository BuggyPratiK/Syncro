/**
 * The docs menu: which pages exist, in reading order. Each name is a file in
 * web/docs, whose first lines hold the title shown here. "index" is /docs.
 */
export const MENU: { title: string; pages: string[] }[] = [
  { title: "Start", pages: ["index", "quick-start"] },
  { title: "Set up", pages: ["discord-webhook", "github-app", "repositories", "destinations"] },
  { title: "Every day", pages: ["messages", "activity", "retries"] },
  { title: "Fix a problem", pages: ["no-message", "github-problems", "discord-problems", "errors"] },
  { title: "Compare", pages: ["github-to-discord", "syncro-or-discord-webhook"] },
  { title: "Reference", pages: ["limits", "access"] },
  { title: "Rules and help", pages: ["fair-use", "report", "leave", "faq"] },
];
