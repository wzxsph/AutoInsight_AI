import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { evaluateDetectionSlice } from "../app/evaluation.mjs";
import {
  sha256Canonical,
  validateCaseArtifactBinding,
  validatePredictionArtifactIntegrity
} from "./lib/prediction-integrity.mjs";

const tableDirectory = fileURLToPath(new URL("../data/external/nuscenes/dataset/v1.0-mini/", import.meta.url));
const outputDirectory = fileURLToPath(new URL("../app/assets/open-data/", import.meta.url));
const sampleToken = "ca9a282c9e77460f8360f564131a8af5";
const omittedGroundTruthToken = "16140fbf143d4e26a4a7613cbd3aa0e8";
const detectionName = "car";
const scoreThreshold = 0.35;
const matchThresholdMeters = 2;
const alertThreshold = 0.9;

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

const [annotations, instances, categories, attributes, sampleData, egoPoses, baseCase] = await Promise.all([
  readJson(`${tableDirectory}sample_annotation.json`),
  readJson(`${tableDirectory}instance.json`),
  readJson(`${tableDirectory}category.json`),
  readJson(`${tableDirectory}attribute.json`),
  readJson(`${tableDirectory}sample_data.json`),
  readJson(`${tableDirectory}ego_pose.json`),
  readJson(`${outputDirectory}nuscenes-case.json`)
]);

const instanceByToken = new Map(instances.map((item) => [item.token, item]));
const categoryByToken = new Map(categories.map((item) => [item.token, item]));
const attributeByToken = new Map(attributes.map((item) => [item.token, item]));
const lidarFrame = sampleData.find((item) => item.sample_token === sampleToken && item.is_key_frame && item.filename.includes("/LIDAR_TOP/"));
const egoPose = egoPoses.find((item) => item.token === lidarFrame?.ego_pose_token);
if (!egoPose) throw new Error("Pinned sample LIDAR_TOP ego pose is missing.");
const filterPolicy = {
  pointFilter: "num_lidar_pts + num_radar_pts > 0",
  classRangeMeters: 50,
  coordinateFrame: "global_with_ego_range_filter",
  egoTranslation: egoPose.translation,
  categoryMapping: "nuScenes category_to_detection_name v1",
  bikeRackFilter: "not_applicable_for_car_scope"
};
const carAnnotations = annotations
  .filter((item) => {
    const instance = instanceByToken.get(item.instance_token);
    const category = categoryByToken.get(instance?.category_token);
    return item.sample_token === sampleToken && category?.name === "vehicle.car" && item.num_lidar_pts + item.num_radar_pts > 0;
  })
  .sort((left, right) => left.token.localeCompare(right.token));

if (carAnnotations.length !== 8 || !carAnnotations.some((item) => item.token === omittedGroundTruthToken)) {
  throw new Error("Pinned nuScenes car evaluation slice changed; expected 8 raw GT cars and the documented in-range target.");
}

const groundTruth = carAnnotations.map((item) => ({
  token: item.token,
  sampleToken,
  detectionName,
  translation: item.translation,
  visibilityToken: item.visibility_token,
  numLidarPoints: item.num_lidar_pts,
  numRadarPoints: item.num_radar_pts,
  egoDistanceMeters: Number(Math.hypot(
    item.translation[0] - egoPose.translation[0],
    item.translation[1] - egoPose.translation[1]
  ).toFixed(3))
}));
const groundTruthSliceSha256 = sha256Canonical(groundTruth);

const predictionRows = carAnnotations
  .filter((item) => item.token !== omittedGroundTruthToken)
  .map((item, index) => ({
    fixture_id: `PRED-FIX-${item.token.slice(0, 8)}`,
    sample_token: sampleToken,
    translation: [
      Number((item.translation[0] + 0.35).toFixed(3)),
      Number((item.translation[1] - 0.15).toFixed(3)),
      item.translation[2]
    ],
    size: item.size,
    rotation: item.rotation,
    velocity: [0, 0],
    detection_name: detectionName,
    detection_score: Number((0.94 - index * 0.04).toFixed(2)),
    attribute_name: attributeByToken.get(item.attribute_tokens[0])?.name ?? ""
  }));

