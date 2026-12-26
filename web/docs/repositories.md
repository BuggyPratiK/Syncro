---
title: Repositories and branches
description: Add repositories, choose the branch to watch and the channel to post to.
updated: 2026-12-26
---

[Repositories](/repositories) lists everything you added, with its branch and channel.

## Add repositories

1. Open [Repositories](/repositories) and choose **Add repositories**.
2. Choose **Load repositories from GitHub**. GitHub may ask you to confirm. Syncro does not keep its access to your GitHub account, so it asks for a fresh list each time.
3. Tick the repositories you want. Those marked **Added** are already active.
4. Check **Branch to watch**, choose a **Destination** if you already have one, and confirm with the **Add** button.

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

## Pause and resume

Choose **Edit**, set **Routing** to **Paused** and save. The repository stays in the list with its branch and channel, but nothing is sent and its events don’t appear in Activity. Set it back to **Active** to resume.

What happened during the pause is not posted afterwards. Paused repositories don’t count toward the [limit of 25](limits.md#limits-of-a-workspace).

## What “Not sending” means

The repository is active, but its messages have nowhere to go:

| Syncro says | What to do |
|---|---|
| Not sending · no destination | [Assign a destination](#assign-a-destination) |
| Not sending · destination inactive | [Reactivate the destination](destinations.md#deactivate-and-reactivate), or assign another one |

Until you fix it, its events are listed in Activity as **Failed**. They are not sent later.
