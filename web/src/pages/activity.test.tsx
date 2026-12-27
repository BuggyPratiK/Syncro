import type { DeliveryDto, Page } from "@contracts";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createFixtureApi } from "../dev/fixture-api";
import { renderApp } from "../test/render";

function delivery(n: number, minutesAgo: number): DeliveryDto {
  return {
    deliveryId: `${String(n).padStart(8, "0")}-0000-4000-8000-000000000000`,
    status: "processed",
    receivedAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    summary: {
      repoFullName: "octo-dev/api",
      eventType: "push",
      branch: "main",
      headShortSha: `abc${n}def`,
    },
  };
}

function apiWith(...pages: DeliveryDto[][]) {
  const api = createFixtureApi({ seeded: true });
  const list = vi.spyOn(api, "listDeliveries");
  for (const items of pages) list.mockResolvedValueOnce({ items } as Page<DeliveryDto>);
  return api;
}

describe("activity list", () => {
  it("is a list of expandable rows with relative time and UTC in the tooltip", async () => {
    renderApp({ path: "/activity", api: apiWith([delivery(1, 5)]) });
    const list = await screen.findByRole("list", { name: "Events" });
    const row = within(list).getByRole("button", { expanded: false });
    const time = within(row).getByText("5 min ago");
    expect(time.tagName).toBe("TIME");
    expect(time).toHaveAttribute("title", expect.stringMatching(/UTC$/));
    expect(within(list).queryByRole("cell")).toBeNull();

    await userEvent.click(row);
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById(row.getAttribute("aria-controls")!)).not.toHaveAttribute(
      "inert",
    );
  });

  it("refreshes, highlights only rows that are new, and says so", async () => {
    const old = delivery(1, 30);
    const added = delivery(2, 1);
    renderApp({ path: "/activity", api: apiWith([old], [added, old]) });
    await screen.findByRole("list", { name: "Events" });
    expect(document.querySelector(".ink-in")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText("Updated · 1 new")).toBeInTheDocument();
    const inked = document.querySelectorAll(".ink-in [data-row-toggle]");
    expect([...inked].map((el) => el.getAttribute("data-row-toggle"))).toEqual([added.deliveryId]);
  });

  it("reports a refresh that found nothing new", async () => {
    const only = delivery(1, 30);
    renderApp({ path: "/activity", api: apiWith([only], [only]) });
    await userEvent.click(await screen.findByRole("button", { name: "Refresh" }));
    expect(await screen.findByText("Updated · nothing new")).toBeInTheDocument();
    expect(document.querySelector(".ink-in")).toBeNull();
  });

  it("has no single-key shortcuts: letters typed on a row do nothing", async () => {
    const user = userEvent.setup();
    renderApp({ path: "/activity", api: apiWith([delivery(1, 2), delivery(2, 3)]) });
    const [first] = within(await screen.findByRole("list", { name: "Events" })).getAllByRole("button", {
      expanded: false,
    });
    first!.focus();
    await user.keyboard("jc");
    expect(first).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(first).toHaveAttribute("aria-expanded", "true");
  });

  it("copies the delivery ID from the detail without changing the button's width", async () => {
    const user = userEvent.setup();
    const d = delivery(7, 2);
    renderApp({ path: "/activity", api: apiWith([d]) });
    await user.click(await screen.findByRole("button", { expanded: false }));
    const copy = screen.getByRole("button", { name: "Copy delivery ID" });
    await user.click(copy);
    expect(await navigator.clipboard.readText()).toBe(d.deliveryId);
    expect(within(copy).getByText("Copied")).not.toHaveClass("invisible");
    expect(within(copy).getByText("Copy")).toHaveClass("invisible");
  });
});

describe("activity row details", () => {
  async function openRow(d: DeliveryDto) {
    renderApp({ path: "/activity", api: apiWith([d]) });
    const row = await screen.findByRole("button", { expanded: false });
    const closedText = row.textContent;
    await userEvent.click(row);
    return { row, closedText, details: within(document.getElementById(row.getAttribute("aria-controls")!)!) };
  }

  it("shows the first line of a failure's reason, and all of it once the row is open", async () => {
    const { row, closedText, details } = await openRow({
      ...delivery(3, 4),
      status: "failed",
      processedAt: new Date().toISOString(),
      errorMessage: "Discord returned 404 (Unknown Webhook)\nsecond line",
      summary: { ...delivery(3, 4).summary, title: "Add image upload" },
    });
    expect(closedText).toContain("Discord returned 404 (Unknown Webhook)");
    expect(closedText).not.toContain("second line");
    expect(closedText).not.toContain("Add image upload");
    expect(row).toHaveTextContent("second line");
    // The reason took the title's place in the row, so the details carry the title.
    expect(details.getByText("Add image upload")).toBeInTheDocument();
    // Nothing was sent, so no time may be called "Sent".
    expect(details.getByText("Last tried")).toBeInTheDocument();
    expect(details.queryByText("Sent")).toBeNull();
  });

  it("says what a push was, and links to its commit", async () => {
    const base = delivery(4, 4);
    const { row, details } = await openRow({
      ...base,
      processedAt: base.receivedAt,
      summary: { ...base.summary, commitCount: 2, title: "Fix the header" },
    });
    expect(row).toHaveTextContent(/Push · 2 commits.*Fix the header.*octo-dev\/api.*abc4def.*main.*Sent/);
    expect(details.getByText("Sent")).toBeInTheDocument();
    expect(details.getByText(base.deliveryId)).toBeInTheDocument();
    const link = details.getByRole("link", { name: /^View commit abc4def on GitHub/ });
    expect(link).toHaveAttribute("href", "https://github.com/octo-dev/api/commit/abc4def");
    expect(link).toHaveAttribute("rel", "noreferrer");
  });

  it.each([
    [{ action: "closed", merged: true }, "Pull request merged"],
    [{ action: "closed", merged: false }, "Pull request closed"],
    // Recorded before the API stored whether a pull request was merged.
    [{ action: "closed" }, "Pull request closed"],
    [{ action: "opened" }, "Pull request opened"],
  ])("names a pull request event: %o reads %s", async (fields, text) => {
    const { row, details } = await openRow({
      ...delivery(5, 4),
      summary: { repoFullName: "octo-dev/api", eventType: "pull_request", branch: "main", prNumber: 42, ...fields },
    });
    expect(row).toHaveTextContent(text);
    expect(row).toHaveTextContent("#42");
    expect(details.getByRole("link", { name: /^View pull request #42 on GitHub/ })).toHaveAttribute(
      "href",
      "https://github.com/octo-dev/api/pull/42",
    );
  });

  it("offers no link when the repository name could lead elsewhere", async () => {
    const { details } = await openRow({
      ...delivery(6, 4),
      summary: { ...delivery(6, 4).summary, repoFullName: "../evil?x=/y" },
    });
    expect(details.queryByRole("link")).toBeNull();
  });

  it("says so when the browser refuses to copy", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    renderApp({ path: "/activity", api: apiWith([delivery(8, 2)]) });
    await user.click(await screen.findByRole("button", { expanded: false }));
    const copy = screen.getByRole("button", { name: "Copy delivery ID" });
    await user.click(copy);
    expect(within(copy).getByText("Couldn’t copy")).not.toHaveClass("invisible");
    expect(within(copy).getByText("Copied")).toHaveClass("invisible");
    expect(screen.getByText("Couldn’t copy", { selector: "[role=status]" })).toBeInTheDocument();
  });
});
