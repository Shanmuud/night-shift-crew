File: src/lib/units/offset.js; Rule: javascript:S7773

src/lib/units/offset.js — javascript:S7773 — Number static methods and properties should be preferred over global equivalents

Issue:
- line 118: Prefer `Number.NaN` over `NaN`  
  Rule intent: use `Number` static properties instead of global numeric equivalents.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/units/offset.js`.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.