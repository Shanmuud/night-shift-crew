File: src/workflows/fix-issue.mjs; Rule: javascript:S8786

src/workflows/fix-issue.mjs — javascript:S8786, line 28: Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.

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

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.