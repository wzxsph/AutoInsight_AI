export class EvaluationContractError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "EvaluationContractError";
    this.code = code;
  }
}

const gateInputKeys = ["groundTruth", "prediction", "matchPolicy", "metric"];
const allowedInputStatuses = new Set(["ready", "missing", "not_applicable"]);
const allowedDisclosureTypes = new Set([
  "open_data_only",
  "simulated_prediction",
  "official_baseline_prediction",
  "desensitized_synthetic"
]);

function finiteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function maturityLevel(value) {
  const match = String(value ?? "").trim().match(/^L([0-3])\b/);
  return match ? `L${match[1]}` : null;
}

function compareMetric(value, operator, threshold) {
  if (operator === "<") return value < threshold;
  if (operator === "<=") return value <= threshold;
  if (operator === ">") return value > threshold;
  if (operator === ">=") return value >= threshold;
  return false;
}

function hasModelReference(value) {
  if (typeof value === "string") return value.trim().length > 0;
  return Boolean(
    value &&
    typeof value === "object" &&
    String(value.family ?? "").trim() &&
    String(value.checkpointStatus ?? "").trim()
  );
}

export function validateEvidenceGate(caseItem) {
  const gate = caseItem?.evidenceGate;
  if (!gate || !gate.level || !gate.inputs || !gate.disclosure) {
    throw new EvaluationContractError(
      "INVALID_EVIDENCE_GATE",
      "案例缺少模型评测证据门禁，无法区分场景事实与模型结论。"
    );
  }

  const taxonomyLevel = maturityLevel(caseItem.scenarioTaxonomy?.evidenceMaturity);
  if (!taxonomyLevel || gate.level !== taxonomyLevel) {
    throw new EvaluationContractError(
      "EVIDENCE_LEVEL_MISMATCH",
      "证据门禁等级与场景分类中的证据成熟度不一致。"
    );
  }

  for (const key of gateInputKeys) {
    const input = gate.inputs[key];
    if (!input || !allowedInputStatuses.has(input.status) || !String(input.label ?? "").trim() || !String(input.detail ?? "").trim()) {
      throw new EvaluationContractError(
        "INVALID_EVIDENCE_GATE",
        `证据门禁输入 ${key} 缺少状态、名称或可追溯说明。`
      );
    }
  }

  if (!String(gate.disclosure.badge ?? "").trim() || !String(gate.disclosure.text ?? "").trim()) {
    throw new EvaluationContractError(
      "INVALID_EVIDENCE_DISCLOSURE",
      "证据来源缺少面向用户的披露说明。"
    );
  }
  if (!allowedDisclosureTypes.has(gate.disclosure.type)) {
    throw new EvaluationContractError(
      "INVALID_EVIDENCE_DISCLOSURE",
      "证据来源类型不在允许列表中，不能绕过真实、模拟与开放数据边界。"
    );
  }

  if (gate.disclosure.type === "simulated_prediction") {
    const disclosureText = `${gate.disclosure.badge} ${gate.disclosure.text}`;
    if (!/(模拟|fixture|沙盒)/i.test(disclosureText) || !/(不代表|不能代表|不可用于)/.test(disclosureText)) {
      throw new EvaluationContractError(
        "SIMULATION_DISCLOSURE_REQUIRED",
        "模拟 prediction 必须明确披露其用途，并声明不代表真实模型性能。"
      );
    }
  }
  if (gate.disclosure.type === "desensitized_synthetic") {
    const disclosureText = `${gate.disclosure.badge} ${gate.disclosure.text}`;
    if (!/(合成|synthetic)/i.test(disclosureText) || !/(不代表|不能代表|不可用于)/.test(disclosureText)) {
      throw new EvaluationContractError(
        "SYNTHETIC_DISCLOSURE_REQUIRED",
        "脱敏合成案例必须声明合成来源及不代表量产性能的边界。"
      );
    }
  }

  if (
    !String(gate.lineage?.groundTruth?.artifactId ?? "").trim() ||
    !String(gate.lineage?.groundTruth?.sourceType ?? "").trim() ||
    !String(gate.lineage?.groundTruth?.datasetVersion ?? "").trim()
  ) {
    throw new EvaluationContractError(
      "GROUND_TRUTH_LINEAGE_REQUIRED",
      "Ground truth 缺少 artifact ID、来源类型或数据集版本。"
    );
  }

  const ready = (key) => gate.inputs[key].status === "ready";
  if (!ready("groundTruth")) {
    throw new EvaluationContractError(
      "GROUND_TRUTH_REQUIRED",
      "当前产品流程至少需要可追溯的 ground truth 才能进入场景分析。"
    );
  }

  if (gate.level === "L0") {
    if (
      gate.disclosure.type !== "open_data_only" ||
      ready("prediction") ||
      ready("matchPolicy") ||
      ready("metric") ||
      gate.evaluation ||
      gate.lineage.prediction ||
      gate.lineage.protocol
    ) {
      throw new EvaluationContractError(
        "L0_GATE_OVERSTATED",
        "L0 场景候选不得携带已就绪的模型指标或异常判定。"
      );
    }
    return gate;
  }

  if (!ready("prediction")) {
    throw new EvaluationContractError(
      "PREDICTION_REQUIRED",
      `${gate.level} 证据门禁要求指定模型版本和逐帧 prediction。`
    );
  }


  if (
    !String(gate.lineage?.prediction?.artifactId ?? "").trim() ||
    !String(gate.lineage?.prediction?.sourceType ?? "").trim() ||
    !String(gate.lineage?.prediction?.claimScope ?? "").trim()
  ) {
    throw new EvaluationContractError(
      "PREDICTION_LINEAGE_REQUIRED",
      "Prediction 缺少 artifact ID、来源类型、model reference 或结论范围。"
    );
  }

  if (
    gate.disclosure.type === "simulated_prediction" &&
    (
      gate.lineage.prediction.sourceType !== "simulated_fixture" ||
      gate.lineage.prediction.claimScope !== "pipeline_validation_only" ||
      gate.lineage.prediction.modelRef !== null ||
      !String(gate.lineage.prediction.producerRef ?? "").trim()
    )
  ) {
    throw new EvaluationContractError(
      "INVALID_SIMULATION_LINEAGE",
      "模拟 prediction 必须标记为 simulated_fixture，且结论范围只能是 pipeline_validation_only。"
    );
  }
  if (
    gate.disclosure.type === "official_baseline_prediction" &&
    (
      gate.lineage.prediction.sourceType !== "official_baseline_prediction" ||
      gate.lineage.prediction.claimScope !== "single_sample_product_gate" ||
      !hasModelReference(gate.lineage.prediction.modelRef)
    )
  ) {
    throw new EvaluationContractError(
      "INVALID_BASELINE_LINEAGE",
      "官方 baseline prediction 的来源、model reference 与单帧结论范围必须一致。"
    );
  }
  if (
    gate.disclosure.type === "desensitized_synthetic" &&
    (
      gate.lineage.prediction.sourceType !== "desensitized_synthetic" ||
      gate.lineage.prediction.claimScope !== "prototype_demonstration_only"
    )
  ) {
    throw new EvaluationContractError(
      "INVALID_SYNTHETIC_LINEAGE",
      "脱敏合成 prediction 只能用于原型演示，不能伪装成真实模型 artifact。"
    );
  }
  if (gate.disclosure.type === "official_baseline_prediction") {
    const disclosureText = `${gate.disclosure.badge} ${gate.disclosure.text}`;
    if (
      !/(官方|official).*(baseline|基线)|(?:baseline|基线).*(官方|official)/i.test(disclosureText) ||
      !/(checkpoint|检查点|权重).*(未知|未提供|未公开)|(?:未知|未提供|未公开).*(checkpoint|检查点|权重)/i.test(disclosureText) ||
      !/(单帧|切片).*(不代表|不能代表|不可用于)|(?:不代表|不能代表|不可用于).*(单帧|切片)/.test(disclosureText)
    ) {
      throw new EvaluationContractError(
        "BASELINE_DISCLOSURE_REQUIRED",
        "官方 baseline prediction 必须披露来源、checkpoint 缺口和单帧结论边界。"
      );
    }
  }
  if (
    gate.disclosure.type !== "simulated_prediction" &&
    !hasModelReference(gate.lineage.prediction.modelRef)
  ) {
    throw new EvaluationContractError(
      "MODEL_REFERENCE_REQUIRED",
      "非 fixture prediction 必须声明可追溯的 model reference。"
    );
  }

  if (gate.level === "L1") {
    if (ready("matchPolicy") || ready("metric") || gate.evaluation || gate.lineage.protocol) {
      throw new EvaluationContractError(
        "L1_GATE_OVERSTATED",
        "L1 只表示 prediction 已对齐；已就绪的评测口径或指标必须进入 L2 并接受重算。"
      );
    }
    return gate;
  }

  if (
    !String(gate.lineage?.protocol?.artifactId ?? "").trim() ||
    !String(gate.lineage?.protocol?.owner ?? "").trim() ||
    !String(gate.lineage?.protocol?.version ?? "").trim()
  ) {
    throw new EvaluationContractError(
      "PROTOCOL_LINEAGE_REQUIRED",
      "匹配与指标协议缺少 artifact ID、责任人或版本。"
    );
  }

  if (!ready("matchPolicy") || !ready("metric") || !gate.evaluation) {
    throw new EvaluationContractError(
      "EVALUATION_REQUIRED",
      `${gate.level} 证据门禁要求匹配口径、阈值和可复现指标。`
    );
  }

  const evaluation = gate.evaluation;
  if (
    !String(evaluation.kind ?? "").trim() ||
    !String(evaluation.metricName ?? "").trim() ||
    !String(evaluation.metricUnit ?? "").trim() ||
    !finiteNumber(evaluation.metricValue) ||
    !finiteNumber(evaluation.alertThreshold) ||
    !["<", "<=", ">", ">="].includes(evaluation.alertOperator) ||
    typeof evaluation.alertTriggered !== "boolean"
  ) {
    throw new EvaluationContractError(
      "INVALID_EVALUATION_METRIC",
      "L2/L3 评测结果缺少有效的指标名称、数值、单位、门槛或门禁状态。"
    );
  }

  if (evaluation.alertTriggered !== compareMetric(evaluation.metricValue, evaluation.alertOperator, evaluation.alertThreshold)) {
    throw new EvaluationContractError(
      "INVALID_ALERT_RESULT",
      "指标门禁状态必须由 metric value、operator 和 threshold 确定性计算。"
    );
  }
  if (["L2", "L3"].includes(gate.level) && !evaluation.alertTriggered) {
    throw new EvaluationContractError(
      "L2_ALERT_REQUIRED",
      "L2/L3 必须继承由确定性指标规则实际触发的 L2 评测现象；未触发时最多进入 L1。"
    );
  }
  if (
    gate.level === "L3" &&
    (
      gate.rootCauseConfirmation?.confirmed !== true ||
      !String(gate.rootCauseConfirmation?.reviewerRole ?? "").trim() ||
      !String(gate.rootCauseConfirmation?.experimentArtifactId ?? "").trim()
    )
  ) {
    throw new EvaluationContractError(
      "L3_HUMAN_CONFIRMATION_REQUIRED",
      "L3 只能由工程师基于对照实验 artifact 显式确认，导入器与 LLM 不得自动升级。"
    );
  }
  if (gate.level === "L3") {
    throw new EvaluationContractError(
      "L3_ARTIFACT_VERIFIER_REQUIRED",
      "公开原型尚未接入对照实验 artifact 校验器；即使提供人工字段也只能保留在 L2，不能生成 L3 结论。"
    );
  }

  if (evaluation.kind === "detection_slice") {
    const recallIsValid = finiteNumber(evaluation.recall) && evaluation.recall >= 0 && evaluation.recall <= 1;
    const precisionIsValid = evaluation.predictionCount === 0
      ? evaluation.precision === null
      : finiteNumber(evaluation.precision) && evaluation.precision >= 0 && evaluation.precision <= 1;
    if (
      !recallIsValid ||
      !precisionIsValid ||
      !finiteNumber(evaluation.matchThresholdMeters) ||
      evaluation.matchThresholdMeters <= 0 ||
      !Number.isInteger(evaluation.groundTruthCount) ||
      !Number.isInteger(evaluation.predictionCount) ||
      !Number.isInteger(evaluation.matchedCount) ||
      !Number.isInteger(evaluation.falseNegativeCount) ||
      !Number.isInteger(evaluation.falsePositiveCount)
    ) {
      throw new EvaluationContractError(
        "INVALID_DETECTION_DIAGNOSTICS",
        "检测评测切片缺少有效的匹配阈值、TP/FN/FP 计数、召回率或精确率。"
      );
    }
    if (
      evaluation.filterPolicy?.pointFilter !== "num_lidar_pts + num_radar_pts > 0" ||
      !finiteNumber(evaluation.filterPolicy?.classRangeMeters) ||
      evaluation.filterPolicy.classRangeMeters <= 0 ||
      evaluation.filterPolicy?.coordinateFrame !== "global_with_ego_range_filter" ||
      !Array.isArray(evaluation.filterPolicy?.egoTranslation) ||
      evaluation.filterPolicy.egoTranslation.length < 2 ||
      !evaluation.filterPolicy.egoTranslation.slice(0, 2).every(finiteNumber) ||
      !String(evaluation.filterPolicy?.categoryMapping ?? "").trim()
    ) {
      throw new EvaluationContractError(
        "GROUND_TRUTH_FILTER_REQUIRED",
        "真实 baseline 切片必须记录 GT 点数、类别映射、类别距离和坐标系过滤口径。"
      );
    }
    if (
      evaluation.matchedCount + evaluation.falseNegativeCount !== evaluation.groundTruthCount ||
      evaluation.matchedCount + evaluation.falsePositiveCount !== evaluation.predictionCount
    ) {
      throw new EvaluationContractError(
        "INCONSISTENT_EVALUATION_COUNTS",
        "评测 TP/FN/FP 计数与 GT、prediction 总数不一致。"
      );
    }

    const recomputed = evaluateDetectionSlice({
      groundTruth: evaluation.groundTruth,
      predictions: evaluation.predictions,
      sampleToken: evaluation.sampleToken,
      detectionName: evaluation.detectionName,
      scoreThreshold: evaluation.scoreThreshold,
      matchThresholdMeters: evaluation.matchThresholdMeters,
      filterPolicy: evaluation.filterPolicy
    });
    const expectedValues = {
      rawGroundTruthCount: recomputed.rawGroundTruthCount,
      rawPredictionCount: recomputed.rawPredictionCount,
      groundTruthCount: recomputed.groundTruthCount,
      predictionCount: recomputed.predictionCount,
      matchedCount: recomputed.matchedCount,
      falseNegativeCount: recomputed.falseNegativeCount,
      falsePositiveCount: recomputed.falsePositiveCount,
      recall: recomputed.recall,
      precision: recomputed.precision,
      meanTranslationErrorMeters: recomputed.meanTranslationErrorMeters
    };
    const hasMismatch = Object.entries(expectedValues).some(([key, value]) => evaluation[key] !== value);
    if (hasMismatch || evaluation.metricValue !== recomputed.recall) {
      throw new EvaluationContractError(
        "EVALUATION_RECOMPUTE_MISMATCH",
        "输入中的评测结论与原始 GT/prediction 重新计算结果不一致。"
      );
    }
  }

  return gate;
}

