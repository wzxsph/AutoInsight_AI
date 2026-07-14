import { createHash } from "node:crypto";

import {
  EvaluationContractError,
  evaluateDetectionSlice,
  validateEvidenceGate,
  validateNuScenesPredictionArtifact
} from "../../app/evaluation.mjs";

const originBindings = {
  public_synthetic_fixture: {
    sourceType: "simulated_fixture",
    disclosureType: "simulated_prediction"
  },
  official_baseline_prediction: {
    sourceType: "official_baseline_prediction",
    disclosureType: "official_baseline_prediction"
  }
};

function integrityError(code, message) {
  return new EvaluationContractError(code, message);
}

function canonicalize(value, seen = new Set()) {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw integrityError("INVALID_CANONICAL_JSON", "Canonical JSON 不接受 NaN 或 Infinity。");
    }
    return value;
  }

  if (typeof value !== "object") {
    throw integrityError("INVALID_CANONICAL_JSON", "完整性计算仅接受 JSON 可序列化值。");
  }

  if (seen.has(value)) {
    throw integrityError("INVALID_CANONICAL_JSON", "Canonical JSON 不接受循环引用。");
  }

  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) {
    throw integrityError("INVALID_CANONICAL_JSON", "Canonical JSON 仅接受普通对象与数组。");
  }

  seen.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => canonicalize(item, seen));
    }

    const normalized = {};
    for (const key of Object.keys(value).sort()) {
      normalized[key] = canonicalize(value[key], seen);
    }
    return normalized;
  } finally {
    seen.delete(value);
  }
}

/**
 * Hash a JSON value after recursively sorting object keys. Array order remains
 * significant because it preserves the source artifact's row ordering.
 */
export function sha256Canonical(value) {
  const canonicalJson = JSON.stringify(canonicalize(value));
  return createHash("sha256").update(canonicalJson, "utf8").digest("hex");
}

function assertHashMatches(actual, expected, code, label) {
  if (!/^[a-f0-9]{64}$/.test(String(expected ?? "")) || actual !== expected) {
    throw integrityError(code, `${label} 的 canonical SHA-256 与 artifact 声明不一致。`);
  }
}

function normalizeArtifactPredictions(artifact, sampleToken) {
  const isFixture = artifact.origin.kind === "public_synthetic_fixture";
  return artifact.predictionPayload.results[sampleToken].map((row, index) => ({
    id: isFixture ? row.fixture_id : (row.prediction_id ?? `source-row-${index}`),
    sampleToken: row.sample_token,
    detectionName: row.detection_name,
    translation: row.translation,
    score: row.detection_score
  }));
}

