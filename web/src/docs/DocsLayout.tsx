/**
 * Frame of a docs page: menu on the left, text in the middle, the page's own
 * headings on the right. Rendered at build time only. On phones the menu folds
 * into one line, with <details>, so that it opens without a script.
 */

import type { ReactNode } from "react";
import { CaretDownIcon } from "../components/icons";
import { ThemeSwitchButton } from "../components/ThemeSwitch";
import { Wordmark } from "../components/Wordmark";
import { LINKS } from "../links";
import { PATHS } from "../paths";
import { Markdown } from "./Markdown";
import type { DocsPage, DocsSite } from "./pages";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function Menu({ site, page }: { site: DocsSite; page: DocsPage }) {
  return site.menu.map((group) => (
    <section key={group.title} className="docs-menu-group">
      <p className="label">{group.title}</p>
      <ul aria-label={group.title}>
        {group.pages.map((item) => (
          <li key={item.name}>
            <a href={item.path} aria-current={item === page ? "page" : undefined}>
              {item.title}
            </a>
          </li>
        ))}
      </ul>
    </section>
  ));
}

function Neighbour({ page, label, rel }: { page: DocsPage; label: string; rel: "prev" | "next" }) {
  return (
    <a href={page.path} rel={rel} className="docs-neighbour">
      <span className="label">{label}</span>
      <span className="font-serif text-[21px] leading-tight">{page.title}</span>
    </a>
  );
}

function FooterLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="text-action tap-target" href={href}>
      {children}
    </a>
  );
}

export function DocsLayout({ site, page }: { site: DocsSite; page: DocsPage }) {
  const at = site.pages.indexOf(page);
  const [previous, next]: (DocsPage | undefined)[] = [site.pages[at - 1], site.pages[at + 1]];
  const sections = page.headings.filter((heading) => heading.depth === 2);
  return (
    <div className="docs">
      <a href="#content" className="skip-link">
        Skip to content
      </a>
      <header className="docs-bar">
        <a href={PATHS.home} aria-label="Syncro home" className="hit-area">
          <Wordmark compact />
        </a>
        <a href={site.pages[0].path} className="docs-bar-name hit-area">
          Docs
        </a>
        <a href={PATHS.app} className="text-action tap-target ml-auto">
          Open Syncro
        </a>
        <span className="docs-switch">
          <ThemeSwitchButton dark={false} />
        </span>
      </header>

      <details className="docs-fold">
        <summary>
          <span className="label">Menu</span>
          <span className="docs-fold-page">{page.title}</span>
          <CaretDownIcon size={14} />
        </summary>
        <nav aria-label="Docs">
          <Menu site={site} page={page} />
        </nav>
      </details>

      <div className="docs-columns">
        <nav aria-label="Docs" className="docs-menu">
          <Menu site={site} page={page} />
        </nav>

        <main id="content" tabIndex={-1} className="outline-none">
          <article className="docs-text">
            <h1>{page.title}</h1>
            <p className="docs-lead">{page.description}</p>
            {page.draft ? (
              <p className="docs-draft">Not written yet: these are its planned headings. The published docs leave this page out.</p>
            ) : null}
            <Markdown tokens={page.tokens} resolve={(href) => site.resolve(href, page)} />
          </article>

          {previous || next ? (
            <nav aria-label="Previous and next page" className="docs-neighbours">
              {previous ? <Neighbour page={previous} label="Previous" rel="prev" /> : null}
              {next ? <Neighbour page={next} label="Next" rel="next" /> : null}
            </nav>
          ) : null}

          <footer className="docs-foot">
            <p>
              Last updated <time dateTime={page.updated}>{DATE.format(new Date(page.updated))}</time>
            </p>
            <p className="docs-foot-links">
              <FooterLink href={`${LINKS.repository}/edit/main/web/docs/${page.name}.md`}>Suggest a change</FooterLink>
              <FooterLink href={LINKS.contact}>Contact</FooterLink>
              <FooterLink href={PATHS.privacy}>Privacy</FooterLink>
              <FooterLink href={PATHS.terms}>Terms</FooterLink>
            </p>
          </footer>
        </main>

        {sections.length > 1 ? (
          <nav aria-label="On this page" className="docs-sections">
            <p className="label">On this page</p>
            <ul>
              {sections.map((heading) => (
                <li key={heading.id}>
                  <a href={`#${heading.id}`}>{heading.text}</a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>
    </div>
  );
}
