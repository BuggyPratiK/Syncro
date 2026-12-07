import type { DestinationDto, Page } from "@contracts";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createFixtureApi } from "../dev/fixture-api";
import { renderApp } from "../test/render";

// A syntactically valid test URL; it is never sent anywhere.
const TEST_URL = "https://discord.com/api/webhooks/123456789012345678/test-token-value";

function stepButton(name: RegExp) {
  return within(screen.getByRole("list", { name: "Setup steps" })).getByRole("button", { name });
}

describe("onboarding", () => {
  it("highlights no step once setup is complete, and marks done segments green", async () => {
    const { container } = renderApp({ path: "/onboarding" });
    expect(await screen.findByText("Setup complete")).toBeInTheDocument();
    const steps = within(screen.getByRole("list", { name: "Setup steps" })).getAllByRole("button");
    expect(steps.some((b) => b.hasAttribute("aria-current"))).toBe(false);
    expect(container.querySelector("[data-current]")).toBeNull();
    expect(container.querySelectorAll("header .bg-ok")).toHaveLength(5);
  });

  it("goes back to the previous step", async () => {
    renderApp({ path: "/onboarding" });
    await userEvent.click(await screen.findByRole("button", { name: /Add a Discord destination/ }));
    await userEvent.click(screen.getByRole("button", { name: "Back to Choose repositories" }));
    expect(stepButton(/Choose repositories/)).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("heading", { name: "Choose repositories" })).toBeInTheDocument();
  });

  it("stamps a step only when the server reports it done after a save", async () => {
    const api = createFixtureApi({ seeded: true });
    vi.spyOn(api, "listDestinations").mockResolvedValueOnce({ items: [] } as Page<DestinationDto>);
    renderApp({ path: "/onboarding", api });

    expect(await screen.findByText(/Step 4 of 5/)).toBeInTheDocument();
    expect(document.querySelector("ol .stamp")).toBeNull();

    await userEvent.type(screen.getByLabelText("Name"), "release-notes");
    await userEvent.type(screen.getByLabelText("Discord webhook URL"), TEST_URL);
    await userEvent.click(screen.getByRole("button", { name: "Save destination" }));

    expect(await screen.findByText("Setup complete")).toBeInTheDocument();
    expect(stepButton(/Add a Discord destination/).querySelector(".stamp")).not.toBeNull();
    expect(stepButton(/Connect GitHub/).querySelector(".stamp")).toBeNull();
  });
});
