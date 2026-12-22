import { createProviderFromModel } from "@future-agi/omega-core";
import { scriptedModel } from "@future-agi/omega-core/testing";

const SCRIPTED_TURNS = 1_000;

function defaultResponder() {
  return { content: "" };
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
