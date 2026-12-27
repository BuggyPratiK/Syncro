---
title: Repositories and branches
description: Add repositories, choose the branch to watch and the channel to post to.
updated: 2026-12-27
---

[Repositories](/repositories) lists everything you added, with its branch and channel.

## Add repositories

1. Open [Repositories](/repositories) and choose **Add repositories**.
2. Choose **Load repositories from GitHub**. GitHub may ask you to confirm. Syncro does not keep its access to your GitHub account, so it asks for a fresh list each time.
3. Tick the repositories you want. Those marked **Added** are already active.
4. Check **Branch to watch** and **Destination**, and confirm with the **Add** button. If you have one active destination, it is already chosen.

The list is valid for 15 minutes. You can add only repositories you administer. If one is missing, [GitHub has not given the app access to it](github-app.md#add-or-remove-repositories-later).

If the same account appears twice, the app was installed again on GitHub. Choose the most recent one.

## Choose the branch

Syncro watches **one branch per repository**. It is `main` unless you change it.

1. Open [Repositories](/repositories) and choose **Edit** on the repository.
2. Enter the name under **Branch** and choose **Save changes**.

Write the name exactly as on GitHub. `Main` and `main` are two different branches. Lists and patterns such as `release/*` don’t work. Syncro does not check whether the branch exists, so a typing mistake means that nothing is posted.

For pushes, it is the branch that was pushed to. For pull requests, it is the branch they are merged into. If you rename the branch on GitHub, change it here as well.

## Assign a destination

1. Open [Repositories](/repositories) and choose **Edit** on the repository.
2. Pick a **Destination** and choose **Save changes**.

A repository posts to one destination. Many repositories can share the same one. If the list is empty, [add a destination](destinations.md#add-or-rename) first.

To assign many repositories at once, [choose them on the destination](destinations.md#choose-its-repositories).

## Pause and resume

Choose **Edit**, set **Routing** to **Paused** and save. The repository stays in the list with its branch and channel, but nothing is sent and its events don’t appear in Activity. Set it back to **Active** to resume.

What happened during the pause is not posted afterwards. Paused repositories don’t count toward the [limit of 25](limits.md#limits-of-a-workspace).

## What “Not sending” means

The repository is active, but its messages have nowhere to go. It has no destination, or its destination is turned off. You can fix it right there, next to the words:

| Syncro offers | What it does |
|---|---|
| **Send to** and a name | Assigns your only active destination |
| **Choose destination** | Lets you pick one. Choose **Save** after that |
| **Reactivate** and a name | Turns the destination on again, for every repository that uses it |
| **Add a destination** | Opens the form for your first one |
| **Open Destinations** | Takes you to the page where the rest is solved, such as [a webhook that no longer exists](destinations.md#when-a-webhook-no-longer-exists) |

Until you fix it, its events are listed in Activity as **Failed**. They are not sent later.
