import {
  AnalysisError,
  DecisionError,
  analyzeCase,
  createDecisionPackage,
  getDecisionPolicy,
  searchCases
} from "./core.mjs";
import {
  buildDatasetAssets,
  buildSceneAssets,
  buildTargetReviewRows,
  getTargetReviewLabels
} from "./assets.mjs";
import { cases as syntheticCases } from "./data/cases.mjs";

const elements = {
  navRoutes: [...document.querySelectorAll("[data-route]")],
  views: [...document.querySelectorAll("[data-view]")],
  pageEyebrow: document.querySelector("#page-eyebrow"),
  pageTitle: document.querySelector("#page-title"),
  workflowStageButtons: [...document.querySelectorAll("[data-workflow-stage]")],
  workflowStagePanes: [...document.querySelectorAll("[data-workflow-pane]")],
  evidenceTabs: [...document.querySelectorAll("[data-evidence-tab]")],
  evidencePanels: [...document.querySelectorAll("[data-evidence-panel]")],
  stageLinks: [...document.querySelectorAll("[data-go-stage]")],
  workflowLinks: [...document.querySelectorAll("[data-start-workflow]")],
  researchPanel: document.querySelector("#research-panel"),
  researchForm: document.querySelector("#research-form"),
  researchParticipant: document.querySelector("#research-participant"),
  researchCondition: document.querySelector("#research-condition"),
  researchStatus: document.querySelector("#research-status"),
  lockResearch: document.querySelector("#lock-research"),
  exportResearch: document.querySelector("#export-research"),
  caseList: document.querySelector("#case-list"),
  caseSearch: document.querySelector("#case-search"),
  queueCount: document.querySelector("#queue-count"),
  navCaseCount: document.querySelector("#nav-case-count"),
  navSceneCount: document.querySelector("#nav-scene-count"),
  navDatasetCount: document.querySelector("#nav-dataset-count"),
  overviewCaseTitle: document.querySelector("#overview-case-title"),
  overviewCaseLevel: document.querySelector("#overview-case-level"),
  overviewCaseSource: document.querySelector("#overview-case-source"),
  overviewCaseCount: document.querySelector("#overview-case-count"),
  caseSeverity: document.querySelector("#case-severity"),
  caseId: document.querySelector("#case-id"),
  caseTimestamp: document.querySelector("#case-timestamp"),
  caseTitle: document.querySelector("#case-title"),
  caseSummary: document.querySelector("#case-summary"),
  caseDataset: document.querySelector("#case-dataset"),
  scenarioStandard: document.querySelector("#scenario-standard"),
  scenarioTaxonomyGrid: document.querySelector("#scenario-taxonomy-grid"),
  dataProvenance: document.querySelector("#data-provenance"),
  provenanceBadge: document.querySelector("#provenance-badge"),
  provenanceLink: document.querySelector("#provenance-link"),
  provenanceLicense: document.querySelector("#provenance-license"),
  evidenceGate: document.querySelector("#evidence-gate"),
  evidenceGateLevel: document.querySelector("#evidence-gate-level"),
  evidenceGateFlow: document.querySelector("#evidence-gate-flow"),
  evidenceDisclosureBadge: document.querySelector("#evidence-disclosure-badge"),
  evidenceDisclosureText: document.querySelector("#evidence-disclosure-text"),
  evidenceGateEvaluation: document.querySelector("#evidence-gate-evaluation"),
  evidenceGateLineage: document.querySelector("#evidence-gate-lineage"),
  metricGrid: document.querySelector("#metric-grid"),
  timeline: document.querySelector("#timeline"),
  sceneVisual: document.querySelector("#scene-visual"),
  sceneOpenImage: document.querySelector("#scene-open-image"),
  sceneSourceTitle: document.querySelector("#scene-source-title"),
  sceneSensorLabel: document.querySelector("#scene-sensor-label"),
  openDataGallery: document.querySelector("#open-data-gallery"),
  analysisCaseTitle: document.querySelector("#analysis-case-title"),
  analysisCaseLevel: document.querySelector("#analysis-case-level"),
  decisionCaseTitle: document.querySelector("#decision-case-title"),
  handoffCaseTitle: document.querySelector("#handoff-case-title"),
  playbackButton: document.querySelector("#playback-button"),
  playbackStart: document.querySelector("#playback-start"),
  playbackEnd: document.querySelector("#playback-end"),
  playbackLabel: document.querySelector("#playback-label"),
  sceneTargetLabel: document.querySelector("#scene-target-label"),
  sceneDetectionLabel: document.querySelector("#scene-detection-label"),
  sceneTimeLabel: document.querySelector("#scene-time-label"),
  sceneEnvironmentLabel: document.querySelector("#scene-environment-label"),
  sourceCount: document.querySelector("#source-count"),
  targetReview: document.querySelector("#target-review"),
  targetReviewBody: document.querySelector("#target-review-body"),
  targetReviewEmpty: document.querySelector("#target-review-empty"),
  targetTableWrap: document.querySelector("#target-table-wrap"),
  targetReviewProgress: document.querySelector("#target-review-progress"),
  targetFilters: [...document.querySelectorAll("[data-target-filter]")],
  targetCountAll: document.querySelector("#target-count-all"),
  targetCountFn: document.querySelector("#target-count-fn"),
  targetCountFp: document.querySelector("#target-count-fp"),
  targetCountTp: document.querySelector("#target-count-tp"),
  targetAnomalyCount: document.querySelector("#target-anomaly-count"),
  targetTabTotal: document.querySelector("#target-tab-total"),
  targetEvidenceTab: document.querySelector("#target-evidence-tab"),
  targetTabMeta: document.querySelector("#target-tab-meta"),
  targetEvidenceDetail: document.querySelector("#target-evidence-detail"),
  promptInput: document.querySelector("#prompt-input"),
  promptChips: [...document.querySelectorAll("[data-prompt]")],
  analysisForm: document.querySelector("#analysis-form"),
  runAnalysis: document.querySelector("#run-analysis"),
  analysisError: document.querySelector("#analysis-error"),
  analysisEmpty: document.querySelector("#analysis-empty"),
  analysisResult: document.querySelector("#analysis-result"),
  resultHeadline: document.querySelector("#result-headline"),
  aiSummary: document.querySelector("#ai-summary"),
  aiSummaryRefs: document.querySelector("#ai-summary-refs"),
  resultAiSummary: document.querySelector("#result-ai-summary"),
  decisionStatus: document.querySelector("#decision-status"),
  topEvidenceLevel: document.querySelector("#top-evidence-level"),
  hypothesisList: document.querySelector("#hypothesis-list"),
  evidenceBody: document.querySelector("#evidence-table-body"),
  taskGrid: document.querySelector("#task-grid"),
  limitationsList: document.querySelector("#limitations-list"),
  reviewFocus: document.querySelector("#review-focus"),
  engineMode: document.querySelector("#engine-mode"),
  resultEngine: document.querySelector("#result-engine"),
  copyCaseId: document.querySelector("#copy-case-id"),
  loopSteps: [...document.querySelectorAll("[data-loop-step]")],
  decisionBadge: document.querySelector(".decision-badge"),
  decisionForm: document.querySelector("#decision-form"),
  decisionOptions: [...document.querySelectorAll("[data-decision]")],
  hypothesisSelector: document.querySelector("#hypothesis-selector"),
  taskSelector: document.querySelector("#task-selector"),
  selectedTaskCount: document.querySelector("#selected-task-count"),
  decisionReason: document.querySelector("#decision-reason"),
  decisionReasonTitle: document.querySelector("#decision-reason-title"),
  decisionReasonHelp: document.querySelector("#decision-reason-help"),
  decisionStepTitle: document.querySelector("#decision-step-title"),
  decisionStepHelp: document.querySelector("#decision-step-help"),
  decisionContext: document.querySelector("#decision-context"),
  decisionAcceptedLabel: document.querySelector("#decision-accepted-label"),
  decisionAcceptedHelp: document.querySelector("#decision-accepted-help"),
  decisionRejectedLabel: document.querySelector("#decision-rejected-label"),
  decisionRejectedHelp: document.querySelector("#decision-rejected-help"),
  generatePackage: document.querySelector("#generate-package"),
  decisionError: document.querySelector("#decision-error"),
  handoffPackage: document.querySelector("#handoff-package"),
  handoffEmpty: document.querySelector("#handoff-empty"),
  packageId: document.querySelector("#package-id"),
  packageDecision: document.querySelector("#package-decision"),
  packageHypothesis: document.querySelector("#package-hypothesis"),
  packageEvidence: document.querySelector("#package-evidence"),
  packageTaskSummary: document.querySelector("#package-task-summary"),
  packageTaskList: document.querySelector("#package-task-list"),
  packageFooterTitle: document.querySelector("#package-footer-title"),
  packageFooterHelp: document.querySelector("#package-footer-help"),
  downloadPackage: document.querySelector("#download-package"),
  sceneSearch: document.querySelector("#scene-search"),
  sceneFilters: [...document.querySelectorAll("[data-scene-filter]")],
  sceneLibrary: document.querySelector("#scene-library"),
  datasetRegistry: document.querySelector("#dataset-registry"),
  taskCenterPackageStatus: document.querySelector("#task-center-package-status"),
  taskCenterSelectedCount: document.querySelector("#task-center-selected-count"),
  taskCenterCaseTitle: document.querySelector("#task-center-case-title"),
  taskCenterList: document.querySelector("#task-center-list")
};

