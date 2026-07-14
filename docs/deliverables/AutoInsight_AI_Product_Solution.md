<section class="cover">
  <div>
    <div class="eyebrow">AUTONOMOUS DRIVING · DATA CLOSED LOOP · PRODUCT CASE</div>
    <div class="cover-mark"></div>
    <h1>AutoInsight AI<br>自动驾驶单 Case 证据审查与复核任务交接工作台</h1>
    <p class="subtitle">从离线评测告警，到可重算、可质疑、可交接的工程任务</p>
    <div class="badge-row">
      <span class="badge">脱敏合成 Case</span>
      <span class="badge">确定性 Mock LLM</span>
      <span class="badge">Cloudflare Pages</span>
      <span class="badge">Human Gate</span>
    </div>
  </div>
  <div>
    <div class="hero-proof">
      <div class="proof"><b>2 Cases</b><span>公开体验只加载脱敏合成数据</span></div>
      <div class="proof"><b>63 / 63</b><span>自动化测试通过，覆盖证据、Mock 契约与异常路径</span></div>
      <div class="proof"><b>2 个 PC 视口</b><span>1440×900 主验收；1920×1080 补测</span></div>
      <div class="proof"><b>L2 封顶</b><span>无独立实验 artifact 时主动拒绝根因确认</span></div>
    </div>
    <p class="meta">公开产品方案 1.2｜公开原型 v0.7｜2026-07-14<br>覆盖：工具链调研、产品决策、交互原型与验证</p>
  </div>
</section>

# 0. 阅读说明与结论口径

这份材料不是把功能列表包装成产品，而是回答六个连续问题：自动驾驶数据闭环中哪里存在协作断点；为什么选择单 Case 评测复核；核心用户如何完成工作；AI 为什么必要且只能拥有有限权限；真实数据证明了什么；下一步如何用用户研究决定继续、收缩或停止。

<figure class="diagram">
  <figcaption>图 0-1｜本方案的事实状态图<span class="figure-note">同一个数字或能力只允许落在一个状态中，避免把计划写成成果。</span></figcaption>
  <div class="card-grid three">
    <div class="card"><span class="status-chip verified">项目实证</span><h3>已经跑通</h3><p>脱敏公开构建、确定性 Mock、证据约束、人工门禁、任务包与 Cloudflare 部署。</p></div>
    <div class="card"><span class="status-chip hypothesis">产品假设</span><h3>仍需验证</h3><p>任务频率、人工基线、TTFA 改善、LLM 相对规则的增量价值。</p></div>
    <div class="card"><span class="status-chip planned">未验证 / 待接入</span><h3>不能提前承诺</h3><p>真实用户收益、企业只读适配、RBAC/DLP、L3 verifier、外部任务写入。</p></div>
  </div>
  <p class="source-note">状态基于本仓库公开实现、测试报告和下一阶段研究计划。业务假设没有被表述为企业内部事实。</p>
</figure>

**公开口径：**当前可以称为“技术闭环可复现的公开产品原型”，不能称为“企业已上线产品”“AI 自动根因诊断平台”或“已产生效率收益”。

## 文档导航

| 阅读目的 | 建议章节 |
| --- | --- |
| 3 分钟理解产品 | 1、4、6、14、21 |
| 考察工具链理解 | 2、3、7、11 |
| 考察 AI 产品能力 | 10、12、13、18 |
| 考察产品落地能力 | 15、16、17、19、20 |
| 技术追问与事实核验 | 附录 A–C |

# 1. Executive Summary

自动驾驶数据闭环的关键不只是拥有采集、标注、训练和评测工具，还要保证一个评测 Case 在跨系统流转时，场景、Ground Truth（GT）、prediction、模型谱系、评测协议和人工责任能够被同一条证据链串联。

AutoInsight AI 聚焦**离线评测告警之后的单 Case 审查**。系统先确定性校验证据并重算指标，再让受约束的 LLM 对既有复核候选和任务进行排序，最后由感知算法工程师显式采纳或驳回，生成包含 owner、证据和验收条件的本地任务包。

<figure class="diagram">
  <figcaption>图 1-1｜一页产品摘要<span class="figure-note">范围收敛到一个用户、一项任务和一条可验证闭环。</span></figcaption>
  <div class="card-grid five">
    <div class="card"><span class="status-chip hypothesis">待核实</span><h4>业务问题</h4><p>告警所需证据分散，结论可能越级，问题单可能不可执行。</p></div>
    <div class="card"><span class="status-chip source">产品定义</span><h4>核心用户</h4><p>承担离线评测 Case 复核与问题分发的感知算法工程师。</p></div>
    <div class="card"><span class="status-chip verified">已跑通</span><h4>解决方案</h4><p>证据核验 → 重算 → 闭集 AI → Human Gate → 任务包。</p></div>
    <div class="card"><span class="status-chip verified">公开验证</span><h4>技术证据</h4><p>2 个脱敏 Case、确定性 Mock、63 项测试与两档 PC 视口。</p></div>
    <div class="card"><span class="status-chip boundary">明确边界</span><h4>不做什么</h4><p>不自动确认根因，不代表整体模型性能，不自动写企业系统。</p></div>
  </div>
</figure>

当前公开原型已经证明：脱敏 Case、证据门禁、确定性 Mock、人工决策和任务交接可以形成一条可运行链路。历史开放数据影子流程仍保留为可选专项验证，但不进入线上构建。项目尚未证明该问题在企业中的真实频次、效率收益，以及真实 LLM 相对 Rules-only 的增量价值。

**下一阶段的关键决策不是“再加什么功能”，而是先回答两个问题：**

1. 单 Case 证据对齐是否是企业中的高频、高成本任务？
2. LLM 是否比规则更快，同时不增加关键证据和任务遗漏？

# 2. 从问题到验证的完整推导

<figure class="diagram">
  <figcaption>图 2-1｜产品目标到验证证据的映射<span class="figure-note">调研、产品决策、原型和验证使用同一套产品口径。</span></figcaption>
  <div class="flow">
    <div class="node"><strong>任务 1</strong>调研数据闭环环节与平台</div>
    <div class="node"><strong>全景地图</strong>9 个环节、角色、输入输出与典型工具</div>
    <div class="node"><strong>任务 2a</strong>选择 AI 结合点</div>
    <div class="node ai"><strong>产品方案</strong>用户、问题、AI 边界、指标和风险</div>
    <div class="node"><strong>任务 2b</strong>完整方案与原型</div>
    <div class="node human"><strong>公开验证</strong>Mock、Human Gate、脱敏构建、PC 测试</div>
    <div class="node output"><strong>本交付包</strong>方案 PDF、使用脚本、HTML Slides</div>
  </div>
</figure>

