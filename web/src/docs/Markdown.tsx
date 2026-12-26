/**
 * Markdown as React elements. Nothing is inserted as HTML: text is escaped by
 * React like everywhere else, and Markdown the pages are not meant to use, raw
 * HTML included, stops the build instead of being shown wrongly.
 */

import type { Token, Tokens } from "marked";
import { Fragment, type ReactNode } from "react";
import { DOWNLOADS, findPicture, headingId, plainText } from "./pages";

type Resolve = (href: string) => string | null;

/** What a quote that starts with one of GitHub's alert marks is called. */
const NOTES: Record<string, string> = { NOTE: "Good to know", IMPORTANT: "Important" };
const NOTE_MARK = /^\[!([A-Z]+)\]\n?/;

/** An address with places where it may wrap, so that a long one fits on a phone. */
function Code({ text }: { text: string }) {
  const parts = text.split(/(?<=\/)(?=[^/])/);
  return (
    <code>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 ? <wbr /> : null}
          {part}
        </Fragment>
      ))}
    </code>
  );
}

function Anchor({ to, children }: { to: string | null; children: ReactNode }) {
  if (to === null) return children;
  return (
    <a href={to} download={DOWNLOADS.includes(to) || undefined}>
      {children}
    </a>
  );
}

function Inline({ tokens, resolve }: { tokens: Token[]; resolve: Resolve }) {
  return tokens.map((token, i) => {
    const inner = (list: Token[]) => <Inline tokens={list} resolve={resolve} />;
    switch (token.type) {
      case "text": {
        const { text, tokens: nested } = token as Tokens.Text;
        if (nested) return <Fragment key={i}>{inner(nested)}</Fragment>;
        if (/&#?\w+;/.test(text)) throw new Error(`write the character itself, not ${text}`);
        return <Fragment key={i}>{text}</Fragment>;
      }
      case "escape":
        return <Fragment key={i}>{(token as Tokens.Escape).text}</Fragment>;
      case "strong":
        return <strong key={i}>{inner((token as Tokens.Strong).tokens)}</strong>;
      case "em":
        return <em key={i}>{inner((token as Tokens.Em).tokens)}</em>;
      case "codespan":
        return <Code key={i} text={(token as Tokens.Codespan).text} />;
      case "br":
        return <br key={i} />;
      case "link": {
        const { href, tokens: label } = token as Tokens.Link;
        return (
          <Anchor key={i} to={resolve(href)}>
            {inner(label)}
          </Anchor>
        );
      }
      default:
        throw new Error(`the docs do not support "${token.type}" in text`);
    }
  });
}

/** Opens at full size when chosen, because the text in a screenshot is small on a phone. */
function Picture({ href, text }: Tokens.Image) {
  if (!text) throw new Error(`the picture ${href} has no description`);
  const { src, width, height } = findPicture(href);
  return (
    <a href={src} className="docs-picture">
      <img src={src} alt={text} width={width} height={height} loading="lazy" decoding="async" />
    </a>
  );
}

/** A note keeps its mark out of the text and says what it is in words. */
function Note({ kind, tokens, resolve }: { kind: string; tokens: Token[]; resolve: Resolve }) {
  return (
    <div role="note" className="docs-note" data-kind={kind.toLowerCase()}>
      <p className="docs-note-name">{NOTES[kind]}</p>
      <Markdown tokens={tokens} resolve={resolve} />
    </div>
  );
}

function withoutMark(tokens: Token[]): { kind: string; rest: Token[] } {
  const [first, ...others] = tokens;
  const kind = first?.type === "paragraph" ? (first as Tokens.Paragraph).text.match(NOTE_MARK)?.[1] : undefined;
  if (!kind || !(kind in NOTES)) throw new Error("a quote must start with [!NOTE] or [!IMPORTANT]");
  const [mark, ...inline] = (first as Tokens.Paragraph).tokens;
  const text = (mark as Tokens.Text).text.replace(NOTE_MARK, "");
  return { kind, rest: [{ ...first, tokens: [{ ...mark, text }, ...inline] } as Token, ...others] };
}

export function Markdown({ tokens, resolve }: { tokens: Token[]; resolve: Resolve }) {
  return tokens.map((token, i) => {
    const inline = (list: Token[]) => <Inline tokens={list} resolve={resolve} />;
    switch (token.type) {
      case "space":
        return null;
      case "paragraph": {
        const { tokens: content } = token as Tokens.Paragraph;
        if (content.length === 1 && content[0].type === "image") {
          return <Picture key={i} {...(content[0] as Tokens.Image)} />;
        }
        return <p key={i}>{inline(content)}</p>;
      }
      // The text of a list item without blank lines around it.
      case "text": {
        const { tokens: nested } = token as Tokens.Text;
        return <Fragment key={i}>{inline(nested ?? [token])}</Fragment>;
      }
      case "heading": {
        const { depth, tokens: title } = token as Tokens.Heading;
        const Tag = depth === 2 ? "h2" : "h3";
        return (
          <Tag key={i} id={headingId(plainText(title))}>
            {inline(title)}
          </Tag>
        );
      }
      case "list": {
        const { ordered, items } = token as Tokens.List;
        const children = items.map((item, n) => (
          <li key={n}>
            <div>
              <Markdown tokens={item.tokens} resolve={resolve} />
            </div>
          </li>
        ));
        // Named as a list because Safari drops the meaning when the markers are drawn in CSS.
        return ordered ? (
          <ol key={i} role="list" className="docs-steps">
            {children}
          </ol>
        ) : (
          <ul key={i}>{children}</ul>
        );
      }
      case "blockquote": {
        const { kind, rest } = withoutMark((token as Tokens.Blockquote).tokens);
        return <Note key={i} kind={kind} tokens={rest} resolve={resolve} />;
      }
      case "table": {
        const { header, rows } = token as Tokens.Table;
        return (
          // Focusable, so that a wide table can also be scrolled with the keyboard.
          <div key={i} className="docs-table" role="region" aria-label="Table" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  {header.map((cell, n) => (
                    <th key={n} scope="col">
                      {inline(cell.tokens)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, n) => (
                      <td key={n}>{inline(cell.tokens)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      default:
        throw new Error(`the docs do not support "${token.type}"`);
    }
  });
}