let cases = [...syntheticCases];
let selectedCase = cases[0];
let latestAnalysis = null;
let latestPackage = null;
let selectedDecision = null;
let activeRoute = "overview";
let activeWorkflowStage = "evidence";
let activeEvidencePanel = "summary";
let targetReviewFilter = "ALL";
let selectedTargetReviewKey = null;
let selectedTargetViewChannel = null;
let sceneFilter = "ALL";
const targetReviewsByCase = new Map();
let studySession = null;
let studyEvents = [];

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

const routeMeta = {
  overview: { eyebrow: "工作台总览", title: "一条 Case，四步完成证据复核" },
  workflow: { eyebrow: "处理流程", title: "证据、AI、决策与任务分步处理" },
  tasks: { eyebrow: "闭环任务", title: "让每项行动都有负责人和验收条件" },
  scenes: { eyebrow: "数据资产 / 场景库", title: "用专业语义管理可复核场景" },
  datasets: { eyebrow: "数据资产 / 数据集", title: "真实、官方、模拟与合成数据分层管理" }
};

function setRoute(route) {
  const normalizedRoute = routeMeta[route] ? route : "overview";
  activeRoute = normalizedRoute;
  elements.views.forEach((view) => {
    view.hidden = view.dataset.view !== normalizedRoute;
  });
  elements.navRoutes.forEach((link) => {
    const isActive = link.dataset.route === normalizedRoute;
    link.classList.toggle("active", isActive);
    if (isActive) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  elements.pageEyebrow.textContent = routeMeta[normalizedRoute].eyebrow;
  elements.pageTitle.textContent = routeMeta[normalizedRoute].title;
  if (normalizedRoute === "workflow") setWorkflowStage(activeWorkflowStage);
  if (normalizedRoute === "tasks") renderTaskCenter();
  if (normalizedRoute === "scenes") renderSceneLibrary();
  if (normalizedRoute === "datasets") renderDatasetRegistry();
  window.scrollTo({ top: 0, behavior: "auto" });
}

function routeFromHash() {
  const rawRoute = window.location.hash.slice(1);
  const legacyRoutes = { top: "overview", workbench: "workflow" };
  setRoute(legacyRoutes[rawRoute] ?? rawRoute ?? "overview");
}

function setWorkflowStage(stage) {
  const validStage = elements.workflowStagePanes.some((pane) => pane.dataset.workflowPane === stage)
    ? stage
    : "evidence";
  activeWorkflowStage = validStage;
  elements.workflowStagePanes.forEach((pane) => {
    pane.hidden = pane.dataset.workflowPane !== validStage;
  });
  elements.workflowStageButtons.forEach((button) => {
    const isActive = button.dataset.workflowStage === validStage;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });
  if (activeRoute === "workflow") window.scrollTo({ top: 0, behavior: "auto" });
}

function setEvidencePanel(panel) {
  const validPanel = elements.evidencePanels.some((item) => item.dataset.evidencePanel === panel)
    ? panel
    : "summary";
  activeEvidencePanel = validPanel;
  elements.evidencePanels.forEach((item) => {
    item.hidden = item.dataset.evidencePanel !== validPanel;
  });
  elements.evidenceTabs.forEach((button) => {
    const isActive = button.dataset.evidenceTab === validPanel;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });
}

function getTargetReviewMap(caseId = selectedCase.id) {
  if (!targetReviewsByCase.has(caseId)) targetReviewsByCase.set(caseId, new Map());
  return targetReviewsByCase.get(caseId);
}

function formatMetric(value, suffix = "") {
  return Number.isFinite(value) ? `${value}${suffix}` : "—";
}

const targetStatusGuidance = Object.freeze({
  FN: {
    systemLabel: "候选漏检",
    systemRule: "存在合格 GT，但 score 达标的同类 prediction 在 2 m 内没有一对一匹配。",
    reviewerQuestion: "绿色 GT 的类别、位置与可见性是否正确？若正确，这条 FN 才具备有效复核基础。"
  },
  FP: {
    systemLabel: "候选误检",
    systemRule: "存在 score 达标的 prediction，但 2 m 内没有可匹配的同类合格 GT。",
    reviewerQuestion: "橙色 prediction 是否对应真实目标、漏标目标或确实是虚警？不能只凭 FP 标签下结论。"
  },
  TP: {
    systemLabel: "协议匹配",
    systemRule: "GT 与 prediction 在固定协议下完成同类一对一匹配，中心距离不超过 2 m。",
    reviewerQuestion: "绿色 GT 与橙色 prediction 是否对应同一真实目标？空间匹配不自动代表类别和标注都正确。"
  }
});

function renderProjection(projection, kind) {
  if (!projection?.bounds) return "";
  const strokeClass = kind === "gt" ? "gt" : "prediction";
  const lines = (projection.edges ?? []).map(([start, end]) => {
    const from = projection.corners?.[start];
    const to = projection.corners?.[end];
    if (![from?.[0], from?.[1], to?.[0], to?.[1]].every(Number.isFinite)) return "";
    return `<line x1="${from[0]}" y1="${from[1]}" x2="${to[0]}" y2="${to[1]}" />`;
  }).join("");
  const { x, y, width, height } = projection.bounds;
  return `<g class="target-projection ${strokeClass}">${lines}<rect x="${x}" y="${y}" width="${width}" height="${height}" /></g>`;
}

function renderTargetEvidenceDetail(row) {
  if (!row) {
    elements.targetEvidenceDetail.innerHTML = `
      <div class="target-evidence-placeholder">
        <span>01</span>
        <strong>先从左侧选择一个目标</strong>
        <p>右侧会定位其真实相机视角，并把 GT 与 prediction 的投影和匹配依据放在同一处。</p>
      </div>`;
    return;
  }

  const guidance = targetStatusGuidance[row.status];
  const views = row.visualEvidence?.views ?? [];
  const selectedView = views.find((view) => view.channel === selectedTargetViewChannel) ?? views[0] ?? null;
  selectedTargetViewChannel = selectedView?.channel ?? null;
  const reviewMap = getTargetReviewMap();
  const selectedLabel = reviewMap.get(row.key) ?? "unreviewed";
  const reviewLabels = getTargetReviewLabels(row.status);
  const hasLinkedMedia = Boolean(selectedView);
  const decisionOptions = Object.entries(reviewLabels)
    .filter(([value]) => hasLinkedMedia || ["unreviewed", "media_required", "undetermined"].includes(value))
    .map(([value, label]) => `<option value="${value}" ${value === selectedLabel ? "selected" : ""}>${escapeHtml(label)}</option>`)
    .join("");
  const facts = [
    ["系统状态", `${row.status} · ${guidance.systemLabel}`],
    ["目标距离", formatMetric(row.egoDistanceMeters, " m")],
    ["Prediction score", row.predictionScore === null ? "—" : row.predictionScore.toFixed(3)],
    ["中心匹配距离", row.matchDistanceMeters === null ? "无匹配" : `${row.matchDistanceMeters.toFixed(3)} m`],
    ["GT 可见度 / 点数", row.groundTruthToken ? `vis ${row.visibilityToken ?? "—"} · ${row.numLidarPoints ?? "—"}L / ${row.numRadarPoints ?? 0}R` : "无 GT"]
  ];

  elements.targetEvidenceDetail.innerHTML = `
    <div class="target-evidence-head">
      <div><span class="target-status ${row.status.toLowerCase()}">${row.status}</span><strong>${escapeHtml(guidance.systemLabel)}</strong></div>
      <em class="${hasLinkedMedia ? "reviewable" : "insufficient"}">${hasLinkedMedia ? "可关联复核" : "媒体证据不足"}</em>
    </div>
    <code class="target-evidence-id">${escapeHtml(row.displayId)}</code>
    ${hasLinkedMedia ? `
      <div class="target-camera-visual" style="aspect-ratio:${selectedView.width}/${selectedView.height}">
        <img src="${escapeHtml(selectedView.asset)}" alt="${escapeHtml(selectedView.channel)} 中当前目标的关联场景" />
        <svg viewBox="0 0 ${selectedView.width} ${selectedView.height}" role="img" aria-label="GT 与 prediction 的 3D box 相机投影">
          ${renderProjection(selectedView.groundTruthProjection, "gt")}
          ${renderProjection(selectedView.predictionProjection, "prediction")}
        </svg>
        <div class="target-overlay-legend">
          ${selectedView.groundTruthProjection ? "<span class=\"gt\"><i></i>GT</span>" : ""}
          ${selectedView.predictionProjection ? "<span class=\"prediction\"><i></i>PRED</span>" : ""}
        </div>
      </div>
      <div class="target-camera-tabs" role="group" aria-label="当前目标可见相机">
        ${views.map((view) => `<button type="button" class="${view.channel === selectedView.channel ? "active" : ""}" data-target-view-channel="${escapeHtml(view.channel)}">${escapeHtml(view.channel.replace("CAM_", ""))}</button>`).join("")}
      </div>` : `
      <div class="target-media-missing"><strong>没有可用的相机投影</strong><p>当前目标可能不在六路相机视场内，或标定 / 3D box 字段不足。这里只能标记“当前视角不足”或“证据冲突”。</p></div>`}
    <dl class="target-evidence-facts">
      ${facts.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}
    </dl>
    <div class="target-judgement-guide">
      <span>系统如何得到 ${row.status}</span>
      <p>${escapeHtml(guidance.systemRule)}</p>
      <span>你需要判断什么</span>
      <p>${escapeHtml(guidance.reviewerQuestion)}</p>
    </div>
    <label class="target-decision-field">
      <span>人工结论</span>
      <select id="target-review-decision" aria-label="记录当前目标人工结论">${decisionOptions}</select>
      <small>${hasLinkedMedia ? "结论会和该目标、视角及固定评测状态一起进入任务包。" : "媒体不足时禁止将标注直接判为有效。"}</small>
    </label>`;

  elements.targetEvidenceDetail.querySelectorAll("[data-target-view-channel]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedTargetViewChannel = button.dataset.targetViewChannel;
      renderTargetEvidenceDetail(row);
    });
  });
  elements.targetEvidenceDetail.querySelector("#target-review-decision").addEventListener("change", (event) => {
    reviewMap.set(row.key, event.target.value);
    renderTargetReview();
    clearDecisionPackage();
  });
}

