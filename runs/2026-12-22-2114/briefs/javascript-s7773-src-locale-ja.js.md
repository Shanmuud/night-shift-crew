File: src/locale/ja.js; Rule: javascript:S7773

src/locale/ja.js — javascript:S7773: use `Number.parseInt` instead of global `parseInt`

Issue:
- line 67: `Prefer Number.parseInt over parseInt.` Rule intent: prefer `Number` static methods and properties over global equivalents.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/locale/ja.js`.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.