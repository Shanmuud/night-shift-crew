File: src/lib/create/valid.js; Rule: javascript:S7773

src/lib/create/valid.js — javascript:S7773: prefer `Number.isNaN` and `Number.NaN` over global equivalents; intent is to use the `Number` static members instead of global `isNaN`/`NaN`.

Constraints:
- Change only the issues required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit the file.

Implementation:
- In `src/lib/create/valid.js`, replace `isNaN(m._d.getTime())` with `Number.isNaN(m._d.getTime())`.
- Replace `createUTC(NaN)` with `createUTC(Number.NaN)`.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.