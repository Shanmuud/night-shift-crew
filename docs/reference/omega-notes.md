# Omega API notes (checked against @future-agi/omega-core 1.9.0)

Each snippet here ran against the published package with an OpenAI key before the build. Import
from `@future-agi/omega-core`, never `@omega/core`; the upstream cookbook uses the monorepo name.
Tools come from the stable `@future-agi/omega-sdk` facade; workflows come from `@future-agi/omega-core`.

## A workflow with a tool step, an agent step and checkpoints

```js
import {
  AgentWorkflowRunner, OmegaRuntime, ProviderRegistry, ToolRegistry,
  agentStep, defineWorkflow, inputStep, outputStep, tool, toolStep, createProviderFromModel
} from "@future-agi/omega-core";

const model = createProviderFromModel("openai:gpt-5.4-mini"); // model.id === "openai:gpt-5.4-mini"
const tools = new ToolRegistry();
tools.register(tool({
  name: "echo", description: "echo", inputSchema: { x: "string" },
  execute: async ({ x }) => ({ said: x })          // may be async; the return value is the node's content
}));
const spec = { id: "w", name: "W", instructions: "Reply with exactly one word.", model: model.id, tools: [] };
const runtime = new OmegaRuntime({ tools, providers: new ProviderRegistry().register(model) });
const wf = defineWorkflow({ id: "s", name: "s", steps: [
  inputStep(),
  toolStep("e", "echo", { arguments: { x: "{{input.x}}" }, retry: { maxAttempts: 3, backoffMs: 20 } }),
  agentStep("a", spec, { input: "Say the word {{nodes.e.content.said}}" }),
  outputStep("final", { inputFrom: "nodes.a.content" })
]}).workflow;

const onEvent = async (event) => {
  if (event.kind !== "workflow.checkpointed") return;
  // event.workflowRunId, event.checkpoint.{phase, superstep, completedNodeIds, nextNodeIds, state.input}
  // The runner awaits onEvent, so write the checkpoint here (tmp file + rename) before the next superstep.
};
const runner = new AgentWorkflowRunner({ runtime, agents: [spec], onEvent });
const result = await runner.run(wf, { input: { x: "banana" } });
// result.status === "succeeded", result.output === "banana",
// result.steps[] = { nodeId, superstep, attempts, ... }
```

Observed checkpoints for that run: superstep 0 next [e], 1 next [a], 2 next [final], 3 next [] (twice).

## Resume from a saved checkpoint

```js
const { checkpoint } = JSON.parse(readFileSync(file, "utf8"));
const result = await runner.resume(wf, { input: checkpoint.state.input }, { checkpoint });
```

Completed nodes are not run again: the runner starts at `checkpoint.nextNodeIds` with the saved node
outputs.

## Crew tool journal

The crew gives each checkpoint a durable Omega tool journal beside its checkpoint file. Omega replays
finished tool nodes on resume rather than running them again. A node cut off mid-run may re-run only
because every tool is read-only or uses the effects journal to reconcile guarded git and SonarQube work.
The effects journal remains the world-state reconciliation layer; it is not a replacement for Omega replay.

## Templates

`{{input.field}}` and `{{nodes.<id>.content.<field>}}` pull values into tool arguments and agent
inputs. A tool returns an object, and an agent returns text in `content`.

## Notes

- Agent specs list `tools: []` when the agent must not call tools itself. Here, agents only reason,
  and tool steps do every side effect.
- `createProviderFromModel` reads `OPENAI_API_KEY` for the `openai:` prefix.
- For offline tests, use the scripted model, which has been checked:
  ```js
  import { scriptedModel } from "@future-agi/omega-core/testing";
  const m = scriptedModel({ id: "scripted", turns: [(request) => ({ content: "..." })] });
  // request.messages.at(-1).content is the latest user message. Each turn function answers one call;
  // to answer any number of calls, pass a long array or a turn that inspects the request.
  ```
- The upstream reference recipes are `examples/cookbook/39-crash-safe-workflow`,
  `41-nightly-scheduled-agent` and `52-supervise-cli-subagents` in github.com/future-agi/omega.

## Long-term memory across shifts (@future-agi/omega-memory)

This snippet was checked against 1.9.0:

```js
import { FileMemoryStore, createMemoryRecord } from "@future-agi/omega-memory";
const store = new FileMemoryStore("runs/crew-memory.json", { encryption: false });
await store.put(createMemoryRecord({
  scope: "workspace", workspaceId: "nightshift",
  content: "Rule javascript:S7773 in src/lib/utils/is-number.js was rejected: 4 tests failed because Number.isFinite does not coerce strings.",
  tags: ["lesson", "javascript:S7773"], importance: 0.7
}));
const hits = await store.search({ text: "S7773 Number.isFinite", scopes: ["workspace"], workspaceId: "nightshift" });
// hits = [{ record: { content, tags, importance, id, ... }, ...score fields }]
const all = await store.list("workspace");
```
