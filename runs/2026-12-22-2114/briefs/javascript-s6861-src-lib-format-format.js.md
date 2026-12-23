File: src/lib/format/format.js; Rule: javascript:S6861

src/lib/format/format.js — javascript:S6861: Mutable variables should not be exported

Constraints:
- Change only the issues required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit the file.

Issue details:
- line 4: Exporting mutable `var` binding, use `const` instead.
- line 4: Exporting mutable `var` binding, use `const` instead.

Rule intent:
- Exported bindings should be immutable to prevent external mutation hazards and make module state safer and more predictable.

Implementation brief:
- In `src/lib/format/format.js`, change the exported `var` declarations for `formattingTokens` and any other exported mutable binding on line 4 to `const` if and only if this does not alter runtime behaviour.
- Preserve the existing export shape and logic.
- If a binding must remain mutable for behaviour reasons, do not change behavior; stop and report that the fix would alter behaviour.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.