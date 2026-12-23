File: src/lib/units/day-of-month.js; Rule: javascript:S6861

File: `src/lib/units/day-of-month.js` — Rule: `javascript:S6861` (Mutable variables should not be exported)

Issue:
- line 35: Exporting mutable `var` binding, use `const` instead.  
  Intent: exported bindings should not be mutable to avoid accidental reassignment and improve module safety.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew's Gatekeeper runs the tests after you.
- Only edit the file.

Implementation:
- Replace `export var getSetDayOfMonth = makeGetSet('Date', true);` with `export const getSetDayOfMonth = makeGetSet('Date', true);`


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.