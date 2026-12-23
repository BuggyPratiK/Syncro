/**
 * Safe formatting of text written by GitHub users.
 *
 * Titles, descriptions, commit messages and file names can come from anyone who
 * can open a pull request. Discord turns `[text](url)` in them into a link that
 * hides its target, posted under Syncro's name. All such text therefore goes
 * through these helpers before it is placed in a message.
 */

import { stripHiddenCharacters } from "../../contracts/hidden-characters";

/** Plain web addresses stay clickable: Discord shows them in full. */
const WEB_ADDRESS = /(https?:\/\/[^\s<>[\]()`*|\\]+)/;

function escapeFormatting(text: string): string {
  return text.replace(/[\\`*_~|[\]<>]/g, "\\$&");
}

/** Shows text exactly as written, without any Discord formatting. */
export function plainText(text: string): string {
  const escaped = stripHiddenCharacters(text)
    .split(WEB_ADDRESS)
    // `split` puts the captured addresses at the odd positions.
    .map((part, i) => (i % 2 === 1 ? part : escapeFormatting(part)))
    .join("");
  // At the start of a line these make a heading or a list.
  return escaped.replace(/^(\s*)([#-])/, "$1\\$2");
}

/**
 * Text as inline code. Discord has no escape inside code, so a backtick, which
 * would end the code early, is shown as an apostrophe.
 */
export function inlineCode(text: string): string {
  return `\`${stripHiddenCharacters(text).replace(/`/g, "'")}\``;
}

/** A link with our own label. Brackets in the address would end the link early. */
export function link(label: string, url: string): string {
  const address = stripHiddenCharacters(url)
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29")
    .replace(/\s/g, "%20");
  return `[${label}](${address})`;
}

/** The command that updates a local copy of `branch`, as a block to copy. */
export function pullCommand(branch: string): string {
  const name = stripHiddenCharacters(branch).replace(/`{3,}/g, "'''");
  return `\`\`\`bash\ngit pull origin ${name}\n\`\`\``;
}
