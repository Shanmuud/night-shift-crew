SonarQube `javascript:S8786` (super-linear regex) at `src/report.mjs:289` in `recoveredErrors`:
`/^Issue (.+?) failed at step \d+\/\d+\s+([^:]+): (.+)$/`. The gate fails on it. Rewrite without that
regex: the log entry already has `entry.slug`; take the step name and error with string methods: find
` failed at step `, skip the `N/M` token and the following space, the step name runs until the next
`: `, and the error is the rest. Keep the current results; the existing tests must pass unchanged, plus
one for a message without `: ` (skipped). Touch only `src/report.mjs` and `test/report.test.mjs`.
Prettier on both. You may run `node --test test/report.test.mjs`.