export function centerDistance2d(left, right) {
  const leftTranslation = left?.translation;
  const rightTranslation = right?.translation;
  if (
    !Array.isArray(leftTranslation) ||
    !Array.isArray(rightTranslation) ||
    leftTranslation.length < 2 ||
    rightTranslation.length < 2 ||
    !leftTranslation.slice(0, 2).every(finiteNumber) ||
    !rightTranslation.slice(0, 2).every(finiteNumber)
  ) {
    throw new EvaluationContractError(
      "INVALID_BOX_TRANSLATION",
      "GT 与 prediction 必须包含全局坐标系下的二维中心坐标。"
    );
  }
  return Math.hypot(leftTranslation[0] - rightTranslation[0], leftTranslation[1] - rightTranslation[1]);
}

export function validateNuScenesPredictionArtifact(artifact, expectedSampleToken) {
  const originKind = artifact?.origin?.kind;
  const isFixture = originKind === "public_synthetic_fixture";
  const isOfficialBaseline = originKind === "official_baseline_prediction";
  if (
    artifact?.schemaVersion !== "autoinsight.prediction-artifact.v1" ||
    !String(artifact.artifactId ?? "").trim() ||
    (!isFixture && !isOfficialBaseline) ||
    !String(artifact.producer?.name ?? "").trim()
  ) {
    throw new EvaluationContractError(
      "INVALID_PREDICTION_ORIGIN",
      "Prediction artifact 的 schema、来源、producer 或声明范围无效。"
    );
  }

  if (
    isFixture &&
    (
      artifact.origin?.isRealModelOutput !== false ||
      artifact.origin?.usesGroundTruth !== true ||
      artifact.origin?.claimScope !== "pipeline_validation_only" ||
      artifact.origin?.notForBenchmark !== true ||
      artifact.modelRef !== null ||
      !String(artifact.producer?.version ?? "").trim()
    )
  ) {
    throw new EvaluationContractError(
      "INVALID_PREDICTION_ORIGIN",
      "模拟 prediction artifact 必须声明 GT 派生、无模型引用且仅用于流程验证。"
    );
  }

  if (
    isOfficialBaseline &&
    (
      artifact.origin?.isRealModelOutput !== true ||
      artifact.origin?.usesGroundTruth !== false ||
      artifact.origin?.claimScope !== "single_sample_product_gate" ||
      artifact.origin?.notForBenchmark !== true ||
      !hasModelReference(artifact.modelRef) ||
      !String(artifact.sourceArtifact?.url ?? "").startsWith("https://www.nuscenes.org/data/") ||
      !String(artifact.sourceArtifact?.archiveSha256 ?? "").match(/^[a-f0-9]{64}$/) ||
      !String(artifact.sourceArtifact?.member ?? "").trim() ||
      !String(artifact.sourceArtifact?.memberCrc32 ?? "").match(/^[a-f0-9]{8}$/i) ||
      !String(artifact.sourceArtifact?.memberSha256 ?? "").match(/^[a-f0-9]{64}$/)
    )
  ) {
    throw new EvaluationContractError(
      "INVALID_PREDICTION_ORIGIN",
      "官方 baseline artifact 必须声明真实模型输出、来源归档完整性、model family 与 checkpoint 状态。"
    );
  }
  if (
    artifact.datasetRef?.sampleToken !== expectedSampleToken ||
    artifact.predictionPayload?.format !== "nuscenes-detection-results-v1" ||
    artifact.predictionPayload?.coordinateFrame !== "global" ||
    artifact.evaluationProtocol?.sampleToken !== expectedSampleToken ||
    !String(artifact.integrity?.groundTruthSliceSha256 ?? "").match(/^[a-f0-9]{64}$/) ||
    !String(artifact.integrity?.protocolSha256 ?? "").match(/^[a-f0-9]{64}$/) ||
    (isOfficialBaseline && !String(artifact.integrity?.predictionSliceSha256 ?? "").match(/^[a-f0-9]{64}$/))
  ) {
    throw new EvaluationContractError(
      "PREDICTION_SCOPE_MISMATCH",
      "Prediction artifact 的数据集、sample、坐标系或完整性引用不匹配。"
    );
  }

  const results = artifact.predictionPayload.results?.[expectedSampleToken];
  if (!Array.isArray(results)) {
    throw new EvaluationContractError(
      "INVALID_PREDICTION_PAYLOAD",
      "Prediction artifact 缺少目标 sample 的 results 数组。"
    );
  }

  const ids = new Set();
  const finiteArray = (value, length, positive = false) =>
    Array.isArray(value) &&
    value.length === length &&
    value.every((item) => finiteNumber(item) && (!positive || item > 0));

  for (const [index, row] of results.entries()) {
    const id = isFixture
      ? String(row.fixture_id ?? "").trim()
      : String(row.prediction_id ?? `source-row-${index}`).trim();
    if (
      !id ||
      ids.has(id) ||
      row.sample_token !== expectedSampleToken ||
      !finiteArray(row.translation, 3) ||
      !finiteArray(row.size, 3, true) ||
      !finiteArray(row.rotation, 4) ||
      !finiteArray(row.velocity, 2) ||
      !String(row.detection_name ?? "").trim() ||
      !finiteNumber(row.detection_score) ||
      row.detection_score < 0 ||
      row.detection_score > 1 ||
      typeof row.attribute_name !== "string"
    ) {
      throw new EvaluationContractError(
        "INVALID_PREDICTION_PAYLOAD",
        "Prediction record 缺少唯一 ID、官方字段或有效数值。"
      );
    }
    ids.add(id);
  }

  return results;
}

