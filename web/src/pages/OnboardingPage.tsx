/**
 * Onboarding: create the workspace, connect GitHub, choose repositories, add
 * a Discord destination and assign it. Each step's state is derived from the
 * server, so the page resumes correctly after a reload or a GitHub redirect.
 *
 * Onboarding is seen once, so it moves more than the dashboard, and every move
 * follows the data. The panel slides in from the side the user travels toward
 * (never on first paint). When the server reports a step done, its row inks
 * in, its progress segment fills and the next step's ring draws, as one wave;
 * a return from a GitHub installation counts as that confirmation. When the
 * last step is confirmed, a dot carries the event along the relay route
 * GitHub, Syncro, Discord once, inking the route behind it. Reduced motion
 * turns all of it into fades.
 */

import {
  ORG_INSTALLATIONS_SUPPORTED,
  type DestinationDto,
  type RepoDto,
  type SavedDestinationDto,
} from "@contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, useLocation } from "react-router";
import { useApi } from "../api/api-context";
import { describeError } from "../api/errors";
import {
  queryKeys,
  useDestinations,
  useInstallations,
  useInvalidateWorkspace,
  useMe,
  useRepos,
} from "../api/queries";
import { Button } from "../components/Button";
import { ArrowLeftIcon, DiscordLogoIcon, GithubLogoIcon } from "../components/icons";
import { OnboardingSkeleton } from "../components/loading";
import { SetupLayout } from "../components/SetupLayout";
import { ErrorLine, Field, SectionHeader, Select } from "../components/ui";
import { StatusMark } from "../components/StatusMark";
import { SyncroMark } from "../components/Wordmark";
import { DestinationForm } from "../features/DestinationForm";
import { ConnectGitHubButton } from "../features/GitHubActions";
import { RepoPicker } from "../features/RepoPicker";
import { WebhookProblems } from "../features/WebhookSetup";
import { readGitHubReturn } from "../github/return-state";
import { useAction } from "../lib/use-action";
import { useDocumentTitle } from "../lib/use-document-title";
import { useLoading } from "../lib/use-loading";
import { hasWebhookProblem, savedDetail } from "../lib/webhook-appearance";
import { PATHS } from "../paths";

export function OnboardingPage() {
  useDocumentTitle("Setup");
  const me = useMe();
  const queryClient = useQueryClient();
  const api = useApi();

  const needsWorkspace = me.isSuccess && (!me.data.profile || me.data.workspaces.length === 0);

  // Bootstrap is idempotent on the server (an existing profile returns
  // `created: false`), so it runs as a one-shot query when it is needed.
  const bootstrap = useQuery({
    queryKey: ["bootstrap"],
    enabled: needsWorkspace,
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
    queryFn: async () => {
      const result = await api.bootstrap();
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      return result;
    },
  });

  let body;
  if (me.isPending) return <OnboardingSkeleton />;
  if (me.isError) body = <ErrorLine error={me.error} onRetry={() => void me.refetch()} />;
  else if (needsWorkspace && bootstrap.isError) {
    body = <ErrorLine error={bootstrap.error} onRetry={() => void bootstrap.refetch()} />;
  } else if (needsWorkspace) {
    if (!bootstrap.isSuccess || me.isFetching) {
      return <OnboardingSkeleton note="Creating your workspace…" />;
    }
    body = (
      <ErrorLine message="Your workspace isn’t available. Contact the Syncro maintainers if this continues." />
    );
  } else {
    // Steps renders its own layout, so its progress can sit in the wordmark bar.
    return <Steps workspaceId={me.data.workspaces[0].workspaceId} />;
  }

  return <SetupLayout>{body}</SetupLayout>;
}

/**
 * The step-completion wave. The done row inks in and its glyph grows into
 * place at 0 ms (240 ms long); its progress segment fills from 80 ms (600 ms);
 * the next step's ring draws round from 320 ms (280 ms), once the glyph has
 * landed, so the eye travels row, bar, next row.
 */
