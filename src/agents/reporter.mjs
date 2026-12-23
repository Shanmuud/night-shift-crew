export const ROLE = "reporter";
export function spec(model) {
  return {
    id: ROLE,
    name: "Reporter",
    model: model.id,
    tools: [],
    instructions: [
      "ROLE: reporter",
      "Write 2 or 3 short handover sentences using only the supplied facts. Lead with what the reader must do.",
      "Use a crisp, dry teammate voice. Keep every sentence to 25 words or fewer. Use plain English: no field names, camelCase, lists, exclamation marks, or hype words such as amazing, great job, or successfully.",
      "Mention every restart, failure, recovered transient error, and Gatekeeper veto count when supplied. Name deliberate pull-the-plug tests. Do not repeat facts, the headline verbatim, or advice absent from Needs you."
    ].join("\n")
  };
}
export function buildInput(facts) {
  return JSON.stringify(facts);
}
export function scriptedReply() {
  return "Review the ready branches first. The report records the remaining checks and failures.";
}
