import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

import { AnalysisError, analyzeCase, extractJsonObjectText } from "../app/core.mjs";
import { cases as syntheticCases } from "../app/data/cases.mjs";
import { validateCaseArtifactBinding } from "./lib/prediction-integrity.mjs";

const root = fileURLToPath(new URL("../app/", import.meta.url));
const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));
const requestedPort = Number.parseInt(process.env.PORT ?? "4173", 10);
const port = Number.isFinite(requestedPort) ? requestedPort : 4173;
const requireLlm = process.env.AUTOINSIGHT_REQUIRE_LLM === "1";
const requireOpenData = process.env.AUTOINSIGHT_REQUIRE_OPEN_DATA === "1";

async function loadRuntimeCases() {
  const runtimeSpecs = [
    { caseFile: "nuscenes-case.json", artifactFile: null },
    { caseFile: "nuscenes-eval-case.json", artifactFile: "nuscenes-evaluation-fixture.json" },
    { caseFile: "nuscenes-pointpillars-case.json", artifactFile: "nuscenes-pointpillars-artifact.json" }
  ];
  const runtimeCases = [];

  for (const caseItem of syntheticCases) {
    validateCaseTaskBindings(caseItem);
    analyzeCase(caseItem, "分析脱敏案例、证据门禁与闭环任务");
    runtimeCases.push(caseItem);
  }

  for (const spec of runtimeSpecs) {
    try {
      const caseItem = JSON.parse(
        await readFile(join(root, `assets/open-data/${spec.caseFile}`), "utf8")
      );
      if (spec.artifactFile) {
        const artifact = JSON.parse(
          await readFile(join(root, `assets/open-data/${spec.artifactFile}`), "utf8")
        );
        validateCaseArtifactBinding(caseItem, artifact);
      }
      validateCaseTaskBindings(caseItem);
      analyzeCase(caseItem, "分析真实开放数据、模型证据门禁与闭环任务");
      runtimeCases.push(caseItem);
    } catch (error) {
      const code = error?.code ?? error?.name ?? "invalid_case";
      if (requireOpenData) {
        throw new Error(`Required open-data case failed to load (${spec.caseFile}: ${code}).`);
      }
      if (code !== "ENOENT") console.warn(`Optional open-data case skipped (${spec.caseFile}: ${code}).`);
    }
  }

  return runtimeCases;
}

const cases = await loadRuntimeCases();

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml"
};

function resolvePath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const relativePath = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const safePath = normalize(relativePath);

  if (safePath.startsWith("..") || safePath.includes("/../")) {
    return null;
  }

  if (safePath.startsWith("docs/")) return join(repositoryRoot, safePath);
  return join(root, safePath);
}

async function readOptionalModelConfig() {
  const fileValues = {};
  const envFile = process.env.AUTOINSIGHT_ENV_FILE;
  if (envFile) {
    try {
      const contents = await readFile(envFile, "utf8");
      for (const line of contents.split(/\r?\n/)) {
        const match = line.match(/^\s*(OPENAI_API_KEY|OPENAI_BASE_URL|OPENAI_MODEL)\s*=\s*(.*)\s*$/);
        if (!match) continue;
        fileValues[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/, "$2");
      }
    } catch {
      // Optional configuration never blocks the public, local-mode demo.
    }
  }

  const apiKey = process.env.OPENAI_API_KEY?.trim() || fileValues.OPENAI_API_KEY || null;
  const baseUrl = (
    process.env.OPENAI_BASE_URL?.trim() ||
    fileValues.OPENAI_BASE_URL ||
    "https://api.openai.com/v1"
  ).replace(/\/+$/, "");
  const model = process.env.OPENAI_MODEL?.trim() || fileValues.OPENAI_MODEL || "gpt-5.4-mini";
  const transport = baseUrl === "https://api.openai.com/v1" ? "responses" : "chat-completions";
  return { apiKey, baseUrl, model, transport };
}

