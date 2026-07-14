import { AnalysisError } from "../../app/core.mjs";
import { analyzeWithMock } from "../../app/mock-api.mjs";

export async function onRequestPost(context) {
  try {
    const payload = await context.request.json();
    return Response.json(analyzeWithMock(payload), {
      headers: { "Cache-Control": "no-store" }
    });
  } catch (error) {
    const expected = error instanceof AnalysisError;
    return Response.json(
      {
        code: expected ? error.code : "INVALID_JSON",
        message: expected ? error.message : "请求格式无效。"
      },
      {
        status: expected ? 422 : 400,
        headers: { "Cache-Control": "no-store" }
      }
    );
  }
}
