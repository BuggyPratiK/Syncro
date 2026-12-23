/** The push the page tells its story with. All of it is sample data, and none of it leaves the page. */

export interface Commit {
  sha: string;
  msg: string;
}

export interface Push extends Commit {
  /** Counts the visitor's pushes; 0 is the sample the page starts with. */
  n: number;
}

export const SAMPLE: Push = { n: 0, sha: "a1f3c9e", msg: "fix(auth): refresh the token before it expires" };

export const SAMPLE_REST: Commit[] = [
  { sha: "7b2d410", msg: "test(auth): cover expired sessions" },
  { sha: "c08e5f1", msg: "docs: note the new session timeout" },
];

/** A stand-in commit id: stable for the same text. */
function sampleSha(text: string): string {
  let h = 0x811c9dc5;
  for (const c of text) h = Math.imul(h ^ (c.codePointAt(0) ?? 0), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0").slice(0, 7);
}

/** The visitor's own commit. Nothing typed means the sample. */
export function pushOf(typed: string, n: number): Push {
  const msg = typed.trim().replace(/\s+/g, " ") || SAMPLE.msg;
  return { n, msg, sha: msg === SAMPLE.msg ? SAMPLE.sha : sampleSha(msg) };
}
