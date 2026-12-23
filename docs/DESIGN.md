# Night Shift Tech-Debt Crew: design spec

This is the plan that Tirion builds from. Every code file in this repo is written by Tirion from the
prompts in `prompts/`, and the transcripts are kept in `tirion-log/`.

## The chore

Every team has a backlog of SonarQube issues that nobody gets to. The crew works on it overnight:

1. **Scout** (Omega agent) reads the open SonarQube issues of a target repository and picks the ones
   that are safe to fix unattended.
2. **Fixer** (Omega agent) writes a precise brief for one issue and hands it to **Tirion**
   (`tirion --prompt`), which edits the code in an isolated git worktree.
3. **Gatekeeper** (Omega agent) checks the change: tests, a diff guard, a fresh SonarQube analysis
   and the quality gate. It marks the branch **ready for a human** only if every check passes.
   Nothing is ever merged by the crew.
4. **Reporter** (Omega agent) writes the morning report from the run log, failures included.

Every step is checkpointed. A killed process resumes at the step it was on, and finished side
effects are never repeated.

## Target

The default target is **Moment.js 2.30.1** (`github.com/moment/moment`, tag `2.30.1`): a real,
widely used library in maintenance mode, with 245 open SonarQube issues in `src/` under the default
"Sonar way" profile, and a safety net of 3,871 tests (162,849 assertions) that runs headless in
about 20 seconds with `npx grunt test:node`. `scripts/seed-target.mjs` clones it into
`workspace/target` and installs its dependencies. Any git repo with a test command works
(`TARGET_REPO`, `TARGET_TEST_CMD`, `SONAR_SOURCES`).

## Unit of work: one rule in one file

A work item is **every open issue of one rule in one file** (at most `MAX_ISSUES_PER_ITEM`, default
10). One work item is one Tirion run, one branch and one reviewable change, which is what a human
reviewer wants in the morning. Its slug comes from the rule and the file path. The gate requires
every issue of the item to be gone.

## Hard rules (trust)

- The crew **never merges** and never commits to the target's base branch. Its work lives on
  `nightshift/<slug>` branches; a passing fix also gets a `ready/<slug>` branch and a `.patch` file.
- **Every code change goes through Tirion.** No other code path edits target files.
- **Nothing is marked ready unless SonarQube passes it**: the target issue is gone, no new issue was
  introduced, and the server's quality gate is `OK`. The Gatekeeper model can veto a passing change,
  but it can never approve a change that failed a deterministic check.
- Unsafe issues are skipped with a written reason (security hotspots, vulnerabilities, BLOCKER
  severity, effort over the limit, test files, generated or vendored files, unknown rules).
- Pushing to GitHub is **off by default** (`GITHUB_ENABLED=0`). When on, the crew pushes the branch
  and opens a **draft** PR only for ready items. It still never merges.
- Failures are logged and reported in plain words, never hidden.

## Stack

- Node.js 22.18+ ESM (`.mjs`), no TypeScript build step, no framework beyond Omega.
- `@future-agi/omega-core` (workflows, agents, checkpoints), `@future-agi/omega-sdk`,
  `@future-agi/omega-memory`. Never anything from the `@omega` scope.
- The model is set by `NIGHTSHIFT_MODEL`, e.g. `openai:gpt-5.4-mini`, built with
  `createProviderFromModel(spec)` and registered in a `ProviderRegistry`. Agent specs use
  `model: provider.id`.
- Tests: `node --test`. Lint: none required; SonarQube is the linter.
- SonarQube: local Community Edition in Docker (`scripts/sonar-up.mjs`) or SonarQube Cloud
  (`SONAR_MODE=cloud`). The scanner is the npm package `@sonar/scan`, run through `npx`.

## Layout

