File: src/locale/en-in.js; Rule: javascript:S7767

src/locale/en-in.js — javascript:S7767: Replace `~~` truncation with `Math.trunc` in the ordinal logic.

- Issue at line 53: `~~((number % 100) / 10)` uses a bitwise operator to truncate a number.
- Rule intent: avoid bitwise operators for numeric truncation; use `Math.trunc` for clarity and correctness.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew's Gatekeeper runs the tests after you.
- Only edit `src/locale/en-in.js`.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.