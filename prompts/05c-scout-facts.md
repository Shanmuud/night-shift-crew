Improve the Scout, from the first live sweep on Moment.js: it queued 5 of 29 items. Its reasons
were sound, but it had to guess about things a tool can check. Read `src/agents/scout.mjs`,
`src/workflows/scout-sweep.mjs`, `src/workflows/fix-issue.mjs`, `src/report.mjs` and `docs/DESIGN.md`.
Plan first, then build. Add tests for each change, and keep all tests passing.

1. **Facts before judgment: a `facts` tool step** in `scout-sweep`, between `prefilter` and
   `scout`. For each candidate it computes deterministic facts with plain code (no model):
   - For `javascript:S6861` (exported mutable `var`): the exported names on the issue lines, and for
     each name whether it is ever reassigned or mutated anywhere under the target's `src/` outside
     test paths (`name =`, `name +=`, `name++`, `++name` and the other compound assignments, as a whole
     word, excluding the declaration line itself and excluding `==`/`===`). Report
     `reassigned: true|false` and up to 3 example locations.
   - For `javascript:S7773` (`isNaN`/`isFinite`/`parseInt`/`parseFloat`/`NaN` -> `Number.*`): the
     global it replaces, and whether that global coerces its argument. `parseInt`, `parseFloat`
     and `NaN` are identical to their `Number.*` forms, so `sameSemantics: true`. `isNaN` and
     `isFinite` coerce, so `sameSemantics: false`.
   - For `javascript:S7767` (bitwise truncation `~~x` / `x | 0` -> `Math.trunc`): `sameSemantics: false`
     (they differ for values beyond 32 bits and for NaN).
   - For anything else: `{}`.
   The Scout input shows these facts per candidate. The Scout instructions say to trust the facts
   over its own guesses: an S6861 item whose names are never reassigned is mechanical and safe, and
   an S7773 item with `sameSemantics: true` is safe.
2. **A third verdict: `attempt`.** The Scout answers `safe` (mechanical, behaviour cannot change),
   `attempt` (the change might alter behaviour in edge cases, but the target's tests and the gate can
   tell; worth trying because nothing merges without a human), or `unsafe` (public API change, the
   tests would need changing, or the change cannot be checked). `safe` and `attempt` items are queued,
   and `safe` items come first (priority +5). `attempt` items carry `risk: "behaviour-sensitive"` in
   the ledger. The fix-issue brief tells Tirion that the change is behaviour-sensitive and to keep
   behaviour identical for every input it can see. The Gatekeeper input says so too. The morning
   report marks such ready items "behaviour-sensitive: review carefully" and lists them separately.
   Rejections of `attempt` items count as the gate doing its job; the report says that plainly.
3. **The ledger shows the facts.** Store `facts` and `scoutVerdict` on every item. The report's
   Skipped section groups the skipped items by reason.
4. Update `docs/DESIGN.md` (the scout-sweep section and the Scout's verdicts) to match.

House rules: normal multi-line code, format with Prettier before you finish, small functions, no
secrets on command lines or in logs. Finish by listing what changed and the test result.
