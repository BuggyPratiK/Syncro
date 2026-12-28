---
title: Error messages
description: Every message Syncro can show, what it means and what to do.
updated: 2026-12-28
---

Use your browser’s search (Ctrl+F, or Command+F on a Mac) to find the words you see. The reasons in Activity that start with “Not sent” are explained under [Nothing appears in Discord](no-message.md#it-says-failed).

## Signing in

- **Sign-in couldn’t be completed.** \
  The sign-in was interrupted, or the page was reloaded in the middle. Choose **Back to start** and sign in again.
- **Your session has ended. Sign in again to continue.** \
  This happens after a longer break. Nothing you saved is lost.
- **Syncro isn’t open for new sign-ups yet.** \
  Only invited people can create an account at the moment. Try again later.
- **New sign-ups are paused right now. Try again later.** \
  Too many people signed up today, or sign-ups were stopped for a while. Existing accounts are not affected.
- **We couldn’t finish setting up your workspace. Try again.** \
  Two requests got in each other’s way, for example from two open tabs. Trying once more is enough.
- **This account is suspended.** \
  See [what happens when the rules are broken](fair-use.md#what-happens).
- **Your workspace isn’t available. Contact the Syncro maintainers if this continues.** \
  Reload the page. If it stays, [write to us](mailto:syncro-relay-support@googlegroups.com).

## GitHub

- **This GitHub link has expired or was already used. Start again from Syncro.** \
  The link works once and for 10 minutes. [Start again](github-problems.md#the-link-has-expired).
- **This link is incomplete or has already been used.** \
  You reloaded the page or opened it from your history. Start again from Syncro.
- **GitHub didn’t accept the authorization. Start again from Syncro.** \
  Usually this means that too much time passed on GitHub’s page. Start again.
- **GitHub authorization was cancelled. Nothing was changed.** \
  You chose Cancel on GitHub. Start again if you didn’t mean to.
- **GitHub couldn’t be reached. Try again in a moment.** \
  If it lasts, look at [GitHub’s status page](https://www.githubstatus.com).
- **Syncro couldn’t confirm that you own this installation or administer its organization.** \
  You are signed in to GitHub as somebody else, or you are not an owner of the organization. [What to do](github-problems.md#syncro-could-not-confirm-the-installation).
- **This workspace is linked to a different GitHub account. Sign in to GitHub with that account and try again.** \
  A workspace belongs to the GitHub user who connected it first.
- **This GitHub installation is already connected to another Syncro workspace.** \
  [Find out which one](github-problems.md#already-connected-to-another-workspace).
- **This GitHub account is already linked to another Syncro workspace.** \
  You probably signed in to Syncro with another email address or Google account before. [What to do](github-problems.md#already-connected-to-another-workspace).
- **This workspace already has the maximum of 3 GitHub installations.** \
  Uninstall the app from an account or organization you no longer need.
- **Your GitHub installation was updated. To add repositories, start from Repositories in Syncro.** \
  Not an error. You changed the app’s settings on GitHub. [Add the repositories](repositories.md#add-repositories) next.
- **Syncro couldn’t tell which installation to list. Start again from Repositories.** \
  The page was opened in another tab or browser than the one you started in.
- **Finish creating your workspace first.** \
  Open [the setup](/onboarding) and continue there.

## Repositories

- **The repository list has expired. Load it again from GitHub.** \
  A list is valid for 15 minutes. Choose **Load repositories from GitHub**.
- **You need admin access to this repository on GitHub to add it.** \
  [Ask for the admin role](github-problems.md#a-repository-needs-admin-access), or ask an administrator to connect it.
- **This repository is already connected to another Syncro workspace.** \
  A repository can belong to only one workspace. [What to do](github-problems.md#already-connected-to-another-workspace).
- **You’ve reached the limit of 25 active repositories. Pause one to add another.** \
  [Pause](repositories.md#pause-and-resume) one you don’t need now. Its settings are kept.
- **This installation has too many repositories to list at once. Give the installation access to fewer repositories on GitHub and try again.** \
  [Select only the repositories you need](github-problems.md#too-many-repositories).
- **Use one exact branch name, 1 to 255 characters, without leading or trailing spaces.** \
  Patterns and lists don’t work. [Choose the branch](repositories.md#choose-the-branch).

## Destinations

- **That isn’t a valid Discord webhook URL. Copy it again from Discord and paste it here.** \
  A part of the URL is missing, or the webhook was deleted in Discord. [See what a right one looks like](discord-problems.md#not-a-valid-webhook-url).
- **Name and logo not set** \
  The destination is saved all the same. Discord didn’t answer in time or refused the change. [Set them yourself](discord-webhook.md#set-them-yourself) if you like.
- **You’ve reached the limit of 10 active destinations. Deactivate one to add another.** \
  Several repositories can also share one destination.
- **This workspace has the maximum of 20 saved destinations, including inactive ones. To use a new channel, replace the webhook URL of one you no longer need.** \
  [How to do that](destinations.md#deactivate-and-reactivate).
- **Syncro can’t add new destinations right now. Try again later.** \
  Syncro’s storage for webhook URLs is full. Existing destinations keep working. If it lasts, [write to us](mailto:syncro-relay-support@googlegroups.com).
- **This destination isn’t active, so it can’t be used or changed.** \
  Open [Destinations](/destinations) and choose **Reactivate** first.
- **Syncro is busy saving webhook URLs. Try again in a moment.** \
  Many people are saving at once. Wait a few seconds.
- **The webhook URL couldn’t be saved, so nothing was changed. Try again.** \
  A problem on our side. The old URL, if there was one, is still in use.

## Anywhere

- **Couldn’t reach Syncro. Check your connection and try again.** \
  Your browser got no answer. A browser extension or a company network can also block Syncro.
- **Something went wrong on our side. Try again.** \
  If it keeps happening, [write to us](mailto:syncro-relay-support@googlegroups.com) and say what you were doing.
- **Syncro sent an unexpected response. Try again.** \
  Reload the page. If it stays, [write to us](mailto:syncro-relay-support@googlegroups.com).
- **Too many requests. Wait a moment and try again.** \
  You made many changes in one minute. Syncro usually says how many seconds to wait. [Limits](limits.md#limits-of-a-workspace).
- **Syncro can’t accept changes right now. Try again shortly.** \
  A problem on our side. Messages are not affected.
- **Some details weren’t accepted. Check the highlighted fields and try again.** \
  A field is empty, too long or in the wrong form.
- **That request was too large to send. Shorten the values and try again.** \
  Something very long was pasted into a field.
- **We couldn’t find that. It may have been removed, or you may not have access to it.** \
  Reload the page to see the current state.
- **Only the workspace owner can make this change.** \
  Sign in with the account that created the workspace.
