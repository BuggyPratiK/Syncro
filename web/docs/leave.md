---
title: Pause, disconnect or delete
description: Four ways to stop Syncro, from pausing one repository to deleting your account.
updated: 2027-01-01
---

| You want to | Do this | Can it be undone? |
|---|---|---|
| Stop one repository for a while | [Pause it](#pause-a-repository) | Yes, at any time |
| Stop everything that goes to one channel | [Turn off the channel](#turn-off-a-channel) | Yes, at any time |
| Stop everything and take back access to GitHub | [Uninstall the GitHub app](#uninstall-the-github-app) | Yes, by connecting again |
| Remove your data | [Delete your account](#delete-your-account) | No |

Whatever you choose, the messages that are already in Discord stay there, because they belong to your server and Syncro can’t delete them.

## Pause a repository

Open [Repositories](/repositories), choose **Edit**, set **Routing** to **Paused** and save. Syncro keeps the branch and channel for when you resume.

## Turn off a channel

Open [Destinations](/destinations) and choose **Deactivate**. Every repository that uses this channel then stops sending. You can also delete the webhook in Discord, and Syncro turns the destination off by itself the next time it tries to post there.

## Uninstall the GitHub app

1. On GitHub, click your picture and open **Settings**, **Applications**, **Installed GitHub Apps**. For an organization, open the organization’s **Settings**, then **GitHub Apps**.
2. Choose **Configure** next to **Syncro Relay**.
3. Scroll down and choose **Uninstall**.

GitHub then stops sending events to Syncro. Your settings and the last 30 days of activity are kept, and if you want to come back, you can [connect GitHub again](github-app.md#on-your-own-account).

## Delete your account

There’s no button for this yet, so please [write to us](mailto:syncro-relay-support@googlegroups.com). If you can, use the address you sign in with, because that shows us the account is yours. You’ll get an answer within 30 days.

We then delete your workspace, repositories, destinations with their webhook URLs, your activity and your sign-in, and this can’t be undone. Technical logs expire by themselves after 30 days. There’s one exception for suspended accounts, which you can read about in the [privacy notice](/privacy).

Please uninstall the GitHub app as well, because only you can do that. We also recommend deleting the webhooks in Discord.
