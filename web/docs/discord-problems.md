---
title: Problems with a Discord webhook
description: What to do when you can’t find the webhook settings, or Syncro does not accept the URL.
updated: 2027-01-01
---

## I can’t find Integrations or Webhooks

- **You may not have the permission.** Discord hides these settings unless you have **Manage Webhooks** in that server. Ask the server’s owner or an administrator for the permission, or ask them to [create the webhook](discord-webhook.md#create-the-webhook) and send you the URL in a private message.
- **You may be on a phone.** Use Discord on a computer, in the app or in a browser.
- **You may be in the wrong settings.** The gear beside your own name opens *your* settings. For the server’s settings, click its name at the top left and choose **Server Settings**.

## Not a valid webhook URL

“That isn’t a valid Discord webhook URL. Copy it again from Discord and paste it here.”

A webhook URL starts with `https://discord.com/api/webhooks/`, followed by a long number, a slash and a long code. Here is what may have gone wrong:

| What was pasted | What to do |
|---|---|
| An invite, such as `discord.gg/…` | Copy the webhook URL, not an invite to the server |
| The address of a channel, with `/channels/` in it | Use **Copy Webhook URL** in the webhook’s settings, not **Copy Link** on the channel |
| Only part of the URL | Copy it with the button instead of selecting the text |
| A URL that ends in `/github` or `/slack` | Remove that ending |
| Text before or after the URL | Paste only the URL |
| The URL of a webhook that was deleted | [Create a new one](discord-webhook.md#create-the-webhook) and copy its URL |

Before it saves a URL, Syncro asks Discord whether the webhook exists. If Discord doesn’t answer, the URL is saved without this check. If it then turns out that the webhook doesn’t exist, you’ll see the reason in [Activity](/activity) when the first message should have been sent.

## No welcome message

If Syncro says **Welcome message not confirmed**, Discord didn’t answer in time or refused the message. Your destination is still saved. Look at the channel first, because the message may have arrived anyway.

If it isn’t:

- **Is it a forum or media channel?** [Syncro can’t post there](#forum-and-media-channels). Choose a normal text channel for the webhook.
- **Is it the right webhook?** Open it in Discord under **Server Settings**, **Integrations**, **Webhooks**, and look at its channel.
- **Does Discord have problems?** Look at [Discord’s status page](https://discordstatus.com). Syncro doesn’t send the welcome message again, but it does [try again](retries.md) with pushes and pull requests.

To see whether it works now, push a small commit to a repository that uses the destination. You can also choose **Replace URL** and paste the same URL again, which posts a new welcome message.

If Syncro says that it has posted the message but you can’t see it, follow [It says Sent, but the channel is empty](no-message.md#it-says-sent-but-the-channel-is-empty).

## Too many webhooks

Discord limits how many webhooks one channel can have. If it won’t let you create another one, delete one that is no longer used, or copy the URL of one that’s already there. Syncro only needs one webhook per channel, and all your repositories can share it.

## Forum and media channels

Syncro can’t post into forum or media channels, because Discord requires a title for every post there and Syncro’s messages don’t have one. When this happens, [Activity](/activity) says that the webhook belongs to a forum channel.

To fix it, change the webhook’s channel to a normal text channel in Discord, under **Server Settings**, **Integrations**, **Webhooks**. The URL stays the same, and you don’t have to change anything in Syncro.

## My URL was leaked

Anyone who has the URL can post into your channel until the webhook is deleted.

1. Delete the webhook in Discord. Do this first, because it makes the leaked URL useless right away.
2. Create a new webhook and copy its URL.
3. In Syncro, open [Destinations](/destinations), choose **Replace URL** and paste the new one.

If Syncro tried to post in between, it has turned the destination off. In that case, choose **Reactivate** first and then **Replace URL**.
