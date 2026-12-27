import type { KeyboardEvent } from "react";

/** Key handler for an inline form: Esc asks the owner to close it. */
export function escapeTo(onRequestClose: () => void) {
  return (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    // Cancelling the keydown also stops the browser from treating this Esc
    // as a close request for a discard confirmation opened in response.
    event.preventDefault();
    event.stopPropagation();
    onRequestClose();
  };
}
