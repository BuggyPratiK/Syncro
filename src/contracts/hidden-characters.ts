/**
 * Characters that change how text is displayed without being visible: control
 * characters, text-direction overrides and zero-width spaces. They can make a
 * link, file name or label read differently from what it is. The joiners used
 * inside emoji and some scripts (U+200C, U+200D) are not included.
 */
const HIDDEN = "\\p{Cc}\\u061C\\u200B\\u200E\\u200F\\u202A-\\u202E\\u2060\\u2066-\\u2069\\uFEFF";

const ANY_HIDDEN = new RegExp(`[${HIDDEN}]`, "u");
const ALL_HIDDEN = new RegExp(`[${HIDDEN}]+`, "gu");

export function hasHiddenCharacters(text: string): boolean {
  return ANY_HIDDEN.test(text);
}

/** Removes hidden characters; tabs and line breaks become a space. */
export function stripHiddenCharacters(text: string): string {
  return text.replace(/[\t\r\n]+/g, " ").replace(ALL_HIDDEN, "");
}
