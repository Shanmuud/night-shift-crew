Review of prompt 12 on the real report (runs/2026-12-22-2114). Fix in `src/report.mjs`,
`src/agents/reporter.mjs` and `test/report.test.mjs`:

1. **Refusal lines lost detail.** `javascript-s6861-src-lib-parse-regex.js` now reads only "The test
   suite failed." Before it read "the test suite failed; Sonar found 1 new issue (javascript:S3500,
   line 50); the quality gate failed. Gatekeeper: "..."". The refusal KIND decides only the summary
   count. Each line must still list every fact that applies (tests, new Sonar issues with rule and line,
   gate, guard, no change), followed by the Gatekeeper's first sentence quoted, for every refused item.
   Add a test with an item that has tests failed + a new Sonar issue + gate ERROR.
2. **Bullets.** The deliberate restart line has no `- ` prefix while every other list line has one. Use
   `- Deliberate pull-the-plug test (see operator notes): ...`.
3. **Needs you wording.** Put a lead-in line before the behaviour-sensitive list:
   `Read these first (13 behaviour-sensitive, marked ⚠):` and before the per-rule lines:
   `The rest are mechanical:`. Per-rule line: when every item in the group has the Sonar issue gone and
   gate OK, write `- <rule name> (<key>): 13 fixes; tests passed, Sonar issue gone and gate OK for all 13.`
   Otherwise give the counts. (Ready items passed the tests by definition.)
4. **Reporter's note** came out as one run-on sentence: "The crew left 42 fixes ready and cleared 57
   issues, review the behaviour-sensitive fixes first, the one restart was the operator's deliberate
   pull-the-plug test, 8 fixes refused by the gate, it restarted during tirion_fix after 17 seconds."
   It repeats the restart and splices clauses. Fix both sides:
   - Instructions: 2 or 3 sentences, each at most 25 words, no repeated fact, plain friendly English.
   - Guard: fall back when the text has more than 70 words, any sentence over 30 words, fewer than 2
     sentences, or a camelCase word.
   - Fallback (deterministic, built from facts), for this run it must read like:
     "42 fixes are ready; read the 13 marked ⚠ first. The gate refused 8, including 2 that passed every
     automatic check but changed behaviour. The one restart was the deliberate pull-the-plug test: back
     in 17 s, no finished work redone."
     (adapt each clause to the facts; drop a clause when its count is 0; unplanned crashes are named as
     crashes.)
   Test the guard with the run-on sentence above (must fall back) and the fallback text for the fixture.

Prettier on changed files. You may run `node --test test/report.test.mjs test/phase4.test.mjs`.
Do not run the full suite. Finish with a summary.
