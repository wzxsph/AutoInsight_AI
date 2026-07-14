import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { evaluateDetectionSlice } from "../app/evaluation.mjs";
import {
  sha256Canonical,
  validateCaseArtifactBinding,
  validatePredictionArtifactIntegrity
} from "./lib/prediction-integrity.mjs";
import { buildTargetVisualEvidence } from "./lib/nuscenes-projection.mjs";

const datasetDirectory = fileURLToPath(new URL("../data/external/nuscenes/dataset/", import.meta.url));
const tableDirectory = `${datasetDirectory}v1.0-mini/`;
const predictionPath = fileURLToPath(new URL("../data/external/nuscenes/predictions/pointpillars-val.json", import.meta.url));
const outputDirectory = fileURLToPath(new URL("../app/assets/open-data/", import.meta.url));
const sourceUrl = "https://www.nuscenes.org/data/detection-pointpillars.zip";
const sourceArchiveSha256 = "c2357c341ffde7386898f1fa4d6e7a5fa104cfdb1cb0ad891a6789bf1947b9a5";
const sourceMemberSha256 = "6ab3a283f06ae165e4ba894d85d2bcb0e89ae12b1c7716d8570e07559fc14588";
const sampleToken = "d8251bbc2105497ab8ec80827d4429aa";
const expectedSceneToken = "325cef682f064c55a255f2625c533b75";
const detectionName = "pedestrian";
const scoreThreshold = 0.35;
const matchThresholdMeters = 2;
const alertThreshold = 0.8;

async function readJson(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") {
      throw new Error(`Required open-data input is missing (${path}). Run the nuScenes and PointPillars download commands first.`);
    }
    throw error;
  }
}

async function readPredictionEnvelope(path, targetSampleToken) {
  let prefix = "";
  for await (const chunk of createReadStream(path, { encoding: "utf8", highWaterMark: 64 * 1024 })) {
    prefix += chunk;
    const resultsIndex = prefix.indexOf('"results"');
    if (resultsIndex >= 0) {
      const metaJson = `${prefix.slice(0, resultsIndex).replace(/,\s*$/, "")}}`;
      const envelope = JSON.parse(metaJson);
      prefix = "";

      const marker = `"${targetSampleToken}": [`;
      let carry = "";
      let collecting = false;
      let arrayText = "";
      let depth = 0;
      let inString = false;
      let escaped = false;

      for await (const dataChunk of createReadStream(path, { encoding: "utf8", highWaterMark: 1024 * 1024 })) {
        let data = `${carry}${dataChunk}`;
        carry = "";
        if (!collecting) {
          const markerIndex = data.indexOf(marker);
          if (markerIndex < 0) {
            carry = data.slice(-(marker.length - 1));
            continue;
          }
          collecting = true;
          data = data.slice(markerIndex + marker.length - 1);
        }

        for (const character of data) {
          arrayText += character;
          if (inString) {
            if (escaped) escaped = false;
            else if (character === "\\") escaped = true;
            else if (character === '"') inString = false;
            continue;
          }
          if (character === '"') {
            inString = true;
            continue;
          }
          if (character === "[") depth += 1;
          else if (character === "]") depth -= 1;
          if (depth === 0) {
            return { meta: envelope.meta, sampleRows: JSON.parse(arrayText) };
          }
        }
      }
      throw new Error(`Prediction array for sample ${targetSampleToken} is truncated.`);
    }
    if (prefix.length > 1024 * 1024) {
      throw new Error("Prediction artifact header is larger than expected.");
    }
  }
  throw new Error("Prediction artifact does not contain a results object.");
}

function categoryToDetectionName(category) {
  if ([
    "human.pedestrian.adult",
    "human.pedestrian.child",
    "human.pedestrian.construction_worker",
    "human.pedestrian.police_officer"
  ].includes(category)) return "pedestrian";
  if (category === "vehicle.bicycle") return "bicycle";
  if (["vehicle.bus.bendy", "vehicle.bus.rigid"].includes(category)) return "bus";
  if (category === "vehicle.car") return "car";
  if (category === "vehicle.construction") return "construction_vehicle";
  if (category === "vehicle.motorcycle") return "motorcycle";
  if (category === "movable_object.barrier") return "barrier";
  if (category === "movable_object.trafficcone") return "traffic_cone";
  if (category === "vehicle.trailer") return "trailer";
  if (category === "vehicle.truck") return "truck";
  return null;
}

