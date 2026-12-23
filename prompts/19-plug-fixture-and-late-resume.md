Two bugs, found by judges' fresh-clone runs of `npm run plug -- --fake`.

A. Crew bug, `src/shift.mjs` `loadShift`: it resumes only when `current.status === "running"` AND
   `endsAt > now`. If the crew is killed near the end of a shift and restarted after `endsAt` (supervisor restart,
   or the fake plug test's 36-second shift), it starts a BRAND-NEW shift (new id, new full length) and the cut-off
   item is orphaned `in_progress`. Fix: a `running` shift whose `endsAt` has passed is still resumed (`resumed: true`,
   same id). In that case the shift must not start new work or new Scout sweeps: it resumes only the item(s) still
   `in_progress` from their checkpoints, lets them reach a final status, then wraps up exactly like a normal end
   (morning report, status complete, the usual end log line). Log one clear line, e.g. "Restarted after the shift's
   end time: finishing <slug> before wrapping up." Read `runShift` and the main loop first; keep changes small.
   Tests (offline, scripted/fake, no child processes): restart with `current.json` running and `endsAt` in the
   past plus one `in_progress` item with a checkpoint -> same shiftId, item reaches a final status, no new sweep,
   report written, status complete. And restart past endsAt with no in_progress item -> wraps up, no new shift.

B. `scripts/pull-the-plug.mjs` fake fixture: `fakeFixture` runs `git init <target>` with no branch, but
   `shiftEnvironment` hardcodes `TARGET_BASE: "master"`. With `init.defaultBranch=main` in the user's git config the
   crew finds no work. Do not depend on the user's git config: right after init run
   `git symbolic-ref HEAD refs/heads/main` (works on every git version), and set `TARGET_BASE: "main"`.
   Also make the fixture's git commands ignore global/system config that could change behaviour where reasonable
   (e.g. pass `-c init.defaultBranch=main` and `-c commit.gpgsign=false` on init/commit). Test: build the fixture
   with `GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=init.defaultBranch GIT_CONFIG_VALUE_0=main` and with value `master`
   in the env passed to git; in both, the fixture's HEAD branch is `main` and has one commit. (Export `fakeFixture`
   if needed; clean up its temp dir in the test.)

Keep `SHIFT_HOURS: "0.01"` in the fake environment: with fix A a restart after the end time is handled correctly,
and that is the behaviour the test should prove. House rules: small functions, no line over 120 characters, no
regex with nested or adjacent unbounded quantifiers, never assign a for-loop counter in its body, Prettier on
changed files. Run only the test files you touch; do not run the full suite, the plug or supervisor scripts.
