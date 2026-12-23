import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseTirionOutput, runTirion } from "../src/tirion.mjs";

const SAMPLE_OUTPUT = `Fixed the issue.\ntool: apply_patch, src/lib/x.js\ntirion: completed in 9s, 1 tool call, 1 file, gpt-5.6-terra, 18,589 input and 92 output tokens, $0.03, session sess_e3f993eefb87cdaa`;

test("Tirion transcript parsing preserves tool paths and call counts", () => {
  const fileCases = [
    ["tool: shell, ran npm test  ", ["ran npm test"]],
    ["tool:shell,x", ["x"]],
    ["tool: shell, src/a.mjs\ntool: apply_patch, src/b.mjs", ["src/a.mjs", "src/b.mjs"]],
    ["tool: shell no comma", []],
    ["", []],
    ["tool: , x", ["x"]],
    ["TOOL: shell, upper", ["upper"]],
    ["text\ntool: shell, src/a.mjs\ntext", ["src/a.mjs"]]
  ];
  for (const [output, expected] of fileCases) {
    assert.deepEqual(parseTirionOutput(output).filesTouched, expected);
  }

  const callCases = [
    ["tirion: completed in 1s, 36 tool calls", 36],
    ["tirion: completed in 1s, 1,234 tool call", 1234],
    ["tirion: completed in 1s, 0 tool calls", 0],
    ["tirion: completed in 1s, no tool calls", null],
    ["tirion: completed in 1s, 2 TOOL CALLS", 2],
    ["tirion: completed in 1s, 12 tools", null],
    ["tirion: completed in 1s, 45 tool call", 45],
    ["tirion: completed in 1s, 7 tool calls, 2 files", 7]
  ];
  for (const [summary, expected] of callCases) {
    assert.equal(parseTirionOutput(summary).toolCalls, expected);
  }
});

test("Tirion output parser returns the answer and optional summary fields", () => {
  assert.deepEqual(parseTirionOutput(SAMPLE_OUTPUT), {
    sessionId: "sess_e3f993eefb87cdaa",
    costUsd: 0.03,
    toolCalls: 1,
    filesTouched: ["src/lib/x.js"],
    durationSec: 9,
    outcome: "completed",
    answer: "Fixed the issue."
  });
  assert.deepEqual(parseTirionOutput("Just an answer."), {
    sessionId: null,
    costUsd: null,
    toolCalls: null,
    filesTouched: [],
    durationSec: null,
    outcome: "unknown",
    answer: "Just an answer."
  });
});

test("Tirion parser reads stderr metadata and marks incomplete runs", () => {
  const parsed = parseTirionOutput(
    "Fixed the issue.",
    "tirion: session sess_start\ntool: apply_patch, src/lib/x.js\ntirion: incomplete after 1m 06s, 8 tool calls, 2 failed, 2 files, gpt-5.6-terra, $0.08, session sess_done"
  );
  assert.equal(parsed.outcome, "incomplete");
  assert.equal(parsed.sessionId, "sess_done");
  assert.equal(parsed.costUsd, 0.08);
  assert.deepEqual(parsed.filesTouched, ["src/lib/x.js"]);
  assert.equal(parsed.answer, "Fixed the issue.");
});

test("fake Tirion fixes declared lines and leaves a useful transcript", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nightshift-tirion-"));
  const brief = join(directory, "brief.md");
  const transcript = join(directory, "run.log");
  await writeFile(join(directory, "sample.js"), "const first = true;\nconst second = true;\n", "utf8");
  await writeFile(brief, "Fix the selected line.", "utf8");
  await writeFile(`${brief}.json`, JSON.stringify({ file: "sample.js", lines: [2] }), "utf8");

  const options = {
    config: { tirionBin: "tirion", fakeTirion: true },
    dir: directory,
    briefFile: brief,
    transcriptFile: transcript,
    log: async (_scope, _event, message) => logs.push(message)
  };
  const logs = [];
  const result = await runTirion(options);
  await runTirion(options);

  assert.equal(result.sessionId, "fake");
  assert.equal(result.exitCode, 0);
  assert.deepEqual(result.filesTouched, ["sample.js"]);
  assert.match(await readFile(join(directory, "sample.js"), "utf8"), /second = true; \/\/ nightshift-fixed/);
  assert.equal((await readFile(join(directory, "sample.js"), "utf8")).match(/nightshift-fixed/g).length, 1);
  assert.match(await readFile(transcript, "utf8"), /fake Tirion/);
  assert.match(logs[1], /1 file/);
  assert.doesNotMatch(logs[1], /1 lines/);
});
