import test from "node:test";
import assert from "node:assert/strict";

import {
  EvaluationContractError,
  evaluateDetectionSlice,
  validateEvidenceGate,
  validateNuScenesPredictionArtifact
} from "../app/evaluation.mjs";

const sampleToken = "sample-token-001";
const groundTruth = [
  { token: "GT-A", sampleToken, detectionName: "truck", translation: [0, 0, 0], numLidarPoints: 3, numRadarPoints: 0 },
  { token: "GT-B", sampleToken, detectionName: "truck", translation: [10, 0, 0], numLidarPoints: 2, numRadarPoints: 1 }
];
const predictions = [
  { id: "PRED-A", sampleToken, detectionName: "truck", translation: [0.25, 0, 0], score: 0.9 }
];
const filterPolicy = {
  pointFilter: "num_lidar_pts + num_radar_pts > 0",
  classRangeMeters: 50,
  coordinateFrame: "global_with_ego_range_filter",
  egoTranslation: [0, 0, 0],
  categoryMapping: "nuScenes category_to_detection_name v1"
};

function evaluateFixture() {
  return evaluateDetectionSlice({
    groundTruth,
    predictions,
    sampleToken,
    detectionName: "truck",
    scoreThreshold: 0.5,
    matchThresholdMeters: 2,
    filterPolicy
  });
}

function buildGate(level = "L2", alertThreshold = 0.75) {
  const result = evaluateFixture();
  return {
    level,
    inputs: {
      groundTruth: { status: "ready", label: "Ground truth", detail: "2 official truck GT" },
      prediction: { status: "ready", label: "Model prediction", detail: "1 public simulated fixture prediction" },
      matchPolicy: { status: "ready", label: "Match policy", detail: "score ≥ 0.5 / center distance ≤ 2 m" },
      metric: { status: "ready", label: "Alert metric", detail: `recall ${result.recall} < ${alertThreshold}` }
    },
    disclosure: {
      type: "simulated_prediction",
      badge: "PUBLIC SIMULATED FIXTURE",
      text: "公开模拟 prediction 仅用于沙盒流程验证，不代表真实模型性能。"
    },
    lineage: {
      groundTruth: { artifactId: "GT-SLICE-001", sourceType: "public_ground_truth", datasetVersion: "nuScenes mini" },
      prediction: { artifactId: "PRED-FIX-001", sourceType: "simulated_fixture", modelRef: null, producerRef: "fixture-generator@1.0", claimScope: "pipeline_validation_only" },
      protocol: { artifactId: "PROTOCOL-001", owner: "感知评测", version: "1.0" }
    },
    evaluation: {
      kind: "detection_slice",
      metricName: "single-frame truck recall@2m",
      metricValue: result.recall,
      metricUnit: "ratio",
      alertOperator: "<",
      alertThreshold,
      alertTriggered: result.recall < alertThreshold,
      sampleToken,
      detectionName: "truck",
      scoreThreshold: 0.5,
      matchThresholdMeters: 2,
      filterPolicy,
      ...result,
      groundTruth,
      predictions
    }
  };
}

test("deterministic matcher computes TP, FN, FP, recall and translation error", () => {
  const result = evaluateFixture();
  assert.equal(result.groundTruthCount, 2);
  assert.equal(result.predictionCount, 1);
  assert.equal(result.matchedCount, 1);
  assert.equal(result.falseNegativeCount, 1);
  assert.equal(result.falsePositiveCount, 0);
  assert.equal(result.recall, 0.5);
  assert.equal(result.precision, 1);
  assert.equal(result.meanTranslationErrorMeters, 0.25);
  assert.deepEqual(result.falseNegativeTokens, ["GT-B"]);
});

test("matcher result is stable when GT input order changes", () => {
  const baseline = evaluateFixture();
  const reordered = evaluateDetectionSlice({
    groundTruth: [...groundTruth].reverse(),
    predictions,
    sampleToken,
    detectionName: "truck",
    scoreThreshold: 0.5,
    matchThresholdMeters: 2,
    filterPolicy
  });
  assert.deepEqual(reordered, baseline);
});

