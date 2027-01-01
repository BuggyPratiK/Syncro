---
title: Nothing appears in Discord
description: Find out why a push or pull request did not reach your channel, starting from the Activity page.
updated: 2027-01-01
---

Open [Activity](/activity), choose **Refresh** and look for your push or pull request. Where to look next depends on what you find there.

## The event is not in Activity

Then Syncro either ignored the event or never got it. Check these in order:

1. **Is it something Syncro posts?** It only posts pushes and four kinds of pull request events. See [what is posted and what is not](messages.md#posted-and-not-posted).
2. **Is it the watched branch?** Open [Repositories](/repositories) and compare the branch. The name must match exactly, including capital letters. For a pull request, it’s the branch it is merged *into* that counts.
3. **Is the repository listed, and is it Active?** Events of a paused repository are ignored.
4. **Can the app still see the repository?** On GitHub, open **Settings**, **Applications**, **Installed GitHub Apps** and choose **Configure** next to **Syncro Relay**. The repository must be selected there.
5. **Was the app removed and installed again?** Then Syncro doesn’t know about the new installation yet, and you have to [connect it again](github-problems.md#github-did-not-send-me-back). Your branch and channel settings are kept.
6. **Does the repository belong to an organization?** The person who connected it must still be an owner. If not, [nothing is sent](github-app.md#on-an-organization).

If all of that is right, wait a little and refresh. It may be that GitHub couldn’t reach Syncro, and then the event is sent again, usually [within 15 minutes](retries.md#later).

## It says Failed

You’ll find the reason in the row, below what happened. Open the row to read all of it.

**If it starts with “Not sent”**, Syncro won’t try this event again. Once you’ve fixed the cause, new events are posted as usual.

| Reason | What to do |
|---|---|
| Not sent: this repository has no Discord destination | [Assign a destination](repositories.md#assign-a-destination) |
| Not sent: the Discord destination is inactive | Open [Destinations](/destinations) and choose **Reactivate**, or assign another one |
| Not sent: the webhook no longer exists in Discord | [Create a new webhook and replace the URL](destinations.md#when-a-webhook-no-longer-exists) |
| Not sent: the webhook belongs to a forum channel, and Syncro can only post to text channels | [Use a webhook of a text channel](discord-problems.md#forum-and-media-channels) |
| Not sent: the setup of the Discord destination is incomplete | Add the destination again and assign the new one |
| Not sent: the saved webhook URL could not be read | Open [Destinations](/destinations), choose **Replace URL** and paste the URL again |
| Not sent: Discord refused the message | Check in Discord that the webhook and its channel still exist. If they do, [write to us](mailto:syncro-relay-support@googlegroups.com) with the numbers in brackets |
| Not sent: something went wrong while sending the message | [Write to us](mailto:syncro-relay-support@googlegroups.com). This is a fault in Syncro |

**Anything else is temporary**, for example “Discord did not accept the message (temporary problem)”. You don’t have to do anything, because Syncro [tries again by itself](retries.md#later) for up to a day. If the message gets through, the row changes to **Sent**.

## It says Sent, but the channel is empty

Sent means that Discord accepted the message. It was posted, but maybe in a different place, or something is hiding it from you.

- **The webhook may post to another channel**, because its channel can be changed in Discord. Open **Server Settings**, **Integrations**, **Webhooks** and look at the channel of this webhook.
- **The repository may use another destination.** Open [Repositories](/repositories) and check which one it is.
- **Your Discord settings may hide it.** Syncro’s messages are what Discord calls embeds, and people report that these are hidden when link previews are turned off. In Discord’s **User Settings**, look for **Show embeds and preview website links pasted into chat**, under **Chat**, and turn it on.
- **Somebody may have deleted it**, for example a moderator or a moderation bot.

## Still stuck

[Write to us](mailto:syncro-relay-support@googlegroups.com) with:

- the name of the repository;
- what you did and roughly when, with your time zone;
- the **Delivery ID**, if the event is in Activity (open the row to copy it).

> [!IMPORTANT]
> Never send the webhook URL. We don’t need it, and anyone who has it can post into your channel.
