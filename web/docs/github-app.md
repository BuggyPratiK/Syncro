---
title: Install the GitHub app
description: Install the app on your account or organization, and pick the repositories it may read.
updated: 2027-01-01
---

GitHub tells Syncro about your pushes and pull requests through an app called **Syncro Relay**. You install it once on each account or organization, and you decide which repositories it can see.

## What the app can see

The app can read the repositories you select and nothing else, and it can’t change anything in them. GitHub shows you the full list of permissions before you install it, and [Access, privacy and security](access.md#github) explains what each one is for.

## On your own account

1. In Syncro, choose **Connect GitHub** (step 01 of the setup).
2. If GitHub asks where to install the app, choose your own account.
3. Choose **Only select repositories** and pick the ones you want. **All repositories** works too, and then includes the ones you create later.
4. Confirm. GitHub sends you back to Syncro, where you’ll see the list of repositories.

> [!NOTE]
> Always start from Syncro and not from the app’s page on GitHub, because otherwise Syncro can’t tell that the installation is yours.

## On an organization

The steps are the same, except that you choose the organization in step 2. You have to be an **owner** of the organization. Being the admin of one repository isn’t enough, because Syncro also asks for read access to the list of members, which it uses to check who may connect the organization.

If you aren’t an owner, GitHub offers to send a request to the owners. That doesn’t help with Syncro, because the app would then be installed without being connected to your workspace. Ask an owner to connect the organization from their own Syncro account instead.

Once a day, Syncro checks that the person who connected an organization is still an owner. If they aren’t, notifications for its repositories stop until that person is an owner again.

## Add or remove repositories later

You decide on GitHub which repositories Syncro can **see**:

1. On GitHub, click your picture and open **Settings**, **Applications**, **Installed GitHub Apps**. For an organization, open the organization’s **Settings**, then **GitHub Apps**.
2. Choose **Configure** next to **Syncro Relay**.

   ![The Installed GitHub Apps list on GitHub, with the Configure button next to Syncro Relay marked.](../public/docs-images/github-installed-apps.webp)

3. Change the selection under **Repository access** and save.

   ![Repository access on GitHub: Only select repositories is chosen, with one repository in the list. The Save button is below it.](../public/docs-images/github-repository-access.webp)

Which of them **post to Discord** is up to you in Syncro. After you select a new one on GitHub, [add it in Syncro](repositories.md#add-repositories) too.

## Connect a second account

1. In Syncro, open [Repositories](/repositories) and choose **Add repositories**.
2. Choose **Connect another account** and pick the organization on GitHub.

A workspace can have 3 installations. They all have to belong to the same GitHub user, which means you can add the organizations this user owns, but not the personal account of somebody else.
