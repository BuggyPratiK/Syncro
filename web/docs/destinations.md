---
title: Discord destinations
description: Add, rename and turn off the Discord channels Syncro posts to, and choose which repositories use them.
updated: 2027-01-01
---

A destination is one Discord channel, saved with the channel’s webhook URL and a name that only you see. You can find yours under [Destinations](/destinations).

## Add or rename

1. Open [Destinations](/destinations) and choose **Add destination**.
2. Enter a name of up to 64 characters. The name of the channel is a good choice.
3. Paste the [webhook URL](discord-webhook.md) and choose **Save destination**.
4. Look at the channel, where Syncro has posted a [welcome message](messages.md#the-welcome-message).
5. [Choose its repositories](#choose-its-repositories). Until then, nothing else is posted to it.

To change the name, choose **Rename**. This only changes it in Syncro. The name you see above the messages is the webhook’s own name, which you [change in Discord](discord-webhook.md#change-its-name-picture-or-channel).

The number after **Discord webhook** is a part of the URL, and it helps you tell two webhooks apart. It isn’t secret, because nobody can post with the number alone.

There’s no button for a test message yet. If you want to try a saved destination, push a small commit.

## Choose its repositories

Each destination lists the repositories that post to it, and you can choose a name to open the settings of that repository.

To add or remove several at once:

1. Open **Choose repositories** above the list.
2. Tick the repositories that should post here, and untick the others. Below each name it says what will change.
3. Choose **Save repositories**.

A repository can only have one destination. If you tick one that posts somewhere else, it moves here, and if you untick one, it has no destination any more and stops sending.

If some of them couldn’t be saved, Syncro says why and keeps them selected. When you choose **Save repositories** again, only those are repeated.

## Replace the URL

Choose **Replace URL**, paste the new one and choose **Save new URL**. Syncro posts a welcome message there. Every repository that uses the destination then posts to the new webhook, and the old URL is no longer used.

A new webhook gets the Syncro name and logo, just like when you add a destination, unless you [keep your own](discord-webhook.md#name-and-picture).

You’ll need this if the webhook was deleted or its URL leaked, or if you want to use the entry for another channel.

## Deactivate and reactivate

**Deactivate** turns a destination off. Syncro first shows you which repositories use it, because they stop sending until you assign another destination or turn this one on again. **Reactivate** turns it on again with the same URL, but whatever wasn’t sent in the meantime isn’t sent later.

You can’t delete a destination. An inactive one doesn’t count toward the 10 active destinations, but it does count toward the 20 saved ones. If you reach that number, reactivate one you no longer need, rename it and replace its URL.

## What the status words mean

| Status | Meaning |
|---|---|
| Active | Messages are posted |
| Inactive | Turned off by you, or by Syncro because the webhook no longer exists |
| Setup incomplete | The URL wasn’t saved completely, so nothing can be posted. Add the destination again and assign the new one |

## When a webhook no longer exists

“Turned off: this webhook no longer exists in Discord.”

This means that somebody deleted the webhook or its channel. Syncro found out when it tried to post there, and turned the destination off.

1. [Create a new webhook](discord-webhook.md#create-the-webhook) in Discord and copy its URL.
2. In Syncro, choose **Reactivate**, then **Replace URL**, and paste the new one.

The repositories that use the destination stay assigned, and new events are posted again from then on.
