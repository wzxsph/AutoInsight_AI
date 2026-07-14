import { readFile, readdir, stat } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { analyzeWithMock, getMockStatus } from "../app/mock-api.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const publicRoot = fileURLToPath(new URL("../dist/public/", import.meta.url));
const requiredFiles = [
  "index.html",
  "styles.css",
  "app.js",
  "core.mjs",
  "evaluation.mjs",
  "assets.mjs",
  "data/cases.mjs",
  "favicon.svg"
];
const textExtensions = new Set([".css", ".html", ".js", ".mjs", ".svg"]);
const forbiddenTerms = [
  ["H", "R"],
  ["INTER", "VIEW"],
  ["面", "试"],
  ["招", "聘"],
  ["求", "职"],
  ["岗", "位", "考", "核"],
  ["候", "选", "人"],
  ["长", "安"],
  ["Chat", "GPT"],
  ["Co", "dex"],
  ["私", "人", "对", "话"]
].map((parts) => parts.join(""));
const forbiddenPatterns = [
  new RegExp(`(^|[^A-Za-z])${forbiddenTerms[0]}([^A-Za-z]|$)`, "i"),
  new RegExp(forbiddenTerms.slice(1).join("|"), "i"),
  /(^|[^A-Za-z0-9])(?:sk-[A-Za-z0-9_-]{20,}|gho_[A-Za-z0-9]{20,})/i,
  /\/home\/[^/]+\//
];

async function listFiles(directory) {
  const output = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) output.push(...await listFiles(path));
    else if (entry.isFile()) output.push(path);
  }
  return output;
}

for (const filename of requiredFiles) {
  const fileStat = await stat(join(publicRoot, filename));
  if (!fileStat.isFile()) throw new Error(`Missing public asset: ${filename}`);
}

try {
  await stat(join(publicRoot, "assets/open-data"));
  throw new Error("Public build contains local open-data assets.");
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
}

const publicFiles = await listFiles(publicRoot);
for (const file of publicFiles) {
  if (!textExtensions.has(extname(file))) continue;
  const content = await readFile(file, "utf8");
  const matched = forbiddenPatterns.find((pattern) => pattern.test(content));
  if (matched) {
    throw new Error(`Public build contains forbidden text (${matched}) in ${relative(root, file)}.`);
  }
}

const status = getMockStatus();
if (
  status.mode !== "mock" ||
  status.transport !== "deterministic" ||
  status.caseCount !== 2 ||
  status.openDataRequired !== false
) {
  throw new Error("Public Mock status contract changed.");
}

const analysis = analyzeWithMock({
  caseId: "BC-20260708-0142",
  query: "分析 Cut-in 证据并生成闭环任务"
});
if (
  analysis.engine?.mode !== "mock" ||
  !analysis.aiSummary?.includes("确定性演示输出") ||
  analysis.aiSummaryEvidenceRefs.some((id) => !analysis.hypotheses[0].evidenceRefs.includes(id))
) {
  throw new Error("Public Mock analysis contract changed.");
}

console.log(`Public release validation: PASS (${publicFiles.length} assets, ${status.caseCount} synthetic cases, deterministic Mock).`);
