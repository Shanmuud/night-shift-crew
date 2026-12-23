File: src/lib/duration/get.js; Rule: javascript:S7773

src/lib/duration/get.js — javascript:S7773: replace global `NaN` with `Number.NaN` at the two reported lines; intent is to prefer `Number` static properties over global equivalents.

Constraints:
- Change only the issues required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/duration/get.js`.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.