test("matcher rejects duplicate tokens, sample mismatch and invalid scores", () => {
  assert.throws(
    () => evaluateDetectionSlice({
      groundTruth: [groundTruth[0], { ...groundTruth[1], token: "GT-A" }],
      predictions,
      sampleToken,
      detectionName: "truck",
      scoreThreshold: 0.5,
      matchThresholdMeters: 2,
      filterPolicy
    }),
    (error) => error instanceof EvaluationContractError && error.code === "DUPLICATE_OR_MISSING_RECORD_ID"
  );
  assert.throws(
    () => evaluateDetectionSlice({
      groundTruth,
      predictions: [{ ...predictions[0], sampleToken: "other-sample" }],
      sampleToken,
      detectionName: "truck",
      scoreThreshold: 0.5,
      matchThresholdMeters: 2,
      filterPolicy
    }),
    (error) => error instanceof EvaluationContractError && error.code === "INVALID_PREDICTION_RECORD"
  );
  assert.throws(
    () => evaluateDetectionSlice({
      groundTruth,
      predictions: [{ ...predictions[0], score: 1.2 }],
      sampleToken,
      detectionName: "truck",
      scoreThreshold: 0.5,
      matchThresholdMeters: 2,
      filterPolicy
    }),
    (error) => error instanceof EvaluationContractError && error.code === "INVALID_PREDICTION_RECORD"
  );
});

test("L2 evidence gate independently recomputes raw GT and predictions", () => {
  const gate = buildGate();
  const caseItem = {
    scenarioTaxonomy: { evidenceMaturity: "L2 fixture observation" },
    evidenceGate: gate
  };
  assert.equal(validateEvidenceGate(caseItem).evaluation.recall, 0.5);

  const forgedCase = structuredClone(caseItem);
  forgedCase.evidenceGate.evaluation.recall = 0.9;
  assert.throws(
    () => validateEvidenceGate(forgedCase),
    (error) => error instanceof EvaluationContractError && error.code === "EVALUATION_RECOMPUTE_MISMATCH"
  );
});

test("L2 gate cannot self-report an alert that the metric rule did not trigger", () => {
  const caseItem = {
    scenarioTaxonomy: { evidenceMaturity: "L2 fixture observation" },
    evidenceGate: buildGate("L2", 0.4)
  };
  assert.throws(
    () => validateEvidenceGate(caseItem),
    (error) => error instanceof EvaluationContractError && error.code === "L2_ALERT_REQUIRED"
  );
});

test("simulated prediction disclosure is mandatory before the L1 early return", () => {
  const gate = buildGate("L1");
  gate.disclosure.text = "prediction ready";
  gate.inputs.matchPolicy.status = "missing";
  gate.inputs.metric.status = "missing";
  gate.evaluation = null;
  const caseItem = {
    scenarioTaxonomy: { evidenceMaturity: "L1 model output aligned" },
    evidenceGate: gate
  };
  assert.throws(
    () => validateEvidenceGate(caseItem),
    (error) => error instanceof EvaluationContractError && error.code === "SIMULATION_DISCLOSURE_REQUIRED"
  );
});

test("L1 rejects a ready metric or evaluation payload", () => {
  const gate = buildGate("L1");
  const caseItem = {
    scenarioTaxonomy: { evidenceMaturity: "L1 model output aligned" },
    evidenceGate: gate
  };
  assert.throws(
    () => validateEvidenceGate(caseItem),
    (error) => error instanceof EvaluationContractError && error.code === "L1_GATE_OVERSTATED"
  );
});

test("filter policy is executed rather than trusted as metadata", () => {
  const result = evaluateDetectionSlice({
    groundTruth: [...groundTruth, {
      token: "GT-OUT-OF-RANGE",
      sampleToken,
      detectionName: "truck",
      translation: [60, 0, 0],
      numLidarPoints: 20,
      numRadarPoints: 0
    }],
    predictions: [...predictions, {
      id: "PRED-OUT-OF-RANGE",
      sampleToken,
      detectionName: "truck",
      translation: [60, 0, 0],
      score: 0.99
    }],
    sampleToken,
    detectionName: "truck",
    scoreThreshold: 0.5,
    matchThresholdMeters: 2,
    filterPolicy
  });
  assert.equal(result.rawGroundTruthCount, 3);
  assert.equal(result.groundTruthCount, 2);
  assert.equal(result.rawPredictionCount, 2);
  assert.equal(result.predictionCount, 1);
});

