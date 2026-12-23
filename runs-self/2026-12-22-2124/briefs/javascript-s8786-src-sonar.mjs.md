File: src/sonar.mjs; Rule: javascript:S8786

src/sonar.mjs — javascript:S8786: Regular expressions should not cause non-linear backtracking

Issue line 50: `effort.matchAll(/(\d+)\s*(h|min)/gi)` — intent: simplify the regex to avoid super-linear backtracking while preserving the same matched minutes parsing.

Issue line 60: `.replace(/^-+|-+$/g, "")` — intent: simplify the regex to avoid super-linear backtracking while preserving the same slug-trimming behavior.

Constraints:
- Change only the issues required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew's Gatekeeper runs the tests after you.
- Only edit the file.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.