File: src/lib/utils/index-of.js; Rule: javascript:S6861

# src/lib/utils/index-of.js — javascript:S6861: Mutable variables should not be exported

Issue:
- line 1: Exporting mutable `var` binding, use `const` instead.

Rule intent:
- Export only non-mutable bindings so the exported value cannot be reassigned.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/utils/index-of.js`.

Implementation brief:
- Replace the top-level `var indexOf;` with a non-mutable declaration that preserves the same runtime behavior.
- Keep the existing conditional assignment logic intact.
- Ensure the exported binding remains functionally identical in both branches (`Array.prototype.indexOf` when available, fallback function otherwise).
- If making this safe with `const` requires a different initialization pattern, do so without changing observable behavior.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.