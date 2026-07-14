import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const sourceUrl = "https://www.nuscenes.org/public/tutorials/nuscenes_tutorial.html";
const outputDirectory = fileURLToPath(new URL("../app/assets/open-data/", import.meta.url));
const expectedSourceFragments = [
  "scene-0061",
  "ca9a282c9e77460f8360f564131a8af5",
  "e3d495d4ac534d54b321f50006683844",
  "cam_front_data",
  "render_sample_data"
];

const imageSpecs = [
  { filename: "nuscenes-scene-0061-cam-front.png", width: 516, height: 312, label: "CAM_FRONT 3D 标注关键帧" },
  { filename: "nuscenes-annotation-overview.png", width: 977, height: 503, label: "实例标注与多视角投影" },
  { filename: "nuscenes-visibility-high.png", width: 1018, height: 470, label: "高可见度标注示例" },
  { filename: "nuscenes-visibility-low.png", width: 998, height: 503, label: "低可见度标注示例" }
];

function readPngDimensions(buffer) {
  const isPng = buffer.subarray(1, 4).toString("ascii") === "PNG";
  if (!isPng || buffer.length < 24) return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

const response = await fetch(sourceUrl, { signal: AbortSignal.timeout(30_000) });
if (!response.ok) throw new Error(`nuScenes tutorial download failed: HTTP ${response.status}`);
const html = await response.text();

for (const fragment of expectedSourceFragments) {
  if (!html.includes(fragment)) {
    throw new Error(`Official tutorial structure changed; missing expected marker: ${fragment}`);
  }
}

const imageMatches = [...html.matchAll(/data:image\/png;base64,([A-Za-z0-9+/=]+)/g)]
  .map((match) => Buffer.from(match[1], "base64"))
  .filter((buffer) => buffer.length > 10_000)
  .map((buffer) => ({ buffer, dimensions: readPngDimensions(buffer) }));

await mkdir(outputDirectory, { recursive: true });
const assets = [];

for (const spec of imageSpecs) {
  const match = imageMatches.find(
    (image) => image.dimensions?.width === spec.width && image.dimensions?.height === spec.height
  );
  if (!match) {
    const available = imageMatches
      .map((image) => `${image.dimensions?.width ?? "?"}x${image.dimensions?.height ?? "?"}`)
      .join(", ");
    throw new Error(`Expected tutorial image ${spec.width}x${spec.height} not found. Available: ${available}`);
  }
  await writeFile(`${outputDirectory}${spec.filename}`, match.buffer);
  assets.push({ ...spec, sha256: sha256(match.buffer), bytes: match.buffer.length });
}

const openDataCase = {
  id: "OD-NUSC-0061-0001",
  title: "城市交叉口左转｜大型车辆遮挡 · 模型证据待补",
  scene: "城市道路 / 交叉口左转 / 施工临时设施",
  eventType: "Urban intersection left turn（城市交叉口左转）",
  caseType: "场景候选 Case",
  severity: "SHADOW",
  status: "开放数据影子测试",
  timestamp: "2018-07-24 11:28:47 +08:00",
  vehicle: "nuScenes n015",
  modelVersion: "未提供（禁止推断）",
  datasetVersion: "nuScenes v1.0-mini",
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
  provenance: {
    provider: "Motional nuScenes",
    dataset: "nuScenes v1.0-mini / official tutorial",
    license: "CC BY-NC-SA 4.0 + nuScenes Dataset Terms",
    sourceUrl,
    sceneToken: "cc8c0bf57f984915a77078b10eb33198",
    sampleToken: "ca9a282c9e77460f8360f564131a8af5",
    camFrontToken: "e3d495d4ac534d54b321f50006683844",
    importedAt: new Date().toISOString()
  },
  visual: {
    variant: "open-data",
    targetLabel: "REAL FRAME",
    detectionLabel: "69 ANNOTATIONS",
    timeLabel: "KEYFRAME · 2 Hz",
    environmentLabel: "Singapore · daytime",
    asset: "./assets/open-data/nuscenes-scene-0061-cam-front.png",
    sourceTitle: "真实标注关键帧",
    sensorLabel: "nuScenes · CAM_FRONT",
    gallery: assets.map((asset) => ({
      label: asset.label,
      asset: `./assets/open-data/${asset.filename}`
    }))
  },
  summary: "nuScenes scene-0061 的真实关键帧：路口左转、停靠卡车与施工区域并存。该样例用于验证证据组织和人工门禁，不预设模型已经发生异常。",
  metrics: [
    { label: "场景关键帧", value: "39", unit: "帧", tone: "success" },
    { label: "传感器通道", value: "12", unit: "路", tone: "success" },
    { label: "当前帧标注", value: "69", unit: "个", tone: "warning" },
    { label: "模型异常", value: "未提供", unit: "", tone: "normal" }
  ],
  timeline: [
    { time: "SCENE", title: "scene-0061 已载入", detail: "39 个关键帧，约 19 秒", tone: "normal" },
    { time: "T+0.00s", title: "多传感器关键帧对齐", detail: "6 Camera + 5 Radar + 1 LiDAR", tone: "success" },
    { time: "T+0.00s", title: "前视相机与 3D 标注关联", detail: "CAM_FRONT 1600×900，69 个 sample annotations", tone: "warning" },
    { time: "GATE", title: "模型证据缺失", detail: "不得把场景难度写成已发生感知异常", tone: "danger" }
  ],
  evidence: [
    {
      id: "OD-01",
      source: "nuScenes scene metadata",
      time: "scene-0061",
      value: "39 samples / ~19s",
      observation: "官方描述为 parked truck、construction、intersection、turn left、following a van。"
    },
    {
      id: "OD-02",
      source: "nuScenes sample",
      time: "1532402927647951 μs",
      value: "12 sensor channels",
      observation: "首个 sample 同时关联 6 路相机、5 路雷达和 1 路激光雷达数据 token。"
    },
    {
      id: "OD-03",
      source: "CAM_FRONT sample_data",
      time: "1532402927612460 μs",
      value: "1600×900 / keyframe",
      observation: "真实前视相机关键帧已由官方 devkit 投影 3D 标注框。"
    },
    {
      id: "OD-04",
      source: "sample annotations",
      time: "首个关键帧",
      value: "69 annotation tokens",
      observation: "当前帧包含密集交通参与者标注；尚未提供任何待评模型的预测结果。"
    }
  ],
  analysisHeadline: "真实数据支持该场景进入遮挡专项样本候选集；缺少模型推理日志，不能判断为感知 bad case。",
  hypotheses: [
    {
      title: "大型车辆 + 路口转向构成高价值遮挡场景候选",
      level: "场景候选",
      evidenceRefs: ["OD-01", "OD-03", "OD-04"],
      caveat: "只说明场景具有测试价值，不代表任一模型已经漏检或误检。"
    },
    {
      title: "缺少模型推理日志，无法确认感知异常",
      level: "关键限制",
      evidenceRefs: ["OD-02", "OD-03"],
      caveat: "必须补充指定模型版本的预测、时序和评测结果后，才能进入根因分析。"
    }
  ],
  tasks: [
    {
      id: "TASK-DATA-NUSC-0061",
      type: "数据挖掘",
      owner: "数据工程",
      priority: "P1",
      title: "检索大型车辆遮挡 × 路口转向同类场景",
      acceptance: "保留 scene/sample token、可见度与传感器时间戳，覆盖成功和失败预测。",
      evidenceRefs: ["OD-01", "OD-03", "OD-04"]
    },
    {
      id: "TASK-LABEL-NUSC-0061",
      type: "标注复核",
      owner: "标注 QA",
      priority: "P1",
      title: "复核卡车及相邻目标的可见度与实例连续性",
      acceptance: "逐关键帧核对 category、visibility、instance token，并记录争议标注。",
      evidenceRefs: ["OD-03", "OD-04"]
    },
    {
      id: "TASK-TEST-NUSC-0061",
      type: "回归验证",
      owner: "感知评测",
      priority: "P1",
      title: "补跑指定模型并对齐 nuScenes GT",
      acceptance: "记录模型版本、阈值、逐帧预测和误差；无预测结果前不得宣称 bad case。",
      evidenceRefs: ["OD-02", "OD-04"]
    }
  ],
  limitations: [
    "该 case 来源于真实开放数据，但当前没有任何企业或待评模型的推理输出。",
    "官方教程渲染图用于非商业产品验证，需遵守 CC BY-NC-SA 4.0 与 nuScenes Dataset Terms。",
    "单个 scene 只能验证产品流程和边界，不能证明效率提升或模型效果。"
  ]
};

await writeFile(`${outputDirectory}nuscenes-case.json`, `${JSON.stringify(openDataCase, null, 2)}\n`, "utf8");
await writeFile(
  `${outputDirectory}manifest.json`,
  `${JSON.stringify({ sourceUrl, importedAt: openDataCase.provenance.importedAt, assets }, null, 2)}\n`,
  "utf8"
);

console.log(`Imported nuScenes scene-0061 into ${outputDirectory}`);
console.log(`Assets: ${assets.length}; case: ${openDataCase.id}`);
