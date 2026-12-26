---
title: Read the Activity page
description: See what Syncro received from GitHub, what it did with it, and why something was not sent.
updated: 2026-12-26
---

## What a row means

Every row in [Activity](/activity) is one push or pull request that GitHub sent to Syncro. It shows what happened, the repository, the result and how long ago it was. New events appear when you choose **Refresh**.

Open a row to see its details, such as the branch, the commit, the exact times and, if something went wrong, the **Error**. You can copy the **Delivery ID** there. GitHub uses the same number for the event, and we ask for it if you need help.

## Processed and Failed

| Status | Meaning |
|---|---|
| Processed | Discord accepted the message |
| Failed | No message was sent, or not yet. The reason is in the row |

A failed row is one of two kinds:

- **The reason starts with “Not sent”.** This is final. [Find the reason and what to do](no-message.md#it-says-failed).
- **Any other reason** is temporary. Syncro [tries again by itself](retries.md#later), and the row changes to **Processed** when the message gets through.

## What is not listed

Events Syncro has no reason to post are not listed. These are pushes to other branches, events of paused repositories, and [everything else that isn’t posted](messages.md#posted-and-not-posted). If you miss an event, [check these points](no-message.md#the-event-is-not-in-activity).

## How long it is kept

30 days. Older rows disappear by themselves. The messages in Discord stay.

## Keyboard

These keys work while a row has the focus. Press Tab until you reach the list.

| Key | What it does |
|---|---|
| `j` and `k` | Next and previous row |
| `Enter` | Open or close the row |
| `c` | Copy the short ID of the commit |
| `Esc` | Close the row |
