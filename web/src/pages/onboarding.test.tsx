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
    expect(container.querySelectorAll("header .seg-fill")).toHaveLength(5);
    // Loading an already finished setup does not replay the relay.
    expect(container.querySelector(".relay-dot")).toBeNull();
  });

  it("returns to the completed setup after revisiting a step", async () => {
    renderApp({ path: "/onboarding" });
    await userEvent.click(await screen.findByRole("button", { name: /Choose repositories/ }));
    expect(screen.getByRole("heading", { name: "Choose repositories" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Return to Setup complete" }));
    expect(screen.getByRole("heading", { name: "You’re set up" })).toBeInTheDocument();
  });

  it("goes back to the previous step", async () => {
    renderApp({ path: "/onboarding" });
    await userEvent.click(await screen.findByRole("button", { name: /Add a Discord destination/ }));
    await userEvent.click(screen.getByRole("button", { name: "Back to Choose repositories" }));
    expect(stepButton(/Choose repositories/)).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("heading", { name: "Choose repositories" })).toBeInTheDocument();
  });

  it("plays the completion wave only when the server reports a step done after a save", async () => {
    const api = createFixtureApi({ seeded: true });
    vi.spyOn(api, "listDestinations").mockResolvedValueOnce({ items: [] } as Page<DestinationDto>);
    renderApp({ path: "/onboarding", api });

    expect(await screen.findByText(/Step 4 of 5/)).toBeInTheDocument();
    expect(document.querySelector("ol .wave-done")).toBeNull();

    await userEvent.type(screen.getByLabelText("Name"), "release-notes");
    await userEvent.type(screen.getByLabelText("Discord webhook URL"), TEST_URL);
    await userEvent.click(screen.getByRole("button", { name: "Save destination" }));

    expect(await screen.findByText("Setup complete")).toBeInTheDocument();
    expect(stepButton(/Add a Discord destination/)).toHaveClass("wave-done");
    expect(stepButton(/Connect GitHub/)).not.toHaveClass("wave-done");
    // The last step was just confirmed, so the relay runs once.
    expect(document.querySelector(".relay-dot")).not.toBeNull();
  });
});