| 产品维度 | 本项目交付 | 可核验入口 |
| --- | --- | --- |
| 自动驾驶数据闭环理解 | 采集、治理、挖掘、标注、数据集、训练、评测、仿真、发布回流 | 工具链调研文档 |
| 用户与业务问题 | 唯一核心用户、JTBD、As-Is 假设、To-Be、范围与指标 | 本方案第 4–8 章 |
| AI 结合必要性 | 规则/LLM/人工三方权限；Rules vs LLM 研究门 | 第 13、18 章 |
| 产品原型 | 脱敏 Case 队列、证据门禁、分析、Human Gate、任务包 | Web Demo 与第 17 章 |
| 工程落地 | 数据契约、hash、lineage、异常拒绝、PC 发布门禁 | 第 14、16、17、19 章与测试报告 |
| 产品判断 | 区分技术事实和业务假设；设定退出条件 | 第 18–21 章 |

# 3. 自动驾驶数据闭环与工具链全景

自动驾驶研发数据闭环是一条跨团队生产链路：把道路或仿真中的问题持续转化为可检索数据、可训练版本、可重现测试和可审计发布决策。平台名称只是能力示例，真实车企通常由自研系统、开源组件与商业工具组合。

<figure class="diagram">
  <figcaption>图 3-1｜数据闭环九环节与本产品切入点<span class="figure-note">高亮区域是“评测告警后的证据复核”，不是重建整条平台。</span></figcaption>
  <div class="loop-map">
    <div class="loop-node">采集与<br>边缘触发</div>
    <div class="loop-node">上传清洗<br>与治理</div>
    <div class="loop-node">场景挖掘<br>与检索</div>
    <div class="loop-node">标注与<br>质量检查</div>
    <div class="loop-node">数据集<br>版本治理</div>
    <div class="loop-node">训练与<br>实验管理</div>
    <div class="loop-node active">离线评测<br>单 Case 复核</div>
    <div class="loop-node">仿真与<br>回归验证</div>
    <div class="loop-node">发布监控<br>与回流</div>
  </div>
  <div class="loop-return">Case ID · 数据版本 · 模型版本 · 评测协议 · 工程任务 · 回归结果，形成可追溯反馈环</div>
  <p class="source-note">典型能力示例：ROS 2 / rosbag2、对象存储与元数据目录、FiftyOne、CVAT、DVC/lakeFS、Kubeflow、MLflow、ASAM OpenSCENARIO、CARLA、企业任务平台。</p>
</figure>

## 环节、角色与自动化重点

| 环节 | 关键输入 → 输出 | 主用户 | 典型自动化 |
| --- | --- | --- | --- |
| 采集与边缘触发 | 传感器/CAN/模型信号 → 事件包 | 车端、数据工程 | 触发策略、多模态同步、脱敏、带宽控制 |
| 数据治理 | 事件包 → 可追溯对象与元数据 | 数据平台、合规 | 校验、血缘、权限、生命周期 |
| 场景挖掘 | 全量数据 → 候选 Case | 算法、数据科学 | 条件检索、聚类、去重、主动学习 |
| 标注与质检 | 候选切片 → 合格 GT | 标注、算法、QA | 预标注、一致性、抽检、争议流 |
| 数据集治理 | 标签 → 版本化数据集 | 算法、MLOps | 版本、谱系、污染检查 |
| 训练与实验 | 数据+代码+参数 → 模型候选 | 算法、MLOps | 编排、缓存、资源调度、实验追踪 |
| 评测与模型管理 | 模型+数据 → 指标与准入结论 | 算法、评测、发布 | 分场景指标、基线对比、门禁 |
| 仿真与回归 | 问题 → 参数化场景与结果 | 测试、仿真 | 场景泛化、自动回归、覆盖率 |
| 发布与回流 | 版本 → 车端指标与新问题 | 发布、运营、算法 | 灰度、回滚、漂移监控、自动工单 |

产品经理在这条链路中的职责不是罗列工具，而是定义**跨平台数据契约、责任边界、自动化指标和失败恢复**。

# 4. 产品切入点：告警尚未成为可行动任务

现有重平台分别擅长存储、标注、训练和评测，但一个告警从“数值越线”进入“工程师可以处理的任务”之前，仍要回答：是不是同一个 sample、同一份 GT、同一个 prediction artifact、同一个模型来源和同一版协议；当前结论是否超过证据；下一步 owner 和验收条件是否完整。

<div class="callout"><strong>为什么现在可以验证这个切口</strong>公开多传感器数据、官方 prediction artifact 和确定性评测使证据链可以真实重建；结构化输出与本地校验又能把 LLM 限制在闭集排序。当前具备的是技术验证条件，不等于企业业务价值已经成立。</div>

<figure class="diagram">
  <figcaption>图 4-1｜五个证据岛汇入同一 Case<span class="figure-note">这些断点的真实频次与成本仍需企业内部访谈核实。</span></figcaption>
  <div class="card-grid five">
    <div class="card"><h4>Scene / Sample</h4><p>时间、地点、传感器与原始 token。</p></div>
    <div class="card"><h4>GT / 标注</h4><p>类别、位置、visibility、质量状态。</p></div>
    <div class="card"><h4>Prediction</h4><p>artifact、模型 lineage、score、坐标系。</p></div>
    <div class="card"><h4>Protocol</h4><p>过滤、阈值、matcher、alert rule。</p></div>
    <div class="card"><h4>Task</h4><p>人工判断、owner、证据、验收条件。</p></div>
  </div>
  <div class="callout hypothesis"><strong>待验证业务假设</strong>工程师需要跨多个系统查找并手工组织上述上下文；其频次、耗时和错误率尚无企业内部基线。</div>
</figure>

## 四类风险

1. **证据错配风险：**Case、GT、prediction、模型版本与协议不能一一对应。
2. **结论越界风险：**复杂场景、评测现象与工程根因被混写。
3. **交接不完整风险：**问题单缺少 owner、证据引用或可验证的完成标准。
4. **上下文整理成本：**工程师重复搬运 token、指标、截图和结论。

因此，产品输入与输出被严格限定：

> **输入：**已经被评测规则、场景挖掘或工程师触发的单个 Case。
>
> **输出：**可交给数据、标注、评测、模型平台或回归团队继续处理的本地复核任务包。

# 5. 核心用户、JTBD 与跨职能协作

## 唯一核心用户

**感知算法工程师，具体承担离线评测 Case 复核与问题分发。**

> 当一个模型告警或场景候选进入我的复核队列时，我希望系统先核对数据、模型结果和评测协议，再按当前证据等级组织复核重点和下一步任务，以便我更快作出可审计的采纳、驳回或补证决定，而不会把单次指标或复杂场景直接写成根因。

## 用户类型特征

| 特征 | 具体表现 | 对产品设计的要求 |
| --- | --- | --- |
| 高专业度 | 熟悉 score、matcher、precision/recall、FN/FP 与模型版本 | 展示原始字段、协议和计算口径，不用泛化 AI 话术替代证据 |
| 证据导向 | 需要下钻逐目标结果，对错误 lineage 与不可复算数值容忍度极低 | 保留 token、artifact、hash、evidence refs 和明确缺失状态 |
| 决策责任明确 | 有权采纳或驳回评测现象，但不能仅凭单帧点击确认根因 | Human Gate 无默认值；理由、任务与下一门禁必须可审计 |
| 跨职能协作频繁 | 判断需交给评测、数据、标注、模型平台或回归团队继续处理 | 每项任务必须有 owner、priority、evidence 与 acceptance |