const { apiKey, baseUrl, model, transport } = await readOptionalModelConfig();

function writeJson(response, status, payload) {
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8"
  });
  response.end(JSON.stringify(payload));
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > 100_000) throw new AnalysisError("PAYLOAD_TOO_LARGE", "请求内容过大。 ");
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new AnalysisError("INVALID_JSON", "请求格式无效。 ");
  }
}

function extractOutputText(responseBody) {
  for (const item of responseBody.output ?? []) {
    for (const content of item.content ?? []) {
      if (content.type === "output_text" && content.text) return content.text;
    }
  }
  throw new Error("The model returned no structured output");
}

function extractChatCompletionText(responseBody) {
  const content = responseBody.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("The compatible model returned no JSON output");
  }
  return extractJsonObjectText(content);
}

function requiredClaimBoundary(caseItem) {
  const disclosureType = caseItem.evidenceGate?.disclosure?.type;
  if (disclosureType === "official_baseline_prediction") {
    return "精确 checkpoint/config 未公开；该单帧切片不代表模型整体性能。";
  }
  if (disclosureType === "simulated_prediction") {
    return "这是模拟 prediction 沙盒，不代表真实模型性能。";
  }
  if (caseItem.evidenceGate?.level === "L0") {
    return "缺少指定模型 prediction，不能确认模型异常。";
  }
  return "当前结论仍需工程师结合对照实验确认。";
}

export function validateCaseTaskBindings(caseItem) {
  const evidenceIds = new Set((caseItem?.evidence ?? []).map((item) => item.id));
  if (!Array.isArray(caseItem?.tasks) || caseItem.tasks.length === 0) {
    throw new Error(`Case ${caseItem?.id ?? "unknown"} has no review-task semantics.`);
  }

  const taskIds = new Set();
  const requiredFields = ["id", "type", "owner", "title", "acceptance"];
  for (const task of caseItem.tasks) {
    if (requiredFields.some((field) => !String(task?.[field] ?? "").trim())) {
      throw new Error(`Case ${caseItem.id} contains an incomplete review task.`);
    }
    if (taskIds.has(task.id)) {
      throw new Error(`Case ${caseItem.id} contains duplicate review task IDs.`);
    }
    taskIds.add(task.id);
    if (
      !Array.isArray(task.evidenceRefs) ||
      task.evidenceRefs.length === 0 ||
      new Set(task.evidenceRefs).size !== task.evidenceRefs.length ||
      task.evidenceRefs.some((id) => !evidenceIds.has(id))
    ) {
      throw new Error(`Case ${caseItem.id} task ${task.id} has invalid evidence refs.`);
    }
  }
}

function validateEnrichment(value, allowedTitles, allowedTaskIds, caseItem) {
  if (!value || typeof value !== "object") throw new Error("The model output is not an object");
  const allowedKeys = new Set(["summaryEvidenceRefs", "rankedHypothesisTitles", "reviewTaskIds"]);
  if (Object.keys(value).length !== allowedKeys.size || Object.keys(value).some((key) => !allowedKeys.has(key))) {
    throw new Error("The model output contains unsupported fields");
  }
  const allowedEvidenceIds = new Set(caseItem.evidence.map((item) => item.id));
  if (
    !Array.isArray(value.summaryEvidenceRefs) ||
    value.summaryEvidenceRefs.length === 0 ||
    value.summaryEvidenceRefs.length > 5 ||
    new Set(value.summaryEvidenceRefs).size !== value.summaryEvidenceRefs.length ||
    value.summaryEvidenceRefs.some((id) => !allowedEvidenceIds.has(id))
  ) {
    throw new Error("The model summary evidence selection is invalid");
  }
  if (!Array.isArray(value.rankedHypothesisTitles) || value.rankedHypothesisTitles.length !== allowedTitles.length) {
    throw new Error("The model ranking is incomplete");
  }
  if (new Set(value.rankedHypothesisTitles).size !== allowedTitles.length) {
    throw new Error("The model ranking contains duplicates");
  }
  if (value.rankedHypothesisTitles.some((title) => !allowedTitles.includes(title))) {
    throw new Error("The model ranking contains an unknown hypothesis");
  }
  if (
    !Array.isArray(value.reviewTaskIds) ||
    value.reviewTaskIds.length < 2 ||
    value.reviewTaskIds.length > 3 ||
    new Set(value.reviewTaskIds).size !== value.reviewTaskIds.length ||
    value.reviewTaskIds.some((id) => !allowedTaskIds.includes(id))
  ) {
    throw new Error("The model review-task selection is invalid");
  }
  const topHypothesis = caseItem.hypotheses.find((item) => item.title === value.rankedHypothesisTitles[0]);
  const topHypothesisEvidenceIds = new Set(topHypothesis?.evidenceRefs ?? []);
  if (value.summaryEvidenceRefs.some((id) => !topHypothesisEvidenceIds.has(id))) {
    throw new Error("The model summary contains evidence outside the top-ranked hypothesis");
  }
  return value;
}

