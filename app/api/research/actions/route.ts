import { researchRequest } from "@/lib/server/research-http";

export const runtime = "nodejs";

export function POST(request: Request) {
  return researchRequest(request, "actions");
}