<figure class="diagram">
  <figcaption>图 5-1｜核心用户任务与协作者<span class="figure-note">只有核心用户承担 Human Gate；其他角色接收或补齐证据。</span></figcaption>
  <div class="card-grid three">
    <div class="card"><span class="status-chip source">触发</span><h3>评测告警 / 场景候选</h3><p>用户收到可追溯 Case，而不是从海量数据开始检索。</p></div>
    <div class="card"><span class="status-chip verified">核心责任</span><h3>判断证据与下一步</h3><p>采纳、驳回或补证，所有结论保留依据。</p></div>
    <div class="card"><span class="status-chip source">协作者</span><h3>数据 · 标注 · 评测 · 模型 · 回归</h3><p>按任务包接收 owner、evidence 和 acceptance。</p></div>
  </div>
</figure>

## RACI 简表

| 决策/动作 | 感知算法 | 感知评测 | 数据工程 | 标注 QA | 模型平台 | 回归/仿真 |
| --- | --- | --- | --- | --- | --- | --- |
| Case 复核与 Human Gate | **A/R** | C | C | C | C | I |
| 评测协议与阈值解释 | C | **A/R** | I | I | C | C |
| GT/prediction/lineage 补齐 | C | C | **R** | R | **A/R** | I |
| 标注争议确认 | C | I | I | **A/R** | I | I |
| 对照实验与回归 | C | C | I | I | C | **A/R** |

R=执行，A=最终负责，C=协作，I=知会。企业接入后需由真实组织结构重新校准。

# 6. 产品目标、范围与非目标

## 产品目标

让一个已触发 Case 从“分散证据与人工翻日志”，转化为：

- **可重算：**指标由原始 GT、prediction 和版本化协议确定性重算；
- **可质疑：**证据等级、缺口、限制和人工驳回都被正式记录；
- **可交接：**任务包含 owner、evidence refs 与 acceptance；
- **可审计：**Case、artifact、协议、AI 选择和人工判断形成连续记录。

<figure class="diagram">
  <figcaption>图 6-1｜产品范围边界</figcaption>
  <div class="card-grid three">
    <div class="card"><span class="status-chip verified">IN SCOPE</span><h3>本轮闭环</h3><ul><li>单 Case 证据核验</li><li>确定性检测重算</li><li>闭集 AI 排序</li><li>Human Gate</li><li>本地任务包</li></ul></div>
    <div class="card"><span class="status-chip boundary">OUT OF SCOPE</span><h3>明确不做</h3><ul><li>车端海量数据发现</li><li>完整评测平台</li><li>自动根因确认</li><li>自动训练与发布</li><li>自动写企业系统</li></ul></div>
    <div class="card"><span class="status-chip planned">CONDITIONAL LATER</span><h3>有条件进入</h3><ul><li>真实工程师对照研究</li><li>企业只读 adapter</li><li>权限与审计</li><li>L3 实验验证器</li><li>审批后的任务写入</li></ul></div>
  </div>
</figure>

## 产品原则

1. 缺失不是异常边角，而是正式产品状态。
2. 决策权不可被默认选项替代。
3. AI 无权修改事实层和证据等级。
4. 没有用户价值证据，不因“用了 AI”继续扩张。
5. 一条闭环通过，再考虑平台化。

# 7. As-Is 假设与 To-Be 流程

<figure class="diagram">
  <figcaption>图 7-1｜As-Is / To-Be 对比<span class="figure-note">As-Is 来自公开流程资料和工具链推导，必须通过真实访谈校准。</span></figcaption>
  <div class="compare">
    <div class="panel">
      <span class="status-chip hypothesis">待访谈核实</span>
      <h3>As-Is：多系统手工组织</h3>
      <div class="step-list">
        <div class="step"><i>1</i><span>收到告警，在多个系统定位 scene / sample</span></div>
        <div class="step"><i>2</i><span>查找 GT、prediction、模型版本与协议</span></div>
        <div class="step"><i>3</i><span>手工运行或核对指标，回看目标与媒体</span></div>
        <div class="step"><i>4</i><span>编写问题单、寻找 owner、跟踪补证</span></div>
      </div>
    </div>
    <div class="bridge">→</div>
    <div class="panel target">
      <span class="status-chip verified">v0.4 技术闭环</span>
      <h3>To-Be：证据门禁驱动</h3>
      <div class="step-list">
        <div class="step"><i>1</i><span>选择 Case，自动核验证据就绪度</span></div>
        <div class="step"><i>2</i><span>按固定协议确定性重算并判定 L0–L2</span></div>
        <div class="step"><i>3</i><span>LLM 闭集排序；工程师显式采纳或驳回</span></div>
        <div class="step"><i>4</i><span>生成带 owner、evidence、acceptance 的任务包</span></div>
      </div>
    </div>
  </div>
</figure>

v0.4 已在确定性重算与 AI 之间加入**逐目标 TP/FN/FP 复核工作区**。官方 PointPillars case 展示由真实 matcher 结果派生的 23 条记录（11 FN、1 FP、11 TP），并允许在闭集标签中做人工标记；标记写入任务包 schema 1.1。当前相机媒体没有 prediction 框叠加，因此不能把媒体查看写成框级诊断能力。

## 目标用户旅程

| 阶段 | 用户问题 | 系统响应 | 失败恢复 |
| --- | --- | --- | --- |
| 选择 Case | 这是什么来源、什么证据等级？ | 展示来源、样本、模型与 disclosure | 来源不明则阻断 |
| 核验证据 | GT/prediction/protocol 是否一致？ | schema、hash、binding 与 readiness | 缺失则停在 L0/L1 并生成补证任务 |
| 评测重算 | 指标能否从原始输入复算？ | 过滤、匹配、TP/FN/FP 与门禁 | 重算不一致则拒绝来值 |
| AI 辅助 | 先看什么、交给谁？ | 在既有候选/证据/任务中排序 | LLM 失败可安全降级；发布验收失败 |
| 人工决策 | 采纳还是驳回当前现象？ | 无默认选择的 Human Gate；补证通过后续任务与 next gate 表达 | 未完成不得生成任务包 |
| 任务交接 | 谁做什么、怎样算完成？ | 本地任务包与 JSON 导出 | 不自动写入企业系统 |

# 8. 专业场景语义：描述发生了什么，不替代根因

“雨夜高速”“黄昏路口”把道路、天气、时间和交通结构混在一个标签中，难以支撑检索、覆盖率统计与责任判断。AutoInsight 将场景事实、系统表征和证据成熟度拆开记录。

