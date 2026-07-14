import test from "node:test";
import assert from "node:assert/strict";

import { EvaluationContractError, evaluateDetectionSlice } from "../app/evaluation.mjs";
import {
  sha256Canonical,
  validateCaseArtifactBinding,
  validatePredictionArtifactIntegrity
} from "../scripts/lib/prediction-integrity.mjs";

const sampleToken = "sample-001";

function predictionRow(originKind) {
  return {
    ...(originKind === "public_synthetic_fixture"
      ? { fixture_id: "fixture-prediction-001" }
      : { prediction_id: "official-prediction-001" }),
    sample_token: sampleToken,
    translation: [1, 2, 0.5],
    size: [1.8, 4.2, 1.6],
    rotation: [1, 0, 0, 0],
    velocity: [0, 0],
    detection_name: "car",
    detection_score: 0.91,
    attribute_name: "vehicle.parked"
  };
}

function buildArtifact(originKind = "public_synthetic_fixture") {
  const isFixture = originKind === "public_synthetic_fixture";
  const groundTruth = [
    {
      token: "gt-001",
      sampleToken,
      detectionName: "car",
      translation: [10, 10, 0.5],
      numLidarPoints: 4,
      numRadarPoints: 0
    }
  ];
  const predictions = [predictionRow(originKind)];
  const evaluationProtocol = {
    id: "autoinsight.single-sample-detection.v1",
    task: "3d_object_detection",
    sampleToken,
    classScope: ["car"],
    filterPolicy: {
      pointFilter: "num_lidar_pts + num_radar_pts > 0",
      classRangeMeters: 50,
      coordinateFrame: "global_with_ego_range_filter",
      egoTranslation: [0, 0, 0],
      categoryMapping: "nuScenes category_to_detection_name v1"
    },
    scoreThreshold: 0.35,
    matcher: {
      type: "greedy_score_ordered_one_to_one",
      distance: "center_distance_2d",
      maxDistanceMeters: 2
    },
    alertRule: { metric: "single_frame_class_recall", operator: "<", threshold: 0.8 },
    benchmarkClaim: "none"
  };
  const groundTruthSliceSha256 = sha256Canonical(groundTruth);

  const artifact = {
    schemaVersion: "autoinsight.prediction-artifact.v1",
    artifactId: isFixture ? "PA-FIXTURE-001" : "PA-OFFICIAL-001",
    origin: isFixture
      ? {
          kind: originKind,
          isRealModelOutput: false,
          usesGroundTruth: true,
          claimScope: "pipeline_validation_only",
          notForBenchmark: true
        }
      : {
          kind: originKind,
          isRealModelOutput: true,
          usesGroundTruth: false,
          claimScope: "single_sample_product_gate",
          notForBenchmark: true
        },
    producer: { name: isFixture ? "fixture generator" : "nuScenes", version: "1.0" },
    modelRef: isFixture ? null : { family: "PointPillars", checkpointStatus: "not_published" },
    ...(isFixture
      ? {}
      : {
          sourceArtifact: {
            url: "https://www.nuscenes.org/data/detection-pointpillars.zip",
            archiveSha256: "a".repeat(64),
            member: "pointpillars-val.json",
            memberCrc32: "12dd2458",
            memberSha256: "b".repeat(64)
          }
        }),
    datasetRef: {
      sampleToken,
      groundTruth: { sliceSha256: groundTruthSliceSha256 }
    },
    evaluationInputs: { groundTruth },
    predictionPayload: {
      format: "nuscenes-detection-results-v1",
      coordinateFrame: "global",
      results: { [sampleToken]: predictions }
    },
    evaluationProtocol,
    integrity: {
      groundTruthSliceSha256,
      predictionSliceSha256: sha256Canonical(predictions),
      protocolSha256: sha256Canonical(evaluationProtocol)
    }
  };

  return artifact;
}

