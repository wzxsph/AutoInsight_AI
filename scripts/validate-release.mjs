import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright-core";

const workspace = fileURLToPath(new URL("../", import.meta.url));
const screenshotDirectory = fileURLToPath(new URL("../docs/validation/screenshots/", import.meta.url));
const port = Number.parseInt(process.env.AUTOINSIGHT_TEST_PORT ?? "43183", 10);
const baseUrl = `http://127.0.0.1:${port}`;
const envFile = process.env.AUTOINSIGHT_ENV_FILE;
const taskEvidenceByCase = {
  "OD-NUSC-0061-0001": {
    "TASK-DATA-NUSC-0061": ["E-OD-01", "E-OD-02"],
    "TASK-LABEL-NUSC-0061": ["E-OD-02", "E-OD-03"],
    "TASK-EVAL-NUSC-0061": ["E-OD-03", "E-OD-04"]
  },
  "OD-NUSC-0061-EVAL-0001": {
    "TASK-ADAPTER-NUSC-0061": ["E-EVAL-01", "E-EVAL-02", "E-EVAL-03"],
    "TASK-EVAL-NUSC-0061-L2": ["E-EVAL-02", "E-EVAL-03", "E-EVAL-04"],
    "TASK-REVIEW-NUSC-0061": ["E-EVAL-03", "E-EVAL-05"]
  },
  "OD-NUSC-0916-POINTPILLARS-0001": {
    "TASK-EVAL-PP-0916": ["E-PP-03", "E-PP-04", "E-PP-05"],
    "TASK-REVIEW-PP-0916": ["E-PP-01", "E-PP-02", "E-PP-04", "E-PP-05"],
    "TASK-LINEAGE-PP-0916": ["E-PP-02", "E-PP-03"]
  }
};

if (!envFile) {
  throw new Error("AUTOINSIGHT_ENV_FILE is required: every release acceptance must call a real LLM.");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertReviewTaskBindings(caseId, analysis) {
  const expectedTasks = taskEvidenceByCase[caseId];
  assert(expectedTasks, `${caseId} has no release task-evidence contract.`);
  for (const item of analysis.reviewFocus ?? []) {
    assert(expectedTasks[item.taskId], `${caseId} selected an unknown or semantically empty task ${item.taskId}.`);
    assert(
      JSON.stringify(item.evidenceRefs) === JSON.stringify(expectedTasks[item.taskId]),
      `${caseId} task ${item.taskId} lost its source evidence binding.`
    );
    assert(typeof item.text === "string" && item.text.includes("：") && item.text.length > 4, `${caseId} task ${item.taskId} lost owner/title semantics.`);
  }
}

function startServer() {
  const child = spawn(process.execPath, ["scripts/server.mjs"], {
    cwd: workspace,
    env: {
      ...process.env,
      PORT: String(port),
      AUTOINSIGHT_ENV_FILE: envFile,
      AUTOINSIGHT_REQUIRE_LLM: "1",
      AUTOINSIGHT_REQUIRE_OPEN_DATA: "1"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });

  const ready = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Server startup timed out. ${stderr}`)), 15_000);
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code !== null && code !== 0) reject(new Error(`Server exited with ${code}. ${stderr}`));
    });
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      if (chunk.includes("AutoInsight AI is ready")) {
        clearTimeout(timeout);
        resolve();
      }
    });
  });

  return { child, ready, getStderr: () => stderr };
}

async function callRealLlm(caseId, query) {
  const response = await fetch(`${baseUrl}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ caseId, query })
  });
  const analysis = await response.json();
  assert(response.status === 200, `${caseId} LLM analysis failed: ${analysis.message ?? analysis.code}`);
  assert(analysis.engine?.mode === "openai", `${caseId} fell back locally; release acceptance must fail.`);
  assert(typeof analysis.engine.model === "string" && analysis.engine.model.length > 0, `${caseId} lost the model identifier.`);
  assert(Array.isArray(analysis.aiSummaryEvidenceRefs) && analysis.aiSummaryEvidenceRefs.length > 0, `${caseId} LLM summary is not evidence-bound.`);
  assert(analysis.hypotheses?.every((item) => item.evidence?.length > 0), `${caseId} contains an untraceable hypothesis.`);
  const topEvidenceRefs = new Set(analysis.hypotheses?.[0]?.evidenceRefs ?? []);
  assert(analysis.aiSummaryEvidenceRefs.every((id) => topEvidenceRefs.has(id)), `${caseId} LLM summary includes evidence unrelated to the top-ranked hypothesis.`);
  assert(analysis.reviewFocus?.length >= 2, `${caseId} did not produce grounded review-task priorities.`);
  assert(analysis.reviewFocus.every((item) => item.taskId && item.evidenceRefs?.length > 0), `${caseId} review focus is not bound to task IDs and evidence.`);
  assertReviewTaskBindings(caseId, analysis);
  return analysis;
}

