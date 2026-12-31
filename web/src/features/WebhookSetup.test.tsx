/**
 * Adding or replacing a webhook: what the user is told before going to
 * Discord, what is sent, and what is said about the result.
 */

import type { SavedDestinationDto } from "@contracts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { DashboardApi } from "../api/types";
import { createFixtureApi } from "../dev/fixture-api";
import { DOCS_LINKS } from "../paths";
import { renderApp } from "../test/render";

// A syntactically valid test URL; it is never sent anywhere.
const TEST_URL = "https://discord.com/api/webhooks/123456789012345678/test-token-value";
const CHOICE = "Show messages as Syncro, with its logo";

/** An API whose saves report these results; `undefined` is an API that does not report that one. */
function apiReporting(result: Pick<SavedDestinationDto, "appearance" | "welcome">): DashboardApi {
  const api = createFixtureApi({ seeded: true });
  const create = api.createDestination.bind(api);
  vi.spyOn(api, "createDestination").mockImplementation(async (ws, body) => {
    const saved: SavedDestinationDto = { ...(await create(ws, body)), appearance: undefined, welcome: undefined, ...result };
    return saved;
  });
  return api;
}

/** Onboarding with every step done but the destination. */
function withoutDestination(api: DashboardApi): DashboardApi {
  vi.spyOn(api, "listDestinations").mockResolvedValueOnce({ items: [] });
  return api;
}

async function openAddForm() {
  const button = await screen.findByRole("button", { name: "Add destination" });
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
}

async function fillAndSave({ untick = false } = {}) {
  await userEvent.type(screen.getByLabelText("Name"), "release-notes");
  await userEvent.type(screen.getByLabelText("Discord webhook URL"), TEST_URL);
  if (untick) await userEvent.click(screen.getByRole("checkbox", { name: CHOICE }));
  await userEvent.click(screen.getByRole("button", { name: "Save destination" }));
}

