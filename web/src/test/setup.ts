import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { setListing } from "../github/listing-store";

// jsdom has no modal <dialog> support. This shim covers what the app uses:
// showModal()/close() toggle the open attribute and close() fires "close".
// It does not make the page inert; focus behaviour is checked in a browser.
if (typeof HTMLDialogElement !== "undefined" && typeof HTMLDialogElement.prototype.showModal !== "function") {
  Object.defineProperty(HTMLDialogElement.prototype, "open", {
    configurable: true,
    get(this: HTMLDialogElement) {
      return this.hasAttribute("open");
    },
  });
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}

afterEach(() => {
  setListing(null);
  // Node-environment suites (the CI guard tests) have no DOM to reset.
  if (typeof window === "undefined") return;
  cleanup();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});
