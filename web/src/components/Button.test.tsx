import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FormEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";

describe("Button", () => {
  it("keeps its label and focus while pending, and ignores clicks", async () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Save destination</Button>);
    const button = screen.getByRole("button", { name: "Save destination" });
    button.focus();

    rerender(
      <Button onClick={onClick} pending>
        Save destination
      </Button>,
    );
    expect(button).toHaveAccessibleName("Save destination");
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(button).toHaveFocus();

    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("does not submit its form while pending", async () => {
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit" pending>
          Save name
        </Button>
      </form>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Save name" }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("maps variants to their classes and defaults to type button", () => {
    render(
      <>
        <Button>One</Button>
        <Button variant="danger">Two</Button>
        <Button variant="text" className="tap-target">
          Three
        </Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "One" })).toHaveClass("btn-primary");
    expect(screen.getByRole("button", { name: "One" })).toHaveAttribute("type", "button");
    expect(screen.getByRole("button", { name: "Two" })).toHaveClass("btn-danger");
    expect(screen.getByRole("button", { name: "Three" })).toHaveClass("text-action", "tap-target");
  });
});
