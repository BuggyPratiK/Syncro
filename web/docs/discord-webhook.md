---
title: Get a Discord webhook URL
description: Create a webhook in your Discord server, copy its URL and paste it into Syncro. It takes about a minute.
updated: 2026-12-31
---

> [!NOTE]
> You don’t need a bot. A webhook is an address that lets a service post into one channel. It can’t read your messages, and nothing joins your server.

## Before you start

- You need the **Manage Webhooks** permission in the Discord server. Server owners and administrators have it. If you don’t, ask one of them to create the webhook and send you the URL in a private message.
- Use Discord on a computer, in the app or in a browser.
- You can skip the webhook’s name and picture. [Syncro sets them for you](#name-and-picture), unless you want your own.
- Pick a normal text channel. [Forum and media channels don’t work](discord-problems.md#forum-and-media-channels).

## Create the webhook

The numbers in the pictures are the numbers of the steps. Open a picture to see it at full size.

1. In Discord, click the server’s name at the top left and choose **Server Settings**.

   ![The menu under the server’s name in Discord, with Server Settings marked.](../public/docs-images/discord-server-menu.webp)

2. Open **Integrations**, then **Webhooks**.

   ![Discord’s server settings: Integrations is marked in the menu on the left, and Webhooks at the top of the page.](../public/docs-images/discord-integrations.webp)

3. Click **New Webhook**, then click the webhook that appears in the list. If the server has no webhook yet, the button may say **Create Webhook**.
4. Choose the channel for the messages. You can leave the name and picture as they are, because [Syncro sets them](#name-and-picture) when you save the URL. If you want your own, set both now.
5. Click **Copy Webhook URL**. If Discord says that you have unsaved changes, save them.

   ![A webhook named Syncro in Discord. New Webhook, the name and channel, and Copy Webhook URL are marked.](../public/docs-images/discord-webhook.webp)

## Paste it into Syncro

1. In Syncro, open [Destinations](/destinations) and choose **Add destination**. If you are still setting up, you are asked for it in step 03.
2. Enter a name. Only you see it, so the name of the channel is a good choice.
3. Paste the URL.
4. Leave **Show messages as Syncro, with its logo** ticked, or untick it to [keep your own name](#name-and-picture).
5. Choose **Save destination**.

A webhook URL starts with `https://discord.com/api/webhooks/`, followed by a long number and a long code. If yours looks different, see [problems with a Discord webhook](discord-problems.md#not-a-valid-webhook-url).

Syncro then posts a [welcome message](messages.md#the-welcome-message) in the channel, so you see at once that it works. If none appears, see [what to check](discord-problems.md#no-welcome-message).

Pushes and pull requests are posted once a repository uses the destination. [Choose its repositories](destinations.md#choose-its-repositories) next.

## Name and picture

The webhook’s name and picture appear above every message. Discord gives a new webhook a made-up name, such as *Spidey Bot*, and no picture. When you save the URL, Syncro changes the name to *Syncro* and adds its logo.

If you want your own:

| In Discord, you set | In Syncro |
|---|---|
| A name and a picture, or only a picture | Nothing to do. Syncro leaves both as they are |
| Only a name | Untick **Show messages as Syncro, with its logo** before you save |

Syncro does this once, when you save a URL. You can change both in Discord at any time, and your change stays.

### Set them yourself

If Syncro says **Name and logo not set**, Discord didn’t answer in time or refused the change. The destination is saved all the same. To add the name and logo yourself:

1. [Download the Syncro logo](/syncro-logo.png), or take any picture you like. Discord asks for at least 128 × 128 pixels.
2. In Discord, open the webhook, enter a name and click its picture.
3. Choose the file and save your changes.

## Use a webhook you already have

Open **Server Settings**, **Integrations**, **Webhooks**, click the webhook and choose **Copy Webhook URL**. You can copy it as often as you like. Several repositories can share one destination, so you need one webhook per channel, not one per repository.

If another service posts through the same webhook, untick **Show messages as Syncro, with its logo**. Otherwise its messages may appear as Syncro too.

## Change its name, picture or channel

Do this in Discord. The URL stays the same, so there is nothing to change in Syncro.

## Keep the URL secret

> [!IMPORTANT]
> Anyone who has the URL can post into your channel. Don’t put it in a commit, a screenshot or a public chat.

If it gets out:

1. Delete the webhook in Discord. The old URL stops working at once.
2. Create a new webhook and copy its URL.
3. In Syncro, open [Destinations](/destinations), choose **Replace URL** and paste the new one.

Syncro stores the URL encrypted and never shows it again, not even to you.
