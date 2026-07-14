import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { analyzeCase, createDecisionPackage } from "../app/core.mjs";
import { buildTargetReviewRows } from "../app/assets.mjs";
import {
  validateCaseArtifactBinding,
  validatePredictionArtifactIntegrity
} from "./lib/prediction-integrity.mjs";

const dataDirectory = fileURLToPath(new URL("../app/assets/open-data/", import.meta.url));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function readJson(filename) {
  try {
    return JSON.parse(await readFile(`${dataDirectory}${filename}`, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") {
      throw new Error(`Open-data assets are missing. Run \`npm run data:open\` first (${filename}).`);
    }
    throw error;
  }
}

async function verifyAssets(assets) {
  assert(Array.isArray(assets) && assets.length === 6, "Expected six synchronized camera images.");
  for (const asset of assets) {
    const buffer = await readFile(`${dataDirectory}${asset.filename}`);
    assert(buffer.length === asset.bytes, `${asset.filename} byte count changed.`);
    assert(sha256(buffer) === asset.sha256, `${asset.filename} SHA-256 mismatch.`);
  }
}

const [
  manifest,
  sceneCandidate,
  fixtureArtifact,
  fixtureCase,
  baselineArtifact,
  baselineCase,
  baselineManifest
] = await Promise.all([
  readJson("manifest.json"),
  readJson("nuscenes-case.json"),
  readJson("nuscenes-evaluation-fixture.json"),
  readJson("nuscenes-eval-case.json"),
  readJson("nuscenes-pointpillars-artifact.json"),
  readJson("nuscenes-pointpillars-case.json"),
  readJson("nuscenes-pointpillars-manifest.json")
]);

assert(manifest.sourceUrl === sceneCandidate.provenance?.downloadUrl, "Download URL is not traceable to the L0 case.");
assert(manifest.documentationUrl === sceneCandidate.provenance?.sourceUrl, "Documentation URL is not traceable to the L0 case.");
assert(sceneCandidate.id === "OD-NUSC-0061-0001", "Unexpected L0 case ID.");
assert(sceneCandidate.modelVersion.includes("未提供"), "L0 case must not imply a model result.");
assert(sceneCandidate.caseType === "场景候选 Case", "Open-data input must remain a scene candidate.");
assert(sceneCandidate.scenarioTaxonomy?.evidenceMaturity.startsWith("L0"), "Scene candidate must stay at L0.");
assert(sceneCandidate.provenance?.sceneToken === "cc8c0bf57f984915a77078b10eb33198", "L0 scene token changed.");
assert(sceneCandidate.provenance?.sampleToken === "ca9a282c9e77460f8360f564131a8af5", "L0 sample token changed.");
assert(manifest.tableCounts?.scenes === 10, "Expected all 10 mini scenes.");
assert(manifest.tableCounts?.samples === 404, "Expected all 404 mini samples.");
assert(manifest.tableCounts?.sampleData === 31_206, "Expected all mini sample_data records.");
assert(manifest.tableCounts?.sampleAnnotations === 18_538, "Expected all mini annotations.");
await verifyAssets(manifest.assets);

const l0Analysis = analyzeCase(sceneCandidate, "分析真实开放数据是否能确认感知 bad case，并生成补证据任务");
assert(l0Analysis.headline.includes("不能判断为感知 bad case"), "L0 analysis boundary is missing.");
const limitingHypothesis = l0Analysis.hypotheses.find((item) => item.title.includes("缺少模型推理日志"));
assert(limitingHypothesis, "L0 model-evidence limitation hypothesis is missing.");
const l0Package = createDecisionPackage(sceneCandidate, l0Analysis, {
  decision: "rejected",
  hypothesisTitle: limitingHypothesis.title,
  reason: "没有指定模型版本、逐帧预测和误差指标，不能确认感知 bad case。",
  taskIds: sceneCandidate.tasks.map((task) => task.id)
}, "2026-07-14T02:42:52.000Z");
assert(l0Package.engineerDecision.status === "场景候选已退回，待补模型证据", "Unexpected L0 decision status.");
assert(l0Package.traceability.sceneCandidateAccepted === false, "L0 rejection semantics are incorrect.");
assert(l0Package.traceability.evaluationFindingAccepted === null, "L0 must not claim an evaluation finding.");

const fixtureIntegrity = validatePredictionArtifactIntegrity(fixtureArtifact);
const fixtureBinding = validateCaseArtifactBinding(fixtureCase, fixtureArtifact);
assert(fixtureBinding.payloadSha256 === fixtureCase.evidenceGate.lineage.prediction.payloadSha256, "Fixture payload binding changed.");
assert(fixtureCase.evidenceGate.evaluation.rawGroundTruthCount === 8, "Fixture raw GT count changed.");
assert(fixtureCase.evidenceGate.evaluation.groundTruthCount === 4, "Fixture range-filtered GT count changed.");
assert(fixtureCase.evidenceGate.evaluation.matchedCount === 3, "Fixture TP count changed.");
assert(fixtureCase.evidenceGate.evaluation.falseNegativeCount === 1, "Fixture FN count changed.");
assert(fixtureCase.evidenceGate.evaluation.recall === 0.75, "Fixture recall changed.");
assert(fixtureCase.evidenceGate.disclosure.text.includes("不代表任何真实模型性能"), "Fixture disclosure boundary is missing.");
assert(fixtureIntegrity.protocolSha256 === fixtureCase.evidenceGate.lineage.protocol.protocolSha256, "Fixture protocol hash is not bound.");

const fixtureAnalysis = analyzeCase(fixtureCase, "审查模拟 prediction 的评测契约，并生成真实适配任务");
const fixturePackage = createDecisionPackage(fixtureCase, fixtureAnalysis, {
  decision: "accepted",
  hypothesisTitle: fixtureAnalysis.hypotheses[0].title,
  reason: "过滤与匹配可复算，仅采纳沙盒流程结果。",
  taskIds: [fixtureCase.tasks[0].id]
}, "2026-07-14T03:10:00.000Z");
assert(fixturePackage.engineerDecision.status === "沙盒流程已验证，禁止外部提交", "Fixture decision policy changed.");
assert(fixturePackage.traceability.rootCauseConfirmed === false, "Fixture cannot confirm root cause.");

const baselineIntegrity = validatePredictionArtifactIntegrity(baselineArtifact);
const baselineBinding = validateCaseArtifactBinding(baselineCase, baselineArtifact);
assert(baselineCase.id === "OD-NUSC-0916-POINTPILLARS-0001", "Unexpected official baseline case ID.");
assert(baselineArtifact.sourceArtifact.archiveSha256 === "c2357c341ffde7386898f1fa4d6e7a5fa104cfdb1cb0ad891a6789bf1947b9a5", "Official archive SHA changed.");
assert(baselineArtifact.sourceArtifact.memberSha256 === "6ab3a283f06ae165e4ba894d85d2bcb0e89ae12b1c7716d8570e07559fc14588", "Official val member SHA changed.");
assert(baselineArtifact.sourceArtifact.memberCrc32 === "c571cda2", "Official val member CRC changed.");
assert(baselineArtifact.modelRef.family === "PointPillars", "Official model family is missing.");
assert(baselineArtifact.modelRef.checkpoint === null, "The artifact must not invent a checkpoint.");
assert(baselineArtifact.modelRef.checkpointStatus === "not_published_in_artifact", "Checkpoint limitation is missing.");
assert(baselineCase.provenance.sceneToken === "325cef682f064c55a255f2625c533b75", "Official mini_val scene changed.");
assert(baselineCase.provenance.sampleToken === "d8251bbc2105497ab8ec80827d4429aa", "Official mini_val sample changed.");
assert(baselineCase.evidenceGate.evaluation.groundTruthCount === 22, "Official eligible GT count changed.");
assert(baselineCase.evidenceGate.evaluation.predictionCount === 12, "Official eligible prediction count changed.");
assert(baselineCase.evidenceGate.evaluation.matchedCount === 11, "Official TP count changed.");
assert(baselineCase.evidenceGate.evaluation.falseNegativeCount === 11, "Official FN count changed.");
assert(baselineCase.evidenceGate.evaluation.falsePositiveCount === 1, "Official FP count changed.");
assert(baselineCase.evidenceGate.evaluation.recall === 0.5, "Official single-frame recall changed.");
assert(baselineCase.evidenceGate.evaluation.precision === 0.9167, "Official single-frame precision changed.");
assert(baselineCase.evidenceGate.evaluation.alertTriggered === true, "Official L2 alert must be deterministically triggered.");
assert(baselineBinding.protocolSha256 === baselineIntegrity.protocolSha256, "Official protocol binding changed.");
assert(baselineManifest.evaluation.matchedCount === 11, "Official manifest evaluation changed.");
const targetReviewRows = buildTargetReviewRows(baselineCase);
assert(targetReviewRows.length === 23, "Official target review row count changed.");
assert(targetReviewRows.filter((row) => row.status !== "TP").length === 12, "Official anomaly target count changed.");
assert(targetReviewRows.every((row) => row.visualOverlayAvailable), "Every official target must bind to calibrated camera evidence.");
assert(targetReviewRows.every((row) => row.visualEvidence.views.length >= 1), "Official target camera views are missing.");
assert(baselineCase.targetVisualEvidence.overlayMeaning.includes("not native 2D annotations"), "Projection boundary disclosure is missing.");
await verifyAssets(baselineManifest.assets);

const baselineAnalysis = analyzeCase(baselineCase, "审查官方 PointPillars 的 pedestrian 单帧评测现象与证据边界");
assert(baselineAnalysis.headline.includes("不是根因或整体性能结论"), "Official baseline analysis boundary is missing.");
const baselinePackage = createDecisionPackage(baselineCase, baselineAnalysis, {
  decision: "accepted",
  hypothesisTitle: baselineAnalysis.hypotheses[0].title,
  reason: "固定协议下指标可复算，只采纳为待人工复核现象。",
  taskIds: [baselineCase.tasks[0].id, baselineCase.tasks[1].id]
}, "2026-07-14T03:20:00.000Z");
assert(baselinePackage.engineerDecision.status === "L2 评测现象已采纳，待人工复核", "Official L2 decision policy changed.");
assert(baselinePackage.case.evidenceGate.lineage.prediction.payloadSha256 === baselineBinding.payloadSha256, "Task package lost prediction lineage.");
assert(baselinePackage.case.evidenceGate.lineage.protocol.protocolSha256 === baselineIntegrity.protocolSha256, "Task package lost protocol lineage.");
assert(baselinePackage.traceability.evaluationFindingAccepted === true, "Official L2 finding acceptance is missing.");
assert(baselinePackage.traceability.rootCauseConfirmed === false, "Official L2 cannot confirm root cause.");
assert(baselinePackage.traceability.modelEffectClaimAllowed === false, "Official L2 cannot claim model effect.");
assert(baselinePackage.handoff.externalSubmission === false, "Prototype must not claim external submission.");

console.log("Open-data evidence test: PASS");
console.log(`Complete mini: ${manifest.tableCounts.scenes} scenes / ${manifest.tableCounts.samples} samples / ${manifest.tableCounts.sampleAnnotations} annotations`);
console.log(`L0: ${sceneCandidate.id} / prediction missing / ${l0Package.engineerDecision.status}`);
console.log(`L2 sandbox: ${fixtureCase.id} / 3 TP / 1 FN / recall 75.0% / non-model fixture`);
console.log(`L2 official: ${baselineCase.id} / 11 TP / 11 FN / 1 FP / recall 50.0% / precision 91.7%`);
console.log(`Official artifact: ${baselineArtifact.modelRef.family} / checkpoint ${baselineArtifact.modelRef.checkpointStatus} / payload ${baselineBinding.payloadSha256}`);