export function evaluateDetectionSlice({
  groundTruth,
  predictions,
  sampleToken,
  detectionName,
  scoreThreshold,
  matchThresholdMeters,
  filterPolicy = null
}) {
  if (!Array.isArray(groundTruth) || !Array.isArray(predictions) || !String(detectionName ?? "").trim()) {
    throw new EvaluationContractError(
      "INVALID_EVALUATION_INPUT",
      "评测切片必须包含 GT、prediction 和目标类别。"
    );
  }
  if (!String(sampleToken ?? "").trim()) {
    throw new EvaluationContractError("SAMPLE_TOKEN_REQUIRED", "检测评测切片必须声明唯一 sample token。");
  }
  if (!finiteNumber(scoreThreshold) || scoreThreshold < 0 || scoreThreshold > 1) {
    throw new EvaluationContractError("INVALID_SCORE_THRESHOLD", "检测分数阈值必须在 0 到 1 之间。");
  }
  if (!finiteNumber(matchThresholdMeters) || matchThresholdMeters <= 0) {
    throw new EvaluationContractError("INVALID_MATCH_THRESHOLD", "中心距离匹配阈值必须大于 0 米。");
  }

  const groundTruthTokens = groundTruth.map((item) => String(item?.token ?? "").trim());
  const predictionIds = predictions.map((item) => String(item?.id ?? "").trim());
  if (
    groundTruthTokens.some((token) => !token) ||
    new Set(groundTruthTokens).size !== groundTruthTokens.length ||
    predictionIds.some((id) => !id) ||
    new Set(predictionIds).size !== predictionIds.length
  ) {
    throw new EvaluationContractError(
      "DUPLICATE_OR_MISSING_RECORD_ID",
      "GT token 与 prediction ID 必须存在且在评测切片内唯一。"
    );
  }

  for (const item of groundTruth) {
    if (item.sampleToken !== sampleToken || !String(item.detectionName ?? "").trim()) {
      throw new EvaluationContractError("INVALID_GROUND_TRUTH_RECORD", "GT 的 sample token 或 detection class 无效。");
    }
    centerDistance2d(item, item);
  }
  for (const item of predictions) {
    if (
      item.sampleToken !== sampleToken ||
      !String(item.detectionName ?? "").trim() ||
      !finiteNumber(item.score) ||
      item.score < 0 ||
      item.score > 1
    ) {
      throw new EvaluationContractError("INVALID_PREDICTION_RECORD", "Prediction 的 sample token、类别或分数无效。");
    }
    centerDistance2d(item, item);
  }

  if (filterPolicy) {
    if (
      filterPolicy.pointFilter !== "num_lidar_pts + num_radar_pts > 0" ||
      !finiteNumber(filterPolicy.classRangeMeters) ||
      filterPolicy.classRangeMeters <= 0 ||
      filterPolicy.coordinateFrame !== "global_with_ego_range_filter" ||
      !Array.isArray(filterPolicy.egoTranslation) ||
      filterPolicy.egoTranslation.length < 2 ||
      !filterPolicy.egoTranslation.slice(0, 2).every(finiteNumber)
    ) {
      throw new EvaluationContractError(
        "INVALID_FILTER_POLICY",
        "评测过滤协议必须包含点数规则、类别距离、全局坐标系和自车位置。"
      );
    }
    for (const item of groundTruth) {
      if (!Number.isInteger(item.numLidarPoints) || !Number.isInteger(item.numRadarPoints)) {
        throw new EvaluationContractError(
          "GROUND_TRUTH_POINT_COUNT_REQUIRED",
          "启用 nuScenes 过滤协议时，每个原始 GT 必须携带 LiDAR 与 Radar 点数。"
        );
      }
    }
  }

  const withinClassRange = (item) => !filterPolicy || centerDistance2d(
    item,
    { translation: filterPolicy.egoTranslation }
  ) <= filterPolicy.classRangeMeters;
  const passesGroundTruthFilter = (item) => !filterPolicy || (
    item.numLidarPoints + item.numRadarPoints > 0 && withinClassRange(item)
  );

  const selectedGroundTruth = groundTruth
    .filter((item) => item.detectionName === detectionName && passesGroundTruthFilter(item))
    .sort((left, right) => left.token.localeCompare(right.token));
  const selectedPredictions = predictions
    .filter((item) => item.detectionName === detectionName && item.score >= scoreThreshold && withinClassRange(item))
    .sort((left, right) => right.score - left.score || String(left.id).localeCompare(String(right.id)));

  if (selectedGroundTruth.length === 0) {
    throw new EvaluationContractError(
      "EMPTY_GROUND_TRUTH_SLICE",
      "过滤后目标类别没有有效 Ground Truth，recall 未定义，不能据此触发 L2 评测门禁。"
    );
  }

  const unmatchedGroundTruth = new Set(selectedGroundTruth.map((item) => item.token));
  const groundTruthByToken = new Map(selectedGroundTruth.map((item) => [item.token, item]));
  const matches = [];
  const falsePositiveIds = [];

  for (const prediction of selectedPredictions) {
    let nearestToken = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const token of unmatchedGroundTruth) {
      const distance = centerDistance2d(prediction, groundTruthByToken.get(token));
      if (distance < nearestDistance || (distance === nearestDistance && token.localeCompare(nearestToken ?? token) < 0)) {
        nearestDistance = distance;
        nearestToken = token;
      }
    }

    if (nearestToken && nearestDistance <= matchThresholdMeters) {
      unmatchedGroundTruth.delete(nearestToken);
      matches.push({
        predictionId: prediction.id,
        groundTruthToken: nearestToken,
        centerDistanceMeters: Number(nearestDistance.toFixed(3))
      });
    } else {
      falsePositiveIds.push(prediction.id);
    }
  }

  const groundTruthCount = selectedGroundTruth.length;
  const predictionCount = selectedPredictions.length;
  const matchedCount = matches.length;
  const falseNegativeTokens = [...unmatchedGroundTruth];
  const recall = matchedCount / groundTruthCount;
  const precision = predictionCount === 0 ? null : matchedCount / predictionCount;
  const meanTranslationErrorMeters = matchedCount === 0
    ? null
    : matches.reduce((sum, match) => sum + match.centerDistanceMeters, 0) / matchedCount;

  return {
    detectionName,
    scoreThreshold,
    matchThresholdMeters,
    rawGroundTruthCount: groundTruth.filter((item) => item.detectionName === detectionName).length,
    rawPredictionCount: predictions.filter((item) => item.detectionName === detectionName).length,
    groundTruthCount,
    predictionCount,
    matchedCount,
    falseNegativeCount: falseNegativeTokens.length,
    falsePositiveCount: falsePositiveIds.length,
    recall: Number(recall.toFixed(4)),
    precision: precision === null ? null : Number(precision.toFixed(4)),
    meanTranslationErrorMeters: meanTranslationErrorMeters === null
      ? null
      : Number(meanTranslationErrorMeters.toFixed(3)),
    matches,
    falseNegativeTokens,
    falsePositiveIds
  };
}
