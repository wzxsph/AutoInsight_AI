# AutoInsight AI 场景语义分类与命名规范

> 版本：v0.4｜目标：让案例可检索、可比较、可重算、可进入评测与闭环任务，而不是用“雨夜高速”这类宣传式短语代替工程语义。

## 1. 采用的标准框架

本产品不自创自动驾驶场景标准，采用以下公开规范做轻量映射：

- **GB/T 46896-2025《道路车辆 自动驾驶系统测试场景 术语》 / ISO 34501:2022**：统一场景、功能场景、抽象场景、逻辑场景和具体场景等术语。国家标准信息平台已将 GB/T 46896-2025 标记为现行标准；该标准修改采用 ISO 34501:2022。[全国标准信息公共服务平台](https://std.samr.gov.cn/gb/search/gbDetailed?id=473EBB99D6F9455EE06397BE0A0ABB9A)、[ISO 34501:2022](https://www.iso.org/standard/78950.html)
- **ISO 34503:2023 / ASAM OpenODD**：用层级化 taxonomy 描述 ADS 的运行条件。当前产品使用 `Scenery`、`Environmental conditions`、`Dynamic elements` 三组顶层语义，不把 ODD 条件与系统异常混为一谈。[ISO 34503](https://www.iso.org/standard/78952.html)、[ASAM OpenODD 概念模型](https://publications.pages.asam.net/standards/ASAM_OpenODD/ASAM_OpenODD/latest/specification/06_model_concept/06_01_openodd_model.html)
- **ASAM OpenSCENARIO 2.0**：参考从抽象描述到具体场景的层级关系；具体场景要求相关参数在演化过程中被确定，逻辑场景则仍包含参数范围。[ASAM 场景抽象说明](https://publications.pages.asam.net/standards/ASAM_OpenSCENARIO/ASAM_OpenSCENARIO_DSL/v2.0.0/conceptual-overview/scenario-abstraction.html)
- **nuScenes taxonomy**：真实开放数据中的 `category` 表示对象类别，`attribute` 表示同一实例随时间变化的属性；例如 `vehicle.moving`、`vehicle.parked`、`pedestrian.moving`。[nuScenes 官方教程](https://www.nuscenes.org/public/tutorials/nuscenes_tutorial.html)

这是一套产品数据契约，不宣称当前原型已经完整实现或通过上述标准的一致性认证。

## 2. Case 的八个必填维度

| 维度 | 要回答的问题 | 示例 |
| --- | --- | --- |
| 场景层级 | 当前是功能、抽象、逻辑还是具体场景？ | 具体场景（实采记录） |
| 道路与基础设施 / Scenery | 在什么道路拓扑和基础设施中？ | 城市道路｜信号控制十字交叉口 |
| 环境条件 | 光照、天气、路面等外部条件是什么？ | 黄昏｜逆光｜ROI 高光溢出 18% |
| 动态要素 | 哪类交通参与者，以什么状态出现？ | VRU：行人｜横穿 |
| 自车行为 | Ego 正在执行什么动态驾驶任务或机动？ | 交叉口进路行驶｜AEB 触发停车 |
| 触发事件 | 哪个事件定义分析窗口？ | A 柱遮挡恢复 + 逆光 |
| 系统表征 | 可观测到什么模型或系统现象？ | 目标检测连续 5 帧漏检 |
| 证据成熟度 | 当前结论可以走到哪一层？ | L2 异常现象已观测｜根因待验证 |

关键边界：`夜间`、`降雨`、`逆光`、`道路施工`、`遮挡`属于运行条件或触发条件；它们可以与异常相关，但本身不是已经证实的模型根因。

## 3. 专业命名模板

案例标题使用：

```text
[道路拓扑或功能场景]｜[触发事件或系统表征]
```

标题只承担快速定位，完整语义由八个结构化维度表达。

| 旧名称 | 新名称 | 为什么更专业 |
| --- | --- | --- |
| 雨夜高速 · SUV Cut-in 响应延迟 | 高速公路主线切入｜目标跟踪 ID 切换 | 区分道路拓扑、目标机动和 MOT 异常表征；夜间小雨下沉为环境条件 |
| 黄昏路口 · 行人横穿短时漏检 | 信号控制交叉口 VRU 横穿｜连续 5 帧漏检 | 明确交叉口控制类型、弱势交通参与者和可测量的漏检窗口 |
| 路口大型车辆遮挡影子测试 | 城市交叉口左转｜大型车辆遮挡 · 模型证据待补 | 明确这是场景候选，不暗示已有待评模型异常 |

## 4. 术语表

| 术语 | 产品内含义 |
| --- | --- |
| ODD | 自动驾驶系统被设计为可运行的外部条件集合；不等同于单次采集到的场景 |
| COD | 某一时刻和位置实际观测到的当前运行条件 |
| VRU | Vulnerable Road User，弱势交通参与者；本项目当前指行人 |
| Cut-in | 相邻车道目标车横向进入自车所在车道的机动 |
| MOT ID Switch | Multi-Object Tracking 中同一物理目标的跟踪身份发生切换 |
| 漏检 / False Negative | GT 中存在目标，但在规定匹配与阈值口径下模型未输出有效检测 |
| Occlusion | 目标部分或全部被其他实体遮挡；应与图像边界截断 Truncation 分开 |
| TTC | Time to Collision；需要同时声明计算对象、运动假设和时间点 |

## 5. AutoInsight 证据成熟度（产品定义）

该分级不是国家或行业标准，而是产品内部用于约束数据契约、AI 表达和人工流转权限的门禁。等级描述的是**当前证据能支持什么结论**，不是风险严重度。

| 等级 | 必备输入与升级条件 | 允许的结论与动作 | 明确禁止 |
| --- | --- | --- | --- |
| **L0 场景候选** | 场景数据与来源可追溯；可以有 GT，但没有与该 sample / frame 对齐的待评 prediction | 识别困难场景、建立检索切片、派发补 prediction / 协议任务 | 计算模型异常指标；称为已确认 bad case；讨论模型根因 |
| **L1 Prediction 已对齐** | 原始 GT 与原始 prediction 已按 dataset、sample / frame、类别和坐标系对齐；prediction 绑定模型或 artifact lineage | 确认“这份模型输出可进入评测”，派发协议复核任务 | 把“有 prediction”写成“有异常”；携带已就绪 metric 或已触发门槛 |
| **L2 评测现象已观测** | 在 L1 基础上，提供版本化过滤、类别映射、score threshold、匹配方法、metric 与门槛；本地确定性 evaluator 必须从**原始 GT 与原始 prediction 重算**且实际触发门槛 | 表达“在固定协议下观测到 TP / FN / FP、召回率、ID Switch 或时延异常”；由工程师采纳为待复核现象 | 信任调用方自报 metric；把单帧/单切片扩张为整体性能；把相关条件写成根因 |
| **L3 根因经人工对照验证** | 在 L2 基础上，具备成功/失败对照、消融、参数或版本对照的 experiment artifact；记录 reviewer / role，并由工程师显式确认 | 将经过对照实验支持的因素登记为已验证根因，并进入改模与回归效果评估 | 由导入器或 LLM 自动升级；仅凭自然语言解释、置信度或一次异常升级 |

门禁必须单向使用：L0 缺 prediction 时先补齐证据进入 L1；L1 只有在协议固定并完成确定性重算后才能进入 L2；L2 只有在人工确认的对照实验 artifact 存在时才能进入 L3。驳回某一层结论不会删除原始证据，而是退回补齐对应输入。

L3 是 taxonomy 中的目标状态；v0.4 公开原型尚无 experiment artifact verifier，因此实现上主动拒绝所有 L3 请求，当前五个 case 的最高可用等级为 L2。

### 5.1 Artifact 与模型版本的边界

“官方 baseline prediction artifact”只证明 prediction 的发布来源和内容可校验，不等于训练过程可复现。以 nuScenes 官方 PointPillars val artifact 为例，产品可以记录下载 URL、压缩包与成员哈希、sample token、prediction payload 和评测协议；但公开 artifact 没有给出精确 checkpoint/config hash，因此必须显示 `checkpoint/config 未公开`，不得写成“已复现官方模型”。

同理，官方 prediction 也不自动等于官方 benchmark 结果。AutoInsight 当前 `score ≥ 0.35`、类别范围过滤和 `center distance ≤ 2 m` 的单帧产品门禁，只用于验证本产品的证据闭环；它不是 nuScenes 官方 mAP/NDS，也不能代表模型整体性能或量产系统表现。

### 5.2 当前五个 Case 的证据口径

| Case | 数据 / prediction 属性 | 门禁口径 | 可以证明 |
| --- | --- | --- | --- |
| `BC-20260708-0142` | 脱敏合成 GT、prediction 与 MOT event metric | L2 演示证据 | Human Gate 与跨职能任务流可运行；不代表真实模型性能 |
| `BC-20260710-0087` | 脱敏合成 GT、prediction 与连续 FN event metric | L2 演示证据 | 检测异常分析流程可运行；不代表真实模型性能 |
| `OD-NUSC-0061-0001` | 真实 nuScenes scene / GT，缺指定模型 prediction | L0 | 真实场景可追溯且模型证据缺口会被门禁阻断 |
| `OD-NUSC-0061-EVAL-0001` | 真实 GT + 公开可重建的模拟 prediction | L2 沙盒 | 原始输入、协议、重算、哈希绑定的数据契约可运行；不代表任何训练模型 |
| `OD-NUSC-0916-POINTPILLARS-0001` | 真实 mini_val GT + nuScenes 官方 PointPillars prediction artifact | L2 真实 baseline 评测现象 | 固定产品协议下单帧 pedestrian 门槛被触发；根因、整体性能与 checkpoint 可复现性均未确认 |

只有 L1 以上才能讨论“模型输出进入 bad-case 评测”，只有 L2 才能声称“固定协议下观测到评测现象”，只有 L3 才允许把候选原因升级为已验证根因。
