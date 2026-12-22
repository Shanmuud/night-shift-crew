export const ROLE = "scout";

export function spec(model) {
  return {
    id: ROLE,
    name: "Scout",
    model: model.id,
    tools: [],
    instructions: `ROLE: scout\nYou are a careful tech lead deciding what may be fixed unattended tonight. Trust the deterministic facts supplied for each candidate over guesses. A candidate is safe only when the fix is local, mechanical, and cannot change behaviour for any caller. An S6861 item whose facts say namesUnknown is true must be attempt, never safe. An S6861 item whose exported names are never reassigned is mechanical and safe. An S7773 item whose facts say sameSemantics is true is safe. Use attempt when a change might alter behaviour in edge cases but the target tests and gate can detect regressions; it is worth trying because a human must still review every ready item. Use unsafe for public API changes, changes requiring test updates, or changes that cannot be checked. Answer only JSON: [{ "slug", "verdict": "safe"|"attempt"|"unsafe", "reason", "priority": 1-10 }]. Use lessons from earlier shifts.`
  };
}

export function buildInput({ candidates, lessons = [] }) {
  return `Candidates:\n${candidates.map((item) => `- ${item.slug}\n  rule: ${item.rule} (${item.ruleName ?? item.rule})\n  file: ${item.file}\n  issues: ${item.issues.map((issue) => `${issue.line ?? issue.textRange?.startLine}: ${issue.message}`).join("; ")}\n  deterministic facts: ${JSON.stringify(item.facts ?? {})}\n  excerpt:\n${item.excerpt ?? "(unavailable)"}`).join("\n\n")}\n\nPast lessons:\n${lessons.join("\n") || "(none)"}`;
}

function jsonValue(text) {
  const match =
    String(text).match(/```(?:json)?\s*([\s\S]*?)```/i) ?? String(text).match(/[\[{][\s\S]*[\]}]/);
  return match ? JSON.parse(match[1] ?? match[0]) : JSON.parse(text);
}

export function parse(text, candidates = []) {
  try {
    const parsed = jsonValue(text);
    if (!Array.isArray(parsed)) throw new Error("Scout response is not an array.");
    const bySlug = new Map(parsed.filter((entry) => entry?.slug).map((entry) => [entry.slug, entry]));
    return candidates.map((candidate) => {
      const verdict = bySlug.get(candidate.slug);
      return ["safe", "attempt", "unsafe"].includes(verdict?.verdict)
        ? {
            slug: candidate.slug,
            verdict: verdict.verdict,
            reason: String(verdict.reason ?? "No reason given."),
            priority: Math.max(1, Math.min(10, Number(verdict.priority) || 1))
          }
        : {
            slug: candidate.slug,
            verdict: "unsafe",
            reason: "Scout did not return a valid verdict.",
            priority: 1
          };
    });
  } catch {
    return candidates.map((candidate) => ({
      slug: candidate.slug,
      verdict: "unsafe",
      reason: "Scout output was not valid JSON.",
      priority: 1
    }));
  }
}

export function scriptedReply(text) {
  const candidates = [...String(text).matchAll(/^- ([^\n]+)$/gm)].map((match) => match[1]);
  return JSON.stringify(
    candidates.map((slug, index) => ({
      slug,
      verdict: "safe",
      reason: "Scripted offline approval.",
      priority: candidates.length - index
    }))
  );
}
