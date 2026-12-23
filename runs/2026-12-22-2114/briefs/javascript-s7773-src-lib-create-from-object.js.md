File: src/lib/create/from-object.js; Rule: javascript:S7773

src/lib/create/from-object.js — javascript:S7773: prefer `Number.parseInt` over global `parseInt` in `configFromObject`; intent: use the `Number` static method instead of the global equivalent.

Implementation brief:
- Change only the required issue in `src/lib/create/from-object.js`.
- Keep behaviour identical.
- Replace `parseInt(obj, 10)` with `Number.parseInt(obj, 10)` at line 15.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build; the crew’s Gatekeeper runs the tests after you.
- Only edit the file.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.