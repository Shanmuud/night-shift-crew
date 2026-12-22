import { FileMemoryStore, createMemoryRecord } from "@future-agi/omega-memory";

export function createLessons({ file = "runs/crew-memory.json", log } = {}) {
  const store = new FileMemoryStore(file, { encryption: false });
  const warn = async (error) => {
    if (log)
      await log("lessons", "lesson.warning", "Could not use crew memory; continuing.", {
        error: error.message
      });
  };
  return {
    async remember({ rule, file: sourceFile, outcome, reason }) {
      try {
        await store.put(
          createMemoryRecord({
            scope: "workspace",
            workspaceId: "nightshift",
            content: `Rule ${rule} in ${sourceFile} was ${outcome}: ${reason}`,
            tags: ["lesson", rule],
            importance: 0.7
          })
        );
      } catch (error) {
        await warn(error);
      }
    },
    async recall(rules) {
      try {
        const results = await Promise.all(
          [...new Set(rules)].map((rule) =>
            store.search({ text: rule, scopes: ["workspace"], workspaceId: "nightshift" })
          )
        );
        return results
          .flat()
          .map((hit) => hit.record?.content)
          .filter(Boolean)
          .slice(0, 8);
      } catch (error) {
        await warn(error);
        return [];
      }
    }
  };
}
