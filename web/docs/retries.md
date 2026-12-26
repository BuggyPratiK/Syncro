---
title: Retries, delays and duplicates
description: What Syncro does when Discord or GitHub does not answer, and how long it keeps trying.
updated: 2026-12-26
---

A message normally arrives within seconds. When something is down, Syncro keeps trying, first quickly and then with longer and longer breaks.

## Straight away

If Discord is busy or doesn’t answer, Syncro tries up to 3 times within a few seconds. You will not notice this.

## Later

If that did not work, or if GitHub could not reach Syncro at all, the event is sent again later:

| Try | Wait after the try before it |
|---|---|
| 1st repeat | 5 minutes |
| 2nd repeat | 30 minutes |
| 3rd repeat | 2 hours |
| 4th repeat | 6 hours |
| 5th repeat | 12 hours |

Syncro looks for failed events every 10 minutes, so the real times can be a little longer. After the last repeat, or when the event is a day old, it gives up. Until a try succeeds, [Activity](/activity) shows **Failed** with the reason, if the event reached Syncro.

The same happens when a workspace gets more than 60 events in one minute. The rest are not lost. They come later.

## What is not tried again

Some answers will not change by waiting, so Syncro stops at once. Examples are a deleted webhook, a forum channel, or a repository without a destination. The reason in Activity then starts with “Not sent”. After you fix the cause, the next event is posted, but this one is not.

Syncro has no button to send an event again yet.

## Messages out of order

A message that needed a second try can arrive after newer ones. The time at the bottom of a message is when it was sent, not when you pushed. To see the real order, open the commits on GitHub.

## Duplicates

Every event has its own number, and Syncro remembers which ones it has posted. If GitHub sends the same event twice, you still get one message.

In rare cases a message can appear twice: if Discord posts it but the connection breaks before Discord confirms it, Syncro can’t know and tries again. Two messages after a merge are not duplicates. [They tell you two different things](messages.md#two-messages-for-one-merge).
