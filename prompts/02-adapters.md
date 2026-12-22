Phase 2 of 6 of the Night Shift crew. Read `docs/DESIGN.md` again: the "Target" and "Unit of work"
sections are new. Phase 1 modules are in `src/`. Plan first, then build.

## First, two fixes to phase 1

- `src/ledger.mjs`: allow `rejected -> queued` and `failed -> queued` (a transient retry; the caller
  decides when) and `in_progress -> queued` (an attempt abandoned at a crash, then retried). Add tests.
- Delete `test/index.mjs` and `test/package.json`. `node --test test/` finds `*.test.mjs` itself.
- Add the new config values to `src/config.mjs` and `.env.example`: `SONAR_SOURCES` (default `src`),
  `MAX_ISSUES_PER_ITEM` (default 10). Change the `TARGET_TEST_CMD` default to `npx grunt test:node`.

## Then build the adapters. Every function that changes the world must be safe to call twice.

### `src/git.mjs` (use `execFile("git", args, { cwd })`, never a shell string)
- `headSha(dir)`, `currentBranch(dir)`.
- `ensureWorktree({ repo, base, branch, dir })`: if `dir` already is a worktree on `branch`, return
  `{ dir, baseSha, reused: true }`. Otherwise run `git worktree add -B <branch> <dir> <base>`
  (prune stale worktree entries first) and return `{ dir, baseSha, reused: false }`.
- `linkNodeModules(repo, dir)`: if `<repo>/node_modules` exists and `<dir>/node_modules` does not,
  create a directory junction on Windows (`fs.symlink(target, path, "junction")`) or a symlink elsewhere.
- `findCommitWithTrailer(dir, base, trailer, value)`: the sha of a commit in `base..HEAD` whose
  message has the line `<trailer>: <value>`, or null.
- `commitAll(dir, message)`: stage everything except `node_modules`, `build` and `.scannerwork`, commit,
  return the new sha; return null when nothing changed.
- `diffSummary(dir, base)`: `{ files: [{ path, added, removed }], added, removed, text }` (`--numstat`
  plus the unified diff, text capped at 20,000 characters).
- `ensureBranch(repo, name, sha)`: create or move the branch; no-op when it already points at `sha`.
- `writePatch(repo, base, sha, outFile)`: `git format-patch --stdout base..sha` into `outFile`.
- `removeWorktree(repo, dir)`: `git worktree remove --force`, keep the branch; no-op when gone.

### `src/sonar.mjs`
These shapes were checked against SonarQube Community 26.12 at `http://localhost:9000`:
- `GET /api/issues/search?componentKeys=<key>&resolved=false&types=CODE_SMELL,BUG&ps=500&p=<n>`
  returns `{ total, issues: [{ key, rule, severity, component: "<key>:src/lib/x.js", line,
  message, effort: "10min", type, textRange: { startLine, endLine } }] }`. Page until all are read.
- `GET /api/qualitygates/project_status?projectKey=<key>` (cloud adds `&branch=<b>`) returns
  `{ projectStatus: { status: "OK"|"ERROR"|"NONE", conditions: [...] } }`.
- `GET /api/ce/task?id=<id>` returns `{ task: { status: "PENDING"|"IN_PROGRESS"|"SUCCESS"|"FAILED"|"CANCELED" } }`.
- `GET /api/rules/show?key=<rule>` returns `{ rule: { name, htmlDesc or descriptionSections } }`.
- Auth: HTTP basic with the token as the user name and an empty password.
- The scanner: `npx --yes @sonar/scan -Dsonar.host.url=... -Dsonar.token=... -Dsonar.projectKey=...
  -Dsonar.sources=<SONAR_SOURCES> -Dsonar.scm.disabled=true` run in the checkout. It writes
  `.scannerwork/report-task.txt` with a `ceTaskId=<id>` line: read the task id from there, then poll
  `api/ce/task` until it finishes (timeout 10 minutes). A scan of the target takes about 30 seconds.

Build: `createSonar(config, { fetchImpl = fetch, run = execFile })` with `searchIssues(projectKey)`,
`qualityGate(projectKey, branch?)`, `ruleInfo(ruleKey)` (cached), `scan({ dir, projectKey, branch? })`
(returns `{ taskId, status }`), `groupIntoItems(issues, max)` (one item per rule + file path, sorted by
issue count, each item `{ slug, rule, file, issues: [...], effortMin, severity }`, slug from rule and
path, filesystem-safe), and `compareIssues(baseline, candidate, item)` returning
`{ targetGone: boolean, remaining: [...], introduced: [...] }`, where issues match on
rule + file path (the component without the `<key>:` prefix) + message, counted as multisets, line
numbers ignored. In local mode the candidate project key is `<SONAR_PROJECT_KEY>-candidate`; in cloud
mode it is the main key with `branch`.
When `FAKE_SONAR=1`, `createSonar` returns a fake with the same interface: issues come from a JSON
file (`FAKE_SONAR_ISSUES`, an array of issues as above), `scan` reads the checkout and treats an issue
as fixed when its line contains the text `nightshift-fixed`, and the gate is always `OK`.

### `src/tirion.mjs`
Tirion 0.6 was checked on this machine:
`tirion -C <dir> --prompt @<file> --access workspace` runs one headless turn and exits 0 on success.
Stdout (when redirected) holds the answer, then lines like
`tool: apply_patch, src/lib/x.js` and a summary
`tirion: completed in 9s, 1 tool call, 1 file, gpt-5.6-terra, 18,589 input and 92 output tokens, $0.03, session sess_e3f993eefb87cdaa`.
Build `runTirion({ config, dir, briefFile, transcriptFile, log })`: spawn `config.tirionBin` without a
shell, add `--build-base-model <TIRION_MODEL>` when set, capture stdout and stderr into
`transcriptFile` (headed by the brief text and the exact command), kill the whole process tree on
timeout (`taskkill /PID <pid> /T /F` on Windows, `SIGKILL` elsewhere), and return
`{ exitCode, timedOut, sessionId, costUsd, toolCalls, filesTouched: [...], durationSec, answer }`
parsed from the output (fields are null when absent; never throw on a parse miss).
When `FAKE_TIRION=1` it runs no process: it reads `<briefFile>.json` (`{ file, lines: [n...] }`),
appends ` // nightshift-fixed` to each listed line of that file in `dir`, writes a transcript that
says it was the fake, and returns the same shape with `sessionId: "fake"`.

### `src/model.mjs`
`createModel(config, { scriptedResponder } = {})`: `NIGHTSHIFT_MODEL=scripted` returns
`scriptedModel` from `@future-agi/omega-core/testing` with enough turns for a whole shift
(each turn calls `scriptedResponder(request)`); otherwise `createProviderFromModel(config.model)`.
See `docs/reference/omega-notes.md`.

## Tests
`node:test` tests for each module: git functions against a temp repo made in the test (commit,
worktree twice, trailer lookup, patch, remove twice), sonar with a stub `fetchImpl` and the fake mode,
`groupIntoItems` and `compareIssues` cases (line moved but same issue = not introduced; a new message
= introduced), tirion in fake mode plus the output parser on the sample summary above, model in
scripted mode. Run `npm test` until everything passes (use `npm.cmd` if `npm.ps1` is blocked).

Keep the code clean for SonarQube: small functions, no duplication, no empty catch, JSDoc on exports.
Do not build agents, workflows, the shift loop or scripts yet. Finish by listing files and the test result.