function validateEvaluationArtifactBinding(caseItem, artifact, integrity) {
  const gate = caseItem.evidenceGate;
  if (!["L2", "L3"].includes(gate.level)) return;

  validateEvidenceGate(caseItem);
  const evaluation = gate.evaluation;
  const protocol = artifact.evaluationProtocol;
  const protocolIsSupported =
    protocol?.task === "3d_object_detection" &&
    Array.isArray(protocol.classScope) &&
    protocol.classScope.length === 1 &&
    protocol.matcher?.type === "greedy_score_ordered_one_to_one" &&
    protocol.matcher?.distance === "center_distance_2d" &&
    protocol.alertRule?.metric === "single_frame_class_recall" &&
    protocol.benchmarkClaim === "none";
  if (!protocolIsSupported) {
    throw integrityError(
      "CASE_EVALUATION_PROTOCOL_BINDING_MISMATCH",
      "Artifact 评测协议不是当前 evaluator 支持的单类别、按分数排序的一对一中心距离 recall 协议。"
    );
  }

  const expectedProtocol = {
    sampleToken: protocol.sampleToken,
    detectionName: protocol.classScope[0],
    scoreThreshold: protocol.scoreThreshold,
    matchThresholdMeters: protocol.matcher.maxDistanceMeters,
    filterPolicy: protocol.filterPolicy,
    alertOperator: protocol.alertRule.operator,
    alertThreshold: protocol.alertRule.threshold
  };
  const actualProtocol = {
    sampleToken: evaluation.sampleToken,
    detectionName: evaluation.detectionName,
    scoreThreshold: evaluation.scoreThreshold,
    matchThresholdMeters: evaluation.matchThresholdMeters,
    filterPolicy: evaluation.filterPolicy,
    alertOperator: evaluation.alertOperator,
    alertThreshold: evaluation.alertThreshold
  };
  if (sha256Canonical(actualProtocol) !== sha256Canonical(expectedProtocol)) {
    throw integrityError(
      "CASE_EVALUATION_PROTOCOL_BINDING_MISMATCH",
      "Case 实际执行的类别、过滤、阈值、matcher 或告警线未绑定到 artifact protocol。"
    );
  }

  const artifactGroundTruth = artifact.evaluationInputs.groundTruth;
  const artifactPredictions = normalizeArtifactPredictions(artifact, integrity.sampleToken);
  if (
    sha256Canonical(evaluation.groundTruth) !== sha256Canonical(artifactGroundTruth) ||
    sha256Canonical(evaluation.predictions) !== sha256Canonical(artifactPredictions)
  ) {
    throw integrityError(
      "CASE_EVALUATION_INPUT_BINDING_MISMATCH",
      "Case evaluator 的 GT 或 prediction 输入未绑定到已校验的 artifact 切片。"
    );
  }

  const recomputed = evaluateDetectionSlice({
    groundTruth: artifactGroundTruth,
    predictions: artifactPredictions,
    sampleToken: expectedProtocol.sampleToken,
    detectionName: expectedProtocol.detectionName,
    scoreThreshold: expectedProtocol.scoreThreshold,
    matchThresholdMeters: expectedProtocol.matchThresholdMeters,
    filterPolicy: expectedProtocol.filterPolicy
  });
  const diagnosticKeys = [
    "rawGroundTruthCount",
    "rawPredictionCount",
    "groundTruthCount",
    "predictionCount",
    "matchedCount",
    "falseNegativeCount",
    "falsePositiveCount",
    "recall",
    "precision",
    "meanTranslationErrorMeters",
    "matches",
    "falseNegativeTokens",
    "falsePositiveIds"
  ];
  const expectedDiagnostics = Object.fromEntries(diagnosticKeys.map((key) => [key, recomputed[key]]));
  const actualDiagnostics = Object.fromEntries(diagnosticKeys.map((key) => [key, evaluation[key]]));
  const expectedAlertTriggered = (() => {
    if (expectedProtocol.alertOperator === "<") return recomputed.recall < expectedProtocol.alertThreshold;
    if (expectedProtocol.alertOperator === "<=") return recomputed.recall <= expectedProtocol.alertThreshold;
    if (expectedProtocol.alertOperator === ">") return recomputed.recall > expectedProtocol.alertThreshold;
    return recomputed.recall >= expectedProtocol.alertThreshold;
  })();
  if (
    sha256Canonical(actualDiagnostics) !== sha256Canonical(expectedDiagnostics) ||
    evaluation.metricValue !== recomputed.recall ||
    evaluation.alertTriggered !== expectedAlertTriggered
  ) {
    throw integrityError(
      "CASE_EVALUATION_RESULT_BINDING_MISMATCH",
      "Case 的计数、匹配明细、指标或告警状态与 artifact + protocol 的确定性重算结果不一致。"
    );
  }
}

/**
 * Validate the artifact schema first, then independently recompute each input
 * digest. This prevents a caller from changing evaluation inputs while keeping
 * a plausible-looking integrity block.
 */