function sha256Buffer(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function sha256File(path) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const input = createReadStream(path);
    input.on("error", reject);
    input.on("data", (chunk) => hash.update(chunk));
    input.on("end", () => resolve(hash.digest("hex")));
  });
}

const predictionBytes = await stat(predictionPath).then((value) => value.size).catch(() => 0);
if (predictionBytes !== 895_962_772) {
  throw new Error(`Official PointPillars val member size mismatch: ${predictionBytes}. Run \`npm run data:pointpillars:download\`.`);
}
const verifiedSourceMemberSha256 = await sha256File(predictionPath);
if (verifiedSourceMemberSha256 !== sourceMemberSha256) {
  throw new Error(`Official PointPillars val member SHA-256 mismatch: ${verifiedSourceMemberSha256}.`);
}

const [
  predictionEnvelope,
  samples,
  scenes,
  logs,
  sampleData,
  egoPoses,
  sensors,
  calibratedSensors,
  annotations,
  instances,
  categories
] = await Promise.all([
  readPredictionEnvelope(predictionPath, sampleToken),
  readJson(`${tableDirectory}sample.json`),
  readJson(`${tableDirectory}scene.json`),
  readJson(`${tableDirectory}log.json`),
  readJson(`${tableDirectory}sample_data.json`),
  readJson(`${tableDirectory}ego_pose.json`),
  readJson(`${tableDirectory}sensor.json`),
  readJson(`${tableDirectory}calibrated_sensor.json`),
  readJson(`${tableDirectory}sample_annotation.json`),
  readJson(`${tableDirectory}instance.json`),
  readJson(`${tableDirectory}category.json`)
]);

const sample = samples.find((item) => item.token === sampleToken);
const scene = scenes.find((item) => item.token === sample?.scene_token);
const log = logs.find((item) => item.token === scene?.log_token);
if (!sample || !scene || sample.scene_token !== expectedSceneToken || scene.name !== "scene-0916" || !log) {
  throw new Error("Pinned mini_val scene-0916 sample or log metadata changed.");
}

const sensorByToken = new Map(sensors.map((item) => [item.token, item]));
const calibrationByToken = new Map(calibratedSensors.map((item) => [item.token, item]));
const sampleChannels = sampleData
  .filter((item) => item.sample_token === sampleToken && item.is_key_frame)
  .map((item) => ({
    ...item,
    channel: sensorByToken.get(calibrationByToken.get(item.calibrated_sensor_token)?.sensor_token)?.channel,
    modality: sensorByToken.get(calibrationByToken.get(item.calibrated_sensor_token)?.sensor_token)?.modality
  }));
const lidarFrame = sampleChannels.find((item) => item.channel === "LIDAR_TOP");
const egoPose = egoPoses.find((item) => item.token === lidarFrame?.ego_pose_token);
const cameraFrames = sampleChannels
  .filter((item) => item.modality === "camera")
  .sort((left, right) => left.channel.localeCompare(right.channel));
if (!egoPose || sampleChannels.length !== 12 || cameraFrames.length !== 6) {
  throw new Error("Pinned sample must expose LIDAR_TOP ego pose and 12 synchronized keyframe channels.");
}

const filterPolicy = {
  pointFilter: "num_lidar_pts + num_radar_pts > 0",
  classRangeMeters: 40,
  coordinateFrame: "global_with_ego_range_filter",
  egoTranslation: egoPose.translation,
  categoryMapping: "nuScenes category_to_detection_name v1",
  bikeRackFilter: "not_applicable_for_pedestrian_scope"
};

const instanceByToken = new Map(instances.map((item) => [item.token, item]));
const categoryByToken = new Map(categories.map((item) => [item.token, item]));
const groundTruth = annotations
  .filter((item) => item.sample_token === sampleToken)
  .map((item) => {
    const instance = instanceByToken.get(item.instance_token);
    const category = categoryByToken.get(instance?.category_token);
    return { item, detectionName: categoryToDetectionName(category?.name) };
  })
  .filter((entry) => entry.detectionName === detectionName)
  .map(({ item }) => ({
    token: item.token,
    sampleToken,
    detectionName,
    translation: item.translation,
    size: item.size,
    rotation: item.rotation,
    visibilityToken: item.visibility_token,
    numLidarPoints: item.num_lidar_pts,
    numRadarPoints: item.num_radar_pts,
    egoDistanceMeters: Number(Math.hypot(
      item.translation[0] - egoPose.translation[0],
      item.translation[1] - egoPose.translation[1]
    ).toFixed(3))
  }))
  .sort((left, right) => left.token.localeCompare(right.token));

