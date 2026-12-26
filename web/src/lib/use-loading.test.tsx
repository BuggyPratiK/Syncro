import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { continueWaitOf, useLoading, useWaitElapsed } from "./use-loading";

function Placeholder({ name }: { name: string }) {
  return <p data-testid={name}>{useWaitElapsed()}</p>;
}

function Screen({ pending }: { pending: boolean }) {
  const { loading, arriving } = useLoading(pending);
  if (loading) return <Placeholder name="placeholder" />;
  return <p>{arriving ? "arriving" : "ready"}</p>;
}

const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe("loading timing", () => {
  let clock = 0;
  beforeEach(() => {
    vi.useFakeTimers({ now: 1_000_000 });
    // The fake clock restarts at zero for each test, but the shared wait does
    // not: begin later than any earlier test ended.
    clock += 100_000;
    vi.advanceTimersByTime(clock);
  });
  afterEach(() => vi.useRealTimers());

  it("shows a quick response at once, with no settling", () => {
    const { rerender } = render(<Screen pending />);
    pass(150);
    rerender(<Screen pending={false} />);
    pass(0);
    expect(screen.getByText("ready")).toBeVisible();
  });

  it("keeps a placeholder that has just appeared, then lets the content arrive", () => {
    const { rerender } = render(<Screen pending />);
    pass(250);
    rerender(<Screen pending={false} />);
    pass(249);
    expect(screen.getByTestId("placeholder")).toBeInTheDocument();
    pass(1);
    expect(screen.getByText("arriving")).toBeVisible();
    pass(600);
    expect(screen.getByText("ready")).toBeVisible();
  });

  it("adds no delay after a long wait", () => {
    const { rerender } = render(<Screen pending />);
    pass(3000);
    rerender(<Screen pending={false} />);
    pass(0);
    expect(screen.getByText("arriving")).toBeVisible();
  });

  it("carries on from the placeholder in the page's HTML", () => {
    const inPage = document.createElement("div");
    inPage.getAnimations = () => [{ startTime: performance.now() - 700 } as unknown as Animation];
    continueWaitOf(inPage);
    render(<Placeholder name="first" />);
    expect(screen.getByTestId("first")).toHaveTextContent("700");
  });

  it("starts from zero when the page's HTML holds no placeholder", () => {
    continueWaitOf(null);
    render(<Placeholder name="first" />);
    expect(screen.getByTestId("first")).toHaveTextContent(/^0$/);
  });

  it("continues one wait across placeholders and starts afresh later", () => {
    const { rerender } = render(<Placeholder key="a" name="first" />);
    expect(screen.getByTestId("first")).toHaveTextContent("0");
    pass(400);
    rerender(<Placeholder key="b" name="second" />);
    expect(screen.getByTestId("second")).toHaveTextContent("400");
    rerender(<p>content</p>);
    pass(5000);
    rerender(<Placeholder key="c" name="third" />);
    expect(screen.getByTestId("third")).toHaveTextContent(/^0$/);
  });

  it("shows cached data immediately", () => {
    render(<Screen pending={false} />);
    expect(screen.getByText("ready")).toBeVisible();
  });
});
