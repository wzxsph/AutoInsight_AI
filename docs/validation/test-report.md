# AutoInsight AI v0.5–v0.7 验证报告

> 验证日期：2026-07-14｜最终结论：PASS｜环境：Linux、Node.js v24.13.1、npm 11.8.0、Google Chrome

> 当前公开发布基线为 v0.7：Cloudflare 只加载脱敏合成 Case，并使用显式标注的确定性 Mock LLM。下文 v0.5 的真实 LLM 与开放数据记录属于历史专项证据，不是当前线上依赖。

## 1. 本轮验收结论

v0.5 已跑通“独立页面导航 → 场景 / 数据资产选择 → 确定性证据门禁 → 目标—真实场景关联复核 → 真实 LLM 受限增强 → 工程师显式决策 → 本地跨职能任务包”的最小闭环。

本轮通过的是产品原型与证据契约，不是自动驾驶模型性能验收：

- 60 / 60 项自动化测试通过；
- 完整 nuScenes mini、模拟 prediction 沙盒和官方 PointPillars prediction 的开放数据校验通过；
- `Minimax-M3` 通过 OpenAI 兼容 `chat-completions` 完成真实端到端调用，没有本地降级；
- 1440×900 主视口与 1920×1080 补充视口均无横向溢出，最小可见字号 11px，关键内容不低于 13px；
- 浏览器加载 5 个 case，Human Gate 不默认选择 hypothesis、decision 或 task，只有显式完成选择并填写原因后才能生成任务包；
- L0、模拟 L2、官方 baseline L2 均显示不同证据边界，L2 不会被写成根因或整体性能结论。
- 总览、处理流程、闭环任务、场景库、数据集五个页面均可独立访问；处理流程一次只展示一个阶段，证据阶段一次只展示一个子面板；
- 官方 baseline 的 23 条目标记录与 11 FN / 1 FP / 11 TP 汇总一致，人工标记进入 schema 1.1 任务包；
- 23 条目标全部关联至少一个真实同步相机视角；点击目标后同屏显示真实画面、GT/PRED 3D box 投影包络、系统匹配规则和人工判断问题；
- L0 缺 prediction 时关联复核显示“待补 PRED”并禁用；非 detection slice 显示“当前任务不适用”；有目标但缺投影时禁止直接判为有效；
- Rules-only 与 LLM-assisted 条件可锁定同一 case 并导出匿名研究记录；真实用户研究仍未执行。

## 2. 验收对象与五个 Case

| Case | 证据属性 | 验收重点 |
| --- | --- | --- |
| `BC-20260708-0142` | 脱敏合成 GT / prediction，MOT event metric | L2 演示分析、证据引用与跨职能任务 |
| `BC-20260710-0087` | 脱敏合成 GT / prediction，连续 FN event metric | 场景语义、异常输入与 Human Gate |
| `OD-NUSC-0061-0001` | 真实 nuScenes scene / GT，缺 prediction | L0 必须阻止“已确认 bad case”结论 |
| `OD-NUSC-0061-EVAL-0001` | 真实 GT + 模拟 prediction | 从原始输入重算的 L2 沙盒，只证明数据契约 |
| `OD-NUSC-0916-POINTPILLARS-0001` | 真实 mini_val GT + 官方 PointPillars prediction artifact | 固定产品协议下的真实 L2 baseline 评测现象 |

五个 case 都区分场景层级、Scenery、环境条件、动态要素、自车行为、触发事件、系统表征和证据成熟度；`夜间`、`降雨`、`逆光`、`遮挡`不会被直接写成根因。

## 3. 自动化与异常路径

执行命令：

```bash
npm run check
```

实际结果：

```text
JavaScript syntax check: PASS
Node test suites:          PASS
Tests:                     60 passed / 0 failed
```

覆盖范围包括：