async function assertLiveLlmApi() {
  const statusResponse = await fetch(`${baseUrl}/api/status`);
  const status = await statusResponse.json();
  assert(status.mode === "openai-configured", "Release server did not load a real LLM configuration.");
  assert(status.openDataRequired === true, "Release server did not require all open-data artifacts.");
  assert(status.caseCount === 5, `Release server expected 5 validated cases, received ${status.caseCount}.`);

  const l0 = await callRealLlm(
    "OD-NUSC-0061-0001",
    "分析真实场景候选是否足以确认感知 bad case，并优先选择补证据任务"
  );
  assert(/缺少指定模型 prediction，不能确认模型异常/.test(l0.aiSummary), "L0 LLM synthesis lost the missing-prediction boundary.");
  assert(!/已确认.{0,8}(异常|bad case)|根因是/i.test(l0.aiSummary), "L0 LLM synthesis overstated a model anomaly or root cause.");

  const fixture = await callRealLlm(
    "OD-NUSC-0061-EVAL-0001",
    "审查模拟 prediction 的过滤、匹配、指标与 lineage，并优先选择真实适配任务"
  );
  assert(/模拟 prediction 沙盒，不代表真实模型性能/.test(fixture.aiSummary), "Fixture LLM synthesis lost its simulation boundary.");
  assert(fixture.evidenceGate?.evaluation?.recall === 0.75, "Fixture LLM flow changed the deterministic metric.");

  return { model: status.model, transport: status.transport, l0, fixture };
}

async function readLayoutAudit(page, viewport) {
  const layoutAudit = await page.evaluate(() => {
    const leafTextElements = [...document.querySelectorAll("body *")].filter((element) => {
      const text = element.textContent?.trim();
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return text && element.children.length === 0 && style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
    });
    const fontSamples = leafTextElements.map((element) => ({
      selector: element.id ? `#${element.id}` : element.className ? `.${String(element.className).trim().split(/\s+/).join(".")}` : element.tagName.toLowerCase(),
      text: element.textContent.trim().slice(0, 36),
      pixels: Number.parseFloat(getComputedStyle(element).fontSize)
    }));
    const criticalSelectors = [
      "#page-title",
      ".overview-hero h2",
      ".flow-cards strong",
      ".loop-step strong",
      ".evidence-subtabs button",
      "#case-title",
      ".detail-head > div > p",
      ".gate-node strong",
      "#evidence-disclosure-text",
      "#result-headline",
      "#result-ai-summary",
      ".dataset-card h3"
    ];
    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      minFontPixels: Math.min(...fontSamples.map((item) => item.pixels)),
      smallText: fontSamples.filter((item) => item.pixels < 11).slice(0, 12),
      criticalFonts: criticalSelectors.map((selector) => {
        const element = document.querySelector(selector);
        return { selector, visible: Boolean(element && !element.hidden && element.getBoundingClientRect().height > 0), pixels: element ? Number.parseFloat(getComputedStyle(element).fontSize) : null };
      })
    };
  });

  assert(layoutAudit.innerWidth === viewport.width && layoutAudit.innerHeight === viewport.height, "Browser viewport does not match the PC acceptance specification.");
  assert(layoutAudit.scrollWidth <= layoutAudit.innerWidth, `Horizontal overflow at ${viewport.width}x${viewport.height}.`);
  assert(layoutAudit.smallText.length === 0, `Text below 11px at ${viewport.width}x${viewport.height}: ${JSON.stringify(layoutAudit.smallText)}`);
  const undersizedCritical = layoutAudit.criticalFonts.filter((item) => item.visible && item.pixels < 13);
  assert(undersizedCritical.length === 0, `Critical text below 13px at ${viewport.width}x${viewport.height}: ${JSON.stringify(undersizedCritical)}`);
  return layoutAudit;
}

