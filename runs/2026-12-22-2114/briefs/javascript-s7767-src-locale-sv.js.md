File: src/locale/sv.js; Rule: javascript:S7767

src/locale/sv.js — Rule S7767: Bitwise operators should not be used to truncate numbers

Issue to fix:
- line 53: `~~` is used to truncate `((number % 100) / 10)`; replace it with `Math.trunc` to satisfy the rule intent.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/locale/sv.js`.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.