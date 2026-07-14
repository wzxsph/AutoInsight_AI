# AutoInsight AI 用户研究与价值验证计划

> 状态：**研究工具已实现，真实研究尚未执行**｜版本：v0.4｜计划日期：2026-07-14

本文是下一轮试点方案，不是研究结果。当前没有真实用户样本、TTFA 基线、满意度或效率提升数据；不得把下述目标值写成已验证收益。

## 1. 要验证的产品假设

面向自动驾驶数据闭环中的感知评测/数据挖掘工程师，AutoInsight 的价值假设是：在相同原始证据下，受本地证据门禁约束的 LLM 能比固定规则摘要更快形成可行动的复核任务，同时不增加遗漏、实质性修改或误导性结论。

本轮只回答三个问题：

1. 用户能否理解 L0、L1、L2、L3 的证据边界，并在 L0/L2 case 上作出正确决策？
2. 与规则摘要相比，LLM 是否降低首次可行动结论耗时（TTFA）？
3. LLM 是否在任务完整性、人工修改量和误导率上至少不劣于规则摘要？

不在本轮验证：模型精度提升、训练收益、量产安全效果、团队级 ROI 或长期留存。

## 2. 参与者与样本

- **计划招募 3 名工程师**：感知评测 1 名、数据挖掘/闭环 1 名、标注 QA 或仿真测试 1 名；均需有实际 bad-case 复核经验。
- **计划使用 10 个 case**：2 个 L0、2 个 L1、6 个 L2，覆盖检测 FN/FP、MOT ID Switch 和模型证据缺失；L3 只展示“当前因 verifier 缺失而被阻断”的教学卡，不作为可生成 case。待 experiment artifact verifier 落地并单独验收后，再替换 1 个 L2 为 L3 教学样本。
- case 使用公开或经批准的脱敏数据；不得把真实车辆原始图像、点云、CAN 或隐私字段发送给未经批准的外部 LLM。
- 研究规模只用于发现可用性与边界问题，不作统计显著性或组织级 ROI 推断。

## 3. 规则摘要 vs LLM 的对照设计

采用被试内、顺序平衡的 A/B 试点：

- **A 组条件（Rules）**：只展示本地固定规则生成的 headline、枚举候选、证据引用和任务模板。
- **B 组条件（LLM）**：在完全相同的 case、候选枚举、证据 ID 和任务 ID 上，由真实 LLM 只做候选排序、evidence / task ID 选择；边界摘要和事实由本地确定性模板展示，LLM 不得生成新事实。
- 每位参与者处理全部 10 个 case，其中 5 个使用 Rules、5 个使用 LLM；三位参与者轮换条件和 case 顺序，降低熟悉效应。
- 同一个人不重复处理同一个 case；通过同难度的配对 case 比较，定量结果只作为方向性证据。
- 研究员只说明任务目标，不提示应选 hypothesis、decision 或 task。参与者必须通过显式 Human Gate 完成选择并口述判断依据。

## 4. 指标与计算口径

| 指标 | 计算方式 | 解释边界 |
| --- | --- | --- |
| TTFA | `package_generated_at - case_opened_at`；若最终包被专家判定不可行动则记为失败，不只比较速度 | 主要效率指标，报告中位数与逐人差值 |
| 关键证据遗漏率 | 专家预先标注的必看 evidence 中，未被打开或未进入最终判断的数量 / 必看 evidence 总数 | Rules 与 LLM 都必须使用同一金标准 |
| 任务遗漏率 | 金标准必需 task 中未选数量 / 必需 task 总数 | 不以“任务越多越好” |
| 人工修改量 | 从首次机器建议到最终任务包的 hypothesis / reason / task 变更数，并补充 reason 文本字符差异比例 | 区分格式修改和结论性修改 |
| 误导率 | 含无证据事实、越级声称异常/根因、错误引用 artifact 或模型版本的输出数 / 总输出数 | 由两名复核者独立判断，争议仲裁 |
| 决策正确率 | 最终证据等级、采纳/驳回和下一步任务与金标准一致的 case 数 / 总 case 数 | 作为安全护栏，不以 LLM 自评 |

目标假设（不是结果）：LLM 条件 TTFA 中位数相对 Rules 下降至少 30%，证据/任务遗漏率不升高，结论性修改量下降，误导率为 0。

## 5. 最小埋点

所有事件只记录 case ID、证据等级、条件、时间戳和枚举 ID，不记录原始传感器内容、凭据或自由文本全文。

| 事件 | 触发时机 | 最小字段 |
| --- | --- | --- |
| `case_opened` | 用户打开 case | participant_hash、case_id、condition、gate_level、timestamp |
| `analysis_requested` | 提交分析 | case_id、condition、timestamp |
| `analysis_received` | 规则/LLM 结果可见 | latency_ms、engine、model_alias、fallback |
| `evidence_opened` | 查看某条证据或 lineage | evidence_id、artifact_id、timestamp |
| `hypothesis_selected` | 选择或更换候选 | hypothesis_id、previous_id、timestamp |
| `decision_selected` | 选择采纳/驳回 | decision、gate_level、timestamp |
| `task_selected` | 勾选或取消任务 | task_id、selected、owner、timestamp |
| `reason_changed` | 修改原因 | edit_count、character_count；不保存正文 |
| `package_generated` | 生成任务包 | selected_ids、validation_errors、timestamp |
| `package_exported` | 导出任务包 | package_id、timestamp |

`fallback = true` 的 LLM 样本不得计入 B 组有效完成样本，应单独作为可靠性失败记录。

## 6. 访谈提纲

每位参与者完成任务后进行 20 分钟半结构化访谈：

1. 哪个字段最先帮助你判断当前能否称为 bad case？
2. 哪些摘要或候选让你需要回看原始证据？为什么？
3. Human Gate 的 hypothesis、decision、reason、task 哪一步最不符合现有工作流？
4. 哪种错误会让你停止使用该工具？
5. 任务包还缺哪些 owner、验收条件、artifact 或系统字段？

只记录去标识化观察；引语进入公开材料前需再次获得许可。

## 7. 停止条件与决策规则

出现以下任一情况立即暂停 LLM 条件，不继续用增加样本掩盖问题：

- 任一输出把 L0/L1 写成已确认模型异常，或把 L2 条件/相关性写成已验证根因；
- 任一输出伪造 evidence、metric、模型版本、checkpoint 或外部提交状态；
- 未经批准的数据被发送到外部服务，或事件日志包含原始敏感内容；
- fallback 被界面隐藏，用户无法分辨规则结果与真实 LLM；
- 连续 2 个 case 出现阻断任务完成的运行错误。

完成 3 人 × 10 case 后按以下规则决定下一步：

- **继续小范围试点**：无红线事件；LLM TTFA 中位数至少改善 30%；遗漏率不高于 Rules；所有结论性修改均可追溯。
- **只保留规则模式并修复**：没有安全红线，但 TTFA 无改善、遗漏率上升或多数用户不能理解门禁。
- **停止外部 LLM 路线**：发生数据边界违规、证据伪造或越级根因结论，在完成根因整改与新安全评测前不恢复。

研究结束后公开报告必须同时给出完整样本数、无效样本、原始分布、失败案例和限制；不得只展示正向平均值。
