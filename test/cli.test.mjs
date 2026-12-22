import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import test from "node:test";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);

test("CLI help runs when spawned as a module", async () => {
  const { stdout } = await execFile(process.execPath, ["src/cli.mjs", "help"]);
  assert.match(stdout, /Usage: node src\/cli\.mjs <command>/);
});
