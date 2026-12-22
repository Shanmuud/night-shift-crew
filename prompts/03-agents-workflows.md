Phase 3 of 6 of the Night Shift crew: the Omega agents and the two Omega workflows. Read
`docs/DESIGN.md` (sections "Workflow: fix-issue", "Workflow: scout-sweep", "Effects journal",
"Hard rules") and `docs/reference/omega-notes.md` (checked API, including memory). Phases 1-2 are in
`src/`. Plan first, then build.

## Agents: `src/agents/scout.mjs`, `fixer.mjs`, `gatekeeper.mjs`, `reporter.mjs`

Each module exports:
- `ROLE`: `"scout"`, `"fixer"`, `"gatekeeper"` or `"reporter"`.
- `spec(model)`: `{ id, name, instructions, model: model.id, tools: [] }`. The instructions start with
  the line `ROLE: <role>` (the scripted model uses it to answer offline). Agents never call tools;
  tool steps do every side effect.
- `buildInput(...)`: the text the agent receives.
- `parse(text)`, for the JSON agents. It is tolerant: it takes the first JSON value in the text, even
  inside a code fence. It is also fail-safe: unparsable Scout output marks every candidate unsafe,
  and unparsable Gatekeeper output is a reject.
- `scriptedReply(text)`: a deterministic answer for `NIGHTSHIFT_MODEL=scripted`. Scout: every
  candidate is safe, priority = issue count. Fixer: a brief built from the input. Gatekeeper: approve.
  Reporter: a short fixed narrative. `src/model.mjs` gets a `scriptedResponder` that reads `ROLE:`
  from the request's system/instructions text (or the first message) and dispatches.

Instruction content (write these carefully; they decide trust):
- **Scout**: a careful tech lead deciding what may be fixed unattended tonight. A candidate is safe
  only if the fix is local, mechanical and cannot change behaviour for any caller. It is unsafe if
  the fix could change runtime semantics. Examples: `isFinite` -> `Number.isFinite` and `isNaN` ->
  `Number.isNaN` stop coercing non-numbers; changing an exported `var` to `const` breaks code that
  reassigns it; regex rewrites can change what matches. Also unsafe: public API changes, anything
  needing tests to be updated, and anything unclear. It may still mark a semantic rule safe when the
  excerpt shows every value is already a number. Answer only JSON:
  `[{ "slug", "verdict": "safe"|"unsafe", "reason", "priority": 1-10 }]`. Use the lessons from past
  shifts given in the input.
- **Fixer**: writes the brief that Tirion will execute. The brief names the file, every issue line
  and message, the rule's intent, and the exact constraints: change only what the issues require,
  keep behaviour identical, do not touch tests, docs, package files or other files, do not add
  dependencies, do not reformat unrelated code, and stop if the fix would change behaviour. The
  output is plain Markdown, no preamble.
- **Gatekeeper**: a strict reviewer. It gets the brief, the diff, the test result, the diff-guard
  result and the SonarQube comparison. It approves only a minimal change that does exactly what the
  brief asked and keeps behaviour. Answer only JSON `{ "verdict": "approve"|"reject", "note" }`, where
  the note is one or two plain sentences a human will read in the morning.
- **Reporter**: writes a short, honest, slightly playful handover (at most 120 words) from the facts
  given. It must mention every failure and restart it is given, never invent numbers, and end with
  what needs the human.

## Lessons memory: `src/lessons.mjs`

A wrapper over `FileMemoryStore` (`runs/crew-memory.json`, `encryption: false`, workspace
`nightshift`): `remember({ rule, file, outcome, reason })` writes one record tagged `lesson` and the
rule key; `recall(rules)` returns up to 8 short lesson lines relevant to those rules (search by rule
key). The Scout input includes them. The `decide` step records a lesson for every ready or rejected
item. If the store fails, log a warning and continue; lessons are helpful, not required.

## Workflows

Both are built with `defineWorkflow` and run with `AgentWorkflowRunner` (see the notes). A shared
helper `src/workflows/runner.mjs` builds the runtime (provider registry, tool registry), the
checkpoint saver (atomic write of `{ workflowRunId, checkpoint }` to
`runs/<shift>/checkpoints/<name>.json` plus a line in `<name>.history.jsonl`, awaited before the next
superstep), and `runOrResume({ workflow, input, checkpointName })`: if a saved checkpoint exists with
`nextNodeIds` not empty, it resumes from it and logs `workflow.resume` with the next node; otherwise
it runs fresh. When a run reaches its final node, the checkpoint file is renamed to `<name>.done.json`
so it is never resumed again.

