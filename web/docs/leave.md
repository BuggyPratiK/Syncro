---
title: Pause, disconnect or delete
description: Four ways to stop Syncro, from pausing one repository to deleting your account.
updated: 2026-12-26
---

| You want to | Do this | Can it be undone? |
|---|---|---|
| Stop one repository for a while | [Pause it](#pause-a-repository) | Yes, at any time |
| Stop everything that goes to one channel | [Turn off the channel](#turn-off-a-channel) | Yes, at any time |
| Stop everything and take back access to GitHub | [Uninstall the GitHub app](#uninstall-the-github-app) | Yes, by connecting again |
| Remove your data | [Delete your account](#delete-your-account) | No |

Messages already in Discord stay there in every case. They belong to your server, and Syncro can’t delete them.

## Pause a repository

Open [Repositories](/repositories), choose **Edit**, set **Routing** to **Paused** and save. The branch and channel are kept.

## Turn off a channel

Open [Destinations](/destinations) and choose **Deactivate**. Every repository that uses this channel stops sending. You can also delete the webhook in Discord. Syncro then turns the destination off by itself.

## Uninstall the GitHub app

1. On GitHub, click your picture and open **Settings**, **Applications**, **Installed GitHub Apps**. For an organization, open the organization’s **Settings**, then **GitHub Apps**.
2. Choose **Configure** next to **Syncro Relay**.
3. Scroll down and choose **Uninstall**.

GitHub stops sending events to Syncro. Your settings and the last 30 days of activity are kept, so that you can come back. [Connect GitHub again](github-app.md#on-your-own-account) to continue.

## Delete your account

Syncro has no button for this yet. [Write to us](mailto:syncro-relay-support@googlegroups.com), if possible from the address you sign in with, so that it is clear the account is yours. You get an answer within 30 days.

These are deleted: your workspace, repositories, destinations with their webhook URLs, your activity and your sign-in. This can’t be undone. Technical logs expire by themselves after 30 days. The [privacy notice](/privacy) names the one exception, for suspended accounts.

Uninstall the GitHub app as well. Only you can do that. We also recommend deleting the webhooks in Discord.
