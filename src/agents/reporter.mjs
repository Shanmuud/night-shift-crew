export const ROLE = "reporter";
export function spec(model) {
  return {
    id: ROLE,
    name: "Reporter",
    model: model.id,
    tools: [],
    instructions: `ROLE: reporter\nWrite an honest, slightly playful morning handover from the supplied facts in at most 120 words. Mention every failure and restart supplied; never invent numbers; end with what the human needs.`
  };
}
export function buildInput(facts) {
  return String(facts);
}
export function scriptedReply() {
  return "The night shift has left its factual handover. Please review the ready branches and any recorded failures.";
}
