Prompt 17 split `runFixIssue` into `createFixIssueTools` + `runFixIssue` in `src/workflows/fix-issue.mjs`, but
`runFixIssue` still uses `attempt` (ledger `setStatus(..., { attempt })` near the end), which now only exists inside
`createFixIssueTools`. Six tests fail with `ReferenceError: attempt is not defined` (test/phase3.test.mjs and
others). Define `attempt` in `runFixIssue` the same way (`Number(item.attempt ?? 1)`), or share one small helper
so the two can never disagree. Change nothing else. Run `node --test test/phase3.test.mjs` and the other test files
that import fix-issue (no full suite, no plug or supervisor scripts). Prettier on the changed file.
