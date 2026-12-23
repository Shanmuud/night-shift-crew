Morning report wording (`src/report.mjs`, tests in `test/report.test.mjs`). Three small fixes:

1. The headline stat tile and any count label must agree in number: "1 restart" / "2 restarts", same for every tile
   label that can be singular (ready, refused, transient error recovered, failed...). Check the Markdown headline too.
2. Best-catch card (HTML): Gatekeeper quotes contain backticked code like `isNaN(m[key])`. Render backticked spans as
   `<code>` (escape the content first; never insert raw HTML from the quote). Keep the Markdown as is.
3. Plain words for step ids in prose: the Reporter facts and the restart / failure sentences say "tirion_fix",
   "sonar_check" etc. Add one small map from step id to plain words (prepare_worktree -> "preparing the worktree",
   brief -> "writing the brief", tirion_fix -> "a Tirion edit", commit -> "the commit", verify -> "the test run",
   sonar_check -> "the SonarQube check", review -> "the Gatekeeper review", decide -> "the final decision"; unknown ids
   pass through) and use it in the Reporter facts and in the restart and recovered-error lines of the report, e.g.
   "killed during a Tirion edit, back 17 seconds later; the cut-off Tirion edit ran again from its start". The
   Timeline may keep raw ids.
Tests for each. House rules as before; Prettier on changed files; run only `node --test test/report.test.mjs`.