function renderTargetReview() {
  const rows = buildTargetReviewRows(selectedCase);
  const evaluation = selectedCase?.evidenceGate?.evaluation;
  const unavailableReason = selectedCase?.evidenceGate?.level === "L0"
    ? "待补 PRED"
    : evaluation?.kind !== "detection_slice"
      ? "当前任务不适用"
      : "无目标明细";
  elements.targetEvidenceTab.disabled = rows.length === 0;
  elements.targetEvidenceTab.setAttribute("aria-disabled", String(rows.length === 0));
  elements.targetEvidenceTab.title = rows.length ? "查看逐目标 GT / PRED 与场景证据" : unavailableReason;
  elements.targetTabMeta.innerHTML = rows.length
    ? `<b id="target-anomaly-count">${rows.filter((row) => row.status !== "TP").length}</b> 异常 / <b id="target-tab-total">${rows.length}</b> 全部`
    : escapeHtml(unavailableReason);
  elements.targetAnomalyCount = document.querySelector("#target-anomaly-count");
  elements.targetTabTotal = document.querySelector("#target-tab-total");
  const reviewMap = getTargetReviewMap();
  const reviewedCount = rows.filter((row) => reviewMap.get(row.key) && reviewMap.get(row.key) !== "unreviewed").length;
  elements.targetReviewProgress.textContent = `${reviewedCount} / ${rows.length}`;
  elements.targetCountAll.textContent = String(rows.length);
  elements.targetCountFn.textContent = String(rows.filter((row) => row.status === "FN").length);
  elements.targetCountFp.textContent = String(rows.filter((row) => row.status === "FP").length);
  elements.targetCountTp.textContent = String(rows.filter((row) => row.status === "TP").length);
  if (elements.targetAnomalyCount) elements.targetAnomalyCount.textContent = String(rows.filter((row) => row.status !== "TP").length);
  if (elements.targetTabTotal) elements.targetTabTotal.textContent = String(rows.length);

  const filtered = targetReviewFilter === "ALL"
    ? rows
    : rows.filter((row) => row.status === targetReviewFilter);
  elements.targetReviewEmpty.hidden = rows.length > 0;
  elements.targetTableWrap.hidden = rows.length === 0;
  elements.targetReviewBody.innerHTML = filtered.map((row) => {
    const selectedLabel = reviewMap.get(row.key) ?? "unreviewed";
    return `
      <tr class="${row.key === selectedTargetReviewKey ? "selected" : ""}" aria-selected="${row.key === selectedTargetReviewKey}">
        <td><span class="target-status ${row.status.toLowerCase()}">${row.status}</span></td>
        <td><button type="button" class="target-row-button" data-target-row-key="${escapeHtml(row.key)}"><strong>${escapeHtml(row.displayId)}</strong><small>${escapeHtml(row.detectionName)}</small></button></td>
        <td>${formatMetric(row.egoDistanceMeters, "m")}</td>
        <td><span class="target-evidence-state ${row.visualOverlayAvailable ? "linked" : "missing"}">${row.visualOverlayAvailable ? "相机已关联" : "投影不足"}</span><small>${selectedLabel === "unreviewed" ? "未判断" : escapeHtml(getTargetReviewLabels(row.status)[selectedLabel])}</small></td>
      </tr>`;
  }).join("");

  elements.targetReviewBody.querySelectorAll("[data-target-row-key]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedTargetReviewKey = button.dataset.targetRowKey;
      const selectedRow = rows.find((row) => row.key === selectedTargetReviewKey);
      selectedTargetViewChannel = selectedRow?.visualEvidence?.primaryChannel ?? null;
      recordStudyEvent("target_evidence_opened", { status: selectedRow?.status, linkedMedia: selectedRow?.visualOverlayAvailable === true });
      renderTargetReview();
    });
  });
  const selectedRow = rows.find((row) => row.key === selectedTargetReviewKey) ?? null;
  if (!selectedRow) {
    selectedTargetReviewKey = null;
    selectedTargetViewChannel = null;
  }
  renderTargetEvidenceDetail(selectedRow);
}

function collectTargetReviews() {
  const reviewMap = getTargetReviewMap();
  return buildTargetReviewRows(selectedCase)
    .map((row) => ({
      status: row.status,
      groundTruthToken: row.groundTruthToken,
      predictionId: row.predictionId,
      reviewLabel: reviewMap.get(row.key) ?? "unreviewed"
    }))
    .filter((review) => review.reviewLabel !== "unreviewed");
}

