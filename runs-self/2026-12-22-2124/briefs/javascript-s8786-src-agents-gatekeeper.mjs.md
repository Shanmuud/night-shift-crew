File: src/agents/gatekeeper.mjs; Rule: javascript:S8786

src/agents/gatekeeper.mjs — javascript:S8786: non-linear backtracking regex in `parse()`

Implementation brief:

- Change only `src/agents/gatekeeper.mjs`.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit the file.

Issue line and message:
- line 22: `Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.`
- line 22: `Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.`

Rule intent:
- Prevent regex patterns that can backtrack super-linearly on crafted input.

Required fix:
- In `parse(text)`, replace the vulnerable regex usage with an equivalent, linear-time approach that preserves the current parsing behaviour for valid inputs.
- Preserve the existing fallback order and the same reject-on-invalid-output behavior.
- If any change would alter how current inputs are parsed, stop and do not broaden the fix.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.