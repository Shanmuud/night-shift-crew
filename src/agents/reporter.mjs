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
      "Keep every sentence to 25 words or fewer. Use plain friendly English: no field names, camelCase, or lists. Use only numbers present in those facts.",
      "Mention every restart, failure, and recovered transient error, including a deliberate pull-the-plug test when supplied; say what the human should do first, especially behaviour-sensitive fixes. Do not repeat any fact, the headline verbatim, or advice absent from Needs you."
    ].join("\n")
  };
}
export function buildInput(facts) {
  return JSON.stringify(facts);
}
export function scriptedReply() {
  return "The night shift has left its factual handover. Please review the ready branches and any recorded failures.";
}
