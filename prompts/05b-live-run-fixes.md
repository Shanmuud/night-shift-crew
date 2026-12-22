Fixes from the first live shift: real model, real Tirion and real SonarQube on Moment.js, on
Windows. Read the files named below before you change them. Plan first, then fix. Add or adjust a
test for each fix, and keep every test passing.

What happened: the Scout swept 72 items and gave good reasons. The first item went through `brief`
and `tirion_fix` (Tirion made the right 6-line change), then failed at `commit`, and the shift log
said only "Issue workflow failed."

1. **`commitAll` fails** (`src/git.mjs`). `git add --all -- . :(exclude)node_modules ...` exits 1
   with "The following paths are ignored by one of your .gitignore files: build, node_modules". The
   exclude pathspecs name ignored paths, which git refuses. Use plain `git add --all` (the target's
   `.gitignore` already ignores `node_modules` and `build`, and `.scannerwork/` is in
   `.git/info/exclude`). Then check `git diff --cached --name-only`: if it lists anything under
   `node_modules/`, `build/` or `.scannerwork/`, unstage it.
2. **The real error was lost** (`src/shift.mjs`, `runItem`). The workflow result has
   `status: "failed"`, and the error string is on the failed step (`result.steps[].error`, with
   `nodeId`), not on `result.error.message`. Log `item.error` with
   `Issue <slug> failed at step <i>/8 <node>: <error, redacted, first 300 chars>`, and save `error` and
   `failedStep` in the ledger. Apply the same rule wherever a workflow result is checked.
3. **Moment's tests cannot run in a deep worktree on Windows.** Moment's `qtest` task passes every
   test file's absolute path to a child process, so a long worktree path exceeds the Windows
   command-line limit (`spawn ENAMETOOLONG`). The same suite in a worktree at `C:\nsw\t1` passed
   3,871 tests. So:
   - the `WORKTREES_DIR` default becomes `C:\nsw` on Windows and `workspace/worktrees` elsewhere;
   - each worktree folder is named `w-<first 8 hex chars of sha1(slug)>` (keep the branch name
     `nightshift/<slug>`);
   - `.env.example` explains why.
4. **The Tirion summary is on stderr** (`src/tirion.mjs`). Tirion prints
   `tirion: session sess_...`, `tool: ...` lines and the final summary
   (`tirion: completed in ...` or `tirion: incomplete after 1m 06s, 8 tool calls, 2 failed, 2 files,
   gpt-5.6-terra, ..., $0.08, session sess_8f4a2ec11a3b783b`) on **stderr**, and the answer on stdout.
   Parse both streams. Add `outcome: "completed" | "incomplete" | "unknown"` to the result.
5. **The brief must tell Tirion not to run the test suite.** Tirion ran `npm test` itself, failed
   (see 3) and ended `incomplete`. Add this constraint to the Fixer's instructions and to every
   brief: "Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you.
   Only edit the file." Also start every brief with one line saying which file and rule it is for.
6. **Readable log lines.** The Scout's per-item lines show only the reason. Write
   `<verdict> <slug> (<n> issues): <reason>`. The sweep's step lines say `step 0/4 final`: count
   steps 1..N for real nodes only, and skip the `final` node in `step.start` lines. Every fix-issue
   line names the slug: `step 3/8 tirion_fix <slug>`. Tirion lines include the session id and
   cost when done: `Tirion finished <slug>: completed, 6 lines, $0.08, sess_...`.
7. **A detached target base.** The target is a tag checkout (detached HEAD), so `TARGET_BASE` came
   out as `HEAD`. `scripts/seed-target.mjs` must create and check out a local branch `main` at the
   tag, and when `TARGET_BASE` is unset, config uses the target's current branch, or fails with a
   clear message if HEAD is detached.
8. **The CLI never runs on Windows** (`src/cli.mjs`, and every script with the same check). The
   "is this the main module" test compares `import.meta.url` with
   `new URL(process.argv[1], "file:").href`. On Windows the argv path `C:\...` parses `C:` as a URL
   scheme, so `main()` never runs and the process exits 0 silently. Use
   `import.meta.url === pathToFileURL(process.argv[1]).href` (from `node:url`). Search all of `src/`
   and `scripts/` for the pattern and fix every copy. Add a test that spawns `node src/cli.mjs help`
   and expects the help text.

House rules: normal multi-line code, `npm run format` (or `node node_modules/prettier/bin/prettier.cjs
--write src scripts test`) before you finish, small functions, no secrets on command lines or in
logs. Finish by listing what changed and the test result.

9. **The plug test can hang forever** (`scripts/pull-the-plug.mjs`). Because of 8, the child shift
   exited at once without writing a log, and the script waited forever for a `step.start` line. Every
   wait needs a timeout: wait at most 120 s (fake) or 30 min (real) for the kill point, notice
   when the child exits early (fail with its exit code and the last lines of its output), and give
   the whole test an overall deadline. After fixing 8, run `node scripts/pull-the-plug.mjs --fake`
   and make it pass. Paste its final table.