const sourceRows = predictionEnvelope.sampleRows;
if (!Array.isArray(sourceRows)) {
  throw new Error("Official PointPillars val artifact does not contain the pinned mini_val sample.");
}
const predictionRows = sourceRows
  .filter((item) => item.detection_name === detectionName)
  .map((item, index) => ({
    prediction_id: `PP-${sampleToken.slice(0, 8)}-${detectionName}-${String(index + 1).padStart(3, "0")}`,
    ...item
  }));
const predictions = predictionRows.map((item) => ({
  id: item.prediction_id,
  sampleToken: item.sample_token,
  detectionName: item.detection_name,
  translation: item.translation,
  score: item.detection_score
}));

const evaluation = evaluateDetectionSlice({
  groundTruth,
  predictions,
  sampleToken,
  detectionName,
  scoreThreshold,
  matchThresholdMeters,
  filterPolicy
});
if (
  evaluation.groundTruthCount !== 22 ||
  evaluation.predictionCount !== 12 ||
  evaluation.matchedCount !== 11 ||
  evaluation.falseNegativeCount !== 11 ||
  evaluation.falsePositiveCount !== 1 ||
  evaluation.recall !== 0.5 ||
  evaluation.precision !== 0.9167
) {
  throw new Error(`Pinned PointPillars pedestrian slice changed: ${JSON.stringify(evaluation)}`);
}

const evaluationProtocol = {
  id: "autoinsight.nuscenes-single-sample-detection.v1",
  task: "3d_object_detection",
  sampleToken,
  classScope: [detectionName],
  filterPolicy,
  scoreThreshold,
  matcher: {
    type: "greedy_score_ordered_one_to_one",
    distance: "center_distance_2d",
    maxDistanceMeters: matchThresholdMeters
  },
  alertRule: {
    metric: "single_frame_class_recall",
    operator: "<",
    threshold: alertThreshold,
    status: "pilot_product_guardrail_hypothesis"
  },
  benchmarkClaim: "none",
  officialMetricNote: "This product gate is not nuScenes mAP or NDS."
};
const groundTruthSliceSha256 = sha256Canonical(groundTruth);
const predictionSliceSha256 = sha256Canonical(predictionRows);
const protocolSha256 = sha256Canonical(evaluationProtocol);

const compactArtifact = {
  schemaVersion: "autoinsight.prediction-artifact.v1",
  artifactId: `PA-NUSC-POINTPILLARS-VAL-${sampleToken.slice(0, 8)}-PEDESTRIAN-v1`,
  origin: {
    kind: "official_baseline_prediction",
    displayName: "nuScenes official PointPillars detection baseline prediction",
    isRealModelOutput: true,
    usesGroundTruth: false,
    claimScope: "single_sample_product_gate",
    notForBenchmark: true
  },
  producer: {
    name: "nuScenes / Motional official detection baseline artifact",
    version: "PointPillars val result member dated 2019-09-05"
  },
  modelRef: {
    family: "PointPillars",
    checkpoint: null,
    checkpointStatus: "not_published_in_artifact",
    config: null,
    configStatus: "not_published_in_artifact"
  },
  sourceArtifact: {
    url: sourceUrl,
    archiveBytes: 763_421_514,
    archiveSha256: sourceArchiveSha256,
    etag: "e62c1ff10daed90263e4f0c459765812-92",
    lastModified: "2021-04-24",
    member: "pointpillars-val.json",
    memberBytes: 895_962_772,
    memberCrc32: "c571cda2",
    memberSha256: sourceMemberSha256
  },
  datasetRef: {
    provider: "Motional nuScenes",
    version: "v1.0-mini",
    split: "mini_val",
    sceneName: scene.name,
    sceneSamples: scene.nbr_samples,
    sceneToken: scene.token,
    sampleToken,
    groundTruth: {
      table: "sample_annotation",
      sliceSha256: groundTruthSliceSha256
    }
  },
  disclosure: "Official PointPillars model output from the nuScenes val artifact. Exact checkpoint and config are not published; this compact slice is not a benchmark result.",
  evaluationInputs: { groundTruth },
  predictionPayload: {
    format: "nuscenes-detection-results-v1",
    coordinateFrame: "global",
    formatReference: "https://github.com/nutonomy/nuscenes-devkit/blob/master/python-sdk/nuscenes/eval/detection/README.md",
    meta: predictionEnvelope.meta,
    results: { [sampleToken]: predictionRows }
  },
  evaluationProtocol,
  integrity: {
    groundTruthSliceSha256,
    predictionSliceSha256,
    protocolSha256
  },
  limitations: [
    "The source artifact does not publish the exact checkpoint/config hash.",
    "Only one mini_val sample and one class are retained in this compact local artifact.",
    "The product alert threshold is not an official nuScenes benchmark threshold."
  ]
};
validatePredictionArtifactIntegrity(compactArtifact);
const compactArtifactSha256 = sha256Canonical(compactArtifact);

