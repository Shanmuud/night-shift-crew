File: src/lib/moment/min-max.js; Rule: javascript:S6861

src/lib/moment/min-max.js — javascript:S6861 Mutable variables should not be exported

Issue:
- line 6: “Exporting mutable 'var' binding, use 'const' instead.”  
  Rule intent: exported bindings should be immutable to avoid reassignment and make module state safer and more predictable.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit the file.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.