File: src/lib/duration/create.js; Rule: javascript:S7773

src/lib/duration/create.js — javascript:S7773: replace global number helpers with Number static methods only at the reported lines; preserve behaviour; edit only this file. Constraints: change only the issues required; keep behaviour identical; do not touch tests, docs, package files or other files; do not add dependencies; do not reformat unrelated code; stop if the fix would change behaviour; do not run the test suite or any build; the crew's Gatekeeper runs the tests after you; only edit the file.Implemented change plan for `src/lib/duration/create.js` to address `javascript:S7773`:

- Line 33: replace `isNaN(+input)` with `Number.isNaN(+input)`; intent: prefer `Number.isNaN` over the global `isNaN`.
- Line 98: replace `parseFloat(...)` with `Number.parseFloat(...)`; intent: prefer `Number.parseFloat` over the global `parseFloat`.
- Line 100: replace `isNaN(res)` with `Number.isNaN(res)`; intent: prefer `Number.isNaN` over the global `isNaN`.

Constraints followed:
- Change only the required issues.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Do not run tests or any build.
- Only edit the specified file.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.