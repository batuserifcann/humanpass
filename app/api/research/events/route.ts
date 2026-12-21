import { studyRequest } from "@/lib/server/study-store";

export const runtime = "nodejs";
export const POST = (request: Request) => studyRequest(request, "events");
