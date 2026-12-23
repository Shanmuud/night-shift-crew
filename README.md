<img src="assets/icon.svg" width="64" height="64" alt="">

# Night Shift Crew

Built with Tirion, run on Omega, gated by SonarQube: Night Shift Crew's Omega agents work through a SonarQube backlog overnight and hand every code change to headless Tirion. Nothing is marked ready until the tests, a fresh SonarQube scan, the quality gate and the Gatekeeper all pass. The morning result is trustworthy because the crew never merges, records every effect, and reports rejection and failure as plainly as success.

## Latest overnight run

Run `runs/2026-12-22-2114` worked unattended on Moment.js 2.30.1 for **6.50 hours** (21:14–03:44 IST).

| Result               | Value                                                                     |
| -------------------- | ------------------------------------------------------------------------- |
| Work items           | 72: **42 ready**, 8 rejected by the gate, 22 skipped with a reason        |
| Sonar issues removed | 57 removed, 0 added (all 42 patches applied together, then rescanned)     |
| Target tests         | 3,871 tests and 162,849 assertions pass with all 42 patches applied       |
| Pull-the-plug        | 1 deliberate kill at 00:07; resumed at the same step, 0 duplicate effects |
| Tirion               | 50 runs, $0.73                                                            |
| Errors               | 1 transient `fetch failed`, recovered by retry                            |

