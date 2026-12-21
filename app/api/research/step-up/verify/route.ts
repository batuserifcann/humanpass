import { stepUp } from "@/lib/server/step-up-store";

export const runtime = "nodejs";
export const POST = (request: Request) => stepUp(request, "verify");