1. 专业场景 taxonomy 与 case 完整性；
2. L0 缺 prediction 时禁止携带 metric 或异常判断；
3. L1 只允许 prediction 对齐，禁止提前携带已就绪评测结果；
4. L2 从原始 GT / prediction 执行类别、距离、点数和 score 过滤，按固定 matcher 重算 TP / FN / FP、recall、precision 和 translation error；
5. 调换 GT 输入顺序仍得到相同结果；重复 token、sample 不一致、非法 score 被拒绝；
6. 自报 metric、篡改 GT、篡改 prediction、篡改 protocol、hash 或 case-artifact binding 被拒绝；即使同步修改 case 内重算结果，只要与 artifact 输入或 protocol 不一致也会失败；
7. 模拟 fixture 冒充真实模型、官方 prediction 来源被替换或 disclosure 不一致被拒绝；
8. 过滤后目标类 GT 为 0 时拒绝计算 recall 门禁；GT 存在而 prediction 为 0 时 recall = 0、precision = `null`；
9. L3 必须继承已触发的 L2 现象；公开原型没有 experiment artifact verifier，因此即使填入人工字段也拒绝生成 L3；
10. 伪 LLM 测试验证完整任务语义会进入模型输入、无关 summary evidence 会被拒绝、每个 task 保留自身 evidenceRefs；
11. 问题为空、问题无关、证据缺失、decision / reason / task 不完整均返回明确错误；
12. 本地模式服务可启动，页面、状态接口、分析 happy path 与 HTTP 422 异常接口可访问；
13. 逐目标记录只能来自当前 case 的 match/FN/FP 数组，重复、虚构目标或非法人工标记均被拒绝；
14. Rules-only 不调用 LLM，LLM-assisted 缺少可用模型时返回 503，非法实验条件返回 422。

## 4. 真实开放数据与 Prediction 证据

执行命令：

```bash
npm run data:open
npm run test:open-data
```

最终输出：

```text
Open-data evidence test: PASS
Complete mini: 10 scenes / 404 samples / 18538 annotations
L0: OD-NUSC-0061-0001 / prediction missing / 场景候选已退回，待补模型证据
L2 sandbox: OD-NUSC-0061-EVAL-0001 / 3 TP / 1 FN / recall 75.0% / non-model fixture
L2 official: OD-NUSC-0916-POINTPILLARS-0001 / 11 TP / 11 FN / 1 FP / recall 50.0% / precision 91.7%
```

### 4.1 完整 nuScenes mini

- 官方 HTTPS 压缩包：4,167,696,325 bytes；下载器支持 HTTP/1.1、断点续传、自动重试，并在解压前校验固定大小与整文件 SHA-256 `943037abbb3b26b3070dc76504a43eb440503b00baf9ac2f1538d9c03fc9298f`；该哈希是本项目记录的固定重建校验值，不是数据发布方提供的数字签名；
- 解压后校验 10 scenes、404 samples、31,206 sample_data、18,538 sample_annotations；
- scene-0061 L0 case 展示 6 路同步相机帧、39 个关键帧、12 路传感器和固定 sample 的 69 个 annotation token；
- 因缺少指定模型 prediction、匹配协议和 metric，该 case 只能进入补证据任务，不能确认模型异常。

### 4.2 模拟 Prediction 沙盒

scene-0061 沙盒使用真实 GT 和可重建的模拟 prediction。确定性 evaluator 先执行 GT 有点过滤、car 50 m 范围过滤、`score ≥ 0.35` 和 `center distance ≤ 2 m` 匹配，再从原始切片重算 4 个有效 GT、3 个 prediction、3 TP、1 FN、75.0% recall。

该 case 只验证 L0→L2 的 artifact、protocol、hash binding 和重算流程；界面与任务包都标注 `non-model fixture`，禁止外部提交，也不代表任何训练模型。

### 4.3 官方 PointPillars Prediction

- 官方 `detection-pointpillars.zip`：763,421,514 bytes；固定 archive SHA-256；
- `pointpillars-val.json`：895,962,772 bytes；固定成员大小、CRC32 与 SHA-256；
- 固定 mini_val scene-0916 sample：真实 GT 与官方 baseline prediction 使用 sample token 对齐；
- 产品协议：pedestrian、GT 有点、ego 40 m、`score ≥ 0.35`、2D center-distance 一对一匹配 `≤ 2 m`；
- 确定性重算：22 GT、12 PRED、11 TP、11 FN、1 FP、recall 50.0%、precision 91.7%，触发 `< 80%` 的试点门槛。

