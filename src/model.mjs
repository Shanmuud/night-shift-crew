import { createProviderFromModel } from "@future-agi/omega-core";
import { scriptedModel } from "@future-agi/omega-core/testing";

const SCRIPTED_TURNS = 1_000;

export function scriptedResponder(request) {
  const instructions = [
    request?.system,
    request?.instructions,
    ...(request?.messages ?? []).map((message) => message?.content)
  ]
    .filter(Boolean)
    .join("\n");
  const role = instructions.match(/^ROLE:\s*(\w+)/im)?.[1];
  const text = request?.messages?.at(-1)?.content ?? "";
  const replies = {
    scout: () => import("./agents/scout.mjs").then(({ scriptedReply }) => scriptedReply(text)),
    fixer: () => import("./agents/fixer.mjs").then(({ scriptedReply }) => scriptedReply(text)),
    gatekeeper: () => import("./agents/gatekeeper.mjs").then(({ scriptedReply }) => scriptedReply(text)),
    reporter: () => import("./agents/reporter.mjs").then(({ scriptedReply }) => scriptedReply(text))
  };
  return role && replies[role] ? replies[role]().then((content) => ({ content })) : { content: "" };
}

function defaultResponder(request) {
  return scriptedResponder(request);
}

/**
 * Create the provider used by Night Shift agents.
 * @param {{model: string}} config Loaded Night Shift configuration.
 * @param {{scriptedResponder?: (request: object) => object | string | Promise<object | string>}} [options={}] Offline scripted-model options.
 * @returns {object} Omega model provider.
 */
export function createModel(config, { scriptedResponder = defaultResponder } = {}) {
  if (config.model !== "scripted") return createProviderFromModel(config.model);
  return scriptedModel({
    id: "scripted",
    turns: Array.from({ length: SCRIPTED_TURNS }, () => scriptedResponder)
  });
}
