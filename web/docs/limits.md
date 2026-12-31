---
title: Limits
description: How much one workspace can use, and what happens at each limit.
updated: 2026-12-31
---

Syncro is free, and everyone shares the same servers. These limits keep it working for all.

## Limits of a workspace

| What | Limit |
|---|---|
| Active repositories | 25 |
| Active destinations | 10 |
| Saved destinations, including inactive ones | 20 |
| GitHub accounts and organizations | 3 |
| Branches per repository | 1 |
| Destinations per repository | 1 |
| Events per minute | 60 |
| Changes you can make per minute | 30 |
| GitHub actions per minute, such as loading the repository list | 10 |
| Days that Activity goes back | 30 |
| Size of one event from GitHub | about 6 MB |

## Limits of a message

| What | Limit |
|---|---|
| Commits listed | 5 |
| Files listed | 6 |
| Commits with line counts | 5 |
| Characters of a pull request’s description | 200 |

If there is more, the message says so and links to GitHub. Very long names and titles are shortened, because Discord refuses messages that are too long.

## What happens at a limit

- **Repositories:** pause one you don’t need. Paused repositories don’t count.
- **Active destinations:** deactivate one. Several repositories can also share a destination.
- **Saved destinations:** [use an old entry for the new channel](destinations.md#deactivate-and-reactivate).
- **GitHub accounts and organizations:** uninstall the app from one you no longer need.
- **Events per minute:** nothing is lost. The rest are [sent later](retries.md#later).
- **Size of an event:** a larger one can’t be received, so it is not posted and not listed in Activity. Normal pushes and pull requests are far smaller.
- **Changes per minute:** Syncro asks you to wait and says for how long.

If you need more for a real project, [write to us](mailto:syncro-relay-support@googlegroups.com) and say what for. Please don’t open several accounts to get around a limit. That is against the [fair use rules](fair-use.md#what-is-not).
