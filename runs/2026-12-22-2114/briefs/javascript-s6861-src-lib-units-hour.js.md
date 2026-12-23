File: src/lib/units/hour.js; Rule: javascript:S6861

src/lib/units/hour.js — javascript:S6861: Mutable variables should not be exported

- Issue line 139: `export var defaultLocaleMeridiemParse = /[ap]\.?m?\.?/i, ...`
- Rule intent: exported bindings should not be mutable; use `const` for values that are not reassigned.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/units/hour.js`.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.