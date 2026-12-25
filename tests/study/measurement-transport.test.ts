import { afterEach, describe, expect, it, vi } from "vitest";
import type { Measurement } from "@/lib/study/measurement-contract";
import { transmit } from "@/lib/study/measurement-transport";

type FetchImpl = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function stubFetch(impl: FetchImpl) {
  const mock = vi.fn(impl);
  vi.stubGlobal("fetch", mock);
  return mock;
}

function sample(overrides: Partial<Measurement> = {}): Measurement {
  return {
    version: 2,
    operationId: "op_1",
    durationMs: 1000,
    buckets: [],
    marks: [],
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("transmit", () => {
  it("sends one same-origin JSON POST and returns true for 2xx", async () => {
    const mock = stubFetch(() => Promise.resolve(new Response(null, { status: 201 })));
    const m = sample();

    await expect(transmit(m, new AbortController().signal)).resolves.toBe(true);

    expect(mock).toHaveBeenCalledTimes(1);
    const call = mock.mock.calls[0];
    expect(call?.[0]).toBe("/api/research/measurements");
    expect(call?.[1]?.method).toBe("POST");
    expect(call?.[1]?.headers).toEqual({ "Content-Type": "application/json" });
    expect(call?.[1]?.body).toBe(JSON.stringify(m));
    expect(call?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([400, 500])("returns false without retrying on HTTP %i", async (status) => {
    const mock = stubFetch(() => Promise.resolve(new Response(null, { status })));

    await expect(transmit(sample(), new AbortController().signal)).resolves.toBe(false);
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("returns false without retrying on network failure", async () => {
    const mock = stubFetch(() => Promise.reject(new TypeError("offline")));

    await expect(transmit(sample(), new AbortController().signal)).resolves.toBe(false);
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("returns false without fetching when already aborted", async () => {
    const mock = stubFetch(() => Promise.resolve(new Response()));
    const controller = new AbortController();
    controller.abort();

    await expect(transmit(sample(), controller.signal)).resolves.toBe(false);
    expect(mock).not.toHaveBeenCalled();
  });

  it("returns false and aborts the request when the caller aborts", async () => {
    const mock = stubFetch(() => new Promise<Response>(() => {}));
    const controller = new AbortController();
    const pending = transmit(sample(), controller.signal);

    controller.abort();

    await expect(pending).resolves.toBe(false);
    expect(mock).toHaveBeenCalledTimes(1);
    expect(mock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  });

  it("times out at 1500 ms and aborts the request", async () => {
    vi.useFakeTimers();
    const mock = stubFetch(() => new Promise<Response>(() => {}));
    let settled = false;
    const pending = transmit(sample(), new AbortController().signal);
    void pending.then(() => {
      settled = true;
    });

    await vi.advanceTimersByTimeAsync(1499);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    await expect(pending).resolves.toBe(false);
    expect(mock).toHaveBeenCalledTimes(1);
    expect(mock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  });

  it("marks a successful response body as used", async () => {
    const res = new Response("ok", { status: 200 });
    stubFetch(() => Promise.resolve(res));

    await expect(transmit(sample(), new AbortController().signal)).resolves.toBe(true);
    expect(res.bodyUsed).toBe(true);
  });

  it("times out at 1500 ms and aborts when reading the response body stalls", async () => {
    vi.useFakeTimers();
    const body = new ReadableStream<Uint8Array>({ start() {} });
    const mock = stubFetch(() => Promise.resolve(new Response(body, { status: 200 })));
    let settled = false;
    const pending = transmit(sample(), new AbortController().signal);
    void pending.then(() => {
      settled = true;
    });

    await vi.advanceTimersByTimeAsync(1499);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    await expect(pending).resolves.toBe(false);
    expect(mock).toHaveBeenCalledTimes(1);
    expect(mock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  });

  it("enforces the 65536-byte UTF-8 body limit before fetching", async () => {
    const mock = stubFetch(() => Promise.resolve(new Response(null, { status: 200 })));
    const overhead = JSON.stringify(sample({ operationId: "" })).length;
    const exact = sample({ operationId: "a".repeat(65536 - overhead) });
    const oversized = sample({ operationId: "a".repeat(65537 - overhead) });

    await expect(transmit(exact, new AbortController().signal)).resolves.toBe(true);
    expect(mock).toHaveBeenCalledTimes(1);

    mock.mockClear();
    await expect(transmit(oversized, new AbortController().signal)).resolves.toBe(false);
    expect(mock).not.toHaveBeenCalled();
  });
});
