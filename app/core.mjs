import { EvaluationContractError, validateEvidenceGate } from "./evaluation.mjs";

export class AnalysisError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "AnalysisError";
    this.code = code;
  }
}

export class DecisionError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "DecisionError";
    this.code = code;
  }
}

const intentKeywords = [
  "分析",
  "原因",
  "根因",
  "异常",
  "bad case",
  "badcase",
  "闭环",
  "任务",
  "回归",
  "诊断",
  "evidence",
  "analyze",
  "why"
];

function normalize(value) {
  return String(value ?? "").trim().toLowerCase();
}

export function extractJsonObjectText(content) {
  const withoutReasoning = String(content).replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const withoutFence = withoutReasoning.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const objectStart = withoutFence.indexOf("{");
  const objectEnd = withoutFence.lastIndexOf("}");
  if (objectStart < 0 || objectEnd <= objectStart) {
    throw new AnalysisError("INVALID_MODEL_OUTPUT", "模型输出不包含可校验的 JSON 对象。 ");
  }
  return withoutFence.slice(objectStart, objectEnd + 1);
}

function ensureCaseIntegrity(caseItem) {
  if (!caseItem || !caseItem.id || !caseItem.title) {
    throw new AnalysisError("INVALID_CASE", "案例基础信息不完整，无法启动分析。 ");
  }

  if (!Array.isArray(caseItem.evidence) || caseItem.evidence.length < 2) {
    throw new AnalysisError(
      "INCOMPLETE_EVIDENCE",
      "当前案例缺少足够的同步证据，系统不会生成归因结论。"
    );
  }

  const requiredTaxonomyFields = [
    "standard",
    "abstractionLevel",
    "scenery",
    "environmentalConditions",
    "dynamicElements",
    "egoBehavior",
    "triggerEvent",
    "systemPhenomenon",
    "evidenceMaturity"
  ];
  const hasIncompleteTaxonomy = requiredTaxonomyFields.some(
    (field) => !String(caseItem.scenarioTaxonomy?.[field] ?? "").trim()
  );
  if (hasIncompleteTaxonomy) {
    throw new AnalysisError(
      "INVALID_SCENARIO_TAXONOMY",
      "案例缺少标准化场景分类，不能进入真实场景分析流程。"
    );
  }

  try {
    validateEvidenceGate(caseItem);
  } catch (error) {
    if (error instanceof EvaluationContractError) {
      throw new AnalysisError(error.code, error.message);
    }
    throw error;
  }

  const evidenceIds = new Set(caseItem.evidence.map((item) => item.id));
  const hasBrokenReference = caseItem.hypotheses?.some((hypothesis) =>
    hypothesis.evidenceRefs?.some((reference) => !evidenceIds.has(reference))
  );

  if (hasBrokenReference) {
    throw new AnalysisError(
      "INCOMPLETE_EVIDENCE",
      "归因候选项引用了缺失证据，系统不会生成不可追溯的结论。"
    );
  }
}

export function searchCases(cases, query) {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return [...cases];

  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  return cases.filter((caseItem) => {
    const searchable = normalize(
      [
        caseItem.id,
        caseItem.title,
        caseItem.scene,
        caseItem.eventType,
        caseItem.summary,
        caseItem.caseType,
        ...Object.values(caseItem.scenarioTaxonomy ?? {}),
        ...(caseItem.tags ?? [])
      ].join(" ")
    );
    return terms.some((term) => searchable.includes(term));
  });
}

