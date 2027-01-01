---
title: Repositories and branches
description: Add repositories, choose the branch to watch and the channel to post to.
updated: 2027-01-01
---

On the [Repositories](/repositories) page you see every repository you’ve added, with the branch it watches and the channel it posts to.

## Add repositories

1. Open [Repositories](/repositories) and choose **Add repositories**.
2. Choose **Load repositories from GitHub**. GitHub may ask you to confirm, because Syncro doesn’t keep its access to your account and needs a fresh list each time.
3. Tick the repositories you want, except the ones marked **Added**, which are already active.
4. Check **Branch to watch** and **Destination**, and confirm with the **Add** button. If you only have one active destination, it’s already chosen.

The list is valid for 15 minutes, and you can only add repositories you administer. If one is missing, [the app doesn’t have access to it on GitHub](github-app.md#add-or-remove-repositories-later) yet.

If you see the same account twice, the app was installed again on GitHub, and you should choose the most recent one.

## Choose the branch

Syncro watches **one branch per repository**, which is `main` unless you change it.

1. Open [Repositories](/repositories) and choose **Edit** on the repository.
2. Enter the name under **Branch** and choose **Save changes**.

Write the name exactly as it is on GitHub, including capital letters, since `Main` and `main` are two different branches. You can’t use lists or patterns such as `release/*`. Syncro doesn’t check whether the branch exists, and if there’s a typo in the name, nothing is posted.

For a push, the branch that counts is the one that was pushed to. For a pull request, it’s the one the pull request is merged into. If you rename the branch on GitHub, change it here as well.

## Assign a destination

1. Open [Repositories](/repositories) and choose **Edit** on the repository.
2. Pick a **Destination** and choose **Save changes**.

A repository can only post to one destination, but many repositories can share the same one. If the list is empty, [add a destination](destinations.md#add-or-rename) first.

To assign many repositories at once, [choose them on the destination](destinations.md#choose-its-repositories).

## Pause and resume

Choose **Edit**, set **Routing** to **Paused** and save. The repository stays in the list with its branch and channel, but nothing is sent and its events don’t appear in Activity. When you set it back to **Active**, new events are posted again, but the ones from the pause aren’t.

Paused repositories don’t count toward the [limit of 25](limits.md#limits-of-a-workspace).

## What “Not sending” means

The repository is active, but it has no destination or its destination is turned off, so there’s no channel to post to. You can fix it right there, next to the words:

| Syncro offers | What it does |
|---|---|
| **Send to** and a name | Assigns your only active destination |
| **Choose destination** | Lets you pick one, which you then confirm with **Save** |
| **Reactivate** and a name | Turns the destination on again, for every repository that uses it |
| **Add a destination** | Opens the form for your first one |
| **Open Destinations** | Takes you to the page where the rest is solved, such as [a webhook that no longer exists](destinations.md#when-a-webhook-no-longer-exists) |

Until you fix it, its events are listed in Activity as **Failed**, and they aren’t sent later.
