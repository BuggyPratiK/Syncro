/**
 * Privacy notice and terms of use. Every statement describes what the code and
 * the operator really do. Change the text together with what is stored, for how
 * long, or who handles it, and move the date.
 */

import type { ReactNode } from "react";
import { PlainLayout } from "../components/PlainLayout";
import { LINKS } from "../links";
import { PATHS } from "../paths";

const OPERATOR = "Pratik Mahajan";
interface PageDate {
  iso: string;
  text: string;
}

const PRIVACY_UPDATED: PageDate = { iso: "2027-01-02", text: "2 January 2027" };
const TERMS_UPDATED: PageDate = { iso: "2026-12-31", text: "31 December 2026" };

interface LegalPageProps {
  title: string;
  updated: PageDate;
  intro: ReactNode;
  children: ReactNode;
}

function LegalPage({ title, updated, intro, children }: LegalPageProps) {
  return (
    <PlainLayout>
      <article className="max-w-155 leading-relaxed">
        <h1 className="font-serif text-[38px] leading-tight">{title}</h1>
        <p className="mt-2 text-mu">
          Last updated <time dateTime={updated.iso}>{updated.text}</time>
        </p>
        <p className="mt-4">{intro}</p>
        <div className="mt-6 border-t border-ink">{children}</div>
      </article>
    </PlainLayout>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-b border-ru py-5">
      <h2 className="font-serif text-[22px] leading-tight">{title}</h2>
      {children}
    </section>
  );
}

function List({ items }: { items: [term: string, text: ReactNode][] }) {
  return (
    <ul className="flex list-disc flex-col gap-2 pl-5">
      {items.map(([term, text]) => (
        <li key={term}>
          <strong className="font-semibold">{term}:</strong> {text}
        </li>
      ))}
    </ul>
  );
}

function Contact() {
  return (
    <a className="text-action" href={LINKS.contact}>
      {LINKS.contact.replace("mailto:", "")}
    </a>
  );
}

export function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy notice"
      updated={PRIVACY_UPDATED}
      intro="Syncro reads push and pull request events from the GitHub repositories you choose and posts them to your Discord channel. This page says what it keeps to do that, for how long, and how to have it deleted."
    >
      <Section title="Who is responsible">
        <p>
          Syncro is run by {OPERATOR}, an individual in India. For any question or request about your data, write to <Contact />.
        </p>
      </Section>
      <Section title="What Syncro keeps">
        <List
          items={[
            [
              "Your sign-in",
              "you sign in through Logto, with your email address and a password or with Google. Logto keeps your email address and your password in a form that cannot be read back. If you use Google, it gives Logto your name, email address and profile picture, and Logto keeps them. Syncro never sees your password, and its own database holds only your Logto user ID.",
            ],
            [
              "Your GitHub connection",
              "your GitHub user ID, the name and ID of the account or organization, the installation, and the names of the repositories you add. The GitHub access used to check that an installation is yours is never stored.",
            ],
            ["Your Discord channels", "the name you give each one, and its webhook URL. The URL is stored encrypted and is never shown again."],
            [
              "What happened",
              "for each push or pull request: the repository, branch, time and result. For pull requests also the title and whether it was merged. For pushes also the commit messages, the authors’ names, the changed file names and the line counts. Syncro does not store your code or the authors’ email addresses.",
            ],
            ["Technical logs", "repository names, workspace and user IDs, and errors. Syncro’s own logs do not record IP addresses."],
          ]}
        />
      </Section>
      <Section title="Counting visits">
        <p>
          Syncro uses Vercel Web Analytics to see how many people visit the landing page and the docs, and which sites they come
          from. For each visit, Vercel records the page, the time, the site that linked to it, your approximate location (country,
          region and city), and your type of device, browser and operating system.
        </p>
        <p>
          It sets no cookies. To tell visitors apart, Vercel turns details of the request into a code, which it discards after 24
          hours. The dashboard, the sign-in pages and these legal pages are not counted.
        </p>
      </Section>
      <Section title="Why">
        <p>
          To send the notifications you set up, show you what was sent, keep the service working and stop abuse. Where the law asks
          for a legal basis, it is providing the service you asked for, and for logs and abuse protection the legitimate interest in
          running it safely. For counting visits, it is the legitimate interest in knowing whether people find and read the site.
        </p>
        <p>
          Your data is not sold, not used for advertising and not used to train AI models. Your email address and what Google shares
          are used only for your account: to sign you in and to reach you about it. No decisions about you are made automatically,
          except that limits can slow down or block unusual use.
        </p>
      </Section>
      <Section title="What your Discord channel sees">
        <p>
          Everyone in the channel can read the commit messages, file names, branch names, pull request titles and descriptions, and
          the names of the people who pushed. This is also true for private repositories. Check who is in a channel before you
          connect one.
        </p>
      </Section>
      <Section title="Organizations">
        <p>
          If you connect a GitHub organization, Syncro checks once a day that you still administer it. If you no longer do, its
          notifications are paused.
        </p>
      </Section>
      <Section title="How long">
        <List
          items={[
            ["History and logs", "30 days. Removing expired records can take a few days more."],
            [
              "Account, repositories and channels",
              "until you ask for them to be deleted. One exception: if your account was suspended for breaking the terms, its basic record stays (your Logto user ID, the ID of your workspace, the date it was created and the suspension), so that nobody can get around a suspension by signing up again.",
            ],
            ["Messages in Discord", "they belong to your Discord server. Syncro cannot delete them for you."],
          ]}
        />
      </Section>
      <Section title="Who else handles it">
        <List
          items={[
            ["Amazon Web Services", "runs Syncro and stores its data in Sydney, Australia."],
            ["Logto", "handles sign-in and sends the emails with sign-up and password codes."],
            ["Google", "confirms who you are if you sign in with it, and carries the email you send to the address above."],
            ["Vercel", "serves this website, sees your IP address when you visit it, and counts visits as described above."],
            ["GitHub", "sends the events."],
            [
              "Discord",
              "receives the messages. When you save a webhook URL, Syncro also asks Discord whether that webhook exists and has a picture. If it has none, Syncro gives it the Syncro name and logo, unless you choose to keep your own. It then posts one welcome message in the channel.",
            ],
          ]}
        />
        <p>
          They work in several countries, so your data can be handled outside your own. It is otherwise given to others only where the
          law requires it.
        </p>
      </Section>
      <Section title="Cookies and browser storage">
        <p>
          Your browser keeps what it needs to stay signed in and your light or dark setting. Logto, and Google if you sign in with
          it, use their own cookies while you sign in. Syncro has no advertising or tracking cookies.
        </p>
      </Section>
      <Section title="Your rights">
        <p>
          You can ask for a copy of your data, have it corrected or deleted, object to its use, or take back your consent. Write to{" "}
          <Contact />, if possible from the address you sign in with, so that it is clear the account is yours. You will get an
          answer within 30 days. Deleting your data ends the service for you.
        </p>
        <p>
          You can stop new events yourself at any time by uninstalling the Syncro app on GitHub. If you are not satisfied, you can
          complain to the data protection authority where you live. In India that is the Data Protection Board.
        </p>
      </Section>
      <Section title="If you are not a Syncro user">
        <p>
          Your name can appear here because you pushed to a repository that someone connected. You have the same rights: write to{" "}
          <Contact />.
        </p>
      </Section>
      <Section title="Age, security and changes">
        <p>Syncro is for people aged 18 or older.</p>
        <p>
          Data is encrypted while it travels and where it is stored. No system is perfectly safe. If a breach affects your data, you
          will be told without undue delay.
        </p>
        <p>If this notice changes, the date at the top changes too. You will be told about important changes before they apply.</p>
      </Section>
    </LegalPage>
  );
}

