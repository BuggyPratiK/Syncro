---
title: What Syncro does
description: Syncro posts your GitHub pushes and pull requests to the Discord channels you choose, and keeps a record of every delivery.
updated: 2027-01-01
---

You choose the repositories, one branch to watch in each, and the Discord channel each one posts to. When someone pushes to that branch, or opens, merges, closes or reopens a pull request into it, a message appears in the channel that says who did it and what changed. After a push or a merge, it also has the `git pull` command to copy.

If a message can’t be sent, Syncro shows you the reason, and when the problem is only temporary, it tries again by itself. Syncro is free to use.

## Start here

- If you’re new to Syncro, the [quick start](quick-start.md) takes you from signing in to the first message.
- If you only need the Discord part, [get a Discord webhook URL](discord-webhook.md).
- To see what the messages look like, read [what gets posted](messages.md).

## Something not working?

- [Nothing appears in Discord](no-message.md)
- [GitHub did not send me back to Syncro](github-problems.md#github-did-not-send-me-back)
- [Syncro does not accept my webhook URL](discord-problems.md#not-a-valid-webhook-url)
- [I can’t find the webhook settings in Discord](discord-problems.md#i-cant-find-integrations-or-webhooks)
- [What does this error message mean?](errors.md)

## What Syncro does not do

- It doesn’t add a bot to your Discord server, and it can’t read your messages.
- It can’t write to your repositories, because its GitHub access is read only.
- It doesn’t post issues, releases, reviews or the results of GitHub Actions.
- It doesn’t post to Slack or Telegram yet, but both are planned.

## Words used here

| Word | Meaning |
|---|---|
| Repository | A GitHub repository you added to Syncro |
| Watched branch | The one branch of a repository whose pushes and pull requests are posted, usually `main` |
| Destination | A Discord channel, saved in Syncro with its webhook URL |
| Webhook | An address that lets a service post into one Discord channel |
| Delivery | One event that GitHub sent to Syncro, as listed in Activity |
| Installation | The Syncro app on one GitHub account or organization |
| Workspace | Everything you set up in Syncro. You get one when you sign in |
