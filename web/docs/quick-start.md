---
title: Quick start
description: From signing in to the first message in Discord, in five steps.
updated: 2026-12-31
---

## Before you start

You need:

- an email address or a Google account, to sign in;
- a GitHub repository you have admin access to;
- the **Manage Webhooks** permission in a Discord server. If it is your own server, you have it.

Use a computer for this. Discord’s webhook settings are hard to reach on a phone.

## Set it up

1. **Sign in.** Open [Syncro](/sign-in) and continue with Google, or choose **Create account** to use your email address and a password. Your workspace is created for you.
2. **Connect GitHub.** Choose **Connect GitHub**, pick your account, choose **Only select repositories** and select the ones you want. GitHub then returns you to Syncro. More on this, and on organizations: [Install the GitHub app](github-app.md).
3. **Choose repositories.** Tick the ones that should post to Discord and check **Branch to watch**. It applies to every repository you add in this step, and you can change it for each one later.
4. **Add a Discord destination.** Enter a name, paste the channel’s webhook URL and choose **Save destination**. If you don’t have a URL yet, [create one in about a minute](discord-webhook.md). You can skip the webhook’s name and picture: Syncro sets them for you. When you save, a [welcome message](messages.md#the-welcome-message) appears in the channel.
5. **Assign the destination.** Choose the destination, tick the repositories that should post there and choose **Assign destination**.

When Syncro says **You’re set up**, it is running. You can close the page and come back at any time: finished steps are saved.

> [!IMPORTANT]
> Everyone in the Discord channel can read the commit messages, file names and pull request titles that are posted, also from private repositories. Check who is in the channel first.

## Check that it works

1. Push a small commit to the watched branch.
2. Look at the Discord channel. The message normally arrives within seconds.
3. Open [Activity](/activity) in Syncro. The push is listed there as **Sent**.

Events from before you finished the setup are not posted.

## If nothing arrives

Open [Activity](/activity) first. It shows whether the push reached Syncro and, if no message was sent, the reason. Then follow [Nothing appears in Discord](no-message.md).
