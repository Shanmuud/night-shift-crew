Review of prompt 10, from a preview of the real shift's report. Fix each point in `src/report.mjs`,
`src/agents/reporter.mjs` and the tests. Keep everything else as it is; the layout is good.

1. **False rejection reason (most important).** For `javascript-s7773-src-lib-moment-get-set.js` the
   report says "the diff touched files outside src/lib/moment/get-set.js". That is false: the ledger
   `reasons` are `["tests failed", "Gatekeeper rejected: The diff matches ... No extra files were
   touched, ..."]`; `rejectedReason` regex-matched `diff.*files` inside the Gatekeeper's free text.
   Build the plain-word facts ONLY from structured data, never from the Gatekeeper's prose:
   - tests: the reason string exactly `tests failed`;
   - guard: the reason string exactly `Diff exceeded the allowed files, lines, or paths.` (the text
     fix-issue.mjs writes when the guard fails) → "the change was bigger than allowed or touched files
     outside <file>";
   - Sonar: `item.sonar.targetGone === false`, `item.sonar.introduced`, `item.sonar.gateStatus`.
   Ignore any reason that starts with `Gatekeeper rejected:` for the facts; the Gatekeeper's first
   sentence is still appended after them, labelled: `Gatekeeper: "<first sentence>"`.
   Add a regression test with exactly these get-set reasons.
2. **Paths leak the home folder.** Patch paths and `git -C` paths are made relative to
   `process.cwd()`, so a report generated from another directory prints
   `../Users/<name>/.t3/...`. Make them relative to the crew repository root (the folder that holds
   this repo's `package.json`; config.mjs already resolves paths against it). If a path is still
   outside that root, print it relative to `config.runsDir` for patches (`<runs>/2026-.../ready/x.patch`)
   and as `<target>` for the target repo. Never print an absolute path or one starting with `..`.
   Test: generate a report with `process.cwd()` set to a different temp dir and assert no `..` and no
   absolute path appears.
3. **Skipped examples.** "7: Mutable variables should not be exported. Example: Scout did not return
   a valid verdict." The example must be a real reason: exclude "Scout did not return a valid verdict"
   (those items are already listed in Needs you) when picking the shortest example. Write the line as
   `- <rule name> (<rule key>): 7 skipped. e.g. "<reason>"`.
4. **Greeting.** Start the report body with one line before the headline:
   `Good morning. While you slept, the crew worked through <target name> for <hours> h.` (the
   existing phase-4 test expects "Good morning").
5. **Plurals and wording.** "1 fixes", "1 Sonar issues", "1 new issue(s)", "17 Tirion runs" must be
   pluralised correctly (`1 fix`, `2 fixes`; `1 issue`; `1 run`). Cost line: `runtime 1.4 h` (not
   `runtime (1.4 h, unattended)`).
6. **Needs you is too long per line.** Each ready fix: line 1 `- [ ] <file>: <rule name>` (+
   ` ⚠ behaviour-sensitive` when so), line 2 the diff command in backticks, line 3 the patch path.
   Drop the slug (the branch name already contains it).
7. **Reporter's note reads like JSON** ("26 issuesCleared, 0.25 dollars, 17 runs"). Change the
   Reporter instructions: write 2 or 3 natural sentences a teammate would say at handover, in plain
   words (no field names, no camelCase, no lists), using only numbers from the facts; mention every
   restart and failure; do not repeat the headline line verbatim; never advise anything that is not in
   Needs you. Give it facts with human-readable keys (`fixes ready`, `issues cleared`, `refused by the
   gate`, `restarts` with sentences). If the reply contains a camelCase word or more than 3 sentences,
   drop it and use the deterministic one-line fallback instead (test this).

House rules as before. Run Prettier on changed files. You may run
`node --test test/report.test.mjs test/phase4.test.mjs`. Do not run the full suite. Finish with a summary.
