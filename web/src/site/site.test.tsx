/** The static pages beside the docs: privacy, terms and "Page not found". */

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LINKS } from "../links";
import { APP_PATHS } from "../paths";
import { PrivacyPage, TermsPage } from "./LegalPages";
import { NotFoundPage } from "./NotFoundPage";
import { renderNotFound, renderSite } from "./prerender";

describe("the legal pages", () => {
  it.each([
    ["privacy", PrivacyPage],
    ["terms", TermsPage],
  ])("say who runs Syncro and how to reach them: %s", (_name, Page) => {
    render(<Page />);
    expect(screen.getAllByText(/run by Pratik Mahajan/)[0]).toBeVisible();
    for (const link of screen.getAllByRole("link", { name: /@/ })) expect(link).toHaveAttribute("href", LINKS.contact);
    expect(screen.queryByText(/TEXT REQUIRED/)).not.toBeInTheDocument();
  });

  it("say where data is stored", () => {
    render(<PrivacyPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Privacy notice" })).toBeVisible();
    expect(screen.getByText(/stores its data in Sydney/)).toBeVisible();
  });
});

describe("the static pages", () => {
  const site = renderSite({ drafts: true });

  it("have their text in the HTML, under a name of their own", () => {
    for (const page of site) expect(page.html, page.path).toContain("<h1");
    expect(new Set(site.map((page) => page.tab)).size).toBe(site.length);
    expect(site.find((page) => page.path === "/privacy")).toMatchObject({ tab: "Privacy notice · Syncro" });
    expect(site.find((page) => page.path === "/docs/limits")).toMatchObject({ tab: "Limits · Syncro docs" });
  });

  it("describe themselves within the length search results show", () => {
    for (const page of site) expect(page.description.length, page.path).toBeLessThanOrEqual(160);
  });

  it("never share an address with the app", () => {
    for (const page of site) expect(APP_PATHS).not.toContain(page.path);
  });

  it("are findable, except for the one that says a page does not exist", () => {
    expect(site.some((page) => page.hidden)).toBe(false);
    expect(renderNotFound().hidden).toBe(true);
  });

  it("pass on the date of each docs page, for the sitemap", () => {
    const docs = site.filter((page) => page.path.startsWith("/docs"));
    expect(docs.length).toBeGreaterThan(0);
    for (const page of docs) expect(page.updated, page.path).toMatch(/^\d{4}-\d\d-\d\d$/);
  });
});

it("a missing page leads on", () => {
  render(<NotFoundPage />);
  const main = screen.getByRole("main");
  const hrefs = [...main.querySelectorAll("a")].map((link) => link.getAttribute("href"));
  expect(hrefs).toEqual(["/", "/docs", "/app"]);
});
