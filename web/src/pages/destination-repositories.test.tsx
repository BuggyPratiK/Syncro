import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/errors";
import { createFixtureApi, FIXTURE_WORKSPACE_ID as WS } from "../dev/fixture-api";
import { renderApp } from "../test/render";

const HOOK = "https://discord.com/api/webhooks/222/token";

// octo-dev/api (501) is active and sends to core-commits; octo-dev/web (502)
// is paused and has no destination.
function seeded() {
  return createFixtureApi({ seeded: true });
}

async function block(name = "core-commits") {
  return screen.findByRole("region", { name });
}

async function openChooser(name?: string) {
  const section = await block(name);
  await userEvent.click(within(section).getByRole("button", { name: "Choose repositories" }));
  return within(section).getByRole("form", { name: /Choose which repositories send to/ });
}

function save(form: HTMLElement) {
  return within(form).getByRole("button", { name: "Save repositories" });
}

async function destinationOf(api: ReturnType<typeof seeded>, repoId: string) {
  const { items } = await api.listRepos(WS);
  return items.find((r) => r.repoId === repoId)?.destinationId;
}

describe("repositories under a destination", () => {
  it("names the owner once and marks paused repositories", async () => {
    const api = seeded();
    const { items } = await api.listDestinations(WS);
    await api.updateRepo(WS, "502", { destinationId: items[0].destinationId });
    renderApp({ path: "/destinations", api });

    const section = await block();
    expect(
      within(section).getByRole("heading", { name: "2 repositories in octo-dev" }),
    ).toBeInTheDocument();
    const rows = within(section).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual(["api", "webPaused"]);
  });

  it("keeps full names when the owners differ", async () => {
    const api = seeded();
    const { items } = await api.listRepos(WS);
    vi.spyOn(api, "listRepos").mockResolvedValue({
      items: items.map((r) => ({
        ...r,
        destinationId: items[0].destinationId,
        fullName: r.repoId === "502" ? "acme/web" : r.fullName,
      })),
    });
    renderApp({ path: "/destinations", api });
    const section = await block();
    expect(within(section).getByRole("heading", { name: "2 repositories" })).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: "acme/web" })).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: "octo-dev/api" })).toBeInTheDocument();
  });

  it("opens that repository’s editor, once, and returns focus to its Edit button", async () => {
    renderApp({ path: "/destinations", strict: true });
    await userEvent.click(within(await block()).getByRole("link", { name: "api" }));

    await screen.findByRole("dialog", { name: "octo-dev/api" });
    expect(screen.getByTestId("location")).toHaveTextContent("/repositories");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Edit" })[0]).toHaveFocus();
  });

  it("links to adding repositories when there are none to choose from", async () => {
    const api = seeded();
    vi.spyOn(api, "listRepos").mockResolvedValue({ items: [] });
    renderApp({ path: "/destinations", api });
    const section = await block();
    expect(within(section).getByText("No repositories send here")).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: "Add repositories" })).toBeInTheDocument();
    expect(within(section).queryByRole("button", { name: "Choose repositories" })).toBeNull();
  });

  it("offers no choice while the destination is inactive", async () => {
    const api = seeded();
    const { items } = await api.listDestinations(WS);
    await api.updateDestination(WS, items[0].destinationId, { isActive: false });
    renderApp({ path: "/destinations", api });
    expect(within(await block()).queryByRole("button", { name: "Choose repositories" })).toBeNull();
  });
});

