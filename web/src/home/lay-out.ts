/**
 * The first paint leaves out what is below the first screen (`data-later`, see
 * home.css), because measuring the text of the whole page takes a slow phone
 * over a second. This lays those parts out afterwards, one per idle moment, so
 * that no single step holds up a tap. The film needs all of them in place.
 */

const idle = () =>
  new Promise<void>((done) => {
    // Safari has no requestIdleCallback.
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => done(), { timeout: 200 });
    else setTimeout(done, 1);
  });

export async function layOutRest(root: HTMLElement): Promise<void> {
  for (const part of root.querySelectorAll<HTMLElement>("[data-later]")) {
    await idle();
    part.removeAttribute("data-later");
    // Asking for a size makes the browser do the work now, in this step.
    void part.offsetHeight;
  }
  // Whatever follows gets a step of its own too.
  await idle();
}
