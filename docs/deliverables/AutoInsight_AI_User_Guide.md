<section class="cover">
  <div>
    <div class="eyebrow">AUTOINSIGHT AI · OPERATING GUIDE · PUBLIC WALKTHROUGH</div>
    <div class="cover-mark"></div>
    <h1>产品使用指南<br>与公开演示导览</h1>
    <p class="subtitle">用一个脱敏 Case 展示证据门禁、Mock AI、人工责任与工程任务交接</p>
    <div class="badge-row">
      <span class="badge">2 个脱敏 Case</span>
      <span class="badge">确定性 Mock LLM</span>
      <span class="badge">1440×900 主视口</span>
      <span class="badge">无需 API Key</span>
    </div>
  </div>
  <div>
    <div class="hero-proof">
      <div class="proof"><b>01 证据</b><span>先核对来源、lineage、协议和允许结论</span></div>
      <div class="proof"><b>02 Mock</b><span>只做闭集排序，不生成新事实</span></div>
      <div class="proof"><b>03 人工</b><span>明确采纳/驳回、理由和任务选择</span></div>
      <div class="proof"><b>04 交接</b><span>本地任务包是流程终点</span></div>
    </div>
    <p class="meta">公开使用指南 1.2｜适配公开原型 v0.7｜2026-07-14<br>目标：让观众在 4–6 分钟内理解产品解决的问题、AI 边界与实现质量。</p>
  </div>
</section>

# 0. 一页速览

AutoInsight AI 是感知算法工程师处理单个离线评测 Case 的**证据审查与任务交接工作台**。它依次回答：

1. Case、GT、prediction、来源和评测协议是否匹配？
2. 当前证据最多能证明到 L0、L1、L2 还是 L3？
3. 哪个候选值得优先复核，引用了哪些证据？
4. 工程师采纳、驳回还是补证？
5. 下一步由谁做什么，验收条件是什么？

<figure class="diagram">
  <figcaption>图 0-1｜公开体验闭环</figcaption>
  <div class="flow">
    <div class="node"><strong>选 Case</strong>脱敏合成输入</div>
    <div class="node"><strong>核证据</strong>GT/PRED/protocol</div>
    <div class="node ai"><strong>运行 Mock</strong>闭集排序</div>
    <div class="node"><strong>审建议</strong>evidence refs</div>
    <div class="node human"><strong>Human Gate</strong>采纳/驳回</div>
    <div class="node output"><strong>任务包</strong>owner/acceptance</div>
  </div>
  <div class="callout boundary"><strong>统一终点</strong>“复核任务准备完成”，不是“根因已经解决”。任务包只在浏览器内生成，不自动修改模型或提交企业系统。</div>
</figure>

## 三条公开口径

- 线上只加载脱敏合成 Case，不展示真实车辆、企业或开放数据资产。
- Mock LLM 是可复现的交互样例，不是在线模型推理或专家结论。
- AI 只拥有排序权；确定性系统拥有事实权，工程师承担最终判断责任。

# 1. 打开体验

直接访问：<https://autoinsight-ai.pages.dev>

无需登录、无需 API Key、无需下载数据。推荐使用桌面 Chrome 或 Edge，浏览器缩放 100%。

页面顶部应显示：

| 项目 | 预期状态 |
| --- | --- |
| 分析引擎 | `Mock LLM · 公开体验` |
| 数据集 | `demo-set-2026.07` |
| Case 数 | 2 |
| 数据类型 | 脱敏合成演示 |

访问 `/api/status` 时，关键字段应为：

```json
{
  "mode": "mock",
  "model": "mock-evidence-ranker-v1",
  "transport": "deterministic",
  "caseCount": 2,
  "openDataRequired": false
}
```

# 2. 标准流程：证据核对

从“总览”点击“开始处理 Case”，默认选择：

> `BC-20260708-0142`｜高速公路主线切入｜目标跟踪 ID 切换

先确认页面给出的八维工程分类：

1. 场景层级；
2. 道路与基础设施 / Scenery；
3. 环境条件；
4. 动态要素；
5. 自车行为；
6. 触发事件；
7. 系统表征；
8. 证据成熟度。

