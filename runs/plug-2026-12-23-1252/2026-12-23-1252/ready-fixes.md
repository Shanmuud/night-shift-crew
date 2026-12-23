# Ready fixes

Review ready branches:
- `git -C workspace/target branch --list "ready/*"`
- `git -C workspace/target diff --stat main...ready/<slug>`

## src/lib/create/from-string.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-create-from-string.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-create-from-string.js`
- Patch: runs/plug-2026-12-23-1252/2026-12-23-1252/ready/javascript-s7773-src-lib-create-from-string.js.patch
- Gatekeeper note: The change is limited to replacing the flagged global parseInt calls with Number.parseInt in the requested file only. Behaviour should remain identical and no unrelated code was touched.