export function analyzeCase(caseItem, query) {
  ensureCaseIntegrity(caseItem);

  const normalizedQuery = normalize(query);
  if (normalizedQuery.length < 4) {
    throw new AnalysisError(
      "EMPTY_QUERY",
      "请描述希望分析的问题；系统不会在缺少分析意图时自动生成结论。"
    );
  }

  const caseKeywords = [
    caseItem.eventType,
    caseItem.scene,
    ...(caseItem.tags ?? [])
  ]
    .map(normalize)
    .filter(Boolean);
  const supported = [...intentKeywords, ...caseKeywords].some((keyword) =>
    normalizedQuery.includes(keyword)
  );

  if (!supported) {
    throw new AnalysisError(
      "UNSUPPORTED_QUERY",
      "当前问题与所选案例的证据范围不匹配。请询问异常原因、证据或闭环任务。"
    );
  }

  const evidenceById = new Map(caseItem.evidence.map((item) => [item.id, item]));
  const hypotheses = caseItem.hypotheses.map((hypothesis) => ({
    title: hypothesis.title,
    level: hypothesis.level,
    evidenceRefs: hypothesis.evidenceRefs,
    caveat: hypothesis.caveat,
    evidence: hypothesis.evidenceRefs.map((id) => evidenceById.get(id))
  }));

  return {
    caseId: caseItem.id,
    headline: caseItem.analysisHeadline,
    decisionStatus: "待工程师确认",
    hypotheses,
    evidence: caseItem.evidence,
    tasks: caseItem.tasks,
    limitations: caseItem.limitations,
    evidenceGate: caseItem.evidenceGate,
    traceability: {
      evidenceCount: caseItem.evidence.length,
      modelVersion: caseItem.modelVersion,
      datasetVersion: caseItem.datasetVersion,
      scenarioStandard: caseItem.scenarioTaxonomy.standard,
      evidenceMaturity: caseItem.scenarioTaxonomy.evidenceMaturity,
      evidenceGateLevel: caseItem.evidenceGate.level,
      evidenceDisclosure: caseItem.evidenceGate.disclosure.type
    }
  };
}

export function getDecisionPolicy(caseItem) {
  const gate = validateEvidenceGate(caseItem);
  if (gate.level === "L0") {
    return {
      level: gate.level,
      accepted: {
        label: "收录为困难场景候选",
        description: "进入样本候选集，但仍不得标记为模型 bad case",
        status: "场景候选已收录，待补模型证据"
      },
      rejected: {
        label: "退回补齐模型证据",
        description: "记录缺口，不进入 bad case 或根因队列",
        status: "场景候选已退回，待补模型证据"
      },
      nextGate: "补齐指定模型版本与逐帧 prediction 后，重新进入 L1 门禁。"
    };
  }

  if (gate.disclosure.type === "simulated_prediction") {
    return {
      level: gate.level,
      accepted: {
        label: "采纳沙盒门禁结果",
        description: "仅确认评测契约与流程可运行，不代表真实模型异常",
        status: "沙盒流程已验证，禁止外部提交"
      },
      rejected: {
        label: "驳回沙盒评测结果",
        description: "记录契约或口径问题，修订 fixture 后重跑",
        status: "沙盒结果已驳回，待修订评测契约"
      },
      nextGate: "将模拟 prediction 替换为真实指定模型输出后，重新执行 L2 评测。"
    };
  }

  if (gate.level === "L1") {
    return {
      level: gate.level,
      accepted: {
        label: "收录为待评模型输出",
        description: "只确认 prediction 已对齐，继续补齐协议与指标",
        status: "模型输出已收录，待执行评测"
      },
      rejected: {
        label: "退回模型输出适配",
        description: "记录版本、坐标系或字段映射问题",
        status: "模型输出已退回，待修订适配"
      },
      nextGate: "补齐版本化匹配协议并确定性重算指标后，才能进入 L2。"
    };
  }

  if (gate.disclosure.type === "official_baseline_prediction" && gate.level !== "L3") {
    return {
      level: gate.level,
      accepted: {
        label: "采纳评测异常为待复核现象",
        description: "确认固定协议下的指标告警，仍不确认根因或整体性能",
        status: "L2 评测现象已采纳，待人工复核"
      },
      rejected: {
        label: "驳回评测口径或结果",
        description: "记录协议、阈值或 artifact 争议并重新评测",
        status: "L2 评测结果已驳回，待修订口径"
      },
      nextGate: "完成逐 token 复核与对照实验；只有具备人工实验 artifact 才能升级至 L3。"
    };
  }

  if (gate.level === "L3") {
    return {
      level: gate.level,
      accepted: {
        label: "确认实验支持的根因",
        description: "采纳工程师已复核的对照实验 artifact",
        status: "L3 根因已由人工实验确认"
      },
      rejected: {
        label: "驳回根因确认",
        description: "保留 L2 现象并补充对照实验",
        status: "根因确认已驳回，退回 L2 复核"
      },
      nextGate: "由责任团队评审改模方案，并以独立回归结果验证收益。"
    };
  }

  return {
    level: gate.level,
    accepted: {
      label: "采纳 L2 评测现象",
      description: "确认指标告警与复核计划，不视为根因",
      status: "L2 评测现象已采纳，待对照验证"
    },
    rejected: {
      label: "驳回评测现象或口径",
      description: "记录判断冲突并修订证据或协议",
      status: "L2 评测结果已驳回，待补证据"
    },
    nextGate: "完成责任人复核与对照实验；导入器和 LLM 不得自动升级到 L3。"
  };
}

