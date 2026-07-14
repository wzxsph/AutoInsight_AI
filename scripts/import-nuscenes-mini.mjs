import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const datasetDirectory = fileURLToPath(new URL("../data/external/nuscenes/dataset/", import.meta.url));
const tableDirectory = `${datasetDirectory}v1.0-mini/`;
const outputDirectory = fileURLToPath(new URL("../app/assets/open-data/", import.meta.url));
const sourceUrl = "https://www.nuscenes.org/data/v1.0-mini.tgz";
const sceneToken = "cc8c0bf57f984915a77078b10eb33198";
const sampleToken = "ca9a282c9e77460f8360f564131a8af5";

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function readTable(name) {
  try {
    return JSON.parse(await readFile(`${tableDirectory}${name}.json`, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") {
      throw new Error("Complete nuScenes mini dataset is missing. Run `npm run data:nuscenes:download` first.");
    }
    throw error;
  }
}

const [scenes, samples, sampleData, sampleAnnotations, sensors, calibratedSensors] = await Promise.all([
  readTable("scene"),
  readTable("sample"),
  readTable("sample_data"),
  readTable("sample_annotation"),
  readTable("sensor"),
  readTable("calibrated_sensor")
]);

const scene = scenes.find((item) => item.token === sceneToken);
const sample = samples.find((item) => item.token === sampleToken);
if (!scene || !sample || sample.scene_token !== sceneToken) {
  throw new Error("Pinned scene-0061 sample was not found in the official mini release.");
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
const cameraFrames = sampleChannels.filter((item) => item.modality === "camera").sort((a, b) => a.channel.localeCompare(b.channel));
const annotationCount = sampleAnnotations.filter((item) => item.sample_token === sampleToken).length;
const sceneSampleCount = samples.filter((item) => item.scene_token === sceneToken).length;

if (sampleChannels.length !== 12 || cameraFrames.length !== 6 || annotationCount !== 69 || sceneSampleCount !== 39) {
  throw new Error(`Pinned sample counts changed: ${sceneSampleCount} frames / ${sampleChannels.length} channels / ${cameraFrames.length} cameras / ${annotationCount} annotations.`);
}

await mkdir(outputDirectory, { recursive: true });
const assets = [];
for (const frame of cameraFrames) {
  const extension = frame.filename.split(".").pop();
  const filename = `nuscenes-scene-0061-${frame.channel.toLowerCase().replaceAll("_", "-")}.${extension}`;
  const sourcePath = `${datasetDirectory}${frame.filename}`;
  const destinationPath = `${outputDirectory}${filename}`;
  await copyFile(sourcePath, destinationPath);
  const buffer = await readFile(destinationPath);
  assets.push({
    channel: frame.channel,
    token: frame.token,
    filename,
    sourceFilename: frame.filename,
    width: frame.width,
    height: frame.height,
    bytes: buffer.length,
    sha256: sha256(buffer)
  });
}

const frontAsset = assets.find((item) => item.channel === "CAM_FRONT");
if (!frontAsset) throw new Error("CAM_FRONT keyframe is missing.");

const openDataCase = {
  id: "OD-NUSC-0061-0001",
  title: "城市交叉口左转｜大型车辆遮挡 · 模型证据待补",
  scene: "城市道路 / 交叉口左转 / 施工临时设施",
  eventType: "Urban intersection left turn（城市交叉口左转）",
  caseType: "场景候选 Case",
  severity: "CANDIDATE",
  status: "模型证据待补",
  timestamp: "2018-07-24 11:28:47 +08:00",
  vehicle: "nuScenes n015",
  modelVersion: "未提供（禁止推断）",
  datasetVersion: "nuScenes v1.0-mini · complete split",
  tags: ["真实开放数据", "城市交叉口", "左转", "大型车辆遮挡", "多传感器"],
  scenarioTaxonomy: {
    standard: "GB/T 46896-2025 / ISO 34501:2022",
    abstractionLevel: "具体场景（实采记录 / Concrete recorded scenario）",
    scenery: "城市道路｜交叉口｜施工临时设施",
    environmentalConditions: "日间｜Singapore onenorth｜天气精确值未提供",
    dynamicElements: "停靠货车｜前方厢式车｜多交通参与者",
    egoBehavior: "交叉口左转｜跟随前方车辆",
    triggerEvent: "大型车辆形成视线遮挡",
    systemPhenomenon: "待评模型预测、阈值与误差指标未提供",
    evidenceMaturity: "L0 真实场景候选｜尚不能确认模型异常"
  },
  evidenceGate: {
    level: "L0",
    inputs: {
      groundTruth: { status: "ready", label: "Ground truth", detail: `${annotationCount} 个官方 sample_annotation｜sample token 可追溯` },
      prediction: { status: "missing", label: "Model prediction", detail: "缺少指定模型版本与逐帧 prediction" },
      matchPolicy: { status: "missing", label: "Match policy", detail: "缺少类别映射、score threshold 与匹配阈值" },
      metric: { status: "missing", label: "Alert metric", detail: "没有 prediction，禁止计算模型异常指标" }
    },
    disclosure: {
      type: "open_data_only",
      badge: "REAL DATA · NO MODEL OUTPUT",
      text: "真实 nuScenes 场景与官方 GT 已就绪；未提供待评模型输出，不能确认模型异常或 bad case。"
    },
    lineage: {
      groundTruth: { artifactId: `NUSC-GT-${sampleToken}`, sourceType: "public_ground_truth", datasetVersion: "nuScenes v1.0-mini" },
      prediction: null,
      protocol: null
    },
    evaluation: null
  },
  provenance: {
    provider: "Motional nuScenes",
    dataset: "nuScenes v1.0-mini · complete split",
    license: "CC BY-NC-SA 4.0 + nuScenes Dataset Terms",
    sourceUrl: "https://www.nuscenes.org/nuscenes",
    downloadUrl: sourceUrl,
    sceneToken,
    sceneSamples: sceneSampleCount,
    sampleToken,
    camFrontToken: frontAsset.token,
    importedAt: new Date().toISOString()
  },
  visual: {
    variant: "open-data",
    targetLabel: "RECORDED SCENE",
    detectionLabel: "69 GT ANNOTATIONS",
    timeLabel: "KEYFRAME · 2 Hz",
    environmentLabel: "Singapore · daytime",
    asset: `./assets/open-data/${frontAsset.filename}`,
    sourceTitle: "实采多相机关键帧",
    sensorLabel: "nuScenes · 6 Camera synchronized",
    gallery: assets.map((asset) => ({
      label: `${asset.channel} · ${asset.width}×${asset.height}`,
      asset: `./assets/open-data/${asset.filename}`
    }))
  },
  summary: "nuScenes scene-0061 的实采多传感器关键帧：交叉口左转、停靠货车与施工区域并存。当前只具备场景与 GT，不预设任何待评模型已经发生异常。",
  metrics: [
    { label: "场景关键帧", value: String(sceneSampleCount), unit: "帧", tone: "success" },
    { label: "同步传感器", value: String(sampleChannels.length), unit: "路", tone: "success" },
    { label: "当前帧 GT", value: String(annotationCount), unit: "个", tone: "warning" },
    { label: "证据成熟度", value: "L0", unit: "", tone: "normal" }
  ],
  timeline: [
    { time: "SCENE", title: "scene-0061 实采片段已载入", detail: `${sceneSampleCount} 个关键帧，约 19 秒`, tone: "normal" },
    { time: "SAMPLE", title: "多传感器关键帧对齐", detail: "6 Camera + 5 Radar + 1 LiDAR", tone: "success" },
    { time: "GT", title: "对象标注已关联", detail: `${annotationCount} 个 sample_annotation；不等于模型预测`, tone: "warning" },
    { time: "GATE", title: "待评模型证据缺失", detail: "不得把复杂场景写成已确认感知异常", tone: "danger" }
  ],
  evidence: [
    {
      id: "E-OD-01",
      source: "nuScenes scene / sample",
      time: "scene-0061",
      value: `${sceneSampleCount} keyframes / ~19 s`,
      observation: "真实实采片段包含交叉口左转、停靠货车、施工区域和前车跟随。"
    },
    {
      id: "E-OD-02",
      source: "sample_data / calibrated_sensor",
      time: "pinned keyframe",
      value: "6 Camera + 5 Radar + 1 LiDAR",
      observation: "同一 sample token 关联 12 路关键帧，可用于后续多模态证据对齐。"
    },
    {
      id: "E-OD-03",
      source: "sample_annotation / GT",
      time: "pinned keyframe",
      value: `${annotationCount} GT annotations`,
      observation: "当前帧具备真实 3D ground truth；GT 不代表任何模型预测或错误。"
    },
    {
      id: "E-OD-04",
      source: "Model evidence gate",
      time: "analysis input",
      value: "prediction = missing",
      observation: "未提供待评模型版本、逐帧预测、阈值和误差指标，因此不能确认 bad case。"
    }
  ],
  analysisHeadline: "真实数据支持该场景进入大型车辆遮挡样本候选集；缺少待评模型预测，不能判断为感知 bad case。",
  hypotheses: [
    {
      title: "大型车辆遮挡场景具有样本挖掘价值",
      level: "场景候选",
      evidenceRefs: ["E-OD-01", "E-OD-02", "E-OD-03"],
      caveat: "场景价值不等于模型异常；需要按目标类别、可见度和自车机动建立筛选口径。"
    },
    {
      title: "缺少模型推理日志，无法确认感知异常",
      level: "关键限制",
      evidenceRefs: ["E-OD-03", "E-OD-04"],
      caveat: "必须补充指定模型的逐帧 prediction、匹配阈值和 GT 误差，才能进入 bad case 判定。"
    }
  ],
  tasks: [
    {
      id: "TASK-DATA-NUSC-0061",
      type: "数据切片",
      owner: "数据工程",
      priority: "P1",
      title: "构建大型车辆遮挡 × 交叉口左转样本切片",
      acceptance: "保留 scene/sample/sample_data token，输出 6 Camera + Radar + LiDAR 时间对齐清单。",
      evidenceRefs: ["E-OD-01", "E-OD-02"]
    },
    {
      id: "TASK-LABEL-NUSC-0061",
      type: "标注质检",
      owner: "标注 QA",
      priority: "P1",
      title: "复核货车及相邻目标的可见度与实例连续性",
      acceptance: "逐关键帧记录 category、attribute、visibility 与 instance token，不修改官方 GT。",
      evidenceRefs: ["E-OD-02", "E-OD-03"]
    },
    {
      id: "TASK-EVAL-NUSC-0061",
      type: "模型评测",
      owner: "感知评测",
      priority: "P1",
      title: "补跑指定模型并对齐 nuScenes GT",
      acceptance: "记录模型版本、配置、阈值和逐帧预测，产出漏检/误检/ID Switch 的可复现判定。",
      evidenceRefs: ["E-OD-03", "E-OD-04"]
    }
  ],
  limitations: [
    "该 case 来自完整 nuScenes mini 的真实实采数据，但没有任何企业或待评模型的推理输出。",
    "当前页面展示原始多相机关键帧；69 个 GT 来自元数据，不表示页面已将全部 3D box 投影到图像。",
    "不能据此评价模型精度、确认根因或推断量产系统表现。",
    "nuScenes 资产仅用于本地非商业演示，需遵守 CC BY-NC-SA 4.0 与 Dataset Terms。"
  ]
};

const archivePath = fileURLToPath(new URL("../data/external/nuscenes/archive/v1.0-mini.tgz", import.meta.url));
const archiveBytes = await stat(archivePath).then((value) => value.size).catch(() => null);
const manifest = {
  sourceUrl,
  documentationUrl: "https://www.nuscenes.org/nuscenes",
  dataset: "nuScenes v1.0-mini · complete split",
  license: "CC BY-NC-SA 4.0 + nuScenes Dataset Terms",
  archiveBytes,
  tableCounts: {
    scenes: scenes.length,
    samples: samples.length,
    sensors: sensors.length,
    sampleData: sampleData.length,
    sampleAnnotations: sampleAnnotations.length
  },
  sceneToken,
  sampleToken,
  assets
};

await writeFile(`${outputDirectory}manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);
await writeFile(`${outputDirectory}nuscenes-case.json`, `${JSON.stringify(openDataCase, null, 2)}\n`);

console.log("nuScenes complete-mini case imported.");
console.log(`Source: ${sourceUrl}`);
console.log(`Dataset: ${scenes.length} scenes / ${samples.length} samples / ${sampleData.length} sample_data / ${sampleAnnotations.length} annotations`);
console.log(`Pinned case: ${sceneSampleCount} frames / ${sampleChannels.length} channels / ${annotationCount} GT / ${assets.length} camera images`);
