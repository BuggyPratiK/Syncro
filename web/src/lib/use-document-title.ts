import { useEffect } from "react";

const APP_NAME = "Syncro";

/**
 * Names the browser tab after the screen on show, as "Activity · Syncro", so
 * tabs, history and screen readers can tell pages apart. Without a page name
 * the tab reads just "Syncro".
 */
export function useDocumentTitle(page?: string): void {
  useEffect(() => {
    document.title = page ? `${page} · ${APP_NAME}` : APP_NAME;
  }, [page]);
}
