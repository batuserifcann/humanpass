import { afterEach, describe, it, expect, vi } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

describe("environment safety", () => {
  const examplePath = resolve(process.cwd(), ".env.example");
  afterEach(() => { vi.unstubAllEnvs(); });

  it(".env.example exists and contains no real secrets", () => {
    const content = readFileSync(examplePath, "utf-8");
    expect(content).toContain("NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=");
    expect(content).toContain("NEXT_PUBLIC_MONAD_RPC_URL=https://testnet-rpc.monad.xyz");
    expect(content).toContain("MONAD_RPC_URL=");
    expect(content).toContain("NEXT_PUBLIC_HUMANPASS_CONTRACT_ADDRESS=");
    expect(content).toContain("VERIFIER_PRIVATE_KEY=");


    const hexPattern = /0x[a-fA-F0-9]{64}/;
    expect(content).not.toMatch(hexPattern);
  });

  it("VERIFIER_PRIVATE_KEY is not exposed via NEXT_PUBLIC_", () => {
    const content = readFileSync(examplePath, "utf-8");
    const lines = content.split("\n");
    const publicKeys = lines
      .filter((line) => line.startsWith("NEXT_PUBLIC_"))
      .map((line) => line.split("=")[0]);

    expect(publicKeys).not.toContain("NEXT_PUBLIC_VERIFIER_PRIVATE_KEY");
  });

  it("public env keys are non-secret", () => {
    const content = readFileSync(examplePath, "utf-8");
    const lines = content.split("\n");
    const publicKeys = lines
      .filter((line) => line.startsWith("NEXT_PUBLIC_"))
      .map((line) => line.split("=")[0]);

    const secretPatterns = ["PRIVATE_KEY", "SECRET", "PASSWORD", "API_KEY"];
    for (const key of publicKeys) {
      for (const pattern of secretPatterns) {
        expect(key).not.toContain(pattern);
      }
    }
  });

  it("opens with public settings and credentials absent", async () => {
    vi.stubEnv("NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID", "");
    vi.stubEnv("NEXT_PUBLIC_HUMANPASS_CONTRACT_ADDRESS", "");
    vi.stubEnv("VERIFIER_PRIVATE_KEY", "");
    const { getClientEnv, getServerEnv } = await import("@/lib/env");
    expect(getClientEnv()).toMatchObject({ walletConnectProjectId: undefined, humanPassContractAddress: undefined });
    expect(() => getServerEnv()).toThrow("VERIFIER_PRIVATE_KEY");
  });
  it("uses a private RPC only on the server", async () => {
    const { getRpcUrl, getClientEnv } = await import("@/lib/env");
    vi.stubEnv("MONAD_RPC_URL", "https://private-rpc.invalid");
    expect(getRpcUrl()).toBe("https://private-rpc.invalid");
    expect(getClientEnv().monadRpcUrl).not.toBe("https://private-rpc.invalid");
    vi.stubGlobal("window", {});
    try {
      expect(getRpcUrl()).toBe(getClientEnv().monadRpcUrl);
    } finally { vi.unstubAllGlobals(); }
  });
  it("treats an invalid contract address as unavailable", async () => {
    vi.stubEnv("NEXT_PUBLIC_HUMANPASS_CONTRACT_ADDRESS", "invalid");
    const { getClientEnv } = await import("@/lib/env");
    expect(getClientEnv().humanPassContractAddress).toBeUndefined();
  });
  it("does not include invalid private key contents in errors", async () => {
    vi.stubEnv("VERIFIER_PRIVATE_KEY", "invalid-test-only-value");
    const { getServerEnv } = await import("@/lib/env");
    expect(() => getServerEnv()).toThrow("VERIFIER_PRIVATE_KEY is missing or invalid");
  });
});