await mkdir(outputDirectory, { recursive: true });
const assets = [];
for (const frame of cameraFrames) {
  const extension = frame.filename.split(".").pop();
  const filename = `nuscenes-scene-0916-${sampleToken.slice(0, 8)}-${frame.channel.toLowerCase().replaceAll("_", "-")}.${extension}`;
  const destinationPath = `${outputDirectory}${filename}`;
  await copyFile(`${datasetDirectory}${frame.filename}`, destinationPath);
  const buffer = await readFile(destinationPath);
  assets.push({
    channel: frame.channel,
    token: frame.token,
    filename,
    sourceFilename: frame.filename,
    width: frame.width,
    height: frame.height,
    bytes: buffer.length,
    sha256: sha256Buffer(buffer)
  });
}
const frontAsset = assets.find((item) => item.channel === "CAM_FRONT");
if (!frontAsset) throw new Error("Pinned PointPillars sample CAM_FRONT frame is missing.");
const assetByToken = new Map(assets.map((item) => [item.token, item]));
const egoPoseByToken = new Map(egoPoses.map((item) => [item.token, item]));
const targetVisualEvidence = buildTargetVisualEvidence({
  evaluation: { ...evaluation, groundTruth },
  predictionRows,
  cameras: cameraFrames.map((frame) => {
    const asset = assetByToken.get(frame.token);
    return {
      channel: frame.channel,
      asset: `./assets/open-data/${asset.filename}`,
      width: frame.width,
      height: frame.height,
      egoPose: egoPoseByToken.get(frame.ego_pose_token),
      calibratedSensor: calibrationByToken.get(frame.calibrated_sensor_token)
    };
  })
});

