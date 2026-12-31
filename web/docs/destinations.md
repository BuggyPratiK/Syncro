---
title: Discord destinations
description: Add, rename and turn off the Discord channels Syncro posts to, and choose which repositories use them.
updated: 2026-12-31
---

A destination is one Discord channel. It has a name that only you see, and the channel’s webhook URL. You find yours under [Destinations](/destinations).

## Add or rename

1. Open [Destinations](/destinations) and choose **Add destination**.
2. Enter a name of up to 64 characters. The name of the channel is a good choice.
3. Paste the [webhook URL](discord-webhook.md) and choose **Save destination**.
4. Look at the channel: Syncro has posted a [welcome message](messages.md#the-welcome-message) there.
5. [Choose its repositories](#choose-its-repositories). Until then, nothing else is posted to it.

To change the name, choose **Rename**. This changes nothing in Discord. The name above the messages is the webhook’s own name, which you [change in Discord](discord-webhook.md#change-its-name-picture-or-channel).

The number after **Discord webhook** is a part of the URL that tells two webhooks apart. It isn’t secret: nobody can post with the number alone.

You can’t send a test message to a saved destination yet. To try it with a real event, push a small commit.

## Choose its repositories

Each destination lists the repositories that post to it. Choose a name to open the settings of that repository.

To add or remove several at once:

1. Open **Choose repositories** above the list.
2. Tick the repositories that should post here, and untick the others. Below each name you see what will change.
3. Choose **Save repositories**.

A repository has only one destination, so if you tick one that posts somewhere else, it moves here. If you untick one, it has no destination and stops sending.

If some could not be saved, Syncro says why and keeps them selected. Choose **Save repositories** again to repeat only those.

## Replace the URL

Choose **Replace URL**, paste the new one and choose **Save new URL**. Syncro posts a welcome message there. Every repository that uses the destination then posts to the new webhook, and the old URL is no longer used.

A new webhook gets the Syncro name and logo, as when you add a destination. [How to keep your own](discord-webhook.md#name-and-picture).

Use this when the webhook was deleted, when its URL leaked, or when you want to use the entry for another channel.

## Deactivate and reactivate

**Deactivate** turns a destination off. Syncro first shows which repositories use it, because they stop sending until you assign another destination or turn this one on again. **Reactivate** turns it on again with the same URL.

Messages that were not sent in the meantime are not sent later.

A destination can’t be deleted. An inactive one doesn’t count toward the 10 active destinations, but it does count toward the 20 saved ones. If you reach that number, reactivate one you no longer need, rename it and replace its URL.

## What the status words mean

| Status | Meaning |
|---|---|
| Active | Messages are posted |
| Inactive | Turned off by you, or by Syncro because the webhook no longer exists |
| Setup incomplete | Saving the URL did not finish, so nothing is ever posted. Add the destination again and assign the new one |

## When a webhook no longer exists

“Turned off: this webhook no longer exists in Discord.”

Somebody deleted the webhook or its channel. Syncro noticed when it tried to post, and turned the destination off.

1. [Create a new webhook](discord-webhook.md#create-the-webhook) in Discord and copy its URL.
2. In Syncro, choose **Reactivate**, then **Replace URL**, and paste the new one.

The repositories that use the destination stay assigned, so there is nothing else to do.
