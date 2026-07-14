# AutoInsight AI 评测证据契约

> 契约版本：`autoinsight.prediction-artifact.v1`｜适用范围：单 case 检测证据审查｜2026-07-14

## 1. 目的

本契约回答四个工程问题：

1. 当前 case 使用的是哪一份 GT、哪一份 prediction、哪个模型引用和哪套评测协议；
2. 指标能否由原始切片确定性重算，而不是信任调用方写入的数字；
3. 当前证据最多支持 L0、L1、L2 还是 L3；
4. LLM 和人工分别可以改变什么，不能改变什么。

契约只支持单 case 的产品门禁和任务交接，不替代完整 benchmark、训练评估或量产安全论证。

## 2. 责任划分

```mermaid
flowchart LR
  GT["GT artifact"] --> V["完整性与 lineage 校验"]
  P["Prediction artifact"] --> V
  PROTO["Protocol artifact"] --> V
  V --> E["本地确定性 evaluator"]
  E --> G{"L0-L3 gate"}
  G --> S["最小结构化证据"]
  S --> L["LLM 枚举排序"]
  L --> O["本地引用与输出复验"]
  O --> H{"Human Gate"}
  H --> T["本地任务包"]
```

| 组件 | 负责 | 不负责 |
| --- | --- | --- |
| 导入器 | 读取开放 / 脱敏数据、生成切片、计算 hash、声明来源 | 不判根因，不自动升 L3 |
| 本地 evaluator | 过滤、匹配、重算计数与指标、执行 alert rule | 不相信外部自报指标，不生成自然语言根因 |
| Gate validator | 校验来源披露、lineage、level 与输入状态一致 | 不把失败静默降级成成功 |
| LLM | 既有候选排序、evidence / task 枚举选择 | 不生成事实摘要，不修改原始证据、metric、threshold、level 或 hash |
| 工程师 | 采纳 / 驳回当前等级的判断，L3 时绑定对照实验 artifact | 不能绕过缺失证据制造高等级结论 |

## 3. Prediction artifact 外层结构

以下为概念性最小结构；实现可以增加字段，但不能删除必需 lineage 或放宽 claim scope。

```json
{
  "schemaVersion": "autoinsight.prediction-artifact.v1",
  "artifactId": "PA-...",
  "origin": {
    "kind": "official_baseline_prediction",
    "isRealModelOutput": true,
    "usesGroundTruth": false,
    "claimScope": "single_sample_product_gate",
    "notForBenchmark": true
  },
  "producer": {
    "name": "nuScenes / Motional official detection baseline artifact",
    "version": "published artifact member version"
  },
  "modelRef": {
    "family": "PointPillars",
    "checkpoint": null,
    "checkpointStatus": "not_published_in_artifact",
    "config": null,
    "configStatus": "not_published_in_artifact"
  },
  "datasetRef": {
    "provider": "Motional nuScenes",
    "version": "v1.0-mini",
    "split": "mini_val",
    "sceneToken": "...",
    "sampleToken": "..."
  },
  "predictionPayload": {},
  "evaluationInputs": { "groundTruth": [] },
  "evaluationProtocol": {},
  "integrity": {
    "groundTruthSliceSha256": "...",
    "predictionSliceSha256": "...",
    "protocolSha256": "..."
  },
  "limitations": []
}
```

### 3.1 来源类型与固定边界

| `origin.kind` | `isRealModelOutput` | `modelRef` | `claimScope` | 用途 |
| --- | --- | --- | --- | --- |
| `public_synthetic_fixture` | `false` | 必须为 `null` | `pipeline_validation_only` | 验证导入、hash、matcher 和 gate |
| `official_baseline_prediction` | `true` | 必须包含 family 与 checkpoint 状态 | `single_sample_product_gate` | 审查官方 baseline 的单样本评测现象 |
| 企业脱敏预测（后续） | `true` | 必须包含企业可追溯版本 | 由企业策略限定 | 只读影子试点 |