export function validatePredictionArtifactIntegrity(artifact) {
  const sampleToken = String(artifact?.datasetRef?.sampleToken ?? "").trim();

  // Shape validation intentionally runs before any integrity-specific access.
  validateNuScenesPredictionArtifact(artifact, sampleToken);

  const groundTruth = artifact?.evaluationInputs?.groundTruth;
  const predictions = artifact?.predictionPayload?.results?.[sampleToken];
  if (!Array.isArray(groundTruth) || !Array.isArray(predictions)) {
    throw integrityError(
      "PREDICTION_INTEGRITY_INPUT_REQUIRED",
      "Prediction artifact 必须携带原始 GT 与目标 sample 的 prediction 切片。"
    );
  }

  const hashes = {
    groundTruthSliceSha256: sha256Canonical(groundTruth),
    predictionSliceSha256: sha256Canonical(predictions),
    protocolSha256: sha256Canonical(artifact.evaluationProtocol)
  };

  assertHashMatches(
    hashes.groundTruthSliceSha256,
    artifact.integrity?.groundTruthSliceSha256,
    "GROUND_TRUTH_INTEGRITY_MISMATCH",
    "Ground truth slice"
  );
  assertHashMatches(
    hashes.predictionSliceSha256,
    artifact.integrity?.predictionSliceSha256,
    "PREDICTION_INTEGRITY_MISMATCH",
    "Prediction slice"
  );
  assertHashMatches(
    hashes.protocolSha256,
    artifact.integrity?.protocolSha256,
    "PROTOCOL_INTEGRITY_MISMATCH",
    "Evaluation protocol"
  );

  const datasetGroundTruthHash = artifact.datasetRef?.groundTruth?.sliceSha256;
  if (datasetGroundTruthHash !== undefined) {
    assertHashMatches(
      hashes.groundTruthSliceSha256,
      datasetGroundTruthHash,
      "GROUND_TRUTH_INTEGRITY_MISMATCH",
      "Dataset ground truth reference"
    );
  }

  return { sampleToken, ...hashes };
}

/**
 * Bind a UI case to the exact prediction artifact and protocol that produced
 * its evidence gate. The artifact payload hash covers the complete canonical
 * artifact; slice hashes continue to prove the three evaluation inputs.
 */
export function validateCaseArtifactBinding(caseItem, artifact) {
  const integrity = validatePredictionArtifactIntegrity(artifact);
  const gate = caseItem?.evidenceGate;
  const lineage = gate?.lineage;
  const binding = originBindings[artifact.origin.kind];
  const expectedPayloadSha256 = sha256Canonical(artifact);

  if (!gate || !lineage || !binding) {
    throw integrityError("CASE_ARTIFACT_BINDING_MISMATCH", "Case 缺少可验证的证据门禁或来源绑定。");
  }

  if (
    lineage.prediction?.artifactId !== artifact.artifactId ||
    lineage.prediction?.sourceType !== binding.sourceType ||
    lineage.prediction?.payloadSha256 !== expectedPayloadSha256 ||
    (lineage.prediction?.sampleToken !== undefined && lineage.prediction.sampleToken !== integrity.sampleToken)
  ) {
    throw integrityError(
      "CASE_PREDICTION_BINDING_MISMATCH",
      "Case 的 prediction lineage 未绑定到当前 artifact ID、来源类型或 payload hash。"
    );
  }

  if (
    lineage.protocol?.artifactId !== artifact.evaluationProtocol?.id ||
    lineage.protocol?.protocolSha256 !== integrity.protocolSha256
  ) {
    throw integrityError(
      "CASE_PROTOCOL_BINDING_MISMATCH",
      "Case 的 protocol lineage 未绑定到当前评测协议。"
    );
  }

  if (lineage.groundTruth?.sliceSha256 !== integrity.groundTruthSliceSha256) {
    throw integrityError(
      "CASE_GROUND_TRUTH_BINDING_MISMATCH",
      "Case 的 ground truth lineage 未绑定到当前 GT 切片。"
    );
  }

  if (gate.disclosure?.type !== binding.disclosureType) {
    throw integrityError(
      "CASE_DISCLOSURE_BINDING_MISMATCH",
      "Case 的 disclosure type 与 prediction artifact 来源不一致。"
    );
  }

  validateEvaluationArtifactBinding(caseItem, artifact, integrity);

  return {
    artifactId: artifact.artifactId,
    originKind: artifact.origin.kind,
    payloadSha256: expectedPayloadSha256,
    ...integrity
  };
}