function renderSceneLibrary(query = elements.sceneSearch?.value ?? "") {
  const normalizedQuery = query.trim().toLowerCase();
  const assets = buildSceneAssets(cases).filter((asset) => {
    const matchesLevel = sceneFilter === "ALL" || asset.level === sceneFilter;
    const haystack = [asset.id, asset.title, asset.scenery, asset.environmentalConditions, asset.triggerEvent, ...asset.tags]
      .join(" ")
      .toLowerCase();
    return matchesLevel && (!normalizedQuery || haystack.includes(normalizedQuery));
  });
  elements.sceneLibrary.innerHTML = assets.length ? assets.map((asset) => `
    <article class="scene-asset-card">
      <div class="asset-card-top"><span class="asset-level level-${asset.level.toLowerCase()}">${escapeHtml(asset.level)}</span><small>${escapeHtml(asset.sourceLabel)}</small></div>
      <h3>${escapeHtml(asset.title)}</h3>
      <dl>
        <div><dt>道路与设施</dt><dd>${escapeHtml(asset.scenery)}</dd></div>
        <div><dt>触发事件</dt><dd>${escapeHtml(asset.triggerEvent)}</dd></div>
        <div><dt>证据成熟度</dt><dd>${escapeHtml(asset.evidenceMaturity)}</dd></div>
      </dl>
      <button type="button" data-open-scene-case="${escapeHtml(asset.id)}">进入复核 →</button>
    </article>`).join("") : '<div class="asset-empty">没有匹配的场景资产。</div>';
  elements.sceneLibrary.querySelectorAll("[data-open-scene-case]").forEach((button) => {
    button.addEventListener("click", () => {
      selectCase(button.dataset.openSceneCase);
      setWorkflowStage("evidence");
      window.location.hash = "workflow";
    });
  });
}

function renderDatasetRegistry() {
  const assets = buildDatasetAssets(cases);
  elements.navDatasetCount.textContent = String(assets.length);
  elements.datasetRegistry.innerHTML = assets.map((asset) => `
    <article class="dataset-card">
      <div class="dataset-card-top"><span>${escapeHtml(asset.kind)}</span><em class="${escapeHtml(asset.tone)}">${escapeHtml(asset.status)}</em></div>
      <h3>${escapeHtml(asset.name)}</h3>
      <strong>${escapeHtml(asset.scope)}</strong>
      <p>${escapeHtml(asset.use)}</p>
      <footer>${escapeHtml(asset.boundary)}</footer>
    </article>`).join("");
}

function renderTaskCenter() {
  const tasks = latestPackage?.tasks ?? selectedCase.tasks ?? [];
  elements.taskCenterPackageStatus.textContent = latestPackage ? "已生成" : "未生成";
  elements.taskCenterSelectedCount.textContent = String(latestPackage?.tasks?.length ?? 0);
  elements.taskCenterCaseTitle.textContent = latestPackage ? "当前任务包" : `${selectedCase.id} 的候选任务`;
  elements.taskCenterList.innerHTML = tasks.map((task) => `
    <article class="task-center-item ${latestPackage ? "selected" : "candidate"}">
      <div><span>${escapeHtml(task.type)}</span><em>${escapeHtml(task.priority)}</em></div>
      <h3>${escapeHtml(task.title)}</h3>
      <p>${escapeHtml(task.acceptance)}</p>
      <footer><strong>${escapeHtml(task.owner)}</strong><small>${escapeHtml(task.id)}</small></footer>
    </article>`).join("");
}

function renderPageContext() {
  const gate = selectedCase.evidenceGate;
  const source = gate.disclosure.type === "official_baseline_prediction"
    ? "真实数据 + 官方 baseline prediction"
    : gate.disclosure.type === "simulated_prediction"
      ? "真实数据 + 模拟 prediction"
      : selectedCase.provenance
        ? "真实开放数据"
        : "脱敏合成演示";
  elements.overviewCaseTitle.textContent = selectedCase.title;
  elements.overviewCaseLevel.textContent = gate.level;
  elements.overviewCaseSource.textContent = source;
  elements.overviewCaseCount.textContent = String(cases.length);
  elements.analysisCaseTitle.textContent = selectedCase.title;
  elements.analysisCaseLevel.textContent = `${gate.level} · ${source}`;
  elements.decisionCaseTitle.textContent = latestAnalysis ? selectedCase.title : "请先完成 AI 分析";
  elements.handoffCaseTitle.textContent = latestPackage ? selectedCase.title : "等待任务包";
  elements.navSceneCount.textContent = String(cases.length);
}