Fixture 必须说明 prediction 如何构造及是否使用 GT；`usesGroundTruth = true` 的数据绝不能伪装成真实模型输出。

官方 PointPillars artifact 可以证明“prediction 来自官方发布的 baseline 文件”，但因为其精确 checkpoint 和 config 未发布，不能证明精确权重级复现。契约以 `null + not_published_in_artifact` 保留该缺口，禁止写入推测值。

## 4. nuScenes prediction payload

Prediction payload 对齐 [nuScenes 官方 detection results format](https://github.com/nutonomy/nuscenes-devkit/blob/master/python-sdk/nuscenes/eval/detection/README.md)：`results` 以 `sample_token` 为键，每个检测框包含以下字段。

```json
{
  "sample_token": "...",
  "translation": [0.0, 0.0, 0.0],
  "size": [0.0, 0.0, 0.0],
  "rotation": [1.0, 0.0, 0.0, 0.0],
  "velocity": [0.0, 0.0],
  "detection_name": "pedestrian",
  "detection_score": 0.0,
  "attribute_name": ""
}
```

必须满足：

- `sample_token` 与 case、GT slice、dataset split 一致；
- `translation`、`size`、`rotation`、`velocity` 为有限数值且维度正确；
- `detection_name` 属于允许类别；
- `detection_score` 在 `[0, 1]`；
- artifact 声明使用的传感器 meta、坐标系和来源文件；
- official artifact 记录下载 URL、archive / member 名称、字节数、ETag / CRC（若来源提供）及 SHA-256。

## 5. 哈希与 lineage 绑定

SHA-256 的目的不是证明模型正确或来源可信，而是防止评测过程中切片、协议或 artifact 被无意替换。

| 对象 | 必需标识 | 绑定规则 |
| --- | --- | --- |
| GT slice | `artifactId`、dataset version、`sliceSha256` | hash 由规范化后的实际 GT 列表计算 |
| Prediction slice | `artifactId`、source type、`modelRef`、`payloadSha256` | gate 中的 hash 必须等于实际 prediction artifact hash |
| Protocol | `artifactId`、owner、version、`protocolSha256` | evaluator 使用的规则必须与 hash 对应 |
| 官方源文件 | archive / member SHA-256 | compact slice 必须保留回溯到发布文件的链路 |

规范化要求：对象 key 稳定排序、数组保持协议定义的顺序、数值不做显示层舍入、UTF-8 编码后计算 SHA-256。改变 GT、prediction、threshold、category mapping 或 matcher 版本时必须得到新的 hash；不能只改展示数字。

## 6. 评测协议

Detection slice 的协议至少包含：

```json
{
  "id": "PROTO-...",
  "classScope": ["pedestrian"],
  "filterPolicy": {
    "categoryMapping": "versioned mapping reference",
    "pointFilter": "num_lidar_pts + num_radar_pts > 0",
    "classRangeMeters": 40,
    "coordinateFrame": "global_with_ego_range_filter",
    "egoTranslation": [0.0, 0.0, 0.0]
  },
  "scoreThreshold": 0.35,
  "matcher": {
    "type": "greedy_score_ordered_one_to_one",
    "distance": "center_distance_2d",
    "maxDistanceMeters": 2
  },
  "alertRule": {
    "metric": "single_frame_class_recall",
    "operator": "<",
    "threshold": 0.8,
    "status": "pilot_product_guardrail_hypothesis"
  },
  "benchmarkClaim": "none"
}
```

确定性执行顺序：

1. 用版本化 category mapping 把 GT 映射到 detection class；
2. 仅对 GT 执行有点过滤；
3. 按 ego pose 和类别距离过滤 GT 与 prediction；
4. 按 `detection_score` 过滤并稳定排序 prediction；
5. Prediction 按 score 稳定排序后，在同类别内按 2D 中心距离做一对一贪心匹配；
6. 计算 `TP`、`FN`、`FP`、recall、precision 和平均中心距离误差；
7. 用 `metricValue operator threshold` 确定性计算 `alertTriggered`。

公式：

```text
FN = GT - TP
FP = Prediction - TP
Recall = TP / GT
Precision = TP / Prediction
```

过滤后目标类别 GT 为 0 时，recall 未定义，evaluator 必须返回 `EMPTY_GROUND_TRUTH_SLICE` 并阻止 L2；GT 大于 0 而 prediction 为 0 时，recall = 0、precision = `null`。不能用除零默认值制造“正常”或虚假的异常指标。

nuScenes 官方 detection 评测会按类别距离预处理，并以中心距离定义匹配；官方 mAP 聚合多个距离阈值与类别，NDS 还聚合 TP error。本产品的单帧 `recall@2m` alert 是试点工作流门禁，不是官方 mAP、NDS 或 leaderboard 结果。

## 7. Evidence gate 结构

Case 至少包含以下门禁对象：

```json
{
  "level": "L2",
  "inputs": {
    "groundTruth": { "status": "ready", "label": "Ground truth", "detail": "..." },
    "prediction": { "status": "ready", "label": "Model prediction", "detail": "..." },
    "matchPolicy": { "status": "ready", "label": "Match policy", "detail": "..." },
    "metric": { "status": "ready", "label": "Alert metric", "detail": "..." }
  },
  "disclosure": {
    "type": "official_baseline_prediction",
    "badge": "REAL SCENE + OFFICIAL BASELINE PREDICTION",
    "text": "来源、checkpoint 缺口和单帧结论边界"
  },
  "lineage": {
    "groundTruth": {},
    "prediction": {},
    "protocol": {}
  },
  "evaluation": {}
}
```

`status` 只能是 `ready`、`missing` 或 `not_applicable`。Disclosure 必须同时可供机器校验和界面显示，不能只藏在开发文档中。

## 8. L0-L3 不变量

| Level | Ready inputs | 必需 lineage / result | 决策对象 |
| --- | --- | --- | --- |
| L0 | GT | GT lineage；不得存在 prediction、protocol、evaluation | 是否收录场景候选 |
| L1 | GT + prediction | Prediction artifact、来源、`modelRef` / fixture producer、claim scope | 模型输出是否对齐并进入评测 |
| L2 | L1 + match policy + metric | Protocol lineage、原始 GT / prediction、确定性重算结果、已触发 alert | 是否采纳评测现象进入人工复核 |
| L3（目标能力） | L2 全部 | 可独立校验的 experiment artifact、reviewer identity / role、确认快照 | 是否确认实验支持的根因 |

强制规则：

- `scenarioTaxonomy.evidenceMaturity` 的 `Lx` 必须与 gate level 一致；
- L0 携带 prediction 或 metric 是越级；
- L1 携带已就绪 metric 或 evaluation 必须进入 L2 重算，不能停在 L1；
- L2 的 `alertTriggered` 必须等于对 value、operator、threshold 的本地计算结果，且必须实际为 `true`；
- L3 必须继承一个已触发的 L2 现象；未触发 alert 不能越级确认根因；
- v0.4 公开原型没有 experiment artifact verifier，因此**拒绝所有 L3 生成**。只有未来接入可校验 artifact payload / hash / lineage 的企业适配器后，工程师才可能创建 L3；导入器、API 和 LLM 均无升级权限。

## 9. 指标重算与防伪

Evaluator 必须从 `evaluation.groundTruth` 和 `evaluation.predictions` 重算，而不是只检查调用方提供的汇总字段。以下情况全部拒绝：

- 汇总 TP / FN / FP 与重算不一致；
- `TP + FN != GT` 或 `TP + FP != Prediction`；
- recall / precision 与计数不一致；
- alert result 与规则比较结果不一致；
- GT、prediction、protocol 或 case 的 token / hash 不一致；
- case 内实际 evaluator 输入或 threshold 与已绑定 artifact / protocol 不一致，即使 case 自身重算数字能对上也拒绝；
- 真实模型输出缺 `modelRef`；
- 官方 baseline 披露未写明 checkpoint 缺口和单帧边界；
- Fixture 未写明模拟来源，或其 claim scope 不是 `pipeline_validation_only`。

Release 模式下，开放数据文件缺失、hash 不一致或契约失败必须使发布验证失败；不能静默跳过该 case。

## 10. LLM 输入输出边界

送给 LLM 的内容只包括经批准的最小结构化数据：case 分类、gate level、来源披露、去除原始框数组后的评测摘要、已存在的 evidence 枚举、候选枚举，以及脱敏任务语义（`id / type / owner / title / acceptance / evidenceRefs`）。不发送媒体、点云或原始框数组，也不发送人工编造的候选概率。

LLM 输出只能引用本地提供的 ID，并由本地再次校验：

- 候选原因必须来自允许枚举；
- 摘要 evidence ID 必须真实存在，且每一个都属于首位候选的 `evidenceRefs`；
- task 必须来自允许枚举；每个选中 task 继续使用自身预定义并已校验的 `evidenceRefs`，不能复制摘要证据伪造任务绑定；
- 用户可见摘要由本地确定性模板生成，并绑定 LLM 选择的 evidence ID；LLM 不能覆盖 headline、metric 或 disclosure；
- 出现新 token、hash、模型版本、根因确认或量产结论时拒绝。

## 11. Human Gate 与任务包契约

任务包生成前必须满足：

- 工程师显式选择一个候选；
- 选择当前 level 对应的采纳 / 驳回动作；
- 选择至少一个后续任务；
- 填写决策理由；
- case、gate、lineage 和 metric snapshot 完整保留。

追踪字段按 level 表达真实语义：

| 字段 | L0 | L1 | L2 | L3 |
| --- | --- | --- | --- | --- |
| `sceneCandidateAccepted` | `true / false` | `null` | `null` | `null` |
| `modelOutputAcceptedForEvaluation` | `null` | `true / false` | `null` | `null` |
| `evaluationFindingAccepted` | `null` | `null` | `true / false` | `true / false` |
| `rootCauseConfirmed` | `false` | `false` | `false` | 仅人工实验确认后为 `true` |
| `modelEffectClaimAllowed` | `false` | `false` | `false` | 与有效 L3 确认一致 |

任务包只是本地交接 artifact；原型不会自动创建外部数据、标注、训练或回归任务。v0.4 使用 schema 1.1，并把经过来源校验的逐目标人工标记写入 `targetReviews`；不存在于当前 TP/FN/FP 结果中的目标、重复目标或开放枚举之外的标记都会被拒绝。v0.4 不会生成 L3 包，`rootCauseConfirmed` 与 `modelEffectClaimAllowed` 始终为 `false`。

## 12. 数据安全与企业扩展

公开原型只处理本地开放数据。企业接入时，原始视频、点云、CAN、车辆标识和未脱敏日志必须留在企业域内；只有经字段白名单、去标识和审批的最小结构化证据可以进入获批 LLM 服务。

当前未实现 RBAC、DLP、持久化审计、retention / 删除策略和 vendor review。这些能力必须在企业只读影子接入前完成，不能因本契约存在就视为已经满足安全要求。

## 13. 版本与变更规则

以下任一变化都必须更新 protocol version、重新计算 hash，并回归运行完整验证：

- 类别映射或 GT 过滤规则；
- detection range、score threshold 或 match threshold；
- matcher 排序、平局处理或一对一策略；
- alert metric、operator 或 threshold；
- artifact schema、canonicalization 或 hash 算法；
- L0-L3 升级条件或人工决策语义。

试点 alert threshold 是待验证产品假设，不是行业标准。调整必须记录责任人、数据依据和影响范围，不能为让某个 case 通过而临时改门槛。