<figure class="diagram">
  <figcaption>图 8-1｜八维工程语义分层<span class="figure-note">ODD/场景条件与系统根因之间设置明确红线。</span></figcaption>
  <div class="semantic-stack">
    <div class="semantic-item"><b>1 场景层级</b>功能场景 / 抽象场景 / 逻辑场景 / 具体场景</div>
    <div class="semantic-item"><b>2 Scenery</b>道路形态、基础设施、静态设施</div>
    <div class="semantic-item"><b>3 环境条件</b>光照、天气、路面、能见度</div>
    <div class="semantic-item"><b>4 动态要素</b>车辆、VRU、密度、交互关系</div>
    <div class="semantic-item"><b>5 自车行为</b>驾驶任务、机动、速度状态；无 CAN 不推断</div>
    <div class="semantic-item"><b>6 触发事件</b>进入评测切片或人工队列的可观察事件</div>
    <div class="semantic-item system"><b>7 系统表征</b>漏检、误检、匹配距离、指标越线</div>
    <div class="semantic-item evidence"><b>8 证据成熟度</b>L0 场景 → L1 输出 → L2 现象 → L3 根因</div>
  </div>
  <div class="callout boundary"><strong>结论红线</strong>降雨、遮挡、密集行人等是场景条件；“训练数据不足”“模型结构不适配”等只能是待验证假设，除非有独立对照实验 artifact。</div>
  <p class="source-note">语义结构参考 GB/T 46896-2025、ISO 34501:2022、ISO 34503:2023 与 ASAM OpenODD 1.0.0；L0–L3 是 AutoInsight 的产品门禁，不是上述标准的分级。</p>
</figure>

## 主演示 Case 的专业表达

| 维度 | 表达 |
| --- | --- |
| 场景层级 | nuScenes 实采具体场景，mini_val，scene-0916 |
| Scenery | 停车设施内部道路、路侧泊车区、自行车停放设施 |
| 环境条件 | 日间；Singapore Queenstown；未从单帧推断天气细节 |
| 动态要素 | 多名行人、公交车、泊车车辆与停放两轮车 |
| 自车行为 | 内部通行；未读取 CAN 时不推断速度或机动 |
| 触发事件 | pedestrian 单帧检测切片触发产品告警 |
| 系统表征 | 固定协议下 11 FN、1 FP、recall 50.00% |
| 证据成熟度 | L2 真实 baseline 评测现象；根因未确认 |

# 9. L0–L3 证据门禁与允许结论

<figure class="diagram">
  <figcaption>图 9-1｜产品证据梯度<span class="figure-note">越高等级需要更多可独立核验的 artifact；LLM 无升级权限。</span></figcaption>
  <div class="gate-ladder">
    <div class="gate ready"><b>L0 · 场景候选</b><p>scene/sample 与 GT 可追溯。</p><small>允许：收录场景或请求补 prediction。禁止：称为模型异常。</small></div>
    <div class="gate ready"><b>L1 · 输出对齐</b><p>指定 prediction artifact 与模型/生产者已绑定。</p><small>允许：进入评测。禁止：自报指标或异常。</small></div>
    <div class="gate ready"><b>L2 · 评测现象</b><p>版本化协议可重算且规则实际触发。</p><small>允许：采纳待复核现象。禁止：直接确认根因或收益。</small></div>
    <div class="gate future"><b>L3 · 根因确认</b><p>独立对照实验 artifact + 人工确认。</p><small>当前没有 verifier，所有请求均停留 L2。</small></div>
  </div>
</figure>

| 等级 | 最低证据 | “采纳”的产品语义 | 驳回/补证 |
| --- | --- | --- | --- |
| L0 | GT 与场景可追溯 | 收录为高价值场景候选 | 退回或补模型输出 |
| L1 | L0 + 指定 prediction 绑定 | 接受该输出进入评测 | 修复版本、token、坐标系 |
| L2 | L1 + 协议 + 本地重算 + alert 触发 | 采纳评测异常为待复核现象 | 修订口径、数据或绑定 |
| L3 | L2 + 可核验对照实验 + reviewer | 确认实验支持的根因 | 退回 L2 继续复核 |

模拟 prediction fixture 虽可验证 L2 契约链路，其 claim scope 始终为 pipeline validation only，不代表真实模型性能。

# 10. 端到端产品使用流程

<figure class="diagram">
  <figcaption>图 10-1｜从 Case 到本地任务包的 7 步闭环</figcaption>
  <div class="flow">
    <div class="node"><strong>01 选择 Case</strong>来源、token、等级</div>
    <div class="node"><strong>02 证据校验</strong>schema / hash / binding</div>
    <div class="node"><strong>03 确定性重算</strong>filter / match / metric</div>
    <div class="node ai"><strong>04 AI 排序</strong>候选 / evidence / task ID</div>
    <div class="node"><strong>05 人工复核</strong>查看限制与证据</div>
    <div class="node human"><strong>06 Human Gate</strong>采纳/驳回 + 理由</div>
    <div class="node output"><strong>07 任务包</strong>owner / acceptance / JSON</div>
  </div>
  <div class="callout boundary"><strong>流程终点</strong>“复核任务准备完成”，不是“根因已经解决”。外部提交在当前原型中始终为 false。</div>
</figure>

## 分支规则

- **L0：**允许查看场景并生成补 prediction / protocol 任务；界面必须阻止模型 bad case 表述。
- **L1：**允许进入协议评测，但未实际触发 alert 时不能标 L2。
- **L2：**允许采纳或驳回“评测现象”，并启动逐目标、阈值分层或标注复核。
- **L3：**当前一律拒绝；只有未来 verifier 验证实验 payload、hash 和 lineage 后才可能进入。
- **LLM 失败：**日常模式允许明确披露的规则降级；发布验收不得用降级冒充真实模型成功。

# 11. 产品功能架构与数据流

<figure class="diagram">
  <figcaption>图 11-1｜三层架构：事实、辅助、决策<span class="figure-note">权限从下往上逐步收窄，最终责任回到工程师。</span></figcaption>
  <div class="architecture">
    <div class="arch-layer">
      <div class="arch-label">事实层<br>确定性</div>
      <div class="arch-cells">
        <div class="arch-cell"><strong>数据适配</strong><br>Case / GT / prediction / model ref</div>
        <div class="arch-cell"><strong>完整性校验</strong><br>schema / hash / lineage / claim scope</div>
        <div class="arch-cell"><strong>Evaluator</strong><br>filter / matcher / TP-FN-FP / metric</div>
        <div class="arch-cell"><strong>Evidence Gate</strong><br>L0–L3 与结论模板</div>
      </div>
    </div>
    <div class="arch-layer ai">
      <div class="arch-label">辅助层<br>受约束 AI</div>
      <div class="arch-cells">
        <div class="arch-cell"><strong>意图整理</strong><br>理解复核目标</div>
        <div class="arch-cell"><strong>闭集候选</strong><br>ranked hypothesis titles</div>
        <div class="arch-cell"><strong>证据选择</strong><br>existing evidence refs</div>
        <div class="arch-cell"><strong>任务排序</strong><br>existing review task IDs</div>
      </div>
    </div>
    <div class="arch-layer human">
      <div class="arch-label">决策层<br>人工负责</div>
      <div class="arch-cells">
        <div class="arch-cell"><strong>证据审查台</strong><br>来源、媒体、taxonomy、metric</div>
        <div class="arch-cell"><strong>Human Gate</strong><br>候选、采纳/驳回、理由</div>
        <div class="arch-cell"><strong>任务选择</strong><br>owner / priority / acceptance</div>
        <div class="arch-cell"><strong>本地任务包</strong><br>audit trail / JSON export</div>
      </div>
    </div>
  </div>
