Wire Omega's native durable tool journal into the crew's workflows, so tool nodes are journaled by Omega and the
`OMEGA_WORKFLOW_TOOL_JOURNAL_ABSENT` warning ("tool calls re-run on resume: no durable tool journal") goes away for
the right reason. Do NOT suppress the warning (no `journal: false`, no emitWarning patching, no env tricks).

Read first, in `node_modules/@future-agi/omega-core/dist/`: `workflow-tool-node-journal.js` (header comment and
`runWorkflowToolNodeJournaled`), `tool-journal-default.d.ts`, `durable-task-journal-store.d.ts`, `types.d.ts`
(`RuntimeJournalOptions`, `ToolAnnotations`) and the `journal` option in `workflow.d.ts`. Semantics there: with a
journal, a tool node that SUCCEEDED before a crash has its result replayed on resume (not re-run); a tool node with
a STARTED or FAILED record (killed mid-run) is refused on resume unless the tool is annotated `readOnly: true` or
`idempotent: true`, in which case it runs again.

Changes:
1. `src/workflows/runner.mjs` `runOrResume`: give `AgentWorkflowRunner` (and the `OmegaRuntime` built in
   `createRuntime`, if that is how agent tool calls get it) a `journal`:
   `{ store: new FileOmegaDurableTaskJournalStore(join(directory, `${checkpointName}.tool-journal.json`)), runId: checkpointName }`
   (the store class is exported from `@future-agi/omega-core`). The run id must be the same across restarts of
   the same item, so a resume finds the records; check that a fresh run of the same checkpoint name after `.done`
   cannot collide (Omega keys records by the lineage stored in the checkpoint; confirm in the code and say so in a comment).
2. Annotate every workflow tool truthfully (`annotations` on the `tool({...})` definitions in
   `src/workflows/fix-issue.mjs` and `src/workflows/scout-sweep.mjs`):
   - `readOnly: true` for tools that only read (e.g. fetch_issues, prefilter, facts; check each one).
   - `idempotent: true` for tools whose side effects run inside `effects.once` / reconcile-on-resume
     (prepare_worktree, tirion_fix, commit, verify, sonar_check, decide, enqueue: check each one really is guarded or
     safe to repeat; if one is not, say so in your summary instead of annotating it).
   Add one short comment at the annotation site: Omega's journal replays finished tool nodes; a node cut off mid-run
   re-runs because its effects are guarded by the crew's effects journal (`src/effects.mjs`), which checks git and
   SonarQube before repeating anything.
3. Check in Omega's `workflow.js` whether `idempotent: true` makes tool NODES retry automatically on failure. The
   crew's own transient-error retry must stay the only retry. If Omega would add retries, keep behaviour unchanged
   (for example an explicit no-retry option on the tool step), and explain in a comment.
4. Tests (offline, scripted model, no child processes):
   - a fix-issue or scout workflow run through `runOrResume` emits no `OMEGA_WORKFLOW_TOOL_JOURNAL_ABSENT` warning
     (listen with `process.on("warning")`; note the warning is once-per-process via a global symbol, so check the
     runner's journal source with Omega's exported `toolJournalSource(runner)` if that is more reliable, expecting
     "explicit");
   - a `<name>.tool-journal.json` file appears beside the checkpoint after a run;
   - every tool in both workflows has `readOnly` or `idempotent` set (so a resume after a kill is never refused).
5. Update `docs/reference/omega-notes.md` with 3-5 lines on how the crew uses the journal (Omega journal = replay of
   finished tool nodes; effects journal = world reconciliation for cut-off ones).

House rules: small functions, no line over 120 characters, no regex with nested or adjacent unbounded quantifiers,
never assign a for-loop counter in its body, Prettier on changed files. Run only the test files you touch; do not
run the full suite, the plug script or the supervisor.
