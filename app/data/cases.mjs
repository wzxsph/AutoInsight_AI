export const cases = [
  {
    id: "BC-20260708-0142",
    title: "高速公路主线切入｜目标跟踪 ID 切换",
    scene: "受限通行高速公路 / 主线行驶 / 夜间小雨",
    eventType: "Cut-in（目标车切入）",
    caseType: "异常分析 Case",
    severity: "P1",
    status: "待分析",
    timestamp: "2026-07-08 21:43:18",
    vehicle: "DEMO-017",
    modelVersion: "perception-v3.4.2",
    datasetVersion: "demo-set-2026.07",
    tags: ["受限通行高速公路", "Cut-in", "低照度", "局部遮挡", "MOT ID Switch"],
    scenarioTaxonomy: {
      standard: "GB/T 46896-2025 / ISO 34501:2022",
      abstractionLevel: "具体场景（Concrete scenario）",
      scenery: "受限通行高速公路｜主线车道",
      environmentalConditions: "夜间｜照度 8 lux｜小雨",
      dynamicElements: "目标车辆：SUV｜相邻车道切入",
      egoBehavior: "主线纵向行驶｜风险目标稳定后减速",
      triggerEvent: "目标车切入 + 局部遮挡",
      systemPhenomenon: "检测置信度下降｜MOT ID Switch",
      evidenceMaturity: "L2 异常现象已观测｜根因待对照验证"
    },
    evidenceGate: {
      level: "L2",
      inputs: {
        groundTruth: { status: "ready", label: "Ground truth", detail: "脱敏合成逐帧标签｜目标 ID 581" },
        prediction: { status: "ready", label: "Model prediction", detail: "perception-v3.4.2｜Detection + Tracker" },
        matchPolicy: { status: "ready", label: "Match policy", detail: "空间连续性 + track identity｜confidence floor 0.40" },
        metric: { status: "ready", label: "Alert metric", detail: "MOT ID Switch count｜1 > 0" }
      },
      disclosure: {
        type: "desensitized_synthetic",
        badge: "SYNTHETIC EVALUATION EVIDENCE",
        text: "脱敏合成的模型与标注证据，仅用于演示分析闭环，不代表量产模型性能。"
      },
      lineage: {
        groundTruth: { artifactId: "GT-DEMO-0142-v1", sourceType: "desensitized_synthetic", datasetVersion: "demo-set-2026.07" },
        prediction: { artifactId: "PRED-DEMO-0142-v1", sourceType: "desensitized_synthetic", modelRef: "perception-v3.4.2", claimScope: "prototype_demonstration_only" },
        protocol: { artifactId: "PROTO-MOT-0142-v1", owner: "感知评测", version: "1.0" }
      },
      evaluation: {
        kind: "event_metric",
        metricName: "MOT ID Switch count",
        metricValue: 1,
        metricUnit: "次 / 事件窗口",
        alertOperator: ">",
        alertThreshold: 0,
        alertTriggered: true
      }
    },
    visual: {
      variant: "cutin",
      targetLabel: "ID 744",
      detectionLabel: "0.31 · LOW",
      timeLabel: "T − 0.21s",
      environmentLabel: "8 lux · 小雨"
    },
    summary: "目标车切入后，检测置信度短时下降并发生跟踪 ID 切换，最小 TTC 下降至 1.2 秒。",
    metrics: [
      { label: "最小 TTC", value: "1.2", unit: "s", tone: "danger" },
      { label: "检测延迟", value: "320", unit: "ms", tone: "warning" },
      { label: "最低置信度", value: "0.31", unit: "", tone: "warning" },
      { label: "接管", value: "否", unit: "", tone: "success" }
    ],
    timeline: [
      { time: "T−1.20s", title: "目标车进入相邻车道", detail: "Track ID 581，置信度 0.74", tone: "normal" },
      { time: "T−0.48s", title: "车身遮挡与雨滴反光", detail: "置信度降至 0.31", tone: "warning" },
      { time: "T−0.21s", title: "跟踪 ID 切换", detail: "581 → 744", tone: "danger" },
      { time: "T+0.18s", title: "规划模块发出减速", detail: "最小 TTC 1.2s，未碰撞", tone: "success" }
    ],
    evidence: [
      {
        id: "E-01",
        source: "Camera / Perception",
        time: "T−0.48s ~ T−0.16s",
        value: "confidence 0.74 → 0.31",
        observation: "切入车辆被前车局部遮挡，同时出现路面反光；检测框连续 8 帧低于 0.40。"
      },
      {
        id: "E-02",
        source: "Tracker",
        time: "T−0.21s",
        value: "ID 581 → 744",
        observation: "目标位置连续，但跟踪实体发生一次 ID 切换。"
      },
      {
        id: "E-03",
        source: "CAN / Planning",
        time: "T+0.18s",
        value: "brake request 18%",
        observation: "规划模块在风险目标稳定后发出减速请求，车辆未接管、未碰撞。"
      },
      {
        id: "E-04",
        source: "Environment",
        time: "事件窗口",
        value: "8 lux / rain=light",
        observation: "环境照度低，雨量为小雨；传感器健康状态无异常报码。"
      }
    ],
    analysisHeadline: "低照度与局部遮挡条件下同时观测到检测波动和响应延迟；两者关系仍需对照验证。",
    hypotheses: [
      {
        title: "低照度 + 局部遮挡下的检测鲁棒性不足",
        level: "高概率",
        evidenceRefs: ["E-01", "E-04"],
        caveat: "相关性强，但仍需同类样本对照实验确认因果。"
      },
      {
        title: "跟踪 ID 切换放大了目标稳定时间",
        level: "次要因素",
        evidenceRefs: ["E-01", "E-02"],
        caveat: "需要回放 tracker 中间状态，确认 ID 切换对下游延迟的实际贡献。"
      }
    ],
    tasks: [
      {
        id: "TASK-DATA-0142",
        type: "数据挖掘",
        owner: "数据工程",
        priority: "P1",
        title: "检索 50 条夜间降雨 × 遮挡 Cut-in 对照样本",
        acceptance: "覆盖照度 5–20 lux、遮挡率 20%–60%，包含成功与失败样本。",
        evidenceRefs: ["E-01", "E-04"]
      },
      {
        id: "TASK-LABEL-0142",
        type: "标注复核",
        owner: "标注 QA",
        priority: "P1",
        title: "复核连续帧目标 ID 与遮挡属性",
        acceptance: "8 帧低置信窗口完成双人复核，争议标签进入仲裁。",
        evidenceRefs: ["E-01", "E-02"]
      },
      {
        id: "TASK-TEST-0142",
        type: "回归验证",
        owner: "仿真测试",
        priority: "P2",
        title: "生成夜间降雨 Cut-in 参数化回归任务",
        acceptance: "在 3 档照度 × 3 档遮挡率下验证 TTC 与检测连续性。",
        evidenceRefs: ["E-01", "E-03", "E-04"]
      }
    ],
    limitations: [
      "当前为单车单次事件，不能直接代表模型整体性能。",
      "原型未读取原始视频与点云，只展示已经同步和脱敏的结构化证据。",
      "高概率成因不是最终根因，需由工程师结合回放与对照实验确认。"
    ]
  },
  {
    id: "BC-20260710-0087",
    title: "信号控制交叉口 VRU 横穿｜连续 5 帧漏检",
    scene: "城市道路 / 信号控制交叉口 / 黄昏逆光",
    eventType: "VRU pedestrian crossing（行人横穿）",
    caseType: "异常分析 Case",
    severity: "P1",
    status: "待分析",
    timestamp: "2026-07-10 18:57:06",
    vehicle: "DEMO-021",
    modelVersion: "perception-v3.4.2",
    datasetVersion: "demo-set-2026.07",
    tags: ["信号控制交叉口", "VRU", "行人横穿", "逆光", "连续漏检"],
    scenarioTaxonomy: {
      standard: "GB/T 46896-2025 / ISO 34501:2022",
      abstractionLevel: "具体场景（Concrete scenario）",
      scenery: "城市道路｜信号控制十字交叉口",
      environmentalConditions: "黄昏｜逆光｜ROI 高光溢出 18%",
      dynamicElements: "弱势交通参与者（VRU）：行人｜横穿",
      egoBehavior: "交叉口进路行驶｜AEB 触发停车",
      triggerEvent: "A 柱遮挡恢复 + 逆光",
      systemPhenomenon: "目标检测连续 5 帧漏检｜随后重新检出",
      evidenceMaturity: "L2 异常现象已观测｜根因待对照验证"
    },
    evidenceGate: {
      level: "L2",
      inputs: {
        groundTruth: { status: "ready", label: "Ground truth", detail: "脱敏合成逐帧标签｜VRU pedestrian" },
        prediction: { status: "ready", label: "Model prediction", detail: "perception-v3.4.2｜Camera detection" },
        matchPolicy: { status: "ready", label: "Match policy", detail: "逐帧目标匹配｜confidence floor 0.40" },
        metric: { status: "ready", label: "Alert metric", detail: "连续漏检帧数｜5 > 3" }
      },
      disclosure: {
        type: "desensitized_synthetic",
        badge: "SYNTHETIC EVALUATION EVIDENCE",
        text: "脱敏合成的模型与标注证据，仅用于演示分析闭环，不代表量产模型性能。"
      },
      lineage: {
        groundTruth: { artifactId: "GT-DEMO-0087-v1", sourceType: "desensitized_synthetic", datasetVersion: "demo-set-2026.07" },
        prediction: { artifactId: "PRED-DEMO-0087-v1", sourceType: "desensitized_synthetic", modelRef: "perception-v3.4.2", claimScope: "prototype_demonstration_only" },
        protocol: { artifactId: "PROTO-FN-0087-v1", owner: "感知评测", version: "1.0" }
      },
      evaluation: {
        kind: "event_metric",
        metricName: "Consecutive false-negative frames",
        metricValue: 5,
        metricUnit: "帧",
        alertOperator: ">",
        alertThreshold: 3,
        alertTriggered: true
      }
    },
    visual: {
      variant: "pedestrian",
      targetLabel: "PEDESTRIAN",
      detectionLabel: "5 FRAMES · MISS",
      timeLabel: "T − 0.72s",
      environmentLabel: "逆光 · 18% clipping"
    },
    summary: "行人从 A 柱遮挡区进入车道，逆光窗口内出现 5 帧漏检，AEB 正常触发。",
    metrics: [
      { label: "最小 TTC", value: "1.8", unit: "s", tone: "warning" },
      { label: "连续漏检", value: "5", unit: "帧", tone: "danger" },
      { label: "AEB 触发", value: "是", unit: "", tone: "success" },
      { label: "碰撞", value: "否", unit: "", tone: "success" }
    ],
    timeline: [
      { time: "T−1.40s", title: "行人接近路缘", detail: "被 A 柱局部遮挡", tone: "normal" },
      { time: "T−0.72s", title: "进入逆光区域", detail: "连续 5 帧无目标框", tone: "danger" },
      { time: "T−0.38s", title: "重新检出行人", detail: "置信度 0.63", tone: "warning" },
      { time: "T+0.05s", title: "AEB 触发", detail: "车辆安全停车", tone: "success" }
    ],
    evidence: [
      {
        id: "E-11",
        source: "Camera / Perception",
        time: "T−0.72s ~ T−0.55s",
        value: "5 frames missing",
        observation: "行人离开 A 柱遮挡后处于逆光区域，连续 5 帧无检测框。"
      },
      {
        id: "E-12",
        source: "Exposure metadata",
        time: "T−0.72s",
        value: "highlight clipping 18%",
        observation: "事件 ROI 高光溢出比例明显高于该路段基线。"
      },
      {
        id: "E-13",
        source: "AEB / CAN",
        time: "T+0.05s",
        value: "AEB active",
        observation: "目标重新检出后 AEB 正常触发，车辆无碰撞。"
      }
    ],
    analysisHeadline: "遮挡恢复与逆光条件下观测到短时漏检；AEB 链路响应记录正常，关联关系待复核。",
    hypotheses: [
      {
        title: "逆光下遮挡恢复样本覆盖不足",
        level: "高概率",
        evidenceRefs: ["E-11", "E-12"],
        caveat: "需与同地点非逆光时段样本对照，排除路口背景干扰。"
      },
      {
        title: "A 柱遮挡后的重识别延迟",
        level: "次要因素",
        evidenceRefs: ["E-11", "E-13"],
        caveat: "当前未包含跨相机跟踪状态，不能判断是否存在重识别问题。"
      }
    ],
    tasks: [
      {
        id: "TASK-DATA-0087",
        type: "数据挖掘",
        owner: "数据工程",
        priority: "P1",
        title: "检索遮挡恢复 × 逆光行人样本",
        acceptance: "包含 3 个太阳高度角区间和至少 2 类遮挡物。",
        evidenceRefs: ["E-11", "E-12"]
      },
      {
        id: "TASK-LABEL-0087",
        type: "标注复核",
        owner: "标注 QA",
        priority: "P1",
        title: "补充 occlusion 与 truncation 属性",
        acceptance: "对事件前后 2 秒逐帧复核，记录属性变化点。",
        evidenceRefs: ["E-11"]
      },
      {
        id: "TASK-TEST-0087",
        type: "回归验证",
        owner: "仿真测试",
        priority: "P2",
        title: "构建逆光行人横穿回归矩阵",
        acceptance: "覆盖速度、遮挡时长与光照方向组合，AEB 触发无退化。",
        evidenceRefs: ["E-11", "E-12", "E-13"]
      }
    ],
    limitations: [
      "缺少跨相机跟踪中间状态，不能确认重识别链路。",
      "高光溢出与漏检存在时间相关性，但尚未通过对照实验验证因果。",
      "原型数据均为合成展示数据，不用于评价真实量产模型。"
    ]
  }
];