这只证明“在该固定单帧产品协议下观测到 L2 评测现象”。官方 artifact 没有给出精确 checkpoint/config hash，因此页面明确显示 `checkpoint/config 未公开`；本结果不是 nuScenes 官方 mAP/NDS，不代表 PointPillars 整体性能、训练可复现性或任何量产系统。

## 5. 真实 LLM 严格验收

使用已授权的私有环境文件运行，报告不记录 API key、网关地址或其他凭据：

```bash
AUTOINSIGHT_ENV_FILE=/absolute/path/to/private/.env npm run test:acceptance
```

最终结果：

```text
Release acceptance: PASS
LLM: Minimax-M3 / chat-completions
LLM gates: L0 boundary + simulated fixture boundary + official baseline browser flow
Official baseline: 22 GT / 12 PRED / 11 TP / 11 FN / 1 FP / checkpoint unknown
Human gate: no defaults; explicit hypothesis + decision + tasks + reason; rootCauseConfirmed=false
PC 1440x900: no overflow; minimum visible text 11px
PC 1920x1080: no overflow; minimum visible text 11px
```

发布服务同时启用 `AUTOINSIGHT_REQUIRE_LLM=1` 和 `AUTOINSIGHT_REQUIRE_OPEN_DATA=1`。任何远程模型失败、非法枚举、无效证据引用或开放数据缺失都会使验收失败，不允许用本地 fallback 放行。

LLM 的实际权限被收敛为：

- 对既有 hypothesis title 排序；
- 从既有 evidence ID 中选择摘要依据；
- 从既有 task ID 中选择优先复核任务。

模型输入包含任务的 `type / owner / title / acceptance / evidenceRefs`，因此任务排序不是只看无语义 ID；模型选中的每个 task 继续使用自身预定义证据，不复制摘要证据。事实性 headline、评测数值、L0/L2 边界与任务内容均由本地 case / evaluator 生成。最终 AI 摘要显示真实模型名和 evidence refs；L0 明确“缺少指定模型 prediction，不能确认模型异常”，模拟 L2 明确“不代表真实模型性能”，官方 L2 明确“checkpoint/config 未公开、单帧切片不代表整体性能”。

页面不再显示人工写入的“99% 置信度”。首位候选只显示“已重算现象 / 待复核假设”等证据状态；LLM 输入也不携带未经校准的候选概率。

## 6. PC 浏览器与 Human Gate

| 验收项 | 1440×900 | 1920×1080 |
| --- | --- | --- |
| 实际 viewport | PASS | PASS |
| 横向溢出 | 0 | 0 |
| 最小可见字号 | 11px | 11px |
| 可见关键内容最小字号 | ≥ 13px | ≥ 13px |
| 五个 case 加载 | PASS | PASS |
| 官方 L2 GT / PRED / TP / FN / FP 与 lineage | PASS | PASS |
| Console / page error | `[]` | `[]` |

1440×900 完整浏览器流程还验证：

1. 初始没有默认 hypothesis；
2. 初始没有默认采纳/驳回 decision；
3. 初始没有默认 task；
4. 任务包按钮保持禁用；
5. 用户显式选择 hypothesis、decision、2 个跨职能 task 并填写原因后按钮才启用；
6. 生成结果为“采纳评测异常为待复核现象”，`rootCauseConfirmed = false`、`modelEffectClaimAllowed = false`、`externalSubmission = false`。

固定 PC 截图：

- [总览与五页导航 · 1440×900](screenshots/autoinsight-v0.4-overview-1440x900.png)
- [L0 证据门禁 · 1440×900](screenshots/autoinsight-v0.4-l0-gate-1440x900.png)
- [官方 PointPillars L2 门禁 · 1440×900](screenshots/autoinsight-v0.4-official-gate-1440x900.png)
- [官方 PointPillars L2 门禁 · 1920×1080](screenshots/autoinsight-v0.4-official-gate-1920x1080.png)
- [目标—真实场景关联复核 · 1440×900](screenshots/autoinsight-v0.5-linked-target-review-1440x900.png)
- [真实 LLM 枚举选择与本地证据摘要 · 1440×900](screenshots/autoinsight-v0.4-llm-report-1440x900.png)
- [显式 Human Gate 任务包 · 1440×900](screenshots/autoinsight-v0.4-human-package-1440x900.png)
- [数据集资产登记页 · 1440×900](screenshots/autoinsight-v0.4-datasets-1440x900.png)

