Adjust the transcript check from prompt 13 in `scripts/judge-check.mjs`. The 90%-completed threshold was
arbitrary. What the check should prove is that Tirion's work is visible and every run has an honest,
recorded outcome. A transcript is ACCOUNTED FOR when it has either:
- a Tirion summary line `^tirion: (completed|incomplete) ` and a `# finished ... exit <n>` footer, or
- an operator stop note: a line starting `# stopped by the operator` followed by a reason
  (real examples: `tirion-log/05-scripts.log`, `tirion-log/05b-live-run-fixes.log`).
Pass when every transcript is accounted for and there are at least 5. Evidence lists every count, for
example `41 transcripts: 36 completed, 3 incomplete, 2 stopped by the operator (reasons recorded); 0
unaccounted`. Name any unaccounted transcript in the evidence. Update the tests (one stopped-by-operator
transcript counts; one with neither line fails the check). Touch only `scripts/judge-check.mjs` and
`test/judge-check.test.mjs`. Prettier on both. You may run `node --test test/judge-check.test.mjs`.
