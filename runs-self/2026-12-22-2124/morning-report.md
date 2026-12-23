# Night Shift report: December 22, 2026
Good morning. Here is what happened while you were asleep:
- 10 items scanned; 1 ready; 4 rejected; 1 failed.
- 0 restart(s); duplicate effects: none.
## Needs you
- Review `nightshift/javascript-s8786-src-workflows-fix-issue.mjs`.
## Ready for review
- **javascript-s8786-src-workflows-fix-issue.mjs** — javascript:S8786 in src/workflows/fix-issue.mjs; branch `nightshift/javascript-s8786-src-workflows-fix-issue.mjs`; gate: approve; behaviour-sensitive: review carefully.
## Rejected by the gate
- **javascript-s8786-src-agents-scout.mjs**: ; Gatekeeper rejected: The replacement changes behavior for the fallback path: it now slices from the first `[`/`{` to the last `]`/`}` instead of matching the original bracketed payload shape, so inputs that previously failed or parsed differently may now be accepted. This is more than a local regex simplification and does not preserve identical parsing behavior.
- **javascript-s8786-src-sonar.mjs**: new_violations 1 > 0; javascript:S8786 src/sonar.mjs:61: Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.; Gatekeeper rejected: The replacement changes behavior: `match[0]` with `endsWith("h")` does not preserve the original `h|min` distinction for all matches, and the safeSlug regex change was split but still needs exact equivalence. Also, Sonar still reports S8786 on line 61, so the fix did not fully address the brief.
- **javascript-s8786-src-tirion.mjs**: 
- **javascript-s8786-src-ledger.mjs**: new_violations 1 > 0; javascript:S8786 src/ledger.mjs:123: Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.; Gatekeeper rejected: The change still leaves the S8786 issue open on src/ledger.mjs, so it does not satisfy the brief. It is also not guaranteed behavior-identical without a confirmed equivalent replacement.
Behaviour-sensitive attempt rejections show the gate doing its job.
## Failures and restarts
- **javascript-s8786-src-agents-gatekeeper.mjs**: Sonar API request failed (400): api/issues/search
## Behaviour-sensitive: review carefully
- **javascript-s8786-src-workflows-fix-issue.mjs** — javascript:S8786 in src/workflows/fix-issue.mjs; branch `nightshift/javascript-s8786-src-workflows-fix-issue.mjs`; gate: approve; behaviour-sensitive: review carefully.
## Skipped by reason
- 1: BLOCKER severity is never unattended.
- 1: Regex precedence fix in workflow candidate selection can change which files are excluded or included. This is behaviour-sensitive and should not be unattended.
- 1: The path filter regex changes which files are treated as tests, so this can alter scanner behaviour for callers. That is not safe unattended.
- 1: The forbidden-path regex controls gating of diffs for issue fixing, so grouping alternatives could change what is rejected or allowed. Behaviour-sensitive and needs review.
## Quality gate
- javascript-s2189-src-shift.mjs: not checked
- javascript-s5850-src-workflows-scout-sweep.mjs: not checked
- javascript-s8786-src-agents-gatekeeper.mjs: not checked
- javascript-s8786-src-agents-scout.mjs: OK
- javascript-s8786-src-sonar.mjs: ERROR
- javascript-s8786-src-tirion.mjs: OK
- javascript-s5850-src-sonar.mjs: not checked
- javascript-s5850-src-workflows-fix-issue.mjs: not checked
- javascript-s8786-src-ledger.mjs: ERROR
- javascript-s8786-src-workflows-fix-issue.mjs: OK
## Cost and timing
- Tirion cost: 0; runtime: 72 minutes; longest log gap: 10 minutes.
## Narrative
Morning handover: 10 items were scanned. One is ready, 4 were rejected, and 1 failed. There were 0 restarts, 0 duplicate effects, and Tirion cost stayed at 0. So the pipeline mostly behaved itself, but the rejected pile is still doing its little rebellion, and the single failure needs attention. No restart drama this time. Human needs to review the rejected and failed items, confirm why they stalled, and decide the next move.