export function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      updated={TERMS_UPDATED}
      intro="These are the rules for using Syncro. By using it you agree to them."
    >
      <Section title="The service">
        <p>
          Syncro is run by {OPERATOR}, an individual in India. It posts push and pull request events from GitHub repositories you
          connect to Discord channels you choose. It is free of charge. It is not made or endorsed by GitHub, Discord or Google.
        </p>
      </Section>
      <Section title="Your account">
        <p>
          You must be 18 or older. Connect only repositories and channels you are allowed to connect, and make sure that everyone in
          a channel may see what is posted there, above all from private repositories. Keep your password and your Google and GitHub
          accounts safe.
        </p>
      </Section>
      <Section title="Fair use">
        <p>
          Do not use Syncro to send spam or anything illegal, to get around its limits, to reach other people’s data, or to disturb
          the service. The terms of GitHub and Discord apply as well.
        </p>
      </Section>
      <Section title="No promise of delivery">
        <p>
          Messages can arrive late, twice or not at all, for example when GitHub or Discord has a problem. Do not rely on Syncro
          alone for anything where a missed message would do harm. The service is provided as it is, without warranties.
        </p>
      </Section>
      <Section title="Your content">
        <p>
          Your code, commits and messages stay yours. You allow Syncro to process them only as far as needed to provide the service.
          The <a className="text-action" href={PATHS.privacy}>privacy notice</a> says what is stored.
        </p>
      </Section>
      <Section title="The source code">
        <p>
          Syncro’s code is{" "}
          <a className="text-action" href={LINKS.repository}>
            on GitHub
          </a>{" "}
          under the AGPL-3.0 license. That license covers the code. These terms cover the service run here.
        </p>
      </Section>
      <Section title="Suspension and ending">
        <p>
          You can stop at any time: uninstall the Syncro app on GitHub, and write to <Contact /> to have your data deleted. An
          account that breaks these terms or puts the service at risk can be suspended or closed. Syncro can also change or end. If
          it ends, you will be told in advance where possible.
        </p>
      </Section>
      <Section title="Liability">
        <p>
          As far as the law allows, {OPERATOR} is not liable for indirect losses, lost profits, lost data or missed messages. Nothing
          here limits liability that cannot be limited by law, or takes away rights you have as a consumer.
        </p>
      </Section>
      <Section title="Law and changes">
        <p>The laws of India apply. You keep any protection that the law where you live gives you and that cannot be waived.</p>
        <p>
          If these terms change, the date at the top changes too, and you will be told about important changes before they apply.
          Questions: <Contact />.
        </p>
      </Section>
    </LegalPage>
  );
}
