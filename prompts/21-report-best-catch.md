Morning report polish (`src/report.mjs`, its Reporter agent prompt, and tests). The report must stay honest:
every sentence comes from the ledger, log, effects or an evidence file; nothing is hardcoded about a specific run.
Regenerate nothing yourself; the operator will run `npm run report`.

1. `runs/latest-report.html` is a copy of the shift's HTML placed one folder up, so its relative links
   (`ready-fixes.md`, patch paths, anything relative to the shift folder) 404. When writing the copy, rewrite those
   links to point into `<shiftId>/` (or write the copy with a `<base href="<shiftId>/">`; pick the simpler one that
   keeps every link working, and test it).
2. `fallbackNarrative` (and any facts it uses) must say how many rejections were Gatekeeper vetoes after every
   automatic check passed. Today that line is dropped because the ledger has no `tests.passed`. Use the same
   rejection-kind logic the "Rejected by the gate" card already uses (derived from `reasons`), so the two never disagree.
3. "Best catch of the night" callout near the top of the HTML (and a short section in the Markdown): pick, from the
   data, the most instructive refusals. Priority: (a) a Gatekeeper veto after every automatic check passed (quote
   the Gatekeeper, name the file); (b) a fix that introduced a new Sonar issue or failed the gate (rule and line,
   e.g. "Sonar found 1 new issue (javascript:S3500, line 50); gate ERROR"). Show at most two, one line each plus the
   quote. If there are no rejections, omit the callout entirely.
4. Behaviour-sensitive ready rows (`<details class="ready-row" open>`): open only the first 3 by default, the rest
   collapsed but still marked behaviour-sensitive with the badge visible in the summary line.
5. Optional evidence file `<shiftDir>/combined-check.json` (written by the operator after the shift; schema: `by`,
   `checkedAt`, `patchesApplied`, `patchesTotal`, `tests.{tests,assertions,failed}`, `sonar.{removed,added}`). If it
   exists and parses, show one line under the headline stats, clearly labelled as the operator's check, e.g.
   "Operator check after the shift: all 42 patches applied together — 3,871 tests pass, 57 Sonar issues removed,
   0 added." If missing or malformed, show nothing. Include it in the Markdown too.
6. Reporter voice: tighten the Reporter agent's instructions for a crisp, dry teammate voice: short sentences, no
   exclamation marks, no hype words ("amazing", "great job", "successfully"), lead with what the reader must do. Keep
   the existing validation and deterministic fallback; make the fallback follow the same voice.

Tests: link rewrite for latest-report; fallback mentions Gatekeeper vetoes from `reasons`-derived kinds; best-catch
picks the veto first and omits itself with no rejections; only 3 risky rows open; combined-check line present /
absent / malformed. House rules: small functions, lines under 120 characters, no regex with nested or adjacent
unbounded quantifiers, never assign a for-loop counter in its body, Prettier on changed files. Run only the test
files you touch; do not run the full suite, the plug or supervisor scripts.
