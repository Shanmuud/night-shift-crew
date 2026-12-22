Phase 5 of 6 of the Night Shift crew: the operator scripts. Read `docs/DESIGN.md` ("Pull-the-plug
test", "judge-check") and the code in `src/`. Plan first, then build. Scripts are ESM in `scripts/`,
share helpers through `scripts/lib/` when useful, and must work on Windows and Linux.

## `scripts/sonar-up.mjs`
Starts local SonarQube Community in Docker if it is not running: container `nightshift-sonar`,
image `sonarqube:community`, port 9000, named volumes for data and extensions,
`SONAR_ES_BOOTSTRAP_CHECKS_DISABLE=true`, `--restart unless-stopped`. Reuse a container that exists.
Wait until `GET /api/system/status` says `UP` (timeout 5 minutes). With `--token`, also generate a user
token through `POST /api/user_tokens/generate`, using admin credentials from `SONAR_ADMIN_PASSWORD`
(on a fresh server, change the default `admin` password to it first). Print the `.env` lines to add;
never write secrets to any file in the repo.

## `scripts/seed-target.mjs`
Clones `https://github.com/moment/moment.git` at tag `2.30.1` (depth 1) into `TARGET_REPO`
(default `workspace/target`) unless it already exists, runs `npm install --ignore-scripts`, adds
`.scannerwork/` to its `.git/info/exclude`, and prints the next steps. `--repo <url> --ref <tag>`
override the defaults.

## `scripts/pull-the-plug.mjs`
The crash test from the spec, with a readable live narration for the demo video:
1. Options: `--fake` (offline: `NIGHTSHIFT_MODEL=scripted FAKE_TIRION=1 FAKE_SONAR=1` on a temporary
   fixture repo with a fake issues file and its own temporary `RUNS_DIR`, `MIN_MINUTES_PER_ISSUE=0`),
   `--at <node>` (default `sonar_check`), `--after <n>` (kill at the n-th time that node starts,
   default 1), `--runs-dir`.
2. Start `node src/cli.mjs shift` as a child process with the right env (forward its output, prefixed
   `[crew]`). Watch the shift's `log.jsonl` until a `step.start` line for the node appears.
3. Print `PULLING THE PLUG at <time>: <slug> step i/8 <node>` and kill the whole process tree hard
   (`taskkill /PID <pid> /T /F` on Windows, `process.kill(-pid, "SIGKILL")` with a detached process
   group elsewhere). No graceful shutdown.
4. Wait 3 seconds, then start the shift again. Watch for `shift.resume`.
5. Let the resumed shift finish that item (until its ledger status is final), then stop it (in `--fake`
   mode, let the short shift end on its own).
6. Verify and print a pass/fail table:
   - the resume line names the same item and node;
   - nodes that finished before the kill did not run again for that item (compare the `step.start`
     lines before and after the kill: after the resume, the first `step.start` for the item is the
     killed node, not an earlier one);
   - no effect key has two `done` lines (`effects.duplicates()`);
   - the item reached a final status.
   Exit 0 only if all pass. Also write `runs/<shift>/pull-the-plug.json` with the evidence.

## `scripts/judge-check.mjs`
Scores the repo against the five hackathon criteria. Every check has points, pass/fail and an
evidence string (a path or a number). Print a table per criterion and a total out of 100. Write
`runs/judge-check.json`. Options: `--run-plug-test` (runs `pull-the-plug.mjs --fake` and uses its
result), `--json`.

1. **Tirion + SonarQube (25)**
   - 5: `prompts/` has at least 5 prompt files and `tirion-log/` has a transcript for each, ending in a
     Tirion `completed` line.
   - 5: at least 5 commits in `git log` carry a `Tirion-Session:` trailer.
   - 5: `sonar-project.properties` exists for this repo.
   - 5: SonarQube reachable at `SONAR_HOST_URL` and this repo's project (key from
     `sonar-project.properties`) has quality gate `OK` (skip with 0 points and "server unreachable"
     when it cannot connect).
   - 5: `docs/sonar-fixes.md` exists and lists at least one fixed issue in this repo.
2. **Omega (25)**
   - 5: at least 3 agent modules in `src/agents/` with distinct `ROLE`s, and both workflow modules
     import from `@future-agi/omega-core`.
   - 5: some shift in `runs/` has a checkpoint history with at least 8 supersteps for one item.
   - 5: the plug test passed (from `--run-plug-test`, or from the newest `pull-the-plug.json`).
   - 5: no duplicate `done` effect keys across all shifts.
   - 5: the longest shift lasted at least 6 hours, with no log gap over 15 minutes (report the actual
     duration and the largest gap).
3. **Work together (20)**
   - 8: every `ready` item in every ledger has a Tirion transcript with a session id and a gate
     result with `targetGone` true, no introduced issues and gate `OK`.
   - 6: zero `ready` items whose gate or tests failed (the deterministic rule held).
   - 6: the Scout read real SonarQube issues: some shift's `baseline.json` has at least 20 issues and
     its ledger has at least 10 items.
4. **Trust (20)**
   - 5: no commit on the target's base branch was made by the crew (`git log <base>` in
     `TARGET_REPO` has no `Nightshift-Issue:` trailer).
   - 5: some ledger has `skipped` items, each with a reason.
   - 5: every morning report that exists has a "Rejected" or "Failures" section, and it lists the
     rejected or failed items of its ledger (honesty).
   - 5: `GITHUB_ENABLED` is off or only draft PRs were opened (scan the log for `pr.create` lines
     with `draft: true`), and no merge command appears anywhere in `src/`.
5. **Demo (10)**
   - 5: `docs/DEMO.md` exists with a shot list that includes the pull-the-plug test.
   - 5: some `morning-report.html` exists.

## Tests
Unit-test the judge-check scoring functions on a temp directory with fake evidence (a passing and a
failing case per criterion), and the pull-the-plug log-reading helpers. Run `npm test` until all pass.
Then run `node scripts/pull-the-plug.mjs --fake` once for real and fix whatever breaks until it
passes. Paste its final table in your answer.

Keep the code clean for SonarQube. Finish by listing files, the test result and the plug-test table.

House rules (from review of earlier phases): write normal multi-line code with one statement per
line, formatted with `npm run format` (Prettier) before you finish. No function is longer than
about 40 lines or has a cognitive complexity over 15. Never put a secret on a command line or in a
log; pass secrets through the environment and use `src/redact.mjs` on any output you log. On Windows,
spawn Node scripts with `process.execPath`, and run configured command strings with `shell: true`.
If `npm` is blocked in your shell, use `npm.cmd`.
