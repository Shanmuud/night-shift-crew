import {
  AgentWorkflowRunner,
  FileOmegaDurableTaskJournalStore,
  OmegaRuntime,
  ProviderRegistry,
  ToolRegistry
} from "@future-agi/omega-core";
import { rename } from "node:fs/promises";
import { join } from "node:path";
import { appendJsonl, readJson, writeJsonAtomic } from "../store.mjs";

export function createRuntime({ model, agents, tools, journal }) {
  const registry = new ToolRegistry();
  for (const entry of tools) registry.register(entry);
  return {
    runtime: new OmegaRuntime({
      tools: registry,
      providers: new ProviderRegistry().register(model),
      journal
    }),
    agents
  };
}

export async function runOrResume({
  workflow,
  input,
  checkpointName,
  shiftDir,
  model,
  agents,
  tools,
  log,
  ledger,
  slug,
  stepOrder,
  afterCheckpoint
}) {
  const directory = join(shiftDir, "checkpoints");
  const file = join(directory, `${checkpointName}.json`);
  const history = join(directory, `${checkpointName}.history.jsonl`);
  // Omega stores a fresh lineage in each checkpoint, so a new run after `.done` shares no tool records.
  const journal = {
    store: new FileOmegaDurableTaskJournalStore(join(directory, `${checkpointName}.tool-journal.json`)),
    runId: checkpointName
  };
  const saved = await readJson(file, null);
  const onEvent = async (event) => {
    if (event.kind !== "workflow.checkpointed") return;
    const checkpoint = event.checkpoint;
    const next = checkpoint.nextNodeIds?.[0];
    await writeJsonAtomic(file, { workflowRunId: event.workflowRunId, checkpoint });
    await appendJsonl(history, { workflowRunId: event.workflowRunId, checkpoint, nextNode: next ?? null });
    if (next) {
      const steps = stepOrder ?? (workflow.steps ?? []).map((step) => step.id);
      const stepIndex = steps.indexOf(next) + 1;
      if (stepIndex < 1) return;
      const stepTotal = steps.length || 8;
      await log("workflow", "step.start", `step ${stepIndex}/${stepTotal} ${next}${slug ? ` ${slug}` : ""}`, {
        node: next,
        stepIndex,
        stepTotal,
        slug
      });
      if (slug && ledger) await ledger.upsert(slug, { step: next, stepIndex });
      if (afterCheckpoint) await afterCheckpoint({ next, stepIndex });
    }
  };
  const { runtime } = createRuntime({ model, agents, tools, journal });
  const runner = new AgentWorkflowRunner({ runtime, agents, journal, onEvent });
  if (saved?.checkpoint?.nextNodeIds?.length) {
    await log(
      "workflow",
      "workflow.resume",
      `Resuming ${checkpointName} at ${saved.checkpoint.nextNodeIds[0]}.`,
      { node: saved.checkpoint.nextNodeIds[0], slug }
    );
    const result = await runner.resume(
      workflow,
      { input: saved.checkpoint.state.input },
      { checkpoint: saved.checkpoint }
    );
    if (result.status === "succeeded") await rename(file, join(directory, `${checkpointName}.done.json`));
    return result;
  }
  const result = await runner.run(workflow, { input });
  if (result.status === "succeeded") await rename(file, join(directory, `${checkpointName}.done.json`));
  return result;
}
