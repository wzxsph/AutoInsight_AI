import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

const workspace = fileURLToPath(new URL("../", import.meta.url));
const port = 43179;
const baseUrl = `http://127.0.0.1:${port}`;

function startServer() {
  const env = { ...process.env, PORT: String(port) };
  delete env.OPENAI_API_KEY;
  delete env.AUTOINSIGHT_ENV_FILE;

  const child = spawn(process.execPath, ["scripts/server.mjs"], {
    cwd: workspace,
    env,
    stdio: ["ignore", "pipe", "pipe"]
  });

  const ready = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Server startup timed out")), 5_000);
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code !== null && code !== 0) reject(new Error(`Server exited with ${code}`));
    });
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      if (chunk.includes("AutoInsight AI is ready")) {
        clearTimeout(timeout);
        resolve();
      }
    });
  });

  return { child, ready };
}

function startConfiguredServer(appPort, envOverrides) {
  const child = spawn(process.execPath, ["scripts/server.mjs"], {
    cwd: workspace,
    env: {
      ...process.env,
      PORT: String(appPort),
      AUTOINSIGHT_REQUIRE_LLM: "1",
      ...envOverrides
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const ready = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Configured server startup timed out: ${stderr}`)), 5_000);
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code !== null && code !== 0) reject(new Error(`Configured server exited with ${code}: ${stderr}`));
    });
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      if (chunk.includes("AutoInsight AI is ready")) {
        clearTimeout(timeout);
        resolve();
      }
    });
  });

  return { child, ready };
}

async function startFakeCompatibleLlm(fakePort, createOutput) {
  const requests = [];
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    requests.push(body);
    const output = createOutput(body, requests.length);
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(output) } }]
    }));
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(fakePort, "127.0.0.1", resolve);
  });
  return {
    requests,
    close: () => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  };
}

function readCasePayload(requestBody) {
  const content = requestBody.messages.at(-1).content;
  const marker = content.indexOf("\n输出字段必须且只能包含：");
  assert.ok(marker > 0, "The compatible-model request did not contain the structured case payload.");
  return JSON.parse(content.slice(0, marker));
}

test("public server starts without secrets and serves the full analysis flow", { timeout: 10_000 }, async (context) => {
  const { child, ready } = startServer();
  context.after(() => child.kill("SIGTERM"));
  await ready;

  const pageResponse = await fetch(`${baseUrl}/`);
  assert.equal(pageResponse.status, 200);
  assert.match(await pageResponse.text(), /场景与 Bad Case 证据审查/);

  const statusResponse = await fetch(`${baseUrl}/api/status`);
  const status = await statusResponse.json();
  assert.equal(status.mode, "local");
  assert.equal(status.model, null);
  assert.equal(status.transport, null);
  assert.equal(status.openDataRequired, false);
  assert.ok(status.caseCount >= 2, "The public server must expose at least the two bundled demo cases.");

  const analysisResponse = await fetch(`${baseUrl}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      caseId: "BC-20260708-0142",
      query: "分析高速公路主线 Cut-in 场景中的 MOT ID Switch 并生成闭环任务"
    })
  });
  assert.equal(analysisResponse.status, 200);
  const analysis = await analysisResponse.json();
  assert.equal(analysis.engine.mode, "local");
  assert.equal(analysis.decisionStatus, "待工程师确认");
  assert.equal(analysis.tasks.length, 3);
  assert.equal(analysis.traceability.evidenceCount, 4);

  const rulesResponse = await fetch(`${baseUrl}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      caseId: "BC-20260708-0142",
      query: "分析证据并生成闭环任务",
      condition: "rules-only"
    })
  });
  assert.equal(rulesResponse.status, 200);
  assert.equal((await rulesResponse.json()).engine.mode, "rules-only");

  const unavailableLlmStudyResponse = await fetch(`${baseUrl}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      caseId: "BC-20260708-0142",
      query: "分析证据并生成闭环任务",
      condition: "llm-assisted"
    })
  });
  assert.equal(unavailableLlmStudyResponse.status, 503);
  assert.equal((await unavailableLlmStudyResponse.json()).code, "LLM_REQUIRED_UNAVAILABLE");

  const invalidConditionResponse = await fetch(`${baseUrl}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      caseId: "BC-20260708-0142",
      query: "分析证据并生成闭环任务",
      condition: "uncontrolled"
    })
  });
  assert.equal(invalidConditionResponse.status, 422);
  assert.equal((await invalidConditionResponse.json()).code, "INVALID_STUDY_CONDITION");

  const invalidResponse = await fetch(`${baseUrl}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ caseId: "BC-20260708-0142", query: "看下" })
  });
  assert.equal(invalidResponse.status, 422);
  const invalidPayload = await invalidResponse.json();
  assert.equal(invalidPayload.code, "EMPTY_QUERY");
});

