# nuScenes mini + 官方 PointPillars 三层证据影子测试

> 验证日期：2026-07-14｜用途：非商业产品验证｜结论：L0、模拟契约和官方 prediction 单帧现象均可重建；不能据此判断模型整体效果或根因

## 为什么引入真实开放数据

合成案例适合稳定演示异常与决策流程，但无法检验产品面对真实场景元数据、GT、模型 prediction 和来源约束时是否仍然可解释。本次同时下载完整 nuScenes v1.0-mini 与 nuScenes 官方 PointPillars baseline prediction，以三层证据验证“真实证据进入产品”和“指标可以确定性重算”。

官方信息表明，nuScenes 包含相机、雷达和激光雷达等多传感器数据；检测结果格式包含 sample token、3D box、类别、置信度和属性。本产品采用自定义的单帧产品门禁，不冒充官方 benchmark。[nuScenes 官网](https://www.nuscenes.org/)、[官方教程](https://www.nuscenes.org/public/tutorials/nuscenes_tutorial.html)、[官方 Detection README](https://github.com/nutonomy/nuscenes-devkit/blob/master/python-sdk/nuscenes/eval/detection/README.md)

## 使用的数据

| 数据资产 | 本地验证值 |
| --- | --- |
| 数据版本 | nuScenes v1.0-mini · complete split |
| mini 归档 | 4,167,696,325 B（约 4.17 GB）· SHA-256 `943037abbb3b26b3070dc76504a43eb440503b00baf9ac2f1538d9c03fc9298f` |
| mini 总量 | 10 scenes、404 samples、12 sensors、31,206 sample_data、18,538 条 GT annotation |
| PointPillars 归档 | `detection-pointpillars.zip` · 763,421,514 B · SHA-256 `c2357c341ffde7386898f1fa4d6e7a5fa104cfdb1cb0ad891a6789bf1947b9a5` |
| val prediction member | 895,962,772 B · CRC32 `c571cda2` · SHA-256 `6ab3a283f06ae165e4ba894d85d2bcb0e89ae12b1c7716d8570e07559fc14588` |
| L0 场景 | `scene-0061` · 39 个关键帧 · 固定 sample 69 个 GT annotation · 6 路同步相机图 |
| 官方 prediction 场景 | mini_val `scene-0916` · sample `d8251bbc2105497ab8ec80827d4429aa` · 6 路同步相机图 |
| 模型可追溯性 | model family 为 PointPillars；精确 checkpoint/config 未在 artifact 中公开 |

mini 下载器在解压前校验压缩包固定字节数与整文件 SHA-256，导入器再校验完整表规模；其中 mini SHA-256 是本项目从固定官方 HTTPS 下载结果记录的重建校验值，不是数据发布方提供的数字签名。PointPillars 下载器校验归档与 member 的固定字节数、SHA-256 及 ZIP member CRC。导入器保留 scene token、sample token、sample_data token、原始文件名、许可信息、图片尺寸、字节数和 SHA-256。完整数据位于 `data/external/nuscenes/`，展示图片和生成 case 位于 `app/assets/open-data/`，均被 Git 忽略。

## 三层证据，而不是一个模糊的“真实 bad case”

| 层级 | 场景 / GT | Prediction | 可以得出的结论 | 明确禁止的结论 |
| --- | --- | --- | --- | --- |
| L0 真实场景候选 | 完整 mini 的真实场景与 GT | 缺失 | 数据可追溯；需要补模型证据 | 某模型发生漏检/误检 |
| 模拟 prediction 契约沙盒 | 真实场景与真实 GT | 确定性模拟夹具 | GT/PRED/匹配/指标管线可重算；夹具得到 3 TP / 1 FN、recall 75% | 真实模型性能、线上异常或根因 |
| 官方 prediction 单帧现象 | mini_val 真实场景与 GT | 官方 PointPillars val artifact | 固定协议下 pedestrian 门禁触发，可进入工程复核 | 官方 mAP/NDS、整体性能、根因或量产结论 |

三个 case 在界面中分别显示来源、证据成熟度和限制。模拟夹具即使达到 L2 也只代表 `pipeline_validation_only`；官方 prediction 的 L2 表示“评测现象可复算”，不表示专家已经确认根因。

## 官方 PointPillars 单帧评测协议与结果

评测对象固定为 mini_val `scene-0916` 的 sample `d8251bbc2105497ab8ec80827d4429aa`，类别固定为 `pedestrian`。本地 evaluator 在原始 GT 和官方 prediction 上执行：

1. GT 按 nuScenes detection 类别映射，过滤没有 LiDAR/Radar 点的 annotation；
2. 只保留自车 40 m 范围内的 pedestrian GT；
3. prediction 只保留同类、自车 40 m 范围内且 `detection_score >= 0.35` 的记录；
4. GT 与 prediction 按同类、BEV 中心距离 `<= 2 m` 确定性一对一匹配；
5. 产品试点告警线为单帧 recall `< 80%`。

| 指标 | 重算结果 |
| --- | ---: |
| GT | 22 |
| Prediction | 12 |
| TP | 11 |
| FN | 11 |
| FP | 1 |
| Recall | 50.00% |
| Precision | 91.67% |

该阈值与统计是 AutoInsight AI 的**单帧产品审查协议**，不是 nuScenes 官方评测配置。官方 artifact 证明 prediction 的来源，但没有提供精确 checkpoint/config；因此当前只能记录“官方 PointPillars artifact、版本细节不可获得”，不能虚构权重版本。

## 可复现步骤

```bash
npm run data:open
npm run test:open-data
npm run dev
```

如果完整 mini 已存在，只需补建 PointPillars 证据层：

```bash
npm run data:pointpillars
npm run test:open-data
```

当前公开 Mock 发布不依赖开放数据或真实 LLM，使用：

```bash
npm run check:release
```

只有需要重新验证开放数据与真实 LLM 集成时，才执行可选专项门禁：

```bash
AUTOINSIGHT_ENV_FILE=/absolute/path/to/private/.env npm run check:integration
```

`npm run test:open-data` 校验三层 case、哈希绑定、指标重算和人工门禁，关键输出为：

```text
Open-data evidence test: PASS
Complete mini: 10 scenes / 404 samples / 18538 annotations
L0: OD-NUSC-0061-0001 / prediction missing / 场景候选已退回，待补模型证据
L2 sandbox: OD-NUSC-0061-EVAL-0001 / 3 TP / 1 FN / recall 75.0% / non-model fixture
L2 official: OD-NUSC-0916-POINTPILLARS-0001 / 11 TP / 11 FN / 1 FP / recall 50.0% / precision 91.7%
Official artifact: PointPillars / checkpoint not_published_in_artifact / payload 9d13e80a4181695c15a39f2d2beb9e80ac0bb8b91567d5b36302bc4c15d9154b
```

## 浏览器真实效果

1. L0 case 展示真实 CAM_FRONT 关键帧和同一 sample 的 6 路相机图，并明确 prediction 缺失；
2. 模拟契约 case 显示 `SIMULATED FIXTURE` 边界及 GT/PRED/MATCH/METRIC 门禁；
3. 官方 baseline case 显示 scene/sample、PointPillars 来源、checkpoint/config 缺口和 TP/FN/FP；
4. 真实 LLM 只能排序既有候选、选择既有 evidence/task ID；摘要与边界由本地模板生成，LLM 不能修改指标或新增事实；
5. 工程师必须显式选择待证假设、决策、任务和理由，才能生成本地任务包；
6. L0 决策语义是“收录候选/退回补模型证据”，官方 L2 语义是“采纳评测现象待复核/驳回评测口径”；
7. 任务包保持 `externalSubmission = false`，不伪造外部平台写入或专家确认。

## 能证明与不能证明的内容

能够证明：产品能从完整开放数据集解析真实多传感器关联和 GT，绑定并校验官方 prediction artifact，在版本化单帧协议下重算 TP/FN/FP，并在证据不足或版本信息缺失时限制 AI 结论；人工判断可以转换为本地复核任务。

不能证明：PointPillars 的官方 mAP/NDS 或整体性能、单帧 FN 的工程根因、任何企业模型或量产系统发生异常，也不能证明产品已经提升 TTFA、模型精度或闭环效率。当前仍缺精确 checkpoint/config、专家复核结论和真实用户基线。

本影子流程只处理**已经触发的单 case**，没有实现海量车端数据发现、边缘触发或批量挖掘。

## 企业生产能力边界

当前是本地只读演示，不具备车端/云端流式接入、企业 IAM/RBAC、租户隔离、数据脱敏审批、模型注册中心、标注/训练/仿真系统写回、任务队列、操作审计、SLA 和生产监控。真实 LLM 测试仅验证受约束的单 case 分析调用，不能替代企业数据治理与模型安全评审。

## 合规边界

nuScenes 数据采用 CC BY-NC-SA 4.0 并受数据集条款约束，本测试仅用于非商业产品验证。公开仓库不重新分发 mini、官方 prediction 或原始相机文件，只提供从官方来源重建本地证据的脚本；测试报告中的界面截图保留数据来源与许可标识。[nuScenes Dataset Terms](https://www.nuscenes.org/terms-of-use)
