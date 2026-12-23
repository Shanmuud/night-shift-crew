In `src/report.mjs` `reporterFacts` (around line 457) the restart fact reads
"Operator's deliberate pull-the-plug test during tirion_fix after 17 seconds; the cut-off tirion_fix ran again from its
start." The Reporter LLM repeats it as "ran a pull-the-plug test during tirion_fix after 17 seconds", which is wrong:
the 17 seconds is how long the crew took to come back after the kill. Reword the fact so it cannot be misread, e.g.
"Operator's deliberate pull-the-plug test: killed during tirion_fix, back 17 seconds later; the cut-off tirion_fix ran
again from its start." (same for the non-deliberate "Restarted" form: "Crashed during X, back N seconds later; ...").
Update any test that pins the old wording. Change nothing else. Prettier on the changed files; run only
`node --test test/report.test.mjs`.
