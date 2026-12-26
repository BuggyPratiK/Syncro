---
title: What Syncro does
description: Syncro posts your GitHub pushes and pull requests to the Discord channels you choose, and keeps a record of every delivery.
updated: 2026-12-26
---

You choose the repositories, one branch to watch in each, and the Discord channel each one posts to. When someone pushes to that branch, or opens, merges, closes or reopens a pull request into it, a message appears in the channel. It says who did it, what changed and what to do next.

If a message can’t be sent, Syncro tries again by itself and writes down the reason. Syncro is free.

## Start here

- **New to Syncro?** The [quick start](quick-start.md) takes you from signing in to the first message.
- **Only need the Discord part?** [Get a Discord webhook URL](discord-webhook.md).
- **Want to know what you will see?** [What gets posted](messages.md).

## Something not working?

- [Nothing appears in Discord](no-message.md)
- [GitHub did not send me back to Syncro](github-problems.md#github-did-not-send-me-back)
- [Syncro does not accept my webhook URL](discord-problems.md#not-a-valid-webhook-url)
- [I can’t find the webhook settings in Discord](discord-problems.md#i-cant-find-integrations-or-webhooks)
- [What does this error message mean?](errors.md)

## What Syncro does not do

- It adds no bot to your Discord server, and it can’t read your messages.
- It never writes to your repositories. Its GitHub access is read only.
- It does not post issues, releases, reviews or the results of GitHub Actions.
- It posts to Discord only. Slack and Telegram are planned.

## Words used here

| Word | Meaning |
|---|---|
| Repository | A GitHub repository you added to Syncro |
| Watched branch | The one branch of a repository whose pushes and pull requests are posted, usually `main` |
| Destination | A Discord channel, saved in Syncro with its webhook URL |
| Webhook | An address that lets a service post into one Discord channel |
| Delivery | One event GitHub sent to Syncro. Activity lists them |
| Installation | The Syncro app on one GitHub account or organization |
| Workspace | Everything you set up in Syncro. You get one when you sign in |