export function createDecisionPackage(caseItem, analysis, input, generatedAt = new Date().toISOString()) {
  if (!caseItem?.id || !analysis || analysis.caseId !== caseItem.id) {
    throw new DecisionError(
      "STALE_ANALYSIS",
      "当前分析结果与案例不一致，请重新运行证据分析。"
    );
  }

  const decision = normalize(input?.decision);
  if (!['accepted', 'rejected'].includes(decision)) {
    throw new DecisionError("DECISION_REQUIRED", "请选择采纳或驳回 AI 建议。 ");
  }

  const hypothesisTitle = String(input?.hypothesisTitle ?? "").trim();
  const selectedHypothesis = analysis.hypotheses?.find(
    (hypothesis) => hypothesis.title === hypothesisTitle
  );
  if (!selectedHypothesis) {
    throw new DecisionError("HYPOTHESIS_REQUIRED", "请选择本次需要确认的候选原因。 ");
  }

  const reason = String(input?.reason ?? "").trim();
  if (reason.length < 4) {
    throw new DecisionError(
      "DECISION_REASON_REQUIRED",
      "请填写具体决策依据，便于审计判断并沉淀评测数据。"
    );
  }

  const selectedTaskIds = [...new Set(input?.taskIds ?? [])];
  if (selectedTaskIds.length === 0) {
    throw new DecisionError("TASK_REQUIRED", "请至少选择一个后续任务，避免分析停留在报告。 ");
  }

  const taskById = new Map((caseItem.tasks ?? []).map((task) => [task.id, task]));
  const hasUnknownTask = selectedTaskIds.some((taskId) => !taskById.has(taskId));
  if (hasUnknownTask) {
    throw new DecisionError("INVALID_TASK", "任务选择已失效，请刷新案例后重试。 ");
  }

  const evidenceRefs = (selectedHypothesis.evidence ?? [])
    .map((evidence) => evidence?.id)
    .filter(Boolean);
  if (evidenceRefs.length === 0) {
    throw new DecisionError("INCOMPLETE_EVIDENCE", "该候选原因没有有效证据引用，不能生成任务包。 ");
  }

  const tasks = selectedTaskIds.map((taskId) => taskById.get(taskId));
  const compactTimestamp = String(generatedAt).replace(/[-:.TZ]/g, "").slice(0, 14) || "DRAFT";
  const decisionPolicy = getDecisionPolicy(caseItem);
  const decisionConfig = decisionPolicy[decision];
  const gateLevel = caseItem.evidenceGate.level;
  const compactEvaluation = caseItem.evidenceGate.evaluation
    ? Object.fromEntries(Object.entries(caseItem.evidenceGate.evaluation).filter(([key]) => !["groundTruth", "predictions"].includes(key)))
    : null;
  const rootCauseConfirmed = gateLevel === "L3" &&
    caseItem.evidenceGate.rootCauseConfirmation?.confirmed === true &&
    decision === "accepted";
  const reviewLabels = new Set(["gt_valid", "gt_disputed", "threshold_related", "media_required", "undetermined"]);
  const targetReviews = [...(input?.targetReviews ?? [])];
  const evaluation = caseItem.evidenceGate.evaluation;
  const validMatches = new Set((evaluation?.matches ?? []).map((item) => `${item.groundTruthToken}|${item.predictionId}`));
  const validFalseNegatives = new Set(evaluation?.falseNegativeTokens ?? []);
  const validFalsePositives = new Set(evaluation?.falsePositiveIds ?? []);
  const reviewKeys = new Set();
  const sanitizedTargetReviews = targetReviews.map((review) => {
    const status = String(review?.status ?? "").toUpperCase();
    const groundTruthToken = review?.groundTruthToken ? String(review.groundTruthToken) : null;
    const predictionId = review?.predictionId ? String(review.predictionId) : null;
    const reviewLabel = String(review?.reviewLabel ?? "");
    const key = `${status}:${groundTruthToken ?? "—"}:${predictionId ?? "—"}`;
    const validTarget = status === "TP"
      ? validMatches.has(`${groundTruthToken}|${predictionId}`)
      : status === "FN"
        ? Boolean(groundTruthToken && !predictionId && validFalseNegatives.has(groundTruthToken))
        : status === "FP"
          ? Boolean(predictionId && !groundTruthToken && validFalsePositives.has(predictionId))
          : false;

    if (!validTarget || !reviewLabels.has(reviewLabel) || reviewKeys.has(key)) {
      throw new DecisionError(
        "INVALID_TARGET_REVIEW",
        "目标复核标记与当前 TP/FN/FP 评测明细不一致，请刷新后重试。"
      );
    }
    reviewKeys.add(key);
    return { status, groundTruthToken, predictionId, reviewLabel };
  });

  return {
    schemaVersion: "1.1",
    packageId: `AIP-${caseItem.id}-${compactTimestamp}`,
    generatedAt,
    source: "AutoInsight AI prototype",
    case: {
      id: caseItem.id,
      severity: caseItem.severity,
      eventType: caseItem.eventType,
      caseType: caseItem.caseType,
      modelVersion: caseItem.modelVersion,
      datasetVersion: caseItem.datasetVersion,
      scenarioTaxonomy: caseItem.scenarioTaxonomy,
      evidenceGate: {
        level: caseItem.evidenceGate.level,
        inputs: caseItem.evidenceGate.inputs,
        disclosure: caseItem.evidenceGate.disclosure,
        lineage: caseItem.evidenceGate.lineage,
        evaluation: compactEvaluation,
        rootCauseConfirmation: caseItem.evidenceGate.rootCauseConfirmation ?? null
      }
    },
    engineerDecision: {
      type: decision,
      label: decisionConfig.label,
      status: decisionConfig.status,
      hypothesisTitle,
      reason
    },
    evidenceRefs,
    targetReviews: sanitizedTargetReviews,
    tasks,
    handoff: {
      owners: [...new Set(tasks.map((task) => task.owner))],
      externalSubmission: false,
      nextGate: decisionPolicy.nextGate
    },
    traceability: {
      analysisEngine: analysis.engine?.mode ?? "local",
      analysisModel: analysis.engine?.model ?? null,
      analysisTransport: analysis.engine?.transport ?? null,
      evidenceCount: analysis.evidence?.length ?? 0,
      reviewedTargetCount: sanitizedTargetReviews.length,
      humanDecisionRecorded: true,
      sceneCandidateAccepted: gateLevel === "L0" ? decision === "accepted" : null,
      modelOutputAcceptedForEvaluation: gateLevel === "L1" ? decision === "accepted" : null,
      evaluationFindingAccepted: ["L2", "L3"].includes(gateLevel) ? decision === "accepted" : null,
      rootCauseConfirmed,
      modelEffectClaimAllowed: rootCauseConfirmed,
      evidenceGateLevel: caseItem.evidenceGate.level,
      evidenceDisclosure: caseItem.evidenceGate.disclosure.type
    }
  };
}
