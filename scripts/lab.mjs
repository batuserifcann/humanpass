// Local rehearsal only. Never inherit a real dataset, a blind archive or a trained policy.
import { spawn } from "node:child_process";
const child = spawn(
  "npm",
  [
    "run",
    process.argv.includes("--production") ? "start" : "dev",
    "--",
    "--hostname",
    "127.0.0.1",
    "-p",
    "3115",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      HUMANPASS_STUDY_PHASE: "rehearsal",
      HUMANPASS_BLIND: "0",
      HUMANPASS_STUDY_DB: "data/rehearsal.sqlite",
      HUMANPASS_REVIEW: "local",
      HUMANPASS_RISK_POLICY: JSON.stringify({
        mode: "rules-v1",
        version: "rehearsal-v1",
        lowBelow: 0.2,
        verifyAt: 0.5,
      }),
      NEXT_PUBLIC_HUMANPASS_CONTRACT_ADDRESS: "",
      VERIFIER_PRIVATE_KEY: "",
      MONAD_RPC_URL: "http://127.0.0.1:9",
      NEXT_PUBLIC_MONAD_RPC_URL: "http://127.0.0.1:9",
      NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: "",
    },
  }
);
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
