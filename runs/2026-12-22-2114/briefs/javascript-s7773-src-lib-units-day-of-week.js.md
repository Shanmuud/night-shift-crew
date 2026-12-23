File: src/lib/units/day-of-week.js; Rule: javascript:S7773

src/lib/units/day-of-week.js — javascript:S7773: prefer Number static methods/properties over global equivalents; intent is to use Number.isNaN, Number.parseInt, and Number.NaN where applicable without changing behavior.Apply only the required S7773 fixes in `src/lib/units/day-of-week.js`.

Issues and required replacements:
- line 72: `isNaN` → `Number.isNaN`
- line 73: `parseInt` → `Number.parseInt`
- line 88: `isNaN` → `Number.isNaN`
- line 285: `NaN` → `Number.NaN`
- line 299: `NaN` → `Number.NaN`
- line 307: `NaN` → `Number.NaN`

Constraints:
- Change only the issues required.
- Keep behavior identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behavior.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit the file.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.