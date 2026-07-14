import { AnalysisError, analyzeCase } from "./core.mjs";
import { cases } from "./data/cases.mjs";

export const MOCK_MODEL = "mock-evidence-ranker-v1";

export function getMockStatus() {
  return {
    mode: "mock",
    model: MOCK_MODEL,
    transport: "deterministic",
    caseCount: cases.length,
    openDataRequired: false
  };
}

function buildReviewFocus(caseItem) {
  return caseItem.tasks.slice(0, 2).map((task) => ({
    taskId: task.id,
    text: `${task.owner}：${task.title}`,
    evidenceRefs: task.evidenceRefs
  }));
}

export function analyzeWithMock(payload) {
  const condition = payload?.condition ?? null;
  if (![null, "rules-only", "llm-assisted"].includes(condition)) {
    throw new AnalysisError(
      "INVALID_STUDY_CONDITION",
      "研究条件必须是 Rules-only 或 LLM-assisted。"
    );
  }

  const caseItem = cases.find((item) => item.id === payload?.caseId);
  const result = analyzeCase(caseItem, payload?.query);
  const reviewFocus = buildReviewFocus(caseItem);

  if (condition === "rules-only") {
    return {
      ...result,
      reviewFocus,
      engine: { mode: "rules-only", model: null, transport: null }
    };
  }

  const primaryHypothesis = result.hypotheses[0];
  const summaryEvidenceRefs = primaryHypothesis.evidenceRefs.slice(0, 5);
  return {
    ...result,
    aiSummary: `Mock LLM 将“${primaryHypothesis.title}”列为首要复核项，并绑定 ${summaryEvidenceRefs.join(" / ")}。这是确定性演示输出，不是在线模型推理或专家结论。`,
    aiSummaryCompacted: false,
    aiSummaryEvidenceRefs: summaryEvidenceRefs,
    reviewFocus,
    engine: {
      mode: "mock",
      model: MOCK_MODEL,
      transport: "deterministic"
    }
  };
}
