File: src/lib/moment/diff.js; Rule: javascript:S7773

src/lib/moment/diff.js — javascript:S7773 — replace global `NaN` with `Number.NaN` at line 9 and line 15; intent: prefer `Number` static members over global equivalents.

Constraints:
- Change only the issues required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/moment/diff.js`.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.