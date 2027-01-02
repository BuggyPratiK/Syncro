---
title: Access, privacy and security
description: What Syncro can see on GitHub and Discord and when you sign in, and how it keeps your webhook URLs.
updated: 2027-01-02
---

This is the short version. The full and binding text is the [privacy notice](/privacy).

## GitHub

The app can only read the repositories you select, and it can’t change anything in them.

| GitHub calls it | Why Syncro needs it |
|---|---|
| Contents | To read the details of a commit: its files and line counts |
| Pull requests | To be told about pull requests |
| Metadata | To know the names of your repositories and who administers them. Every GitHub app has it |
| Members, for organizations | To check that the person who connects an organization is an owner |

GitHub’s **Contents** permission also covers the code itself. Syncro uses it only for commit details and does not store your code.

When you connect GitHub or load the list of repositories, GitHub gives Syncro access to your account for a moment, which it uses to check that the account is yours. Syncro doesn’t keep that access.

## Signing in

You sign in through a service named Logto, with your email address and a password or with Google. Syncro never sees your password.

If you use Google, it shares your name, email address and profile picture, which are only used for your account. Syncro can’t see your mail, files or contacts.

## Discord

All Syncro gets is the webhook URL you paste, which lets it post into that one channel. It can’t read messages, see members or change the server.

## Private repositories

> [!IMPORTANT]
> Everyone in the Discord channel can read the commit messages, file names, branch names, pull request titles and descriptions, and names of people that Syncro posts there, even if they don’t have access to the repository on GitHub.

Before you connect a private repository, check who can read the channel. The code itself is never posted.

## How webhook URLs are kept

Anyone who has a webhook URL can post into your channel, which makes it as sensitive as a password. That’s why Syncro:

- stores it encrypted, apart from the rest of your data;
- never shows it again, not even to you (you only see a part of it that isn’t secret);
- doesn’t write it to logs.

If you think a URL leaked, [replace it](discord-problems.md#my-url-was-leaked).

## What is stored

| What | How long |
|---|---|
| Your sign-in and GitHub user number, repositories, destinations and settings | Until you ask for deletion |
| Activity: repository, branch, time and result of each event. For pull requests also the title and whether it was merged. For pushes also the commit messages, authors’ names, file names and line counts | 30 days |
| Technical logs | 30 days |
| Your code | Not stored |

The data is stored in Sydney, Australia. Visits to the landing page and these docs are counted without cookies, using Vercel Web Analytics, but nothing you do in the dashboard is. The [privacy notice](/privacy) lists what is counted.

If you want to check any of this, [Syncro’s source code](https://github.com/BuggyPratiK/Syncro) is on GitHub. To report a weakness, see [Report a security problem](report.md#report-a-security-problem).
