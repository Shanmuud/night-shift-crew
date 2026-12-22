import { join } from "node:path";
import { headSha } from "./git.mjs";
import { readJson, writeJsonAtomic } from "./store.mjs";

export async function ensureBaseline(ctx) {
  const sha = await headSha(ctx.config.targetRepo);
  const file = join(ctx.shiftDir, "baseline.json");
  const existing = await readJson(file, null);
  if (existing?.sha === sha) return existing.issues;
  return ctx.effects.once(`baseline:${sha}`, async () => {
    const issues = await ctx.sonar.searchIssues(ctx.config.sonarProjectKey);
    await writeJsonAtomic(file, { sha, issues });
    return issues;
  });
}
