File: src/locale/en-il.js; Rule: javascript:S7767

src/locale/en-il.js — javascript:S7767: replace `~~` truncation with `Math.trunc` while keeping behavior identical.

Constraints:
- Change only the issue required.
- Keep behavior identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behavior.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit the specified file.

Issue:
- line 53: `Use Math.trunc instead of ~~` — rule intent: avoid bitwise operators for numeric truncation.

Implementation brief:
- In `src/locale/en-il.js`, update the `ordinal` function so the truncation of `(number % 100) / 10` uses `Math.trunc(...)` instead of `~~(...)`.
- Preserve the existing conditional logic, indentation style, and returned string values exactly.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.