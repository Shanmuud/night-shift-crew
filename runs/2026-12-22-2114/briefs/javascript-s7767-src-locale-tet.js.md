File: src/locale/tet.js; Rule: javascript:S7767

src/locale/tet.js — javascript:S7767: replace bitwise truncation in `ordinal` with `Math.trunc` to satisfy the rule intent without changing behavior.

Issue:
- line 53: “Use `Math.trunc` instead of `~~`.” Rule intent: avoid bitwise operators for numeric truncation.

Constraints:
- Change only the issue required.
- Keep behavior identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behavior.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/locale/tet.js`.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.