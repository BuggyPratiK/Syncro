# Operating Syncro

This guide is for whoever runs a Syncro deployment. It covers the secrets, how deploys work and what to do when something goes wrong. If you're new to the project, start with the [README](../README.md).

- [Secrets and settings](#secrets-and-settings)
- [Deploy](#deploy)
- [Deploy access](#deploy-access)
- [Request floods](#request-floods)
- [Failed webhooks](#failed-webhooks)
- [Lost organization access](#lost-organization-access)
- [Abusive users and workspaces](#abusive-users-and-workspaces)
- [Releasing GitHub claims](#releasing-github-claims)
- [Deleting a customer's data](#deleting-a-customers-data)

## Secrets and settings

Secrets are never stored in the repository, the workflow or the Lambda environment. Create them once in AWS SSM Parameter Store (standard tier, `SecureString`, default `aws/ssm` key) in the deployment region:

| Parameter | Value |
|---|---|
| `/syncro/prod/sender/github-app-private-key` | The GitHub App private key (PEM) |
| `/syncro/prod/sender/github-webhook-secret` | The GitHub App webhook secret |
| `/syncro/prod/dashboard/github-oauth-client-secret` | The GitHub App client secret; needed only for the dashboard |

GitHub Actions needs these settings:

| Where | Name | Purpose |
|---|---|---|
| Repository variable | `SECRETS_EPOCH` | Any value; change it to make running Lambda containers re-read secrets after a rotation |
| Repository variable | `DASHBOARD_ENABLED` | `true` deploys the dashboard API. Leave it out to keep it off. Turning it off later deletes the API, and turning it on again gives it a new address, which then belongs in `vercel.json` and in `VITE_API_BASE` in Vercel |
| `production` environment variable | `TENANT_CUTOVER_READY` | Must be `confirmed` before the Deploy workflow will run (see [Deploy](#deploy)) |
| `production` environment secret | `AWS_ACCOUNT_ID` | The AWS account to deploy to. Not sensitive, but as a secret it stays out of the public log |

Changing a repository variable has no effect until the next deploy. To apply it without a merge, re-run **all** jobs of the newest Deploy run, because the deploy job on its own would publish the stack as it was built before. The other settings (GitHub App, Logto tenant, dashboard address) are public identifiers, so they're written directly in `.github/workflows/deploy.yml`.

## Deploy

Production deploys happen **only** through the GitHub Actions **Deploy** workflow (`.github/workflows/deploy.yml`). It runs on pushes to `main`:

1. Open a pull request to `main`. The pull request must pass the `Lint, Type-Check, Test` check and be reviewed before merge.
2. Merging into `main` starts a Deploy run. The run waits for approval on the `production` environment.
3. Approve only a run whose commit is the current head of `main`.
4. After the deploy, the run checks that the APIs answer and that the webhook function can read its secrets. Wait for the result before merging anything else, since a failed check does not undo the deploy.

**Safeguards in the workflow:**
- **Separate jobs:** everything that runs package code (build, tests, bundling) runs in a job that cannot sign in to AWS. The deploy job only publishes what that job built.
- **No stored AWS key:** the deploy job signs in for one hour with a token from GitHub and can only change the resources Syncro consists of (see [Deploy access](#deploy-access)).
- **One deploy at a time:** runs share the `syncro-production-deploy` concurrency group, and a running deploy is never cancelled. At most one run is pending, and a newer run replaces an older pending one.
- **Stale-commit guard:** the run fails if its commit is no longer the head of `main`. It checks this twice, before AWS credentials are configured and again immediately before `cdk deploy`.
- **Workflow guard:** only allowlisted, non-secret values may reach the stack, the only GitHub secret in use is the account ID, and every action is pinned to a commit. The same check runs in CI.
- **Tenant cutover gate:** the webhook handler ignores repositories that don't belong to a workspace, so a release could stop the notifications of existing ones without anybody noticing. That's why the Deploy run refuses to start unless `TENANT_CUTOVER_READY` is `confirmed`.

The stale-commit guard only checks at those two moments, and it is **not a lock**. `main` can still move after the last check or while `cdk deploy` runs. **Do not merge into `main` while a Deploy run is waiting, pending or running.**

**Re-running Deploy runs:**
- **Never re-run a Deploy run from before the concurrency group and the stale-commit guard were added.** A re-run executes the workflow definition from the run's original commit, so such a run has neither safeguard.
- For a failed deploy, re-run **only the newest run that has both safeguards**, and only after confirming that its commit matches the current head of `main`.

You have to follow this yourself, because nothing technically prevents a re-run of an older run.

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

> IAM does not enforce these rules. The workflow itself is limited, but an AWS administrator can still bypass it.

The API addresses are hidden in the public log, so read them from the stack's outputs. `WebhookUrl` goes into the GitHub App settings, and `DashboardUrl…` is the address the web app calls.

```bash
aws cloudformation describe-stacks --stack-name SyncroStack --query "Stacks[0].Outputs[].[OutputKey,OutputValue]" --output table
```

## Deploy access

`infra/deploy-identity.yaml` defines what GitHub Actions may do in the AWS account. The workflow isn't allowed to change it, so an administrator has to apply it by hand, in the region Syncro runs in:

| Resource | Purpose |
|---|---|
| Role `syncro-github-deploy` | What the deploy job signs in as. Only the `production` environment of this repository can use it, and only on `main` |
| Policy `syncro-deploy-execution` | The only things a deploy may create or change. It cannot delete the table, read its data or touch other parts of the account |
| Policy `syncro-permissions-boundary` | The most that any function's role can do. A deploy can create only roles that carry it |

**Set it up** once, in an account where `cdk bootstrap` has already been run:

1. In the CloudFormation console, create a stack named `syncro-deploy-identity` from `infra/deploy-identity.yaml`. For another repository, change the `GitHubRepository` parameter: `gh api repos/<owner>/<name>/actions/oidc/customization/sub` shows whether GitHub includes the IDs for it.
2. Add the `AWS_ACCOUNT_ID` secret to the `production` environment and run a deploy.
3. Once that deploy has succeeded, update the `CDKToolkit` stack with its current template and set `CloudFormationExecutionPolicies` to the `ExecutionPolicyArn` output of `syncro-deploy-identity`. Until then, CloudFormation still deploys with administrator access.

**When a change needs more,** such as a new kind of AWS resource or a new permission for a function, `tests/unit/deploy-identity.test.ts` fails. Extend the template by exactly what is needed, and update the `syncro-deploy-identity` stack before merging. Never widen a limit just to get a deploy through.

If a deploy fails with "not authorized", CloudFormation normally goes back to the previous version by itself. If it cannot, clear `CloudFormationExecutionPolicies` for the repair and set it again afterwards.

## Request floods

AWS bills every request, no matter who sends it, so both public APIs have a rate limit and are shut off during a flood. The dashboard column only applies while the dashboard is deployed.

| Situation | Webhook API | Dashboard API |
|---|---|---|
| Too many requests per second | API Gateway answers 429 above 2 (bursts of 20) | 429 above 20 (bursts of 40), or 10 (bursts of 20) on routes that call GitHub or store secrets |
| One busy hour | 3,600 requests or more: alarm `syncro-webhook-api-busy` notifies the `syncro-alerts` topic | 18,000 or more: `syncro-dashboard-api-busy` |
| Three busy hours in a row | Alarm `syncro-webhook-api-flood` shuts the API off and notifies the topic | `syncro-dashboard-api-flood` |
| 300,000 requests or more within five minutes | Alarm `syncro-webhook-api-surge` shuts the API off and notifies the topic | `syncro-dashboard-api-surge` |

There's also a limit for each workspace, so that a busy one can't hold up the others. Above 60 events in one minute, the rest of its webhooks fail and are [sent later](#failed-webhooks).

To receive the alerts, subscribe an e-mail address to the `syncro-alerts` SNS topic once in the AWS console and confirm the message AWS sends.

An API that was shut off stays off until you turn it back on. Before you do, wait until the flood is over and its alarms show **OK** again. An alarm only acts at the moment it goes off, so if it is still on when you reopen the API, it won't stop a second flood.

### Turn the webhook API back on

While it is off, no notifications are sent and GitHub records each webhook as failed. Restore the limits from `infra/lib/syncro-stack.ts`:

```bash
aws apigateway update-stage --rest-api-id <api-id> --stage-name v1 --patch-operations \
  'op=replace,path=/*/*/throttling/rateLimit,value=2' \
  'op=replace,path=/*/*/throttling/burstLimit,value=20'
```

In Git Bash, set `MSYS_NO_PATHCONV=1` first so the paths are not rewritten. Webhooks that failed in the last 24 hours are then [sent again automatically](#failed-webhooks); redeliver older ones by hand.

### Turn the dashboard API back on

While it is off, nobody can use the dashboard: every request gets a 404. Notifications are still sent.

```bash
aws apigatewayv2 get-apis --query "Items[?Name=='syncro-dashboard-api'].ApiId" --output text
aws apigatewayv2 update-api --api-id <api-id> --no-disable-execute-api-endpoint
```

## Failed webhooks

GitHub doesn't resend a failed webhook by itself, so a scheduled Lambda (`syncro-recovery`) asks it to every 10 minutes. Each webhook gets up to 5 more tries over about 21 hours, with a growing wait in between. If its message was already sent, it is not sent again.

If the job itself keeps failing, alarm `syncro-recovery-failing` notifies the `syncro-alerts` topic. GitHub keeps failed webhooks for 3 days, so they can also be redelivered from the GitHub App's **Advanced** settings page.

## Lost organization access

Every day, the Lambda `syncro-admin-check` looks whether the person who connected a GitHub organization is still an active administrator there. If they aren't, the installation is paused and nothing more is sent. It resumes with the first check after they become an administrator again, or as soon as they reconnect the organization. When the check itself fails, nothing changes, but if both retries fail as well, alarm `syncro-admin-check-failing` notifies the topic.

## Abusive users and workspaces

You can suspend a workspace or a user with the operator tool, which uses your own AWS credentials. Without `--apply` it only shows what would change. With it, the tool asks you to type the ID again before it does anything.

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
| All incoming webhooks | Set both limits in [Request floods](#turn-the-webhook-api-back-on) to `0`, and back to `2` and `20` afterwards |
| All dashboard use | `aws apigatewayv2 update-api --api-id <api-id> --disable-execute-api-endpoint`, and [turn it back on](#turn-the-dashboard-api-back-on) afterwards |

The workspace and user IDs are in the log groups `/syncro/webhook-handler` (`workspaceId` beside the repository name) and `/syncro/dashboard-api` (`userId` and `workspaceId` of every change). A suspension takes effect on the next request. Events that arrive for a suspended workspace are ignored and are not sent later.

## Releasing GitHub claims

A GitHub account, an installation and a repository can each belong to only one workspace, and customers can't undo that themselves. If someone signed up again with another login, for example, or connected the wrong account, release it with the same tool:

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

The current workspace stops getting notifications for whatever you release, but keeps its Discord destinations. The next workspace still has to prove ownership on GitHub. If a release is interrupted, run it again.

## Deleting a customer's data

This deletes a workspace with its history, stored Discord URLs and GitHub claims, and also its owner's account in Syncro. Because it can't be undone, the workspace has to be suspended first:

```bash
npm run operator -- suspend --user <user-id>                    # shows this person's workspaces
npm run operator -- suspend --workspace <workspace-id> --apply
npm run operator -- delete --workspace <workspace-id>           # shows what would be deleted
npm run operator -- delete --workspace <workspace-id> --apply
```

If it is interrupted, run it again, and do not unsuspend a partly deleted workspace. If the owner's account is suspended too, the tool keeps it, so that an abusive user can't sign up again.

What the tool cannot delete:

- **Sign-in account:** delete the user in the Logto console. Their Syncro user ID is `logto:` followed by the Logto user ID.
- **Pre-launch access:** `npm run signup:mode -- --allow-remove <user-id> --yes`, if they were on the list.
- **Logs:** they expire after 30 days.
- **Discord messages:** they belong to the customer's own server.
