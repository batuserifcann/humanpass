import { isAddress } from "viem";
import { MONAD_TESTNET_RPC_URL } from "./chains/monad";

/** Browser callers always use the public RPC. Private RPC URLs stay on the server. */
export function getRpcUrl(): string {
  return typeof window === "undefined"
    ? process.env.MONAD_RPC_URL?.trim() || MONAD_TESTNET_RPC_URL
    : MONAD_TESTNET_RPC_URL;
}

/** Validate credentials only when a server operation actually needs them. */
export function getServerEnv() {
  if (typeof window !== "undefined") {
    throw new Error("getServerEnv() must only be called on the server.");
  }
  const verifierPrivateKey = process.env.VERIFIER_PRIVATE_KEY?.trim();
  if (!verifierPrivateKey || !/^0x[0-9a-fA-F]{64}$/.test(verifierPrivateKey)) {
    throw new Error("VERIFIER_PRIVATE_KEY is missing or invalid");
  }
  return { verifierPrivateKey: verifierPrivateKey as `0x${string}`, monadRpcUrl: getRpcUrl() };
}

/** All settings are optional for browsing the app. */
export function getClientEnv() {
  const address = process.env.NEXT_PUBLIC_HUMANPASS_CONTRACT_ADDRESS?.trim();
  return {
    walletConnectProjectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim() || undefined,
    monadRpcUrl: MONAD_TESTNET_RPC_URL,
    humanPassContractAddress: address && isAddress(address) ? address : undefined,
  };
}