</figure>

## 数据流

1. 公开构建只加载仓库内脱敏合成 Case，并强制排除本地开放数据目录。
2. 完整性校验将 Case、GT、prediction、modelRef/producerRef 与 protocol 强绑定。
3. Evaluator 从原始输入确定性重算指标；调用方提交的现成 metric 不能直接放行。
4. Gate 根据实际可用证据给出等级和允许结论。
5. 确定性 Mock 只读取最小化结构化候选并返回既有枚举 ID；线上不配置外部模型凭据。
6. 本地复验返回值，拒绝未知候选、证据或任务。
7. 工程师完成 Human Gate 后生成本地任务包。

# 12. 核心功能与成熟度

<figure class="diagram">
  <figcaption>图 12-1｜功能成熟度矩阵<span class="figure-note">“已实现”“下一阶段”“企业接入”三种状态不混写。</span></figcaption>
  <table>
    <thead><tr><th>能力</th><th>v0.4 已实现并测试</th><th>下一阶段待验证</th><th>企业接入前</th></tr></thead>
    <tbody>
      <tr><td>Case / 资产导航</td><td>5 个 Case；总览、流程、任务、场景库、数据集独立页面</td><td>用真实工作流校准筛选与排序</td><td>只读事件平台适配</td></tr>
      <tr><td>证据门禁</td><td>L0–L2；L3 拒绝</td><td>更细的 gate reason</td><td>企业协议注册表</td></tr>
      <tr><td>检测评测</td><td>单 sample/class 重算；23 条逐目标 TP/FN/FP 复核</td><td>专家标记一致性与相机框叠加价值</td><td>多模型、多协议适配</td></tr>
      <tr><td>AI</td><td>公开 Mock 闭集排序；页面和摘要显式标注</td><td>真实 LLM 增量价值研究（可选）</td><td>模型网关、成本与供应商治理</td></tr>
      <tr><td>Human Gate</td><td>无默认值；理由与任务必填；匿名研究事件</td><td>真实用户可用性与误导率</td><td>身份、权限、审批链</td></tr>
      <tr><td>任务包</td><td>schema 1.1；目标标记校验；externalSubmission=false</td><td>字段与真实下游工单对齐</td><td>任务系统映射、回执与重试</td></tr>
    </tbody>
  </table>
</figure>

## v0.4 关键落地：逐目标复核

真实工程师不能只看汇总 Recall。v0.4 工作区展示每个 TP/FN/FP 的 token 或 prediction ID、GT/prediction 距离、score、点数、visibility 和匹配状态，并允许“GT 有效、GT 争议、阈值相关、需媒体、无法判断”等闭集人工标记。自动化只验证记录来源、枚举和任务包一致性；它不替代专家判断，也不宣称这些目标已经完成专业复核。

# 13. AI 必要性、权限与安全边界

确定性系统完全能够做 schema、hash、过滤、匹配、metric 和证据门禁。LLM 的必要性假设只在一个窄任务上：面对异构场景语义、证据引用和跨职能任务时，能否更快完成**上下文匹配与优先级排序**。

<figure class="diagram">
  <figcaption>图 13-1｜系统、LLM 与工程师的权限分工</figcaption>
  <div class="responsibility">
    <div class="column"><span class="status-chip verified">确定性系统</span><h3>拥有事实权</h3><ul><li>校验 schema、hash、binding</li><li>过滤、匹配、重算指标</li><li>决定证据等级与错误</li><li>生成事实摘要与结论边界</li></ul></div>
    <div class="column ai"><span class="status-chip source">LLM</span><h3>只有排序权</h3><ul><li>排序已有候选</li><li>选择已有 evidence ID</li><li>选择已有 task ID</li><li>不能新增事实、数值或等级</li></ul></div>
    <div class="column human"><span class="status-chip hypothesis">工程师</span><h3>承担判断责任</h3><ul><li>查阅证据与限制</li><li>显式采纳或驳回现象</li><li>通过任务表达补证要求</li><li>填写依据并对结论负责</li></ul></div>
  </div>
  <div class="callout boundary"><strong>数据边界</strong>原始图像、点云、CAN、车辆标识和完整 GT/PRED 数组不发送给外部 LLM。当前公开原型只发送最小化结构化候选。</div>
</figure>

## 闭集输出契约

LLM 只允许返回三组已有 ID：

- rankedHypothesisTitles：已有候选标题的排序；
- summaryEvidenceRefs：首位候选拥有的 evidence ID；
- reviewTaskIds：已有复核任务 ID。

未知 ID、越权引用、自由生成 metric、试图升级 L2→L3 均由本地校验拒绝。用户可见的数字、model disclosure、单帧范围与根因限制由本地模板生成。

## 产品退出条件

若 Rules-only 在真实试点中同样快、关键遗漏更少或解释成本更低，就保留规则模式，不为了保留“AI”扩大权限。

# 14. 数据与证据契约

<figure class="diagram">
  <figcaption>图 14-1｜Artifact lineage 强绑定<span class="figure-note">每条边都必须有 ID、版本或 hash；缺失不能自动补造。</span></figcaption>
  <div class="lineage">
    <div class="artifact"><b>Dataset</b>nuScenes mini<br>版本 + 包 hash</div>
    <div class="artifact"><b>Sample</b>scene + sample token</div>
    <div class="artifact"><b>GT</b>annotation 切片<br>过滤规则</div>
    <div class="artifact"><b>Prediction</b>artifact ID<br>来源 + hash</div>
    <div class="artifact"><b>Model Ref</b>family<br>checkpoint status</div>
    <div class="artifact"><b>Protocol</b>类别 / 距离 / score / matcher</div>
    <div class="artifact"><b>Evaluation</b>TP/FN/FP<br>metric + gate</div>
    <div class="artifact"><b>Package</b>人工判断<br>任务与证据</div>
  </div>
</figure>

## 最低契约

| 对象 | 必须字段 | 关键拒绝条件 |
| --- | --- | --- |
| Case | caseId、dataset split、scene/sample token、source disclosure | 来源或 token 不可追溯 |
| GT | sample 绑定、类别、translation、点数/过滤状态 | sample 不一致或 schema 非法 |
| Prediction | artifactId、source、hash、claimScope、sample token | 缺来源、hash、范围或样本错配 |
| ModelRef | family、checkpoint/config disclosure | 非 fixture 缺 modelRef；缺口未披露 |
| Protocol | 类别、距离、score、matcher、alert rule、version | 无版本或规则不完整 |
| Evaluation | 输入 hash、过滤计数、match 结果、metric、gate | metric 与原始输入重算不一致 |
| Task Package | case/evaluation refs、人工决策、任务、边界标志 | Human Gate 不完整 |

