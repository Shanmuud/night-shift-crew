export const ROLE = "fixer";

/** Build the Fixer agent specification. */
export function spec(model) {
  return {
    id: ROLE,
    name: "Fixer",
    model: model.id,
    tools: [],
    instructions: `ROLE: fixer\nWrite a precise plain-Markdown implementation brief. Start with one line naming the file and rule. Name every issue line and message and the rule intent. State these constraints: change only the issues required; keep behaviour identical; do not touch tests, docs, package files or other files; do not add dependencies; do not reformat unrelated code; stop if the fix would change behaviour; do not run the test suite or any build; the crew's Gatekeeper runs the tests after you; only edit the file. No preamble.`
  };
}

/** Convert issue context into agent input. */
export function buildInput(context) {
  return String(context);
}

/** Return the deterministic offline Fixer reply. */
export function scriptedReply(text) {
  return `## Fix brief\n\n${text}\n\nConstraints: change only the listed issues; preserve behaviour exactly; do not touch tests, docs, package files, or other files; add no dependencies; do not reformat unrelated code; stop if the fix would change behaviour; do not run the test suite or any build; the crew's Gatekeeper runs the tests after you; only edit the file.`;
}
