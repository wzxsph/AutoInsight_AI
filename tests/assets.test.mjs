import test from "node:test";
import assert from "node:assert/strict";

import {
  buildDatasetAssets,
  buildSceneAssets,
  buildTargetReviewRows,
  getTargetReviewLabels,
  targetReviewLabels
} from "../app/assets.mjs";
import { cases } from "../app/data/cases.mjs";

const detectionCase = {
  id: "CASE-1",
  evidenceGate: {
    evaluation: {
      kind: "detection_slice",
      detectionName: "pedestrian",
      filterPolicy: { egoTranslation: [0, 0, 0] },
      groundTruth: [
        { token: "GT-TP", detectionName: "pedestrian", translation: [3, 4, 0], egoDistanceMeters: 5, visibilityToken: "4", numLidarPoints: 8, numRadarPoints: 1 },
        { token: "GT-FN", detectionName: "pedestrian", translation: [6, 8, 0], egoDistanceMeters: 10, visibilityToken: "2", numLidarPoints: 2, numRadarPoints: 0 }
      ],
      predictions: [
        { id: "PRED-TP", detectionName: "pedestrian", translation: [3.1, 4, 0], score: 0.91 },
        { id: "PRED-FP", detectionName: "pedestrian", translation: [0, 12, 0], score: 0.62 }
      ],
      matches: [{ groundTruthToken: "GT-TP", predictionId: "PRED-TP", centerDistanceMeters: 0.1 }],
      falseNegativeTokens: ["GT-FN"],
      falsePositiveIds: ["PRED-FP"]
    }
  }
};

test("buildTargetReviewRows exposes deterministic TP/FN/FP fields with anomalies first", () => {
  const rows = buildTargetReviewRows(detectionCase);

  assert.deepEqual(rows.map((row) => row.status), ["FN", "FP", "TP"]);
  assert.equal(rows[0].groundTruthToken, "GT-FN");
  assert.equal(rows[0].visibilityToken, "2");
  assert.equal(rows[0].numLidarPoints, 2);
  assert.equal(rows[1].predictionId, "PRED-FP");
  assert.equal(rows[1].egoDistanceMeters, 12);
  assert.equal(rows[2].matchDistanceMeters, 0.1);
  assert.equal(rows[2].predictionScore, 0.91);
  assert.equal(rows.every((row) => row.visualOverlayAvailable === false), true);
});

test("buildTargetReviewRows refuses to invent target details when arrays are unavailable", () => {
  assert.deepEqual(buildTargetReviewRows(cases[0]), []);
});

test("buildTargetReviewRows attaches visual evidence only when the evaluator row key matches", () => {
  const linkedCase = structuredClone(detectionCase);
  linkedCase.targetVisualEvidence = {
    rows: [{
      key: "FN:GT-FN:—",
      reviewability: "linked_camera_projection",
      views: [{ channel: "CAM_FRONT", asset: "./frame.jpg" }]
    }]
  };
  const rows = buildTargetReviewRows(linkedCase);

  assert.equal(rows.find((row) => row.status === "FN").visualOverlayAvailable, true);
  assert.equal(rows.find((row) => row.status === "FN").visualEvidence.views.length, 1);
  assert.equal(rows.find((row) => row.status === "FP").visualOverlayAvailable, false);
});

test("target review labels are a closed product enumeration", () => {
  assert.deepEqual(Object.keys(targetReviewLabels), [
    "unreviewed",
    "gt_valid",
    "gt_disputed",
    "threshold_related",
    "media_required",
    "undetermined"
  ]);
  assert.equal(getTargetReviewLabels("FN").gt_valid, "GT 位置 / 类别有效");
  assert.equal(getTargetReviewLabels("FP").gt_valid, "疑似漏标 / 存在真实目标");
  assert.equal(getTargetReviewLabels("TP").gt_valid, "GT / PRED 对应有效");
});

test("scene and dataset assets retain source and evidence boundaries", () => {
  const sceneAssets = buildSceneAssets(cases);
  const datasetAssets = buildDatasetAssets(cases);

  assert.equal(sceneAssets.length, cases.length);
  assert.equal(sceneAssets[0].level, "L2");
  assert.equal(datasetAssets.length, 4);
  assert.equal(datasetAssets.find((item) => item.id === "NUSCENES-V1.0-MINI").status, "NOT LOADED");
  assert.equal(datasetAssets.find((item) => item.id === "AUTOINSIGHT-DEMO-2026.07").status, "READY");
  assert.match(datasetAssets.find((item) => item.id === "AUTOINSIGHT-EVAL-FIXTURE").boundary, /不能代表真实模型性能/);
});