官方 PointPillars artifact 没有发布精确 checkpoint/config。系统显式记录 checkpointStatus=not_published_in_artifact，而不是虚构 checkpoint hash。

# 15. 真实开放数据 Case：可重算，但不可放大

主演示使用完整 nuScenes v1.0-mini 的 mini_val 场景和 nuScenes 官方 PointPillars val prediction artifact。

<figure class="diagram">
  <figcaption>图 15-1｜真实 Case 证据账本</figcaption>
  <div class="card-grid three">
    <div class="card"><span class="status-chip verified">真实输入</span><h3>nuScenes v1.0-mini</h3><p>10 scenes · 404 samples · 12 sensors · 31,206 sample_data · 18,538 annotations。</p></div>
    <div class="card"><span class="status-chip verified">真实 prediction</span><h3>Official PointPillars artifact</h3><p>6,019 sample keys，3,009,500 predictions；精确 checkpoint/config 未公开。</p></div>
    <div class="card"><span class="status-chip boundary">固定切片</span><h3>scene-0916 / sample d825…9aa</h3><p>pedestrian · 40 m · score ≥ 0.35 · BEV center distance ≤ 2 m。</p></div>
  </div>
  <div class="metric-board">
    <div class="metric"><b>22</b><span>GT</span></div>
    <div class="metric"><b>12</b><span>eligible PRED</span></div>
    <div class="metric"><b>11</b><span>TP</span></div>
    <div class="metric alert"><b>11</b><span>FN</span></div>
    <div class="metric alert"><b>1</b><span>FP</span></div>
    <div class="metric alert"><b>50.00%</b><span>Recall</span></div>
  </div>
  <div class="metric-board" style="margin-top:2mm">
    <div class="metric" style="grid-column: span 2"><b>91.67%</b><span>Precision</span></div>
    <div class="metric" style="grid-column: span 2"><b>0.463 m</b><span>matched center error / mATE</span></div>
    <div class="metric alert" style="grid-column: span 2"><b>&lt; 80%</b><span>AutoInsight 单帧试点门槛</span></div>
  </div>
</figure>

## 可以证明

- 数据集、sample、GT、prediction artifact 与协议可以对齐；
- 在当前单 sample / pedestrian / 固定产品协议下，可以确定性重算 11 TP、11 FN、1 FP；
- 该切片触发 AutoInsight 的 L2 复核门禁。

## 不能证明

- 不是 nuScenes 官方 mAP/NDS；
- 不代表 PointPillars 的整体性能或精确 checkpoint；
- 不代表任何企业或量产系统；
- 不能从单帧 Recall 直接确认工程根因；
- 80% 是试点产品阈值，不是行业或 nuScenes 官方门槛。

# 16. Human Gate 与可审计任务包

AI 分析完成后，系统不会自动采纳任何结论。初始状态中候选、采纳/驳回和任务均无默认值，任务包按钮保持禁用。

<figure class="diagram">
  <figcaption>图 16-1｜Human Gate 状态机</figcaption>
  <div class="decision-flow">
    <div class="box required"><strong>选择候选</strong><br>现象或待证假设</div>
    <div class="box required"><strong>选择处理</strong><br>采纳 / 驳回</div>
    <div class="box required"><strong>填写理由</strong><br>至少 4 个字符</div>
    <div class="box required"><strong>选择任务</strong><br>至少 1 项</div>
    <div class="box output"><strong>生成任务包</strong><br>绑定证据与人工判断</div>
  </div>
</figure>

## 任务包字段

- 唯一 package ID、case ID、gate level 与 disclosure；
- dataset/sample/GT/prediction/model/protocol/evaluation lineage；
- 确定性指标快照和 alert 结果；
- 工程师选择的候选、采纳/驳回、理由与时间；
- 任务 type、owner、priority、evidenceRefs 与 acceptance；
- 下一门禁 nextGate：任务完成后应补齐或验证的证据等级；
- 边界标志：rootCauseConfirmed=false、modelEffectClaimAllowed=false、externalSubmission=false。

## 主演示的两项任务

1. **执行 score threshold 与 visibility 分层敏感性复核**<br>
   Owner：感知评测；固定 GT 与 matcher，对多档 score 进行分层并输出 token 级差异。
2. **逐 token 复核 11 个 pedestrian FN 与 1 个 FP**<br>
   Owner：感知算法；核对 visibility、GT 合法性、prediction score 与匹配状态。

这些任务展示了从评测现象到跨职能行动的转换，但不表示任务已经提交到企业系统。

# 17. 原型信息架构与可用性

原型以 PC 工程工作台为目标，不是管理看板。页面主流程固定为：

**案例与门禁 → AI 辅助分析 → 工程师决策 → 任务交接**

<figure class="diagram">
  <figcaption>图 17-1｜真实 L2 Case 的证据就绪度<span class="figure-note">先确认来源与门禁，再允许 AI 参与。</span></figcaption>
  <div class="screenshot-frame">
    <img src="../validation/screenshots/autoinsight-v0.4-overview-1440x900.png" alt="AutoInsight v0.4 总览与五页导航">
    <div class="screenshot-caption">真实界面截图｜1440×900｜官方 PointPillars Case｜GT、prediction、match policy、metric READY；Engineer decision PENDING。</div>
  </div>
</figure>

<figure class="diagram">
  <figcaption>图 17-2｜受约束分析与 Human Gate</figcaption>
  <div class="card-grid">
    <div class="screenshot-frame"><img src="../validation/screenshots/autoinsight-v0.4-target-review-1440x900.png" alt="AutoInsight 逐目标 TP FN FP 复核"><div class="screenshot-caption">23 条真实 matcher 结果在内层滚动区复核，并写入目标标记。</div></div>
    <div class="screenshot-frame"><img src="../validation/screenshots/autoinsight-v0.4-human-package-1440x900.png" alt="AutoInsight Human Gate 与任务包"><div class="screenshot-caption">工程师显式判断后，本地任务包保留证据边界与目标标记。</div></div>
  </div>
</figure>

## 可用性基线

- 1440×900 为主验收视口，1920×1080 为补充视口；
- 浏览器 100% 缩放；
- 无横向溢出；
- 可见文字不低于 11px，关键内容不低于 13px；
- 切换 Case 自动清空旧分析，防止错配；
- L0 与 L2 使用不同允许动作；
- Human Gate 不提供默认答案；
- 六路相机帧只用于原始场景回看；未绘制 GT/PRED 框时明确标注，不制造伪视觉证据。

# 18. 产品指标与 AI 价值研究

## 北极星指标

**首次可行动结论耗时（TTFA）：**从打开 Case 到生成经专家判定可执行、证据边界正确的任务包所需时间。

