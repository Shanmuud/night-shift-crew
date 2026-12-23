Bug in the restart sentence (`restartLine` and `reporterFacts` in `src/report.mjs`): it always says
"Completed steps redone: none (N duplicate effects...)", even when N > 0, which contradicts itself in
exactly the case the report must be honest about. Make one shared helper used by both:
- N = 0: "Completed steps redone: none (0 duplicate effects)."
- N > 0: "Completed steps redone: N (duplicate effects: <key1>, <key2>)." and in the HTML give that
  sentence the red/failure styling.
Add a test with two duplicate effect keys asserting the N > 0 sentence and that "none" does not appear
in it. Touch only `src/report.mjs` and `test/report.test.mjs`. Prettier on both. You may run
`node --test test/report.test.mjs`.
