File: src/lib/locale/relative.js; Rule: javascript:S6861

src/lib/locale/relative.js — javascript:S6861 Mutable variables should not be exported

- Issue: line 1 — “Exporting mutable 'var' binding, use 'const' instead.”
- Rule intent: exported bindings should not be mutable, to avoid unintended reassignment and make the module’s public API stable.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/locale/relative.js`.

Implementation brief:
- Replace the exported `var` declaration with `const` in `src/lib/locale/relative.js`.
- Keep the object contents and export name unchanged.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.