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
    const list = await screen.findByRole("list", { name: "Deliveries" });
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
    await screen.findByRole("list", { name: "Deliveries" });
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

  it("moves with j and k, collapses with Esc, and copies the SHA with c", async () => {
    const user = userEvent.setup();
    renderApp({ path: "/activity", api: apiWith([delivery(1, 2), delivery(2, 3)]) });
    const rows = within(await screen.findByRole("list", { name: "Deliveries" })).getAllByRole(
      "button",
      {
        expanded: false,
      },
    );
    rows[0]!.focus();
    await user.keyboard("j");
    expect(rows[1]).toHaveFocus();
    await user.keyboard("k");
    expect(rows[0]).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(rows[0]).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    expect(rows[0]).toHaveAttribute("aria-expanded", "false");

    await user.keyboard("c");
    expect(await screen.findByText("Copied abc1def")).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe("abc1def");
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
  it("shows a failed row's cause in the row, first line only", async () => {
    const failed: DeliveryDto = {
      ...delivery(3, 4),
      status: "failed",
      errorMessage: "Discord returned 404 (Unknown Webhook)\nsecond line",
    };
    renderApp({ path: "/activity", api: apiWith([failed]) });
    const row = await screen.findByRole("button", { expanded: false });
    expect(within(row).getByText("Discord returned 404 (Unknown Webhook)")).toBeInTheDocument();
    expect(within(row).queryByText(/second line/)).toBeNull();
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