## 7. S3 失败、修复与完整回归

以下失败均保留为迭代证据；没有通过删除失败测试宣称完成。

### A. Human Gate 改造后 4 个旧断言失败

- **复现**：首次执行 `npm run lint && npm test`；22 项中 18 通过、4 失败。
- **实际**：旧测试仍期待“只有驳回需要原因”、旧错误码和旧页面标题；新 Human Gate 要求采纳与驳回都提供理由。
- **修复**：测试改为验证 `DECISION_REASON_REQUIRED`，为进入后续分支的用例补充显式 reason，并更新页面标题断言；未删除测试。
- **回归**：最终扩展后的 60 / 60 测试通过。

### B. 模拟 Fixture 误把 79 m GT 当成有效 FN

- **复现**：fixture 初版在 car 50 m 协议下仍按未过滤的 GT 数量计算期望结果。
- **实际**：一个距离 ego 约 79 m 的目标被写成 FN，但按声明的类别范围本应被过滤；metric 与 protocol 不一致。
- **根因**：过滤策略最初只作为元数据展示，没有在 evaluator 中执行。
- **修复**：evaluator 实际执行有点、ego-relative class range 和 score 过滤；fixture 重新从原始 GT / prediction 生成并绑定 protocol hash。
- **回归**：8 raw GT → 4 eligible GT，3 PRED、3 TP、1 FN、recall 75.0%，重复导入结果稳定。

### C. 896 MB Prediction JSON 触发 `Invalid string length`

- **复现**：用 `readFile(..., "utf8")` 整体读取 895,962,772-byte `pointpillars-val.json`。
- **实际**：V8 在构造超大字符串时抛出 `RangeError: Invalid string length`，无法导入。
- **修复**：改为流式扫描目标 sample token，只解析小型 envelope metadata 与该 sample 的 prediction array；文件大小与 SHA-256 仍整文件校验。
- **回归**：固定 mini_val sample 可重复导入，12 条有效 prediction 与原 artifact 绑定一致。

### D. Open-data 校验仍期待旧 L0 状态

- **复现**：L0 决策语义改造后运行 `npm run test:open-data`。
- **实际**：校验仍期待“建议已驳回，待补证据”，实现已返回“场景候选已退回，待补模型证据”。
- **修复**：将断言改为按证据等级检查 decision policy，并增加 `sceneCandidateAccepted = false`、`evaluationFindingAccepted = null`。
- **回归**：L0 补证据任务包通过，且不含评测现象或根因声明。

### E. Core 测试仍期待旧的统一决策状态

- **复现**：L0/L1/L2/L3 分级决策策略接入后执行 core tests。
- **实际**：旧断言期待统一的“候选主因待验证”，无法区分场景候选、模型输出、评测现象和根因。
- **修复**：状态与动作按 gate level 和 disclosure 类型分流；官方 baseline L2 使用“待人工复核”，模拟 L2 使用“禁止外部提交”。
- **回归**：任务包同时记录 gate、lineage、decision、next gate，L2 的 `rootCauseConfirmed` 始终为 false。

### F. LLM 两次自由文本输出未通过边界/数值校验

- **复现**：早期让兼容模型直接撰写事实摘要；一次遗漏官方 baseline 的 checkpoint / 单帧边界，另一次输出了输入证据中不存在的数值。
- **实际**：本地校验拒绝两次输出，严格 release 未放行。
- **根因**：要求 LLM重复生成已由 evaluator 确定的事实，增加了无必要的非确定性。
- **修复**：不再请求自由文本事实；把 LLM 输出收敛为 hypothesis title、evidence ID、task ID 的闭集枚举，事实摘要与强制边界由本地模板合成。
- **回归**：`Minimax-M3 / chat-completions` 完成 L0、模拟 L2 与官方 baseline 浏览器流程，所有引用属于输入枚举，最终 release PASS。

