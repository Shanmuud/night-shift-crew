File: src/locale/lb.js; Rule: javascript:S7773

src/locale/lb.js — javascript:S7773: prefer `Number.parseInt` and `Number.isNaN` over global equivalents

Issue line 40: replace `parseInt(number, 10)` with `Number.parseInt(number, 10)` to satisfy the rule intent of using the `Number` static method.
Issue line 41: replace `isNaN(number)` with `Number.isNaN(number)` to satisfy the rule intent of using the `Number` static method.

Constraints:
- Change only the issues required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew's Gatekeeper runs the tests after you.
- Only edit `src/locale/lb.js`.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.