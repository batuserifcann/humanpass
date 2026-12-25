import { statSync } from "node:fs";
import { hasKeys, isObject } from "@/lib/study/fields";
import { loadPolicy } from "@/lib/risk/model";
import { digest, STUDY_COOKIE, VOTE_OPTIONS, type VoteOption } from "@/lib/study/operation";
import { assessOperation, commitVote, prepareDecisions, StudyError } from "./research-operations";

export const id = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const token = (value: unknown): value is string => id(value) && value.length >= 32;
const option = (value: unknown): value is VoteOption => VOTE_OPTIONS.some(item => item === value);
const LOSS_REASONS = ["oversize", "timeout", "network", "visit_limit", "rejected"] as const;

export function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  // Next normalizes loopback request URLs to localhost. Check the original Host and port too.
  const host = request.headers.get("host");
  const local = ["localhost", "127.0.0.1"].includes(url.hostname)
    && host === "127.0.0.1" + (url.port ? ":" + url.port : "")
    && origin === url.protocol + "//" + host;
  if ((origin && origin !== url.origin && !local) || request.headers.get("sec-fetch-site") === "cross-site") {
    throw new StudyError(403, "INVALID_ORIGIN");
  }
}

export function cookieHash(request: Request) {
  const cookies = request.headers.get("cookie")?.split(";").map(s => s.trim())
    .filter(s => s.startsWith(STUDY_COOKIE + "=")) ?? [];
  const secret = cookies[0]?.slice(STUDY_COOKIE.length + 1);
  if (cookies.length !== 1 || !token(secret)) throw new StudyError(401, "SESSION_REQUIRED");
  return digest(secret);
}

export async function readBody(request: Request, limit = 2048) {
  const bad = () => new StudyError(400, "INVALID_REQUEST");
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new StudyError(415, "JSON_REQUIRED");
  }
  const reader = request.body?.getReader();
  if (!reader) throw bad();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new StudyError(413, "REQUEST_TOO_LARGE");
    }
    chunks.push(value);
  }
  let body: unknown;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw bad();
  }
  if (!isObject(body)) throw bad();
  return body;
}

async function parse(request: Request, path: "assess" | "actions") {
  const bad = () => new StudyError(400, "INVALID_REQUEST");
  checkOrigin(request);
  const sessionHash = cookieHash(request);
  const body = await readBody(request);
  if (!isObject(body) || !id(body.operationId)) throw bad();

  const { operationId, optionId, assessmentId, grant } = body;
  if (path === "assess") {
    if (hasKeys(body, ["operationId"])) return { path, sessionHash, data: { operationId } } as const;
    if (!hasKeys(body, ["operationId", "optionId"]) || !option(optionId)) throw bad();
    return { path, sessionHash, data: { operationId, optionId } } as const;
  }
  const fields = ["operationId", "assessmentId", "optionId"];
  if (grant !== undefined) fields.push("grant");
  if (!hasKeys(body, fields) || !id(assessmentId) || !option(optionId)
    || (grant !== undefined && !token(grant))) throw bad();
  return { path, sessionHash, data: { operationId, assessmentId, optionId, grant } } as const;
}

export const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function researchRequest(request: Request, path: "assess" | "actions") {
  try {
    const input = await parse(request, path);
    const file = process.env.HUMANPASS_STUDY_DB;
    // A missing P04 store must not silently create an empty database or a demo session.
    if (!file || !statSync(file).isFile()) throw new StudyError(503, "STUDY_UNAVAILABLE");
    const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
    const db = new DatabaseSync(file, { enableForeignKeyConstraints: true });
    try {
      db.exec("PRAGMA busy_timeout = 1000");
      if (input.path === "assess") {
        prepareDecisions(db);
        const header = request.headers.get("x-measurement-loss");
        const loss = LOSS_REASONS.find((r) => r === header) ?? "missing";
        return reply(assessOperation(db, input.sessionHash, input.data, loadPolicy(process.env.HUMANPASS_RISK_POLICY), loss));
      }
      return reply(commitVote(db, input.sessionHash, input.data), 201);
    } finally {
      db.close();
    }
  } catch (error) {
    if (error instanceof StudyError) return reply({ error: error.message }, error.status);
    return reply({ error: "STUDY_UNAVAILABLE" }, 503);
  }
}
