import type { Measurement } from "@/lib/study/measurement-contract";

const MAX_BYTES = 65536;
const TIMEOUT_MS = 1500;

export type MeasurementLoss = "oversize" | "timeout" | "network" | "visit_limit" | "rejected";

export async function transmit(
  m: Measurement,
  signal: AbortSignal,
  onLoss?: (reason: MeasurementLoss) => void
): Promise<boolean> {
  if (signal.aborted) return false;

  let body: string | undefined;
  try {
    body = JSON.stringify(m);
  } catch {
    onLoss?.("rejected");
    return false;
  }
  if (body === undefined || new TextEncoder().encode(body).byteLength > MAX_BYTES) {
    onLoss?.("oversize");
    return false;
  }

  const controller = new AbortController();
  let timedOut = false;
  let finish!: () => void;
  const stopped = new Promise<boolean>((resolve) => {
    finish = () => resolve(false);
  });
  const onAbort = () => {
    controller.abort();
    finish();
  };

  signal.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    onAbort();
  }, TIMEOUT_MS);

  try {
    if (signal.aborted) {
      onAbort();
      return false;
    }
    const request = fetch("/api/research/measurements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal: controller.signal,
    })
      .then(
        async (res): Promise<boolean | MeasurementLoss> => {
          await res.arrayBuffer();
          if (res.ok) return true;
          return res.status === 429 ? "visit_limit" : res.status === 413 ? "oversize" : "rejected";
        },
        () => false
      )
      .catch(() => false);
    const result = await Promise.race([request, stopped]);
    if (result === true) return true;
    if (!signal.aborted) {
      onLoss?.(typeof result === "string" ? result : timedOut ? "timeout" : "network");
    }
    return false;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", onAbort);
  }
}
