Fixes from a live run of the phase 2 adapters against the real SonarQube server and Moment.js on
Windows. Read `src/sonar.mjs`, `src/tirion.mjs`, `src/workflows/` and `src/config.mjs` first. Plan
first, then fix. Keep every existing test passing and add a test for each fix.

0. **Readability first.** Several files in `src/workflows/` and `src/agents/` put whole functions
   on one line (up to 2,000 characters). People read this code, and judges review it. Add
   `prettier` as a dev dependency with a `.prettierrc` (`printWidth: 110`, double quotes, semicolons,
   `trailingComma: "none"`), add an npm script `"format": "prettier --write src scripts test"`, and run
   it. Then refactor by hand so no function is longer than about 40 lines and none has a cognitive
   complexity over 15: the `fix-issue` steps become one named function per step (for example
   `prepareWorktreeStep`, `tirionFixStep`), each with a JSDoc line. From now on, write normal
   multi-line code with one statement per line.
1. **The scanner fails on Windows.** `execFile("npx", ...)` gives `spawn npx ENOENT`, because `npx`
   is `npx.cmd` there. Run the scanner as `process.execPath` with the local scanner script instead:
   resolve `@sonar/scan/bin/sonar-scanner.js` through `createRequire(import.meta.url).resolve(...)`
   from the package's `package.json` directory (the package is ESM; resolve
   `@sonar/scan/package.json`, then join `bin/sonar-scanner.js`). This was checked to work:
   `node <repo>/node_modules/@sonar/scan/bin/sonar-scanner.js -Dsonar.host.url=... -Dsonar.projectKey=... -Dsonar.sources=src -Dsonar.scm.disabled=true`
   with the token in the `SONAR_TOKEN` environment variable. It wrote
   `.scannerwork/report-task.txt` with `ceTaskId=...` and took 52 s on Moment.
2. **A secret leaked into an error.** The failed spawn's error message contained the full command
   line, including `-Dsonar.token=squ_...`. Never put the token on a command line: pass it only as
   `SONAR_TOKEN` in the child's env. Add `src/redact.mjs` with `redact(text, secrets)`, which replaces
   each non-empty secret (Sonar token, OpenAI key, any env value whose name ends in `_KEY`, `_TOKEN`
   or `_SECRET`) with `***`. Use it on every error message and output that reaches the log, a
   transcript or the console (scanner output, Tirion output, test output, caught errors).
3. **The test command fails on Windows the same way.** `TARGET_TEST_CMD` (`npx grunt test:node`)
   is a command string from config. Run it through the platform shell on purpose (`shell: true`,
   with the cwd set to the worktree), with a timeout that kills the process tree, and capture
   the last 4,000 characters of output for the Gatekeeper and the report. Do the same wherever another
   configured command string runs.
4. **Test files are in `src/`.** Moment keeps its tests under `src/test/`. The prefilter must skip
   any path that has a `test`, `tests`, `__tests__`, `spec` or `fixtures` segment, or a
   `.test.` / `.spec.` file name. Make sure `groupIntoItems` callers apply this. Also exclude test
   paths from the candidate scan's comparison input, so a fix is never judged on test-file issues.
5. **Scan time.** A scan of Moment takes about 50 s, then the compute task needs a few more seconds.
   Make sure the `ce/task` poll waits with a 2 s interval and the scan timeout is at least 10 minutes.

Run `npm test` until everything passes. Finish by listing what changed.
