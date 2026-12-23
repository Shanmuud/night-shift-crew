File: src/lib/units/second.js; Rule: javascript:S6861

src/lib/units/second.js — javascript:S6861: Mutable variables should not be exported

- Issue on line 24: `export var getSetSecond = makeGetSet('Seconds', false);`
- Rule intent: exported bindings should not be mutable; use an immutable export to prevent reassignment.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew's Gatekeeper runs the tests after you.
- Only edit `src/lib/units/second.js`.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.