async function hashParticipant(value) {
  const bytes = new TextEncoder().encode(value.trim());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((item) => item.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

function recordStudyEvent(type, payload = {}) {
  if (!studySession) return;
  studyEvents.push({
    type,
    at: new Date().toISOString(),
    caseId: studySession.caseId,
    condition: studySession.condition,
    ...payload
  });
}

function renderStudyState() {
  const locked = Boolean(studySession);
  elements.researchParticipant.disabled = locked;
  elements.researchCondition.disabled = locked;
  elements.lockResearch.disabled = locked;
  elements.exportResearch.disabled = !locked;
  elements.researchStatus.textContent = locked
    ? `${studySession.condition === "llm-assisted" ? "LLM" : "Rules"} · ${studySession.caseId}`
    : "未启用";
  elements.researchPanel.classList.toggle("locked", locked);
  renderCaseList(elements.caseSearch.value);
}

function exportStudyRecord() {
  if (!studySession) return;
  const record = {
    schemaVersion: "autoinsight.study.v1",
    exportedAt: new Date().toISOString(),
    participantHash: studySession.participantHash,
    caseId: studySession.caseId,
    condition: studySession.condition,
    events: studyEvents
  };
  const blob = new Blob([JSON.stringify(record, null, 2)], { type: "application/json" });
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = `AIR-${studySession.caseId}-${studySession.condition}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
}

function renderCaseList(query = "") {
  const filtered = searchCases(cases, query);
  elements.queueCount.textContent = String(filtered.length);
  elements.navCaseCount.textContent = String(cases.length);

  if (filtered.length === 0) {
    elements.caseList.innerHTML = '<div class="case-empty">没有匹配案例<br />请尝试“Cut-in”“VRU”或“交叉口”</div>';
    return;
  }

  elements.caseList.innerHTML = filtered
    .map(
      (item) => {
        const isFixture = item.evidenceGate?.disclosure?.type === "simulated_prediction";
        const isOfficialPrediction = item.evidenceGate?.disclosure?.type === "official_baseline_prediction";
        const isLockedByStudy = Boolean(studySession && item.id !== studySession.caseId);
        return `
        <button class="case-item ${item.id === selectedCase.id ? "active" : ""} ${item.provenance ? "open-data" : ""} ${isFixture ? "fixture-case" : ""} ${isOfficialPrediction ? "official-prediction-case" : ""} ${isLockedByStudy ? "study-locked" : ""}" type="button" data-case-id="${escapeHtml(item.id)}" ${isLockedByStudy ? "disabled" : ""}>
          <div class="case-item-top"><span>${escapeHtml(item.severity)}</span><span>${escapeHtml(item.id)}</span></div>
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.evidenceGate.level)} · ${escapeHtml(item.datasetVersion)}</p>
          <div class="case-tags">${item.tags.slice(0, 2).map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</div>
        </button>`;
      }
    )
    .join("");

  elements.caseList.querySelectorAll("[data-case-id]").forEach((button) => {
    button.addEventListener("click", () => selectCase(button.dataset.caseId));
  });
}

function renderEvidenceGate(item) {
  const gate = item.evidenceGate;
  const inputRows = [
    ["01", gate.inputs.groundTruth],
    ["02", gate.inputs.prediction],
    ["03", gate.inputs.matchPolicy],
    ["04", gate.inputs.metric],
    ["05", { status: "pending", label: "Engineer decision", detail: "待工程师显式确认" }]
  ];
  elements.evidenceGateLevel.textContent = gate.level;
  elements.evidenceGateLevel.className = `level-${gate.level.toLowerCase()}`;
  elements.evidenceGateFlow.innerHTML = inputRows
    .map(([index, input], rowIndex) => `
      <div class="gate-node ${escapeHtml(input.status)}">
        <span>${escapeHtml(index)}</span>
        <div><strong>${escapeHtml(input.label)}</strong><small>${escapeHtml(input.detail)}</small></div>
        <em>${input.status === "ready" ? "READY" : input.status === "missing" ? "MISSING" : "PENDING"}</em>
      </div>${rowIndex < inputRows.length - 1 ? '<i aria-hidden="true">→</i>' : ""}`)
    .join("");
  elements.evidenceDisclosureBadge.textContent = gate.disclosure.badge;
  elements.evidenceDisclosureBadge.className = gate.disclosure.type === "simulated_prediction"
    ? "simulation"
    : gate.disclosure.type === "official_baseline_prediction"
      ? "official-prediction"
      : "";
  elements.evidenceDisclosureText.textContent = gate.disclosure.text;

  const evaluation = gate.evaluation;
  elements.evidenceGateEvaluation.hidden = !evaluation;
  if (evaluation) {
    const values = evaluation.kind === "detection_slice"
      ? [
        ["GT", evaluation.groundTruthCount],
        ["PRED", evaluation.predictionCount],
        ["TP / FN / FP", `${evaluation.matchedCount} / ${evaluation.falseNegativeCount} / ${evaluation.falsePositiveCount}`],
        ["RECALL", `${Math.round(evaluation.recall * 1000) / 10}%`],
        ["GATE", `${evaluation.alertOperator} ${Math.round(evaluation.alertThreshold * 1000) / 10}%`]
      ]
      : [
        ["METRIC", evaluation.metricName],
        ["VALUE", `${evaluation.metricValue} ${evaluation.metricUnit}`],
        ["RULE", `${evaluation.alertOperator} ${evaluation.alertThreshold}`],
        ["GATE", evaluation.alertTriggered ? "TRIGGERED" : "PASS"]
      ];
    elements.evidenceGateEvaluation.innerHTML = values
      .map(([label, value]) => `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`)
      .join("");
  } else {
    elements.evidenceGateEvaluation.innerHTML = "";
  }

  const lineage = gate.lineage;
  const lineageRows = [
    ["GT", lineage.groundTruth?.artifactId ?? "missing"],
    ["PRED", lineage.prediction?.artifactId ?? "not provided"],
    ["PROTOCOL", lineage.protocol?.artifactId ?? "not provided"]
  ];
  elements.evidenceGateLineage.innerHTML = lineageRows
    .map(([label, value]) => `<span><b>${escapeHtml(label)}</b>${escapeHtml(value)}</span>`)
    .join("");
}

function renderCaseDetail(item) {
  elements.caseSeverity.textContent = item.severity;
  elements.caseId.textContent = item.id;
  elements.caseTimestamp.textContent = item.timestamp;
  elements.caseTitle.textContent = item.title;
  elements.caseSummary.textContent = item.summary;
  elements.caseDataset.innerHTML = `<i></i> ${escapeHtml(item.datasetVersion)}`;
  elements.scenarioStandard.textContent = item.scenarioTaxonomy.standard;
  const taxonomyRows = [
    ["场景层级", item.scenarioTaxonomy.abstractionLevel],
    ["道路与基础设施 / Scenery", item.scenarioTaxonomy.scenery],
    ["环境条件", item.scenarioTaxonomy.environmentalConditions],
    ["动态要素", item.scenarioTaxonomy.dynamicElements],
    ["自车行为", item.scenarioTaxonomy.egoBehavior],
    ["触发事件", item.scenarioTaxonomy.triggerEvent],
    ["系统表征", item.scenarioTaxonomy.systemPhenomenon],
    ["证据成熟度（产品定义）", item.scenarioTaxonomy.evidenceMaturity]
  ];
  elements.scenarioTaxonomyGrid.innerHTML = taxonomyRows
    .map(([label, value]) => `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`)
    .join("");
  renderEvidenceGate(item);
  const isSceneCandidate = item.scenarioTaxonomy.evidenceMaturity.startsWith("L0");
  const isFixture = item.evidenceGate.disclosure.type === "simulated_prediction";
  const isOfficialPrediction = item.evidenceGate.disclosure.type === "official_baseline_prediction";
  const promptPresets = isOfficialPrediction
    ? [
      ["审查 L2 真实评测现象", "审查官方 PointPillars prediction 的 pedestrian 单帧评测现象，明确 checkpoint 缺口与单帧结论边界"],
      ["复核过滤与匹配协议", "检查 GT 点数与 40 m 过滤、score threshold、2 m 匹配、metric 与 artifact lineage 是否一致"],
      ["生成工程复核任务", "基于真实 prediction 的 TP、FN、FP 生成阈值分层、逐 token 复核和模型谱系任务，不确认根因"]
    ]
    : isFixture
    ? [
      ["审查 L2 沙盒门禁", "分析公开模拟 prediction 的单帧 car recall 门禁结果，明确不得代表真实模型性能"],
      ["检查评测数据契约", "检查 GT、prediction、匹配阈值、metric 与 lineage 是否足以支持 L2 沙盒判断"],
      ["生成真实适配任务", "基于当前沙盒证据生成替换为真实模型 prediction 的跨职能任务"]
    ]
    : isSceneCandidate
    ? [
      ["评估场景候选价值", "分析这个真实场景的样本挖掘价值，不得推断模型异常"],
      ["生成补证据任务", "基于当前真实场景与 GT 生成模型预测、标注质检和评测补证据任务"],
      ["检查模型证据门禁", "检查当前场景缺少哪些模型证据，能否确认感知 bad case"]
    ]
    : [
      ["分析系统表征", "分析当前系统异常表征的候选原因，并给出证据链"],
      ["生成闭环任务", "基于当前证据生成数据、标注和回归闭环任务"],
      ["检查证据缺口", "这个异常还缺少哪些证据，结论有什么限制"]
    ];
  elements.promptChips.forEach((button, index) => {
    button.textContent = promptPresets[index][0];
    button.dataset.prompt = promptPresets[index][1];
  });
  elements.promptInput.placeholder = isOfficialPrediction
    ? "例如：审查这个 mini_val 单帧的 PointPillars 评测现象与证据边界，并生成工程复核任务…"
    : isFixture
    ? "例如：审查这个 L2 评测沙盒的证据契约与边界，并生成真实 prediction 适配任务…"
    : isSceneCandidate
    ? "例如：评估该城市交叉口左转场景的样本价值，并生成模型补证据任务…"
    : "例如：分析高速公路主线 Cut-in 场景中的 MOT ID Switch，并生成闭环任务…";
  const isOpenData = item.visual?.variant === "open-data";
  elements.sceneVisual.setAttribute(
    "aria-label",
    isOpenData ? `${item.title}真实开放数据视图` : `${item.title}合成场景示意图`
  );
  elements.caseSeverity.classList.toggle("shadow", Boolean(item.provenance));
  elements.caseSeverity.classList.toggle("fixture", isFixture);
  elements.caseSeverity.classList.toggle("official-prediction", isOfficialPrediction);
  elements.dataProvenance.hidden = !item.provenance;
  elements.dataProvenance.classList.toggle("simulation", isFixture);
  elements.dataProvenance.classList.toggle("official-prediction", isOfficialPrediction);
  if (item.provenance) {
    elements.provenanceBadge.textContent = isOfficialPrediction
      ? "REAL DATA + OFFICIAL BASELINE PREDICTION"
      : isFixture
        ? "REAL DATA + SIMULATED PREDICTION"
        : "REAL OPEN DATA";
    elements.provenanceLink.href = item.provenance.sourceUrl;
    elements.provenanceLink.textContent = `${item.provenance.dataset} ↗`;
    elements.provenanceLicense.textContent = item.provenance.license;
  }
  elements.sceneVisual.classList.toggle("pedestrian-scene", item.visual?.variant === "pedestrian");
  elements.sceneVisual.classList.toggle("open-data-scene", isOpenData);
  elements.sceneTargetLabel.textContent = item.visual?.targetLabel ?? "TARGET";
  elements.sceneDetectionLabel.textContent = item.visual?.detectionLabel ?? "REVIEW";
  elements.sceneTimeLabel.textContent = item.visual?.timeLabel ?? "事件窗口";
  elements.sceneEnvironmentLabel.textContent = item.visual?.environmentLabel ?? item.scene;
  elements.sourceCount.textContent = `${item.evidence.length} 路证据`;
  elements.sceneSourceTitle.textContent = item.visual?.sourceTitle ?? "事件窗口回放";
  elements.sceneSensorLabel.textContent = item.visual?.sensorLabel ?? "CAM-FRONT · 10 FPS";

  if (isOpenData) {
    elements.sceneOpenImage.src = item.visual.asset;
    elements.sceneOpenImage.alt = `${item.title}，来自 nuScenes 完整 mini 的实采相机关键帧`;
    elements.sceneOpenImage.hidden = false;
    elements.sceneOpenImage.onerror = () => {
      elements.sceneOpenImage.hidden = true;
      elements.sceneVisual.classList.add("asset-missing");
    };
    elements.sceneOpenImage.onload = () => elements.sceneVisual.classList.remove("asset-missing");
    elements.playbackButton.textContent = "◫";
    elements.playbackButton.setAttribute("aria-label", "静态关键帧视图");
    elements.playbackStart.textContent = "frame 01";
    elements.playbackEnd.textContent = `scene ${item.provenance?.sceneSamples ?? "—"}`;
    elements.playbackLabel.textContent = "2 Hz keyframes";
    elements.openDataGallery.hidden = false;
    elements.openDataGallery.innerHTML = item.visual.gallery
      .map(
        (view) => `
          <button type="button" class="${view.asset === item.visual.asset ? "active" : ""}" data-gallery-asset="${escapeHtml(view.asset)}" data-gallery-label="${escapeHtml(view.label)}">
            <img src="${escapeHtml(view.asset)}" alt="" loading="lazy" />
            <span>${escapeHtml(view.label)}</span>
          </button>`
      )
      .join("");
    elements.openDataGallery.querySelectorAll("[data-gallery-asset]").forEach((button) => {
      button.addEventListener("click", () => {
        elements.sceneOpenImage.src = button.dataset.galleryAsset;
        elements.sceneOpenImage.alt = button.dataset.galleryLabel;
        elements.openDataGallery.querySelectorAll("button").forEach((itemButton) => {
          itemButton.classList.toggle("active", itemButton === button);
        });
      });
    });
  } else {
    elements.sceneOpenImage.hidden = true;
    elements.sceneOpenImage.removeAttribute("src");
    elements.openDataGallery.hidden = true;
    elements.openDataGallery.innerHTML = "";
    elements.playbackButton.textContent = "▶";
    elements.playbackButton.setAttribute("aria-label", "播放事件窗口");
    elements.playbackStart.textContent = "T−1.5s";
    elements.playbackEnd.textContent = "T+0.5s";
    elements.playbackLabel.textContent = "2.0s window";
  }

  elements.metricGrid.innerHTML = item.metrics
    .map(
      (metric) => `
        <div class="metric-card ${escapeHtml(metric.tone)}">
          <span>${escapeHtml(metric.label)}</span>
          <strong>${escapeHtml(metric.value)}</strong><em>${escapeHtml(metric.unit)}</em>
        </div>`
    )
    .join("");

  elements.timeline.innerHTML = item.timeline
    .map(
      (event) => `
        <div class="timeline-item ${escapeHtml(event.tone)}">
          <i class="timeline-dot"></i>
          <span class="timeline-time">${escapeHtml(event.time)}</span>
          <h4>${escapeHtml(event.title)}</h4>
          <p>${escapeHtml(event.detail)}</p>
        </div>`
    )
    .join("");
  renderTargetReview();
  renderPageContext();
  renderTaskCenter();
}

function selectCase(caseId) {
  if (studySession && caseId !== studySession.caseId) return;
  const nextCase = cases.find((item) => item.id === caseId);
  if (!nextCase) return;

  selectedCase = nextCase;
  targetReviewFilter = "ALL";
  selectedTargetReviewKey = null;
  selectedTargetViewChannel = null;
  setEvidencePanel("summary");
  resetAnalysis();
  renderCaseList(elements.caseSearch.value);
  renderCaseDetail(selectedCase);
  setWorkflowStage("evidence");
}

function setLoopState(state) {
  const states = {
    case_ready: { doneThrough: 0, current: null, labels: ["已载入", "待运行", "未开始", "未生成"] },
    analysis_running: { doneThrough: 0, current: 1, labels: ["已载入", "进行中", "未开始", "未生成"] },
    analysis_done: { doneThrough: 1, current: 2, labels: ["已载入", "已完成", "待确认", "未生成"] },
    analysis_error: { doneThrough: 0, current: 1, labels: ["已载入", "需修正", "未开始", "未生成"] },
    handoff_done: { doneThrough: 3, current: null, labels: ["已载入", "已完成", "已记录", "已生成"] }
  };
  const config = states[state] ?? states.case_ready;

  elements.loopSteps.forEach((step, index) => {
    step.classList.toggle("done", index <= config.doneThrough);
    step.classList.toggle("current", index === config.current);
    step.querySelector("small").textContent = config.labels[index];
  });
}

function clearDecisionPackage() {
  latestPackage = null;
  elements.handoffPackage.hidden = true;
  elements.handoffEmpty.hidden = false;
  elements.decisionError.hidden = true;
  elements.decisionError.textContent = "";
  if (latestAnalysis) {
    elements.decisionStatus.textContent = "待工程师确认";
    elements.decisionBadge.classList.remove("accepted", "rejected");
    setLoopState("analysis_done");
  }
  renderPageContext();
  renderTaskCenter();
}

function resetAnalysis() {
  latestAnalysis = null;
  latestPackage = null;
  selectedDecision = null;
  elements.analysisError.hidden = true;
  elements.analysisError.textContent = "";
  elements.analysisResult.hidden = true;
  elements.analysisEmpty.hidden = false;
  elements.promptInput.value = "";
  elements.handoffPackage.hidden = true;
  elements.handoffEmpty.hidden = false;
  elements.decisionError.hidden = true;
  elements.hypothesisSelector.innerHTML = "";
  elements.taskSelector.innerHTML = "";
  elements.decisionReason.value = "";
  elements.generatePackage.disabled = true;
  setLoopState("case_ready");
  renderPageContext();
  renderTaskCenter();
}

function setDecision(decision) {
  selectedDecision = decision;
  elements.decisionOptions.forEach((option) => {
    const isActive = option.dataset.decision === decision;
    option.classList.toggle("active", isActive);
    option.setAttribute("aria-pressed", String(isActive));
  });

  elements.decisionReason.required = false;
  elements.decisionReason.setAttribute("aria-required", "true");
  elements.decisionReasonTitle.textContent = "决策依据（必填）";
  elements.decisionReason.placeholder = decision === "rejected"
    ? "例如：跨相机跟踪状态缺失，当前证据不足以支持该候选原因"
    : decision === "accepted"
      ? "例如：现有证据支持进入下一门禁，但尚不能确认根因或模型性能"
      : "请先选择处理方式，再写明采纳或驳回的证据依据";
  elements.decisionReasonHelp.textContent = "采纳或驳回都必须记录依据，用于审计判断并沉淀评测数据。";
  clearDecisionPackage();
  updateDecisionReadiness();
}

function updateSelectedTaskCount() {
  const count = elements.taskSelector.querySelectorAll('input[type="checkbox"]:checked').length;
  elements.selectedTaskCount.textContent = String(count);
  return count;
}

function updateDecisionReadiness() {
  const hasHypothesis = Boolean(elements.hypothesisSelector.querySelector('input[name="hypothesis"]:checked'));
  const taskCount = updateSelectedTaskCount();
  const hasReason = elements.decisionReason.value.trim().length >= 4;
  const ready = Boolean(latestAnalysis && selectedDecision && hasHypothesis && taskCount > 0 && hasReason);
  elements.generatePackage.disabled = !ready;
  elements.generatePackage.setAttribute("aria-disabled", String(!ready));
  elements.generatePackage.title = ready
    ? "生成可审计的本地任务包"
    : "请先选择候选判断、处理方式、至少一项任务，并填写决策依据";
}

function renderDecisionInputs(result) {
  const policy = getDecisionPolicy(selectedCase);
  selectedDecision = null;
  elements.decisionReason.value = "";
  elements.decisionStepTitle.textContent = policy.level === "L0"
    ? "确认场景候选处理方式"
    : selectedCase.evidenceGate.disclosure.type === "simulated_prediction"
      ? "确认沙盒评测判断"
      : selectedCase.evidenceGate.disclosure.type === "official_baseline_prediction"
        ? "确认 L2 评测现象处理方式"
        : "确认候选判断";
  elements.decisionStepHelp.textContent = "必须显式选择，不默认采纳 AI 建议";
  elements.decisionContext.textContent = selectedCase.evidenceGate.disclosure.text;
  elements.decisionAcceptedLabel.textContent = policy.accepted.label;
  elements.decisionAcceptedHelp.textContent = policy.accepted.description;
  elements.decisionRejectedLabel.textContent = policy.rejected.label;
  elements.decisionRejectedHelp.textContent = policy.rejected.description;
  elements.hypothesisSelector.innerHTML = result.hypotheses
    .map(
      (hypothesis) => `
        <label class="hypothesis-choice">
          <input type="radio" name="hypothesis" value="${escapeHtml(hypothesis.title)}" />
          <span><i></i><strong>${escapeHtml(hypothesis.title)}</strong><small>${escapeHtml(hypothesis.level)} · ${escapeHtml(hypothesis.evidence.map((item) => item.id).join(" / "))}</small></span>
        </label>`
    )
    .join("");
  elements.taskSelector.innerHTML = result.tasks
    .map(
      (task) => `
        <label class="task-choice">
          <input type="checkbox" name="task" value="${escapeHtml(task.id)}" />
          <span class="task-check">✓</span>
          <span class="task-choice-copy">
            <span><b>${escapeHtml(task.type)}</b><em>${escapeHtml(task.priority)}</em></span>
            <strong>${escapeHtml(task.title)}</strong>
            <small>${escapeHtml(task.owner)} · ${escapeHtml(task.acceptance)}</small>
          </span>
        </label>`
    )
    .join("");
  setDecision(null);
  updateDecisionReadiness();
}

function renderAnalysis(result) {
  latestAnalysis = result;
  latestPackage = null;
  elements.resultHeadline.textContent = result.headline;
  elements.aiSummary.hidden = !result.aiSummary;
  elements.resultAiSummary.textContent = result.aiSummary ?? "";
  elements.aiSummaryRefs.innerHTML = (result.aiSummaryEvidenceRefs ?? [])
    .map((id) => `<span>${escapeHtml(id)}</span>`)
    .join("");
  elements.decisionStatus.textContent = result.decisionStatus;
  elements.topEvidenceLevel.textContent = result.hypotheses[0]?.level ?? "待人工复核";
  const engineLabel = result.engine?.mode === "openai"
    ? `${result.engine.transport === "responses" ? "OpenAI Responses API" : "OpenAI 兼容协议"} · ${result.engine.model}`
    : result.engine?.mode === "mock"
      ? `Mock LLM · ${result.engine.model} · 确定性演示`
    : result.engine?.mode === "rules-only"
      ? "Rules-only · 确定性证据引擎"
    : result.engine?.mode === "local-fallback"
      ? "本地证据引擎 · OpenAI 已安全降级"
      : "本地证据引擎 · 可复现模式";
  elements.resultEngine.textContent = engineLabel;
  elements.engineMode.classList.toggle("openai", result.engine?.mode === "openai");
  elements.engineMode.innerHTML = result.engine?.mode === "openai"
    ? `<i></i>LLM 增强 · ${escapeHtml(result.engine.model)}`
    : result.engine?.mode === "mock"
      ? "<i></i>Mock LLM · 公开体验"
    : result.engine?.mode === "rules-only"
      ? "<i></i>Rules-only · 研究条件"
    : result.engine?.mode === "local-fallback"
      ? "<i></i>本地证据引擎 · 已安全降级"
      : "<i></i>本地证据引擎";

  elements.hypothesisList.innerHTML = result.hypotheses
    .map(
      (hypothesis) => `
        <article class="hypothesis-card">
          <div class="hypothesis-score"><span>证据状态</span><strong>${escapeHtml(hypothesis.level)}</strong></div>
          <div class="hypothesis-copy">
            <h4>${escapeHtml(hypothesis.title)}</h4>
            <p>${escapeHtml(hypothesis.caveat)}</p>
            <div class="evidence-refs">${hypothesis.evidence.map((item) => `<span>${escapeHtml(item.id)}</span>`).join("")}</div>
          </div>
          <span class="hypothesis-level">${escapeHtml(hypothesis.level)}</span>
        </article>`
    )
    .join("");

  elements.evidenceBody.innerHTML = result.evidence
    .map(
      (item) => `
        <tr>
          <td>${escapeHtml(item.id)}</td>
          <td><strong>${escapeHtml(item.source)}</strong><small>${escapeHtml(item.time)}</small></td>
          <td>${escapeHtml(item.value)}</td>
          <td>${escapeHtml(item.observation)}</td>
        </tr>`
    )
    .join("");

  elements.taskGrid.innerHTML = result.tasks
    .map(
      (task) => `
        <article class="task-card">
          <div class="task-card-top"><span class="task-type">${escapeHtml(task.type)}</span><span class="task-priority">${escapeHtml(task.priority)}</span></div>
          <h4>${escapeHtml(task.title)}</h4>
          <p><strong>验收：</strong>${escapeHtml(task.acceptance)}</p>
          <span class="task-owner">${escapeHtml(task.id)} · <b>${escapeHtml(task.owner)}</b></span>
        </article>`
    )
    .join("");

  elements.limitationsList.innerHTML = result.limitations
    .map((limitation) => `<li>${escapeHtml(limitation)}</li>`)
    .join("");
  elements.reviewFocus.innerHTML = (result.reviewFocus ?? [])
    .map((item) => {
      const text = typeof item === "string" ? item : item.text;
      const refs = typeof item === "string" ? [] : item.evidenceRefs ?? [];
      return `<span>人工复核 · ${escapeHtml(text)}${refs.length ? `<small>${refs.map(escapeHtml).join(" / ")}</small>` : ""}</span>`;
    })
    .join("");
  renderDecisionInputs(result);
  elements.decisionCaseTitle.textContent = selectedCase.title;

  elements.analysisError.hidden = true;
  elements.analysisEmpty.hidden = true;
  elements.analysisResult.hidden = false;
  elements.decisionBadge.classList.remove("accepted", "rejected");
  setLoopState("analysis_done");
}

function showError(error) {
  const fallback = "分析暂时不可用，请检查输入后重试。";
  elements.analysisError.textContent = error instanceof AnalysisError ? error.message : fallback;
  elements.analysisError.hidden = false;
  elements.analysisResult.hidden = true;
  elements.analysisEmpty.hidden = false;
  latestAnalysis = null;
  latestPackage = null;
  setLoopState("analysis_error");
}

function renderDecisionPackage(packageData) {
  latestPackage = packageData;
  const decisionTone = packageData.engineerDecision.type;
  elements.packageId.textContent = packageData.packageId;
  elements.packageDecision.textContent = packageData.engineerDecision.label;
  elements.packageHypothesis.textContent = packageData.engineerDecision.hypothesisTitle;
  elements.packageEvidence.innerHTML = packageData.evidenceRefs
    .map((reference) => `<span>${escapeHtml(reference)}</span>`)
    .join("");
  elements.packageTaskSummary.textContent = `${packageData.tasks.length} 项 · ${packageData.targetReviews.length} 个目标标记 · ${packageData.handoff.owners.join(" / ")}`;
  elements.packageTaskList.innerHTML = packageData.tasks
    .map(
      (task) => `
        <div>
          <span>${escapeHtml(task.id)}</span>
          <strong>${escapeHtml(task.title)}</strong>
          <small>${escapeHtml(task.owner)} · 验收：${escapeHtml(task.acceptance)}</small>
        </div>`
    )
    .join("");
  elements.packageFooterTitle.textContent = packageData.traceability.rootCauseConfirmed
    ? "人工根因确认已记录，外部提交仍未执行"
    : "人工决策已记录，根因与模型效果仍未确认";
  elements.packageFooterHelp.textContent = packageData.handoff.nextGate;
  elements.handoffPackage.classList.toggle("rejected", decisionTone === "rejected");
  elements.handoffPackage.hidden = false;
  elements.handoffEmpty.hidden = true;
  elements.decisionStatus.textContent = packageData.engineerDecision.status;
  elements.decisionBadge.classList.remove("accepted", "rejected");
  elements.decisionBadge.classList.add(decisionTone);
  elements.decisionError.hidden = true;
  setLoopState("handoff_done");
  renderPageContext();
  renderTaskCenter();
  setWorkflowStage("handoff");
}

window.addEventListener("hashchange", routeFromHash);

elements.workflowStageButtons.forEach((button) => {
  button.addEventListener("click", () => setWorkflowStage(button.dataset.workflowStage));
});

elements.evidenceTabs.forEach((button) => {
  button.addEventListener("click", () => {
    setEvidencePanel(button.dataset.evidenceTab);
    recordStudyEvent("evidence_opened", { panel: button.dataset.evidenceTab });
  });
});

elements.stageLinks.forEach((button) => {
  button.addEventListener("click", () => setWorkflowStage(button.dataset.goStage));
});

elements.workflowLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    setWorkflowStage(link.dataset.startWorkflow);
    if (window.location.hash === "#workflow") setRoute("workflow");
    else window.location.hash = "workflow";
  });
});

elements.targetFilters.forEach((button) => {
  button.addEventListener("click", () => {
    targetReviewFilter = button.dataset.targetFilter;
    elements.targetFilters.forEach((item) => item.classList.toggle("active", item === button));
    renderTargetReview();
  });
});

elements.sceneFilters.forEach((button) => {
  button.addEventListener("click", () => {
    sceneFilter = button.dataset.sceneFilter;
    elements.sceneFilters.forEach((item) => item.classList.toggle("active", item === button));
    renderSceneLibrary();
  });
});

elements.sceneSearch.addEventListener("input", (event) => renderSceneLibrary(event.target.value));
elements.caseSearch.addEventListener("input", (event) => renderCaseList(event.target.value));

elements.decisionOptions.forEach((option) => {
  option.addEventListener("click", () => {
    setDecision(option.dataset.decision);
    recordStudyEvent("decision_selected", { decision: option.dataset.decision });
  });
});

elements.decisionForm.addEventListener("change", (event) => {
  if (latestPackage) clearDecisionPackage();
  updateDecisionReadiness();
  if (event.target.name === "hypothesis") {
    recordStudyEvent("hypothesis_selected", { hypothesisTitle: event.target.value });
  }
  if (event.target.name === "task") {
    recordStudyEvent("task_selected", { selectedTaskCount: updateSelectedTaskCount() });
  }
});

elements.decisionReason.addEventListener("input", () => {
  if (latestPackage) clearDecisionPackage();
  updateDecisionReadiness();
});

elements.decisionForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!latestAnalysis) return;

  try {
    const hypothesisTitle = elements.hypothesisSelector.querySelector('input[name="hypothesis"]:checked')?.value;
    const taskIds = [...elements.taskSelector.querySelectorAll('input[name="task"]:checked')]
      .map((input) => input.value);
    const packageData = createDecisionPackage(selectedCase, latestAnalysis, {
      decision: selectedDecision,
      hypothesisTitle,
      reason: elements.decisionReason.value,
      taskIds,
      targetReviews: collectTargetReviews()
    });
    renderDecisionPackage(packageData);
    recordStudyEvent("package_generated", {
      taskCount: packageData.tasks.length,
      reviewedTargetCount: packageData.targetReviews.length,
      decision: packageData.engineerDecision.type
    });
  } catch (error) {
    elements.decisionError.textContent = error instanceof DecisionError
      ? error.message
      : "任务包生成失败，请检查决策与任务选择。";
    elements.decisionError.hidden = false;
    elements.handoffPackage.hidden = true;
  }
});

elements.downloadPackage.addEventListener("click", () => {
  if (!latestPackage) return;
  recordStudyEvent("package_exported", { taskCount: latestPackage.tasks.length });
  const blob = new Blob([JSON.stringify(latestPackage, null, 2)], { type: "application/json" });
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = `${latestPackage.packageId}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
});

