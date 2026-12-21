import { studyRequest } from "@/lib/server/study-store";

export const runtime = "nodejs";
export const POST = (request: Request) => studyRequest(request, "sessions");
export const DELETE = (request: Request) => studyRequest(request, "withdraw");