这里的“夜间、小雨、遮挡”是环境或触发条件，不会直接写成根因。

证据门禁应显示 GT、prediction、match policy、alert metric 均为 READY，Engineer decision 为 PENDING。Case 明确标注 `SYNTHETIC EVALUATION EVIDENCE`，不能用于评价真实模型性能。

<figure class="diagram">
  <figcaption>图 2-1｜L0–L3 证据等级</figcaption>
  <div class="gate-ladder">
    <div class="gate"><b>L0｜场景候选</b><p>场景与 GT 可追溯，模型证据仍缺失。</p><small>只允许收录与补证。</small></div>
    <div class="gate"><b>L1｜Prediction 对齐</b><p>指定输出已绑定 Case 与 lineage。</p><small>只证明可进入评测。</small></div>
    <div class="gate ready"><b>L2｜评测现象</b><p>协议可重算且告警触发。</p><small>允许人工采纳或驳回现象。</small></div>
    <div class="gate future"><b>L3｜根因验证</b><p>需要独立实验 artifact 与人工确认。</p><small>当前原型主动拒绝。</small></div>
  </div>
</figure>

# 3. 标准流程：Mock 分析

点击“下一步：AI 分析”，输入：

> 分析 Cut-in 证据并生成闭环任务

运行后重点看三处：

1. 引擎必须显示 `Mock LLM · mock-evidence-ranker-v1 · 确定性演示`；
2. 摘要必须说明“不是在线模型推理或专家结论”；
3. 每个候选必须绑定当前 Case 中已有的 evidence ID。

主演示的首位候选为“低照度 + 局部遮挡下的检测鲁棒性不足”，引用 `E-01 / E-04`。这仍是待复核假设；页面同时展示“相关性强，但需对照实验确认因果”的限制。

<figure class="diagram">
  <figcaption>图 3-1｜系统、Mock 与人的权限分工</figcaption>
  <div class="responsibility">
    <div class="column"><span class="status-chip verified">确定性系统</span><h3>事实权</h3><ul><li>校验 schema 与 evidence gate</li><li>保存指标和 lineage</li><li>决定允许结论</li></ul></div>
    <div class="column ai"><span class="status-chip source">Mock LLM</span><h3>排序权</h3><ul><li>排序已有候选</li><li>选择已有 evidence ID</li><li>选择已有 task ID</li></ul></div>
    <div class="column human"><span class="status-chip hypothesis">工程师</span><h3>判断责任</h3><ul><li>审查证据与限制</li><li>采纳或驳回</li><li>选择任务并填写依据</li></ul></div>
  </div>
</figure>

# 4. 标准流程：Human Gate

点击“下一步：人工决策”。初始状态必须满足：

- hypothesis 未默认选择；
- 采纳/驳回未默认选择；
- task 未默认选择；
- “确认决策并生成”按钮禁用。

建议演示输入：

| 字段 | 示例 |
| --- | --- |
| 候选 | 低照度 + 局部遮挡下的检测鲁棒性不足 |
| 决策 | 采纳 L2 评测现象 |
| 理由 | 当前证据支持进入复核队列，仍需同类样本对照验证，不确认根因。 |
| 任务 | 检索 50 条夜间降雨 × 遮挡 Cut-in 对照样本 |

只有候选、决策、理由和至少一项任务完整时，按钮才会启用。

## 驳回分支

也可以选择“驳回评测现象或口径”，填写协议或证据争议，并选择修订任务。该分支用于证明 Human Gate 不是只能同意 AI。

# 5. 标准流程：任务交接

点击“确认决策并生成”，页面应显示：

- 唯一 package ID；
- 工程师决策与候选；
- evidence refs；
- 任务、owner 与 acceptance；
- “根因与模型效果仍未确认”；
- `externalSubmission=false`。

点击“导出 JSON”只在浏览器本地生成文件。核心边界字段为：

```text
rootCauseConfirmed = false
modelEffectClaimAllowed = false
externalSubmission = false
```

# 6. 第二个 Case

第二个脱敏 Case 是信号控制交叉口 VRU 横穿场景。它用于验证同一产品结构可以承载不同道路基础设施、动态要素和系统表征，而不是证明某个真实模型发生漏检。

