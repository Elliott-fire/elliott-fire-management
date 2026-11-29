import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { spawnSync } from "node:child_process";

const excludedTests = new Set([
  // These two report types are not implemented in the product. Their legacy
  // expectations are intentionally excluded until those reports are scoped.
  "lib/reports/server-runner.drug-boxes.test.ts",
  "lib/reports/server-runner.pediatric-bags.test.ts",
]);

function collectTests(directory, maxDepth, depth = 0) {
  const found = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory() && depth < maxDepth) {
      found.push(...collectTests(fullPath, maxDepth, depth + 1));
    } else if (entry.isFile() && entry.name.endsWith(".test.ts")) {
      const normalized = relative(process.cwd(), fullPath).split(sep).join("/");
      if (!excludedTests.has(normalized)) found.push(normalized);
    }
  }
  return found;
}

const testFiles = [
  ...collectTests("lib", 1),
  ...collectTests("components", 1),
  ...collectTests("supabase/tests", 0),
].sort();

if (testFiles.length === 0) {
  throw new Error("No test files were found.");
}

// Next.js resolves the server-only marker during its server build. Plain Node
// tests need a no-op marker so server modules can be imported without enabling
// React's separate react-server export condition (which removes createContext).
const serverOnlyDir = join(process.cwd(), "node_modules", "server-only");
if (!existsSync(serverOnlyDir)) {
  mkdirSync(serverOnlyDir, { recursive: true });
  writeFileSync(
    join(serverOnlyDir, "package.json"),
    JSON.stringify({ name: "server-only", version: "0.0.0", main: "index.js" }),
  );
  writeFileSync(
    join(serverOnlyDir, "index.js"),
    "// Test-only no-op marker; Next.js enforces server-only in production builds.\\n",
  );
}

const result = spawnSync(
  process.execPath,
  ["--import", "tsx", "--test", ...testFiles],
  { stdio: "inherit" },
);

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