<figure class="diagram">
  <figcaption>图 18-1｜指标树与 Rules vs LLM 对照研究</figcaption>
  <div class="card-grid three">
    <div class="card"><span class="number">TTFA</span><h4>效率</h4><p>中位耗时、跨系统跳转、人工编辑步骤。</p></div>
    <div class="card"><span class="number">遗漏</span><h4>质量</h4><p>关键证据遗漏、必需任务遗漏、任务包一次完整率。</p></div>
    <div class="card"><span class="number">0</span><h4>安全红线</h4><p>伪造证据、L0/L2 越级、不可重算指标进入任务包。</p></div>
  </div>
  <div class="compare">
    <div class="panel"><span class="status-chip planned">实验条件 A</span><h3>Rules-only</h3><p>相同 Case、相同候选和任务集合，由固定规则排序。</p></div>
    <div class="bridge">↔</div>
    <div class="panel target"><span class="status-chip planned">实验条件 B</span><h3>LLM-assisted</h3><p>相同输入与权限边界，由 LLM 闭集排序。</p></div>
  </div>
  <p class="source-note">计划：3 名有实际经验的工程师 × 10 个 Case，被试内、顺序平衡；当前尚未执行。</p>
</figure>

## 护栏指标

- 关键证据遗漏率；
- 必需任务遗漏率；
- 决策正确率与结论性修改量；
- 任务包一次完整率；
- 越级结论率与伪造证据率；
- LLM fallback 率；
- 用户对排序有用性的主观评分。

“TTFA 下降 30%”“任务包完整率达到 90%”仅是试点目标假设，不是现有收益。

## 决策门

只有在**无安全红线、TTFA 更低、关键遗漏不升高**时，才继续小范围 LLM 试点；否则保留 Rules-only 或重新定义任务。

# 19. 异常、降级与安全

<figure class="diagram">
  <figcaption>图 19-1｜异常恢复矩阵<span class="figure-note">错误必须告诉用户缺什么、为什么阻断、怎样恢复。</span></figcaption>
  <table>
    <thead><tr><th>异常</th><th>系统动作</th><th>用户可做什么</th><th>允许结论</th></tr></thead>
    <tbody>
      <tr><td>真实场景缺 prediction</td><td>保持 L0，列出缺口</td><td>创建补模型输出任务</td><td>只称场景候选</td></tr>
      <tr><td>artifact 来源/hash/claim scope 缺失</td><td>拒绝契约</td><td>补齐登记或重新导入</td><td>无</td></tr>
      <tr><td>metric 与 GT/PRED 重算不一致</td><td>以失败结束，不信任来值</td><td>修订输入或协议</td><td>无</td></tr>
      <tr><td>alert rule 未实际触发</td><td>最高停在 L1</td><td>检查协议与阈值</td><td>不能标 L2</td></tr>
      <tr><td>Mock 接口不可用或非法引用</td><td>公开发布失败，不生成替代结论</td><td>修复接口或证据契约后重试</td><td>不得冒充真实模型推理</td></tr>
      <tr><td>Human Gate 未完成</td><td>禁用生成按钮</td><td>完成候选、决策、理由、任务</td><td>不能生成任务包</td></tr>
      <tr><td>任何 L3 请求</td><td>因缺 verifier 主动拒绝</td><td>先完成独立对照实验</td><td>保持 L2</td></tr>
    </tbody>
  </table>
</figure>

## 企业安全边界

当前是脱敏合成数据的公开 Mock 原型，未实现 RBAC、DLP、持久审计、retention 与 vendor review。目标架构仍遵循“原始数据留域、最小结构化出域”：媒体、点云、CAN、车辆标识与未脱敏日志留在企业域内，只有经过字段白名单、去标识和审批的最小结构化证据可以进入获批模型服务。

## 风险台账

| 风险 | 概率 / 影响 | 触发信号 | 缓解措施 | Owner |
| --- | --- | --- | --- | --- |
| 单 Case 复核并非真实高频任务 | 中 / 高 | 访谈无法提供重复案例或显著等待成本 | 先做 3 人 × 10 Case，不扩模块 | 产品经理 |
| LLM 不优于 Rules-only | 中 / 中 | TTFA 无改善、遗漏或修改量上升 | 保留规则模式，停止扩大模型权限 | 产品 / 算法 |
| 80% 门槛缺少业务价值 | 高 / 中 | 工程师持续驳回门槛而非 Case | 记录驳回原因，用历史分布与成本重新标定 | 感知评测 |
| 数据、模型或协议谱系错配 | 中 / 高 | hash/binding 失败或无法复算 | 只读适配、强绑定、错误即阻断 | 数据 / MLOps |
| 原始数据或越级结论外泄 | 低 / 极高 | 请求含媒体/私有字段，或 L2 被写成根因 | 最小 payload、DLP、审计、闭集输出与 Human Gate | 安全 / 平台 |

# 20. 企业接入路径与落地约束

<figure class="diagram">
  <figcaption>图 20-1｜从公开原型到企业工作流的控制面</figcaption>
  <div class="timeline">
    <div class="phase current"><h4>阶段 A｜公开 Mock 流</h4><p>脱敏合成 Case、确定性 Mock、Human Gate、人工任务包。</p><small>当前已完成；不配置外部模型或真实数据。</small></div>
    <div class="phase"><h4>阶段 B｜只读适配</h4><p>读取 Case、GT、prediction、protocol、model lineage。</p><small>先验证数据契约和用户价值，不写外部系统。</small></div>
    <div class="phase"><h4>阶段 C｜企业控制</h4><p>IAM/RBAC、DLP、审计、retention、供应商审批。</p><small>任一控制缺失，不进入生产数据。</small></div>
    <div class="phase"><h4>阶段 D｜受控写入</h4><p>任务映射、schema version、idempotency、审批、回执与重试。</p><small>只有业务价值和安全门均通过才进入。</small></div>
  </div>
</figure>

## 接入前必须获得的企业输入

- 真实 Case ID、数据集、模型、协议和任务系统之间的映射；
- 3–5 名目标工程师的工作流与基线；
- 数据分级、字段出域、模型供应商和日志保留策略；
- 车型/项目/角色维度的权限模型；
- 评测协议注册、审批和回滚机制；
- 任务系统 owner、状态、验收、幂等与回执规则。

企业只读适配的通过条件不是“接口能连上”，而是同一 Case 的证据 lineage 可以跨系统复现，并且用户研究证明该流程值得继续。

# 21. 路线图、退出条件与产品判断

