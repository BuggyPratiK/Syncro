---
title: Syncro or Discord’s own GitHub webhook?
description: What Discord’s built-in GitHub webhook does well, where it stops, and when Syncro is the better choice.
updated: 2027-01-01
---

Discord can take events straight from GitHub, if you add `/github` to a webhook URL. It’s free and quick to set up, and for a simple feed it’s enough. Syncro makes more sense if your team relies on the channel, because it sends a message again when Discord was down, and you can look up why one is missing.

## Side by side

| | Discord’s own webhook | Syncro |
|---|---|---|
| Price | Free | Free, with [limits](limits.md) |
| Events | Pushes, pull requests, issues, releases, comments, reviews and more | Pushes and pull requests |
| Branches | Pushes to every branch | One branch you choose |
| Set up | In the settings of each repository | All repositories in one place |
| If Discord doesn’t answer | GitHub doesn’t send it again by itself | [Sent again](retries.md), for up to a day |
| What was sent | In each repository’s webhook settings on GitHub | One list for all repositories, for 30 days |
| Where the webhook URL is kept | In the settings of each repository | Encrypted in Syncro, and never shown again |
| Another service involved | No | Yes, with [read access](access.md) to the repositories you choose |

[Discord’s documentation](https://docs.discord.com/developers/resources/webhook) lists every event its webhook takes.

## Choose Discord’s own webhook if

- you want issues, releases or comments in the channel;
- you have one or two repositories;
- you don’t want another service between GitHub and Discord.

[How to set it up](github-to-discord.md#discords-own-way).

## Choose Syncro if

- people work on many branches, and the channel should show only what reaches `main`;
- you have several repositories and want to manage them in one place;
- you want to know why a message is missing.

[How to set it up](quick-start.md).

## Can I use both?

Yes. You could use Syncro for pushes and pull requests, and Discord’s own webhook for issues and releases. On GitHub, only tick the events that Syncro doesn’t post, otherwise you’ll see them twice.

## Moving to Syncro

1. [Set Syncro up](quick-start.md). You can use the webhook you already have, but leave out `/github` when you paste its URL.
2. Push a commit and check that the message arrives.
3. On GitHub, open the repository’s **Settings**, **Webhooks**, and delete the old webhook, or untick **Pushes** and **Pull requests** in it.