function buildLocalReviewFocus(caseItem) {
  return caseItem.tasks.slice(0, 2).map((task) => ({
    taskId: task.id,
    text: `${task.owner}：${task.title}`,
    evidenceRefs: task.evidenceRefs
  }));
}

async function enrichWithOpenAI(caseItem, query, localResult) {
  const allowedTitles = caseItem.hypotheses.map((item) => item.title);
  const allowedTaskIds = caseItem.tasks.map((item) => item.id);
  const systemPrompt = [
    "你是自动驾驶数据闭环分析助手。",
    "只能使用输入中的证据与候选原因，不得新增事实、数值或证据编号。",
    "相关性不能写成已证实因果；摘要必须使用‘高概率’‘可能’等不确定性表达。",
    "必须区分 ODD 环境条件、触发事件、系统异常表征和根因；不得把夜间、降雨、逆光或遮挡本身写成根因。",
    "你不能生成新的事实性摘要；只能从输入枚举中排序候选、选择 evidence ID、选择后续 task ID。",
    "summaryEvidenceRefs 中的每一个 ID 都必须属于首位候选的 evidenceRefs，不得混入其他候选或任务的证据。",
    "reviewTaskIds 只选择最值得工程师优先复核的既有任务，不得改写或新增任务。"
  ].join("\n");
  const casePayload = JSON.stringify({
    question: query,
    caseId: caseItem.id,
    caseType: caseItem.caseType,
    scenarioTaxonomy: caseItem.scenarioTaxonomy,
    modelVersion: caseItem.modelVersion,
    evidenceGate: {
      level: caseItem.evidenceGate.level,
      inputs: caseItem.evidenceGate.inputs,
      disclosure: caseItem.evidenceGate.disclosure,
      lineage: caseItem.evidenceGate.lineage,
      evaluation: caseItem.evidenceGate.evaluation
        ? Object.fromEntries(Object.entries(caseItem.evidenceGate.evaluation).filter(([key]) => !["groundTruth", "predictions"].includes(key)))
        : null
    },
    summary: caseItem.summary,
    evidence: caseItem.evidence,
    candidateHypotheses: localResult.hypotheses.map(({ evidence, ...candidate }) => candidate),
    reviewTasks: caseItem.tasks.map((task) => ({
      id: task.id,
      type: task.type,
      owner: task.owner,
      title: task.title,
      acceptance: task.acceptance,
      evidenceRefs: task.evidenceRefs
    })),
    limitations: caseItem.limitations
  });
  const requestBody = transport === "responses"
    ? {
      model,
      reasoning: { effort: "low" },
      max_output_tokens: 700,
      input: [
        { role: "system", content: [{ type: "input_text", text: systemPrompt }] },
        { role: "user", content: [{ type: "input_text", text: casePayload }] }
      ],
      text: {
        format: {
          type: "json_schema",
          name: "bad_case_analysis",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            properties: {
              summaryEvidenceRefs: {
                type: "array",
                minItems: 1,
                maxItems: Math.min(5, caseItem.evidence.length),
                uniqueItems: true,
                items: { type: "string", enum: caseItem.evidence.map((item) => item.id) }
              },
              rankedHypothesisTitles: {
                type: "array",
                minItems: allowedTitles.length,
                maxItems: allowedTitles.length,
                items: { type: "string", enum: allowedTitles }
              },
              reviewTaskIds: {
                type: "array",
                minItems: 2,
                maxItems: 3,
                uniqueItems: true,
                items: { type: "string", enum: allowedTaskIds }
              }
            },
            required: ["summaryEvidenceRefs", "rankedHypothesisTitles", "reviewTaskIds"]
          }
        }
      }
    }
    : {
      model,
      temperature: 0,
      messages: [
        { role: "system", content: `${systemPrompt}\n只输出合法 JSON，不要 Markdown 代码块；字符串内不要使用未转义的英文双引号。` },
        {
          role: "user",
          content: `${casePayload}\n输出字段必须且只能包含：summaryEvidenceRefs（1-5 个 evidence ID，且每一个都必须属于首位 rankedHypothesisTitles 对应候选的 evidenceRefs）、rankedHypothesisTitles（按支持度排序，必须恰好包含以下标题且不得改写：${allowedTitles.join("｜")}）、reviewTaskIds（阅读 reviewTasks 的 type/owner/title/acceptance/evidenceRefs 后，从 ${allowedTaskIds.join("｜")} 中选择 2-3 个）。不要生成摘要文案或新任务；确保结果可被 JSON.parse 直接解析。`
        }
      ]
    };
  const endpoint = transport === "responses" ? `${baseUrl}/responses` : `${baseUrl}/chat/completions`;
  const maxAttempts = transport === "chat-completions" ? 2 : 1;
  let enrichment;
  let lastFailure;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const attemptBody = structuredClone(requestBody);
      if (attempt > 1) {
        attemptBody.messages.push({
          role: "user",
          content: "上一次输出无法通过 JSON.parse。请重新独立生成完整合法 JSON；不要解释，不要截断，不要在字符串中使用未转义英文双引号。"
        });
      }
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        signal: AbortSignal.timeout(45_000),
        body: JSON.stringify(attemptBody)
      });

      if (!response.ok) {
        const failure = await response.json().catch(() => ({}));
        const errorCode = failure.error?.code ?? failure.error?.type ?? "unknown_error";
        const errorParam = failure.error?.param ? ` (${failure.error.param})` : "";
        throw new Error(`OpenAI request failed with ${response.status}: ${errorCode}${errorParam}`);
      }

      const responseBody = await response.json();
      const outputText = transport === "responses"
        ? extractOutputText(responseBody)
        : extractChatCompletionText(responseBody);
      enrichment = validateEnrichment(JSON.parse(outputText), allowedTitles, allowedTaskIds, caseItem);
      break;
    } catch (error) {
      lastFailure = error;
      if (attempt < maxAttempts) {
        console.warn(`Compatible model output failed validation; retrying once: ${error instanceof Error ? error.message : "unknown_error"}`);
      }
    }
  }

  if (!enrichment) throw lastFailure ?? new Error("The model enrichment is unavailable");
  const hypothesisByTitle = new Map(localResult.hypotheses.map((item) => [item.title, item]));
  const orderedHypotheses = enrichment.rankedHypothesisTitles
    .map((title) => hypothesisByTitle.get(title))
    .filter(Boolean);

  if (orderedHypotheses.length !== localResult.hypotheses.length) {
    throw new Error("The model returned an invalid hypothesis ranking");
  }
  const taskById = new Map(caseItem.tasks.map((item) => [item.id, item]));
  const primaryHypothesis = orderedHypotheses[0];

  return {
    ...localResult,
    aiSummary: `LLM 将“${primaryHypothesis.title}”列为首要复核项，并绑定 ${enrichment.summaryEvidenceRefs.join(" / ")}。${requiredClaimBoundary(caseItem)}`,
    aiSummaryCompacted: false,
    aiSummaryEvidenceRefs: enrichment.summaryEvidenceRefs,
    hypotheses: orderedHypotheses,
    reviewFocus: enrichment.reviewTaskIds.map((taskId) => {
      const task = taskById.get(taskId);
      return {
        taskId,
        text: `${task.owner}：${task.title}`,
        evidenceRefs: task.evidenceRefs
      };
    }),
    engine: { mode: "openai", model, transport }
  };
}

