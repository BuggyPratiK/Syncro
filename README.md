<p align="center">
  <img src="assets/syncro-banner.png" alt="Syncro Wordmark" width="600"/>
</p>

<p align="center">
  <strong>A Serverless GitHub Automation Bot</strong> that monitors repository commits, pushes & pull requests and broadcasts rich, real-time update notifications to contributor channels (Discord), built on a <strong>pay-per-use AWS serverless architecture</strong>.
</p>

<p align="center">
  <a href="https://github.com/BuggyPratiK/Syncro/actions"><img src="https://github.com/BuggyPratiK/Syncro/actions/workflows/deploy.yml/badge.svg" alt="Deploy Status"/></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-6.0-blue?logo=typescript" alt="TypeScript"/></a>
  <a href="https://aws.amazon.com/"><img src="https://img.shields.io/badge/AWS-Serverless-orange?logo=amazon-aws" alt="AWS Serverless"/></a>
  <a href="https://aws.amazon.com/dynamodb/"><img src="https://img.shields.io/badge/Amazon-DynamoDB-4053D6?logo=amazon-dynamodb" alt="DynamoDB"/></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-AGPL--3.0-blue.svg" alt="License: AGPL-3.0"/></a>
</p>

---

## Architecture

Syncro runs entirely on serverless AWS services:

```mermaid
flowchart TD
    subgraph GitHub["GitHub"]
        GH_REPO["Monitored Repository"]
        OCTOKIT["GitHub REST API"]
    end

    subgraph AWS["AWS Serverless Architecture"]
        APIGW["Amazon API Gateway<br/>/v1/webhooks/github"]
        LAMBDA["AWS Lambda<br/>Node.js 24 + TypeScript"]
        DDB[("Amazon DynamoDB<br/>Single-Table Design")]

        subgraph Execution["Pipeline Flow"]
            SEC["1. HMAC-SHA256 Security Check<br/>timingSafeEqual"]
            DEDUP["2. Atomic Deduplication Lock<br/>attribute_not_exists(PK)"]
            ROUTER{"3. Event Router"}
            ENRICH["4a. Push Handler<br/>Fetch commit diff stats"]
            PR_FILTER["4b. PR Handler<br/>Lifecycle filter: opened / closed / reopened"]
            DISPATCH["5. Dispatch Engine<br/>Workspace destination resolution"]
        end
    end

    subgraph Destination["Notifications"]
        DISCORD["Discord Webhook Channel<br/>Push & PR Rich Embeds"]
    end

    GH_REPO -->|"Webhook (Push / PR)"| APIGW
    APIGW --> LAMBDA
    LAMBDA --> SEC
    SEC --> DEDUP
    DEDUP <-->|"Atomic Lock & TTL"| DDB
    DEDUP --> ROUTER
    ROUTER -->|"push (main)"| ENRICH
    ROUTER -->|"pull_request"| PR_FILTER
    ENRICH <-->|"Enrich commits"| OCTOKIT
    ENRICH -.->|"Save commit history"| DDB
    ENRICH --> DISPATCH
    PR_FILTER --> DISPATCH
    DISPATCH -.->|"Log notification"| DDB
    DISPATCH -->|"Rate-limited delivery"| DISCORD
```

---

## Key Architectural Features