describe("choosing repositories", () => {
  it("adds the ticked ones and returns focus to the button", async () => {
    const api = seeded();
    renderApp({ path: "/destinations", api });
    const form = await openChooser();
    expect(within(form).getByRole("checkbox", { name: /octo-dev\/api/ })).toHaveFocus();
    expect(save(form)).toBeDisabled();

    await userEvent.click(within(form).getByRole("checkbox", { name: /octo-dev\/web/ }));
    expect(within(form).getByText("Will be assigned here · Paused")).toBeInTheDocument();
    expect(within(form).getByRole("status")).toHaveTextContent("1 change");
    await userEvent.click(save(form));

    expect(await screen.findByText("1 repository added to core-commits")).toBeInTheDocument();
    expect(await destinationOf(api, "502")).toBe(await destinationOf(api, "501"));
    expect(screen.getByRole("button", { name: "Choose repositories" })).toHaveFocus();
    // Only what changed is written.
    expect(api.calls.filter((c) => c.method === "updateRepo")).toHaveLength(1);
  });

  it("says that an unticked active repository will stop sending", async () => {
    const api = seeded();
    renderApp({ path: "/destinations", api });
    const form = await openChooser();
    await userEvent.click(within(form).getByRole("checkbox", { name: /octo-dev\/api/ }));
    expect(within(form).getByText("Will have no destination")).toBeInTheDocument();
    expect(within(form).getByRole("status")).toHaveTextContent(
      "1 change · 1 repository will stop sending",
    );
    await userEvent.click(save(form));
    expect(await screen.findByText("1 repository removed from core-commits")).toBeInTheDocument();
    expect(await destinationOf(api, "501")).toBeUndefined();
  });

  it("names the destination a repository moves from", async () => {
    const api = seeded();
    const second = await api.createDestination(WS, { displayName: "releases", webhookUrl: HOOK });
    renderApp({ path: "/destinations", api });
    const form = await openChooser("releases");
    expect(within(form).getByText("Assigned to core-commits")).toBeInTheDocument();
    await userEvent.click(within(form).getByRole("checkbox", { name: /octo-dev\/api/ }));
    expect(within(form).getByText("Will move here from core-commits")).toBeInTheDocument();
    await userEvent.click(save(form));
    await screen.findByText("1 repository added to releases");
    expect(await destinationOf(api, "501")).toBe(second.destinationId);
  });

  it("keeps what failed selected, so saving again retries only that", async () => {
    const api = createFixtureApi({ seeded: true, crowded: true });
    const real = api.updateRepo;
    const update = vi.spyOn(api, "updateRepo").mockImplementation((ws, repoId, body) =>
      repoId === "516" ? Promise.reject(new ApiError("internal_error", 500)) : real(ws, repoId, body),
    );
    renderApp({ path: "/destinations", api });
    const form = await openChooser();
    await userEvent.click(within(form).getByRole("checkbox", { name: /octo-dev\/mobile/ }));
    await userEvent.click(within(form).getByRole("checkbox", { name: /octo-dev\/notes/ }));
    await userEvent.click(save(form));

    await waitFor(() => expect(within(form).getByRole("status")).toHaveTextContent("1 of 2 saved"));
    expect(within(form).getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByText(/added to core-commits/)).toBeNull();

    update.mockClear();
    update.mockImplementation(real);
    await userEvent.click(save(form));
    await screen.findByText("1 repository added to core-commits");
    expect(update.mock.calls.map((c) => c[1])).toEqual(["516"]);
  });

  it("stops at the first refusal that would repeat", async () => {
    const api = createFixtureApi({ seeded: true, crowded: true });
    const update = vi
      .spyOn(api, "updateRepo")
      .mockRejectedValue(new ApiError("rate_limited", 429, { retryAfterSeconds: 30 }));
    renderApp({ path: "/destinations", api });
    const form = await openChooser();
    await userEvent.click(within(form).getByRole("checkbox", { name: /octo-dev\/mobile/ }));
    await userEvent.click(within(form).getByRole("checkbox", { name: /octo-dev\/notes/ }));
    await userEvent.click(save(form));
    await waitFor(() => expect(within(form).getByRole("status")).toHaveTextContent("0 of 2 saved"));
    expect(update).toHaveBeenCalledTimes(1);
    expect(within(form).getAllByRole("alert")).toHaveLength(1);
  });

  it("cannot be closed or replaced while it is saving", async () => {
    const api = seeded();
    const real = api.updateRepo;
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    vi.spyOn(api, "updateRepo").mockImplementation(async (...args) => {
      await held;
      return real(...args);
    });
    renderApp({ path: "/destinations", api });
    const form = await openChooser();
    await userEvent.click(within(form).getByRole("checkbox", { name: /octo-dev\/web/ }));
    await userEvent.click(save(form));
    expect(within(form).getByRole("status")).toHaveTextContent("Saving: 0 of 1 done");

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(form).toBeInTheDocument();
    for (const name of ["Rename", "Replace URL", "Deactivate"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }

    release();
    await screen.findByText("1 repository added to core-commits");
    expect(screen.getByRole("button", { name: "Rename" })).toBeEnabled();
  });

  it("asks before Esc drops changes; Cancel does not", async () => {
    const api = seeded();
    renderApp({ path: "/destinations", api });
    const form = await openChooser();
    await userEvent.click(within(form).getByRole("checkbox", { name: /octo-dev\/web/ }));
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(within(form).getByRole("checkbox", { name: /octo-dev\/web/ })).toBeChecked();

    await userEvent.click(within(form).getByRole("button", { name: "Cancel" }));
    expect(form).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Choose repositories" })).toHaveFocus();
    expect(api.calls.some((c) => c.method === "updateRepo")).toBe(false);
  });
});
