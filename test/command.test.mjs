import assert from "node:assert/strict";
import test from "node:test";
import { runShellCommand, tailOutput } from "../src/command.mjs";

test("configured shell commands run and retain their output tail", async () => {
  const result = await runShellCommand({
    command: `"${process.execPath}" -e "console.log('shell command')"`,
    cwd: process.cwd(),
    timeoutMs: 5_000
  });
  assert.equal(result.exitCode, 0);
  assert.match(result.stdout, /shell command/);
  assert.equal(tailOutput("a".repeat(4_001)).length, 4_000);
});
