import { getMockStatus } from "../../app/mock-api.mjs";

export function onRequestGet() {
  return Response.json(getMockStatus(), {
    headers: { "Cache-Control": "no-store" }
  });
}