<figure class="diagram">
  <figcaption>图 21-1｜带决策门的路线图</figcaption>
  <div class="timeline">
    <div class="phase current"><span class="status-chip verified">已完成</span><h4>Phase 0｜公开闭环可用</h4><p>脱敏构建、确定性 Mock、Human Gate、任务包与 PC 发布门禁。</p><small>退出条件：链路不可复现、数据越界或结论越级。</small></div>
    <div class="phase"><span class="status-chip planned">当前优先</span><h4>Phase 1｜用户价值</h4><p>复核与研究工具已就绪；执行 3 人 × 10 Case 的 Rules vs LLM 研究。</p><small>退出条件：任务不高频、AI 无增量或安全红线。</small></div>
    <div class="phase"><span class="status-chip planned">有条件进入</span><h4>Phase 2｜企业适配</h4><p>只读 adapter、权限、DLP、审计、字段映射。</p><small>进入条件：真实价值成立且控制面获批。</small></div>
    <div class="phase"><span class="status-chip boundary">远期</span><h4>Phase 3｜验证与写入</h4><p>L3 experiment verifier；审批后的外部任务写入。</p><small>不作为当前承诺。</small></div>
  </div>
</figure>

## 三项产品取舍

1. **先证据、后 AI：**把确定性事实层做硬，减少模型自由生成的表面智能。
2. **先单 Case、后平台：**用一条可测闭环确认价值，避免重建已有重平台。
3. **先用户研究、后权限扩张：**只有 LLM 带来可量化增量，才讨论更复杂的能力。

# 22. 总结：已经证明什么，下一步验证什么

<figure class="diagram">
  <figcaption>图 22-1｜事实—假设—下一步</figcaption>
  <div class="card-grid three">
    <div class="card"><span class="status-chip verified">已验证事实</span><h3>公开闭环可复现</h3><p>脱敏 Case、证据规则、确定性 Mock、Human Gate、本地任务包和 PC 门禁已连通。</p></div>
    <div class="card"><span class="status-chip hypothesis">未验证假设</span><h3>真实业务价值</h3><p>问题频率、基线耗时、80% 门槛价值、任务字段适配和 LLM 增量仍需真实团队验证。</p></div>
    <div class="card"><span class="status-chip planned">下一步实验</span><h3>真实工程师对照研究</h3><p>使用已实现的条件锁定和匿名记录工具，以 3 名工程师、10 个 Case 比较 Rules-only 与 LLM-assisted。</p></div>
  </div>
</figure>

AutoInsight AI 当前最有价值的不是“AI 能说出一个原因”，而是把一个“看起来有问题”的告警变成**可以重算、可以质疑、可以交接的工程对象**。

面向企业的下一步问题也因此非常具体：

> 真实团队流程里，Case ID、模型版本、评测协议与复核任务最容易在哪一步断开？

# 附录 A｜术语与口径

| 术语 | 本项目定义 |
| --- | --- |
| Case | 被规则、评测或工程师触发，进入复核队列的最小工程对象 |
| GT | Ground Truth；与 sample 绑定的参考标注 |
| Prediction artifact | 指定来源、hash、claim scope 与 sample 绑定的模型输出文件 |
| Protocol | 类别映射、过滤、距离、score、matcher、alert rule 的版本化组合 |
| L0–L3 | AutoInsight 产品证据等级，不是行业标准 |
| L2 评测现象 | 固定协议下本地重算且 alert 触发的待复核现象 |
| L3 根因确认 | 需要独立可核验对照实验 artifact 与人工确认；当前未实现 |
| Human Gate | 无默认答案的人工决策门，要求候选、处理、理由与任务 |
| TTFA | 从打开 Case 到生成可行动任务包的首次可行动结论耗时 |
| mATE 0.463 m | 当前匹配 TP 的中心距离平均值；仅用于本产品切片描述 |

# 附录 B｜公开来源

1. [GB/T 46896-2025《道路车辆 自动驾驶系统测试场景 术语》](https://std.samr.gov.cn/gb/search/gbDetailed?id=473EBB99D6F9455EE06397BE0A0ABB9A)：全国标准信息公共服务平台。
2. [ISO 34501:2022](https://www.iso.org/standard/78950.html) 与 [ISO 34503:2023](https://www.iso.org/standard/78952.html)：测试场景术语与 ODD 规范。
3. [ASAM OpenODD](https://publications.pages.asam.net/standards/ASAM_OpenODD/ASAM_OpenODD/latest/specification/06_model_concept/06_01_openodd_model.html) 与 [ASAM OpenSCENARIO](https://www.asam.net/standards/detail/openscenario/)：运行条件与仿真场景表达。
4. Motional / nuScenes：[官方教程](https://www.nuscenes.org/public/tutorials/nuscenes_tutorial.html)、[Detection Task](https://github.com/nutonomy/nuscenes-devkit/blob/master/python-sdk/nuscenes/eval/detection/README.md) 与 [Dataset Terms](https://www.nuscenes.org/terms-of-use)。
5. 工具链官方资料：[ROS 2 rosbag2](https://docs.ros.org/en/foxy/Tutorials/Beginner-CLI-Tools/Recording-And-Playing-Back-Data/Recording-And-Playing-Back-Data.html)、[CVAT](https://docs.cvat.ai/docs/getting_started/overview/)、[FiftyOne](https://docs.voxel51.com/user_guide/evaluation.html)、[DVC](https://doc.dvc.org/start)、[Kubeflow Pipelines](https://www.kubeflow.org/docs/components/pipelines/concepts/pipeline/)、[MLflow Model Registry](https://www.mlflow.org/docs/latest/ml/model-registry/workflow/) 与 [CARLA](https://carla.readthedocs.io/en/0.9.13/ts_traffic_simulation_overview/)。
6. 本项目公开文档：[工具链调研](../research/closed-loop-toolchain.md)、[场景语义分类](../product/scenario-taxonomy.md)、[评测证据契约](../product/evaluation-contract.md)、[开放数据影子测试](../validation/open-data-shadow-test.md)、[测试报告](../validation/test-report.md)。

# 附录 C｜当前发布验收矩阵

| 验收项 | 方法 | 当前证据 |
| --- | --- | --- |
| 服务可启动 | Node.js 20+ 本地服务 | 已通过 |
| 核心 happy path | 脱敏 L2 Case → Mock → Human Gate → task package | 已通过 |
| L0 证据不足 | 缺 prediction/protocol 时阻断模型结论 | 已通过 |
| 指标可信 | 从 GT/PRED/protocol 重算，拒绝来值错配 | 已通过 |
| 公开数据边界 | 构建排除 `app/assets/open-data/`，仅含 2 个脱敏 Case | 已通过 |
| Mock LLM | `mode=mock`、确定性输出、明确非专家结论 | 已通过 |
| 自动化测试 | Node 测试 | 63 / 63 |
| PC 可用性 | 1440×900、1920×1080、100% 缩放 | 已通过 |
| 证据边界 | L0/L2 不越级；L3 主动拒绝 | 已通过 |
| 业务收益 | 3 名工程师 × 10 Case 对照研究 | 尚未执行 |

---

**版本说明：**本方案使用公开原型 v0.7 的实际能力作为基线；真实 LLM、真实用户研究和企业接入能力仍以“可选专项验证”“待验证”或“有条件进入”标记。原始数据、私有凭据与内部推演文档不进入公开交付物。
