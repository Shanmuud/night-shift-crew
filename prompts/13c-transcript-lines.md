Bug in the transcript check (`scripts/judge-check.mjs` ~lines 162-165): `tirion-log/05g-candidate-gate.log`
has a summary line and a `# finished 2026-12-22T21:11:11+05:30 exit 1` footer, followed by an operator
line `# note: Tirion's own final test check failed inside its sandbox; ...`. The footer regex
`/(?:^|\n)# finished .* exit \d+\s*$/` (no `m` flag) only matches when the footer is the LAST line, so
05g is reported as unaccounted. Rewrite the transcript parsing line by line, without regexes that have
unbounded quantifiers: split into lines, then summary = the last line that starts with
`tirion: completed ` or `tirion: incomplete `; finished = any line that starts with `# finished ` and
contains ` exit ` followed by digits; stopped = any line that starts with `# stopped by the operator` and
has non-space text after it. Add a test with a footer followed by a `# note:` line. Touch only
`scripts/judge-check.mjs` and `test/judge-check.test.mjs`. Prettier on both. You may run
`node --test test/judge-check.test.mjs`.
