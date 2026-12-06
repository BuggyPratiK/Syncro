import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { WEBHOOK_SHAPE_WARNING } from "../lib/discord-hint";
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
