---
title: Error messages
description: Every message Syncro can show, what it means and what to do.
updated: 2027-01-01
---

The quickest way to find your message is your browser’s search (Ctrl+F, or Command+F on a Mac). If you’re looking for a reason from Activity that starts with “Not sent”, those are explained under [Nothing appears in Discord](no-message.md#it-says-failed).

## Signing in

- **Sign-in couldn’t be completed.** \
  The sign-in was interrupted, or the page was reloaded halfway through. Choose **Back to start** and sign in again.
- **Your session has ended. Sign in again to continue.** \
  This happens when you’ve been away for a while. Everything you saved is still there.
- **Syncro isn’t open for new sign-ups yet.** \
  At the moment, only invited people can create an account. Please try again later.
- **New sign-ups are paused right now. Try again later.** \
  Either the limit for new accounts was reached today, or we’ve stopped sign-ups for a while. If you already have an account, this doesn’t affect you.
- **We couldn’t finish setting up your workspace. Try again.** \
  Two requests got in each other’s way, for example because you have Syncro open in two tabs. It should work if you try once more.
- **This account is suspended.** \
  See [what happens when the rules are broken](fair-use.md#what-happens).
- **Your workspace isn’t available. Contact the Syncro maintainers if this continues.** \
  Reload the page, and if that doesn’t help, [write to us](mailto:syncro-relay-support@googlegroups.com).

## GitHub

- **This GitHub link has expired or was already used. Start again from Syncro.** \
  The link only works once and for 10 minutes, so you’ll have to [start again](github-problems.md#the-link-has-expired).
- **This link is incomplete or has already been used.** \
  This happens when you reload the page or open it from your history. Start again from Syncro.
- **GitHub didn’t accept the authorization. Start again from Syncro.** \
  Usually this means that you spent too long on GitHub’s page. Start again from Syncro, and it should work.
- **GitHub authorization was cancelled. Nothing was changed.** \
  You chose Cancel on GitHub. If you didn’t mean to, just start again.
- **GitHub couldn’t be reached. Try again in a moment.** \
  If this goes on for longer, look at [GitHub’s status page](https://www.githubstatus.com).
- **Syncro couldn’t confirm that you own this installation or administer its organization.** \
  Either you’re signed in to GitHub as somebody else, or you aren’t an owner of the organization. [What to do](github-problems.md#syncro-could-not-confirm-the-installation).
- **This workspace is linked to a different GitHub account. Sign in to GitHub with that account and try again.** \
  A workspace belongs to the GitHub user who connected it first, and it can’t be used with a second one.
- **This GitHub installation is already connected to another Syncro workspace.** \
  [Find out which one](github-problems.md#already-connected-to-another-workspace).
- **This GitHub account is already linked to another Syncro workspace.** \
  You’ve probably used Syncro before with another email address or Google account. [What to do](github-problems.md#already-connected-to-another-workspace).
- **This workspace already has the maximum of 3 GitHub installations.** \
  Uninstall the app from an account or organization you no longer need.
- **Your GitHub installation was updated. To add repositories, start from Repositories in Syncro.** \
  This isn’t an error. You see it after changing the app’s settings on GitHub, and the next step is to [add the repositories](repositories.md#add-repositories).
- **Syncro couldn’t tell which installation to list. Start again from Repositories.** \
  This page was opened in a different tab or browser from the one you started in.
- **Finish creating your workspace first.** \
  Open [the setup](/onboarding) and continue there.

## Repositories

- **The repository list has expired. Load it again from GitHub.** \
  The list is only valid for 15 minutes. Choose **Load repositories from GitHub** to get a new one.
- **You need admin access to this repository on GitHub to add it.** \
  [Ask for the admin role](github-problems.md#a-repository-needs-admin-access), or ask an administrator to connect it.
- **This repository is already connected to another Syncro workspace.** \
  A repository can belong to only one workspace. [What to do](github-problems.md#already-connected-to-another-workspace).
- **You’ve reached the limit of 25 active repositories. Pause one to add another.** \
  [Pause](repositories.md#pause-and-resume) one you don’t need right now. Syncro keeps its settings for later.
- **This installation has too many repositories to list at once. Give the installation access to fewer repositories on GitHub and try again.** \
  [Select only the repositories you need](github-problems.md#too-many-repositories).
- **Use one exact branch name, 1 to 255 characters, without leading or trailing spaces.** \
  You can only enter one branch here, and patterns such as `release/*` don’t work. [Choose the branch](repositories.md#choose-the-branch).

## Destinations

- **That isn’t a valid Discord webhook URL. Copy it again from Discord and paste it here.** \
  Part of the URL is missing, or the webhook was deleted in Discord. [See what it should look like](discord-problems.md#not-a-valid-webhook-url).
- **Name and logo not set** \
  Your destination is saved, but Discord didn’t answer in time or refused the change. If you like, you can [set them yourself](discord-webhook.md#set-them-yourself).
- **You’ve reached the limit of 10 active destinations. Deactivate one to add another.** \
  You may not need another one, because several repositories can share the same destination.
- **This workspace has the maximum of 20 saved destinations, including inactive ones. To use a new channel, replace the webhook URL of one you no longer need.** \
  [How to do that](destinations.md#deactivate-and-reactivate).
- **Syncro can’t add new destinations right now. Try again later.** \
  Syncro’s storage for webhook URLs is full, although the destinations you already have keep working. If you still see this later, [write to us](mailto:syncro-relay-support@googlegroups.com).
- **This destination isn’t active, so it can’t be used or changed.** \
  Open [Destinations](/destinations) and choose **Reactivate** first.
- **Syncro is busy saving webhook URLs. Try again in a moment.** \
  Too many webhook URLs are being saved at the same time. Wait a few seconds and try again.
- **The webhook URL couldn’t be saved, so nothing was changed. Try again.** \
  This is a problem on our side. If you were replacing a URL, the old one is still in use.

## Anywhere

- **Couldn’t reach Syncro. Check your connection and try again.** \
  Your browser got no answer. If your connection is fine, a browser extension or a company network may be blocking Syncro.
- **Something went wrong on our side. Try again.** \
  If it keeps happening, [write to us](mailto:syncro-relay-support@googlegroups.com) and say what you were doing.
- **Syncro sent an unexpected response. Try again.** \
  Reload the page, and if it happens again, [write to us](mailto:syncro-relay-support@googlegroups.com).
- **Too many requests. Wait a moment and try again.** \
  You made a lot of changes within one minute. Syncro usually tells you how many seconds to wait, and the numbers are under [Limits](limits.md#limits-of-a-workspace).
- **Syncro can’t accept changes right now. Try again shortly.** \
  This is a problem on our side. Your messages are still sent as usual.
- **Some details weren’t accepted. Check the highlighted fields and try again.** \
  One of the fields is empty, too long or in the wrong format.
- **That request was too large to send. Shorten the values and try again.** \
  This usually means that something very long was pasted into a field.
- **We couldn’t find that. It may have been removed, or you may not have access to it.** \
  Reload the page to see what’s there now.
- **Only the workspace owner can make this change.** \
  Sign in with the account that created the workspace.
