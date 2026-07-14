import test from "node:test";
import assert from "node:assert/strict";

import {
  buildTargetVisualEvidence,
  projectBoxToCamera
} from "../scripts/lib/nuscenes-projection.mjs";

const camera = {
  channel: "CAM_FRONT",
  asset: "./camera.jpg",
  width: 400,
  height: 200,
  egoPose: { translation: [0, 0, 0], rotation: [1, 0, 0, 0] },
  calibratedSensor: {
    translation: [0, 0, 0],
    rotation: [1, 0, 0, 0],
    camera_intrinsic: [[100, 0, 200], [0, 100, 100], [0, 0, 1]]
  }
};

const visibleBox = {
  translation: [0, 0, 10],
  size: [2, 4, 2],
  rotation: [1, 0, 0, 0]
};

test("projectBoxToCamera derives a bounded 2D envelope from a calibrated 3D box", () => {
  const projection = projectBoxToCamera(visibleBox, camera);
  assert.ok(projection);
  assert.equal(projection.corners.length, 8);
  assert.equal(projection.edges.length, 12);
  assert.deepEqual(projection.bounds, { x: 177.78, y: 88.89, width: 44.44, height: 22.22 });
});

test("projectBoxToCamera refuses boxes behind the camera", () => {
  assert.equal(projectBoxToCamera({ ...visibleBox, translation: [0, 0, -10] }, camera), null);
});

test("buildTargetVisualEvidence binds each evaluator row to its available camera projection", () => {
  const evaluation = {
    groundTruth: [
      { token: "GT-FN", ...visibleBox },
      { token: "GT-TP", ...visibleBox, translation: [1, 0, 10] }
    ],
    falseNegativeTokens: ["GT-FN"],
    falsePositiveIds: ["PRED-FP"],
    matches: [{ groundTruthToken: "GT-TP", predictionId: "PRED-TP", centerDistanceMeters: 0.25 }]
  };
  const predictionRows = [
    { prediction_id: "PRED-FP", ...visibleBox, translation: [-1, 0, 10] },
    { prediction_id: "PRED-TP", ...visibleBox, translation: [1.1, 0, 10] }
  ];
  const result = buildTargetVisualEvidence({ evaluation, predictionRows, cameras: [camera] });

  assert.equal(result.rows.length, 3);
  assert.deepEqual(result.rows.map((row) => row.status), ["FN", "FP", "TP"]);
  assert.equal(result.rows.every((row) => row.reviewability === "linked_camera_projection"), true);
  assert.equal(result.rows.find((row) => row.status === "FN").views[0].groundTruthProjection !== null, true);
  assert.equal(result.rows.find((row) => row.status === "FP").views[0].predictionProjection !== null, true);
  assert.equal(result.rows.find((row) => row.status === "TP").views[0].predictionProjection !== null, true);
});
