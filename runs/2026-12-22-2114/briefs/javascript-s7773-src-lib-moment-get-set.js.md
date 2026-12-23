File: src/lib/moment/get-set.js; Rule: javascript:S7773

src/lib/moment/get-set.js — Rule javascript:S7773: prefer Number static methods/properties over global equivalents

Implement only the required issue fixes in this file, and keep behavior identical.

Issues to fix:
- line 21: `NaN` → `Number.NaN`
- line 45: `NaN` → `Number.NaN`
- line 52: `isNaN(value)` → `Number.isNaN(value)`

Constraints:
- Change only the issues required.
- Keep behavior identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behavior.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit the specified file.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.