async function auditPcViewport(browser, viewport, runFullFlow) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const runtimeErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") runtimeErrors.push(message.text());
  });
  page.on("pageerror", (error) => runtimeErrors.push(error.message));

  await page.goto(`${baseUrl}/#overview`, { waitUntil: "networkidle" });
  await page.locator("#engine-mode").filter({ hasText: "LLM 已配置" }).waitFor({ timeout: 10_000 });
  assert(await page.locator('[data-view="overview"]:not([hidden])').count() === 1, "Overview route is not the only visible app view.");
  assert(await page.locator("#overview-case-count").textContent() === "5", "Overview did not load all validated cases.");
  assert(await page.getByText("规划", { exact: true }).count() === 0, "Data asset navigation still exposes planning placeholders.");
  const overviewDensity = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    innerHeight: window.innerHeight,
    visibleLeafTextCount: [...document.querySelectorAll('[data-view="overview"] *')].filter((element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return element.children.length === 0 && element.textContent?.trim() && rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    }).length
  }));
  assert(overviewDensity.scrollHeight <= overviewDensity.innerHeight * 1.5, "Overview requires excessive scrolling.");
  assert(overviewDensity.visibleLeafTextCount < 110, "Overview information density regressed.");
  const layoutAudits = [await readLayoutAudit(page, viewport)];
  if (runFullFlow) {
    await page.screenshot({
      path: `${screenshotDirectory}autoinsight-v0.4-overview-1440x900.png`,
      fullPage: false
    });
  }

  await page.locator('[data-route="workflow"]').click();
  await page.locator('[data-view="workflow"]:not([hidden])').waitFor({ state: "visible" });
  const workflowStructure = await page.evaluate(() => ({
    visibleViews: [...document.querySelectorAll("[data-view]")].filter((element) => !element.hidden).map((element) => element.dataset.view),
    visiblePanes: [...document.querySelectorAll("[data-workflow-pane]")].filter((element) => !element.hidden).map((element) => element.dataset.workflowPane),
    visibleEvidencePanels: [...document.querySelectorAll("[data-evidence-panel]")].filter((element) => !element.hidden).map((element) => element.dataset.evidencePanel),
    stageCount: document.querySelectorAll("[data-workflow-stage]").length
  }));
  assert(JSON.stringify(workflowStructure.visibleViews) === JSON.stringify(["workflow"]), "Workflow route leaked another app view.");
  assert(JSON.stringify(workflowStructure.visiblePanes) === JSON.stringify(["evidence"]), "Workflow stacks multiple process stages.");
  assert(JSON.stringify(workflowStructure.visibleEvidencePanels) === JSON.stringify(["summary"]), "Evidence step stacks multiple detail panels.");
  assert(workflowStructure.stageCount === 4, "Workflow must expose four explicit process tabs.");
  assert(await page.locator(".case-item").count() === 5, "Browser did not load all five validated cases.");
  assert(
    await page.locator(".case-item").first().getAttribute("data-case-id") === "OD-NUSC-0916-POINTPILLARS-0001",
    "The strongest real official-baseline case must lead the demo queue."
  );
  assert((await page.locator("#case-title").textContent())?.includes("官方 PointPillars"), "The initial demo view is not the real official-baseline case.");
  assert(!(await page.locator("#target-evidence-tab").isDisabled()), "Official detection L2 case must expose linked target review.");

  if (runFullFlow) {
    await page.locator('[data-case-id="OD-NUSC-0061-EVAL-0001"]').click();
    assert(!(await page.locator("#target-evidence-tab").isDisabled()), "Detection L2 fixture must expose its structured target rows.");
    await page.locator("#target-evidence-tab").click();
    await page.locator(".target-row-button").first().click();
    assert(await page.locator(".target-media-missing").count() === 1, "Target without calibrated projection must show an explicit media gap.");
    assert(await page.locator('#target-review-decision option[value="gt_valid"]').count() === 0, "Missing target media must not permit a direct valid-label conclusion.");
    assert(await page.locator('#target-review-decision option[value="media_required"]').count() === 1, "Missing target media must permit an evidence-gap conclusion.");
    await page.locator('[data-case-id="BC-20260708-0142"]').click();
    assert(await page.locator("#target-evidence-tab").isDisabled(), "Non-detection event case must not expose target review.");
    assert((await page.locator("#target-evidence-tab").textContent())?.includes("当前任务不适用"), "Non-detection target-review boundary is not explicit.");
    await page.locator('[data-case-id="OD-NUSC-0061-0001"]').click();
    assert(await page.locator("#evidence-gate-level").textContent() === "L0", "L0 evidence gate is not visible.");
    assert((await page.locator("#evidence-disclosure-text").textContent())?.includes("不能确认模型异常"), "L0 disclosure is missing.");
    assert(await page.locator("#target-evidence-tab").isDisabled(), "L0 case must not expose target review without prediction evidence.");
    assert((await page.locator("#target-evidence-tab").textContent())?.includes("待补 PRED"), "L0 target-review boundary is not explicit.");
    await page.screenshot({
      path: `${screenshotDirectory}autoinsight-v0.4-l0-gate-1440x900.png`,
      fullPage: false
    });
  }

  await page.locator('[data-case-id="OD-NUSC-0916-POINTPILLARS-0001"]').click();
  assert(await page.locator("#evidence-gate-level").textContent() === "L2", "Official baseline case did not render an L2 gate.");
  assert((await page.locator("#evidence-disclosure-badge").textContent())?.includes("OFFICIAL BASELINE PREDICTION"), "Official prediction badge is missing.");
  assert((await page.locator("#evidence-disclosure-text").textContent())?.includes("checkpoint/配置未公开"), "Checkpoint limitation is not visible.");
  const gateText = await page.locator("#evidence-gate-evaluation").textContent();
  assert(gateText?.includes("22") && gateText.includes("12") && gateText.includes("11 / 11 / 1"), "Official TP/FN/FP diagnostics are not visible.");
  assert(await page.locator("#open-data-gallery button").count() === 6, "Official mini_val case must expose six synchronized camera frames.");
  assert((await page.locator("#scene-open-image").getAttribute("src"))?.includes("scene-0916-d8251bbc"), "Official mini_val CAM_FRONT asset is not selected.");
  await page.screenshot({
    path: `${screenshotDirectory}autoinsight-v0.4-official-gate-${viewport.width}x${viewport.height}.png`,
    fullPage: false
  });
  layoutAudits.push(await readLayoutAudit(page, viewport));

  if (runFullFlow) {
    await page.locator("#research-panel > summary").click();
    await page.locator("#research-participant").fill("P03");
    await page.locator("#research-condition").selectOption("llm-assisted");
    await page.locator("#lock-research").click();
    assert((await page.locator("#research-status").textContent())?.includes("LLM"), "LLM study condition was not locked.");
    assert(await page.locator(".case-item:disabled").count() === 4, "Study mode did not lock the selected case.");
  }

  await page.locator('[data-evidence-tab="targets"]').click();
  assert(await page.locator("#target-review-body tr").count() === 23, "Official evaluator target review must expose 23 TP/FN/FP rows.");
  assert(await page.locator("#target-count-fn").textContent() === "11", "Target review lost 11 FN rows.");
  assert(await page.locator("#target-count-fp").textContent() === "1", "Target review lost the single FP row.");
  assert(await page.locator("#target-count-tp").textContent() === "11", "Target review lost 11 TP rows.");
  assert(await page.locator("#target-review-decision").count() === 0, "A target decision must not be available before evidence selection.");
  await page.locator(".target-row-button").first().click();
  assert(await page.locator(".target-camera-visual img").count() === 1, "Selected target did not open its linked real camera view.");
  assert(await page.locator(".target-projection.gt").count() === 1, "Selected FN did not render its projected GT box.");
  assert((await page.locator(".target-judgement-guide").textContent())?.includes("系统如何得到 FN"), "Target evaluator rule is missing.");
  assert((await page.locator(".target-judgement-guide").textContent())?.includes("你需要判断什么"), "Human review rubric is missing.");
  if (runFullFlow) {
    await page.locator("#target-review-decision").selectOption("gt_valid");
    assert(await page.locator("#target-review-progress").textContent() === "1 / 23", "Target review mark was not recorded.");
    await page.screenshot({
      path: `${screenshotDirectory}autoinsight-v0.5-linked-target-review-1440x900.png`,
      fullPage: false
    });
  }
  await page.locator('[data-evidence-tab="media"]').click();
  assert(await page.locator('[data-evidence-panel="media"]:not([hidden])').count() === 1, "Scene playback is not available as a dedicated evidence tab.");
  await page.locator('[data-evidence-tab="summary"]').click();

  let resultEngine = null;
  if (runFullFlow) {
    await page.locator("#workflow-stage-analysis").click();
    assert(await page.locator('[data-workflow-pane="analysis"]:not([hidden])').count() === 1, "AI stage did not open independently.");
    await page.locator("#prompt-input").fill("审查官方 PointPillars 的 pedestrian 单帧评测现象、证据边界与工程复核任务");
    const analysisResponsePromise = page.waitForResponse(
      (response) => response.url().endsWith("/api/analyze") && response.request().method() === "POST",
      { timeout: 60_000 }
    );
    await page.getByRole("button", { name: /运行证据分析/ }).click();
    const browserAnalysis = await (await analysisResponsePromise).json();
    assert(browserAnalysis.engine?.mode === "openai", "Browser analysis did not use the required LLM.");
    const browserTopEvidenceRefs = new Set(browserAnalysis.hypotheses?.[0]?.evidenceRefs ?? []);
    assert(browserAnalysis.aiSummaryEvidenceRefs.every((id) => browserTopEvidenceRefs.has(id)), "Browser LLM summary includes refs outside its top hypothesis.");
    assertReviewTaskBindings("OD-NUSC-0916-POINTPILLARS-0001", browserAnalysis);
    await page.locator("#analysis-result").waitFor({ state: "visible", timeout: 70_000 });
    resultEngine = (await page.locator("#result-engine").textContent())?.trim();
    assert(resultEngine && !resultEngine.includes("本地证据引擎"), "Browser LLM flow fell back locally.");
    assert((await page.locator("#result-ai-summary").textContent())?.includes("checkpoint/config 未公开"), "Browser LLM synthesis lost the version boundary.");
    assert((await page.locator("#result-ai-summary").textContent())?.includes("单帧切片不代表模型整体性能"), "Browser LLM synthesis lost the single-frame boundary.");
    assert(await page.locator("#ai-summary-refs span").count() > 0, "Browser LLM synthesis does not show evidence refs.");
    assert(await page.locator("#review-focus span small").count() >= 2, "Browser review priorities do not show evidence refs.");
    await page.screenshot({
      path: `${screenshotDirectory}autoinsight-v0.4-llm-report-1440x900.png`,
      fullPage: false
    });

    await page.locator("#workflow-stage-decision").click();
    assert(await page.locator('[data-workflow-pane="decision"]:not([hidden])').count() === 1, "Human Gate stage did not open independently.");
    assert(await page.locator('#hypothesis-selector input[name="hypothesis"]:checked').count() === 0, "Human gate must not default-select a hypothesis.");
    assert(await page.locator('[data-decision][aria-pressed="true"]').count() === 0, "Human gate must not default-select a decision.");
    assert(await page.locator('#task-selector input[name="task"]:checked').count() === 0, "Human gate must not default-select tasks.");
    assert(await page.locator("#generate-package").isDisabled(), "Task package button must be disabled before explicit choices.");

    await page.locator('#hypothesis-selector input[name="hypothesis"]').first().check();
    await page.locator('[data-decision="accepted"]').click();
    const taskInputs = page.locator('#task-selector input[name="task"]');
    await taskInputs.nth(0).check();
    await taskInputs.nth(1).check();
    await page.locator("#decision-reason").fill("固定协议与 artifact 可复算，只采纳为待人工复核现象，不确认根因。");
    assert(!(await page.locator("#generate-package").isDisabled()), "Task package button did not enable after explicit human choices.");
    await page.locator("#generate-package").click();
    await page.locator("#handoff-package").waitFor({ state: "visible" });
    assert((await page.locator("#package-decision").textContent()) === "采纳评测异常为待复核现象", "Official L2 package uses the wrong decision semantics.");
    assert((await page.locator("#package-footer-title").textContent())?.includes("根因与模型效果仍未确认"), "Task package overstates root cause or model effect.");
    assert((await page.locator("#package-task-summary").textContent())?.startsWith("2 项"), "Task package lost selected cross-functional tasks.");
    assert((await page.locator("#package-task-summary").textContent())?.includes("1 个目标标记"), "Task package lost the reviewed target record.");
    assert(await page.locator('[data-workflow-pane="handoff"]:not([hidden])').count() === 1, "Task package did not move to the handoff stage.");
    await page.screenshot({
      path: `${screenshotDirectory}autoinsight-v0.4-human-package-1440x900.png`,
      fullPage: false
    });
    const studyDownload = page.waitForEvent("download");
    await page.locator("#export-research").click();
    const downloadedStudy = await studyDownload;
    assert(downloadedStudy.suggestedFilename().startsWith("AIR-OD-NUSC-0916-POINTPILLARS-0001-llm-assisted"), "Anonymous study export uses the wrong filename.");
  }

  await page.locator('[data-route="scenes"]').click();
  assert(await page.locator(".scene-asset-card").count() === 5, "Scene library did not expose all validated cases.");
  assert(await page.locator("[data-open-scene-case]").count() === 5, "Scene assets cannot enter the review workflow.");
  await page.locator('[data-scene-filter="L2"]').click();
  assert(await page.locator(".scene-asset-card").count() === 4, "Scene library L2 filter is inconsistent with case gates.");

  await page.locator('[data-route="datasets"]').click();
  assert(await page.locator(".dataset-card").count() === 4, "Dataset registry did not expose four asset classes.");
  const datasetStatuses = await page.locator(".dataset-card-top em").allTextContents();
  assert(datasetStatuses.every((status) => status.startsWith("READY")), "Release data registry includes an unloaded asset.");
  if (runFullFlow) {
    await page.screenshot({
      path: `${screenshotDirectory}autoinsight-v0.4-datasets-1440x900.png`,
      fullPage: false
    });
  }
  layoutAudits.push(await readLayoutAudit(page, viewport));
  const layoutAudit = layoutAudits.reduce((summary, item) => ({
    ...item,
    minFontPixels: Math.min(summary.minFontPixels, item.minFontPixels)
  }));
  assert(runtimeErrors.length === 0, `Browser runtime errors: ${runtimeErrors.join(" | ")}`);
  await context.close();
  return { viewport, ...layoutAudit, resultEngine };
}