切换 Case 后，旧分析、人工决策和任务选择会被清空，避免跨 Case 复用结论。

# 7. 异常路径

| 输入或状态 | 系统反馈 | 产品意义 |
| --- | --- | --- |
| 输入“看下” | `422 EMPTY_QUERY` | 缺少分析意图时不生成结论 |
| 输入与 Case 无关的问题 | `422 UNSUPPORTED_QUERY` | 不做开放域问答 |
| 非法 condition | `422 INVALID_STUDY_CONDITION` | 研究条件不能被任意伪造 |
| 未选候选/决策/任务 | 构包按钮禁用 | 人工责任不可跳过 |
| 未填写理由 | 构包按钮禁用 | 采纳和驳回都需留下依据 |
| Mock API 不可用 | 显示错误，不生成替代报告 | 不用静默降级冒充成功 |

# 8. 4 分钟产品导览

## 0:00–0:40｜问题与切口

> 自动驾驶数据闭环并不只缺数据。一个评测 Case 被触发后，工程师还要确认 GT、prediction、协议和 lineage 是否匹配，以及当前证据能证明到哪一层。AutoInsight 选择这段单 Case 证据审查与任务交接流程，而不是重建完整平台。

## 0:40–1:40｜证据门禁

选择默认 Case，展示八维场景分类、READY/PENDING 状态与合成数据披露。强调环境条件、系统表征和根因是不同层次。

## 1:40–2:30｜Mock AI

运行推荐问题，指出 Mock 标签、evidence refs 和限制。说明 Mock 只演示闭集契约，事实与指标不由它生成。

## 2:30–3:30｜Human Gate

选择候选、采纳或驳回、填写理由并选择任务。强调没有任何默认人工结论。

## 3:30–4:00｜任务包与边界

生成任务包，指向 owner、acceptance、evidence refs 和三个 false 字段。最后说明：产品终点是可交接的复核任务，不是 AI 自动确认根因。

# 9. 常见问题

## 为什么使用 Mock？

公开体验的目标是稳定展示产品闭环，而不是评价模型供应商。确定性 Mock 不需要凭据，不受额度和服务波动影响，也不会接触真实数据。它与真实集成共用证据规则，仍能验证页面、错误、Human Gate 和任务包。

## 这还算 AI 产品吗？

Mock 只替代线上模型调用，不替代 AI 产品设计。系统仍明确了 AI 的必要性假设、输入最小化、闭集输出、权限边界、失败策略和人工责任。真实 LLM 是否带来效率增量仍是待验证问题。

## 为什么规则不能完成全部流程？

规则完全负责事实校验和指标重算。AI 的潜在价值只在异构证据、候选和跨职能任务之间做上下文排序；如果真实研究证明没有增量，产品应保留规则模式，而不是扩大模型权限。

## 任务是否已经提交外部系统？

没有。当前只在浏览器内生成 JSON，所有任务包都保留 `externalSubmission=false`。

# 10. 发布检查

```bash
npm ci
npm run check:release
npm run docs:build
```

公开门禁必须确认：

- 63 / 63 自动化测试通过；
- `dist/public/assets/open-data/` 不存在；
- `/api/status` 明确返回 Mock；
- 合法问题、异常问题、Human Gate 与任务包路径通过；
- 1440×900 和 1920×1080 无横向溢出；
- 最小可见字号不低于 11px；
- 公开文件不含密钥、私有路径、内部文档或定向用途语境。

<div class="checklist">
  <div class="check">线上首页可打开</div>
  <div class="check">顶部显示 Mock LLM</div>
  <div class="check">只加载 2 个脱敏 Case</div>
  <div class="check">异常输入不生成结论</div>
  <div class="check">Human Gate 无默认值</div>
  <div class="check">任务包仅本地生成</div>
  <div class="check">README、Demo 与 PDF 口径一致</div>
  <div class="check">线上没有 API Key 与开放数据</div>
</div>

---

**最终提醒：**演示的目的不是证明“模型很聪明”，而是展示如何把跨数据、评测、AI 与人的复杂问题，收敛成边界清晰、证据充分、可验证迭代的产品闭环。
