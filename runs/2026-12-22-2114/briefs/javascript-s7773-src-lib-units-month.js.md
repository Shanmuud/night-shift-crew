File: src/lib/units/month.js; Rule: javascript:S7773

src/lib/units/month.js — javascript:S7773: prefer Number static methods/properties over global equivalents

Constraints:
- Change only the issues required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew's Gatekeeper runs the tests after you.
- Only edit the file.

Issues to fix in this file:
- line 25: Prefer `Number.isNaN` over `isNaN`.
- line 25: Prefer `Number.isNaN` over `isNaN`.
- line 26: Prefer `Number.NaN` over `NaN`.

Implementation brief:
- In `daysInMonth(year, month)`, replace the two `isNaN(...)` checks with `Number.isNaN(...)`.
- Replace `return NaN;` with `return Number.NaN;`.
- Keep the rest of the function unchanged.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.