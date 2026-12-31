---
title: What gets posted
description: Which GitHub events become a Discord message, and what each message contains.
updated: 2026-12-31
---

## Posted and not posted

| On GitHub | Posted? |
|---|---|
| Commits are pushed to the watched branch | Yes |
| A pull request into the watched branch is opened, also as a draft | Yes |
| … is merged | Yes |
| … is closed without merging | Yes |
| … is reopened | Yes |
| … gets new commits, a review, a comment or a label, or a draft is marked ready | No |
| Commits are pushed to any other branch | No |
| A tag is pushed, a branch is deleted, or a branch is created without new commits | No |
| Issues, releases, results of GitHub Actions and everything else | No |

This can’t be changed for each repository yet. Pushes and pull requests are both always on.

## A push message

It has a green edge and a title such as “MAIN updated - example-org/web”. Below it:

- how many commits were pushed, by whom, with the number of added and removed lines and changed files;
- **Commits:** the first 5, each with its short ID and the first line of its message;
- **Files Changed:** the first 6;
- **Sync your repo before starting work:** the `git pull` command for this branch;
- links to the changes and the repository.

If there are more commits or files, the message says how many. Line counts are read for up to 5 commits. For a bigger push, the message says how many commits the numbers cover.

If some commits of a push were already on another branch, only the new ones are listed.

## A pull request message

The title says what happened, such as “PR #41 opened - example-org/web”. The colour shows it too:

| Colour | Meaning |
|---|---|
| Green | Opened or reopened |
| Grey | Opened as a draft |
| Purple | Merged |
| Red | Closed without merging |

Below the title are the pull request’s name, who opened it, the two branches, the size of the change, the first line of the description and links. A new pull request adds a reminder to review it. A merged one adds the `git pull` command.

## The welcome message

When you save a webhook URL, Syncro posts “Syncro is connected” in the channel. It shows that messages arrive, and in which channel. You get it once for each URL you save, and you can delete it in Discord.

## Two messages for one merge

Merging a pull request does two things on GitHub: it closes the pull request, and it pushes the commits to the branch. Syncro posts both, so you get a purple message for the merge and a green one for the push. This is normal.

## Nobody is pinged

Syncro’s messages never notify anyone by name, even if a commit message contains `@everyone`. People who set the channel to notify them about all messages still get Discord’s usual notification.