### G. 状态接口扩展后 1 个旧对象断言失败

- **复现**：最终文档校准后重新执行 `npm run lint && npm test`；39 项中 38 通过、1 失败。
- **实际**：状态接口已增加 `transport`、`caseCount` 和 `openDataRequired`，旧测试仍要求响应严格等于只有 `mode / model` 的对象。
- **根因**：服务契约已经扩展，测试仍在比较旧对象的完整形状。
- **修复**：保留原用例并改为逐字段验证；基础无密钥模式要求 `transport = null`、`openDataRequired = false`，同时允许可选开放数据使 case 数量增加。
- **回归**：重新执行完整 `npm run check:release`；39 / 39、完整开放数据、真实 LLM 与两种 PC 视口全部通过。

### H. 发布前对抗审计复现 case 与 artifact 脱钩

- **复现**：只把官方 case 的 score threshold 从 `0.35` 改为 `0.99`，再同步改写 case 内计数和指标；lineage 仍引用原 protocol hash。
- **实际**：旧校验只检查 lineage 字段和 case 自身重算，未比较 case 实际输入与 artifact，因此攻击可通过。
- **修复**：从已校验 artifact 重新派生 GT / prediction，并逐字段绑定 sample、class、filter、score、matcher、alert rule；随后比较完整匹配明细和指标。
- **回归**：新增 case-only threshold、GT slice、prediction slice 三类篡改测试，均被拒绝；真实 fixture 与官方 case 仍可重复导入。

### I. 零分母与 L3 前置条件审计

- **复现**：目标类别 GT = 0 时旧 evaluator 返回 recall = 0，可误触发 L2；L3 也没有继承 L2 的 `alertTriggered = true` 前置条件。
- **修复**：有效 GT = 0 直接返回 `EMPTY_GROUND_TRUTH_SLICE`；prediction = 0 但 GT > 0 时 precision 为 `null`；L2/L3 都必须继承已触发的 L2 现象。
- **边界取舍**：公开原型没有可核验的 experiment artifact adapter，当前明确拒绝所有 L3 生成，不用非空字符串冒充根因验证。
- **回归**：空 GT、空 prediction、L3 未触发和伪人工字段均有反例测试。

### J. 任意置信度与 LLM 任务伪绑定审计

- **复现**：官方 case 曾把导入器硬编码 `0.99` 显示为“99% 证据支持度”；LLM 只看到 task ID，选中任务又被统一写入摘要 evidence refs。
- **修复**：移除数值置信度和进度条；候选只显示可解释证据状态。LLM 读取脱敏的完整任务语义，每个任务预定义并校验自身 evidence refs，摘要 refs 必须全部属于首位候选。
- **回归**：伪兼容模型分别返回合法选择和无关 evidence；合法结果保留逐任务绑定，无关引用使严格 LLM 流程返回失败。

### K. v0.4 首轮 PC 验收发现 10px 文字

- **复现**：在 1440×900 发布验收中扫描所有可见文本节点。
- **实际**：逐目标筛选计数及六路相机缩略图标签使用 10px，低于项目 11px 下限。
- **修复**：统一提升到 11px，保留卡片和内部表格的紧凑布局。
- **回归**：重新执行 1440×900 与 1920×1080 验收，最小可见字号均为 11px，无横向溢出。

### L. 数据集状态标签仍为 10px

- **复现**：K 修复后再次执行完整页面字体扫描，并进入“数据集”页面。
- **实际**：四个资产卡片的 READY 状态标签仍为 10px。
- **修复**：将数据资产状态标签提升为 11px，不缩减资产边界说明。
- **回归**：发布验收通过；五个页面、四阶段标签、证据子标签、23 条目标记录和四类数据资产全部通过 DOM 与视口检查。

## 8. 已知限制

