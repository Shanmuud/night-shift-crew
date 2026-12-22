Phase 4 of 6 of the Night Shift crew: the shift loop, the CLI and the morning report. Read
`docs/DESIGN.md` ("Shift files", "Shift loop", "Morning report") and look at `src/` (phases 1-3).
Plan first, then build.

## `src/shift.mjs`: `runShift({ config, now = () => new Date(), sleep })`
- **Start or resume.** Read `runs/current.json`. If it names a shift with status `running` whose
  `endsAt` is in the future, resume it: append `{ at, reason }` to `shift.json` `restarts[]`, and log
  `shift.resume` with a message such as
  `Picked up again after a stop at 03:12. Resuming moment-s7773-duration-valid at step 6/8 (sonar_check)`.
  The stop time is the last log line's timestamp. The item and step come from the ledger's
  in-progress item. Otherwise start a new shift (`shiftId` = local `YYYY-MM-DD-HHMM`,
  `endsAt` = start + `SHIFT_HOURS`) and log `shift.start` with the config summary (target, model,
  Sonar host, shift length; never a secret).
- Build `ctx` once (logger, effects, ledger, sonar, git, tirion, model, lessons) and run
  `ensureBaseline`.
- **Loop until `endsAt`**, each turn:
  1. Heartbeat when due (`HEARTBEAT_MINUTES`): log `heartbeat` with ledger counts, items attempted,
     time left.
  2. If the ledger has an `in_progress` item, run `runFixIssue` on it (it resumes from its checkpoint).
  3. Else if no sweep has run yet, a sweep is due (`RESCAN_MINUTES`), or the queue is empty and the
     last sweep found new items, run `runScoutSweep` with the next sweep number.
  4. Else if `attempted < MAX_ISSUES` and an item is queued, set it `in_progress` (attempt + 1) and
     run `runFixIssue`.
  5. Else idle: log `idle` once (not on every turn, so the log stays readable), then sleep until the
     next heartbeat or sweep.
  6. Pacing: after an item, sleep so that each item takes at least `MIN_MINUTES_PER_ISSUE`.
  An error inside an item: log `item.error` with the message, then set the ledger to `failed`, or back
  to `queued` when the error is transient (Tirion timeout, scanner or network error) and
  `attempt < MAX_ATTEMPTS`; a gate rejection is never retried. An error in the loop itself: log
  `loop.error`, sleep one minute, continue. Persist `shift.json` (counters, lastSweepAt, attempted)
  after every turn.
- On SIGINT or SIGTERM: log `shift.stop`, leave `current.json` as `running` so the next start
  resumes, and exit with code 130. A hard kill leaves no line; the resume message says so ("no stop
  line, the process was killed").
- **At the end:** log `shift.end`, write the morning report, set `current.json` status `ended`.
- `sleep` is injectable so tests run instantly. For tests, `SHIFT_HOURS` may be fractional.

## `src/report.mjs`: `writeMorningReport({ config, shiftId, model })`
It reads `log.jsonl`, `ledger.json`, `shift.json`, `effects.jsonl` and the Tirion transcripts.
Facts are computed **from the files, never from the model**:
issues and items scanned, queued, skipped (top 5 reasons with counts), ready (rule, file, issue
count, branch, patch path, Tirion session and cost, gate status, Gatekeeper note), rejected (each
failed check in plain words, such as "3 tests failed", "added 1 new Sonar issue: ...", "touched a test
file", "Gatekeeper: ..."), failed (error), restarts (stop time, resume time, item and step), duplicate
effects (should be none; say so), total Tirion cost and runtime, the shift's start, end and duration,
and the longest gap between log lines.
Then the Reporter agent writes its short narrative from a facts summary. If the model call fails, the
report says "Narrative unavailable: <reason>" and is still written.
Outputs:
- `runs/<shift>/morning-report.md`, starting with `# Night Shift report: <date>` and
  `Good morning. Here is what happened while you were asleep:`, then a bullet summary, then
  sections: Needs you, Ready for review, Rejected by the gate, Failures and restarts, Skipped,
  Quality gate, Cost and timing, and the narrative.
- `runs/<shift>/morning-report.html`: one self-contained page (inline CSS, no scripts from the
  network, works offline). It has a dark "night" header, a summary row of stat tiles, a timeline of
  the night (sweeps, fixes, restarts in amber, failures in red), and the same sections as cards, each
  ready item with its diff stats and a collapsible patch preview (first 60 lines). Escape all HTML
  from data. Keep it readable on a phone.
- `runs/latest-report.html`, a copy of the latest HTML report.

## `src/cli.mjs`
`node src/cli.mjs <command>`:
- `shift`: runs the shift (resumes if one is running).
- `scout`: one sweep only, then exits.
- `report [shiftId]`: writes the report for the latest or the given shift.
- `status`: prints the current shift, counts, the in-progress item and step, and time left.
- `help`.
Unknown commands print help and exit 2. Config errors print the message (never a stack trace for
them) and exit 1.

## Tests (offline, as in phase 3)
1. A short shift (`SHIFT_HOURS` = 0.01, an injected clock that advances on each `sleep`) on the
   fixture runs a sweep, fixes the items, writes heartbeats, ends, and writes both report files. The
   report contains "Good morning" and lists every ready item.
2. **Resume**: start a shift, stop it after the first item reaches `in_progress` (injectable hook),
   start again. The log has `shift.resume` naming the item and step, `shift.json` has one restart,
   and no effect key is done twice.
3. The report lists a rejected item with its reasons, and a restart.
4. The CLI's help and unknown-command exit code.
Run `npm test` until all pass.

Keep the code clean for SonarQube (cognitive complexity per function under 15, no duplication).
Do not build the scripts yet. Finish by listing files and the test result.

House rules (from review of earlier phases): write normal multi-line code with one statement per
line, formatted with `npm run format` (Prettier) before you finish. No function is longer than
about 40 lines or has a cognitive complexity over 15. Never put a secret on a command line or in a
log; pass secrets through the environment and use `src/redact.mjs` on any output you log. On Windows,
spawn Node scripts with `process.execPath`, and run configured command strings with `shell: true`.
If `npm` is blocked in your shell, use `npm.cmd`.

Also fix these in `src/workflows/fix-issue.mjs` (found in review):
- `decide` saves the Gatekeeper verdict in the ledger as `gate`. Save it as `gatekeeper`
  (`{ verdict, note }`), and save the SonarQube result as `sonar`
  (`{ targetGone, introduced, remaining, gateStatus }`), so the report can show both.
- The worktree effect key is `<slug>:worktree` for every attempt, but `decide` removes the worktree.
  A retried item would then skip creating it. Make the key `<slug>:worktree:<attempt>` (and do the
  same for `cleanup`).
- The Gatekeeper input is unlabeled text. Give it Markdown sections: `## Brief`, `## Diff`,
  `## Tests` (passed, plus the output tail), `## Diff guard`, `## SonarQube` (target gone,
  introduced issues, gate status).
