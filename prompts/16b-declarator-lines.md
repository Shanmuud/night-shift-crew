Follow-up on prompt 16's multi-line declaration parsing (`src/workflows/scout-sweep.mjs`). Run on the real
Moment file `workspace/target/src/lib/parse/regex.js`, `candidateFacts` now finds all names (good:
`regexes` is reassigned at line 50, correct), but it reports `match2` as reassigned at
`src/lib/parse/regex.js:2`, `match3` at `:3`, ... `match1to2HasZero` at `:22`. Those lines are the
declarators of the same statement (`match2 = /\d\d/, // 00 - 99`), not reassignments. The
reassignment scan skips only the issue lines; it must skip every line of the declaration statement
itself (from its first line to the line with its terminating `;`) in the item's own file. Keep
everything else. Extend the 20-line fixture test: `match2` (declared on line 2 of the statement, never
reassigned later) is NOT reassigned; `regexes` (reassigned after the statement) IS. Touch only
`src/workflows/scout-sweep.mjs` and its test file. Prettier on changed files. You may run single test files.
