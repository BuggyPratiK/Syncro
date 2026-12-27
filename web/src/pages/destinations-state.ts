/**
 * Navigation state for links that lead to Destinations in order to add one:
 * the form is then already open. Destinations clears it after reading it, so
 * a reload or Back does not open the form again.
 */

export const ADD_DESTINATION_STATE = { addDestination: true } as const;

export function wantsToAddDestination(state: unknown): boolean {
  return (
    typeof state === "object" &&
    state !== null &&
    (state as { addDestination?: unknown }).addDestination === true
  );
}