function buildCase(artifact) {
  const integrity = validatePredictionArtifactIntegrity(artifact);
  const isFixture = artifact.origin.kind === "public_synthetic_fixture";
  return {
    id: "CASE-001",
    evidenceGate: {
      disclosure: {
        type: isFixture ? "simulated_prediction" : "official_baseline_prediction"
      },
      lineage: {
        groundTruth: { sliceSha256: integrity.groundTruthSliceSha256 },
        prediction: {
          artifactId: artifact.artifactId,
          sourceType: isFixture ? "simulated_fixture" : "official_baseline_prediction",
          payloadSha256: sha256Canonical(artifact),
          sampleToken
        },
        protocol: {
          artifactId: artifact.evaluationProtocol.id,
          protocolSha256: integrity.protocolSha256
        }
      }
    }
  };
}

function buildEvaluatedCase(artifact) {
  const caseItem = buildCase(artifact);
  const isFixture = artifact.origin.kind === "public_synthetic_fixture";
  const protocol = artifact.evaluationProtocol;
  const predictions = structuredClone(artifact.predictionPayload.results[sampleToken].map((row, index) => ({
    id: isFixture ? row.fixture_id : (row.prediction_id ?? `source-row-${index}`),
    sampleToken: row.sample_token,
    detectionName: row.detection_name,
    translation: row.translation,
    score: row.detection_score
  })));
  const groundTruth = structuredClone(artifact.evaluationInputs.groundTruth);
  const result = evaluateDetectionSlice({
    groundTruth,
    predictions,
    sampleToken,
    detectionName: protocol.classScope[0],
    scoreThreshold: protocol.scoreThreshold,
    matchThresholdMeters: protocol.matcher.maxDistanceMeters,
    filterPolicy: protocol.filterPolicy
  });

  caseItem.scenarioTaxonomy = { evidenceMaturity: "L2 evaluation observation" };
  Object.assign(caseItem.evidenceGate, {
    level: "L2",
    inputs: {
      groundTruth: { status: "ready", label: "Ground truth", detail: "Bound GT slice" },
      prediction: { status: "ready", label: "Prediction", detail: "Bound prediction slice" },
      matchPolicy: { status: "ready", label: "Match policy", detail: "Bound protocol" },
      metric: { status: "ready", label: "Alert metric", detail: "Recall alert" }
    },
    disclosure: isFixture
      ? {
          type: "simulated_prediction",
          badge: "PUBLIC SIMULATED FIXTURE",
          text: "公开模拟 prediction 仅用于沙盒流程验证，不代表真实模型性能。"
        }
      : {
          type: "official_baseline_prediction",
          badge: "OFFICIAL BASELINE PREDICTION",
          text: "官方 baseline prediction；checkpoint 未公开。该单帧切片不代表模型整体性能。"
        },
    evaluation: {
      kind: "detection_slice",
      metricName: "single-frame car recall@2m",
      metricValue: result.recall,
      metricUnit: "ratio",
      alertOperator: protocol.alertRule.operator,
      alertThreshold: protocol.alertRule.threshold,
      alertTriggered: true,
      sampleToken,
      detectionName: protocol.classScope[0],
      scoreThreshold: protocol.scoreThreshold,
      matchThresholdMeters: protocol.matcher.maxDistanceMeters,
      filterPolicy: protocol.filterPolicy,
      ...result,
      groundTruth,
      predictions
    }
  });
  Object.assign(caseItem.evidenceGate.lineage.groundTruth, {
    artifactId: "GT-001",
    sourceType: "public_ground_truth",
    datasetVersion: "nuScenes mini"
  });
  Object.assign(caseItem.evidenceGate.lineage.prediction, {
    modelRef: isFixture ? null : artifact.modelRef,
    producerRef: isFixture ? "fixture generator@1.0" : undefined,
    claimScope: isFixture ? "pipeline_validation_only" : "single_sample_product_gate"
  });
  Object.assign(caseItem.evidenceGate.lineage.protocol, {
    owner: "感知评测",
    version: "1.0"
  });
  return caseItem;
}

