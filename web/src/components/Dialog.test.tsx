import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "./Dialog";

function Harness({ onRequestClose = vi.fn(), removeOpener = false }: { onRequestClose?: () => void; removeOpener?: boolean }) {
  const [open, setOpen] = useState(false);
  const [openerShown, setOpenerShown] = useState(true);
  const fallback = useRef<HTMLHeadingElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  return (
    <>
      <h2 ref={fallback} tabIndex={-1}>
        Section
      </h2>
      {openerShown ? (
        <button type="button" onClick={() => setOpen(true)}>
          Open
        </button>
      ) : null}
      <Dialog
        open={open}
        onRequestClose={onRequestClose}
        labelledBy="t"
        initialFocus={confirm}
        fallbackFocus={fallback}
      >
        <h2 id="t">Title</h2>
        <button type="button">First</button>
        <button
          ref={confirm}
          type="button"
          onClick={() => {
            if (removeOpener) setOpenerShown(false);
            setOpen(false);
          }}
        >
          Done
        </button>
      </Dialog>
    </>
  );
}

describe("Dialog", () => {
  it("opens modally, focuses the initial element and names itself", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    const dialog = screen.getByRole("dialog", { name: "Title" });
    expect(dialog).toHaveAttribute("open");
    expect(screen.getByRole("button", { name: "Done" })).toHaveFocus();
  });

  it("asks its owner on Esc instead of closing itself", async () => {
    const onRequestClose = vi.fn();
    render(<Harness onRequestClose={onRequestClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    await userEvent.keyboard("{Escape}");
    expect(onRequestClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { name: "Title" })).toHaveAttribute("open");
  });

  it("returns focus to the control that opened it", async () => {
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Open" });
    await userEvent.click(opener);
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("falls back when the opening control is gone", async () => {
    render(<Harness removeOpener />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("heading", { name: "Section" })).toHaveFocus();
  });
});
