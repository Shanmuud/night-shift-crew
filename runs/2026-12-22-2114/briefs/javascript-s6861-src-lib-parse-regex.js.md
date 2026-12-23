File: src/lib/parse/regex.js; Rule: javascript:S6861

src/lib/parse/regex.js — javascript:S6861 Mutable variables should not be exported; intent: exported bindings should be immutable (`const`) so consumers cannot observe or rely on reassignment.

Constraints:
- Change only the issues required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit the file.

Issues to fix in this file:
- line 1 — “Exporting mutable 'var' binding, use 'const' instead.” repeated 10 times.

Implementation brief:
- In `src/lib/parse/regex.js`, replace the exported top-level `var` declaration with `const` for the regex bindings on line 1.
- Preserve the existing names, order, values, and comments exactly.
- Do not modify any other file or any unrelated code in this file.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.