import assert from "node:assert/strict";
import test from "node:test";
import { cmdPath } from "../src/process.mjs";

test("cmdPath returns the fixed Windows command processor path", () => {
  assert.match(cmdPath(), /System32[\\/]cmd\.exe$/);
});
