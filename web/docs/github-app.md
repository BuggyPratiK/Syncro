---
title: Install the GitHub app
description: Install the app on your account or organization, and pick the repositories it may read.
updated: 2026-12-26
---

Syncro learns about pushes and pull requests through a GitHub app called **Syncro Relay**. You install it once per account or organization and decide which repositories it can see.

## What the app can see

Only the repositories you select, and it can only read. GitHub shows you the full list of permissions before you install. [Access, privacy and security](access.md#github) says what each one is for.

## On your own account

1. In Syncro, choose **Connect GitHub**. During setup it is step 01.
2. If GitHub asks where to install the app, choose your own account.
3. Choose **Only select repositories** and pick the ones you want. **All repositories** works too, and then includes the ones you create later.
4. Confirm. GitHub returns you to Syncro, which shows the list of repositories.

> [!NOTE]
> Start from Syncro, not from the app’s page on GitHub. Only then does Syncro know that the installation is yours.

## On an organization

The steps are the same, but you choose the organization in step 2. You must be an **owner** of the organization. Being the admin of one repository is not enough, because Syncro also asks for read access to the list of members. It uses that to check who may connect the organization.

If you are not an owner, GitHub offers to send a request to the owners. This does not help with Syncro: the app would be installed, but not connected to your workspace. Ask an owner to connect the organization from their own Syncro account instead.

Syncro checks once a day that the person who connected an organization is still an owner. If not, notifications for its repositories stop. They start again by themselves once that person is an owner again.

## Add or remove repositories later

Which repositories Syncro can **see** is decided on GitHub:

1. On GitHub, click your picture and open **Settings**, **Applications**, **Installed GitHub Apps**. For an organization, open the organization’s **Settings**, then **GitHub Apps**.
2. Choose **Configure** next to **Syncro Relay**.

   ![The Installed GitHub Apps list on GitHub, with the Configure button next to Syncro Relay marked.](../public/docs-images/github-installed-apps.webp)

3. Change the selection under **Repository access** and save.

   ![Repository access on GitHub: Only select repositories is chosen, with one repository in the list. The Save button is below it.](../public/docs-images/github-repository-access.webp)

Which of them **post to Discord** is decided in Syncro. After you add one on GitHub, [add it in Syncro](repositories.md#add-repositories) too.

## Connect a second account

1. In Syncro, open [Repositories](/repositories) and choose **Add repositories**.
2. Choose **Connect another account** and pick the organization on GitHub.

A workspace can have 3 installations. It belongs to one GitHub user, so you can add organizations that this user owns, but not the personal account of a different GitHub user.
