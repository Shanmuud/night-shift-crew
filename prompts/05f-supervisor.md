Add a supervisor so a crashed shift restarts on its own. Read `src/cli.mjs`, `src/shift.mjs` and
`scripts/lib/process.mjs`. Plan first, then build.

`scripts/supervise.mjs` (npm script `"night": "node --env-file-if-exists=.env scripts/supervise.mjs"`):
1. Runs `node src/cli.mjs shift` (with `process.execPath`, the same env, output passed through) in a
   loop until the shift has ended: `runs/current.json` (under `RUNS_DIR`) has status `ended`.
2. When the child exits for any other reason (a crash, an out-of-memory kill, an operator
   `taskkill /F`), it waits `SUPERVISOR_BACKOFF_SEC` (default 15 s, doubling to at most 5 minutes after
   repeated fast failures, and back to 15 s after a run that lasted over 10 minutes), then starts it
   again. The shift resumes from its checkpoints.
3. It appends one line per event to `runs/<shiftId>/supervisor.log` and to the shift's own log through
   `createLogger` with agent `supervisor`: `supervisor.start`, `supervisor.child-exit` (exit code or
   signal, and how long the child ran), `supervisor.restart`, `supervisor.done`. Messages are plain:
   `Crew process exited with code 1 after 2h 13m; restarting in 15 s.`
4. It stops after `SUPERVISOR_MAX_RESTARTS` (default 20) restarts in one shift, logs why, and
   exits 1.
5. SIGINT or SIGTERM to the supervisor forwards the signal to the child, waits for it, and exits
   without restarting.
6. Add the `night` script and the two variables to `.env.example`. Put the restart decision logic
   (backoff and when to stop) in pure functions and unit-test them. Do not spawn real shifts in
   the tests.

The morning report should count supervisor restarts: `src/report.mjs` lists each
`supervisor.child-exit` and `supervisor.restart` under "Failures and restarts", next to the
existing `shift.resume` lines.

House rules: normal multi-line code, Prettier, small functions. Do not run
`scripts/pull-the-plug.mjs` or `scripts/supervise.mjs` yourself (child processes hang in your
sandbox). Finish by listing changes and the test result.