const WAVE = { segment: "80ms", next: "320ms" };

/** Position of "Add a Discord destination" in the steps. */
const DESTINATION_STEP = 3;

interface StepDef {
  n: string;
  title: string;
  done: boolean;
}

function Steps({ workspaceId }: { workspaceId: string }) {
  const installations = useInstallations(workspaceId);
  const repos = useRepos(workspaceId);
  const destinations = useDestinations(workspaceId);
  const { loading, arriving } = useLoading(
    installations.isPending || repos.isPending || destinations.isPending,
  );
  const location = useLocation();
  // What GitHub just confirmed, read once on arrival; the history entry is
  // cleared below so a reload doesn't replay it.
  const [arrival] = useState(() => readGitHubReturn(location.state));
  const [viewing, setViewing] = useState<number | null>(null);
  // Counts moves between steps; the panel slides in only after the first,
  // from the side the user is travelling toward.
  const [moves, setMoves] = useState(0);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  // Steps the server reported done since the page loaded, and a run number
  // so a later completion restarts the sequence. A return from a successful
  // GitHub installation is that confirmation for the GitHub step.
  const [justDone, setJustDone] = useState<{ steps: ReadonlySet<number>; run: number }>(() =>
    arrival === "install" ? { steps: new Set([1]), run: 1 } : { steps: new Set(), run: 0 },
  );
  // Set when the server confirms the last open step; the relay runs once.
  const [celebrate, setCelebrate] = useState(false);
  // The destination saved last, to say what Syncro did in Discord.
  const [saved, setSaved] = useState<SavedDestinationDto | null>(null);
  const previousDone = useRef<boolean[] | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const steps = deriveSteps(installations.data, repos.data, destinations.data);
  const doneKey = steps?.map((s) => (s.done ? 1 : 0)).join("") ?? "";

  useEffect(() => {
    // Drop the marker from this history entry without a navigation, so a
    // reload or Back does not replay the arrival.
    if (arrival) window.history.replaceState({ ...window.history.state, usr: null }, "");
  }, [arrival]);

  useEffect(() => {
    if (!steps) return;
    const done = steps.map((s) => s.done);
    const before = previousDone.current;
    previousDone.current = done;
    // First load: nothing else animates.
    if (!before) return;
    const newly = done.flatMap((d, i) => (d && !before[i] ? [i] : []));
    if (newly.length === 0) return;
    // A step already marked (the GitHub step after an installation, when the
    // page first rendered from a list fetched before the claim) is not
    // played a second time.
    setJustDone((prev) => {
      const add = newly.filter((i) => !prev.steps.has(i));
      return add.length === 0 ? prev : { steps: new Set(add), run: prev.run + 1 };
    });
    if (done.every(Boolean)) setCelebrate(true);
    // doneKey captures every change to the done flags.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneKey]);

  // After a move, a control inside the old panel (Back, Save, Assign) has
  // gone with it. Put keyboard focus on the new panel's heading, which also
  // brings it into view on a phone. A move started from the step list keeps
  // focus on that list. A saved step can change panels only once the server
  // confirms it, after the move itself, so the panel shown is watched too.
  const panelKey = viewing ?? steps?.findIndex((s) => !s.done);
  useEffect(() => {
    if (moves === 0) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    panelRef.current?.querySelector<HTMLElement>("h1")?.focus();
  }, [moves, panelKey]);

  function go(next: number | null, from: number) {
    setCelebrate(false);
    setDirection(next !== null && next < from ? "back" : "forward");
    setViewing(next);
    setMoves((n) => n + 1);
    setSaved(null);
  }

  if (loading || installations.isPending || repos.isPending || destinations.isPending) {
    return <OnboardingSkeleton />;
  }
  const failed = installations.error ?? repos.error ?? destinations.error;
  if (failed || !steps || !repos.data || !destinations.data || !installations.data) {
    return (
      <SetupLayout>
        <ErrorLine
          error={failed}
          onRetry={() => {
            void installations.refetch();
            void repos.refetch();
            void destinations.refetch();
          }}
        />
      </SetupLayout>
    );
  }

  const activeRepos = repos.data.filter((r) => r.isActive);
  const activeDestinations = destinations.data.filter((d) => d.status === "active");
  const firstOpen = steps.findIndex((s) => !s.done);
  const complete = firstOpen === -1;
  // In the complete state nothing is highlighted until a step is chosen.
  const shown = viewing ?? (complete ? -1 : firstOpen);
  // Completion sequence, as one wave (timings in WAVE).
  const fresh = justDone.steps;
  const nextLit = fresh.size > 0 && !complete ? firstOpen : -1;

  const progress = (
    <div className="flex flex-col gap-2 lg:flex-row-reverse lg:items-center lg:gap-4">
      <p className="label">
        {complete
          ? "Setup complete"
          : `Step ${firstOpen + 1} of ${steps.length} · ${steps[firstOpen]!.title}`}
      </p>
      {/* The step on screen gets a taller segment; the row keeps the taller
          height, so switching steps never moves anything. */}
      <div className="flex h-1.25 items-end gap-1 lg:w-75" aria-hidden="true">
        {steps.map((s, i) => (
          <span
            key={s.n}
            data-current={i === shown || undefined}
            className={`seg flex-1 transition-colors ${i === shown ? "h-1.25" : "h-0.75"} ${
              i === shown && !s.done ? "bg-ac" : "bg-ru"
            }`}
          >
            {s.done ? (
              <span
                key={fresh.has(i) ? `run-${justDone.run}` : "rest"}
                className="seg-fill"
                data-run={fresh.has(i) || undefined}
                style={fresh.has(i) ? ({ "--delay": WAVE.segment } as CSSProperties) : undefined}
              />
            ) : null}
          </span>
        ))}
      </div>
    </div>
  );

  return (
    <SetupLayout aside={progress}>
      <div className="flex flex-col gap-10 lg:flex-row lg:gap-16">
        <div className="lg:w-82.5 lg:shrink-0">
          <p className="label mb-2">Setup path</p>
          {/* A return from GitHub plays its own sequence on these rows. */}
          <ol aria-label="Setup steps" className={arriving && !arrival ? "arrive" : undefined}>
            {steps.map((s, i) => (
              <li key={s.n} className="border-b border-ru">
                <button
                  key={fresh.has(i) ? `run-${justDone.run}` : "rest"}
                  type="button"
                  className={`flex w-full items-center gap-3 py-2.75 text-left transition-colors ${
                    i === shown ? "font-semibold text-ac" : ""
                  } ${fresh.has(i) ? "wave-done" : ""}`}
                  aria-current={i === shown ? "step" : undefined}
                  onClick={() => go(i, shown)}
                >
                  <span
                    key={i === nextLit ? `run-${justDone.run}` : "rest"}
                    className={i === nextLit ? "wave-next inline-flex" : "inline-flex"}
                    style={i === nextLit ? ({ "--delay": WAVE.next } as CSSProperties) : undefined}
                  >
                    <StepGlyph state={s.done ? "done" : i === firstOpen ? "current" : "upcoming"} />
                  </span>
                  <span className="font-mono text-[12px] text-mu">{s.n}</span>
                  <span>{s.title}</span>
                  <span className="sr-only">
                    {s.done ? "(done)" : i === firstOpen ? "(current)" : "(not started)"}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>

        <section
          key={shown}
          ref={panelRef}
          className={`min-w-0 max-w-155 flex-1 ${moves > 0 ? "panel-in" : ""}`}
          data-dir={direction}
        >
          {/* Not above the form itself, which stays until the list has been read again. */}
          {saved && shown !== DESTINATION_STEP ? <DestinationSaved saved={saved} /> : null}
          {shown === -1 ? (
            <Complete celebrate={celebrate} onCelebrated={() => setCelebrate(false)} />
          ) : (
            <StepPanel
              index={shown}
              workspaceId={workspaceId}
              installationCount={installations.data.length}
              activeRepos={activeRepos}
              activeDestinations={activeDestinations}
              arrived={arrival !== null && moves === 0}
              onNext={() => go(null, shown)}
              onDestinationSaved={(destination) => {
                go(null, shown);
                setSaved(destination);
              }}
            />
          )}
          {shown > 0 || (complete && shown !== -1) ? (
            <div className="mt-8 flex flex-wrap justify-between gap-4 border-t border-ru pt-4">
              {shown > 0 ? (
                <button
                  type="button"
                  className="text-action tap-target back-action"
                  onClick={() => go(shown - 1, shown)}
                >
                  <ArrowLeftIcon size={16} />
                  <span>Back to {steps[shown - 1]!.title}</span>
                </button>
              ) : null}
              {/* Revisiting a step after setup is done: the way back to the summary. */}
              {complete && shown !== -1 ? (
                <button
                  type="button"
                  className="text-action tap-target ml-auto"
                  onClick={() => go(null, shown)}
                >
                  Return to Setup complete
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </SetupLayout>
  );
}

/** Each step's state comes from the server's lists; undefined until all three loaded. */
function deriveSteps(
  installations: { status: string }[] | undefined,
  repos: RepoDto[] | undefined,
  destinations: DestinationDto[] | undefined,
): StepDef[] | undefined {
  if (!installations || !repos || !destinations) return undefined;
  const activeRepos = repos.filter((r) => r.isActive);
  const activeDestinationIds = new Set(
    destinations.filter((d) => d.status === "active").map((d) => d.destinationId),
  );
  return [
    { n: "00", title: "Sign in", done: true },
    { n: "01", title: "Connect GitHub", done: installations.some((i) => i.status === "active") },
    { n: "02", title: "Choose repositories", done: activeRepos.length > 0 },
    { n: "03", title: "Add a Discord destination", done: activeDestinationIds.size > 0 },
    {
      n: "04",
      title: "Assign the destination",
      done: activeRepos.some(
        (r) => r.destinationId !== undefined && activeDestinationIds.has(r.destinationId),
      ),
    },
  ];
}

function StepGlyph({ state }: { state: "done" | "current" | "upcoming" }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      aria-hidden="true"
      focusable="false"
      className="shrink-0"
      data-glyph={state}
    >
      {state === "done" ? (
        <circle cx="6" cy="6" r="5" fill="var(--ok)" />
      ) : state === "current" ? (
        <circle
          cx="6"
          cy="6"
          r="4.75"
          fill="none"
          stroke="var(--ac)"
          strokeWidth="1.5"
          pathLength={100}
          transform="rotate(-90 6 6)"
        />
      ) : (
        <circle
          cx="6"
          cy="6"
          r="4.75"
          fill="none"
          stroke="var(--mu)"
          strokeWidth="1.5"
          strokeDasharray="2 2"
        />
      )}
    </svg>
  );
}

function StepPanel({
  index,
  workspaceId,
  installationCount,
  activeRepos,
  activeDestinations,
  arrived,
  onNext,
  onDestinationSaved,
}: {
  index: number;
  workspaceId: string;
  installationCount: number;
  activeRepos: RepoDto[];
  activeDestinations: DestinationDto[];
  /** GitHub has just returned to this page. */
  arrived: boolean;
  onNext: () => void;
  onDestinationSaved: (destination: SavedDestinationDto) => void;
}) {
  switch (index) {
    case 0:
      return (
        <StepBody title="Signed in">
          <p>Your Syncro workspace is ready.</p>
        </StepBody>
      );
    case 1:
      return (
        <StepBody title="Connect GitHub">
          <p>
            Install the Syncro GitHub App on your account and choose which repositories it can see.
            GitHub then sends you back here.
          </p>
          <ul className="list-disc pl-5 text-[13px] text-mu">
            <li>You can use your personal account.</li>
            {ORG_INSTALLATIONS_SUPPORTED ? (
              <li>
                For an organization, you have to be one of its admins, and it has to approve the
                App’s read-only access to its member list.
              </li>
            ) : (
              <li>Organization installations are not supported yet.</li>
            )}
          </ul>
          <ConnectGitHubButton workspaceId={workspaceId} installationCount={installationCount} />
          <div className="flex flex-col gap-1 border-t border-ru pt-4 text-[13px]">
            <h2 className="font-semibold">GitHub didn’t bring you back here?</h2>
            <p>
              That means Syncro was already installed on that account. Open your{" "}
              <a
                className="text-action"
                href="https://github.com/settings/installations"
                target="_blank"
                rel="noreferrer"
              >
                installed GitHub Apps
              </a>
              , choose Configure beside Syncro, uninstall it there and connect again.
            </p>
          </div>
        </StepBody>
      );
    case 2:
      return (
        <StepBody title="Choose repositories">
          <RepoPicker workspaceId={workspaceId} onDone={onNext} arrived={arrived} />
        </StepBody>
      );
    case DESTINATION_STEP:
      return (
        <StepBody title="Add a Discord destination">
          <p>
            Syncro posts through a webhook, which is an address you create in Discord for one
            channel. You don’t need a bot, so nothing joins your server.
          </p>
          <p className="text-[13px] text-mu">
            Everyone in that channel will see your commit messages and pull request titles, even
            from private repositories.
          </p>
          <DestinationForm
            workspaceId={workspaceId}
            activeCount={activeDestinations.length}
            onCreated={onDestinationSaved}
          />
        </StepBody>
      );
    default:
      return (
        <StepBody title="Assign the destination">
          <AssignForm
            workspaceId={workspaceId}
            repos={activeRepos}
            destinations={activeDestinations}
            onDone={onNext}
          />
        </StepBody>
      );
  }
}

/** Shown above the step that follows: the form it belongs to is gone by then. */
function DestinationSaved({ saved }: { saved: SavedDestinationDto }) {
  const detail = savedDetail(saved);
  if (!detail && !hasWebhookProblem(saved)) return null;
  return (
    <div className="mb-6 flex flex-col gap-3">
      {detail ? (
        <p role="status" className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
          <StatusMark kind="ok" label="Destination added" />
          <span className="text-mu">{detail}</span>
        </p>
      ) : null}
      <WebhookProblems saved={saved} />
    </div>
  );
}

function StepBody({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <h1 tabIndex={-1} className="font-serif text-[32px] leading-tight lg:text-[44px]">
        {title}
      </h1>
      {children}
    </div>
  );
}

function AssignForm({
  workspaceId,
  repos,
  destinations,
  onDone,
}: {
  workspaceId: string;
  repos: RepoDto[];
  destinations: DestinationDto[];
  onDone: () => void;
}) {
  const api = useApi();
  const invalidate = useInvalidateWorkspace(workspaceId);
  const action = useAction();
  const selectId = useId();
  const [destinationId, setDestinationId] = useState(destinations[0]?.destinationId ?? "");
  const [chosen, setChosen] = useState<Set<string>>(
    () => new Set(repos.filter((r) => !r.destinationId).map((r) => r.repoId)),
  );
  const [failures, setFailures] = useState<Record<string, string>>({});

  if (repos.length === 0 || destinations.length === 0) {
    return <p className="text-mu">Add at least one repository and one destination first.</p>;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const failed: Record<string, string> = {};
    await action.run(async () => {
      for (const repoId of chosen) {
        try {
          await api.updateRepo(workspaceId, repoId, { destinationId });
        } catch (error) {
          failed[repoId] = describeError(error);
        }
      }
    });
    setFailures(failed);
    await invalidate();
    if (Object.keys(failed).length === 0) onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <Field label="Destination" htmlFor={selectId}>
        <Select
          id={selectId}
          value={destinationId}
          onChange={(e) => setDestinationId(e.target.value)}
        >
          {destinations.map((d) => (
            <option key={d.destinationId} value={d.destinationId}>
              {d.displayName}
            </option>
          ))}
        </Select>
      </Field>
      <div>
        <SectionHeader>Repositories</SectionHeader>
        <ul>
          {repos.map((r) => (
            <li key={r.repoId} className="border-b border-ru py-2.75">
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={chosen.has(r.repoId)}
                  onChange={() =>
                    setChosen((prev) => {
                      const next = new Set(prev);
                      if (next.has(r.repoId)) next.delete(r.repoId);
                      else next.add(r.repoId);
                      return next;
                    })
                  }
                />
                <span className="font-mono text-[12px]">{r.fullName}</span>
              </label>
              {failures[r.repoId] ? (
                <p className="mt-1 pl-7 text-[12px] text-er">{failures[r.repoId]}</p>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
      <p className="text-[13px] text-mu">
        Syncro posts both pushes and pull requests for the watched branch. You can’t turn off just
        one of them yet.
      </p>
      {action.error ? <ErrorLine error={action.error} /> : null}
      <div>
        <Button
          type="submit"
          pending={action.pending}
          disabled={!action.pending && chosen.size === 0}
        >
          Assign destination
        </Button>
      </div>
    </form>
  );
}

/**
 * When each relay node grows into place: as the dot reaches it. The dot starts
 * at 320 ms and travels for 1400 ms, reaching Syncro at 42 % (holding there
 * until 58 %) and Discord at 100 %, so 320, 908 and 1720 ms (see
 * relay-travel in styles.css).
 */
const RELAY_NODE_DELAYS = ["320ms", "908ms", "1720ms"];

function Complete({
  celebrate,
  onCelebrated,
}: {
  /** The server has just confirmed the last step: run the relay once. */
  celebrate: boolean;
  onCelebrated: () => void;
}) {
  const nodes: { label: string; icon: ReactNode }[] = [
    { label: "GitHub", icon: <GithubLogoIcon size={14} /> },
    { label: "Syncro", icon: <SyncroMark size={14} /> },
    { label: "Discord", icon: <DiscordLogoIcon size={14} /> },
  ];
  return (
    <div className="flex flex-col gap-5">
      <h1 tabIndex={-1} className="font-serif text-[32px] leading-tight lg:text-[44px]">
        You’re set up
      </h1>
      <p>Pushes and pull requests on your watched branches now go to Discord.</p>
      <div className="relay-route my-2 max-w-105">
        <span aria-hidden="true" className="relay-ink" data-run={celebrate || undefined} />
        {celebrate ? (
          <span aria-hidden="true" className="relay-track">
            <span className="relay-dot" onAnimationEnd={onCelebrated} />
          </span>
        ) : null}
        <ol aria-label="Relay route" className="grid grid-cols-3">
          {nodes.map((node, i) => (
            <li
              key={node.label}
              className={`relative flex flex-col gap-2 ${
                i === 0 ? "items-start" : i === 1 ? "items-center" : "items-end"
              }`}
            >
              <span
                className="relay-node relative inline-flex"
                data-run={celebrate || undefined}
                style={
                  celebrate ? ({ "--delay": RELAY_NODE_DELAYS[i] } as CSSProperties) : undefined
                }
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  aria-hidden="true"
                  focusable="false"
                >
                  <circle cx="6" cy="6" r="5" fill="var(--bg)" stroke="var(--ru)" strokeWidth="1" />
                </svg>
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  aria-hidden="true"
                  focusable="false"
                  className="absolute inset-0"
                  data-glyph="done"
                >
                  <circle cx="6" cy="6" r="5" fill="var(--ok)" />
                </svg>
              </span>
              <span className="flex items-center gap-1.5 text-[13px]">
                {node.icon}
                {node.label}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <p className="flex flex-wrap gap-4">
        <Link className="btn-primary" to={PATHS.repositories}>
          Go to Repositories
        </Link>
        <Link className="text-action tap-target self-center" to={PATHS.activity}>
          View activity
        </Link>
      </p>
    </div>
  );
}