On every checkpoint, the helper also logs `step.start` with `{ node, stepIndex, stepTotal, slug }` for
the next node, as `step i/N <node>`, and updates the ledger's `step` and `stepIndex` for the item.
The pull-the-plug test and the report read these lines.

### `src/workflows/fix-issue.mjs`: `runFixIssue(ctx, item)`
`ctx` holds `{ config, log, effects, ledger, sonar, git, tirion, model, shiftDir, lessons }`. Register
the tools per item (closures over `ctx` and `item`; tool arguments carry only template values
such as the brief text). The steps are exactly the 8 in the spec table:
`prepare_worktree` -> `brief` (Fixer agent; input is the context text returned by
`prepare_worktree`: rule name and description from `sonar.ruleInfo`, HTML stripped and capped at
1,500 characters; the file; each issue's line and message; a numbered code excerpt of +-15 lines around
each issue) -> `tirion_fix` (writes the brief to `runs/<shift>/briefs/<slug>.md` plus the `.json`
sidecar `{ file, lines }`, then calls `runTirion` through `effects.once("<slug>:tirion:<attempt>")`;
when the worktree already has a commit with the item's trailer, it is skipped) -> `commit` ->
`verify` -> `sonar_check` -> `review` (Gatekeeper agent; input = brief + diff + results) -> `decide`.
Every tool with a side effect goes through `effects.once` with the spec's keys, and checks the world
on `{ interrupted: true }`. `decide` applies the deterministic rule from the spec, records a lesson,
sets the ledger status (`ready` with `branch`, `patch`, `tirion` summary, `gate`; or `rejected` with
`reasons: [...]`), removes the worktree, and returns the decision. With `GITHUB_ENABLED=1` and a
ready item it pushes `nightshift/<slug>` and opens a draft PR with `gh pr create --draft` (title
`nightshift: fix <rule> in <file>`, body = brief + gate result + Gatekeeper note); it never merges.
Default is off, so tests never push.

### `src/workflows/scout-sweep.mjs`: `runScoutSweep(ctx, sweepNumber)`
`fetch_issues` (baseline issues from `sonar.searchIssues(config.sonarProjectKey)`) -> `prefilter`
(group with `groupIntoItems`; drop items already in the ledger; skip with a reason: severity
BLOCKER, type other than CODE_SMELL/BUG, effort over `MAX_EFFORT_MIN` per item, paths matching
test/spec/fixture/vendor/dist/build/min.js; at most 25 candidates go to the Scout, the rest wait for
the next sweep) -> `scout` (agent; input lists each candidate with slug, rule, rule name, file, issue
lines and messages, a short code excerpt, and the recalled lessons) -> `enqueue` (ledger:
`discovered` then `queued` with priority, or `skipped` with the Scout's reason; log one line per
item). The checkpoint name is `sweep-<n>`. The effect key is `sweep:<n>`.

## Baseline
`src/baseline.mjs`: `ensureBaseline(ctx)` scans `TARGET_BASE` once per shift (effect
`baseline:<sha>`), using `config.sonarProjectKey`, and stores the baseline issues in
`runs/<shift>/baseline.json` for `compareIssues`.

## Tests (offline: `NIGHTSHIFT_MODEL=scripted`, `FAKE_TIRION=1`, `FAKE_SONAR=1`)
Make a small fixture: a temp git repo with `src/a.js` and `src/b.js` and a fake issues file with
three issues on two rules. Test:
1. A sweep queues the items and skips one with a reason.
2. `runFixIssue` takes an item to `ready`, with a branch, a patch and a done checkpoint.
3. **Resume**: run `runFixIssue` with a tool that throws after `commit` (simulating a crash; use an
   injectable hook), then run it again. The second run resumes at `verify`, the `tirion` and `commit`
   effects are not executed again (one `done` each), and it ends `ready`.
4. Parsers: fenced JSON, garbage text -> fail-safe.
Run `npm test` until all pass.

Keep the code clean for SonarQube. Do not build the shift loop, CLI, report or scripts yet. Finish by
listing files and the test result.