test("LLM receives complete task semantics and preserves each selected task's evidence binding", { timeout: 15_000 }, async (context) => {
  const fakePort = 43180;
  const appPort = 43181;
  const fakeLlm = await startFakeCompatibleLlm(fakePort, () => ({
    summaryEvidenceRefs: ["E-01", "E-04"],
    rankedHypothesisTitles: [
      "低照度 + 局部遮挡下的检测鲁棒性不足",
      "跟踪 ID 切换放大了目标稳定时间"
    ],
    reviewTaskIds: ["TASK-DATA-0142", "TASK-LABEL-0142"]
  }));
  const configured = startConfiguredServer(appPort, {
    OPENAI_API_KEY: "test-only-key",
    OPENAI_BASE_URL: `http://127.0.0.1:${fakePort}/v1`,
    OPENAI_MODEL: "fake-contract-model"
  });
  context.after(() => configured.child.kill("SIGTERM"));
  context.after(() => fakeLlm.close());
  await configured.ready;

  const response = await fetch(`http://127.0.0.1:${appPort}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      caseId: "BC-20260708-0142",
      query: "分析 Cut-in 证据并选择有依据的闭环任务"
    })
  });
  assert.equal(response.status, 200);
  const analysis = await response.json();
  assert.equal(analysis.engine.mode, "openai");
  assert.equal(fakeLlm.requests.length, 1);

  const payload = readCasePayload(fakeLlm.requests[0]);
  assert.equal(payload.reviewTasks.length, 3);
  for (const task of payload.reviewTasks) {
    assert.deepEqual(
      Object.keys(task).sort(),
      ["acceptance", "evidenceRefs", "id", "owner", "title", "type"],
      "Every enumerated task must include its complete, sanitized task semantics."
    );
    assert.ok(task.evidenceRefs.length > 0);
  }
  assert.equal(payload.evidenceGate.evaluation.groundTruth, undefined);
  assert.equal(payload.evidenceGate.evaluation.predictions, undefined);
  assert.deepEqual(analysis.reviewFocus, [
    {
      taskId: "TASK-DATA-0142",
      text: "数据工程：检索 50 条夜间降雨 × 遮挡 Cut-in 对照样本",
      evidenceRefs: ["E-01", "E-04"]
    },
    {
      taskId: "TASK-LABEL-0142",
      text: "标注 QA：复核连续帧目标 ID 与遮挡属性",
      evidenceRefs: ["E-01", "E-02"]
    }
  ]);
  assert.notDeepEqual(
    analysis.reviewFocus[1].evidenceRefs,
    analysis.aiSummaryEvidenceRefs,
    "Task evidence must not be overwritten with the shared summary refs."
  );
});

test("required-LLM flow rejects summary refs unrelated to the top-ranked hypothesis", { timeout: 15_000 }, async (context) => {
  const fakePort = 43182;
  const appPort = 43185;
  const fakeLlm = await startFakeCompatibleLlm(fakePort, () => ({
    summaryEvidenceRefs: ["E-02"],
    rankedHypothesisTitles: [
      "低照度 + 局部遮挡下的检测鲁棒性不足",
      "跟踪 ID 切换放大了目标稳定时间"
    ],
    reviewTaskIds: ["TASK-DATA-0142", "TASK-LABEL-0142"]
  }));
  const configured = startConfiguredServer(appPort, {
    OPENAI_API_KEY: "test-only-key",
    OPENAI_BASE_URL: `http://127.0.0.1:${fakePort}/v1`,
    OPENAI_MODEL: "fake-contract-model"
  });
  context.after(() => configured.child.kill("SIGTERM"));
  context.after(() => fakeLlm.close());
  await configured.ready;

  const response = await fetch(`http://127.0.0.1:${appPort}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      caseId: "BC-20260708-0142",
      query: "分析 Cut-in 证据并选择有依据的闭环任务"
    })
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "LLM_REQUIRED_UNAVAILABLE");
  assert.equal(fakeLlm.requests.length, 2, "Invalid evidence refs should fail both validation attempts.");
});

test("local case integrity rejects missing task semantics and invalid task evidence refs", async (context) => {
  const previousPort = process.env.PORT;
  process.env.PORT = "43186";
  const { server, validateCaseTaskBindings } = await import("../scripts/server.mjs");
  context.after(() => new Promise((resolve) => server.close(resolve)));
  if (previousPort === undefined) delete process.env.PORT;
  else process.env.PORT = previousPort;

  const validTask = {
    id: "TASK-1",
    type: "证据复核",
    owner: "感知评测",
    title: "复核目标",
    acceptance: "记录复核结论。",
    evidenceRefs: ["E-1"]
  };
  assert.throws(
    () => validateCaseTaskBindings({ id: "CASE-1", evidence: [{ id: "E-1" }], tasks: [{ ...validTask, owner: "" }] }),
    /incomplete review task/
  );
  assert.throws(
    () => validateCaseTaskBindings({ id: "CASE-1", evidence: [{ id: "E-1" }], tasks: [{ ...validTask, evidenceRefs: ["E-404"] }] }),
    /invalid evidence refs/
  );
});
