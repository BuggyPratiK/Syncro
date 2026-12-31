---
title: Problems with a Discord webhook
description: What to do when you can’t find the webhook settings, or Syncro does not accept the URL.
updated: 2026-12-31
---

## I can’t find Integrations or Webhooks

- **You may not have the permission.** You need **Manage Webhooks** in that server. Without it, Discord hides these settings. Ask the server’s owner or an administrator for the permission, or ask them to [create the webhook](discord-webhook.md#create-the-webhook) and send you the URL in a private message.
- **You may be on a phone.** Use Discord on a computer, in the app or in a browser.
- **You may be in the wrong settings.** The gear beside your own name opens *your* settings. Click the server’s name at the top left instead and choose **Server Settings**.

## Not a valid webhook URL

“That isn’t a valid Discord webhook URL. Copy it again from Discord and paste it here.”

A right one starts with `https://discord.com/api/webhooks/`, followed by a long number, a slash and a long code. These are the usual mistakes:

| What was pasted | What to do |
|---|---|
| An invite, such as `discord.gg/…` | Copy the webhook URL, not an invite to the server |
| The address of a channel, with `/channels/` in it | Use **Copy Webhook URL** in the webhook’s settings, not **Copy Link** on the channel |
| Only part of the URL | Copy it with the button instead of selecting the text |
| A URL that ends in `/github` or `/slack` | Remove that ending |
| Text before or after the URL | Paste only the URL |
| The URL of a webhook that was deleted | [Create a new one](discord-webhook.md#create-the-webhook) and copy its URL |

Before it saves a URL, Syncro asks Discord whether the webhook exists. If Discord doesn’t answer, the URL is saved unchecked. Should the webhook not exist after all, [Activity](/activity) gives the reason when the first message is due.

## No welcome message

If Syncro says **Welcome message not confirmed**, Discord didn’t answer in time or refused the message. The destination is saved all the same. Look at the channel first, because the message may be there.

If it isn’t:

- **Is it a forum or media channel?** [Syncro can’t post there](#forum-and-media-channels). Choose a normal text channel for the webhook.
- **Is it the right webhook?** Open it in Discord under **Server Settings**, **Integrations**, **Webhooks**, and look at its channel.
- **Does Discord have problems?** Look at [Discord’s status page](https://discordstatus.com). The welcome message is not sent again, but pushes and pull requests [are](retries.md).

To see whether it works now, push a small commit to a repository that uses the destination, or choose **Replace URL** and paste the same URL again. That posts a new welcome message.

If Syncro says that it has posted the message but you can’t see it, follow [It says Sent, but the channel is empty](no-message.md#it-says-sent-but-the-channel-is-empty).

## Too many webhooks

Discord limits how many webhooks one channel can have. If it refuses to create another one, delete one that is no longer used, or copy the URL of one that exists.

You need only one webhook per channel for Syncro. All your repositories can share it.

## Forum and media channels

Syncro can’t post into forum or media channels. Discord requires a title for every post there, and Syncro sends messages without one. [Activity](/activity) then says that the webhook belongs to a forum channel.

Change the webhook’s channel to a normal text channel in Discord, under **Server Settings**, **Integrations**, **Webhooks**. The URL stays the same, so nothing changes in Syncro.

## My URL was leaked

Anyone who has the URL can post into your channel until the webhook is deleted.

1. **Delete the webhook in Discord.** The old URL stops working at once.
2. Create a new webhook and copy its URL.
3. In Syncro, open [Destinations](/destinations), choose **Replace URL** and paste the new one.

If Syncro tried to post in between, it has turned the destination off. Choose **Reactivate** first, then **Replace URL**.