const predictions = predictionRows.map((item) => ({
  id: item.fixture_id,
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
  evaluation.rawGroundTruthCount !== 8 ||
  evaluation.rawPredictionCount !== 7 ||
  evaluation.groundTruthCount !== 4 ||
  evaluation.predictionCount !== 3 ||
  evaluation.matchedCount !== 3 ||
  evaluation.falseNegativeCount !== 1 ||
  evaluation.falsePositiveCount !== 0 ||
  evaluation.recall !== 0.75 ||
  evaluation.precision !== 1 ||
  !evaluation.falseNegativeTokens.includes(omittedGroundTruthToken)
) {
  throw new Error(`Deterministic fixture evaluation changed: ${JSON.stringify(evaluation)}`);
}

const evaluationProtocol = {
  id: "autoinsight.single-sample-detection.v1",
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
    threshold: alertThreshold
  },
  benchmarkClaim: "none"
};
const protocolSha256 = sha256Canonical(evaluationProtocol);
const predictionSliceSha256 = sha256Canonical(predictionRows);

const fixture = {
  schemaVersion: "autoinsight.prediction-artifact.v1",
  artifactId: "PA-NUSC-0061-CAR-FIXTURE-v1",
  origin: {
    kind: "public_synthetic_fixture",
    displayName: "公开模拟 prediction fixture",
    isRealModelOutput: false,
    usesGroundTruth: true,
    claimScope: "pipeline_validation_only",
    notForBenchmark: true
  },
  producer: {
    name: "AutoInsight deterministic fixture generator",
    version: "0.3.0"
  },
  modelRef: null,
  datasetRef: {
    provider: "Motional nuScenes",
    version: "v1.0-mini",
    sceneToken: baseCase.provenance.sceneToken,
    sampleToken,
    groundTruth: {
      table: "sample_annotation",
      sliceSha256: groundTruthSliceSha256
    }
  },
  disclosure: "Predictions are deterministically derived from nuScenes GT with one documented omission. This is not a trained-model result or leaderboard submission.",
  predictionPayload: {
    format: "nuscenes-detection-results-v1",
    coordinateFrame: "global",
    formatReference: "https://github.com/nutonomy/nuscenes-devkit/blob/master/python-sdk/nuscenes/eval/detection/README.md",
    meta: {
      use_camera: false,
      use_lidar: false,
      use_radar: false,
      use_map: false,
      use_external: false
    },
    results: { [sampleToken]: predictionRows }
  },
  evaluationInputs: { groundTruth },
  evaluationProtocol,
  fixtureDesign: {
    omittedGroundTruth: {
      token: omittedGroundTruthToken,
      reason: "Intentional in-range fixture omission for contract and gate validation",
      visibilityToken: groundTruth.find((item) => item.token === omittedGroundTruthToken)?.visibilityToken,
      numLidarPoints: groundTruth.find((item) => item.token === omittedGroundTruthToken)?.numLidarPoints,
      numRadarPoints: groundTruth.find((item) => item.token === omittedGroundTruthToken)?.numRadarPoints,
      egoDistanceMeters: groundTruth.find((item) => item.token === omittedGroundTruthToken)?.egoDistanceMeters
    }
  },
  integrity: {
    groundTruthSliceSha256,
    predictionSliceSha256,
    protocolSha256
  }
};

validatePredictionArtifactIntegrity(fixture);

const fixtureText = `${JSON.stringify(fixture, null, 2)}\n`;
const fixtureSha256 = sha256Canonical(fixture);
await writeFile(`${outputDirectory}nuscenes-evaluation-fixture.json`, fixtureText);

const evaluationCase = structuredClone(baseCase);
evaluationCase.id = "OD-NUSC-0061-EVAL-0001";
evaluationCase.title = "城市交叉口左转｜Car 单帧召回门禁失败 · 公开评测沙盒";
evaluationCase.caseType = "评测契约沙盒 Case";
evaluationCase.severity = "SANDBOX";
evaluationCase.status = "L2 契约验证";
evaluationCase.modelVersion = "无真实模型（fixture generator v0.3）";
evaluationCase.tags = ["真实开放数据", "模拟 Prediction", "3D Detection", "Recall@2m", "L2 评测契约"];
evaluationCase.scenarioTaxonomy.triggerEvent = "单帧 car 评测切片 + 50 m 范围内故意遗漏";
evaluationCase.scenarioTaxonomy.systemPhenomenon = "模拟 prediction：50 m 范围内 car recall@2m 75.0% < 产品门禁 90%";
evaluationCase.scenarioTaxonomy.evidenceMaturity = "L2 契约验证（沙盒）｜不代表真实模型性能";
evaluationCase.provenance.fixture = {
  sourceType: "simulated_fixture",
  artifact: "nuscenes-evaluation-fixture.json",
  sha256: fixtureSha256,
  formatReference: fixture.predictionPayload.formatReference,
  claimScope: "pipeline_validation_only"
};
evaluationCase.evidenceGate = {
  level: "L2",
  inputs: {
    groundTruth: { status: "ready", label: "Ground truth", detail: `nuScenes 官方 GT｜8 raw → ${evaluation.groundTruthCount} 个 50 m 内 car` },
    prediction: { status: "ready", label: "Model prediction", detail: `模拟 fixture｜7 raw → ${evaluation.predictionCount} 个门禁内 prediction｜非训练模型` },
    matchPolicy: { status: "ready", label: "Match policy", detail: `GT 有点 + car ≤ 50 m｜score ≥ ${scoreThreshold}｜center distance ≤ ${matchThresholdMeters} m` },
    metric: { status: "ready", label: "Alert metric", detail: `single-frame car recall@2m｜75.0% < 90%` }
  },
  disclosure: {
    type: "simulated_prediction",
    badge: "REAL SCENE + SIMULATED PREDICTION",
    text: "真实 nuScenes 场景与官方 GT 叠加确定性模拟 prediction；仅验证评测契约和产品门禁，不代表任何真实模型性能。"
  },
  lineage: {
    groundTruth: { artifactId: `NUSC-GT-${sampleToken}`, sourceType: "public_ground_truth", datasetVersion: "nuScenes v1.0-mini", sliceSha256: groundTruthSliceSha256 },
    prediction: {
      artifactId: fixture.artifactId,
      sourceType: "simulated_fixture",
      modelRef: null,
      producerRef: `${fixture.producer.name}@${fixture.producer.version}`,
      claimScope: "pipeline_validation_only",
      payloadFile: "nuscenes-evaluation-fixture.json",
      payloadSha256: fixtureSha256,
      sampleToken
    },
    protocol: { artifactId: evaluationProtocol.id, owner: "感知评测", version: "1.0", protocolSha256 }
  },
  evaluation: {
    kind: "detection_slice",
    metricName: "single-frame car recall@2m",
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
};
evaluationCase.visual.targetLabel = "CAR EVAL SLICE";
evaluationCase.visual.detectionLabel = "3 TP · 1 FN · FIXTURE";
evaluationCase.visual.timeLabel = "SAMPLE · 2 Hz";
evaluationCase.visual.environmentLabel = "REAL SCENE · SIM PRED";
evaluationCase.summary = "同一 nuScenes 实采关键帧叠加公开、可复现的模拟 prediction：本地 evaluator 先执行有点与 50 m 类别距离过滤，再以 2 m 中心距离重算 car 单帧召回率。该 case 只证明 L0→L2 数据契约可运行，不评价真实模型。";
evaluationCase.metrics = [
  { label: "Car GT", value: String(evaluation.groundTruthCount), unit: "个", tone: "success" },
  { label: "Fixture prediction", value: String(evaluation.predictionCount), unit: "个", tone: "warning" },
  { label: "Recall@2m", value: "75.0", unit: "%", tone: "danger" },
  { label: "产品门禁", value: "< 90", unit: "%", tone: "danger" }
];
evaluationCase.timeline = [
  { time: "GT", title: "真实 GT 过滤口径已执行", detail: `8 raw → ${evaluation.groundTruthCount} 个有点且 50 m 内 car；ego pose 可追溯`, tone: "success" },
  { time: "PRED", title: "模拟 prediction fixture 已校验", detail: `7 raw → ${evaluation.predictionCount} 个 50 m 内 prediction；SHA-256 ${fixtureSha256.slice(0, 12)}…`, tone: "warning" },
  { time: "MATCH", title: "确定性中心距离匹配", detail: `${evaluation.matchedCount} TP / ${evaluation.falseNegativeCount} FN / ${evaluation.falsePositiveCount} FP；mATE ${evaluation.meanTranslationErrorMeters} m`, tone: "normal" },
  { time: "GATE", title: "单帧召回门禁触发", detail: "75.0% < 90%；仅为沙盒流程异常，不是模型性能结论", tone: "danger" }
];
evaluationCase.evidence = [
  {
    id: "E-EVAL-01",
    source: "nuScenes sample_annotation / GT",
    time: sampleToken,
    value: `8 raw / ${evaluation.groundTruthCount} eligible car GT`,
    observation: "真实公开 GT 保留 annotation token、全局坐标、点数与 ego distance；evaluator 确定性执行 50 m 过滤。"
  },
  {
    id: "E-EVAL-02",
    source: "Simulated prediction fixture",
    time: "fixture-detector-v0.3",
    value: `${evaluation.predictionCount} predictions / SHA ${fixtureSha256.slice(0, 12)}`,
    observation: "Prediction 由 GT 确定性派生并故意遗漏 1 个 50 m 有效范围内 car；不是训练模型推理。"
  },
  {
    id: "E-EVAL-03",
    source: "Deterministic matcher",
    time: "protocol v1.0",
    value: `score ≥ ${scoreThreshold} / center distance ≤ ${matchThresholdMeters} m`,
    observation: `${evaluation.matchedCount} TP、${evaluation.falseNegativeCount} FN、${evaluation.falsePositiveCount} FP；所有计数由原始记录重算。`
  },
  {
    id: "E-EVAL-04",
    source: "Product evidence gate",
    time: "L2 sandbox",
    value: "recall 75.0% < alert 90%",
    observation: "产品单帧门禁被触发；该阈值不是 nuScenes 官方 mAP/NDS，也不代表真实模型退化。"
  },
  {
    id: "E-EVAL-05",
    source: "False-negative trace",
    time: omittedGroundTruthToken,
    value: "visibility=4 / lidar points=4 / radar points=2 / ego distance=36.44m",
    observation: "被故意遗漏的 GT 位于 car 50 m 有效范围内，可回溯到 token，用于验证 FN 任务能否定位到具体对象。"
  }
];
evaluationCase.analysisHeadline = "确定性过滤与重算确认模拟 prediction 的 car 单帧召回门禁被触发；这只验证评测契约与闭环流程，不代表真实模型性能。";
evaluationCase.hypotheses = [
  {
      title: "50 m 有效范围内 car 触发单帧 FN 门禁（沙盒事实）",
    level: "确定性重算",
    evidenceRefs: ["E-EVAL-03", "E-EVAL-04", "E-EVAL-05"],
      caveat: "FN 是 fixture 中对 36.44 m GT 的故意遗漏；只能验证过滤、定位、计算和任务流转，不能归因真实模型。"
  },
  {
    title: "L0→L2 评测数据契约可进入真实 prediction 适配",
    level: "流程已验证",
    evidenceRefs: ["E-EVAL-01", "E-EVAL-02", "E-EVAL-03"],
    caveat: "下一步必须把模拟 artifact 替换为有来源的真实模型输出，并扩大到完整 scene / split。"
  }
];
evaluationCase.tasks = [
  {
    id: "TASK-ADAPTER-NUSC-0061",
    type: "数据适配",
    owner: "数据工程",
    priority: "P0",
    title: "用指定模型 prediction 替换模拟 fixture",
    acceptance: "保留 sample token、model/config hash、官方结果字段与 artifact SHA；禁止修改 GT。",
    evidenceRefs: ["E-EVAL-01", "E-EVAL-02", "E-EVAL-03"]
  },
  {
    id: "TASK-EVAL-NUSC-0061-L2",
    type: "模型评测",
    owner: "感知评测",
    priority: "P0",
    title: "扩展到 scene 级真实 prediction 对照",
    acceptance: "使用版本化协议重算 TP/FN/FP，不把单帧 recall 写成官方 mAP 或 NDS。",
    evidenceRefs: ["E-EVAL-02", "E-EVAL-03", "E-EVAL-04"]
  },
  {
    id: "TASK-REVIEW-NUSC-0061",
    type: "证据复核",
    owner: "感知算法",
    priority: "P1",
    title: "复核 FN token 与可见度分层是否可行动",
    acceptance: "记录采纳/驳回依据、所需中间特征和下一轮实验，不确认未经对照的根因。",
    evidenceRefs: ["E-EVAL-03", "E-EVAL-05"]
  }
];
evaluationCase.limitations = [
  "Prediction 是公开、确定性的模拟 fixture，不来自训练模型或任何企业系统，不能用于评价精度。",
  "当前只计算单 sample、car 类别、50 m 范围的产品门禁；不是 nuScenes 官方 mAP、NDS 或排行榜结果。",
  "真实 GT 与 6 路相机图来自 nuScenes；模拟 prediction 未投影到图片，页面不暗示可视框已渲染。",
  "只有替换为有 model/config hash 的真实 prediction，并完成 scene/split 对照后，才能讨论模型异常。"
];

validateCaseArtifactBinding(evaluationCase, fixture);
await writeFile(`${outputDirectory}nuscenes-eval-case.json`, `${JSON.stringify(evaluationCase, null, 2)}\n`);

console.log("nuScenes L2 evaluation fixture built.");
console.log(`Case: ${evaluationCase.id}`);
console.log(`Contract: ${evaluation.groundTruthCount} GT / ${evaluation.predictionCount} predictions / ${evaluation.matchedCount} TP / ${evaluation.falseNegativeCount} FN / ${evaluation.falsePositiveCount} FP`);
console.log(`Filter: ${evaluation.rawGroundTruthCount} raw GT -> ${evaluation.groundTruthCount} eligible; ${evaluation.rawPredictionCount} raw predictions -> ${evaluation.predictionCount} eligible`);
console.log(`Metric: recall@2m ${(evaluation.recall * 100).toFixed(1)}% < ${(alertThreshold * 100).toFixed(0)}%; artifact SHA-256 ${fixtureSha256}`);
