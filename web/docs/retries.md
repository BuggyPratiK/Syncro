---
title: Retries, delays and duplicates
description: What Syncro does when Discord or GitHub does not answer, and how long it keeps trying.
updated: 2027-01-01
---

A message normally arrives within seconds. If Discord or GitHub has a problem, Syncro tries again, first within seconds and then after longer and longer breaks.

## Straight away

If Discord is busy or doesn’t answer, Syncro tries up to 3 times within a few seconds. Usually you won’t notice this at all.

## Later

If that didn’t work, or if GitHub couldn’t reach Syncro at all, the event is sent again later:

| Try | Wait after the try before it |
|---|---|
| 1st repeat | 5 minutes |
| 2nd repeat | 30 minutes |
| 3rd repeat | 2 hours |
| 4th repeat | 6 hours |
| 5th repeat | 12 hours |

Syncro looks for failed events every 10 minutes, which means the real times can be a little longer. It gives up after the last repeat, or when the event is a day old. If the event did reach Syncro, [Activity](/activity) shows **Failed** with the reason until a try succeeds.

The same happens when a workspace gets more than 60 events in one minute: the first 60 are posted as usual, and the rest come later.

## What is not tried again

Some problems don’t go away by waiting, such as a deleted webhook, a forum channel, or a repository without a destination. Syncro doesn’t try those again, and the reason in Activity starts with “Not sent”. Once you’ve fixed the cause, new events are posted, but this one isn’t, because there’s no button to send an event again yet.

## Messages out of order

A message that needed a second try can arrive after newer ones. The time at the bottom of a message is when it was sent, which can be later than your push. To see the real order, open the commits on GitHub.

## Duplicates

Every event has its own number, and Syncro keeps track of which ones it has posted. If GitHub sends the same event twice, you still get one message.

In rare cases a message does appear twice. This happens when Discord posts it, but the connection breaks before the confirmation gets back to Syncro, which then tries again. If you see two messages after a merge, those aren’t duplicates: [one is for the merge and one for the push](messages.md#two-messages-for-one-merge).