```
src/
  cli.mjs            entry: `shift`, `scout`, `report`, `status`
  config.mjs         reads env (node --env-file=.env), validates, exposes a frozen config
  log.mjs            shift logger: runs/<shift>/log.jsonl + runs/<shift>/log.md + console
  store.mjs          atomic JSON files (write tmp, rename), JSONL append/read
  ledger.mjs         per-shift issue ledger (statuses below)
  effects.mjs        effects journal: one line per side effect, keyed by idempotency key
  git.mjs            worktrees, branches, commits, diffs (all idempotent)
  sonar.mjs          SonarQube web API + scanner runner + issue diff
  tirion.mjs         runs Tirion headless, saves the transcript, returns a summary
  model.mjs          builds the provider (real, or scripted when NIGHTSHIFT_MODEL=scripted)
  agents/
    scout.mjs        agent spec + prompt builder + JSON verdict parser
    fixer.mjs        agent spec + brief builder
    gatekeeper.mjs   agent spec + verdict parser
    reporter.mjs     agent spec + narrative prompt
  workflows/
    scout-sweep.mjs  Omega workflow: fetch issues -> prefilter -> facts -> scout agent -> enqueue
    fix-issue.mjs    Omega workflow: the 8 steps below
  shift.mjs          the night shift loop: resume, sweep, fix, pace, heartbeat, report
  report.mjs         morning report: runs/<shift>/morning-report.md and .html
scripts/
  sonar-up.mjs       starts local SonarQube in Docker, waits for UP, creates a token, prints env lines
  seed-target.mjs    clones the pinned target repo into workspace/target and installs deps
  pull-the-plug.mjs  starts a shift, hard-kills it mid-step, restarts it, verifies the resume
  judge-check.mjs    scores this repo against the hackathon criteria, with evidence
test/                node:test unit + integration tests (scripted model, fake Tirion, fake Sonar)
runs/                shift logs, checkpoints, reports (committed: this is the evidence)
prompts/             the prompts Tirion was given to build this repo
tirion-log/          Tirion's transcripts for those prompts
```

## Configuration (`.env`, see `.env.example`)

