File: src/lib/duration/as.js; Rule: javascript:S7773

src/lib/duration/as.js — javascript:S7773: Number static methods and properties should be preferred over global equivalents

Issue: line 6, “Prefer `Number.NaN` over `NaN`.” Rule intent: use the `Number` static property instead of the global equivalent for consistency and style compliance.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/duration/as.js`.

Implementation brief:
- In `src/lib/duration/as.js`, replace the `NaN` return in the invalid-duration guard with `Number.NaN`.
- Make no other edits.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.