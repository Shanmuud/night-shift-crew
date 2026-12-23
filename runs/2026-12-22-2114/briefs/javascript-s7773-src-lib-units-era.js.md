File: src/lib/units/era.js; Rule: javascript:S7773

src/lib/units/era.js — javascript:S7773 (Number static methods and properties should be preferred over global equivalents)

Issue:
- line 55: Prefer `Number.parseInt` over `parseInt` — intent: use the `Number` static method instead of the global equivalent.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Only edit `src/lib/units/era.js`.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew's Gatekeeper runs the tests after you.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.