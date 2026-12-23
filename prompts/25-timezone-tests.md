`npm test` fails on Linux CI (GitHub runners use TZ=UTC) and for anyone outside India: 2 tests in
`test/report.test.mjs` fail under TZ=UTC and TZ=America/Los_Angeles, pass under Asia/Kolkata:
- "morning report makes ready work concise and distinguishes refusal and restart facts"
- "morning report falls back to concise facts for a run-on Reporter note"
Cause: the operator-notes fixtures (around lines 402-403 and 693) hard-code IST wall-clock times such as
"- 2025-12-23 05:29:00 operator: ...", while the restart fixtures are UTC instants ("...T23:59Z"). Production
`localTimestamp()` in `src/report.mjs` correctly parses operator notes in the machine's LOCAL time (operators write
their own local time), so outside IST the note misses the 3-minute window and the restart is reported as a crash.

Fix the TESTS only; do NOT change `src/report.mjs` or the rule that notes are in local time. Add a small test helper
that formats a Date (or an offset from the fixture's restart instant) as local `YYYY-MM-DD HH:MM:SS` (pad with
zeros; use getFullYear/getMonth/getDate/getHours/getMinutes/getSeconds), and build every operator-note fixture line
from the restart instant it belongs to, keeping the same relative offsets the current fixtures intend (work out
each offset from the IST time minus the UTC instant: IST = UTC+05:30). Grep all of `test/` for other hard-coded
local wall-clock times compared against UTC instants and fix them the same way. Prettier on changed files; run only
`node --test test/report.test.mjs` (and any other file you touch).
