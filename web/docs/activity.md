---
title: Read the Activity page
description: See what Syncro received from GitHub, what it did with it, and why something was not sent.
updated: 2026-12-27
---

## What a row means

Every row in [Activity](/activity) is one push or pull request that GitHub sent to Syncro, with the newest at the top. Choose **Refresh** to see new ones.

| Column | What it shows |
|---|---|
| Time | When it arrived |
| Event | What happened, and below it the title of the pull request or the message of the newest commit |
| Repository | Where it happened |
| Commit / PR | The short ID of the newest commit, or the number of the pull request |
| Branch | The branch that was pushed to, or the one the pull request is merged into |
| Status | [Sent or Failed](#sent-and-failed) |

A small screen shows fewer columns. Open a row to see the rest, the exact times and a link to the commit or pull request on GitHub.

The open row also has the **Delivery ID**, which you can copy. GitHub uses the same number for the event, and we ask for it if you need help.

## Sent and Failed

| Status | Meaning |
|---|---|
| Sent | Discord accepted the message |
| Failed | No message was sent, or not yet. The reason is in the row, where others show the title |

A failed row is one of two kinds:

- **The reason starts with “Not sent”.** This is final. [Find the reason and what to do](no-message.md#it-says-failed).
- **Any other reason** is temporary. Syncro [tries again by itself](retries.md#later), and the row changes to **Sent** when the message gets through.

## What is not listed

Events Syncro has no reason to post are not listed. These are pushes to other branches, events of paused repositories, and [everything else that isn’t posted](messages.md#posted-and-not-posted). If you miss an event, [check these points](no-message.md#the-event-is-not-in-activity).

## How long it is kept

30 days. Older rows disappear by themselves. The messages in Discord stay.
