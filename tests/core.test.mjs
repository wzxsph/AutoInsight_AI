import test from "node:test";
import assert from "node:assert/strict";

import {
  AnalysisError,
  DecisionError,
  analyzeCase,
  createDecisionPackage,
  extractJsonObjectText,
  searchCases
} from "../app/core.mjs";
import { cases } from "../app/data/cases.mjs";

test("searchCases finds a case by professional scenario taxonomy", () => {
  const result = searchCases(cases, "Cut-in MOT");
  assert.equal(result.length, 1);
  assert.equal(result[0].id, "BC-20260708-0142");
});

test("every case separates ODD conditions, behavior and system phenomenon", () => {
  for (const caseItem of cases) {
    assert.match(caseItem.scenarioTaxonomy.standard, /GB\/T 46896-2025/);
    assert.ok(caseItem.scenarioTaxonomy.scenery);
    assert.ok(caseItem.scenarioTaxonomy.environmentalConditions);
    assert.ok(caseItem.scenarioTaxonomy.dynamicElements);
    assert.ok(caseItem.scenarioTaxonomy.triggerEvent);
    assert.ok(caseItem.scenarioTaxonomy.systemPhenomenon);
    assert.ok(caseItem.scenarioTaxonomy.evidenceMaturity);
  }
});

test("analyzeCase returns traceable hypotheses and closure tasks", () => {
  const result = analyzeCase(cases[0], "分析高速公路主线 Cut-in 场景中的 MOT ID Switch 并生成闭环任务");

  assert.equal(result.decisionStatus, "待工程师确认");
  assert.equal(result.traceability.evidenceCount, 4);
  assert.equal(result.tasks.length, 3);
  assert.equal(result.confidence, undefined);
  assert.ok(result.hypotheses.every((item) => item.level));
  assert.ok(result.hypotheses.every((item) => item.evidence.length >= 1));
  assert.ok(result.limitations.length >= 1);
  assert.equal(result.traceability.scenarioStandard, cases[0].scenarioTaxonomy.standard);
});

test("analyzeCase refuses a case without standardized scenario taxonomy", () => {
  const brokenCase = structuredClone(cases[0]);
  delete brokenCase.scenarioTaxonomy.systemPhenomenon;

  assert.throws(
    () => analyzeCase(brokenCase, "分析异常原因"),
    (error) => error instanceof AnalysisError && error.code === "INVALID_SCENARIO_TAXONOMY"
  );
});

test("analyzeCase rejects an empty or underspecified prompt", () => {
  assert.throws(
    () => analyzeCase(cases[0], "看下"),
    (error) => error instanceof AnalysisError && error.code === "EMPTY_QUERY"
  );
});

test("analyzeCase rejects a question outside the selected evidence scope", () => {
  assert.throws(
    () => analyzeCase(cases[0], "帮我预订明天上午的会议室"),
    (error) => error instanceof AnalysisError && error.code === "UNSUPPORTED_QUERY"
  );
});

test("analyzeCase refuses hypotheses with missing evidence references", () => {
  const brokenCase = structuredClone(cases[0]);
  brokenCase.hypotheses[0].evidenceRefs.push("E-NOT-FOUND");

  assert.throws(
    () => analyzeCase(brokenCase, "分析异常原因"),
    (error) => error instanceof AnalysisError && error.code === "INCOMPLETE_EVIDENCE"
  );
});

test("extractJsonObjectText removes compatible-model reasoning and code fences", () => {
  const output = '<think>内部推理不会进入报告</think>\n```json\n{"headline":"受约束结果"}\n```';
  assert.deepEqual(JSON.parse(extractJsonObjectText(output)), { headline: "受约束结果" });
});

test("extractJsonObjectText refuses output without a JSON object", () => {
  assert.throws(
    () => extractJsonObjectText("只有自然语言，没有结构化结果"),
    (error) => error instanceof AnalysisError && error.code === "INVALID_MODEL_OUTPUT"
  );
});

test("createDecisionPackage preserves human decision, evidence and selected tasks", () => {
  const analysis = analyzeCase(cases[0], "分析异常原因并生成闭环任务");
  analysis.engine = { mode: "local", model: null };
  const result = createDecisionPackage(
    cases[0],
    analysis,
    {
      decision: "accepted",
      hypothesisTitle: analysis.hypotheses[0].title,
      reason: "先按高概率方向执行对照实验",
      taskIds: [cases[0].tasks[0].id, cases[0].tasks[2].id]
    },
    "2026-07-14T10:30:00.000Z"
  );

  assert.equal(result.engineerDecision.status, "L2 评测现象已采纳，待对照验证");
  assert.deepEqual(result.evidenceRefs, ["E-01", "E-04"]);
  assert.equal(result.tasks.length, 2);
  assert.equal(result.handoff.externalSubmission, false);
  assert.equal(result.packageId, "AIP-BC-20260708-0142-20260714103000");
  assert.equal(result.case.scenarioTaxonomy.triggerEvent, "目标车切入 + 局部遮挡");
  assert.equal(result.case.evidenceGate.lineage.prediction.artifactId, "PRED-DEMO-0142-v1");
  assert.equal(result.case.evidenceGate.lineage.protocol.artifactId, "PROTO-MOT-0142-v1");
  assert.equal(result.traceability.sceneCandidateAccepted, null);
  assert.equal(result.traceability.evaluationFindingAccepted, true);
  assert.equal(result.traceability.rootCauseConfirmed, false);
  assert.equal(result.traceability.modelEffectClaimAllowed, false);
  assert.equal(result.schemaVersion, "1.1");
  assert.deepEqual(result.targetReviews, []);
  assert.equal(result.traceability.reviewedTargetCount, 0);
});