| Variable | Default | Meaning |
| --- | --- | --- |
| `OPENAI_API_KEY` | (none) | Key for the `openai:` model prefix |
| `NIGHTSHIFT_MODEL` | `openai:gpt-5.4-mini` | Model for the Omega agents; `scripted` for offline tests |
| `TARGET_REPO` | `workspace/target` | Git repo the crew fixes |
| `TARGET_BASE` | current branch of TARGET_REPO | Base branch; never committed to |
| `TARGET_TEST_CMD` | `npx grunt test:node` | Test command run in each worktree |
| `SONAR_SOURCES` | `src` | `sonar.sources` for every scan of the target |
| `MAX_ISSUES_PER_ITEM` | `10` | Most issues grouped into one work item |
| `WORKTREES_DIR` | `workspace/worktrees` | Where per-issue worktrees go |
| `RUNS_DIR` | `runs` | Logs, checkpoints, reports |
| `SONAR_MODE` | `local` | `local` (Community, candidate project) or `cloud` (branch analysis) |
| `SONAR_HOST_URL` | `http://localhost:9000` | SonarQube server |
| `SONAR_TOKEN` | (none) | Analysis + API token |
| `SONAR_PROJECT_KEY` | `nightshift-target` | Project key of the target's baseline |
| `SONAR_ORGANIZATION` | (none) | Cloud only |
| `TIRION_BIN` | `tirion` | Path to the Tirion CLI |
| `TIRION_MODEL` | (Tirion's Build role) | Passed as `--build-base-model` when set |
| `TIRION_TIMEOUT_MIN` | `15` | Kill Tirion after this |
| `SHIFT_HOURS` | `6.5` | Shift length |
| `MAX_ISSUES` | `60` | Most work items attempted in one shift |
| `MIN_MINUTES_PER_ISSUE` | `5` | Pacing floor so the shift spreads over the night |
| `RESCAN_MINUTES` | `60` | How often the Scout sweeps again |
| `HEARTBEAT_MINUTES` | `10` | Heartbeat interval in the log |
| `MAX_ATTEMPTS` | `2` | Attempts per issue before it is marked failed |
| `MAX_EFFORT_MIN` | `30` | Scout skips issues with a larger Sonar effort |
| `MAX_DIFF_LINES` / `MAX_DIFF_FILES` | `80` / `3` | Diff guard |
| `GITHUB_ENABLED` | `0` | `1` pushes ready branches and opens draft PRs with `gh` |
| `FAKE_TIRION` / `FAKE_SONAR` | `0` | Test doubles, used by tests and `pull-the-plug --fake` |
| `FAKE_STEP_DELAY_MS` | `1500` in fake mode, otherwise `0` | Delay each fake workflow tool step |

## Shift files

```
runs/current.json                      { shiftId, startedAt, endsAt, status }
runs/<shiftId>/shift.json              shift state: startedAt, endsAt, lastSweepAt, counters, restarts[]
runs/<shiftId>/ledger.json             issues by slug, see statuses
runs/<shiftId>/log.jsonl               machine log
runs/<shiftId>/log.md                  human log, one line per event: `HH:MM:SS [agent] message`
runs/<shiftId>/effects.jsonl           side-effect journal
runs/<shiftId>/checkpoints/<slug>.json latest Omega checkpoint for the issue workflow
runs/<shiftId>/checkpoints/<slug>.history.jsonl
runs/<shiftId>/checkpoints/<slug>.tool-journal.json  Omega durable tool journal (started/succeeded per tool node)
runs/<shiftId>/tirion/<slug>.log       Tirion transcript for the issue (prompt + output)
runs/<shiftId>/ready/<slug>.patch      patch of each ready fix
runs/<shiftId>/morning-report.md|html
```

`shiftId` is `YYYY-MM-DD-HHMM` of the start, local time. On start, if `runs/current.json` names a
shift whose status is `running` and whose `endsAt` is in the future, the process **resumes** that
shift instead of starting a new one and logs `shift.resume` with the issue and step it resumes at.

## Ledger statuses

`discovered` -> `skipped` (with reason) | `queued`
`queued` -> `in_progress` (with `step`, `stepIndex`, `attempt`) -> `ready` | `rejected` (reason) | `failed` (error)

A `rejected` or `failed` issue is retried at most `MAX_ATTEMPTS` times in total, and only when the
reason is transient (Tirion timeout, scanner error). A gate failure is final for the shift.

## Effects journal

Every side effect calls `effects.once(key, fn)`:

- If `effects.jsonl` already has `{key, status:"done"}`, it logs `effect.skip` and returns the saved
  result. `fn` is not called.
- Otherwise it appends `{key, status:"started"}`, runs `fn`, then appends `{key, status:"done", result}`.
- Keys: `<slug>:worktree`, `<slug>:tirion:<attempt>`, `<slug>:commit:<attempt>`, `<slug>:scan:<sha>`,
  `<slug>:mark-ready`, `<slug>:reject`, `<slug>:cleanup`, `sweep:<n>`, `report`.

Underneath, each workflow run also has Omega's own durable tool journal
(`checkpoints/<slug>.tool-journal.json`, wired in `src/workflows/runner.mjs`). Omega replays a tool node that
finished before a crash and does not run it again. A node that was cut off runs again only because every crew tool is
annotated `readOnly` or `idempotent`; for the idempotent ones, this effects journal makes the repeat safe.

A `started` with no `done` means the effect was in flight at a crash. The tool then checks the world
before it runs again (for example, the commit step looks for an existing commit with the issue's
trailer), so the repeat is safe. `judge-check` fails if any key has two `done` lines.

## Workflow: fix-issue (one Omega workflow per issue, 8 steps)

Built with `defineWorkflow`, run with `AgentWorkflowRunner`, checkpoint saved on every
`workflow.checkpointed` event before the next superstep (the runner awaits `onEvent`).

| # | Node | Kind | What it does |
| - | --- | --- | --- |
| 1 | `prepare_worktree` | tool | `git worktree add -B nightshift/<slug>` from `TARGET_BASE`; links `node_modules` from the target as a junction/symlink; returns path + base sha. Reuses an existing worktree. |
| 2 | `brief` | agent (Fixer) | Reads the issue, rule description and a code excerpt (+-15 lines); writes a Tirion brief: what to change, where, constraints (smallest change, keep behaviour, do not touch tests, do not add dependencies). |
| 3 | `tirion_fix` | tool | Runs `tirion -C <worktree> --prompt @<brief file> --access workspace` with a timeout; saves the transcript; returns session id, cost, files touched, exit code. Skipped if the worktree already has the issue's commit. |
| 4 | `commit` | tool | Stages and commits with trailers `Nightshift-Issue: <key>` and `Tirion-Session: <id>`. Idempotent: finds an existing commit with the trailer first. No changes -> marks `no_change`. |
| 5 | `verify` | tool | Runs `TARGET_TEST_CMD` in the worktree (timeout 10 min) and the diff guard (files <= MAX_DIFF_FILES, lines <= MAX_DIFF_LINES, no test/lock/package/config files, only files under the issue's component unless the brief named others). |
| 6 | `sonar_check` | tool | Scans the commit (local: into project `<KEY>-candidate`; cloud: `sonar.branch.name`), waits for the compute task, then compares candidate issues with the baseline: target issue gone, no new issues (match on rule + component + message), and reads the quality gate status. Cached per commit sha. |
| 7 | `review` | agent (Gatekeeper) | Gets the brief, the diff, test and Sonar results; returns JSON `{verdict: "approve"|"reject", note}`. |
| 8 | `decide` | tool | Deterministic: ready only if tests passed, the guard passed, the target issue is gone, no new issues, gate OK and the Gatekeeper approved. Ready -> `ready/<slug>` branch + patch (+ draft PR if GitHub is on). Otherwise -> reject with every failed reason. Removes the worktree but keeps the branch. |

Steps are logged as `step i/8` so the log reads "resumed issue X at step 6/8 (sonar_check)".

## Workflow: scout-sweep

`fetch_issues` (tool: `api/issues/search`, open issues, types CODE_SMELL and BUG, paged) ->
`prefilter` (tool: deterministic rules above, drops issues already in the ledger) ->
`facts` (tool: plain-code evidence for each candidate) -> `scout` -> `enqueue` (tool: ledger update).

Facts are attached to the candidate and ledger entry before Scout judges it. For `javascript:S6861`,
they list exported `var` names on the issue lines, whether each is reassigned outside test paths below
`src/`, and up to three locations. For `javascript:S7773`, they identify the global and whether its
`Number.*` replacement has identical semantics (`parseInt`, `parseFloat`, and `NaN` do; `isNaN` and
`isFinite` coerce). `javascript:S7767` is always marked `sameSemantics: false`; other rules get `{}`.
Scout trusts these facts. It returns `{slug, verdict: "safe"|"attempt"|"unsafe", reason, priority}`
for at most 25 candidates; unparsable output means everything is unsafe. `safe` means mechanical and
behaviour-preserving and receives a priority bonus of 5. `attempt` means edge-case behaviour may be
sensitive but tests and the gate can check it; it is queued with `risk: "behaviour-sensitive"`, and
Fixer and Gatekeeper are explicitly told to preserve identical behaviour for every visible input.
`unsafe` means a public API change, required test change, or an uncheckable change and is skipped.
The baseline scan of `TARGET_BASE` runs once per shift before the first sweep (effect key
`baseline:<sha>`).

## Shift loop

```
resume or start shift
log shift.start | shift.resume
ensure baseline scan
loop until now >= endsAt:
  heartbeat if due
  if an issue is in_progress -> resume its workflow from the checkpoint
  else if a sweep is due or the queue is empty -> run scout-sweep
  else take the highest-priority queued issue -> run fix-issue
  if attempted >= MAX_ISSUES or nothing left -> idle (heartbeats only) until the next sweep
  pace: wait so each issue takes at least MIN_MINUTES_PER_ISSUE
write morning report; mark shift ended
```

Errors inside an issue are caught, logged, written to the ledger and reported. Errors in the loop
itself are logged; the loop backs off one minute and continues. SIGINT/SIGTERM log `shift.stop` and
exit; the next start resumes.

## Morning report

`runs/<shift>/morning-report.md` and a single-file `morning-report.html` (inline CSS, no network).
It opens with "Good morning. Here is what happened while you were asleep:" and lists:

- Issues scanned, ready, rejected, and skipped grouped by reason; every ledger item retains its facts and Scout verdict.
- Fixes **ready for you**, each with rule, file, branch, Tirion session and cost, gate result. Behaviour-sensitive ready items are separately marked **review carefully**; a rejected behaviour-sensitive attempt is reported as the gate doing its job.
- Fixes **rejected by the gate**, each with the failed check in plain words.
- Failures (Tirion timeouts, scanner errors) and restarts: "03:12 the process stopped. 03:13 picked
  up again at issue X, step 6/8 (sonar_check)".
- Quality gate status of the baseline and of each candidate.
- "Needs you": the ready branches to review.
- A short narrative by the Reporter agent, honest about what went wrong. The facts above come from
  the log, not from the model.
- Cost: Tirion cost summed from transcripts, plus agent model usage.

## Pull-the-plug test

`node scripts/pull-the-plug.mjs [--fake] [--at <node>]` starts a shift as a child process, watches
`log.jsonl` until the given node starts (default `sonar_check`), kills the process tree hard
(`taskkill /F /T` on Windows, `SIGKILL` elsewhere), restarts it, and then checks:

- `shift.resume` names the same issue and node.
- Nodes completed before the kill are not run again: it compares every `step.start` before the killed node with `step.start` entries after `shift.resume`, while allowing the killed node to resume.
- No effect key has two `done` lines.

It prints a pass/fail summary. `--fake` uses FAKE_TIRION, FAKE_SONAR and the scripted model on a
small fixture repo, delays fake tool steps by about 1.5 seconds, and emits heartbeats no more often
than every five seconds. Without `--fake`, it uses the configured `.env` target and tools in a fresh
`runs/plug-<YYYYMMDD-HHMM>` directory with one issue, no pacing, a one-hour shift, and the same kill/
resume check; after the item is final it stops the shift and writes the report.

## judge-check

`node scripts/judge-check.mjs [--run-plug-test]` prints a table of the five criteria with
points, the checks behind them and evidence paths, and writes `runs/judge-check.json`. It reads the
repo and the `runs/` evidence; it only calls SonarQube if the server is reachable. It is a proxy
for the judges' scorecard, used to measure each iteration.
