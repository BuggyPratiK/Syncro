import type { DestinationDto, RepoDto } from "@contracts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/errors";
import { createFixtureApi, FIXTURE_WORKSPACE_ID as WS } from "../dev/fixture-api";
import { renderApp } from "../test/render";

const HOOK = "https://discord.com/api/webhooks/222/token";

async function apiWithRepos(change: (repos: RepoDto[]) => RepoDto[]) {
  const api = createFixtureApi({ seeded: true });
  const real = await api.listRepos(WS);
  vi.spyOn(api, "listRepos").mockResolvedValue({ items: change(real.items) });
  return api;
}

/** octo-dev/api is active without a destination; "core-commits" exists. */
async function apiWithSilentRepo() {
  const api = createFixtureApi({ seeded: true });
  await api.updateRepo(WS, "501", { destinationId: null });
  return api;
}

async function onlyDestination(change: Partial<DestinationDto>) {
  const api = createFixtureApi({ seeded: true });
  const real = await api.listDestinations(WS);
  vi.spyOn(api, "listDestinations").mockResolvedValue({ items: [{ ...real.items[0], ...change }] });
  return api;
}

describe("repositories that send nothing", () => {
  it("counts the active repositories without a destination", async () => {
    const api = await apiWithRepos((repos) =>
      repos.map((r) => ({ ...r, isActive: true, destinationId: undefined })),
    );
    renderApp({ path: "/repositories", api });
    expect(await screen.findAllByText("Not sending")).toHaveLength(2);
    expect(
      screen.getByText("2 active repositories aren’t sending because they have no destination."),
    ).toBeInTheDocument();
  });

  it("says nothing extra for a paused repository", async () => {
    const api = await apiWithRepos((repos) =>
      repos.map((r) => ({ ...r, isActive: false, destinationId: undefined })),
    );
    renderApp({ path: "/repositories", api });
    await screen.findAllByText("Paused");
    expect(screen.queryByText(/Not sending/)).toBeNull();
    expect(screen.queryByText(/sending because/)).toBeNull();
  });
});

describe("fixing it from the row", () => {
  it("assigns the only active destination in one click and moves focus to Edit", async () => {
    const api = await apiWithSilentRepo();
    renderApp({ path: "/repositories", api });
    await userEvent.click(await screen.findByRole("button", { name: "Send to core-commits" }));

    expect(await screen.findByText("octo-dev/api now sends to core-commits")).toBeInTheDocument();
    expect(screen.queryByText("Not sending")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Edit" })[0]).toHaveFocus();
    const { items } = await api.listRepos(WS);
    expect(items.find((r) => r.repoId === "501")?.destinationId).toBeDefined();
  });

  it("offers a list when there are several, and writes only on Save", async () => {
    const api = await apiWithSilentRepo();
    const second = await api.createDestination(WS, { displayName: "releases", webhookUrl: HOOK });
    const update = vi.spyOn(api, "updateRepo");
    renderApp({ path: "/repositories", api });

    const list = await screen.findByLabelText("Destination for octo-dev/api");
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    await userEvent.selectOptions(list, "releases");
    expect(update).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("octo-dev/api now sends to releases")).toBeInTheDocument();
    expect(update).toHaveBeenCalledExactlyOnceWith(WS, "501", {
      destinationId: second.destinationId,
    });
  });

  it("opens the add form when there is no destination at all, once", async () => {
    const api = await apiWithSilentRepo();
    vi.spyOn(api, "listDestinations").mockResolvedValue({ items: [] });
    renderApp({ path: "/repositories", api });
    await userEvent.click(await screen.findByRole("link", { name: "Add a destination" }));

    expect(await screen.findByRole("heading", { name: "New Discord destination" })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("heading", { name: "New Discord destination" })).toBeNull();
  });

  it("reactivates the assigned destination when it is switched off", async () => {
    const api = createFixtureApi({ seeded: true });
    const { items } = await api.listDestinations(WS);
    await api.updateDestination(WS, items[0].destinationId, { isActive: false });
    renderApp({ path: "/repositories", api });

    await userEvent.click(await screen.findByRole("button", { name: "Reactivate core-commits" }));
    expect(await screen.findByText("core-commits reactivated")).toBeInTheDocument();
    expect(screen.queryByText("Not sending")).toBeNull();
  });

  it("does not offer Reactivate when the webhook is gone from Discord", async () => {
    const api = await onlyDestination({ status: "inactive", inactiveReason: "webhook_deleted" });
    renderApp({ path: "/repositories", api });
    expect(await screen.findByRole("link", { name: "Open Destinations" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /Reactivate/ })).toBeNull();
  });

  it("keeps the fix and says why when the server refuses", async () => {
    const api = await apiWithSilentRepo();
    vi.spyOn(api, "updateRepo").mockRejectedValue(new ApiError("destination_not_active", 409));
    renderApp({ path: "/repositories", api });
    await userEvent.click(await screen.findByRole("button", { name: "Send to core-commits" }));

    expect(await screen.findByRole("alert")).not.toBeEmptyDOMElement();
    expect(screen.getByRole("button", { name: "Send to core-commits" })).toBeEnabled();
    expect(screen.queryByText(/now sends to/)).toBeNull();
  });

  it("leaves the destination to the editor while that is open", async () => {
    renderApp({ path: "/repositories", api: await apiWithSilentRepo() });
    await userEvent.click((await screen.findAllByRole("button", { name: "Edit" }))[0]);
    const sheet = await screen.findByRole("dialog", { name: "octo-dev/api" });
    expect(within(sheet).getByLabelText("Destination")).toHaveValue("");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Send to core-commits" })).toBeNull(),
    );
  });
});