document.querySelectorAll("[data-prompt]").forEach((button) => {
  button.addEventListener("click", () => {
    elements.promptInput.value = button.dataset.prompt;
    elements.promptInput.focus();
  });
});

elements.analysisForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  elements.runAnalysis.disabled = true;
  elements.runAnalysis.querySelector("span").textContent = "正在对齐证据…";
  setLoopState("analysis_running");
  recordStudyEvent("analysis_requested");

  try {
    analyzeCase(selectedCase, elements.promptInput.value);
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        caseId: selectedCase.id,
        query: elements.promptInput.value,
        condition: studySession?.condition ?? null
      })
    });
    const payload = await response.json();
    if (!response.ok) throw new AnalysisError(payload.code ?? "API_ERROR", payload.message);
    const result = payload;
    renderAnalysis(result);
    recordStudyEvent("analysis_received", {
      engineMode: result.engine?.mode ?? "unknown",
      fallback: result.engine?.mode === "local-fallback"
    });
  } catch (error) {
    showError(error);
    recordStudyEvent("analysis_failed", { code: error?.code ?? "UNKNOWN" });
  } finally {
    elements.runAnalysis.disabled = false;
    elements.runAnalysis.querySelector("span").textContent = "运行证据分析";
  }
});

elements.researchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (studySession) return;
  const participant = elements.researchParticipant.value.trim();
  if (participant.length < 2) return;
  const condition = elements.researchCondition.value;
  studySession = {
    participantHash: await hashParticipant(participant),
    caseId: selectedCase.id,
    condition,
    lockedAt: new Date().toISOString()
  };
  studyEvents = [];
  recordStudyEvent("case_opened");
  renderStudyState();
});