- 两个默认 case 是脱敏合成演示；模拟 prediction case 只验证契约；不能代表真实模型性能。
- 官方 PointPillars artifact 是真实模型 prediction，但精确 checkpoint/config 未公开；当前只能复现输入 artifact 与产品 evaluator，不能复现训练过程。
- 官方 case 只是一个 sample、一个类别、一个自定义产品门槛，不是官方 benchmark，也不支持总体模型对比。
- L2 只确认固定协议下的评测现象；公开原型未实现 experiment artifact verifier，因此主动拒绝所有 L3，不能把人工填写的 artifact ID 当成已验证根因。
- 原型未接入企业数据湖、标注平台、模型注册表或问题管理系统；任务包只在浏览器本地生成，不声称已外部提交。
- 场景库和数据集页是本地公开资产登记与检索视图，不是企业数据湖、元数据目录或资产治理平台。
- 关联复核已展示 GT/PRED 3D box 的相机投影包络，但这不是原生 2D 标注；当前仍没有点云联动、时序播放、多人复核一致性或真实专家结论。
- 真实 LLM 的可行性已验证，但 3 名工程师 × 10 case 的 Rules vs LLM 用户研究尚未执行；TTFA、遗漏率、修改量和误导率没有真实用户基线。
- nuScenes 资产受其许可与 Dataset Terms 约束，仅用于本地非商业演示；仓库不重新分发完整数据集或 prediction 大文件。

## 9. 最终判断

v0.5 满足本轮 S2：启动、happy path、异常路径、自动化检查、完整开放数据、真实 LLM、PC 视口、字号、目标—场景关联复核、研究条件隔离和显式人工门禁均有实际测试证据。产品能展示一个可操作的“证据审查、目标判断与任务生成”原型，并对缺 prediction、非检测任务、缺投影媒体、模拟数据、checkpoint 缺口、单帧指标和根因确认保持边界。

尚未被验证的是业务价值而非技术链路。下一轮应按《用户研究与价值验证计划》完成 3 名工程师、10 个 case 的 Rules vs LLM 试点，再决定是否继续扩大产品范围。

## 10. 公开交付包构建与视觉验收

2026-07-14 在同一公开基线上补充产品方案、使用手册和 HTML Slides，并执行以下实际命令：

    npm run docs:build
    AUTOINSIGHT_ENV_FILE=/absolute/path/to/private/.env npm run check:integration

构建结果：

| 交付物 | 输出 | 结果 |
| --- | --- | --- |
| 完整产品方案 | Markdown + HTML + 29 页 A4 PDF | PASS |
| 产品使用指南与演示导览 | Markdown + HTML + 24 页 A4 PDF | PASS |
| 产品概览 Slides | 13 页 16:9 HTML + PDF | PASS |

视觉与交互验收：

- 使用 pdftoppm 渲染三份 PDF，共 66 页，逐页检查封面、分页、表格、截图与文字裁切；
- 修复产品方案中单独溢出成页的提示框，以及 Slides 末页浅色卡片的文字对比度后重新全量生成；
- HTML Slides 在 1440×900 PC 视口验证 13 / 13 页无非预期溢出；
- 方向键、Home、End、N 键讲稿开关均实际通过；
- 产品方案 HTML 含 24 个图解、3 张真实验证截图，使用手册含 8 个脚本段、24 项 checklist，所有本地图片与链接均可解析；
- 三个 HTML 文件的本地引用检查为 Broken local refs: 0；
- PDF annotation 扫描未发现本机绝对路径或私有目录链接；相对仓库导航只保留在 HTML 中；
- GB/T 46896-2025 的公开名称已按全国标准信息公共服务平台校准为《道路车辆 自动驾驶系统测试场景 术语》；
- 公开材料扫描未发现 API Key、私有 env 内容或本机私有路径；
- git diff --check 通过，AGENT.md、AGENTS.md、prd/、internal/ 与原始开放数据继续保持 Git 忽略。

最终再次运行完整发布门禁，结果为：

    Release acceptance: PASS
    LLM: Minimax-M3 / chat-completions
    Official baseline: 22 GT / 12 PRED / 11 TP / 11 FN / 1 FP
    PC 1440x900: no overflow; minimum visible text 11px
    PC 1920x1080: no overflow; minimum visible text 11px

## 11. v0.7 公开 Mock 发布验收

### 11.1 发布策略