async function handleAnalyze(request, response) {
  try {
    const body = await readJsonBody(request);
    const caseItem = cases.find((item) => item.id === body.caseId);
    const localResult = analyzeCase(caseItem, body.query);
    const condition = body.condition ?? null;
    if (![null, "rules-only", "llm-assisted"].includes(condition)) {
      throw new AnalysisError(
        "INVALID_STUDY_CONDITION",
        "研究条件必须是 Rules-only 或 LLM-assisted。"
      );
    }

    if (condition === "rules-only") {
      writeJson(response, 200, {
        ...localResult,
        reviewFocus: buildLocalReviewFocus(caseItem),
        engine: { mode: "rules-only", model: null, transport: null }
      });
      return;
    }

    if (!apiKey) {
      if (condition === "llm-assisted") {
        throw new AnalysisError(
          "LLM_REQUIRED_UNAVAILABLE",
          "LLM-assisted 研究条件不可降级，请配置真实 LLM 后重试。"
        );
      }
      writeJson(response, 200, {
        ...localResult,
        reviewFocus: buildLocalReviewFocus(caseItem),
        engine: { mode: "local", model: null }
      });
      return;
    }

    try {
      writeJson(response, 200, await enrichWithOpenAI(caseItem, body.query, localResult));
    } catch (error) {
      const safeReason = error instanceof Error ? error.message : "unknown_error";
      console.warn(`OpenAI enrichment unavailable; using local fallback: ${safeReason}`);
      if (requireLlm || condition === "llm-assisted") {
        throw new AnalysisError(
          "LLM_REQUIRED_UNAVAILABLE",
          "真实 LLM 增强不可用，本轮验收失败；请检查模型服务后重试。"
        );
      }
      writeJson(response, 200, {
        ...localResult,
        reviewFocus: buildLocalReviewFocus(caseItem),
        engine: { mode: "local-fallback", model: null }
      });
    }
  } catch (error) {
    const isExpected = error instanceof AnalysisError;
    const status = error?.code === "LLM_REQUIRED_UNAVAILABLE" ? 503 : isExpected ? 422 : 500;
    writeJson(response, status, {
      code: isExpected ? error.code : "INTERNAL_ERROR",
      message: isExpected ? error.message : "分析服务暂时不可用。"
    });
  }
}

const server = createServer(async (request, response) => {
  const urlPath = request.url?.split("?")[0] ?? "/";

  if (request.method === "GET" && urlPath === "/api/status") {
    writeJson(response, 200, {
      mode: apiKey ? "openai-configured" : "local",
      model: apiKey ? model : null,
      transport: apiKey ? transport : null,
      caseCount: cases.length,
      openDataRequired: requireOpenData
    });
    return;
  }

  if (request.method === "POST" && urlPath === "/api/analyze") {
    await handleAnalyze(request, response);
    return;
  }

  const filePath = resolvePath(request.url ?? "/");

  if (!filePath) {
    response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Bad request");
    return;
  }

  try {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) throw new Error("Not a file");

    const body = await readFile(filePath);
    response.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Type": contentTypes[extname(filePath)] ?? "application/octet-stream"
    });
    response.end(body);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`AutoInsight AI is ready at http://127.0.0.1:${port}`);
  console.log(`Analysis engine: ${apiKey ? `OpenAI-compatible (${model}, ${transport})` : "local evidence mode"}`);
});

export { server };
