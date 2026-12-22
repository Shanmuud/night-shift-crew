A SonarQube scan flags `scripts/judge-check.mjs:59` with `javascript:S8786` ("Simplify this regular
expression to reduce its runtime, as it has super-linear performance"):
`const hasDiff = /```diff\s*[\s\S]*?```/.test(text);` in `sonarFixesEvidence`.
Replace it with linear string code: find "```diff" with `indexOf`, then check that a closing "```"
exists after it with `indexOf` from the end of the opening fence. Keep behaviour: the existing tests
in `test/judge-check.test.mjs` must pass unchanged; add one for an opening fence with no closing
fence (no diff block). A live shift runs from this checkout: touch ONLY `scripts/judge-check.mjs` and
`test/judge-check.test.mjs`. Prettier on both. You may run `node --test test/judge-check.test.mjs`.