function expectsCode(code) {
  return (error) => error instanceof EvaluationContractError && error.code === code;
}

test("canonical SHA-256 sorts object keys recursively and preserves array order", () => {
  const left = { z: [{ b: 2, a: 1 }, "second"], a: { y: true, x: null } };
  const sameValueDifferentKeyOrder = { a: { x: null, y: true }, z: [{ a: 1, b: 2 }, "second"] };
  const reorderedArray = { a: { x: null, y: true }, z: ["second", { a: 1, b: 2 }] };

  assert.equal(sha256Canonical(left), sha256Canonical(sameValueDifferentKeyOrder));
  assert.notEqual(sha256Canonical(left), sha256Canonical(reorderedArray));
});

test("fixture and official artifacts both pass recomputed integrity checks", () => {
  for (const originKind of ["public_synthetic_fixture", "official_baseline_prediction"]) {
    const artifact = buildArtifact(originKind);
    const result = validatePredictionArtifactIntegrity(artifact);
    assert.equal(result.sampleToken, sampleToken);
    assert.equal(result.predictionSliceSha256, artifact.integrity.predictionSliceSha256);
  }

  const missingMemberSha = buildArtifact("official_baseline_prediction");
  delete missingMemberSha.sourceArtifact.memberSha256;
  assert.throws(
    () => validatePredictionArtifactIntegrity(missingMemberSha),
    expectsCode("INVALID_PREDICTION_ORIGIN")
  );
});

test("tampered ground truth is rejected", () => {
  const artifact = buildArtifact();
  artifact.evaluationInputs.groundTruth[0].translation[0] = 999;

  assert.throws(
    () => validatePredictionArtifactIntegrity(artifact),
    expectsCode("GROUND_TRUTH_INTEGRITY_MISMATCH")
  );
});

test("tampered prediction is rejected", () => {
  const artifact = buildArtifact();
  artifact.predictionPayload.results[sampleToken][0].detection_score = 0.12;

  assert.throws(
    () => validatePredictionArtifactIntegrity(artifact),
    expectsCode("PREDICTION_INTEGRITY_MISMATCH")
  );
});

test("tampered protocol or declared protocol hash is rejected", async (t) => {
  await t.test("protocol content", () => {
    const artifact = buildArtifact();
    artifact.evaluationProtocol.scoreThreshold = 0.9;
    assert.throws(
      () => validatePredictionArtifactIntegrity(artifact),
      expectsCode("PROTOCOL_INTEGRITY_MISMATCH")
    );
  });

  await t.test("declared protocol hash", () => {
    const artifact = buildArtifact();
    artifact.integrity.protocolSha256 = "f".repeat(64);
    assert.throws(
      () => validatePredictionArtifactIntegrity(artifact),
      expectsCode("PROTOCOL_INTEGRITY_MISMATCH")
    );
  });
});

test("case rejects a tampered prediction source type", () => {
  const artifact = buildArtifact();
  const caseItem = buildCase(artifact);
  caseItem.evidenceGate.lineage.prediction.sourceType = "official_baseline_prediction";

  assert.throws(
    () => validateCaseArtifactBinding(caseItem, artifact),
    expectsCode("CASE_PREDICTION_BINDING_MISMATCH")
  );
});

test("case binding rejects changed artifact, protocol, GT and disclosure references", async (t) => {
  const mutations = [
    ["artifact ID", "CASE_PREDICTION_BINDING_MISMATCH", (item) => {
      item.evidenceGate.lineage.prediction.artifactId = "PA-OTHER";
    }],
    ["payload hash", "CASE_PREDICTION_BINDING_MISMATCH", (item) => {
      item.evidenceGate.lineage.prediction.payloadSha256 = "0".repeat(64);
    }],
    ["protocol ID", "CASE_PROTOCOL_BINDING_MISMATCH", (item) => {
      item.evidenceGate.lineage.protocol.artifactId = "protocol-other";
    }],
    ["ground truth hash", "CASE_GROUND_TRUTH_BINDING_MISMATCH", (item) => {
      item.evidenceGate.lineage.groundTruth.sliceSha256 = "0".repeat(64);
    }],
    ["disclosure type", "CASE_DISCLOSURE_BINDING_MISMATCH", (item) => {
      item.evidenceGate.disclosure.type = "official_baseline_prediction";
    }]
  ];

  for (const [name, code, mutate] of mutations) {
    await t.test(name, () => {
      const artifact = buildArtifact();
      const caseItem = buildCase(artifact);
      mutate(caseItem);
      assert.throws(() => validateCaseArtifactBinding(caseItem, artifact), expectsCode(code));
    });
  }
});

