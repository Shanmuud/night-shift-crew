# Night Shift: moment 2.30.1
Dec 23 12:52 → Dec 23 12:56 (0.1 h, unattended)

Good morning. While you slept, the crew worked through moment for 0.1 h.

**1 fix ready · 6 Sonar issues cleared · 0 refused by the gate · 0 failed · 1 restart · $0.02 Tirion · nothing merged**

## Needs you
Review 1 ready fixes (6 Sonar issues). Nothing is merged; you decide.
The rest are mechanical:
- Number static methods and properties should be preferred over global equivalents (javascript:S7773): 1 fixes; tests passed, Sonar issue gone and gate OK for all 1.
`git -C workspace/target branch --list "ready/*"`
`git -C workspace/target diff --stat main...ready/<slug>`
[all 1 fixes](ready-fixes.md)

## Rejected by the gate
- None.

## Failures and restarts
- Killed at 12:53 during sonar_check of javascript-s7773-src-lib-create-from-string.js. Back in 5 s and resumed at that step; the cut-off sonar_check ran again from its start. Completed steps redone: none (0 duplicate effects).

## Skipped
- All branches in a conditional structure should not have exactly the same implementation (javascript:S3923): 2 skipped. e.g. "The conditional and nested ordinal logic may be intentional locale behavior. Without a sameSemantics guarantee, this should be left for human review."
- Alternatives in regular expressions should be grouped when used with anchors (javascript:S5850): 1 skipped. e.g. "This is a regex precedence cleanup in locale data, but no deterministic semantic facts are supplied. It can affect matching behavior and locale parsing, so it should not be changed unattended."
- Bitwise operators should not be used to truncate numbers (javascript:S7767): 2 skipped. e.g. "The truncation replacement is not semantics-preserving per the supplied facts. Math.trunc may differ from ~~ on edge cases, so this is unsafe for unattended fixing."

## Quality gate
1 fix scanned by SonarQube: 1 gate OK, 0 gate ERROR

## Cost and time
- $0.02 across 1 Tirion run; runtime 0.1 h; 1 heartbeats; longest log gap 3 minutes.

## Reporter's note
Start with the sonar check, since it was restarted after 5 seconds and the cut-off run started over cleanly.

No failures or recovered transient errors were reported, and nothing was refused by the gate.

One fix is ready, 6 issues were cleared, and Tirion ran 1 time for $0.02.
