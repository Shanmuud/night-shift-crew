File: src/lib/create/date-from-array.js; Rule: javascript:S7773

File: `src/lib/create/date-from-array.js` — Rule `javascript:S7773` (`Number.isFinite` should be preferred over global `isFinite`); intent: use the static `Number` method for finite-number checks.

Constraints:
- Change only the issues required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit the specified file.

Issues to fix in this file:
- line 9: replace `isFinite(date.getFullYear())` with `Number.isFinite(date.getFullYear())`.
- line 27: replace `isFinite(date.getUTCFullYear())` with `Number.isFinite(date.getUTCFullYear())`.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.