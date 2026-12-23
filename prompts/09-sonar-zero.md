Take this repository (SonarQube project `nightshift-crew`) to zero open Sonar issues. Work only in
this checkout, on its current branch. Plan first, then fix.

Open issues on this branch (SonarQube, verified by a scan):

**`javascript:S8786`, "Simplify this regular expression to reduce its runtime, as it has super-linear
performance"** (9 issues):
- `src/agents/gatekeeper.mjs:22` (2): fenced-JSON extraction ```` /```(?:json)?\s*([\s\S]*?)```/i ```` and
  the fallback `/\{[\s\S]*\}/`
- `src/agents/scout.mjs:19` (2): the same fenced-JSON regex and the fallback `/[\[{][\s\S]*[\]}]/`
- `src/ledger.mjs:122` and `src/sonar.mjs:60`: slug trimming `.replace(/^-+|-+$/g, "")`
- `src/sonar.mjs:50`: effort parsing `/(\d+)\s*(h|min)/gi`
- `src/tirion.mjs:31`: `/^tool:\s*[^,]+,\s*(.+?)\s*$/i`
- `src/tirion.mjs:170`: `/([\d,]+)\s+tool calls?/i`

The crew's own unattended shift already tried four of these and its Gatekeeper rejected every attempt,
because the rewritten regex was still super-linear. So do not just reshuffle the regex. Replace
each one with code that is linear: plain string methods (`indexOf`, `lastIndexOf`, `slice`,
`trim`, a loop over characters), or a regex with no adjacent or nested quantifiers that can overlap
(for example `/(\d+) *(h|min)/` is still risky; prefer parsing tokens). A shared helper
(for example `src/text.mjs` with `extractJsonBlock(text, open, close)` and `trimChar(text, ch)`)
is welcome if two files need the same thing.

**`javascript:S4036`, "Make sure the PATH variable only contains fixed, unwritable directories"**
(3 issues): `src/config.mjs:64` (`execFileSync("git", ...)`), `src/command.mjs:6` and
`src/tirion.mjs:71` (`spawn("taskkill", ...)`).
- For `taskkill`, use the absolute Windows path:
  `join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe")`. Put it in one shared
  helper, not two copies.
- For `git`, the crew must run the operator's git. Add a `GIT_BIN` setting (config table + `.env.example`
  line, default `git`) and use it in every place that runs git, so an operator can pin an absolute path.
  If SonarQube still flags the default after that, leave the code honest (do not hide the call
  behind tricks just to silence the rule) and say so in your summary; the operator will review the
  hotspot in SonarQube with a written reason.

Method, because these parse model output, Sonar data and Tirion transcripts:
- BEFORE changing each regex, add unit tests that pin its current behaviour on at least 8 inputs,
  including edge cases: no fence, a fence without `json`, two fenced blocks, nested braces, text
  before and after the JSON, an empty string, `"--a-b--"`, `"---"`, `"1h 30min"`, `"45min"`,
  `"2 h"`, `"tool: shell, ran npm test  "`, `"tool:shell,x"`, `"36 tool calls"`, `"1,234 tool call"`.
  If the current behaviour is clearly a bug on an input, write the test for the current behaviour
  anyway and list it in your summary; do not change behaviour in this task.
- Then change the code and keep every test passing. Keep the existing tests passing too.
- Small functions, no line longer than 120 characters, `npx prettier --write` on changed files.

Do not run the full test suite, `scripts/pull-the-plug.mjs` or `scripts/supervise.mjs` (your sandbox
blocks child Node processes; the operator runs them). You may run single test files with
`node --test <file>`. Finish by listing each issue, what you changed, and anything you left.
