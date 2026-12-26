---
title: Problems connecting GitHub
description: What to do when the GitHub app does not connect, or a repository is missing from the list.
updated: 2026-12-26
---

## GitHub did not send me back

You chose **Connect GitHub** and ended up on a settings page on GitHub. The app was already installed there, so GitHub shows its settings instead of installing it.

1. On that page, scroll down and choose **Uninstall**. You can also find it under **Settings**, **Applications**, **Installed GitHub Apps**, **Configure**.
2. Go back to Syncro and choose **Connect GitHub** again. If you have finished the setup, you find it under [Repositories](/repositories), **Add repositories**. If other accounts are still connected, the button says **Connect another account**.
3. Select your repositories and confirm.

Uninstalling deletes nothing in Syncro. Repositories you had already added keep their branch and channel, and start posting again once they are back in the list.

## The link has expired

“This GitHub link has expired or was already used. Start again from Syncro.”

The link to GitHub works once and for 10 minutes. Go back to Syncro and choose the button again. Going back in the browser or reloading the page gives the same message.

“The repository list has expired” is similar: the list of repositories is valid for 15 minutes. Choose **Load repositories from GitHub** to get a new one.

## Syncro could not confirm the installation

“Syncro couldn’t confirm that you own this installation or administer its organization.”

- **Personal account:** you were signed in to GitHub as somebody else. Sign in to GitHub with the account that has the app, then start again from Syncro.
- **Organization:** you must be an owner of the organization, not only a member or the admin of a repository.

“This workspace is linked to a different GitHub account” means that you connected this workspace with another GitHub user before. Sign in to GitHub as that user and try again.

## My organization is not listed

- **GitHub does not offer it:** you are not a member with enough rights. Ask an owner of the organization to connect it.
- **GitHub says “Request” instead of “Install”:** you are not an owner. See [On an organization](github-app.md#on-an-organization).
- **It is missing in Syncro:** choose **Connect another account** and install the app on the organization. Installing it on your own account does not include your organizations.

## Already connected to another workspace

A GitHub account, an installation and a repository can each belong to only one Syncro workspace. You may see one of these:

- “This GitHub installation is already connected to another Syncro workspace.”
- “This GitHub account is already linked to another Syncro workspace.”
- “This repository is already connected to another Syncro workspace.”

Most often, you signed in to Syncro before with a different email address or Google account. Sign out and sign in with that one. If a colleague connected it, they can add the repository in their workspace.

If you can no longer sign in with that one, [write to us](mailto:syncro-relay-support@googlegroups.com). We can release the connection after checking that the GitHub account is yours.

## A repository needs admin access

The list shows every repository the app can see, but you can only add those you administer. The others say **Needs admin access**. Ask someone who administers the repository to give you the admin role on GitHub, or to connect it themselves.

If a repository is **missing** from the list, the app can’t see it. [Select it on GitHub](github-app.md#add-or-remove-repositories-later) first, then choose **Load repositories from GitHub** in Syncro.

## Too many repositories

“This installation has too many repositories to list at once.”

Syncro can list up to 1,000 repositories of one installation. On GitHub, open the app’s settings, choose **Only select repositories** and pick the ones you need.
