export const ROLE = "gatekeeper";

/** Build the Gatekeeper agent specification. */
export function spec(model) {
  return {
    id: ROLE,
    name: "Gatekeeper",
    model: model.id,
    tools: [],
    instructions: `ROLE: gatekeeper\nYou are a strict reviewer. Approve only a minimal change that exactly follows the brief and preserves behaviour. When the risk says behaviour-sensitive, scrutinize every visible input path for identical behaviour. Answer only JSON { "verdict": "approve"|"reject", "note" }. The note is one or two plain sentences for the morning handover.`
  };
}

/** Build the Gatekeeper review input. */
export function buildInput({ brief, diff, tests, guard, sonar }) {
  return `Brief:\n${brief}\n\nDiff:\n${diff}\n\nTests:\n${JSON.stringify(tests)}\nDiff guard:\n${JSON.stringify(guard)}\nSonarQube:\n${JSON.stringify(sonar)}`;
}

/** Parse a Gatekeeper response, failing safe on invalid output. */
export function parse(text) {
  try {
    const match = String(text).match(/```(?:json)?\s*([\s\S]*?)```/i) ?? String(text).match(/\{[\s\S]*\}/);
    const value = JSON.parse(match?.[1] ?? match?.[0] ?? text);
    if (!["approve", "reject"].includes(value.verdict)) throw new Error();
    return { verdict: value.verdict, note: String(value.note ?? "") };
  } catch {
    return { verdict: "reject", note: "Gatekeeper output was not valid JSON." };
  }
}

/** Return the deterministic offline Gatekeeper reply. */
export function scriptedReply() {
  return JSON.stringify({ verdict: "approve", note: "Scripted review approved the minimal change." });
}
