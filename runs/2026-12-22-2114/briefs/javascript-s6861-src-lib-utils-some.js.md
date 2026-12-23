File: src/lib/utils/some.js; Rule: javascript:S6861

src/lib/utils/some.js — javascript:S6861: Mutable variables should not be exported

Issue:
- line 1: Exporting mutable `var` binding (`some`); rule intent is to avoid exporting mutable bindings so the exported API cannot be reassigned unexpectedly.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/utils/some.js`.

Implementation brief:
- Replace the top-level `var some;` with a non-mutable export-compatible binding, if and only if this can be done without changing runtime behaviour.
- Preserve the existing fallback logic exactly: use `Array.prototype.some` when available, otherwise use the current polyfill function.
- Keep the exported value identical for all cases.
- If converting the binding to `const` would require restructuring that changes behaviour or hoisting semantics, do not make any broader change; only apply the smallest safe edit that removes the mutable export issue.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.