const caseItem = {
  id: "OD-NUSC-0916-POINTPILLARS-0001",
  title: "停车设施内部道路｜Pedestrian 单帧召回门禁触发 · 官方 PointPillars",
  scene: "停车设施内部道路 / 泊车区 / VRU 密集交互",
  eventType: "Dense pedestrian interaction（密集行人交互）",
  caseType: "官方基线评测 Case",
  severity: "L2",
  status: "评测现象待人工复核",
  timestamp: new Date(sample.timestamp / 1000).toISOString(),
  vehicle: `nuScenes ${log.vehicle}`,
  modelVersion: "PointPillars official baseline artifact · checkpoint/config 未公开",
  datasetVersion: "nuScenes v1.0-mini · mini_val",
  tags: ["真实开放数据", "官方 Baseline Prediction", "mini_val", "Pedestrian", "3D Detection", "Recall@2m", "L2 评测现象"],
  scenarioTaxonomy: {
    standard: "GB/T 46896-2025 / ISO 34501:2022",
    abstractionLevel: "具体场景（实采记录 / Concrete recorded scenario）",
    scenery: "停车设施内部道路｜路侧泊车区｜自行车停放设施",
    environmentalConditions: "日间｜Singapore queenstown｜本地时间约 15:37",
    dynamicElements: "VRU：多名行人｜停放自行车/摩托车｜公交车与泊车车辆",
    egoBehavior: "停车设施内部通行｜当前契约未读取 CAN，运动状态不作推断",
    triggerEvent: "密集 VRU 场景进入 pedestrian 单帧评测切片",
    systemPhenomenon: "官方 PointPillars prediction 在固定产品协议下 pedestrian recall@2m = 50.0%",
    evidenceMaturity: "L2 真实 baseline 评测现象已观测｜根因未确认"
  },
  evidenceGate: {
    level: "L2",
    inputs: {
      groundTruth: { status: "ready", label: "Ground truth", detail: `${evaluation.rawGroundTruthCount} raw → ${evaluation.groundTruthCount} 个有点且 40 m 内 pedestrian` },
      prediction: { status: "ready", label: "Model prediction", detail: `${evaluation.rawPredictionCount} raw → ${evaluation.predictionCount} 个 score ≥ ${scoreThreshold} 且 40 m 内 prediction` },
      matchPolicy: { status: "ready", label: "Match policy", detail: `官方类别映射｜GT 有点｜40 m｜2D center distance ≤ ${matchThresholdMeters} m` },
      metric: { status: "ready", label: "Alert metric", detail: `single-frame pedestrian recall@2m｜50.0% < 80% 试点门槛` }
    },
    disclosure: {
      type: "official_baseline_prediction",
      badge: "REAL SCENE + OFFICIAL BASELINE PREDICTION",
      text: "nuScenes 官方 PointPillars baseline 的真实 LiDAR 模型 prediction artifact；checkpoint/配置未公开。该单帧产品切片不代表官方 mAP/NDS、模型整体性能或量产系统。"
    },
    lineage: {
      groundTruth: {
        artifactId: `NUSC-GT-${sampleToken}-PEDESTRIAN`,
        sourceType: "public_ground_truth",
        datasetVersion: "nuScenes v1.0-mini",
        sliceSha256: groundTruthSliceSha256
      },
      prediction: {
        artifactId: compactArtifact.artifactId,
        sourceType: "official_baseline_prediction",
        modelRef: compactArtifact.modelRef,
        claimScope: "single_sample_product_gate",
        payloadFile: "nuscenes-pointpillars-artifact.json",
        payloadSha256: compactArtifactSha256,
        sourceArchiveSha256,
        sourceMemberSha256,
        sampleToken
      },
      protocol: {
        artifactId: evaluationProtocol.id,
        owner: "感知评测",
        version: "1.0",
        protocolSha256
      }
    },
    evaluation: {
      kind: "detection_slice",
      metricName: "single-frame pedestrian recall@2m",
      metricValue: evaluation.recall,
      metricUnit: "ratio",
      alertOperator: "<",
      alertThreshold,
      alertTriggered: evaluation.recall < alertThreshold,
      sampleToken,
      detectionName,
      scoreThreshold,
      matchThresholdMeters,
      filterPolicy,
      rawGroundTruthCount: evaluation.rawGroundTruthCount,
      rawPredictionCount: evaluation.rawPredictionCount,
      groundTruthCount: evaluation.groundTruthCount,
      predictionCount: evaluation.predictionCount,
      matchedCount: evaluation.matchedCount,
      falseNegativeCount: evaluation.falseNegativeCount,
      falsePositiveCount: evaluation.falsePositiveCount,
      recall: evaluation.recall,
      precision: evaluation.precision,
      meanTranslationErrorMeters: evaluation.meanTranslationErrorMeters,
      matches: evaluation.matches,
      falseNegativeTokens: evaluation.falseNegativeTokens,
      falsePositiveIds: evaluation.falsePositiveIds,
      groundTruth,
      predictions
    }
  },
  provenance: {
    provider: "Motional nuScenes",
    dataset: "nuScenes v1.0-mini · mini_val",
    license: "CC BY-NC-SA 4.0 + nuScenes Dataset Terms",
    sourceUrl: "https://www.nuscenes.org/nuscenes",
    sceneName: scene.name,
    sceneSamples: scene.nbr_samples,
    sceneToken: scene.token,
    sampleToken,
    logToken: log.token,
    location: log.location,
    officialBaseline: {
      sourceUrl,
      archiveSha256: sourceArchiveSha256,
      member: "pointpillars-val.json",
      memberSha256: sourceMemberSha256,
      modelFamily: "PointPillars",
      checkpointStatus: "not_published_in_artifact"
    }
  },
  visual: {
    variant: "open-data",
    targetLabel: "PEDESTRIAN EVAL SLICE",
    detectionLabel: `${evaluation.matchedCount} TP · ${evaluation.falseNegativeCount} FN · ${evaluation.falsePositiveCount} FP`,
    timeLabel: "MINI_VAL · KEYFRAME",
    environmentLabel: "Singapore · parking facility",
    asset: `./assets/open-data/${frontAsset.filename}`,
    sourceTitle: "mini_val 六路实采关键帧（原始媒体）",
    sensorLabel: "nuScenes · 6 Camera synchronized · PointPillars uses LiDAR",
    gallery: assets.map((asset) => ({
      label: `${asset.channel} · ${asset.width}×${asset.height}`,
      asset: `./assets/open-data/${asset.filename}`
    }))
  },
  targetVisualEvidence,
  summary: "nuScenes mini_val 的真实停车设施道路关键帧叠加官方 PointPillars val prediction。确定性 evaluator 执行类别映射、有点过滤、40 m 范围、score ≥ 0.35 与 2 m 中心距离匹配，观察到 pedestrian 单帧召回门禁触发。",
  metrics: [
    { label: "Pedestrian GT", value: String(evaluation.groundTruthCount), unit: "个", tone: "success" },
    { label: "Prediction", value: String(evaluation.predictionCount), unit: "个", tone: "warning" },
    { label: "Recall@2m", value: (evaluation.recall * 100).toFixed(1), unit: "%", tone: "danger" },
    { label: "Precision@2m", value: (evaluation.precision * 100).toFixed(1), unit: "%", tone: "warning" }
  ],
  timeline: [
    { time: "SOURCE", title: "官方 baseline artifact 已校验", detail: `ZIP SHA ${sourceArchiveSha256.slice(0, 12)}…｜val member SHA ${sourceMemberSha256.slice(0, 12)}…`, tone: "success" },
    { time: "FILTER", title: "本地过滤协议已确定性执行", detail: `${evaluation.rawGroundTruthCount} raw GT → ${evaluation.groundTruthCount} eligible；${evaluation.rawPredictionCount} raw PRED → ${evaluation.predictionCount} eligible`, tone: "normal" },
    { time: "MATCH", title: "同类 2 m 中心距离匹配", detail: `${evaluation.matchedCount} TP / ${evaluation.falseNegativeCount} FN / ${evaluation.falsePositiveCount} FP；mean translation error ${evaluation.meanTranslationErrorMeters} m`, tone: "warning" },
    { time: "GATE", title: "Pedestrian 单帧召回门禁触发", detail: "50.0% < 80% 试点门槛；进入人工复核，不升级为根因", tone: "danger" }
  ],
  evidence: [
    {
      id: "E-PP-01",
      source: "nuScenes mini_val scene/sample",
      time: `${scene.name} / ${sampleToken}`,
      value: `${scene.nbr_samples} keyframes / 12 synchronized channels`,
      observation: "真实实采停车设施道路场景；场景描述包含多名行人、公交车、停放自行车与摩托车。"
    },
    {
      id: "E-PP-02",
      source: "Official PointPillars val artifact",
      time: "pointpillars-val.json",
      value: `LiDAR=true / member SHA ${sourceMemberSha256.slice(0, 12)}…`,
      observation: "Prediction 来自 nuScenes 官方 baseline 结果包；artifact 不提供精确 checkpoint/config。"
    },
    {
      id: "E-PP-03",
      source: "Versioned local evaluation protocol",
      time: evaluationProtocol.id,
      value: `points>0 / range≤40m / score≥${scoreThreshold} / center≤${matchThresholdMeters}m`,
      observation: "GT 与 prediction 都基于 LIDAR_TOP ego pose 执行类别距离过滤；协议 hash 可追溯。"
    },
    {
      id: "E-PP-04",
      source: "Deterministic evaluator",
      time: sampleToken,
      value: `${evaluation.matchedCount} TP / ${evaluation.falseNegativeCount} FN / ${evaluation.falsePositiveCount} FP`,
      observation: `Pedestrian recall ${(evaluation.recall * 100).toFixed(1)}%，precision ${(evaluation.precision * 100).toFixed(1)}%，不是官方 mAP/NDS。`
    },
    {
      id: "E-PP-05",
      source: "Product evidence gate",
      time: "L2 observation",
      value: "recall 50.0% < pilot alert 80%",
      observation: "产品试点门槛被触发，只能判定该 sample/class 的评测现象待复核。"
    }
  ],
  analysisHeadline: "确定性重算确认官方 PointPillars prediction 在该 mini_val 单帧的 pedestrian 召回门禁被触发；这是待复核的评测现象，不是根因或整体性能结论。",
  hypotheses: [
    {
      title: "固定产品协议下 pedestrian FN 数量触发 L2 评测门禁",
      level: "已重算现象",
      evidenceRefs: ["E-PP-02", "E-PP-03", "E-PP-04", "E-PP-05"],
      caveat: "只对当前 sample/class/threshold 成立；不等于官方 benchmark 或模型整体退化。"
    },
    {
      title: "Score 阈值与可见度分层可能改变该切片的 FN 分布",
      level: "待复核假设",
      evidenceRefs: ["E-PP-01", "E-PP-03", "E-PP-04"],
      caveat: "必须做阈值敏感性、visibility/点数分层和逐 token 可视化，当前不能归因。"
    }
  ],
  tasks: [
    {
      id: "TASK-EVAL-PP-0916",
      type: "模型评测",
      owner: "感知评测",
      priority: "P0",
      title: "执行 score threshold 与可见度分层敏感性复核",
      acceptance: "固定 GT 与 2 m matcher，对 score=0.10/0.20/0.35 分层输出 TP/FN/FP，并记录 visibility 与点数分布。",
      evidenceRefs: ["E-PP-03", "E-PP-04", "E-PP-05"]
    },
    {
      id: "TASK-REVIEW-PP-0916",
      type: "证据复核",
      owner: "感知算法",
      priority: "P0",
      title: "逐 token 复核 11 个 pedestrian FN 与 1 个 FP",
      acceptance: "每个 token 记录图像/点云可见性、GT 合法性和 prediction score；只标注现象，不确认未经实验的根因。",
      evidenceRefs: ["E-PP-01", "E-PP-02", "E-PP-04", "E-PP-05"]
    },
    {
      id: "TASK-LINEAGE-PP-0916",
      type: "模型谱系",
      owner: "数据工程",
      priority: "P1",
      title: "补齐可复现 checkpoint/config 或登记不可获得状态",
      acceptance: "若无法获得精确 checkpoint/config hash，保留 official artifact SHA、model family 与 unavailable 原因，禁止伪造版本。",
      evidenceRefs: ["E-PP-02", "E-PP-03"]
    }
  ],
  limitations: [
    "Prediction 真实来自 nuScenes 官方 PointPillars baseline artifact，但该 artifact 未发布精确 checkpoint/config hash。",
    "当前只评价一个 mini_val sample 的 pedestrian 类别；产品 80% 门槛是待用户/业务验证的试点假设。",
    "单帧 recall/precision 不是 nuScenes 官方 mAP、NDS、排行榜成绩，也不能代表模型整体或任何量产系统。",
    "目标复核中的框是基于 nuScenes 标定参数把 3D GT/prediction 投影到相机平面的 2D 包络，不是原生 2D 标注；原始媒体标签仍展示无叠加画面。",
    "L2 只确认协议下的评测现象；根因与改模收益必须由工程师通过对照实验 artifact 升级至 L3。"
  ]
};

