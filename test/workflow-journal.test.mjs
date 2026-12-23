import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  AgentWorkflowRunner,
  defineWorkflow,
  inputStep,
  outputStep,
  tool,
  toolJournalSource,
  toolStep
} from "@future-agi/omega-core";
import { createModel } from "../src/model.mjs";
import { createFixIssueTools } from "../src/workflows/fix-issue.mjs";
import { createRuntime, runOrResume } from "../src/workflows/runner.mjs";
import { createScoutTools } from "../src/workflows/scout-sweep.mjs";

const noop = async () => {};

function everyToolIsSafe(tools) {
  return tools.every(({ annotations }) => annotations?.readOnly === true || annotations?.idempotent === true);
}

test("runOrResume uses an explicit durable Omega tool journal", async (t) => {
  const shiftDir = await mkdtemp(join(tmpdir(), "nightshift-tool-journal-"));
  t.after(() => rm(shiftDir, { recursive: true, force: true }));
  const tools = [
    tool({
      name: "echo",
      description: "Return its input.",
      inputSchema: { value: "string" },
      annotations: { readOnly: true },
      execute: async ({ value }) => ({ value })
    })
  ];
  const workflow = defineWorkflow({
    id: "journal-test",
    name: "Journal test",
    steps: [
      inputStep(),
      toolStep("echo", "echo", { arguments: { value: "{{input.value}}" } }),
      outputStep("final", { inputFrom: "nodes.echo.content" })
    ]
  }).workflow;
  const warnings = [];
  const onWarning = (warning) => warnings.push(warning);
  process.on("warning", onWarning);
  try {
    const result = await runOrResume({
      workflow,
      input: { value: "saved" },
      checkpointName: "journal-test",
      shiftDir,
      model: createModel({ model: "scripted" }),
      agents: [],
      tools,
      log: noop
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(result.status, "succeeded");
    assert.equal(
      warnings.some(({ code }) => code === "OMEGA_WORKFLOW_TOOL_JOURNAL_ABSENT"),
      false
    );
  } finally {
    process.off("warning", onWarning);
  }
  const journal = await readFile(join(shiftDir, "checkpoints", "journal-test.tool-journal.json"), "utf8");
  assert.match(journal, /"status":"succeeded"/);
});

test("workflow runner receives an explicit journal", () => {
  const journal = { store: { save: noop, get: noop, list: async () => [] }, runId: "source-test" };
  const { runtime } = createRuntime({
    model: createModel({ model: "scripted" }),
    agents: [],
    tools: [],
    journal
  });
  const runner = new AgentWorkflowRunner({ runtime, agents: [], journal });
  assert.equal(toolJournalSource(runtime), "explicit");
  assert.equal(toolJournalSource(runner), "explicit");
});

test("crew workflow tools are read-only or idempotent", () => {
  assert.equal(
    everyToolIsSafe(createFixIssueTools({ config: { worktreesDir: "worktrees" } }, { slug: "issue" })),
    true
  );
  assert.equal(everyToolIsSafe(createScoutTools({ config: {} }, 1)), true);
});
