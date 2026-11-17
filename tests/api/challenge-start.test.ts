import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/challenge/start/route";
import {
  createChallenge,
  clearChallengesForTests,
  getActiveChallenge,
  getChallenge,
} from "@/lib/server/challenge-store";
import { FUNNY_QUESTIONS, TYPING_PHRASE, type ChallengeType } from "@/lib/server/challenge-schema";
import { resetRateLimitForTests } from "@/lib/server/rate-limiter";

vi.mock("@/lib/server/challenge-store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/challenge-store")>();
  return { ...actual, createChallenge: vi.fn(actual.createChallenge) };
});

async function selectType(type: ChallengeType) {
  const actual = await vi.importActual<typeof import("@/lib/server/challenge-store")>("@/lib/server/challenge-store");
  vi.mocked(createChallenge).mockImplementation((address, chainId, forced) => actual.createChallenge(address, chainId, forced ?? type));
}

const VALID_ADDRESS = "0x1234567890abcdef1234567890abcdef12345678";
const VALID_CHAIN_ID = 10143;

function createRequest(body: unknown) {
  return new Request("http://localhost/api/challenge/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function postChallenge(body: unknown) {
  const response = await POST(createRequest(body));
  const json = (await response.json()) as Record<string, unknown>;
  return { response, json };
}

describe("POST /api/challenge/start", () => {
  beforeEach(async () => { await selectType("number_sequence"); });
  afterEach(() => {
    clearChallengesForTests();
    resetRateLimitForTests();
  });

  it("returns a challenge with required base fields", async () => {
    const { response, json } = await postChallenge({
      address: VALID_ADDRESS,
      chainId: VALID_CHAIN_ID,
    });

    expect(response.status).toBe(200);
    expect(json.challengeId).toEqual(expect.any(String));
    expect(json.nonce).toMatch(/^[a-f0-9]{32}$/);
    expect(json.issuedAt).toEqual(expect.any(Number));
    expect(json.expiresAt).toEqual(expect.any(Number));
    expect(json.issuedAt as number).toBeLessThanOrEqual(json.expiresAt as number);
    expect(["number_sequence", "reaction", "typing_phrase", "funny_question", "camera_liveness"]).toContain(json.type);
  });

  it("issuedAt is close to now and expiresAt is 120 seconds after issuedAt", async () => {
    const before = Date.now();
    const { json } = await postChallenge({
      address: VALID_ADDRESS,
      chainId: VALID_CHAIN_ID,
    });
    const after = Date.now();

    expect(json.issuedAt as number).toBeGreaterThanOrEqual(before);
    expect(json.issuedAt as number).toBeLessThanOrEqual(after);
    expect(json.expiresAt as number).toBeCloseTo((json.issuedAt as number) + 120_000, -2);
  });

  it("number_sequence challenge returns 5 numbers", async () => {
    await selectType("number_sequence");
    const { response, json } = await postChallenge({ address: VALID_ADDRESS, chainId: VALID_CHAIN_ID });
    expect(response.status).toBe(200);
    expect(json.type).toBe("number_sequence");

    expect(Array.isArray(json.numbers)).toBe(true);
    expect((json.numbers as number[]).length).toBe(5);
  });

  it("reaction challenge returns delayMs and windowMs in valid ranges", async () => {
    await selectType("reaction");
    const { response, json } = await postChallenge({ address: VALID_ADDRESS, chainId: VALID_CHAIN_ID });
    expect(response.status).toBe(200);
    expect(json.type).toBe("reaction");

    expect(typeof json.delayMs).toBe("number");
    expect(typeof json.windowMs).toBe("number");
    expect(json.delayMs as number).toBeGreaterThanOrEqual(1500);
    expect(json.delayMs as number).toBeLessThanOrEqual(4000);
    expect(json.windowMs as number).toBeGreaterThanOrEqual(1000);
    expect(json.windowMs as number).toBeLessThanOrEqual(1500);
  });

  it("typing_phrase challenge returns the expected phrase", async () => {
    await selectType("typing_phrase");
    const { response, json } = await postChallenge({ address: VALID_ADDRESS, chainId: VALID_CHAIN_ID });
    expect(response.status).toBe(200);
    expect(json.type).toBe("typing_phrase");

    expect(json.phrase).toBe(TYPING_PHRASE);
  });

  it("funny_question challenge returns question and options without correctIndex", async () => {
    await selectType("funny_question");
    const { response, json } = await postChallenge({ address: VALID_ADDRESS, chainId: VALID_CHAIN_ID });
    expect(response.status).toBe(200);
    expect(json.type).toBe("funny_question");

    expect(typeof json.question).toBe("string");
    expect(Array.isArray(json.options)).toBe(true);
    expect((json.options as string[]).length).toBe(4);
    expect(json.correctIndex).toBeUndefined();

    const validQuestions = FUNNY_QUESTIONS.map((q) => q.question);
    expect(validQuestions).toContain(json.question);
  });

  it("returns a camera challenge without claiming server-side liveness", async () => {
    const { response, json } = await postChallenge({ address: VALID_ADDRESS, chainId: VALID_CHAIN_ID, type: "camera_liveness" });
    expect(response.status).toBe(200);
    expect(json.type).toBe("camera_liveness");
    expect(getChallenge(json.challengeId as string)?.type).toBe("camera_liveness");
    expect(json).not.toHaveProperty("status", "verified");
  });

  it("rejects the wrong chain", async () => {
    const { response, json } = await postChallenge({ address: VALID_ADDRESS, chainId: 1 });
    expect(response.status).toBe(400);
    expect(json).toEqual({ error: "WRONG_CHAIN" });
  });

  it("rejects an invalid address", async () => {
    const { response, json } = await postChallenge({ address: "0xinvalid", chainId: VALID_CHAIN_ID });
    expect(response.status).toBe(400);
    expect(json).toEqual({ error: "INVALID_ADDRESS" });
  });

  it("keeps one active challenge per wallet", async () => {
    const first = await postChallenge({ address: VALID_ADDRESS, chainId: VALID_CHAIN_ID });
    const second = await postChallenge({ address: VALID_ADDRESS.toUpperCase().replace("X", "x"), chainId: VALID_CHAIN_ID });

    const firstId = first.json.challengeId as string;
    const secondId = second.json.challengeId as string;

    expect(getChallenge(firstId)?.consumed).toBe(true);
    expect(getActiveChallenge(VALID_ADDRESS)?.challengeId).toBe(secondId);
  });

  it("sets expiry about 120 seconds from creation", async () => {
    const before = Date.now();
    const { json } = await postChallenge({ address: VALID_ADDRESS, chainId: VALID_CHAIN_ID });
    const after = Date.now();

    expect(json.expiresAt as number).toBeGreaterThanOrEqual(before + 119_000);
    expect(json.expiresAt as number).toBeLessThanOrEqual(after + 120_100);
  });
});
