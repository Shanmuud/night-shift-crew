# Night Shift: moment 2.30.1
Dec 23 13:27 → Dec 23 13:31 (0.1 h, unattended)

Good morning. While you slept, the crew worked through moment for 0.1 h.

**0 fixes ready · 0 Sonar issues cleared · 1 refused by the gate · 0 failed · 1 restart · $0.05 Tirion · nothing merged**

## Needs you
Nothing needs your attention.

## Rejected by the gate
1 refused: 1 with a new Sonar issue or failed gate. Nothing refused was shipped.
- **javascript-s6861-src-lib-parse-regex.js**: the Sonar issue was still there after the fix; the quality gate failed. Gatekeeper: "The patch changes the declaration list structure and leaves `match1to6` on a separate `var`, which alters the original chained export form and is not a minimal mechanical `var`→`const` conversion."

## Failures and restarts
- Killed at 13:28 during sonar_check of javascript-s6861-src-lib-parse-regex.js. Back in 6 s and resumed at that step; the cut-off sonar_check ran again from its start. Completed steps redone: none (0 duplicate effects).

## Skipped
- All branches in a conditional structure should not have exactly the same implementation (javascript:S3923): 2 skipped. e.g. "This is a behavior/logic issue in locale output, not a local mechanical cleanup. Fixing it changes visible output and needs review."
- Alternatives in regular expressions should be grouped when used with anchors (javascript:S5850): 1 skipped. e.g. "Regex grouping changes can affect parsing behavior and locale matching; this is a public-facing parsing rule and needs human review/test updates."
- Bitwise operators should not be used to truncate numbers (javascript:S7767): 2 skipped. e.g. "sameSemantics is false, and the truncation logic directly affects formatted offsets. This is not safe for unattended change."

## Quality gate
1 fix scanned by SonarQube: 0 gate OK, 1 gate ERROR
- **javascript-s6861-src-lib-parse-regex.js**: gate ERROR

## Cost and time
- $0.05 across 1 Tirion run; runtime 0.1 h; 1 heartbeats; longest log gap 2 minutes.

## Reporter's note
Restarted during sonar_check after 6 seconds, and the cut-off sonar_check ran again from its start.  
The first thing to do is fix the new Sonar issue or failed gate, since 1 was refused and nothing refused was shipped.  
There were no failures, no recovered transient errors, and no duplicate effects.
