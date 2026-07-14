const statusOrder = new Map([["FN", 0], ["FP", 1], ["TP", 2]]);

export const targetReviewLabels = Object.freeze({
  unreviewed: "未判断",
  gt_valid: "标注 / 对应关系有效",
  gt_disputed: "标注 / 对应关系争议",
  threshold_related: "需做阈值复算",
  media_required: "当前视角不足",
  undetermined: "证据冲突，暂无法判断"
});

const targetReviewLabelsByStatus = Object.freeze({
  FN: Object.freeze({
    ...targetReviewLabels,
    gt_valid: "GT 位置 / 类别有效",
    gt_disputed: "GT 标注疑似有误"
  }),
  FP: Object.freeze({
    ...targetReviewLabels,
    gt_valid: "疑似漏标 / 存在真实目标",
    gt_disputed: "确认误检 / 无对应目标",
    threshold_related: "需做 score / NMS 复算"
  }),
  TP: Object.freeze({
    ...targetReviewLabels,
    gt_valid: "GT / PRED 对应有效",
    gt_disputed: "匹配关系或标注有争议"
  })
});

export function getTargetReviewLabels(status) {
  return targetReviewLabelsByStatus[String(status).toUpperCase()] ?? targetReviewLabels;
}

function distance2d(translation, origin) {
  if (!Array.isArray(translation) || !Array.isArray(origin)) return null;
  const x = Number(translation[0]) - Number(origin[0]);
  const y = Number(translation[1]) - Number(origin[1]);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return Number(Math.hypot(x, y).toFixed(2));
}

export function buildTargetReviewRows(caseItem) {
  const evaluation = caseItem?.evidenceGate?.evaluation;
  if (
    evaluation?.kind !== "detection_slice" ||
    !Array.isArray(evaluation.groundTruth) ||
    !Array.isArray(evaluation.predictions) ||
    !Array.isArray(evaluation.matches) ||
    !Array.isArray(evaluation.falseNegativeTokens) ||
    !Array.isArray(evaluation.falsePositiveIds)
  ) {
    return [];
  }

  const groundTruthByToken = new Map(evaluation.groundTruth.map((item) => [item.token, item]));
  const predictionById = new Map(evaluation.predictions.map((item) => [item.id, item]));
  const visualEvidenceByKey = new Map(
    (caseItem?.targetVisualEvidence?.rows ?? []).map((item) => [item.key, item])
  );
  const egoTranslation = evaluation.filterPolicy?.egoTranslation;
  const toRow = ({ status, groundTruthToken = null, predictionId = null, matchDistanceMeters = null }) => {
    const groundTruth = groundTruthToken ? groundTruthByToken.get(groundTruthToken) : null;
    const prediction = predictionId ? predictionById.get(predictionId) : null;
    const key = `${status}:${groundTruthToken ?? "—"}:${predictionId ?? "—"}`;
    const visualEvidence = visualEvidenceByKey.get(key) ?? null;
    return {
      key,
      status,
      groundTruthToken,
      predictionId,
      displayId: groundTruthToken ?? predictionId,
      detectionName: groundTruth?.detectionName ?? prediction?.detectionName ?? evaluation.detectionName,
      egoDistanceMeters: groundTruth?.egoDistanceMeters ?? distance2d(prediction?.translation, egoTranslation),
      predictionScore: Number.isFinite(prediction?.score) ? prediction.score : null,
      matchDistanceMeters,
      visibilityToken: groundTruth?.visibilityToken ?? null,
      numLidarPoints: Number.isInteger(groundTruth?.numLidarPoints) ? groundTruth.numLidarPoints : null,
      numRadarPoints: Number.isInteger(groundTruth?.numRadarPoints) ? groundTruth.numRadarPoints : null,
      visualOverlayAvailable: visualEvidence?.reviewability === "linked_camera_projection",
      visualEvidence
    };
  };

  const rows = [
    ...evaluation.matches.map((match) => toRow({
      status: "TP",
      groundTruthToken: match.groundTruthToken,
      predictionId: match.predictionId,
      matchDistanceMeters: match.centerDistanceMeters
    })),
    ...evaluation.falseNegativeTokens.map((groundTruthToken) => toRow({ status: "FN", groundTruthToken })),
    ...evaluation.falsePositiveIds.map((predictionId) => toRow({ status: "FP", predictionId }))
  ];

  return rows.sort((left, right) =>
    (statusOrder.get(left.status) ?? 9) - (statusOrder.get(right.status) ?? 9) ||
    String(left.displayId).localeCompare(String(right.displayId))
  );
}

