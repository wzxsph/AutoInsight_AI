const BOX_EDGES = Object.freeze([
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7]
]);

function finiteVector(value, length) {
  return Array.isArray(value) && value.length === length && value.every(Number.isFinite);
}

function normalizeQuaternion(quaternion) {
  if (!finiteVector(quaternion, 4)) return null;
  const length = Math.hypot(...quaternion);
  if (!length) return null;
  return quaternion.map((value) => value / length);
}

function conjugateQuaternion(quaternion) {
  return [quaternion[0], -quaternion[1], -quaternion[2], -quaternion[3]];
}

function rotateVector(quaternion, vector) {
  const [w, x, y, z] = quaternion;
  const [vx, vy, vz] = vector;
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx)
  ];
}

function subtract(left, right) {
  return left.map((value, index) => value - right[index]);
}

function add(left, right) {
  return left.map((value, index) => value + right[index]);
}

function boxCorners(box) {
  if (
    !finiteVector(box?.translation, 3) ||
    !finiteVector(box?.size, 3)
  ) return [];
  const rotation = normalizeQuaternion(box.rotation);
  if (!rotation) return [];

  // nuScenes stores size as [width, length, height]. Its box frame uses
  // x=length, y=width and z=height before the box quaternion is applied.
  const [width, length, height] = box.size;
  const localCorners = [
    [length / 2, width / 2, height / 2],
    [length / 2, -width / 2, height / 2],
    [-length / 2, -width / 2, height / 2],
    [-length / 2, width / 2, height / 2],
    [length / 2, width / 2, -height / 2],
    [length / 2, -width / 2, -height / 2],
    [-length / 2, -width / 2, -height / 2],
    [-length / 2, width / 2, -height / 2]
  ];
  return localCorners.map((corner) => add(rotateVector(rotation, corner), box.translation));
}

function globalToCamera(point, camera) {
  const egoRotation = normalizeQuaternion(camera?.egoPose?.rotation);
  const sensorRotation = normalizeQuaternion(camera?.calibratedSensor?.rotation);
  if (
    !egoRotation || !sensorRotation ||
    !finiteVector(camera?.egoPose?.translation, 3) ||
    !finiteVector(camera?.calibratedSensor?.translation, 3)
  ) return null;
  const egoPoint = rotateVector(conjugateQuaternion(egoRotation), subtract(point, camera.egoPose.translation));
  return rotateVector(
    conjugateQuaternion(sensorRotation),
    subtract(egoPoint, camera.calibratedSensor.translation)
  );
}

function round(value, digits = 2) {
  return Number(value.toFixed(digits));
}

export function projectBoxToCamera(box, camera) {
  const intrinsic = camera?.calibratedSensor?.camera_intrinsic;
  const width = Number(camera?.width);
  const height = Number(camera?.height);
  if (
    !Array.isArray(intrinsic) || intrinsic.length !== 3 ||
    !intrinsic.every((row) => finiteVector(row, 3)) ||
    !Number.isFinite(width) || !Number.isFinite(height)
  ) return null;

  const cameraCorners = boxCorners(box).map((corner) => globalToCamera(corner, camera));
  if (cameraCorners.length !== 8 || cameraCorners.some((corner) => !corner || corner[2] <= 0.1)) return null;

  const [fx, skew, cx] = intrinsic[0];
  const [, fy, cy] = intrinsic[1];
  const projectedCorners = cameraCorners.map(([x, y, z]) => [
    (fx * x + skew * y) / z + cx,
    fy * y / z + cy
  ]);
  const rawLeft = Math.min(...projectedCorners.map(([x]) => x));
  const rawTop = Math.min(...projectedCorners.map(([, y]) => y));
  const rawRight = Math.max(...projectedCorners.map(([x]) => x));
  const rawBottom = Math.max(...projectedCorners.map(([, y]) => y));
  if (rawRight < 0 || rawBottom < 0 || rawLeft > width || rawTop > height) return null;

  const left = Math.max(0, rawLeft);
  const top = Math.max(0, rawTop);
  const right = Math.min(width, rawRight);
  const bottom = Math.min(height, rawBottom);
  if (right - left < 2 || bottom - top < 2) return null;

  const centerOffset = Math.hypot(
    (left + right) / 2 - width / 2,
    (top + bottom) / 2 - height / 2
  ) / Math.hypot(width / 2, height / 2);
  const visibleAreaRatio = ((right - left) * (bottom - top)) / (width * height);
  return {
    bounds: {
      x: round(left),
      y: round(top),
      width: round(right - left),
      height: round(bottom - top)
    },
    corners: projectedCorners.map(([x, y]) => [round(x), round(y)]),
    edges: BOX_EDGES,
    visibleAreaRatio: round(visibleAreaRatio, 6),
    qualityScore: round(visibleAreaRatio * 8 - centerOffset, 6)
  };
}

function normalizePrediction(row) {
  if (!row) return null;
  return {
    translation: row.translation,
    size: row.size,
    rotation: row.rotation
  };
}

export function buildTargetVisualEvidence({ evaluation, predictionRows, cameras }) {
  const groundTruthByToken = new Map(evaluation.groundTruth.map((item) => [item.token, item]));
  const predictionById = new Map(predictionRows.map((item) => [item.prediction_id, item]));
  const targets = [
    ...evaluation.falseNegativeTokens.map((groundTruthToken) => ({ status: "FN", groundTruthToken, predictionId: null, matchDistanceMeters: null })),
    ...evaluation.falsePositiveIds.map((predictionId) => ({ status: "FP", groundTruthToken: null, predictionId, matchDistanceMeters: null })),
    ...evaluation.matches.map((match) => ({
      status: "TP",
      groundTruthToken: match.groundTruthToken,
      predictionId: match.predictionId,
      matchDistanceMeters: match.centerDistanceMeters
    }))
  ];

  const rows = targets.map((target) => {
    const groundTruth = groundTruthByToken.get(target.groundTruthToken);
    const prediction = normalizePrediction(predictionById.get(target.predictionId));
    const views = cameras.map((camera) => {
      const groundTruthProjection = groundTruth ? projectBoxToCamera(groundTruth, camera) : null;
      const predictionProjection = prediction ? projectBoxToCamera(prediction, camera) : null;
      if (!groundTruthProjection && !predictionProjection) return null;
      const qualityScore = Math.max(
        groundTruthProjection?.qualityScore ?? -10,
        predictionProjection?.qualityScore ?? -10
      ) + (groundTruthProjection && predictionProjection ? 0.25 : 0);
      return {
        channel: camera.channel,
        asset: camera.asset,
        width: camera.width,
        height: camera.height,
        groundTruthProjection,
        predictionProjection,
        qualityScore: round(qualityScore, 6)
      };
    }).filter(Boolean).sort((left, right) => right.qualityScore - left.qualityScore || left.channel.localeCompare(right.channel));

    return {
      key: `${target.status}:${target.groundTruthToken ?? "—"}:${target.predictionId ?? "—"}`,
      status: target.status,
      groundTruthToken: target.groundTruthToken,
      predictionId: target.predictionId,
      matchDistanceMeters: target.matchDistanceMeters,
      reviewability: views.length ? "linked_camera_projection" : "camera_projection_unavailable",
      primaryChannel: views[0]?.channel ?? null,
      views
    };
  });

  return {
    schemaVersion: "autoinsight.target-visual-evidence.v1",
    source: "nuScenes synchronized camera frames + calibrated_sensor + ego_pose",
    coordinateFrame: "nuScenes global 3D box projected into camera image plane",
    overlayMeaning: "2D envelopes derived from projected 3D boxes; not native 2D annotations",
    rows
  };
}
