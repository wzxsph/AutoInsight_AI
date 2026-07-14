import test from "node:test";
import assert from "node:assert/strict";

import { AnalysisError } from "../app/core.mjs";
import { MOCK_MODEL, analyzeWithMock, getMockStatus } from "../app/mock-api.mjs";

const validPayload = {
  caseId: "BC-20260708-0142",
  query: "分析 Cut-in 证据并生成闭环任务"
};

test("public mock status is explicit and secret-free", () => {
  assert.deepEqual(getMockStatus(), {
    mode: "mock",
    model: MOCK_MODEL,
    transport: "deterministic",
    caseCount: 2,
    openDataRequired: false
  });
});

test("public mock analysis is deterministic, traceable and clearly labeled", () => {
  const first = analyzeWithMock(validPayload);
  const second = analyzeWithMock(validPayload);

  assert.deepEqual(first, second);
  assert.equal(first.engine.mode, "mock");
  assert.equal(first.engine.model, MOCK_MODEL);
  assert.match(first.aiSummary, /确定性演示输出/);
  assert.deepEqual(first.aiSummaryEvidenceRefs, first.hypotheses[0].evidenceRefs);
  assert.ok(first.reviewFocus.every((item) => item.evidenceRefs.length > 0));
});

test("rules-only remains available and invalid input never produces a conclusion", () => {
  const rules = analyzeWithMock({ ...validPayload, condition: "rules-only" });
  assert.equal(rules.engine.mode, "rules-only");
  assert.equal(rules.aiSummary, undefined);

  assert.throws(
    () => analyzeWithMock({ ...validPayload, condition: "uncontrolled" }),
    (error) => error instanceof AnalysisError && error.code === "INVALID_STUDY_CONDITION"
  );
  assert.throws(
    () => analyzeWithMock({ ...validPayload, query: "看下" }),
    (error) => error instanceof AnalysisError && error.code === "EMPTY_QUERY"
  );
});
