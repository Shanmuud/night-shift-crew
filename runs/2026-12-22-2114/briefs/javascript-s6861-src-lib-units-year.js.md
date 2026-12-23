File: src/lib/units/year.js; Rule: javascript:S6861

src/lib/units/year.js — javascript:S6861: Mutable variables should not be exported

Rule intent: exported bindings should be immutable so module consumers cannot rely on or mutate exported `var` state.

Required issue:
- line 71: `export var getSetYear = makeGetSet('FullYear', true);` — exporting a mutable `var` binding; use `const` instead.

Implementation brief:
- Edit only `src/lib/units/year.js`.
- Change the exported binding on line 71 from `var` to `const`.
- Keep behavior identical.
- Do not change tests, docs, package files, or any other file.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behavior.
- Do not run the test suite or any build; the crew’s Gatekeeper runs the tests after you.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.