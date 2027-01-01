<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/syncro-banner.jpg"/>
    <img src="assets/syncro-banner.webp" alt="Syncro: every GitHub push and pull request, posted to your Discord." width="100%"/>
  </picture>
</p>

<p align="center">
  <a href="https://github.com/BuggyPratiK/Syncro/actions/workflows/ci.yml"><img src="https://github.com/BuggyPratiK/Syncro/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"/></a>
  <a href="https://github.com/BuggyPratiK/Syncro/actions/workflows/deploy.yml"><img src="https://github.com/BuggyPratiK/Syncro/actions/workflows/deploy.yml/badge.svg?branch=main" alt="Deploy status"/></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-AGPL--3.0-blue.svg" alt="License: AGPL-3.0"/></a>
</p>

# Syncro: GitHub notifications in Discord

Syncro posts GitHub pushes and pull requests to Discord. You choose the repositories and the channel each one posts to, and Syncro keeps a record of every delivery for 30 days. It's free and open source, and it runs on AWS Lambda.

**[Website](https://syncro.pratikdev.me)** · **[Quick start](https://syncro.pratikdev.me/docs/quick-start)** · **[Documentation](https://syncro.pratikdev.me/docs)**

> New sign-ups are sometimes closed. If Syncro tells you that, please try again later.

## What it does

For each repository you pick one branch to watch. Syncro posts the pushes to that branch, and the pull requests into it when they're opened, merged, closed or reopened. Reviews, labels and other events are left out.

A message shows who did it, the commit messages, the changed files and the line counts, with links to GitHub. Your server doesn't need a bot for this, because Syncro posts through a Discord webhook, and on GitHub it can only read.

Every repository can have its own channel, or several can share one. The Activity page lists what was posted over the last 30 days, and when a message couldn't be sent, it shows the reason.

If Discord is down for a moment, Syncro tries again right away. Anything that still fails is sent again later, with longer waits in between, for up to about 21 hours. A delivery that GitHub sends twice is only posted once. You can still get a duplicate in one rare case, when Discord accepts a message but its reply never reaches Syncro.

Slack and Telegram are planned.

## Why I built it

My final-year project team has a Discord server where we talk, share our status and hold meetings, and I wanted our GitHub activity to show up there as well. If someone pushes at night and it gets merged, a teammate who is changing the same file in their own branch has no idea that it's different now.

GitHub can send emails for this, but I've unsubscribed from those (and from the ones Copilot and Vercel send), because more important mail gets buried under them. On Discord, each project can have its own channel, so you follow the one you're working on and mute the rest.

I also wanted to learn how a notification service works behind the scenes. The plan was to support Discord, Slack and Telegram from the start, until I saw how big that gets, so I'm building it in phases. Discord came first because it's what my team uses.

## Security

Every webhook has to carry GitHub's HMAC-SHA256 signature, which is compared in constant time. If it doesn't match, the request is refused.

The GitHub App key, the webhook secret and all Discord webhook URLs are stored encrypted in SSM Parameter Store. The database only has a reference to each URL, and none of these secrets pass through CI, CloudFormation or the Lambda environment. Once you've saved a webhook URL, the dashboard never shows it again.

Workspaces are kept apart: a repository can only post to a destination in its own workspace, and you can only add one after GitHub confirms that you administer it. For organizations, Syncro repeats that check every day and stops the notifications if the person who connected it is no longer an administrator.

## How it works

```mermaid
flowchart LR
    GH["GitHub App"] -->|"push, pull request"| API["API Gateway"]
    API --> FN["Webhook handler<br/>(Lambda)"]
    FN -->|"message"| DC["Discord channel"]
    FN <-->|"claim, history"| DB[("DynamoDB")]
    FN <-->|"line counts, files"| REST["GitHub API"]
    FN <-->|"secrets"| SSM["SSM Parameter Store"]
```

For each webhook, the handler:

1. checks the signature, and stops if it is wrong;
2. claims the delivery with a conditional write, so a second copy of it is dropped;
3. finds the workspace, repository and destination, and ignores repositories that nobody registered;
4. fetches line counts and changed files from GitHub, or continues without them if GitHub is slow;
5. posts to Discord and records the result.

Two scheduled jobs run next to it. One asks GitHub every 10 minutes to resend the webhooks that failed, and the other checks organization access once a day. The dashboard has [an API of its own](#dashboard-api).

There's no server that has to stay on, so a deployment with little traffic costs close to nothing. That isn't a guarantee, because AWS bills every request once an account's free credits are used up. If somebody floods the public APIs, alarms [switch them off](docs/operations.md#request-floods).

<details>
<summary><strong>Database keys</strong> (one DynamoDB table)</summary>

| Entity | PK | SK | Key Attributes |
|---|---|---|---|
| **User Profile** | `USER#<user_id>` | `PROFILE` | `bootstrap_workspace_id`, `status` |
| **Workspace** | `WS#<workspace_id>` | `META` | `status`, `github_user_id`, `installation_count`, `active_repo_count`, `active_destination_count`, `destination_count` |
| **Membership** | `WS#<workspace_id>` / `USER#<user_id>` | `MEMBER#<user_id>` / `MEMBERSHIP#<workspace_id>` | `role`, `status` |
| **GitHub Account Link** | `GHUSER#<github_user_id>` | `LINK` | `workspace_id` |
| **Installation** | `INSTALLATION#<installation_id>` | `META` | `workspace_id`, `account_type`, `status` (`active` \| `paused` \| `deleted`), `GSI1PK=WS#<ws>#INSTALLATION` |
| **Repository** | `REPO#<github_repo_id>` | `CONFIG` | `workspace_id`, `installation_id`, `discord_destination_id`, `watched_branch`, `is_active`, `GSI1PK=WS#<ws>#REPO` |
| **Discord Destination** | `WS#<workspace_id>` | `DEST#<destination_id>` | `display_name`, `status` (`pending_secret` \| `active` \| `inactive`), `inactive_reason`, `secret_ref {name, version}` *(SSM reference; the URL is never stored in DynamoDB)*, `webhook_id` |
| **Delivery** | `DELIVERY#<delivery_id>` | `DELIVERY#<delivery_id>` | `status` (`processing` \| `processed` \| `failed` \| `ignored`), `lease_expires_at`, `ttl` (30 days); once processed: `workspace_id`, `summary`, `error_message` when nothing was sent, `GSI1PK=WS#<ws>#DELIVERY` |
| **Commit Record** | `REPO#<github_repo_id>` | `COMMIT#<delivery_id>#<sha>` | `workspace_id`, `short_sha`, `message`, `additions`, `deletions`, `ttl` (30 days) |
| **Notification Log** | `REPO#<github_repo_id>` | `NOTIF#<delivery_id>#<channel>[#<dest_id>]` | `workspace_id`, `status` (`pending` \| `sent` \| `failed`), `retry_count`, `error_message` (masked), `ttl` (30 days) |

</details>

## Built with

| Part | Tools |
|---|---|
| Backend | Node.js 24, TypeScript, AWS Lambda, API Gateway, DynamoDB, SSM Parameter Store, Zod |
| Infrastructure | AWS CDK, GitHub Actions |
| Web app | React, Vite, Tailwind CSS, TanStack Query, Logto for sign-in |
| Tests | Jest, DynamoDB Local, Vitest |

| Folder | Contents |
|---|---|
| `src/` | Webhook handler, scheduled jobs and dashboard API |
| `src/contracts/` | API contract shared with the web app: routes, limits, error codes |
| `infra/` | AWS resources |
| `web/` | Landing page, documentation and dashboard |
| `scripts/` | Operator tool, signup switch and local dashboard API |
| `tests/` | Backend tests |

## Development

You need Node.js 24, and Docker for the database tests and the local dashboard API.

```bash
git clone https://github.com/BuggyPratiK/Syncro.git
cd Syncro
npm ci
npm --prefix web ci
```

### Checks

```bash
# Backend
npm run lint
npm run type-check
npm test

# Database suite (keep local:dynamo running in another terminal)
npm run local:dynamo
npm run test:ddb

# Web app
npm --prefix web run lint
npm --prefix web run type-check
npm --prefix web test
npm --prefix web run build
```

### Web app

`web/` builds the public pages and the dashboard. `/` is the landing page (`web/src/home/`), `/docs` is the documentation (`web/src/docs/`), and `/privacy` and `/terms` are the legal pages (`web/src/site/`). They're all rendered to HTML at build time, so you can read them without JavaScript. The dashboard is a single page, `app.html`, which answers every address listed in `web/src/paths.ts`; any other address is "not found". If you already have a session, `/` sends you on to `/app`.

The documentation is written in Markdown, with one file per page in `web/docs/` and the menu in `web/src/docs/menu.ts`. The development server shows every page at `http://localhost:5173/docs`. To keep a page out of the production build, put `draft: true` in its first lines. The build fails if a link points to a page or heading that doesn't exist.

If you just want to look at the dashboard, you don't need any accounts or an API. Set `VITE_FIXTURES=true` in `web/.env.local`, run `npm --prefix web run dev` and open `http://localhost:5173/app`. You'll be signed in as a test user with sample data. This only works in development builds.

### Dashboard with the real API

The local runner (`npm run dev:dashboard`) serves the real dashboard API on `http://127.0.0.1:8787` against DynamoDB Local. It can't reach your AWS account, because it refuses any DynamoDB endpoint that isn't local, replaces the AWS credentials with dummy values and keeps webhook URLs in memory. Use a development tenant in Logto and a development GitHub App for it, never the production ones.

```bash
# Terminal 1: DynamoDB Local
npm run local:dynamo

# Terminal 2: dashboard API (CORS origin http://localhost:5173 by default)
export LOGTO_ISSUER=... LOGTO_JWKS_URI=... LOGTO_SPA_CLIENT_ID=...
export GITHUB_APP_ID=... GITHUB_APP_CLIENT_ID=... GITHUB_APP_SLUG=...
export DEV_GITHUB_OAUTH_CLIENT_SECRET=...   # needed only for GitHub claim and repository listing
npm run dev:dashboard -- --open-signups     # --open-signups sets signup mode to open on the local table

# Terminal 3: web app on http://localhost:5173 (dashboard at /app)
cp web/.env.example web/.env.local          # fill in the public Logto development values
npm --prefix web ci
npm --prefix web run dev
```

### Dashboard API

The dashboard has its own HTTP API and Lambda (`syncro-dashboard-api`). The CDK stack only creates them when `DASHBOARD_ENABLED=true`.

- **Routes:** they're all defined in `src/contracts/routes.ts` (profile and workspace creation, GitHub App installation and repository listing, repositories, Discord destinations, delivery history). Anything else answers 404.
- **Authentication:** every request carries the ID token that Logto issued to the web app (`Authorization: Bearer <token>`). The API only accepts tokens from its own Logto tenant and application. To use a workspace route you have to be a member of that workspace, and to change something you have to be its owner.
- **Responses:** success is `200` with a JSON body. Errors are `{ "error": "<code>" }`, with codes and statuses defined in `src/contracts/errors.ts`; `invalid_request` adds the invalid field paths, and `429 rate_limited` carries `Retry-After`.
- **Safeguards:** request bodies are limited to 16 KB, writes have per-user rate limits, and each workspace may have up to 25 active repositories, 10 active destinations and 20 saved ones.
- **Webhook URLs:** they're stored in SSM Parameter Store, and the API only ever returns them masked.
- **Saving a webhook URL:** the API first asks Discord whether the webhook exists, and refuses the URL if it doesn't. If the webhook has no picture, it gets the Syncro name and logo, unless the request sets `keepAppearance`. Then one welcome message is posted in the channel. When Discord can't be reached, the URL is still saved.

The only backend code the web app may import is `src/contracts`. A lint rule in CI makes sure of that, and CI also scans the production bundle for anything that looks like a secret.

## Running your own

You need an AWS account and a GitHub App with these permissions, subscribed to **Push** and **Pull request** events:

| Permission | Access | Used for |
|---|---|---|
| Contents | Read | Commit details |
| Pull requests | Read | Pull request events |
| Metadata | Read | Repository names and access |
| Organization members | Read | Checking who administers an organization |

You add repositories in the dashboard, so you also need `DASHBOARD_ENABLED=true` and a [Logto](https://logto.io) tenant for sign-in. The settings in `.github/workflows/deploy.yml` are the ones for my deployment, so replace them with your own.

[Operating Syncro](docs/operations.md) explains how to set up the secrets and deploy access, and what to do about alarms, failed webhooks, abuse and requests to delete data.

## Security reports

If you find a security problem, please report it privately, as described in the [security policy](SECURITY.md).

## License

Copyright (C) 2026 Pratik Mahajan. Syncro is licensed under the [GNU Affero General Public License, version 3](LICENSE) (`AGPL-3.0-only`): you may use, change and share it, but if you offer a changed version to others, including over a network, you must give its users the source code under the same license.