describe("before going to Discord", () => {
  it("setup says that the name and picture can be skipped, above the URL field", async () => {
    renderApp({ path: "/onboarding", api: withoutDestination(createFixtureApi({ seeded: true })) });
    const notice = await screen.findByText(/You can skip its name and picture/);
    expect(notice).toHaveTextContent("If you want your own, set both there and Syncro leaves them alone.");
    const field = screen.getByLabelText("Discord webhook URL");
    expect(notice.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("links to the guide in a new tab, so that nothing typed is lost", async () => {
    renderApp({ path: "/destinations" });
    await openAddForm();
    const link = screen.getByRole("link", { name: "Guide with pictures (opens in a new tab)" });
    expect(link).toHaveAttribute("href", DOCS_LINKS.webhook);
    expect(link).toHaveAttribute("target", "_blank");
  });
});

describe("the Syncro name and logo", () => {
  it("are set unless the user says otherwise", async () => {
    const api = createFixtureApi({ seeded: true });
    const create = vi.spyOn(api, "createDestination");
    renderApp({ path: "/destinations", api });

    await openAddForm();
    const choice = screen.getByRole("checkbox", { name: CHOICE });
    expect(choice).toBeChecked();
    expect(choice).toHaveAccessibleDescription(/already has a picture stays as it is/);
    await fillAndSave();
    expect(await screen.findByText(/Messages will appear as Syncro, with its logo\./)).toBeVisible();
    expect(create.mock.calls[0][1]).not.toHaveProperty("keepAppearance");
  });

  it("are left alone when the user unticks them", async () => {
    const api = createFixtureApi({ seeded: true });
    const create = vi.spyOn(api, "createDestination");
    renderApp({ path: "/destinations", api });
    await openAddForm();
    await fillAndSave({ untick: true });
    expect(await screen.findByText("Destination added")).toBeVisible();
    expect(create.mock.calls[0][1]).toMatchObject({ keepAppearance: true });
    expect(screen.queryByText(/Messages will appear as Syncro/)).not.toBeInTheDocument();
  });

  it("can be declined when a URL is replaced", async () => {
    const api = createFixtureApi({ seeded: true });
    const replace = vi.spyOn(api, "replaceWebhook");
    renderApp({ path: "/destinations", api });
    await userEvent.click(await screen.findByRole("button", { name: "Replace URL" }));
    await userEvent.type(screen.getByLabelText("New webhook URL"), TEST_URL);
    await userEvent.click(screen.getByRole("checkbox", { name: CHOICE }));
    await userEvent.click(screen.getByRole("button", { name: "Save new URL" }));
    await screen.findByText("Webhook URL replaced");
    expect(replace.mock.calls[0][2]).toEqual({ webhookUrl: TEST_URL, keepAppearance: true });
  });

  it("says so when the webhook keeps its own", async () => {
    renderApp({ path: "/destinations", api: apiReporting({ appearance: "kept" }) });
    await openAddForm();
    await fillAndSave();
    expect(await screen.findByText(/already had a picture, so its name and picture stay/)).toBeVisible();
  });

  it("claims nothing when the server does not say what happened", async () => {
    renderApp({ path: "/destinations", api: apiReporting({}) });
    await openAddForm();
    await fillAndSave();
    expect(await screen.findByText("Destination added")).toBeVisible();
    expect(screen.queryByText(/Messages will appear/)).not.toBeInTheDocument();
    expect(screen.queryByText(/welcome message/)).not.toBeInTheDocument();
    expect(screen.queryByText("Name and logo not set")).not.toBeInTheDocument();
    expect(screen.queryByText("Welcome message not confirmed")).not.toBeInTheDocument();
  });

  it("explains a failure, and that the destination is saved, until it is dismissed", async () => {
    renderApp({ path: "/destinations", api: apiReporting({ appearance: "failed", welcome: "sent" }) });
    await openAddForm();
    await fillAndSave();
    const line = (await screen.findByText("Name and logo not set")).closest<HTMLElement>("[role=status]")!;
    expect(line).toHaveTextContent("“release-notes” is saved all the same.");
    expect(within(line).getByRole("link")).toHaveAttribute("href", DOCS_LINKS.webhookNameAndPicture);
    await userEvent.click(within(line).getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("Name and logo not set")).not.toBeInTheDocument();
  });
});

describe("the welcome message", () => {
  it("is announced before the URL is pasted", async () => {
    renderApp({ path: "/destinations" });
    await openAddForm();
    expect(screen.getByText(/When you save, Syncro posts a welcome message in that channel/)).toBeVisible();
  });

  it("is reported once Discord has it, also when the webhook keeps its name", async () => {
    renderApp({ path: "/destinations", api: createFixtureApi({ seeded: true }) });
    await openAddForm();
    await fillAndSave({ untick: true });
    expect(await screen.findByText("Syncro has posted a welcome message in your channel.")).toBeVisible();
  });

  it("is not claimed when Discord did not confirm it, and says what to check", async () => {
    renderApp({ path: "/destinations", api: apiReporting({ appearance: "set", welcome: "failed" }) });
    await openAddForm();
    await fillAndSave();
    const line = (await screen.findByText("Welcome message not confirmed")).closest<HTMLElement>("[role=status]")!;
    expect(line).toHaveTextContent("“release-notes” is saved all the same.");
    expect(within(line).getByRole("link")).toHaveAttribute("href", DOCS_LINKS.noWelcomeMessage);
    expect(screen.queryByText(/has posted a welcome message/)).not.toBeInTheDocument();
  });

  it("shares one notice with the name and logo when Discord cannot be reached", async () => {
    renderApp({ path: "/destinations", api: apiReporting({ appearance: "failed", welcome: "failed" }) });
    await openAddForm();
    await fillAndSave();
    const line = (await screen.findByText("Welcome message not confirmed")).closest<HTMLElement>("[role=status]")!;
    expect(line).toHaveTextContent("Name and logo not set");
    expect(within(line).getAllByRole("link")).toHaveLength(2);
    expect(screen.getAllByText(/is saved all the same/)).toHaveLength(1);
  });
});

describe("in setup", () => {
  it("shows the result above the step that follows", async () => {
    renderApp({ path: "/onboarding", api: withoutDestination(createFixtureApi({ seeded: true })) });
    await screen.findByText(/Step 4 of 5/);
    await fillAndSave();
    expect(await screen.findByText("Setup complete")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Syncro has posted a welcome message in your channel. Messages will appear as Syncro, with its logo.",
      ),
    ).toBeVisible();
  });

  it("says there too when the name and logo could not be set", async () => {
    renderApp({ path: "/onboarding", api: withoutDestination(apiReporting({ appearance: "failed", welcome: "sent" })) });
    await screen.findByText(/Step 4 of 5/);
    await fillAndSave();
    expect(await screen.findByText("Setup complete")).toBeInTheDocument();
    expect(screen.getByText("Name and logo not set")).toBeVisible();
    expect(screen.getByText("Syncro has posted a welcome message in your channel.")).toBeVisible();
  });

  it("has the light and dark switch", async () => {
    renderApp({ path: "/onboarding" });
    expect(await screen.findByRole("switch", { name: "Dark theme" })).toBeInTheDocument();
  });
});
