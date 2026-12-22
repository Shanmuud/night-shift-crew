Fix the SonarQube issues in this repository (project `nightshift-crew`) that the crew's own Scout
refused to fix unattended. Work only in this checkout, on its current branch. Plan first, then fix.

SonarQube found these on its first analysis of this repo. The crew's self-shift is handling the
`S8786` regex items through its normal gate; these four are left to you because the Scout called
them unsafe or BLOCKER:

1. **BLOCKER `javascript:S2189`** at `src/shift.mjs:207`: "'stopRequested' is not modified in this
   loop." The flag is set by a signal handler, which SonarQube cannot see. Restructure so the
   intent is explicit and the rule is satisfied: for example, keep the stop state in an object
   (`const stop = { requested: false }`) or check a function (`isStopRequested()`) in the loop
   condition, keeping exactly the same behaviour for SIGINT and SIGTERM.
2. **`javascript:S5850`** at `src/workflows/scout-sweep.mjs:27` and `:32`, `src/sonar.mjs:14` and
   `src/workflows/fix-issue.mjs:80`: "Group parts of the regex together to make the intended operator
   precedence explicit." These regexes decide which paths count as tests and which files a fix may
   touch, so the behaviour must not change at all.

Method, because these decide what the crew is allowed to touch:
- **Before** you change any regex, write unit tests that pin its current behaviour on at least
  12 paths each (test dirs at the start, middle and end of a path; `.test.` and `.spec.` names;
  `package.json`, `package-lock.json`, `.env`, `x.config.js`; near misses such as `contest.js`,
  `latest/`, `specification.md`, `src/testing.js`). Run them and see them pass on the old regex.
- Then add explicit grouping, run the same tests, and keep them passing. If a test shows a
  difference, the old behaviour wins.
- Keep every other test passing (`npm test`), and format with Prettier.

Do not run `scripts/pull-the-plug.mjs` or `scripts/supervise.mjs`. Finish by listing each issue,
what you changed, and the test result.