test("valid case binding returns the exact canonical artifact hash", () => {
  const artifact = buildArtifact("official_baseline_prediction");
  const caseItem = buildCase(artifact);
  const binding = validateCaseArtifactBinding(caseItem, artifact);

  assert.equal(binding.artifactId, artifact.artifactId);
  assert.equal(binding.payloadSha256, sha256Canonical(artifact));
});

test("case evaluation inputs and thresholds cannot diverge from the bound artifact", async (t) => {
  await t.test("valid evaluated case", () => {
    const artifact = buildArtifact("official_baseline_prediction");
    assert.doesNotThrow(() => validateCaseArtifactBinding(buildEvaluatedCase(artifact), artifact));
  });

  await t.test("case-only score threshold", () => {
    const artifact = buildArtifact("official_baseline_prediction");
    const caseItem = buildEvaluatedCase(artifact);
    const evaluation = caseItem.evidenceGate.evaluation;
    const result = evaluateDetectionSlice({
      groundTruth: evaluation.groundTruth,
      predictions: evaluation.predictions,
      sampleToken,
      detectionName: "car",
      scoreThreshold: 0.99,
      matchThresholdMeters: 2,
      filterPolicy: evaluation.filterPolicy
    });
    Object.assign(evaluation, result, {
      scoreThreshold: 0.99,
      metricValue: result.recall,
      alertTriggered: true
    });
    assert.throws(
      () => validateCaseArtifactBinding(caseItem, artifact),
      expectsCode("CASE_EVALUATION_PROTOCOL_BINDING_MISMATCH")
    );
  });

  await t.test("case-only GT slice", () => {
    const artifact = buildArtifact("official_baseline_prediction");
    const caseItem = buildEvaluatedCase(artifact);
    caseItem.evidenceGate.evaluation.groundTruth[0].translation[0] = 20;
    const evaluation = caseItem.evidenceGate.evaluation;
    const result = evaluateDetectionSlice({
      groundTruth: evaluation.groundTruth,
      predictions: evaluation.predictions,
      sampleToken,
      detectionName: "car",
      scoreThreshold: 0.35,
      matchThresholdMeters: 2,
      filterPolicy: evaluation.filterPolicy
    });
    Object.assign(evaluation, result, { metricValue: result.recall, alertTriggered: true });
    assert.throws(
      () => validateCaseArtifactBinding(caseItem, artifact),
      expectsCode("CASE_EVALUATION_INPUT_BINDING_MISMATCH")
    );
  });

  await t.test("case-only prediction slice", () => {
    const artifact = buildArtifact("official_baseline_prediction");
    const caseItem = buildEvaluatedCase(artifact);
    const evaluation = caseItem.evidenceGate.evaluation;
    evaluation.predictions[0].translation[0] = 25;
    const result = evaluateDetectionSlice({
      groundTruth: evaluation.groundTruth,
      predictions: evaluation.predictions,
      sampleToken,
      detectionName: "car",
      scoreThreshold: 0.35,
      matchThresholdMeters: 2,
      filterPolicy: evaluation.filterPolicy
    });
    Object.assign(evaluation, result, { metricValue: result.recall, alertTriggered: true });
    assert.throws(
      () => validateCaseArtifactBinding(caseItem, artifact),
      expectsCode("CASE_EVALUATION_INPUT_BINDING_MISMATCH")
    );
  });
});