test("createDecisionPackage records only target reviews bound to deterministic TP/FN/FP rows", () => {
  const reviewableCase = structuredClone(cases[0]);
  reviewableCase.evidenceGate.evaluation.matches = [
    { groundTruthToken: "GT-TP", predictionId: "PRED-TP", centerDistanceMeters: 0.2 }
  ];
  reviewableCase.evidenceGate.evaluation.falseNegativeTokens = ["GT-FN"];
  reviewableCase.evidenceGate.evaluation.falsePositiveIds = ["PRED-FP"];
  const analysis = analyzeCase(reviewableCase, "分析异常原因并生成闭环任务");

  const result = createDecisionPackage(reviewableCase, analysis, {
    decision: "accepted",
    hypothesisTitle: analysis.hypotheses[0].title,
    reason: "固定协议下记录目标复核标记",
    taskIds: [reviewableCase.tasks[0].id],
    targetReviews: [
      { status: "TP", groundTruthToken: "GT-TP", predictionId: "PRED-TP", reviewLabel: "gt_valid" },
      { status: "FN", groundTruthToken: "GT-FN", predictionId: null, reviewLabel: "media_required" },
      { status: "FP", groundTruthToken: null, predictionId: "PRED-FP", reviewLabel: "threshold_related" }
    ]
  });

  assert.equal(result.targetReviews.length, 3);
  assert.equal(result.traceability.reviewedTargetCount, 3);
  assert.deepEqual(result.targetReviews[1], {
    status: "FN",
    groundTruthToken: "GT-FN",
    predictionId: null,
    reviewLabel: "media_required"
  });
});

test("createDecisionPackage rejects a target review that is not in the current evaluator result", () => {
  const analysis = analyzeCase(cases[0], "分析异常原因并生成闭环任务");

  assert.throws(
    () => createDecisionPackage(cases[0], analysis, {
      decision: "accepted",
      hypothesisTitle: analysis.hypotheses[0].title,
      reason: "目标标记必须来自当前评测结果",
      taskIds: [cases[0].tasks[0].id],
      targetReviews: [
        { status: "FN", groundTruthToken: "GT-NOT-FOUND", predictionId: null, reviewLabel: "gt_valid" }
      ]
    }),
    (error) => error instanceof DecisionError && error.code === "INVALID_TARGET_REVIEW"
  );
});

test("createDecisionPackage requires a reason for every explicit engineer decision", () => {
  const analysis = analyzeCase(cases[0], "分析异常原因并生成闭环任务");

  assert.throws(
    () => createDecisionPackage(cases[0], analysis, {
      decision: "rejected",
      hypothesisTitle: analysis.hypotheses[0].title,
      reason: "不符",
      taskIds: [cases[0].tasks[0].id]
    }),
    (error) => error instanceof DecisionError && error.code === "DECISION_REASON_REQUIRED"
  );
  assert.throws(
    () => createDecisionPackage(cases[0], analysis, {
      decision: "accepted",
      hypothesisTitle: analysis.hypotheses[0].title,
      reason: "",
      taskIds: [cases[0].tasks[0].id]
    }),
    (error) => error instanceof DecisionError && error.code === "DECISION_REASON_REQUIRED"
  );
});

test("createDecisionPackage refuses a decision without a follow-up task", () => {
  const analysis = analyzeCase(cases[0], "分析异常原因并生成闭环任务");

  assert.throws(
    () => createDecisionPackage(cases[0], analysis, {
      decision: "accepted",
      hypothesisTitle: analysis.hypotheses[0].title,
      reason: "进入对照实验验证",
      taskIds: []
    }),
    (error) => error instanceof DecisionError && error.code === "TASK_REQUIRED"
  );
});

test("createDecisionPackage refuses a task outside the selected case", () => {
  const analysis = analyzeCase(cases[0], "分析异常原因并生成闭环任务");

  assert.throws(
    () => createDecisionPackage(cases[0], analysis, {
      decision: "accepted",
      hypothesisTitle: analysis.hypotheses[0].title,
      reason: "进入对照实验验证",
      taskIds: [cases[1].tasks[0].id]
    }),
    (error) => error instanceof DecisionError && error.code === "INVALID_TASK"
  );
});
