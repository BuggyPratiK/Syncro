---
title: Questions and answers
description: Short answers to what people ask before and after signing up.
updated: 2027-01-01
---

## Is it really free?

Yes. There’s no paid plan, and you’re never asked for a card. There are some [limits](limits.md), which are the same for everyone. Your data isn’t sold or used for advertising either.

## Do I need a bot?

No. Syncro posts through a [webhook](discord-webhook.md), which is an address that belongs to one channel, so nothing has to join your server.

## Why not Discord’s own GitHub webhook?

Discord can also take events straight from GitHub, if you add `/github` to a webhook URL and enter it in a repository’s settings. That may be enough for you, and it covers more kinds of events, such as issues. These are the differences with Syncro:

- it only watches one branch, which keeps the work on other branches out of the channel;
- it [tries again](retries.md) when Discord doesn’t answer, which GitHub doesn’t do by itself;
- it [shows what was sent](activity.md), and the reason when something wasn’t;
- you set up all your repositories in one place, and the webhook URL isn’t in any repository’s settings.

There’s also a [full comparison](syncro-or-discord-webhook.md), which says when Discord’s own webhook is the better choice.

## Can one repository post to two channels?

Not yet, because each repository has one destination. It does work the other way round, so you can have many repositories post to one channel.

## Can I watch several branches?

Not yet. For now, Syncro watches [one branch](repositories.md#choose-the-branch) in each repository.

## Can my team log in?

Not into the same workspace. One person sets Syncro up, and everyone else just reads the channel. Once somebody has connected a repository, nobody else can connect the same one.

## Is there Slack or Telegram?

Both are planned, but there’s no date for them yet.

## Can I run it myself?

Yes. The code is open under the AGPL-3.0 license, and you’ll need your own AWS account and GitHub app. The [README](https://github.com/BuggyPratiK/Syncro#running-your-own) explains what else you need.

## Is Syncro down?

Syncro doesn’t have a status page. Check these two first, because a problem at GitHub or Discord looks just the same:

- [GitHub status](https://www.githubstatus.com)
- [Discord status](https://discordstatus.com)

If both are fine and [Activity](/activity) shows nothing new, follow [Nothing appears in Discord](no-message.md). After a short outage, the events you missed are [sent later](retries.md#later) by themselves.
