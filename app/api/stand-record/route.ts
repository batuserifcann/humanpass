import { randomBytes, timingSafeEqual } from "node:crypto";
import { saveRecord } from "@/lib/stand/vault.mjs";
import {
  maxBodyBytes, maxSegmentSamples, maxSessionSamples, skippedSummary, timeLimits, traceTasks,
  trialLimits, type TraceTask,
} from "@/app/stand/trace";

export const runtime = "nodejs";

type Permit = {
  code: string;
  raw: boolean;
  issuedAt: number;
  saved: boolean;
};

const permits = new Map<string, Permit>();
const permitLifetime = 30 * 60 * 1000;
let failedAttempts = 0;
let lockedUntil = 0;

function reply(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function object(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return;
  return value as Record<string, unknown>;
}

function onlyKeys(value: Record<string, unknown>, fields: readonly string[]) {
  return Object.keys(value).length === fields.length && fields.every((field) => Object.hasOwn(value, field));
}

function between(value: unknown, minimum: number, maximum: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= minimum && value <= maximum;
}

function hasResult(summary: string) {
  return Boolean(summary.trim()) && summary !== skippedSummary && summary !== "Atlandı";
}

function validSegments(value: unknown, summaries: string[]): boolean {
  if (!Array.isArray(value) || value.length > 21) return false;
  const seen = new Set<string>();
  let count = 0;
  for (const item of value) {
    const part = object(item);
    if (!part || !onlyKeys(part, ["task", "trial", "frame", "target", "routeOffsetMs", "samples", "truncated"])) return false;
    if (!traceTasks.includes(part.task as TraceTask)) return false;
    const task = part.task as TraceTask;
    const summary = summaries[Number(task.slice(1)) - 1];
    if (!hasResult(summary)) return false;
    if (!between(part.trial, 1, trialLimits[task]) || !Number.isInteger(part.trial)) return false;
    const key = task + "-" + part.trial;
    if (seen.has(key)) return false;
    seen.add(key);
    const frame = object(part.frame);
    const target = object(part.target);
    if (!frame || !onlyKeys(frame, ["width", "height"]) || !between(frame.width, 0.001, 1) || !between(frame.height, 0.001, 1)) return false;
    if (Math.abs(Math.hypot(frame.width, frame.height) - 1) > 0.002) return false;
    if (!target || !onlyKeys(target, ["x", "y", "width", "height"]) || !Object.values(target).every((v) => between(v, 0, 1))) return false;
    if (!between(part.routeOffsetMs, 0, task === "T6" ? 8000 : 0) || typeof part.truncated !== "boolean") return false;
    if (!Array.isArray(part.samples) || part.samples.length === 0 || part.samples.length > maxSegmentSamples) return false;
    count += part.samples.length;
    if (count > maxSessionSamples) return false;
    let previous = -1;
    for (const entry of part.samples) {
      const sample = object(entry);
      const maxTime = task === "T6" ? Math.min(8000, 8000 - part.routeOffsetMs + 1) : timeLimits[task];
      if (!sample || !onlyKeys(sample, ["t", "x", "y", "kind"])) return false;
      if (!between(sample.t, previous, maxTime) || sample.t < 0 || !Number.isInteger(sample.t)) return false;
      if (!between(sample.x, 0, frame.width + 0.000001) || !between(sample.y, 0, frame.height + 0.000001)) return false;
      if (sample.kind !== "move" && sample.kind !== "down" && sample.kind !== "up") return false;
      previous = sample.t;
    }
  }
  return true;
}

async function boundedBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let body = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBodyBytes) {
        await reader.cancel();
        return;
      }
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } catch {
    return undefined;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  const { HP_STAND_DIRECTORY: directory, HP_STAND_KEY: key, HP_STAND_PIN: pin, HP_STAND_ORIGIN: origin,
    HP_STAND_RETENTION_DAYS: retention, HP_STAND_NOTICE_VERSION: notice } = process.env;
  if (!directory || !key || !/^[a-f0-9]{64}$/.test(key) || !pin || !origin || !notice || !retention) {
    return reply({ error: "Stand recording is disabled." }, 404);
  }
  if (request.headers.get("origin") !== origin
    || request.headers.get("host") !== new URL(origin).host
    || request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return reply({ error: "Use the stand tab on this computer." }, 403);
  }
  const body = object(await boundedBody(request));
  if (!body) return reply({ error: "The request could not be read." }, 400);
  const now = Date.now();
  for (const [token, permit] of permits) {
    if (permit.issuedAt + permitLifetime <= now) permits.delete(token);
  }
  if (body.action === "authorize") {
    if (!onlyKeys(body, ["action", "pin", "written", "summary", "raw"])
      || body.written !== true || body.summary !== true || typeof body.raw !== "boolean") {
      return reply({ error: "Confirm the signed participation form and consent for task summaries." }, 400);
    }
    if (lockedUntil > now) return reply({ error: "Too many incorrect staff codes. Try again in 30 seconds." }, 429);
    const matches = typeof body.pin === "string" && /^[0-9]{8}$/.test(body.pin)
      && timingSafeEqual(Buffer.from(body.pin), Buffer.from(pin));
    if (!matches) {
      failedAttempts += 1;
      if (failedAttempts >= 5) {
        lockedUntil = now + 30_000;
        failedAttempts = 0;
      }
      return reply({ error: "Invalid staff code." }, 401);
    }
    failedAttempts = 0;
    if (permits.size >= 200) return reply({ error: "Too many active sessions. Try again later." }, 429);
    const token = randomBytes(32).toString("hex");
    const code = "HP-" + randomBytes(12).toString("hex").toUpperCase();
    permits.set(token, { code, raw: body.raw, issuedAt: now, saved: false });
    return reply({ token, code });
  }

  if (typeof body.token !== "string" || !/^[a-f0-9]{64}$/.test(body.token)) {
    return reply({ error: "The session could not be verified." }, 403);
  }
  const permit = permits.get(body.token);
  if (!permit) return reply({ error: "The session expired. Ask a staff member for help." }, 403);
  if (body.action === "cancel" && onlyKeys(body, ["action", "token"])) {
    if (permit.saved) return reply({ error: "The session has already been saved." }, 409);
    permits.delete(body.token);
    return reply({ canceled: true });
  }
  if (body.action !== "save" || !onlyKeys(body, ["action", "token", "summaries", "raw", "segments"])) {
    return reply({ error: "Invalid save request." }, 400);
  }
  if (permit.saved) return reply({ code: permit.code, saved: true });
  const { summaries, segments, raw } = body;
  if (typeof raw !== "boolean" || (raw && !permit.raw) || !Array.isArray(summaries) || summaries.length !== 8
    || !summaries.every((summary) => typeof summary === "string" && summary.length <= 220)
    || !summaries.some(hasResult)
    || !validSegments(segments, summaries) || (!raw && (segments as unknown[]).length !== 0)) {
    return reply({ error: "The submitted data does not match the session and consent choices." }, 400);
  }
  const days = Number(retention);
  if (!Number.isInteger(days) || days < 1 || days > 90) return reply({ error: "Invalid retention setting." }, 503);
  try {
    saveRecord(directory, Buffer.from(key, "hex"), permit.code, {
      schema: 1,
      protocol: "stand-tasks-mouse-1",
      code: permit.code,
      consent: { noticeVersion: notice, operatorConfirmedAt: new Date(permit.issuedAt).toISOString(), written: true, summary: true, raw },
      savedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + days * 86_400_000).toISOString(),
      summaries, segments,
    });
    permit.saved = true;
    return reply({ code: permit.code, saved: true });
  } catch {
    return reply({ error: "The encrypted file could not be saved. Ask a staff member for help and try again." }, 503);
  }
}