elements.exportResearch.addEventListener("click", () => {
  recordStudyEvent("study_exported", { eventCount: studyEvents.length });
  exportStudyRecord();
});

elements.copyCaseId.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(selectedCase.id);
    elements.copyCaseId.textContent = "已复制";
    window.setTimeout(() => (elements.copyCaseId.textContent = "复制案例 ID"), 1200);
  } catch {
    elements.copyCaseId.textContent = selectedCase.id;
  }
});

async function bootstrap() {
  const openDataCases = [];
  for (const filename of ["nuscenes-case.json", "nuscenes-eval-case.json", "nuscenes-pointpillars-case.json"]) {
    try {
      const response = await fetch(`/assets/open-data/${filename}`, { cache: "no-store" });
      if (response.ok) {
        const caseItem = await response.json();
        analyzeCase(caseItem, "分析真实开放数据、模型证据门禁与闭环任务");
        openDataCases.push(caseItem);
      }
    } catch {
      // Each open-data case is an optional local enhancement; public synthetic demo remains complete.
    }
  }
  const openDataPriority = new Map([
    ["official_baseline_prediction", 0],
    ["open_data_only", 1],
    ["simulated_prediction", 2]
  ]);
  openDataCases.sort((left, right) =>
    (openDataPriority.get(left.evidenceGate.disclosure.type) ?? 9) -
    (openDataPriority.get(right.evidenceGate.disclosure.type) ?? 9)
  );
  cases = [...openDataCases, ...syntheticCases];

  selectedCase = cases.find((item) => item.evidenceGate.disclosure.type === "official_baseline_prediction") ?? cases[0];
  renderCaseList();
  renderCaseDetail(selectedCase);
  setEvidencePanel("summary");
  renderStudyState();
  renderSceneLibrary();
  renderDatasetRegistry();
  setLoopState("case_ready");
  routeFromHash();

  fetch("/api/status")
    .then((response) => response.json())
    .then((status) => {
      if (status.mode === "openai-configured") {
        elements.engineMode.innerHTML = `<i></i>LLM 已配置 · ${escapeHtml(status.model)}`;
      } else if (status.mode === "mock") {
        elements.engineMode.innerHTML = "<i></i>Mock LLM · 公开体验";
      } else {
        elements.engineMode.innerHTML = "<i></i>本地证据引擎";
      }
    })
    .catch(() => {
      elements.engineMode.innerHTML = "<i></i>本地证据引擎";
    });
}

bootstrap();
