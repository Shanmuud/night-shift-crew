# Ready fixes

Review ready branches:
- `git -C <target> branch --list "ready/*"`
- `git -C <target> diff --stat master...ready/<slug>`

## src/target.js
- Rule: js:R1 (js:R1)
- Branch: ready/js-r1-src-target.js
- Diff: `git -C <target> diff master...ready/js-r1-src-target.js`
- Patch: runs/plug-fake-2026-12-23-1244/2026-12-23-1244/ready/js-r1-src-target.js.patch
- Gatekeeper note: Scripted review approved the minimal change.
