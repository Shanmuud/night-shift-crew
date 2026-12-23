File: src/lib/create/from-string-and-array.js; Rule: javascript:S7773

src/lib/create/from-string-and-array.js — Rule javascript:S7773: Number static methods and properties should be preferred over global equivalents

Issue:
- line 20: `NaN` should be replaced with `Number.NaN` to satisfy the rule intent.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew's Gatekeeper runs the tests after you.
- Only edit the specified file.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.