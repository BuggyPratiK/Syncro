---
title: Read the Activity page
description: See what Syncro received from GitHub, what it did with it, and why something was not sent.
updated: 2027-01-01
---

## What a row means

Every row in [Activity](/activity) is one push or pull request that GitHub sent to Syncro, with the newest at the top. The page doesn’t update by itself, so choose **Refresh** to see new ones.

| Column | What it shows |
|---|---|
| Time | When it arrived |
| Event | What happened, and below it the title of the pull request or the message of the newest commit |
| Repository | Where it happened |
| Commit / PR | The short ID of the newest commit, or the number of the pull request |
| Branch | The branch that was pushed to, or the one the pull request is merged into |
| Status | [Sent or Failed](#sent-and-failed) |

On a small screen you’ll see fewer columns. Open a row to see the rest, together with the exact times and a link to the commit or pull request on GitHub.

The open row also has the **Delivery ID**, which you can copy. It’s the number GitHub uses for the same event, and we’ll ask you for it if you need help.

## Sent and Failed

| Status | Meaning |
|---|---|
| Sent | Discord accepted the message |
| Failed | No message was sent, or not yet. The row shows the reason in place of the title |

If the reason starts with **“Not sent”**, Syncro won’t try this event again. [Nothing appears in Discord](no-message.md#it-says-failed) lists every reason and what to do about it.

Any other reason is temporary. Syncro [tries again by itself](retries.md#later), and the row changes to **Sent** when the message gets through.

## What is not listed

You won’t find pushes to other branches here, or events of paused repositories, or [anything else that Syncro doesn’t post](messages.md#posted-and-not-posted). If an event is missing that should be there, [check these points](no-message.md#the-event-is-not-in-activity).

## How long it is kept

Every row is kept for 30 days. After that it disappears by itself, but the messages in Discord stay there.