export function buildSceneAssets(cases) {
  return (cases ?? []).map((caseItem) => ({
    id: caseItem.id,
    title: caseItem.title,
    level: caseItem.evidenceGate?.level ?? "—",
    sourceType: caseItem.evidenceGate?.disclosure?.type ?? "unknown",
    sourceLabel: caseItem.provenance?.dataset ?? caseItem.datasetVersion,
    abstractionLevel: caseItem.scenarioTaxonomy?.abstractionLevel ?? "未声明",
    scenery: caseItem.scenarioTaxonomy?.scenery ?? "未声明",
    environmentalConditions: caseItem.scenarioTaxonomy?.environmentalConditions ?? "未声明",
    triggerEvent: caseItem.scenarioTaxonomy?.triggerEvent ?? "未声明",
    evidenceMaturity: caseItem.scenarioTaxonomy?.evidenceMaturity ?? "未声明",
    tags: caseItem.tags ?? []
  }));
}

export function buildDatasetAssets(cases) {
  const list = cases ?? [];
  const hasNuScenes = list.some((item) => item.provenance?.dataset?.includes("nuScenes"));
  const hasOfficialPrediction = list.some((item) => item.evidenceGate?.disclosure?.type === "official_baseline_prediction");
  const hasFixture = list.some((item) => item.evidenceGate?.disclosure?.type === "simulated_prediction");
  const syntheticCount = list.filter((item) => !item.provenance).length;

  return [
    {
      id: "NUSCENES-V1.0-MINI",
      name: "nuScenes v1.0-mini",
      kind: "真实多传感器数据",
      status: hasNuScenes ? "READY" : "NOT LOADED",
      tone: hasNuScenes ? "ready" : "missing",
      scope: "10 scenes · 404 samples · 12 sensors",
      use: "场景语义、GT 与六路相机证据",
      boundary: "遵守 Dataset Terms；原始数据不进入 Git"
    },
    {
      id: "NUSCENES-POINTPILLARS-VAL",
      name: "PointPillars val prediction",
      kind: "官方 baseline prediction artifact",
      status: hasOfficialPrediction ? "READY · LIMITED" : "NOT LOADED",
      tone: hasOfficialPrediction ? "limited" : "missing",
      scope: "6,019 sample keys · 3,009,500 predictions",
      use: "真实 L2 单帧检测评测与 TP/FN/FP 复核",
      boundary: "精确 checkpoint/config 未随 artifact 公开"
    },
    {
      id: "AUTOINSIGHT-EVAL-FIXTURE",
      name: "Detection contract fixture",
      kind: "模拟 prediction 契约夹具",
      status: hasFixture ? "READY · SIMULATED" : "NOT LOADED",
      tone: hasFixture ? "simulated" : "missing",
      scope: "确定性生成 · 可重复重算",
      use: "验证 GT/PRED/filter/match/metric 契约",
      boundary: "不能代表真实模型性能"
    },
    {
      id: "AUTOINSIGHT-DEMO-2026.07",
      name: "AutoInsight demo case set",
      kind: "脱敏合成演示",
      status: syntheticCount > 0 ? "READY" : "EMPTY",
      tone: syntheticCount > 0 ? "ready" : "missing",
      scope: `${syntheticCount} cases · tracking / detection`,
      use: "无开放数据时演示完整 Human Gate",
      boundary: "只证明产品流程，不代表道路实采"
    }
  ];
}
