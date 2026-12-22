import assert from "node:assert/strict";
import test from "node:test";
import { createModel } from "../src/model.mjs";

test("model uses a scripted responder for offline turns", async () => {
  const model = createModel(
    { model: "scripted" },
    { scriptedResponder: (request) => `saw ${request.messages.at(-1).content}` }
  );
  const response = await model.generate({ messages: [{ role: "user", content: "a brief" }], tools: [] });

  assert.equal(model.id, "scripted");
  assert.equal(response.content, "saw a brief");
  assert.equal(model.calls, 1);
});

test("model builds a real provider from its configured model spec", () => {
  const model = createModel({ model: "openai:gpt-5.4-mini" });
  assert.equal(model.id, "openai:gpt-5.4-mini");
});
