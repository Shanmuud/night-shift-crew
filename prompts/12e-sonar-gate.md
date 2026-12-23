SonarQube on project `nightshift-crew` (master) now fails its quality gate on new_violations: two issues
came from prompt 12. Fix both; behaviour must not change.
1. `javascript:S1534` (bug) at `src/report.mjs:388`: "Duplicate name 'idle time'." The Reporter facts
   object in `reporterFacts` defines the key `"idle time"` twice (lines ~381 and ~388). Keep one.
2. `javascript:S8786` at `src/report.mjs:449` in `narrativeSentences`:
   `.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/gu)` is super-linear. Replace it with a single linear pass over
   the characters that splits the text into sentences the same way: a sentence ends at a run of `.`,
   `!` or `?` that is followed by whitespace or the end of the text; trailing text without an end mark
   is the last sentence; keep the same trimming the callers expect. Pin the current results first with
   tests on: "One. Two! Three?", "No end", "3.5 is fine. Next.", "Wait... what?", "", "a.b. c".
Also fix `package.json`: the `sonar` script runs `node scripts/sonar-scan.mjs` without loading `.env`,
so `npm run sonar` fails with "SONAR_HOST_URL is required" unless the shell exports it. Use
`node --env-file-if-exists=.env scripts/sonar-scan.mjs` like the other scripts.
Touch only `src/report.mjs`, `test/report.test.mjs` and `package.json`. Prettier on changed files.
You may run `node --test test/report.test.mjs`. Do not run the full suite.