- **Low Running Cost**: No servers run while nothing happens; AWS bills per request and for what is stored. With little traffic that is close to nothing, but it is not guaranteed to be free: API Gateway and DynamoDB requests are billed once an account's free credits are used up. [Request floods](#request-floods) explains how the bill is kept in check.
- **High-Signal Push & PR Lifecycle Tracking**: Real-time rich embeds for commits and Pull Request events (`opened`, `reopened`, `closed/merged`) with dynamic base-branch contributor sync commands (`git pull origin <branch>`), diff statistics, and direct review links. Noisy events (synchronize, labels) are filtered to prevent channel spam.
- **Multi-Tenant Workspaces**: Each repository belongs to a workspace and notifies only that workspace's Discord destination. A delivery for a repository that is not workspace-owned is ignored; nothing falls back to a global URL.
- **Secrets in SSM Parameter Store**: The GitHub App private key, the webhook secret and every Discord webhook URL are SSM `SecureString` parameters (AWS-managed `aws/ssm` key). DynamoDB stores only a reference; no secret passes through CI, CloudFormation or the Lambda environment.
- **Atomic Idempotency & Deduplication**: Prevents duplicate notifications during GitHub webhook retries and concurrent deliveries: a conditional DynamoDB write lets one run claim each delivery, and a message recorded as sent is not sent again. A duplicate is still possible in one rare case, when Discord accepts a message but its reply never arrives.
- **Single-Table Design**: All entities (workspaces, memberships, installations, repositories, destinations, deliveries, commits, notifications) live in a single DynamoDB table with composite partition and sort keys (`PK` / `SK`).
- **Cryptographic Security**: Every incoming payload is validated using HMAC-SHA256 signatures with constant-time equality comparisons (`crypto.timingSafeEqual`) to prevent timing attack vulnerabilities.
- **Resilient Delivery**: Short Discord failures and rate limits are retried at once, respecting `Retry-After`. Deliveries that still fail are [sent again later](#failed-webhooks), for up to about 21 hours.
- **Infrastructure as Code (IaC)**: Fully defined and reproducible using **AWS CDK (TypeScript)**. Production deploys run only through the GitHub Actions Deploy workflow (see [Deploy to AWS](#3-deploy-to-aws)).
- **Comprehensive Test Suite & E2E Layer**: Unit and integration tests (including an end-to-end pipeline test) plus a DynamoDB Local suite that exercises the real conditional writes, transactions and concurrency guarantees.

---

## DynamoDB Single-Table Schema

| Entity | PK | SK | Key Attributes |
|---|---|---|---|
| **User Profile** | `USER#<user_id>` | `PROFILE` | `bootstrap_workspace_id`, `status` |
| **Workspace** | `WS#<workspace_id>` | `META` | `status`, `github_user_id`, `installation_count`, `active_repo_count`, `active_destination_count`, `destination_count` |
| **Membership** | `WS#<workspace_id>` / `USER#<user_id>` | `MEMBER#<user_id>` / `MEMBERSHIP#<workspace_id>` | `role`, `status` |
| **GitHub Account Link** | `GHUSER#<github_user_id>` | `LINK` | `workspace_id` |
| **Installation** | `INSTALLATION#<installation_id>` | `META` | `workspace_id`, `account_type`, `status` (`active` \| `paused` \| `deleted`), `GSI1PK=WS#<ws>#INSTALLATION` |
| **Repository** | `REPO#<github_repo_id>` | `CONFIG` | `workspace_id`, `installation_id`, `discord_destination_id`, `watched_branch`, `is_active`, `GSI1PK=WS#<ws>#REPO` |
| **Discord Destination** | `WS#<workspace_id>` | `DEST#<destination_id>` | `display_name`, `status` (`pending_secret` \| `active` \| `inactive`), `inactive_reason`, `secret_ref {name, version}` *(SSM reference; the URL is never stored in DynamoDB)*, `webhook_id` |
| **Delivery** | `DELIVERY#<delivery_id>` | `DELIVERY#<delivery_id>` | `status` (`processing` \| `processed` \| `failed` \| `ignored`), `lease_expires_at`, `ttl` (30 days); once processed: `workspace_id`, `summary`, `GSI1PK=WS#<ws>#DELIVERY` |
| **Commit Record** | `REPO#<github_repo_id>` | `COMMIT#<delivery_id>#<sha>` | `workspace_id`, `short_sha`, `message`, `additions`, `deletions`, `ttl` (30 days) |
| **Notification Log** | `REPO#<github_repo_id>` | `NOTIF#<delivery_id>#<channel>[#<dest_id>]` | `workspace_id`, `status` (`pending` \| `sent` \| `failed`), `retry_count`, `error_message` (masked), `ttl` (30 days) |

---

## Workspaces, Destinations and Secrets

Repositories, GitHub App installations and Discord destinations belong to a workspace. A repository is registered from a verified GitHub listing (the user must administer the repository), and notifies only a destination of its own workspace. Each destination's webhook URL is stored in SSM Parameter Store under a name derived from the workspace and destination IDs; DynamoDB keeps only a reference to it.

---

## Getting Started

### Prerequisites

- Node.js 24 & npm
- Docker (for the DynamoDB Local test suite)
- AWS CLI configured with active credentials
- A GitHub App created with the repository permissions **Contents (Read)**, **Pull requests (Read)** & **Metadata (Read)** and the organization permission **Members (Read)**, which is needed to check who administers an organization (subscribed to **Push** and **Pull request** webhook events)
- A Discord Webhook URL for your target channel

### 1. Installation

```bash
git clone https://github.com/BuggyPratiK/Syncro.git
cd Syncro
npm install
```

### 2. Configure Secrets and Settings

Secrets are never stored in the repository, the workflow or the Lambda environment. Create them once in AWS SSM Parameter Store (standard tier, `SecureString`, default `aws/ssm` key) in the deployment region:

| Parameter | Value |
|---|---|
| `/syncro/prod/sender/github-app-private-key` | The GitHub App private key (PEM) |
| `/syncro/prod/sender/github-webhook-secret` | The GitHub App webhook secret |

Set these **non-secret** variables on the GitHub Actions `production` environment:

| Variable | Purpose |
|---|---|
| `GH_APP_ID` | The GitHub App's numeric ID |
| `SECRETS_EPOCH` | Any value; change it to make running Lambda containers re-read secrets after a rotation |
| `TENANT_CUTOVER_READY` | Must be `confirmed` before the Deploy workflow will run (see below) |

### 3. Deploy to AWS

Production deploys happen **only** through the GitHub Actions **Deploy** workflow (`.github/workflows/deploy.yml`). It runs on pushes to `main`:

1. Open a pull request to `main`. The pull request must pass the `Lint, Type-Check, Test` check and be reviewed before merge.
2. Merging into `main` starts a Deploy run. The run waits for approval on the `production` environment.
3. Approve only a run whose commit is the current head of `main`.
4. After the deploy, verify the deployed commit and its result before merging anything else.

**Safeguards in the workflow:**
- **Serialized deploys.** Runs share the `syncro-production-deploy` concurrency group. A running deploy is never cancelled. At most one run is pending, and a newer run replaces an older pending one.
- **Stale-commit guard.** The run fails if its commit is no longer the head of `main`. It checks twice: before AWS credentials are configured, and again immediately before `cdk deploy`.
- **Deploy env allowlist.** Only allowlisted, non-secret values may reach `cdk deploy`; the check also runs in CI.
- **Tenant cutover gate.** Repositories that are not workspace-owned are ignored by the webhook path. The Deploy run refuses to start unless `TENANT_CUTOVER_READY` is `confirmed`, so a release can never silently stop notifications for existing repositories.

The guard is a point-in-time check, **not a lock**. `main` can still move after the last check or while `cdk deploy` runs. **Do not merge into `main` while a Deploy run is waiting, pending or running.**

**Re-running Deploy runs:**
- **Never re-run a Deploy run from before the concurrency group and the stale-commit guard were added.** A re-run executes the workflow definition from the run's original commit, so such a run has neither safeguard.
- For a failed deploy, re-run **only the newest run that has both safeguards**, and only after confirming that its commit matches the current head of `main`.

This is an operating rule. Nothing technically prevents a re-run of an older run.

**Local commands are for checks only:**

```bash
npm run lint
npm run type-check
npm test
npm run cdk:synth
npm run cdk:diff   # output can include Lambda environment values: keep it local, never paste or publish it
```

**Prohibited against production:**
- **Local deploys:** `npm run cdk:deploy` / `npx cdk deploy`.
- **`cdk destroy`** (`npm run cdk:destroy`). This is prohibited outright and is not a break-glass operation. Destroying production needs a separate disaster-recovery decision.
- **Direct AWS console or CLI changes** to Lambda, CloudFormation or DynamoDB infrastructure or configuration, except under break-glass.
- **`cdk bootstrap`** as a routine step. Bootstrapping the production account is a separately planned infrastructure operation and needs explicit approval.

**Break-glass:** a deploy or repair outside the Deploy workflow is allowed only if all of the following hold:
- the repository owner explicitly decides on it;
- merges into `main` are paused;
- no Deploy run is waiting, pending or running;
- evidence of what was done is recorded, without secret values.

> These are operating rules, not IAM enforcement. An AWS administrator can still bypass the workflow technically. A least-privilege deployment identity with OIDC is planned future hardening.

#### Request floods

AWS bills unsigned requests too, so the webhook API protects itself:

| Situation | What happens |
|---|---|
| More than 2 requests per second (bursts of 20) | API Gateway answers 429 |
| More than 60 events in one minute for one workspace | The rest fail and are [sent later](#failed-webhooks), so one busy workspace cannot hold up the others |
| One hour averaging 1 request per second or more | Alarm `syncro-webhook-api-busy` notifies the `syncro-alerts` topic |
| Three such hours in a row | Alarm `syncro-webhook-api-flood` shuts the API off and notifies the topic |

To receive the alerts, subscribe an e-mail address to the `syncro-alerts` SNS topic once in the AWS console and confirm the message AWS sends.

While the API is off, no notifications are sent and GitHub records each webhook as failed. When the flood is over and the alarm `syncro-webhook-api-flood` shows **OK** again, turn the API back on with the limits from `infra/lib/syncro-stack.ts`. Waiting for **OK** matters: the alarm acts only when it goes off anew, so before that a second flood would not be stopped.

```bash
aws apigateway update-stage --rest-api-id <api-id> --stage-name v1 --patch-operations \
  'op=replace,path=/*/*/throttling/rateLimit,value=2' \
  'op=replace,path=/*/*/throttling/burstLimit,value=20'
```

In Git Bash, set `MSYS_NO_PATHCONV=1` first so the paths are not rewritten. Webhooks that failed in the last 24 hours are then [sent again automatically](#failed-webhooks); redeliver older ones by hand.

#### Failed webhooks

GitHub does not resend a webhook that failed. The scheduled Lambda `syncro-recovery` therefore asks GitHub every 10 minutes to resend the ones that failed, up to 5 times over about 21 hours, with a growing wait in between. A message that was already sent is not sent again.

If the job itself keeps failing, alarm `syncro-recovery-failing` notifies the `syncro-alerts` topic. GitHub keeps failed webhooks for 3 days, so they can also be redelivered from the GitHub App's **Advanced** settings page.

#### Lost organization access

Ownership of a GitHub organization is checked again every day (Lambda `syncro-admin-check`). If the person who connected it is no longer an active administrator there, the installation is paused and nothing more is sent. It resumes with the first check after they become an administrator again, or as soon as they connect the organization again. A failed check changes nothing; if the check and both retries fail, alarm `syncro-admin-check-failing` notifies the topic.

#### Abusive users and workspaces

The operator tool suspends a workspace or a user, using your own AWS credentials. It only shows what would change until you add `--apply`; then it asks you to type the ID again.

```bash
npm run operator -- suspend --workspace <workspace-id>
npm run operator -- suspend --workspace <workspace-id> --apply
npm run operator -- unsuspend --workspace <workspace-id> --apply
```

| To stop | Do this |
|---|---|
| One workspace's notifications | `suspend --workspace`. Its members cannot open it either |
| One person's dashboard access | `suspend --user <user-id>`. Their workspaces keep sending unless you suspend those too |
| New accounts | `npm run signup:mode -- --mode paused --yes` |
| All incoming webhooks | Set both limits in [Request floods](#request-floods) to `0`, and back to `2` and `20` afterwards |

The workspace and user IDs are in the log groups `/syncro/webhook-handler` (`workspaceId` beside the repository name) and `/syncro/dashboard-api` (`userId` and `workspaceId` of every change). A suspension takes effect on the next request. Events that arrive for a suspended workspace are ignored and are not sent later.

#### Releasing GitHub claims

A GitHub account, an installation and a repository each belong to one workspace, and customers cannot undo that themselves. The same tool releases them, for example when someone signed up again with another login or connected the wrong account:

```bash
gh api users/<login> --jq .id                                  # the GitHub account's ID
npm run operator -- release --github-account <id>              # shows everything it holds, with IDs
npm run operator -- release --github-account <id> --apply
```

| Released | Included |
|---|---|
| `--github-account` | All its installations and their repositories |
| `--installation` | Its repositories |
| `--repository` | Only that repository |

The current workspace stops getting notifications for what is released; its Discord destinations stay. The next workspace still has to prove ownership on GitHub. If a release is interrupted, run it again.

#### Deleting a customer's data

Deletes a workspace, its history, its stored Discord URLs, its GitHub claims and its owner's account in Syncro. This cannot be undone, so the workspace has to be suspended first:

```bash
npm run operator -- suspend --user <user-id>                    # shows this person's workspaces
npm run operator -- suspend --workspace <workspace-id> --apply
npm run operator -- delete --workspace <workspace-id>           # shows what would be deleted
npm run operator -- delete --workspace <workspace-id> --apply
```

If it is interrupted, run it again; do not unsuspend a partly deleted workspace. An account that is itself suspended is kept, so an abusive user cannot sign up again.

What the tool cannot delete:

- **Sign-in account:** delete the user in the Logto console. Their Syncro user ID is `logto:` followed by the Logto user ID.
- **Pre-launch access:** `npm run signup:mode -- --allow-remove <user-id> --yes`, if they were on the list.
- **Logs:** they expire after 30 days.
- **Discord messages:** they belong to the customer's own server.

The stack outputs, including your live API Gateway webhook endpoint, appear in the Deploy run log:
```text
Outputs:
SyncroStack.WebhookUrl = https://<api-id>.execute-api.<region>.amazonaws.com/v1/webhooks/github
SyncroStack.HealthUrl = https://<api-id>.execute-api.<region>.amazonaws.com/v1/health
```

### 4. Register a Repository to Watch

Repositories are registered per workspace through the [dashboard](#dashboard): install the GitHub App, then choose repositories from the verified listing and assign a Discord destination. The dashboard is off unless `DASHBOARD_ENABLED=true`, and without it no repository can be registered, which is why the tenant cutover gate above exists.

---

## Testing & Code Quality

```bash
# Run unit tests
npm test

# Run tests with code coverage report
npm run test:coverage

# Run TypeScript type-checker across source and infra
npm run type-check

# Run ESLint
npm run lint

# Run the DynamoDB Local suite (start DynamoDB Local first)
npm run local:dynamo
npm run test:ddb

# Web dashboard checks (separate package in web/)
npm --prefix web ci
npm --prefix web run lint
npm --prefix web run type-check
npm --prefix web test
npm --prefix web run build
```

---

## Dashboard

`web/` builds two static pages. `/` is the public landing page (`web/src/home/`), rendered to HTML at build time so that its text needs no JavaScript. Every other address is the dashboard app (`app.html`). A visitor with a session is sent from `/` to `/app`.

The dashboard is a static single-page app in `web/` (React, TypeScript, Vite, Tailwind CSS, TanStack Query) that talks to a separate **dashboard API**: an HTTP API and Lambda (`syncro-dashboard-api`) that the CDK stack creates only when `DASHBOARD_ENABLED=true`.

### Dashboard API

- **Routes:** the route table in `src/contracts/routes.ts` is the single source of truth (profile and workspace creation, GitHub App installation and repository listing, repositories, Discord destinations, delivery history). Anything else answers 404.
- **Authentication:** every request carries a Logto access token for the dashboard API resource (`Authorization: Bearer <token>`). Workspace routes require membership of the workspace in the path; write routes require the owner role.
- **Responses:** success is `200` with a JSON body. Errors are `{ "error": "<code>" }`, with codes and statuses defined in `src/contracts/errors.ts`; `invalid_request` adds the invalid field paths, and `429 rate_limited` carries `Retry-After`.
- **Safeguards:** request bodies are limited to 16 KB, writes have per-user rate limits, and each workspace may have up to 25 active repositories, 10 active destinations and 20 saved ones.
- **Webhook URLs are write-only:** they are stored in SSM Parameter Store and only ever returned in masked form.

The web app imports only `src/contracts` from the backend; CI enforces this with a lint rule and also scans the production bundle for anything resembling a secret.

### Running the dashboard locally

The local runner (`npm run dev:dashboard`) serves the real dashboard API on `http://127.0.0.1:8787` against DynamoDB Local. It never touches AWS: it refuses non-local DynamoDB endpoints, replaces AWS credentials with inert values and keeps destination webhook URLs in memory. Use a Logto development tenant and a development GitHub App, never production ones.

```bash
# Terminal 1: DynamoDB Local
npm run local:dynamo

# Terminal 2: dashboard API (CORS origin http://localhost:5173 by default)
export LOGTO_ISSUER=... LOGTO_JWKS_URI=... API_AUDIENCE=... LOGTO_SPA_CLIENT_ID=...
export GITHUB_APP_ID=... GITHUB_APP_CLIENT_ID=... GITHUB_APP_SLUG=...
export DEV_GITHUB_OAUTH_CLIENT_SECRET=...   # needed only for GitHub claim and repository listing
npm run dev:dashboard -- --open-signups     # --open-signups sets signup mode to open on the local table

# Terminal 3: web app on http://localhost:5173 (dashboard at /app)
cp web/.env.example web/.env.local          # fill in the public Logto development values
npm --prefix web ci
npm --prefix web run dev
```

To work on the interface without Logto or the API, set `VITE_FIXTURES=true` in `web/.env.local`: the app then runs against in-memory sample data with a signed-in test user, at `http://localhost:5173/app`. Fixture mode exists only in development builds.

---

## License

Copyright (C) 2026 Pratik Mahajan. Syncro is licensed under the [GNU Affero General Public License, version 3](LICENSE) (`AGPL-3.0-only`): you may use, change and share it, but if you offer a changed version to others, including over a network, you must give its users the source code under the same license.