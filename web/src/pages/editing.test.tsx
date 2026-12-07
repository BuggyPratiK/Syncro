import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "../test/render";

// jsdom has no matchMedia, so these run the phone layout: the repository
// editor is a full-screen sheet.

describe("repository editor", () => {
  async function openEditor() {
    renderApp({ path: "/repositories" });
    const edit = (await screen.findAllByRole("button", { name: "Edit" }))[0];
    await userEvent.click(edit);
    const sheet = await screen.findByRole("dialog", { name: "octo-dev/api" });
    return { edit, sheet };
  }

  it("moves focus to the editor heading when it opens", async () => {
    const { sheet } = await openEditor();
    expect(within(sheet).getByRole("heading", { name: "octo-dev/api" })).toHaveFocus();
  });

  it("closes a clean editor on Esc and returns focus to Edit", async () => {
    const { edit } = await openEditor();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(edit).toHaveFocus();
  });

  it("asks before Esc drops unsaved changes, and can keep editing", async () => {
    const { sheet } = await openEditor();
    const branch = within(sheet).getByLabelText("Branch");
    await userEvent.clear(branch);
    await userEvent.type(branch, "develop");
    await userEvent.keyboard("{Escape}");

    const ask = screen.getByRole("dialog", { name: "Discard changes to octo-dev/api?" });
    await userEvent.click(within(ask).getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByRole("dialog", { name: /Discard changes/ })).not.toBeInTheDocument();
    expect(within(sheet).getByLabelText("Branch")).toHaveValue("develop");
  });

  it("discards after confirmation and returns focus to Edit", async () => {
    const { edit, sheet } = await openEditor();
    await userEvent.type(within(sheet).getByLabelText("Branch"), "-x");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(edit).toHaveFocus();
  });

  it("lets Cancel discard without asking", async () => {
    const { sheet } = await openEditor();
    await userEvent.type(within(sheet).getByLabelText("Branch"), "-x");
    await userEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("destination inline forms", () => {
  it("focus the field on open and return focus to the action on Esc", async () => {
    renderApp({ path: "/destinations" });
    const rename = await screen.findByRole("button", { name: "Rename" });
    await userEvent.click(rename);
    expect(screen.getByLabelText("Name")).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
    expect(rename).toHaveFocus();
  });

  it("ask before switching away from an unsaved name", async () => {
    renderApp({ path: "/destinations" });
    await userEvent.click(await screen.findByRole("button", { name: "Rename" }));
    await userEvent.type(screen.getByLabelText("Name"), "-new");
    await userEvent.click(screen.getByRole("button", { name: "Replace URL" }));
    expect(
      screen.getByRole("dialog", { name: "Discard changes to core-commits?" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(screen.getByLabelText("New webhook URL")).toHaveFocus();
  });

  it("returns focus to Deactivate when the confirmation is cancelled", async () => {
    renderApp({ path: "/destinations" });
    const deactivate = await screen.findByRole("button", { name: "Deactivate" });
    await userEvent.click(deactivate);
    const confirm = screen.getByRole("dialog", { name: "Deactivate core-commits?" });
    expect(within(confirm).getByRole("button", { name: "Cancel" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(deactivate).toHaveFocus();
  });
});

describe("confirmed writes", () => {
  it("opens the editor from a click anywhere on the row", async () => {
    renderApp({ path: "/repositories" });
    await userEvent.click(await screen.findByText("octo-dev/api"));
    expect(await screen.findByRole("dialog", { name: "octo-dev/api" })).toBeInTheDocument();
  });

  it("seals the saved row and stamps its status only when the status changed", async () => {
    const { container } = renderApp({ path: "/repositories" });
    await userEvent.click((await screen.findAllByRole("button", { name: "Edit" }))[0]!);
    const sheet = await screen.findByRole("dialog", { name: "octo-dev/api" });
    await userEvent.type(within(sheet).getByLabelText("Branch"), "-x");
    await userEvent.click(within(sheet).getByRole("button", { name: "Save changes" }));

    await screen.findByText("Saved");
    expect(container.querySelectorAll("tbody .seal-bar")).toHaveLength(1);
    expect(container.querySelector("tbody .stamp")).toBeNull();

    await userEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]!);
    const again = await screen.findByRole("dialog", { name: "octo-dev/api" });
    await userEvent.click(within(again).getByLabelText(/Paused/));
    await userEvent.click(within(again).getByRole("button", { name: "Save changes" }));
    await screen.findAllByText("Paused");
    expect(container.querySelector("tbody .stamp")).not.toBeNull();
  });
});

describe("destination block", () => {
  it("shows Send test disabled with its reason, and the planned providers", async () => {
    renderApp({ path: "/destinations" });
    const sendTest = await screen.findByRole("button", { name: "Send test" });
    expect(sendTest).toHaveAttribute("aria-disabled", "true");
    expect(sendTest).toHaveAccessibleDescription("Not available yet");
    const planned = screen.getByRole("region", { name: "Planned providers" });
    expect(within(planned).getByText("Slack · planned")).toBeInTheDocument();
    expect(within(planned).getByText("Telegram · planned")).toBeInTheDocument();
  });

  it("replaces the URL in a sheet on phones and returns focus on Esc", async () => {
    renderApp({ path: "/destinations" });
    const replace = await screen.findByRole("button", { name: "Replace URL" });
    expect(screen.queryByLabelText("New webhook URL")).not.toBeInTheDocument();
    await userEvent.click(replace);
    const sheet = screen.getByRole("dialog", { name: "Replace webhook URL" });
    expect(within(sheet).getByLabelText("New webhook URL")).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("New webhook URL")).not.toBeInTheDocument();
    expect(replace).toHaveFocus();
  });

  it("seals the block after a confirmed write and stamps a status change", async () => {
    const { container } = renderApp({ path: "/destinations" });
    await userEvent.click(await screen.findByRole("button", { name: "Deactivate" }));
    await userEvent.click(
      within(screen.getByRole("dialog", { name: /Deactivate/ })).getByRole("button", {
        name: "Deactivate",
      }),
    );
    await screen.findByText("Destination deactivated");
    expect(container.querySelectorAll("section .seal-bar")).toHaveLength(1);
    expect(container.querySelector("section .stamp")).not.toBeNull();
  });
});

describe("repository list details", () => {
  it("shows the count under the list, not above the title", async () => {
    const { container } = renderApp({ path: "/repositories" });
    await screen.findByText("octo-dev/api");
    expect(container.querySelector("main header .label")).toBeNull();
    expect(screen.getByText("2 registered")).toBeInTheDocument();
  });

  it("runs the pulse beside Active only while Active is chosen", async () => {
    const { container } = renderApp({ path: "/repositories" });
    await userEvent.click((await screen.findAllByRole("button", { name: "Edit" }))[0]!);
    const sheet = await screen.findByRole("dialog", { name: "octo-dev/api" });
    expect(sheet.querySelector(".pulse-mark[data-running] .pulse-dot")).not.toBeNull();
    expect(within(sheet).queryByText("One exact branch name.")).not.toBeInTheDocument();

    await userEvent.click(within(sheet).getByLabelText(/Paused/));
    expect(sheet.querySelector(".pulse-dot")).toBeNull();
    expect(container.querySelector(".pulse-mark[data-running]")).toBeNull();
  });

  it("gives the destination select its own caret", async () => {
    renderApp({ path: "/repositories" });
    await userEvent.click((await screen.findAllByRole("button", { name: "Edit" }))[0]!);
    const sheet = await screen.findByRole("dialog", { name: "octo-dev/api" });
    const select = within(sheet).getByLabelText("Destination");
    expect(select).toHaveClass("select");
    expect(select.parentElement?.querySelector(".select-caret")).not.toBeNull();
  });
});
