import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/health/route";
import { testPolicy } from "../fixtures/research-db";

afterEach(() => vi.unstubAllEnvs());

it.each([
  ["private.sqlite", "rehearsal", testPolicy, true],
  ["", "rehearsal", testPolicy, false],
  ["private.sqlite", "rehearsal", "invalid", false],
  ["private.sqlite", "field", testPolicy, false],
] as const)("reports configuration without exposing data (%s, %s, %s)", async (file, phase, policy, configured) => {
  vi.stubEnv("HUMANPASS_STUDY_DB", file);
  vi.stubEnv("HUMANPASS_STUDY_PHASE", phase);
  vi.stubEnv("HUMANPASS_RISK_POLICY", policy);
  const response = GET();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ ok: true, app: { ready: true }, study: { configured } });
});
