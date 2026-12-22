export const ROLE = "scout";

export function spec(model) {
  return {
    id: ROLE,
    name: "Scout",
    model: model.id,
    tools: [],
    instructions: `ROLE: scout\nYou are a careful tech lead deciding what may be fixed unattended tonight. A candidate is safe only when the fix is local, mechanical, and cannot change behaviour for any caller. Treat semantic changes, public APIs, test updates, unclear cases, coercion changes (isFinite/isNaN), exported var-to-const changes, and regex rewrites as unsafe. You may mark a semantic rule safe only when the excerpt proves all values already have the required type. Answer only JSON: [{ "slug", "verdict": "safe"|"unsafe", "reason", "priority": 1-10 }]. Use lessons from earlier shifts.`
  };
}

export function buildInput({ candidates, lessons = [] }) {
  return `Candidates:\n${candidates.map((item) => `- ${item.slug}\n  rule: ${item.rule} (${item.ruleName ?? item.rule})\n  file: ${item.file}\n  issues: ${item.issues.map((issue) => `${issue.line ?? issue.textRange?.startLine}: ${issue.message}`).join("; ")}\n  excerpt:\n${item.excerpt ?? "(unavailable)"}`).join("\n\n")}\n\nPast lessons:\n${lessons.join("\n") || "(none)"}`;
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
      return verdict?.verdict === "safe" || verdict?.verdict === "unsafe"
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