validateCaseArtifactBinding(caseItem, compactArtifact);
await Promise.all([
  writeFile(`${outputDirectory}nuscenes-pointpillars-artifact.json`, `${JSON.stringify(compactArtifact, null, 2)}\n`),
  writeFile(`${outputDirectory}nuscenes-pointpillars-case.json`, `${JSON.stringify(caseItem, null, 2)}\n`),
  writeFile(`${outputDirectory}nuscenes-pointpillars-manifest.json`, `${JSON.stringify({
    sourceUrl,
    sourceArchiveSha256,
    sourceMemberSha256,
    sampleToken,
    sceneToken: scene.token,
    evaluation: {
      ...evaluation,
      groundTruth: undefined,
      predictions: undefined
    },
    assets
  }, null, 2)}\n`)
]);

console.log("nuScenes official PointPillars mini_val case imported.");
console.log(`Case: ${caseItem.id} / ${scene.name} / ${sampleToken}`);
console.log(`Filter: ${evaluation.rawGroundTruthCount} raw GT -> ${evaluation.groundTruthCount}; ${evaluation.rawPredictionCount} raw predictions -> ${evaluation.predictionCount}`);
console.log(`Metric: ${evaluation.matchedCount} TP / ${evaluation.falseNegativeCount} FN / ${evaluation.falsePositiveCount} FP / recall ${(evaluation.recall * 100).toFixed(1)}% / precision ${(evaluation.precision * 100).toFixed(1)}%`);
console.log(`Artifact canonical SHA-256: ${compactArtifactSha256}; checkpoint/config: not published`);
