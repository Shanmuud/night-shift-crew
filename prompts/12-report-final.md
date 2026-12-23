Final polish of the morning report (`src/report.mjs`, `src/agents/reporter.mjs`, tests). It competes for
a "best morning report" prize: short, honest, memorable, actionable. Every number and claim must be
traceable to the run files. Plan first, then build. Real data: runs/2026-12-22-2114 (42 ready, 8
rejected, 22 skipped, 1 restart, $0.73 over 50 Tirion runs).

## 1. "Needs you" is 42 items long. Make it short and actionable.
Markdown and HTML:
- First line: `Review 42 ready fixes (57 Sonar issues). Nothing is merged; you decide.`
- **Behaviour-sensitive first**: list each one (file, rule name, diff command), marked ⚠. These are the
  ones a human must actually read.
- **Then the mechanical rest, one line per rule**: `- <rule name> (<key>): 18 fixes, all with tests
  passing, the Sonar issue gone and the gate OK.` (only claim what the ledger shows for every item in
  the group; otherwise say how many).
- One command to review them all, using the target base and the ready branches:
  `git -C <target> for-each-ref --format='%(refname:short)' refs/heads/ready/ | xargs -I{} git -C <target> diff --stat <base>...{}`
- A link to the full list: write `ready-fixes.md` next to the report (same folder) with one entry per
  ready fix (file, rule, branch, diff command, patch path, Gatekeeper note), and link to it from both the
  markdown (`[all 42 fixes](ready-fixes.md)`) and the HTML (relative link). In the HTML keep the
  per-rule groups collapsed and the behaviour-sensitive rows open.
- Invalid-Scout items stay as one line each at the end.
There must be no second section that repeats the ready list.

## 2. Rejections: plain reasons, and the story they tell
Today 5 of 8 say "the recorded checks did not accept the fix", which hides what happened. The ledger
`reasons` are deterministic strings, apart from the one that starts with `Gatekeeper rejected:`:
- `No change was committed.` → "Tirion made no change, so there was nothing to check."
- No `tests failed`, no guard reason, and `sonar.targetGone === true` with `sonar.gateStatus === "OK"`,
  but the Gatekeeper rejected → "Every automatic check passed (tests, Sonar issue gone, gate OK), but the
  Gatekeeper agent caught a behaviour change." Then the Gatekeeper's first sentence, quoted.
- Keep the existing facts for tests, guard, new Sonar issues, gate.
Above the list, one summary line counting the kinds, for example:
`8 refused: 3 by the test suite, 3 where Tirion made no change, 2 by the Gatekeeper after every automatic check passed. Nothing refused was shipped.`
(count from the data; an item with several reasons counts under the first that applies, in the order
test suite → new Sonar issue or gate → guard → no change → Gatekeeper only).

## 3. Name the deliberate pull-the-plug test
`runs/operator-notes.md` (in `config.runsDir`) is the operator's honest log. A line there looks like
`- 2026-12-23 00:07:22 operator: ... Operator ran the chaos test by hand instead: hard-killed the crew
process ...`. Timestamps are local time. If a note's timestamp is at most 3 minutes before a restart's
kill time and the note mentions "chaos test", "pull-the-plug" or "hard-killed", label that restart as
a deliberate test: the line starts `Deliberate pull-the-plug test (see operator notes):` and the
Reporter facts say "the one restart was the operator's deliberate pull-the-plug test". Without such a
note, the restart is described as an unplanned crash, as now. Read the file if it exists; a missing
file means no labels.

## 4. Reporter's note
Give the Reporter the new facts (refusal kinds, the deliberate test, idle tail). Ask for 2 or 3 warm
sentences a teammate would say at handover; it should mention the deliberate kill test and what the
human should do first (the behaviour-sensitive fixes). Keep the existing guard (fallback if it leaks
field names or runs long).

## Tests
Extend `test/report.test.mjs`: a fixture with 2 behaviour-sensitive and 3 mechanical ready items under
two rules; refusals of each kind (tests failed; no change committed; Gatekeeper-only with Sonar OK);
an operator note 1 minute before the restart (labelled) and one 10 minutes before (not labelled).
Assert the summary line, the per-rule lines, `ready-fixes.md` written and linked, the refusal summary
counts, the deliberate-test label, and that no ready file is listed twice in the markdown.

House rules: small functions, lines up to 120 characters, Prettier on changed files. Do not run the full
suite; you may run `node --test test/report.test.mjs test/phase4.test.mjs`. Finish with a summary.
