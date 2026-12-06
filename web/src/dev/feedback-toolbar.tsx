/**
 * Development-only visual feedback toolbar (Agentation): click an element or
 * drag over an area, add a note, then copy the structured result for a coding
 * agent, or sync it to a local Agentation MCP server when
 * VITE_AGENTATION_ENDPOINT is set (for example http://localhost:4747).
 *
 * It is loaded only from the development branch in main.tsx and never reaches
 * a production build; the bundle check fails if it does. It inserts <style>
 * elements, which the production Content Security Policy would block anyway.
 * It records element selectors and visible text, never input values.
 */

import { Agentation } from "agentation";

const endpoint = import.meta.env.VITE_AGENTATION_ENDPOINT || undefined;

export default function FeedbackToolbar() {
  return <Agentation appName="Syncro dashboard (development)" endpoint={endpoint} />;
}
