File: src/lib/create/from-anything.js; Rule: javascript:S7773

src/lib/create/from-anything.js — Rule javascript:S7773: prefer `Number.parseInt` over global `parseInt` (intent: use the `Number` static method instead of the global equivalent)

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew's Gatekeeper runs the tests after you.
- Only edit the file.

Implement:
- In `src/lib/create/from-anything.js`, line 75, replace `parseInt(obj, 10)` with `Number.parseInt(obj, 10)`.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.