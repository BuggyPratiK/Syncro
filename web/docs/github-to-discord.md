---
title: Send GitHub notifications to Discord
description: Two free ways to post GitHub pushes and pull requests in a Discord channel, with every step, and how to choose between them.
updated: 2027-01-01
---

You don’t need a bot or any code for this. Either Discord takes the events straight from GitHub, or Syncro sits in between. Both ways are free, and both start with a Discord webhook.

## Which way to choose

- **Discord’s own way** is enough for one or two repositories, if you don’t mind seeing every branch. It also covers issues, releases and comments.
- **Syncro** is the better choice if your team relies on the channel. It only watches one branch, it tries again when Discord doesn’t answer, and it keeps a list of what was sent.

[Syncro or Discord’s own GitHub webhook?](syncro-or-discord-webhook.md) compares them point by point.

## First, get a webhook URL

A webhook is an address that lets a service post into one Discord channel. To create one, you need the **Manage Webhooks** permission in the server.

1. In Discord, open **Server Settings**, **Integrations**, **Webhooks**.
2. Click **New Webhook** and choose the channel.
3. Click **Copy Webhook URL**.

There’s also a [guide with pictures](discord-webhook.md) for these steps.

> [!IMPORTANT]
> Anyone who has the URL can post in your channel. Don’t put it in your code, an issue or a chat.

## Discord’s own way

For this you need admin access to the repository, and you have to repeat it for each one:

1. On GitHub, open the repository and choose **Settings**, **Webhooks**, **Add webhook**.
2. Paste the webhook URL into **Payload URL** and add `/github` to the end. Without it, Discord refuses what GitHub sends.
3. Set **Content type** to `application/json`.
4. Choose **Let me select individual events** and tick **Pushes** and **Pull requests**, or whatever else you want to see.
5. Choose **Add webhook**.

Push a commit to test it. If nothing arrives, open the webhook on GitHub and look at **Recent Deliveries**, where you can see what GitHub sent and what Discord answered.

## With Syncro

1. [Sign in](/sign-in) with Google or your email address.
2. Connect GitHub and choose the repositories Syncro may read.
3. Pick the branch to watch.
4. Paste the webhook URL, without `/github`.
5. Choose which repositories post to the channel.

The [quick start](quick-start.md) goes through each step. Push a commit to test it: the message normally arrives within seconds, and [Activity](/activity) lists it. If it doesn’t, see [Nothing appears in Discord](no-message.md).

## Before you post from a private repository

Everyone in the channel can read the commit messages and pull request titles, even if they don’t have access to the repository. Check who is in the channel before you connect it.
