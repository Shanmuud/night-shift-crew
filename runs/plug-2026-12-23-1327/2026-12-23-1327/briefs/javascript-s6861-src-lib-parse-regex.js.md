File: src/lib/parse/regex.js; Rule: javascript:S6861

src/lib/parse/regex.js — javascript:S6861 mutable exported `var` bindings must become `const`

- Rule intent: exported bindings should not be mutable; use immutable declarations so exports cannot be reassigned.
- Issue line 1: `var match1 = ...` — Exporting mutable `var` binding, use `const` instead.
- Issue line 1: `var match2 = ...` — Exporting mutable `var` binding, use `const` instead.
- Issue line 1: `var match3 = ...` — Exporting mutable `var` binding, use `const` instead.
- Issue line 1: `var match4 = ...` — Exporting mutable `var` binding, use `const` instead.
- Issue line 1: `var match6 = ...` — Exporting mutable `var` binding, use `const` instead.
- Issue line 1: `var match1to2 = ...` — Exporting mutable `var` binding, use `const` instead.
- Issue line 1: `var match3to4 = ...` — Exporting mutable `var` binding, use `const` instead.
- Issue line 1: `var match5to6 = ...` — Exporting mutable `var` binding, use `const` instead.
- Issue line 1: `var match1to3 = ...` — Exporting mutable `var` binding, use `const` instead.
- Issue line 1: `var match1to4 = ...` — Exporting mutable `var` binding, use `const` instead.

Constraints:
- Change only the issues required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew's Gatekeeper runs the tests after you.
- Only edit the file.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.