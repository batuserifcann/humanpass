import { createPublicClient, formatEther, http, parseEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { monadTestnet } from "@/lib/chains/monad";
import { getRpcUrl, getServerEnv } from "@/lib/env";
import { humanPassAbi } from "@/lib/contracts/humanpass";
import {
  getHumanPassAddress,
  isHumanPassConfigured,
} from "@/lib/contracts/humanpass";

// ─── Types ────────────────────────────────────────────────────────────────────

export type RpcStatus = "ok" | "error" | "not_configured";
export type ContractStatus = "ok" | "error" | "not_configured";

export type HealthStatus = {
  ok: boolean;
  app: { ready: boolean };
  blockchain: { ready: boolean; issues: string[] };
  chainId?: number;
  rpc: RpcStatus;
  contract: ContractStatus;
  verifier: {
    address?: string;
    balanceMON?: string;
    hasGas: boolean;
    error?: string;
  };
  config: {
    contractConfigured: boolean;
    deployBlockConfigured: boolean;
  };
};

// ─── Constants ────────────────────────────────────────────────────────────────

const GAS_THRESHOLD = parseEther("0.01");

// ─── Helpers ──────────────────────────────────────────────────────────────────

function deriveVerifierAddress(): { address: string } | { error: string } {
  if (!process.env.VERIFIER_PRIVATE_KEY?.trim()) return { error: "VERIFIER_PRIVATE_KEY not configured" };
  try {
    const account = privateKeyToAccount(getServerEnv().verifierPrivateKey);
    return { address: account.address };
  } catch {
    return { error: "Invalid VERIFIER_PRIVATE_KEY format" };
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Returns a safe operational health snapshot.
 * Never throws. Never exposes private keys.
 */
export async function getHealthStatus(): Promise<HealthStatus> {
  const contractConfigured = isHumanPassConfigured();
  const deployBlockConfigured = Boolean(process.env.NEXT_PUBLIC_HUMANPASS_DEPLOY_BLOCK);

  const config = { contractConfigured, deployBlockConfigured };

  // Resolve verifier address — safe public info derived from private key
  const verifierResult = deriveVerifierAddress();
  const verifierAddress = "address" in verifierResult ? verifierResult.address : undefined;
  let verifierError = "error" in verifierResult ? verifierResult.error : undefined;
  const issues: string[] = [];
  if (!contractConfigured) issues.push("CONTRACT_NOT_CONFIGURED");
  if (!verifierAddress) issues.push("VERIFIER_NOT_CONFIGURED");

  let rpc: RpcStatus = "not_configured";
  let contract: ContractStatus = contractConfigured ? "error" : "not_configured";
  let chainId: number | undefined;
  let balanceMON: string | undefined;
  let hasGas = false;

  try {
    const client = createPublicClient({
      chain: monadTestnet,
      transport: http(getRpcUrl(), { timeout: 10_000, retryCount: 0 }),
    });

    chainId = await client.getChainId();
    rpc = "ok";
    if (chainId !== monadTestnet.id) {
      issues.push("WRONG_CHAIN");
    }

    // Contract smoke test
    if (contractConfigured && chainId === monadTestnet.id) {
      try {
        const contractAddress = getHumanPassAddress();
        const probe = verifierAddress ?? contractAddress;
        await client.readContract({
          address: contractAddress,
          abi: humanPassAbi,
          functionName: "isHuman",
          args: [probe as `0x${string}`],
        });
        const [onChainVerifier, maxDuration] = await Promise.all([
          client.readContract({ address: contractAddress, abi: humanPassAbi, functionName: "verifier" }),
          client.readContract({ address: contractAddress, abi: humanPassAbi, functionName: "maxDuration" }),
        ]);
        if (verifierAddress && String(onChainVerifier).toLowerCase() !== verifierAddress.toLowerCase()) {
          issues.push("VERIFIER_MISMATCH");
          verifierError = "Yapılandırılmış doğrulayıcı sözleşmenin verifier adresiyle eşleşmiyor.";
        }
        if (BigInt(maxDuration as bigint) < 600n) issues.push("PROOF_DURATION_UNSUPPORTED");
        contract = "ok";
      } catch {
        contract = "error";
        issues.push("CONTRACT_UNAVAILABLE");
      }
    }

    // Verifier balance
    if (verifierAddress && chainId === monadTestnet.id) {
      try {
        const balance = await client.getBalance({
          address: verifierAddress as `0x${string}`,
        });
        balanceMON = parseFloat(formatEther(balance)).toFixed(4);
        hasGas = balance >= GAS_THRESHOLD;
        if (!hasGas) issues.push("VERIFIER_INSUFFICIENT_FUNDS");
      } catch {
        issues.push("VERIFIER_BALANCE_UNAVAILABLE");
      }
    }
  } catch {
    rpc = "error";
    issues.push("RPC_UNAVAILABLE");
  }

  const ready =
    rpc === "ok" &&
    chainId === monadTestnet.id &&
    contract === "ok" &&
    verifierAddress !== undefined &&
    hasGas && issues.length === 0;

  return {
    ok: true,
    app: { ready: true },
    blockchain: { ready, issues },
    ...(chainId !== undefined ? { chainId } : {}),
    rpc,
    contract,
    verifier: {
      ...(verifierAddress ? { address: verifierAddress } : {}),
      ...(balanceMON !== undefined ? { balanceMON } : {}),
      hasGas,
      ...(verifierError ? { error: verifierError } : {}),
    },
    config,
  };
}