Morning report: [`runs/2026-12-22-2114/morning-report.html`](runs/2026-12-22-2114/morning-report.html) ·
fix details: [`docs/sonar-fixes.md`](docs/sonar-fixes.md) · SonarQube Cloud: [quality gate on `main`](https://sonarcloud.io/project/overview?id=Shanmuud_night-shift-crew).

## Run the pull-the-plug test yourself

About 40 seconds. You need only Node.js 22.18 or later and git. No API keys, Docker, SonarQube or Tirion.

```sh
git clone <this repo> night-shift-crew && cd night-shift-crew
npm ci
npm run plug -- --fake
```

It starts a real crew process on a small fixture repo, with a scripted model and stand-ins for Tirion and
SonarQube. It hard-kills the process tree in the middle of the `sonar_check` step, starts the crew again and checks the evidence:

```text
PASS | resume identifies the same item and node | js-r1-src-target.js sonar_check
PASS | no completed node was repeated | none
PASS | no duplicate completed effects | none
PASS | item reached a final status | ready
PASS | kill target was reached | sonar_check
```

Real mode, `npm run plug`, does the same on the configured target (Moment.js here). It needs `.env` from
`.env.example`: an `OPENAI_API_KEY`, a SonarQube server with `SONAR_HOST_URL` and `SONAR_TOKEN`, Tirion on
`TIRION_BIN`, and the target in `TARGET_REPO` with its `node_modules` installed. It takes about 5 minutes. A passing
real runs are in [`runs/plug-2026-12-23-1252`](runs/plug-2026-12-23-1252) and [`runs/plug-2026-12-23-1327`](runs/plug-2026-12-23-1327) (with Omega's durable tool journal); last night's deliberate manual kill is in
[`runs/operator-notes.md`](runs/operator-notes.md).

## How it works

```mermaid
flowchart LR
  Scout[Scout] --> Fixer[Fixer]
  Fixer --> Tirion[Tirion]
  Tirion --> Gatekeeper[Gatekeeper]
  Gatekeeper --> Sonar[SonarQube gate]
  Sonar -->|all deterministic checks pass| Ready[ready branch]
  Sonar -->|any check fails| Rejected[rejected]
  Ready --> Reporter[Reporter]
  Rejected --> Reporter

  subgraph Durable recovery
    Effects[effects journal]
    Checkpoints[Omega checkpoints]
  end
  Scout -. records side effects .-> Effects
  Tirion -. checkpointed .-> Checkpoints
  Gatekeeper -. reconciles on resume .-> Effects
```

Scout fetches and prefilters SonarQube issues, adds deterministic source facts, then returns a `safe`, `attempt`, or `unsafe` verdict. Fixer turns one eligible issue into a constrained brief for Tirion in an isolated worktree. Gatekeeper runs tests, the diff guard, a fresh scan, and the quality gate; it can veto but cannot override a failed deterministic check. Reporter writes the final morning report.

## Trust rules

- The crew never merges or commits to the target base branch; passing candidates become `ready/<slug>` branches and patches for human review.
- Only Tirion edits target code. Every work item is one rule in one file.
- Ready requires passing target tests, diff guard, issue removal, no new Sonar issues, quality gate `OK`, and Gatekeeper approval.
- Unsafe work is skipped with a reason; failures and rejections remain in the log and report.
- GitHub is off by default. When enabled, the crew opens draft PRs only.

## Built with Tirion, runs on Omega

Tirion built this repository from the prompts in [`prompts/`](prompts/) and preserved its build transcripts in [`tirion-log/`](tirion-log/); commits retain `Tirion-Session:` trailers. At runtime, the crew invokes Tirion for each approved Fixer brief, rather than editing the target through another path.

The workflows use Omega's `defineWorkflow`, `agentStep` and `toolStep`, then run through `AgentWorkflowRunner` with a checkpoint saver and resume support. `FileMemoryStore` retains lessons between shifts, while a scripted model keeps offline tests deterministic. See the checked API notes in [`docs/reference/omega-notes.md`](docs/reference/omega-notes.md).

## Quick start

Prerequisites by mode: the offline tests and the fake plug test need only Node.js 22.18+ and git. A live shift also needs SonarQube (local via Docker, or SonarQube Cloud), the Tirion CLI and an OpenAI API key.

1. `npm ci`
2. `cp .env.example .env` (on PowerShell: `Copy-Item .env.example .env`), then add `OPENAI_API_KEY` and the required Sonar settings.
3. `node scripts/sonar-up.mjs --token`
4. `node scripts/seed-target.mjs`
5. `npm run shift`
6. `npm run status`
7. `npm run report`

For a supervised overnight process that restarts the crew after a crash, use `npm run night`.

### SonarQube Cloud

Create the project in SonarQube Cloud, add its `SONAR_TOKEN` as a repository secret, uncomment the
Cloud organization and project-key properties in [`sonar-project.properties`](sonar-project.properties),
and push to `main`.

## The pull-the-plug test

`npm run plug` exercises the configured target by hard-killing the crew mid-step and verifying resume, completed-step non-repetition, and no duplicated side effects. `npm run plug -- --fake` performs the same offline check with fake Tirion, fake SonarQube, and a scripted model; it takes about 40 seconds. Do not run either against a shift you need to preserve.

A crew killed close to the end of a shift and restarted after its end time resumes the same shift: it finishes the cut-off item, writes the morning report and stops. It never starts a new shift over an unfinished one. The real-mode run [`runs/plug-2026-12-23-1327`](runs/plug-2026-12-23-1327) passed with Omega's durable tool journal on: `sonar_check` was killed, resumed at `sonar_check`, and finished with 0 duplicate effects.

## Morning report

The report is written under `runs/<shift-id>/morning-report.md` and `.html`, with the current report available as [`runs/latest-report.html`](runs/latest-report.html) when a run creates it. It lists scanned, ready, rejected, skipped, and failed work; gate results; restart evidence; costs; and the Reporter narrative.

## Measuring it

`npm run judge` scores the repository against the hackathon criteria and writes its evidence to `runs/judge-check.json`. It measures workflow/checkpoint evidence, ready-item proof, Tirion and Sonar setup, trust constraints, and demo evidence; consult its output and `runs/` for run-dependent scores.

## Configuration

See [`.env.example`](.env.example) for every setting.

| Variable                                                              | Purpose                                                                                                                                            |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OPENAI_API_KEY` / `NIGHTSHIFT_MODEL`                                 | Select and authorize the Omega agent model; use `scripted` for offline tests.                                                                      |
| `TARGET_REPO` / `TARGET_BASE` / `TARGET_TEST_CMD` / `GIT_BIN`         | Select the protected target, its base branch, test command, and Git executable. Set `GIT_BIN` to an absolute operator-controlled path when needed. |
| `SONAR_MODE` / `SONAR_HOST_URL` / `SONAR_TOKEN` / `SONAR_PROJECT_KEY` | Configure local or Cloud SonarQube analysis.                                                                                                       |
| `MAX_ISSUES`, `MAX_EFFORT_MIN`, `MAX_DIFF_LINES`, `MAX_DIFF_FILES`    | Bound unattended work and its diff.                                                                                                                |
| `SHIFT_HOURS`, `RESCAN_MINUTES`, `HEARTBEAT_MINUTES`                  | Set shift duration, rescan cadence, and liveness logs.                                                                                             |
| `GITHUB_ENABLED`                                                      | Set to `1` only to publish ready candidates as draft PRs.                                                                                          |

## Repository map

- `assets/` — project artwork.
- `docs/` — design, demo, and Omega reference notes.
- `prompts/` — Tirion build prompts.
- `runs/` — shift logs, checkpoints, evidence, and morning reports.
- `scripts/` — Sonar setup, target seeding, supervision, recovery, and judging commands.
- `src/` — crew CLI, agents, workflows, guards, persistence, and integrations.
- `test/` — Node test suites and fixtures.
- `tirion-log/` — Tirion build transcripts.
- `workspace/` — the seeded target repository and isolated worktrees.

## Limits and honest notes

Local SonarQube Community has no branch analysis, so candidate commits are scanned into a separate project key; Cloud mode uses branch analysis. The Gatekeeper model can only veto. GitHub PRs are off by default.

Crash safety has two layers. Omega's durable tool journal (`checkpoints/<slug>.tool-journal.json`, one per workflow run) replays tool nodes that finished before a kill instead of running them again. A node cut off mid-run runs again only because every crew tool declares itself `readOnly` or `idempotent`. The idempotent ones are guarded by the crew's effects journal (`effects.jsonl`), which checks git and SonarQube before it repeats anything. Omega would otherwise refuse to repeat a tool whose effect is unknown.
