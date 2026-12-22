Rework the morning report (`src/report.mjs`, `src/agents/reporter.mjs`) so a tired developer can read
it in 30 seconds over coffee, trust every number, and know exactly what to do. Work only in this
checkout. Plan first, then build.

## Bugs in today's report (fix all of them)
Here is what the current code printed for a real shift (Moment.js, 11 ready, 2 rejected):
1. "Tirion cost: 0". Wrong: `factsFor` sums `item.tirion?.cost`, but the field is `tirion.costUsd`,
   and it only counts ready items. Sum `costUsd` from every `tirion.done` event in `log.jsonl` (that
   counts retries and rejected attempts too); show it as dollars with 2 decimals plus the number of
   Tirion runs.
2. "Needs you" and the ready list show `item.branch` (`nightshift/<slug>`), which is the crew's work
   branch. The branch for review is `ready/<slug>` (created in fix-issue.mjs), and the patch is
   `item.patch`. Show the ready branch, the patch path relative to the crew repo (never an absolute
   path: it leaks the home folder), and one command to see the change:
   `git -C <target repo, relative> diff <base>...ready/<slug>`, where base is `config.targetBase`.
3. "Quality gate" prints one line for every one of 50 items, mostly "not checked". Show one line:
   `N fixes scanned by SonarQube: x gate OK, y gate ERROR`, then only the ERROR ones with their item.
4. "Skipped by reason" prints 17 lines of `1: <long model sentence>`. Group by rule instead: one line
   per rule with the count, the rule name (`item.ruleName`) and ONE short example reason (the shortest);
   deterministic prefilter reasons (identical strings, like "BLOCKER severity is never unattended.")
   group by reason as now.
5. The narrative said "Tirion cost stayed at 0" (from bug 1) and advised "review the 2 rejected items"
   (wrong: rejected items need no review; ready ones do). See the Reporter section.

## What the report must say, in this order
- **Title**: `Night Shift: <target name> <version>` from the target repo's `package.json` (`name`,
  `version`; fall back to the folder name), then the shift window, for example
  `Dec 22 21:14 → Dec 23 03:44 (6.5 h, unattended)`.
- **Headline (one line, numbers only)**: `11 fixes ready · 16 Sonar issues cleared · 2 refused by the
  gate · 0 failed · 1 restart · $0.42 Tirion · nothing merged`. "Sonar issues cleared" is the sum of
  `item.issues.length` over ready items. "nothing merged" is always true and always shown: the crew
  never merges.
- **Needs you** (first section, a checklist): one line per ready fix, behaviour-sensitive ones first
  and marked as such (`risk: behaviour-sensitive`), each with the ready branch, rule, file and the
  diff command. Then, if any: failed items ("the crew could not finish these: <plain reason>"), and
  items where the Scout returned no valid verdict. If nothing needs the human, say so in one sentence.
- **Rejected by the gate** (keep this exact heading): one plain-English sentence per item saying WHY,
  built from the recorded facts, not from the model: "the test suite failed", "the Sonar issue was
  still there after the fix", "Sonar found N new issue(s) (rule, line)", "the quality gate failed",
  "the diff touched files outside <file>", plus the first sentence of the Gatekeeper's note.
  End with: "Nothing rejected was shipped."
- **Failures and restarts** (keep this exact heading): failed items with a plain reason; and for each
  restart, from `shift.resume` and `supervisor.*` events in the log: "Killed at 23:59 during
  sonar_check of <slug>. Back in 15 s, resumed at the same step. Work redone: none (0 duplicate
  effects)." Compute the gap from the last log entry before the resume to the resume.
  If none: "No crashes, no restarts."
- **Skipped** (grouped, see bug 4), **Quality gate** (see bug 3).
- **Cost and time**: Tirion dollars and runs, shift runtime, heartbeats, longest gap between log
  entries.
- **Reporter's note** (from the model, last; see below).
Keep the markdown short: no section longer than the data needs, no empty filler.

## HTML (`morning-report.html`)
Self-contained (inline CSS, no external fonts, scripts or images), readable on a phone and printable.
Make it memorable but calm: a dark "night" header band with the title, the window and the headline
numbers as large stat tiles (ready, issues cleared, refused, restarts, cost), then the sections above
as cards. Colours: green for ready, amber for behaviour-sensitive and restarts, red for rejected and
failed, used sparingly. Each ready fix is a card with the rule name, file, diff command in a
monospace box and a collapsed `<details>` patch preview (first 60 lines). A small timeline of
sweeps, restarts and decisions at the bottom, collapsed by default. Escape every value. Respect
`prefers-color-scheme: light` with a light variant.

## Reporter agent (Omega)
Keep the Reporter as an Omega agent step. Give it the corrected facts as a compact JSON object
(counts, cost, restarts with step and gap, rejected reasons in plain words). Instructions: at most
3 sentences, warm and plain, use only numbers present in the facts, never give advice that differs
from "Needs you", mention every restart and failure. If the model call fails, the report must still
be complete without it (it is a garnish, not a source of facts).

## Tests
Add `test/report.test.mjs` with a small fixture shift dir (log.jsonl with two `tirion.done` events,
one `shift.resume`; ledger with one ready (behaviour-sensitive), one ready, one rejected with
`targetGone:false` and failed tests, one failed, three skipped with two rules; shift.json) and a
scripted model. Assert: the cost sum from the log events, `ready/<slug>` and the diff command
appear, no absolute path from the fixture appears, the headline line, the restart sentence, the
grouped skipped lines, the one-line gate summary, both required headings, and that the report is
complete when the model throws.

House rules: small functions, no line longer than 120 characters, `npx prettier --write` on changed
files. Do not run the full suite, `scripts/pull-the-plug.mjs` or `scripts/supervise.mjs` (your sandbox
blocks child Node processes); you may run `node --test test/report.test.mjs`. Finish with a summary.
