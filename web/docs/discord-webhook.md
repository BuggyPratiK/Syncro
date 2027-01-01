---
title: Get a Discord webhook URL
description: Create a webhook in your Discord server, copy its URL and paste it into Syncro. It takes about a minute.
updated: 2027-01-01
---

> [!NOTE]
> You don’t need a bot. A webhook is just an address that lets a service post into one channel, so nothing joins your server and nobody can read your messages with it.

## Before you start

- You need the **Manage Webhooks** permission in the Discord server, which owners and administrators have. If you don’t have it, ask one of them to create the webhook and send you the URL in a private message.
- Use Discord on a computer, in the app or in a browser.
- Pick a normal text channel, because [forum and media channels don’t work](discord-problems.md#forum-and-media-channels).
- You can skip the webhook’s name and picture. [Syncro sets them for you](#name-and-picture), unless you want your own.

## Create the webhook

The numbers in the pictures match the steps, and you can open a picture to see it at full size.

1. In Discord, click the server’s name at the top left and choose **Server Settings**.

   ![The menu under the server’s name in Discord, with Server Settings marked.](../public/docs-images/discord-server-menu.webp)

2. Open **Integrations**, then **Webhooks**.

   ![Discord’s server settings: Integrations is marked in the menu on the left, and Webhooks at the top of the page.](../public/docs-images/discord-integrations.webp)

3. Click **New Webhook**, then click the webhook that appears in the list. If the server has no webhook yet, the button may say **Create Webhook**.
4. Choose the channel for the messages. You can leave the name and picture as they are, because [Syncro sets them](#name-and-picture) when you save the URL. If you want your own, set both now.
5. Click **Copy Webhook URL**. If Discord says that you have unsaved changes, save them.

   ![A webhook named Syncro in Discord. New Webhook, the name and channel, and Copy Webhook URL are marked.](../public/docs-images/discord-webhook.webp)

## Paste it into Syncro

1. In Syncro, open [Destinations](/destinations) and choose **Add destination**. If you’re still setting up, this is step 03.
2. Enter a name. Only you will see it, and the name of the channel is usually a good choice.
3. Paste the URL.
4. Leave **Show messages as Syncro, with its logo** ticked, or untick it to [keep your own name](#name-and-picture).
5. Choose **Save destination**.

A webhook URL starts with `https://discord.com/api/webhooks/`, followed by a long number and a long code. If yours looks different, see [problems with a Discord webhook](discord-problems.md#not-a-valid-webhook-url).

Syncro then posts a [welcome message](messages.md#the-welcome-message) in the channel, which shows you that it works. If you don’t see one, here is [what to check](discord-problems.md#no-welcome-message).

Next, [choose the repositories](destinations.md#choose-its-repositories) that should post there. Until you do, the welcome message is the only thing you’ll get.

## Name and picture

The webhook’s name and picture appear above every message. Discord gives a new webhook a made-up name, such as *Spidey Bot*, and no picture. When you save the URL, Syncro changes the name to *Syncro* and adds its logo.

If you want your own:

| In Discord, you set | In Syncro |
|---|---|
| A name and a picture, or only a picture | Nothing to do, because Syncro leaves both as they are |
| Only a name | Untick **Show messages as Syncro, with its logo** before you save |

Syncro only does this at the moment you save a URL, so if you change the name or picture in Discord later, your change stays.

### Set them yourself

If Syncro says **Name and logo not set**, Discord didn’t answer in time or refused the change. Your destination is still saved, and you can add the name and logo yourself:

1. [Download the Syncro logo](/syncro-logo.png), or take any picture you like. Discord asks for at least 128 × 128 pixels.
2. In Discord, open the webhook, enter a name and click its picture.
3. Choose the file and save your changes.

## Use a webhook you already have

Open **Server Settings**, **Integrations**, **Webhooks**, click the webhook and choose **Copy Webhook URL**. You can copy it as often as you like. One webhook per channel is enough, because several repositories can share a destination.

If another service posts through the same webhook, untick **Show messages as Syncro, with its logo**. Otherwise that service’s messages may appear as Syncro too.

## Change its name, picture or channel

You can change all three in Discord. The URL stays the same, which means you don’t have to touch anything in Syncro.

## Keep the URL secret

> [!IMPORTANT]
> Anyone who has the URL can post into your channel. Don’t put it in a commit, a screenshot or a public chat.

If it gets out:

1. Delete the webhook in Discord, which makes the old URL useless right away.
2. Create a new webhook and copy its URL.
3. In Syncro, open [Destinations](/destinations), choose **Replace URL** and paste the new one.

Syncro stores the URL encrypted. Once it’s saved, nobody can see it in Syncro again, including you.