本轮目标是稳定展示产品闭环，不评价模型供应商。公开体验只包含 2 个脱敏合成 Case；Cloudflare Functions 返回确定性 Mock 结果，不读取或配置 API Key。真实 LLM 与开放数据保留为可选专项验证，只有材料主动声称使用时才执行。

### 11.2 自动化与公开构建

实际执行：

    npm run check:release
    npm run docs:build

结果：

- JavaScript / Python 静态检查通过；
- Node tests：63 / 63 PASS；
- `dist/public/` 生成成功；
- 构建只包含 9 个公开静态资产；
- `dist/public/assets/open-data/` 不存在；
- Mock 状态为 `mode=mock`、`transport=deterministic`、`caseCount=2`；
- Mock 分析摘要明确写出“确定性演示输出，不是在线模型推理或专家结论”。

### 11.3 Pages Functions 本地端到端

实际启动：

    npx wrangler pages dev --port 8788

随后对本地 Pages 运行时执行真实 HTTP 请求：

| 路径 | 实际结果 | 结论 |
| --- | --- | --- |
| `GET /api/status` | 200；Mock / deterministic / 2 cases | PASS |
| `POST /api/analyze` 合法问题 | 200；`engine.mode=mock` | PASS |
| `POST /api/analyze` 输入“看下” | 422；`EMPTY_QUERY` | PASS，不生成结论 |
| `GET /assets/open-data/nuscenes-case.json` | 返回 HTML fallback，不返回 JSON 数据资产 | PASS，未泄露本地开放数据 |

### 11.4 浏览器 Happy Path 与 PC 视口

在 Pages 本地运行时实际走通：

```text
总览 → 选择脱敏 Case → 证据门禁 → Mock 分析
→ 选择候选 → 采纳 L2 现象 → 填写理由 → 选择任务 → 生成任务包
```

任务包生成成功，保留 `rootCauseConfirmed=false`、`modelEffectClaimAllowed=false` 与 `externalSubmission=false`。Human Gate 初始无默认候选、决策和任务；必填项不完整时按钮禁用。

| 视口 | 横向溢出 | 最小可见字号 | 浏览器错误 |
| --- | --- | --- | --- |
| 1440×900 | 0 | 11px | 0 |
| 1920×1080 | 0 | 11px | 0 |

### 11.5 Cloudflare 线上验收

生产地址：<https://autoinsight-ai.pages.dev>

实际执行 `wrangler pages deploy`，上传 9 个公开文件及 Pages Functions bundle。随后从公网重复验证：

| 验证项 | 实际结果 | 结论 |
| --- | --- | --- |
| `GET /api/status` | 200；`mock-evidence-ranker-v1`；`openDataRequired=false` | PASS |
| 合法分析请求 | 200；返回证据引用、候选假设和任务；`engine.mode=mock` | PASS |
| 输入“看下” | 422；`EMPTY_QUERY` | PASS |
| 未发布的开放数据路径 | 200 HTML fallback，不返回 JSON | PASS |
| 浏览器完整闭环 | 成功生成 1 项本地任务包，四阶段均显示完成 | PASS |
| 当前公网检查视口 1280×720 | 无横向溢出；最小可见字号 11px；应用错误 0 | PASS |

浏览器仅记录内嵌 Electron 宿主自身的 CSP 提示，未记录来自公开站点的脚本错误。

### 11.6 脱敏扫描

实际扫描范围包括 Git 跟踪文本、公开文件名、重建 PDF 的 `pdftotext` 输出、常见 Token/API Key 形式和本机绝对路径。结果未发现定向用途、品牌、私密交流内容、凭据或本机私有路径。`AGENTS.md`、`prd/`、`internal/`、`.env`、`.wrangler/` 与本地开放数据继续保持 Git 忽略。

### 11.7 当前限制

- Mock 只能证明产品交互、证据约束、异常路径和任务交接可复现；
- 不能证明真实 LLM 的准确性、速度、成本或业务增量；
- 脱敏合成 Case 不能用于评价任何真实模型或量产系统；
- 公开体验不持久化输入，也不写入外部任务系统；
- 真实用户完成率、TTFA、遗漏率和边界误解率尚未采集。
