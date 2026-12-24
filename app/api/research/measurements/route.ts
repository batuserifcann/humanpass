import { measurementRequest } from "@/lib/server/measurement-ingest";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return measurementRequest(request);
}
