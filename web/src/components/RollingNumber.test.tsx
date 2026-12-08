import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RollingNumber } from "./ui";

describe("RollingNumber", () => {
  it("does not roll on first render", () => {
    const { container } = render(<RollingNumber value={3} />);
    const digit = container.querySelector(".roll");
    expect(digit).toHaveTextContent("3");
    expect(digit).not.toHaveAttribute("data-dir");
  });

  it("rolls up when the value grows and down when it shrinks", () => {
    const { container, rerender } = render(<RollingNumber value={3} />);
    rerender(<RollingNumber value={4} />);
    expect(container.querySelector(".roll")).toHaveAttribute("data-dir", "up");
    rerender(<RollingNumber value={2} />);
    expect(container.querySelector(".roll")).toHaveAttribute("data-dir", "down");
    expect(container.querySelector(".roll")).toHaveTextContent("2");
  });
});
