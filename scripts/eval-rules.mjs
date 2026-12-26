// Runs the live AI rule-assistant eval. Spends API credits.
// Usage: npm run eval:rules   (needs ANTHROPIC_API_KEY in .env.local, or `ant auth login`)
import { spawnSync } from "node:child_process";
const r = spawnSync(process.execPath, ["node_modules/vitest/vitest.mjs", "run", "lib/ai/rules.eval.test.ts"], {
  stdio: "inherit",
  env: { ...process.env, RUN_AI_EVAL: "1" },
});
process.exit(r.status ?? 1);
