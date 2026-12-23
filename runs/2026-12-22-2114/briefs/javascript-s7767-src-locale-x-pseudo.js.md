File: src/locale/x-pseudo.js; Rule: javascript:S7767

src/locale/x-pseudo.js — Rule javascript:S7767: replace bitwise truncation with Math.trunc

- Issue line 58: `~~((number % 100) / 10) === 1` uses bitwise truncation; change to `Math.trunc((number % 100) / 10) === 1` to satisfy the rule intent without altering behavior.

Constraints:
- Change only the issue required.
- Keep behavior identical.
- Do not touch tests, docs, package files, or other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behavior.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit the file.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.