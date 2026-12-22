import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseTirionOutput, runTirion } from "../src/tirion.mjs";

const SAMPLE_OUTPUT = `Fixed the issue.\ntool: apply_patch, src/lib/x.js\ntirion: completed in 9s, 1 tool call, 1 file, gpt-5.6-terra, 18,589 input and 92 output tokens, $0.03, session sess_e3f993eefb87cdaa`;

test("Tirion output parser returns the answer and optional summary fields", () => {
  assert.deepEqual(parseTirionOutput(SAMPLE_OUTPUT), {
    sessionId: "sess_e3f993eefb87cdaa",
    costUsd: 0.03,
    toolCalls: 1,
    filesTouched: ["src/lib/x.js"],
    durationSec: 9,
    answer: "Fixed the issue."
  });
  assert.deepEqual(parseTirionOutput("Just an answer."), {
    sessionId: null,
    costUsd: null,
    toolCalls: null,
    filesTouched: [],
    durationSec: null,
    answer: "Just an answer."
  });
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
    log: async () => {}
  };
  const result = await runTirion(options);
  await runTirion(options);

  assert.equal(result.sessionId, "fake");
  assert.equal(result.exitCode, 0);
  assert.deepEqual(result.filesTouched, ["sample.js"]);
  assert.match(await readFile(join(directory, "sample.js"), "utf8"), /second = true; \/\/ nightshift-fixed/);
  assert.equal((await readFile(join(directory, "sample.js"), "utf8")).match(/nightshift-fixed/g).length, 1);
  assert.match(await readFile(transcript, "utf8"), /fake Tirion/);
});