test("recall gate rejects an empty target-class GT slice", () => {
  assert.throws(
    () => evaluateDetectionSlice({
      groundTruth: [{ ...groundTruth[0], detectionName: "car" }],
      predictions: [],
      sampleToken,
      detectionName: "truck",
      scoreThreshold: 0.5,
      matchThresholdMeters: 2,
      filterPolicy
    }),
    (error) => error instanceof EvaluationContractError && error.code === "EMPTY_GROUND_TRUTH_SLICE"
  );
});

test("no predictions yields recall zero but undefined precision", () => {
  const result = evaluateDetectionSlice({
    groundTruth,
    predictions: [],
    sampleToken,
    detectionName: "truck",
    scoreThreshold: 0.5,
    matchThresholdMeters: 2,
    filterPolicy
  });
  assert.equal(result.recall, 0);
  assert.equal(result.precision, null);

  const gate = buildGate();
  gate.evaluation = {
    ...gate.evaluation,
    ...result,
    metricValue: result.recall,
    alertTriggered: true,
    groundTruth,
    predictions: []
  };
  const caseItem = {
    scenarioTaxonomy: { evidenceMaturity: "L2 fixture observation" },
    evidenceGate: gate
  };
  assert.equal(validateEvidenceGate(caseItem).evaluation.precision, null);
});

test("L3 cannot be generated without a human experiment confirmation artifact", () => {
  const caseItem = {
    scenarioTaxonomy: { evidenceMaturity: "L3 root cause confirmed" },
    evidenceGate: buildGate("L3")
  };
  assert.throws(
    () => validateEvidenceGate(caseItem),
    (error) => error instanceof EvaluationContractError && error.code === "L3_HUMAN_CONFIRMATION_REQUIRED"
  );
});

test("L3 inherits the triggered L2 alert and remains disabled without an artifact verifier", () => {
  const noAlert = buildGate("L3", 0.4);
  noAlert.rootCauseConfirmation = {
    confirmed: true,
    reviewerRole: "感知算法工程师",
    experimentArtifactId: "EXP-001"
  };
  assert.throws(
    () => validateEvidenceGate({
      scenarioTaxonomy: { evidenceMaturity: "L3 root cause confirmed" },
      evidenceGate: noAlert
    }),
    (error) => error instanceof EvaluationContractError && error.code === "L2_ALERT_REQUIRED"
  );

  const triggered = buildGate("L3");
  triggered.rootCauseConfirmation = {
    confirmed: true,
    reviewerRole: "感知算法工程师",
    experimentArtifactId: "EXP-001"
  };
  assert.throws(
    () => validateEvidenceGate({
      scenarioTaxonomy: { evidenceMaturity: "L3 root cause confirmed" },
      evidenceGate: triggered
    }),
    (error) => error instanceof EvaluationContractError && error.code === "L3_ARTIFACT_VERIFIER_REQUIRED"
  );
});

test("nuScenes prediction artifact rejects a fixture that masquerades as a real model", () => {
  const artifact = {
    schemaVersion: "autoinsight.prediction-artifact.v1",
    artifactId: "PA-001",
    origin: {
      kind: "public_synthetic_fixture",
      isRealModelOutput: false,
      usesGroundTruth: true,
      claimScope: "pipeline_validation_only",
      notForBenchmark: true
    },
    producer: { name: "fixture generator", version: "1.0" },
    modelRef: "fake-real-model",
    datasetRef: { sampleToken },
    predictionPayload: { format: "nuscenes-detection-results-v1", coordinateFrame: "global", results: { [sampleToken]: [] } },
    evaluationProtocol: { sampleToken },
    integrity: { groundTruthSliceSha256: "a".repeat(64), protocolSha256: "b".repeat(64) }
  };
  assert.throws(
    () => validateNuScenesPredictionArtifact(artifact, sampleToken),
    (error) => error instanceof EvaluationContractError && error.code === "INVALID_PREDICTION_ORIGIN"
  );
});
