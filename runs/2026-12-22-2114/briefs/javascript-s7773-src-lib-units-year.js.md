File: src/lib/units/year.js; Rule: javascript:S7773

src/lib/units/year.js — javascript:S7773: prefer `Number.parseInt` over `parseInt`

- Issue line 52: replace `parseInt(input, 10)` with `Number.parseInt(input, 10)`.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/units/year.js`.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.