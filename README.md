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

Syncro sends GitHub notifications to Discord: it posts the pushes and pull requests of the repositories you choose to the channels you choose, and keeps a record of every one for 30 days. It is free, open source and runs on AWS without a server.

**[Website](https://syncro.pratikdev.me)** · **[Quick start](https://syncro.pratikdev.me/docs/quick-start)** · **[Documentation](https://syncro.pratikdev.me/docs)**

> New sign-ups can be closed at times. If Syncro tells you so, please try again later.

## What it does

- **Posts what matters.** Pushes to the branch you watch, and pull requests into it when they are opened, merged, closed or reopened. Reviews, labels and other events are left out.
- **Shows the change.** Commit messages, changed files and line counts, with links to GitHub.
- **Keeps a record.** The Activity page lists each push and pull request, with the reason when nothing was sent.
- **Survives outages.** Short Discord failures are retried at once. Whatever still fails is sent again later, for up to about 21 hours.
- **Does not repeat itself.** Each GitHub delivery is claimed once in the database. A duplicate is possible in one rare case: Discord accepts a message but its reply never arrives.
- **Needs no bot.** It posts through a Discord webhook and only reads from GitHub.

Slack and Telegram are planned.

## Security

- **Signed webhooks only.** Every request is checked against GitHub's HMAC-SHA256 signature in constant time.
- **Secrets stay in SSM Parameter Store.** The GitHub App key, the webhook secret and every Discord webhook URL are encrypted there. The database holds only a reference, and no secret passes through CI, CloudFormation or the Lambda environment.
- **Webhook URLs are write-only.** The dashboard never shows a saved URL again.
- **Workspaces are separate.** A repository can notify only a destination of its own workspace, and is added only after GitHub confirms that the user administers it.
- **Ownership is checked again.** Organization access is verified every day, and notifications stop when the person who connected it is no longer an administrator.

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
2. claims the delivery with a conditional write, so that a second copy goes no further;
3. finds the workspace, repository and destination, and ignores repositories that nobody registered;
4. fetches line counts and changed files from GitHub, or continues without them if GitHub is slow;
5. posts to Discord and records the result.

Two scheduled jobs support it: one asks GitHub every 10 minutes to resend webhooks that failed, the other checks organization access every day. The dashboard has [an API of its own](#dashboard-api).

Nothing runs while nothing happens, so little traffic costs close to nothing. It is not guaranteed to be free: AWS bills requests once an account's free credits are used up. Alarms [switch the public APIs off](docs/operations.md#request-floods) during a flood.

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

`web/` builds the public pages and the dashboard. `/` is the landing page (`web/src/home/`), `/docs` is the documentation (`web/src/docs/`), and `/privacy` and `/terms` are the legal pages (`web/src/site/`). All of them are rendered to HTML at build time so that their text needs no JavaScript. The addresses of the dashboard, listed in `web/src/paths.ts`, are answered by one page, `app.html`. Any other address is "not found". A visitor with a session is sent from `/` to `/app`.

The documentation is written in Markdown, one file per page, in `web/docs/`, and `web/src/docs/menu.ts` holds the menu. The development server shows every page at `http://localhost:5173/docs`. A page with `draft: true` in its first lines is left out of the production build, and a link to a page or heading that does not exist fails it.

The quickest way to see the dashboard needs no accounts and no API: set `VITE_FIXTURES=true` in `web/.env.local`, run `npm --prefix web run dev` and open `http://localhost:5173/app`. It then uses sample data and a signed-in test user. This mode exists only in development builds.

### Dashboard with the real API

The local runner (`npm run dev:dashboard`) serves the real dashboard API on `http://127.0.0.1:8787` against DynamoDB Local. It never touches AWS: it refuses non-local DynamoDB endpoints, replaces AWS credentials with inert values and keeps destination webhook URLs in memory. Use a Logto development tenant and a development GitHub App, never production ones.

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

The CDK stack creates the dashboard API, an HTTP API with its own Lambda (`syncro-dashboard-api`), only when `DASHBOARD_ENABLED=true`.

- **Routes:** the route table in `src/contracts/routes.ts` is the single source of truth (profile and workspace creation, GitHub App installation and repository listing, repositories, Discord destinations, delivery history). Anything else answers 404.
- **Authentication:** every request carries the ID token that Logto issued to the web app (`Authorization: Bearer <token>`). The API accepts it only from its own Logto tenant and application. Workspace routes require membership of the workspace in the path; write routes require the owner role.
- **Responses:** success is `200` with a JSON body. Errors are `{ "error": "<code>" }`, with codes and statuses defined in `src/contracts/errors.ts`; `invalid_request` adds the invalid field paths, and `429 rate_limited` carries `Retry-After`.
- **Safeguards:** request bodies are limited to 16 KB, writes have per-user rate limits, and each workspace may have up to 25 active repositories, 10 active destinations and 20 saved ones.
- **Webhook URLs are write-only:** they are stored in SSM Parameter Store and only ever returned in masked form.
- **Saving a webhook URL:** the API first asks Discord whether the webhook exists, and refuses one that does not. It then gives a webhook without a picture the Syncro name and logo, unless the request sets `keepAppearance`, and posts one welcome message in the channel. If Discord cannot be reached, the URL is saved all the same.

The web app imports only `src/contracts` from the backend; CI enforces this with a lint rule and also scans the production bundle for anything resembling a secret.

## Running your own

You need an AWS account and a GitHub App with these permissions, subscribed to **Push** and **Pull request** events:

| Permission | Access | Used for |
|---|---|---|
| Contents | Read | Commit details |
| Pull requests | Read | Pull request events |
| Metadata | Read | Repository names and access |
| Organization members | Read | Checking who administers an organization |

Repositories are added through the dashboard, so a deployment is useful only with `DASHBOARD_ENABLED=true` and a [Logto](https://logto.io) tenant for sign-in. The settings for this deployment are in `.github/workflows/deploy.yml`; replace them with your own.

[Operating Syncro](docs/operations.md) covers secrets, access for deployments, alarms, failed webhooks, abuse and deleting a customer's data.

## Security reports

Found a weakness? Please report it privately, as described in the [security policy](SECURITY.md).

## License

Copyright (C) 2026 Pratik Mahajan. Syncro is licensed under the [GNU Affero General Public License, version 3](LICENSE) (`AGPL-3.0-only`): you may use, change and share it, but if you offer a changed version to others, including over a network, you must give its users the source code under the same license.
