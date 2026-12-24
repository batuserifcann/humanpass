import { session, batches, observations } from "@/tests/fixtures/study.synthetic";

export const visit = { session, batches, observations };
export const policy = { mode: "rules-v1", version: "rehearsal-v1", lowBelow: 0.2, verifyAt: 0.5 } as const;
