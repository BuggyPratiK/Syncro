---
title: Problems connecting GitHub
description: What to do when the GitHub app does not connect, or a repository is missing from the list.
updated: 2027-01-01
---

## GitHub did not send me back

If you chose **Connect GitHub** and ended up on a settings page on GitHub, the app was already installed on that account, and GitHub shows its settings instead of installing it again.

1. On that page, scroll down and choose **Uninstall**. You can also find it under **Settings**, **Applications**, **Installed GitHub Apps**, **Configure**.
2. Go back to Syncro and choose **Connect GitHub** again. If you’ve already finished the setup, you’ll find it under [Repositories](/repositories), **Add repositories**. The button says **Connect another account** if other accounts are still connected.
3. Select your repositories and confirm.

Uninstalling the app doesn’t delete anything in Syncro. The repositories you had already added keep their branch and channel, and they start posting again once they are back in the list.

## The link has expired

“This GitHub link has expired or was already used. Start again from Syncro.”

The link to GitHub works once and for 10 minutes. Open Syncro and choose the button again, because reloading the page or using the browser’s Back button only brings up the same message.

“The repository list has expired” is a similar problem. That list is valid for 15 minutes, and **Load repositories from GitHub** gets you a new one.

## Syncro could not confirm the installation

“Syncro couldn’t confirm that you own this installation or administer its organization.”

- **For a personal account**, you were probably signed in to GitHub as somebody else. Sign in to GitHub with the account that has the app, then start again from Syncro.
- **For an organization**, you have to be one of its owners. Being a member or the admin of a repository isn’t enough.

“This workspace is linked to a different GitHub account” means that you connected this workspace with another GitHub user before. Sign in to GitHub as that user and try again.

## My organization is not listed

- **If GitHub doesn’t offer it**, you don’t have enough rights in the organization. Ask one of its owners to connect it.
- **If GitHub says “Request” instead of “Install”**, you aren’t an owner. See [On an organization](github-app.md#on-an-organization).
- **If it’s missing in Syncro**, choose **Connect another account** and install the app on the organization. Installing it on your own account doesn’t include your organizations.

## Already connected to another workspace

A GitHub account, an installation and a repository can each belong to only one Syncro workspace. You may see one of these:

- “This GitHub installation is already connected to another Syncro workspace.”
- “This GitHub account is already linked to another Syncro workspace.”
- “This repository is already connected to another Syncro workspace.”

The most likely reason is that you’ve used Syncro before with a different email address or Google account. Sign out, then sign in with that one. If it was a colleague who connected it, they can add the repository in their workspace.

If you can’t sign in with your old address any more, [write to us](mailto:syncro-relay-support@googlegroups.com). We can release the connection after checking that the GitHub account is yours.

## A repository needs admin access

The list shows every repository the app can see, but you can only add the ones you administer. The others say **Needs admin access**. For those, ask someone who administers the repository to give you the admin role on GitHub, or to connect it themselves.

If a repository is **missing** from the list, the app can’t see it. [Select it on GitHub](github-app.md#add-or-remove-repositories-later) first, then choose **Load repositories from GitHub** in Syncro.

## Too many repositories

“This installation has too many repositories to list at once.”

Syncro can list up to 1,000 repositories of one installation. On GitHub, open the app’s settings, choose **Only select repositories** and pick the ones you need.
