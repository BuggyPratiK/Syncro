---
title: Quick start
description: From signing in to the first message in Discord, in five steps.
updated: 2027-01-01
---

## Before you start

You need:

- an email address or a Google account, to sign in;
- a GitHub repository you have admin access to;
- the **Manage Webhooks** permission in a Discord server, which you always have if the server is your own.

It’s best to do this on a computer, because Discord’s webhook settings are hard to reach on a phone.

## Set it up

1. **Sign in.** Open [Syncro](/sign-in) and continue with Google, or choose **Create account** to use your email address and a password. Your workspace is created for you.
2. **Connect GitHub.** Choose **Connect GitHub**, pick your account, choose **Only select repositories** and select the ones you want. GitHub then sends you back to Syncro. [Install the GitHub app](github-app.md) has more on this, and on organizations.
3. **Choose repositories.** Tick the ones that should post to Discord and check **Branch to watch**. It applies to every repository you add in this step, and you can change it for each one later.
4. **Add a Discord destination.** Enter a name, paste the channel’s webhook URL and choose **Save destination**. If you don’t have a URL yet, [create one in about a minute](discord-webhook.md). You can skip the webhook’s name and picture, because Syncro sets them for you. When you save, a [welcome message](messages.md#the-welcome-message) appears in the channel.
5. **Assign the destination.** Choose the destination, tick the repositories that should post there and choose **Assign destination**.

When Syncro says **You’re set up**, you’re done and can close the page. If you have to stop halfway, the steps you’ve finished are saved, and you can carry on later.

> [!IMPORTANT]
> Everyone in the Discord channel can read the commit messages, file names and pull request titles that are posted, even if the repository is private. Check who is in the channel first.

## Check that it works

1. Push a small commit to the watched branch.
2. Look at the Discord channel, where the message normally arrives within seconds.
3. Open [Activity](/activity) in Syncro. The push should be listed there as **Sent**.

Anything you pushed before you finished the setup isn’t posted.

## If nothing arrives

Look at [Activity](/activity) first, because it shows whether the push reached Syncro and why no message was sent. Then follow [Nothing appears in Discord](no-message.md).
