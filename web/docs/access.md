---
title: Access, privacy and security
description: What Syncro can see on GitHub and Discord and when you sign in, and how it keeps your webhook URLs.
updated: 2026-12-26
---

This page explains things in short. The [privacy notice](/privacy) is the full and binding text.

## GitHub

The app can only read, and only the repositories you select.

| GitHub calls it | Why Syncro needs it |
|---|---|
| Contents | To read the details of a commit: its files and line counts |
| Pull requests | To be told about pull requests |
| Metadata | To know the names of your repositories and who administers them. Every GitHub app has it |
| Members, for organizations | To check that the person who connects an organization is an owner |

GitHub’s **Contents** permission also covers the code itself. Syncro uses it only for commit details and does not store your code.

When you connect GitHub or load the list of repositories, Syncro is allowed to act for you for a moment, to check that the account is yours. That access is not kept.

## Signing in

You sign in through a service named Logto, with your email address and a password or with Google. Syncro never sees your password.

If you use Google, it shares your name, email address and profile picture. They are used only to sign you in. Syncro can’t see your mail, files or contacts.

## Discord

Syncro has nothing but the webhook URL you paste. With it, it can post into that one channel. It can’t read messages, see members or change the server.

## Private repositories

> [!IMPORTANT]
> Everyone in the Discord channel can read the commit messages, file names, branch names, pull request titles and descriptions, and names of people that Syncro posts there. Discord doesn’t know who may see your repository.

Before you connect a private repository, check who can read the channel. The code itself is never posted.

## How webhook URLs are kept

A webhook URL is like a password for your channel, so Syncro treats it like one:

- it is stored encrypted, apart from the rest of your data;
- it is never shown again, not even to you. You see only a shortened form without the secret part;
- it is not written to logs.

If you think a URL leaked, [replace it](discord-problems.md#my-url-was-leaked).

## What is stored

| What | How long |
|---|---|
| Your sign-in and GitHub user number, repositories, destinations and settings | Until you ask for deletion |
| Activity: repository, branch, time and result of each event. For pull requests also the title and whether it was merged. For pushes also the commit messages, authors’ names, file names and line counts | 30 days |
| Technical logs | 30 days |
| Your code | Not stored |

The data is stored in Sydney, Australia. Syncro uses no tracking and no analytics.

You can read [Syncro’s source code](https://github.com/BuggyPratiK/Syncro) on GitHub. To report a weakness, see [Report a security problem](report.md#report-a-security-problem).
