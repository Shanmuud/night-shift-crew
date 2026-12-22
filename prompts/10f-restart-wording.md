On real data the restart line reads: "Killed at 00:07 during tirion_fix of <slug>. Back in 17 s, resumed
at the same step. Work redone: none (0 duplicate effects)." That overclaims: the step that was cut off
(here a Tirion run) is started again from its beginning; what is never redone is a COMPLETED step or
side effect. Change the sentence (markdown and HTML, and the facts given to the Reporter) to:
"Killed at 00:07 during tirion_fix of <slug>. Back in 17 s and resumed at that step; the cut-off
tirion_fix ran again from its start. Completed steps redone: none (0 duplicate effects)."
When duplicate effects exist, keep reporting them as now, with their keys. Update the tests in
`test/report.test.mjs` to the new wording. Touch only `src/report.mjs` and `test/report.test.mjs`.
Prettier on both. You may run `node --test test/report.test.mjs`.
