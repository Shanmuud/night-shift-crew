export const ROLE = "reporter";
export function spec(model) {
  return {
    id: ROLE,
    name: "Reporter",
    model: model.id,
    tools: [],
    instructions: [
      "ROLE: reporter",
      "Write 2 or 3 natural handover sentences a teammate would say, using only the supplied facts.",
      "Use plain words: no field names, camelCase, or lists. Use only numbers present in those facts.",
      "Mention every restart and failure, do not repeat the headline verbatim, and never advise anything absent from Needs you."
    ].join("\\n")
  };
}
export function buildInput(facts) {
  return JSON.stringify(facts);
}
export function scriptedReply() {
  return "The night shift has left its factual handover. Please review the ready branches and any recorded failures.";
}