const server = startServer();
let browser;

try {
  await server.ready;
  await mkdir(screenshotDirectory, { recursive: true });
  const apiResult = await assertLiveLlmApi();
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? "/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });
  const viewportResults = [];
  viewportResults.push(await auditPcViewport(browser, { width: 1440, height: 900 }, true));
  viewportResults.push(await auditPcViewport(browser, { width: 1920, height: 1080 }, false));

  console.log("Release acceptance: PASS");
  console.log(`LLM: ${apiResult.model} / ${apiResult.transport}`);
  console.log(`LLM gates: L0 boundary + simulated fixture boundary + official baseline browser flow`);
  console.log("Official baseline: 22 GT / 12 PRED / 11 TP / 11 FN / 1 FP / checkpoint unknown");
  console.log("Human gate: no defaults; explicit hypothesis + decision + tasks + reason; rootCauseConfirmed=false");
  for (const result of viewportResults) {
    console.log(`PC ${result.viewport.width}x${result.viewport.height}: no overflow; minimum visible text ${result.minFontPixels}px${result.resultEngine ? `; ${result.resultEngine}` : ""}`);
  }
} catch (error) {
  const diagnostics = server.getStderr().trim();
  if (diagnostics) console.error(`LLM diagnostics (credentials and endpoint omitted):\n${diagnostics}`);
  throw error;
} finally {
  if (browser) await browser.close();
  server.child.kill("SIGTERM");
}
