import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createFixtureApi, FIXTURE_WORKSPACE_ID } from "../dev/fixture-api";
import { setListing } from "../github/listing-store";
import { renderApp } from "../test/render";
import type { InstallationStatus } from "@contracts";

function listing(repos: Array<{ repoId: string; fullName: string; admin: boolean }>) {
  return {
    listingId: "00000000-0000-4000-8000-0000000000aa",
    installationId: "1001",
    expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    repos,
  };
}

describe("repository chooser", () => {
  it("pre-selects every repository that can be added and skips the rest", async () => {
    const api = createFixtureApi({ seeded: true }); // octo-dev/api is already active
    setListing(
      listing([
        { repoId: "501", fullName: "octo-dev/api", admin: true },
        { repoId: "502", fullName: "octo-dev/web", admin: true },
        { repoId: "503", fullName: "octo-dev/docs", admin: false },
      ]),
    );
    renderApp({ path: "/repositories/add", api });

    const web = await screen.findByRole("checkbox", { name: "octo-dev/web" });
    expect(web).toBeChecked();
    const docs = screen.getByRole("checkbox", { name: /octo-dev\/docs/ });
    expect(docs).not.toBeChecked();
    expect(docs).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: /octo-dev\/api/ })).toBeDisabled();
    expect(screen.getByText(/GitHub decided which repositories Syncro may read/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Add repository" })).toBeEnabled();
  });

  it("lets the user untick a pre-selected repository before adding", async () => {
    const user = userEvent.setup();
    const api = createFixtureApi({ seeded: true });
    const register = vi.spyOn(api, "registerRepo");
    setListing(listing([{ repoId: "502", fullName: "octo-dev/web", admin: true }]));
    renderApp({ path: "/repositories/add", api });

    const web = await screen.findByRole("checkbox", { name: "octo-dev/web" });
    await user.click(web);
    expect(web).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Add repository" })).toBeDisabled();
    expect(register).not.toHaveBeenCalled();

    await user.click(web);
    await user.click(screen.getByRole("button", { name: "Add repository" }));
    await waitFor(() => expect(register).toHaveBeenCalledTimes(1));
    expect(register.mock.calls[0][0]).toBe(FIXTURE_WORKSPACE_ID);
  });

  it("presets the only active destination, and leaves several to the user", async () => {
    const api = createFixtureApi({ seeded: true });
    const repos = [{ repoId: "502", fullName: "octo-dev/web", admin: true }];
    setListing(listing(repos));
    const first = renderApp({ path: "/repositories/add", api });
    const only = await screen.findByLabelText("Destination");
    await waitFor(() => expect(only).toHaveDisplayValue("core-commits"));
    await userEvent.selectOptions(only, "No destination yet");
    expect(only).toHaveDisplayValue("No destination yet");
    first.unmount();

    await api.createDestination(FIXTURE_WORKSPACE_ID, {
      displayName: "releases",
      webhookUrl: "https://discord.com/api/webhooks/222/token",
    });
    setListing(listing(repos));
    renderApp({ path: "/repositories/add", api });
    await screen.findByRole("option", { name: "releases" });
    expect(screen.getByLabelText("Destination")).toHaveDisplayValue("No destination yet");
  });
});

describe("the limit of GitHub installations", () => {
  async function connectButton(statuses: InstallationStatus[]) {
    const api = createFixtureApi({ seeded: true });
    vi.spyOn(api, "listInstallations").mockResolvedValue({
      items: statuses.map((status, i) => ({
        installationId: `${2001 + i}`,
        accountLogin: "octo-dev",
        accountType: "User",
        status,
        claimedAt: new Date(0).toISOString(),
      })),
    });
    renderApp({ path: "/repositories/add", api });
    return screen.findByRole("button", { name: /^Connect/ });
  }

  it("does not count installations that were removed on GitHub", async () => {
    expect(await connectButton(["deleted", "deleted", "deleted", "active"])).toBeEnabled();
  });

  it("lets someone who removed all of them connect again", async () => {
    expect(await connectButton(["deleted", "deleted", "deleted"])).toBeEnabled();
  });

  it("counts paused ones, as the server does", async () => {
    expect(await connectButton(["active", "active", "paused"])).toBeDisabled();
  });
});
