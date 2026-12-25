import { afterEach, describe, expect, it, vi } from "vitest";
import { riskMode, requireShadow } from "@/lib/server/risk-v2-mode";

function stubShadowEnv(): void {
  vi.stubEnv("HUMANPASS_RISK_MODE", "shadow");
  vi.stubEnv("HUMANPASS_MEASUREMENTS", "1");
  vi.stubEnv("HUMANPASS_STUDY_PHASE", "rehearsal");
  vi.stubEnv("HUMANPASS_BLIND", undefined);
  vi.stubEnv("HUMANPASS_G3", undefined);
  vi.stubEnv("HUMANPASS_RESEARCH_RUN", "run_01-alpha");
  vi.stubEnv("HUMANPASS_STUDY_DB", ":memory:");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("riskMode", () => {
  it("defaults to v1 when unset regardless of measurement readiness", () => {
    vi.stubEnv("HUMANPASS_RISK_MODE", undefined);
    expect(riskMode()).toBe("v1");
    expect(() => requireShadow()).toThrow(Error);

    stubShadowEnv();
    vi.stubEnv("HUMANPASS_RISK_MODE", undefined);
    expect(riskMode()).toBe("v1");
    expect(() => requireShadow()).toThrow(Error);
  });

  it("stays v1 when explicitly v1 even with valid shadow gates", () => {
    stubShadowEnv();
    vi.stubEnv("HUMANPASS_RISK_MODE", "v1");
    expect(riskMode()).toBe("v1");
    expect(() => requireShadow()).toThrow(Error);
  });

  it("allows shadow and passes requireShadow when all gates pass", () => {
    stubShadowEnv();
    expect(riskMode()).toBe("shadow");
    expect(requireShadow()).toBeUndefined();
  });

  it("accepts run ids of length 1 and 128 with safe characters", () => {
    stubShadowEnv();
    for (const run of ["a", "Z", "0", "-", "_", "A0_-".repeat(32)]) {
      vi.stubEnv("HUMANPASS_RESEARCH_RUN", run);
      expect(riskMode()).toBe("shadow");
    }
  });

  for (const mode of ["", "unknown", "SHADOW", " shadow", "v1 "]) {
    it(`blocks blank or unknown mode ${JSON.stringify(mode)}`, () => {
      stubShadowEnv();
      vi.stubEnv("HUMANPASS_RISK_MODE", mode);
      expect(riskMode()).toBe("blocked");
      expect(() => requireShadow()).toThrow(Error);
    });
  }

  const shadowBlockers: Array<[string, string, string | undefined]> = [
    ["measurements off", "HUMANPASS_MEASUREMENTS", "0"],
    ["measurements unset", "HUMANPASS_MEASUREMENTS", undefined],
    ["real nonrehearsal phase", "HUMANPASS_STUDY_PHASE", "real"],
    ["production phase", "HUMANPASS_STUDY_PHASE", "production"],
    ["phase unset", "HUMANPASS_STUDY_PHASE", undefined],
    ["blind enabled", "HUMANPASS_BLIND", "1"],
    ["G3 enabled", "HUMANPASS_G3", "1"],
    ["G3 non-empty flag", "HUMANPASS_G3", "0"],
    ["run missing", "HUMANPASS_RESEARCH_RUN", undefined],
    ["run blank", "HUMANPASS_RESEARCH_RUN", ""],
    ["run too long", "HUMANPASS_RESEARCH_RUN", "a".repeat(129)],
    ["run unsafe characters", "HUMANPASS_RESEARCH_RUN", "run 1;drop"],
    ["run path traversal", "HUMANPASS_RESEARCH_RUN", "../run"],
    ["study db unset", "HUMANPASS_STUDY_DB", undefined],
    ["study db empty", "HUMANPASS_STUDY_DB", ""],
  ];

  for (const [label, key, value] of shadowBlockers) {
    it(`blocks shadow when ${label}`, () => {
      stubShadowEnv();
      vi.stubEnv(key, value);
      expect(riskMode()).toBe("blocked");
      expect(() => requireShadow()).toThrow(Error);
    });
  }

  it("blocks independent even with bypass flags set", () => {
    stubShadowEnv();
    vi.stubEnv("HUMANPASS_RISK_MODE", "independent");
    vi.stubEnv("HUMANPASS_RISK_INDEPENDENT", "1");
    vi.stubEnv("HUMANPASS_ALLOW_INDEPENDENT", "1");
    vi.stubEnv("HUMANPASS_RISK_GATE_VERIFIED", "1");
    expect(riskMode()).toBe("blocked");
    expect(() => requireShadow()).toThrow(Error);
  });
});
