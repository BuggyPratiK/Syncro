---
title: Questions and answers
description: Short answers to what people ask before and after signing up.
updated: 2026-12-29
---

## Is it really free?

Yes. There is no paid plan, and Syncro doesn’t ask for a card. There are [limits](limits.md), which are the same for everyone. Your data is not sold and not used for advertising.

## Do I need a bot?

No. Syncro posts through a [webhook](discord-webhook.md), an address that belongs to one channel. Nothing joins your server.

## Why not Discord’s own GitHub webhook?

Discord can also take events straight from GitHub, if you add `/github` to a webhook URL and enter it in a repository’s settings. That may be enough for you, and it covers more kinds of events, such as issues. Syncro differs in this:

- it watches one branch, so work on other branches stays out of the channel;
- it [tries again](retries.md) when Discord doesn’t answer. GitHub does not do that by itself;
- it [shows what was sent](activity.md) and why something was not;
- you set up all repositories in one place, and the webhook URL isn’t in any repository’s settings.

[The full comparison](syncro-or-discord-webhook.md) also says when Discord’s own webhook is the better choice.

## Can one repository post to two channels?

Not yet. Each repository has one destination. The other way round works: many repositories can post to one channel.

## Can I watch several branches?

Not yet. Each repository has [one watched branch](repositories.md#choose-the-branch).

## Can my team log in?

Not into the same workspace. One person sets Syncro up, and everyone else just reads the channel. A repository can be connected by one person only.

## Is there Slack or Telegram?

Both are planned. There is no date yet.

## Can I run it myself?

Yes. The code is open under the AGPL-3.0 license. You need your own AWS account and GitHub app. The [README](https://github.com/BuggyPratiK/Syncro#running-your-own) describes what is needed.

## Is Syncro down?

There is no status page for Syncro. Check these first, because a problem there looks the same:

- [GitHub status](https://www.githubstatus.com)
- [Discord status](https://discordstatus.com)

If both are fine and [Activity](/activity) shows nothing new, follow [Nothing appears in Discord](no-message.md). Events from a short outage are [sent later](retries.md#later) by themselves.
