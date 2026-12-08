import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { WEBHOOK_HINT, WEBHOOK_SHAPE_WARNING } from "../lib/discord-hint";
import { WebhookUrlInput } from "./WebhookUrlInput";

function Harness() {
  const [value, setValue] = useState("");
  return (
    <>
      <WebhookUrlInput id="url" value={value} onChange={setValue} />
      <button type="button" onClick={() => setValue("")}>
        Clear
      </button>
    </>
  );
}

describe("WebhookUrlInput shape hint", () => {
  it("waits for blur instead of warning on every keystroke", async () => {
    render(<Harness />);
    const input = screen.getByLabelText("Discord webhook URL");
    await userEvent.type(input, "https://example.test/hook");
    expect(screen.queryByText(WEBHOOK_SHAPE_WARNING)).not.toBeInTheDocument();
    await userEvent.tab();
    expect(screen.getByText(WEBHOOK_SHAPE_WARNING)).toBeInTheDocument();
  });

  it("checks a pasted value straight away", async () => {
    render(<Harness />);
    const input = screen.getByLabelText("Discord webhook URL");
    await userEvent.click(input);
    await userEvent.paste("not a webhook");
    expect(screen.getByText(WEBHOOK_SHAPE_WARNING)).toBeInTheDocument();
  });

  it("starts unchecked again after the parent clears the value", async () => {
    render(<Harness />);
    const input = screen.getByLabelText("Discord webhook URL");
    await userEvent.click(input);
    await userEvent.paste("not a webhook");
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    await userEvent.type(input, "x");
    expect(screen.queryByText(WEBHOOK_SHAPE_WARNING)).not.toBeInTheDocument();
  });
});

describe("WebhookUrlInput help", () => {
  it("keeps the Discord steps behind a help toggle and describes the input with them", async () => {
    render(<Harness />);
    const input = screen.getByLabelText("Discord webhook URL");
    expect(input).toHaveAccessibleDescription(WEBHOOK_HINT);

    const toggle = screen.getByRole("button", { name: "Where to find the webhook URL" });
    const bubble = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
    expect(bubble).not.toBeVisible();

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(bubble).toBeVisible();

    await userEvent.keyboard("{Escape}");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(bubble).not.toBeVisible();

    await userEvent.click(toggle);
    await userEvent.click(document.body);
    expect(bubble).not.toBeVisible();
  });
});
