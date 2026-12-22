import assert from "node:assert/strict";
import test from "node:test";
import { environmentSecrets, redact } from "../src/redact.mjs";

test("redact replaces configured and environment secret values", () => {
  const env = { API_KEY: "key-value", SONAR_TOKEN: "sonar-token", PUBLIC: "visible" };
  assert.deepEqual(environmentSecrets(env).sort(), ["key-value", "sonar-token"]);
  assert.equal(redact("key-value sonar-token visible", environmentSecrets(env)), "*** *** visible");
});
