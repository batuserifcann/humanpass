import { createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { monadTestnet } from "@/lib/chains/monad";
import { getHumanPassAddress, humanPassAbi } from "@/lib/contracts/humanpass";
import { getServerEnv } from "@/lib/env";

export function getVerifierClient() {
  const { verifierPrivateKey, monadRpcUrl } = getServerEnv();
  const contractAddress = getHumanPassAddress();

  let account;
  try {
    account = privateKeyToAccount(verifierPrivateKey);
  } catch {
    throw new Error("VERIFIER_PRIVATE_KEY is invalid");
  }

  const walletClient = createWalletClient({
    account,
    chain: monadTestnet,
    transport: http(monadRpcUrl, { timeout: 10_000, retryCount: 1 }),
  });

  return { walletClient, contractAddress };
}

export function getHumanPassContract() {
  const { walletClient, contractAddress } = getVerifierClient();

  return {
    abi: humanPassAbi,
    address: contractAddress,
    walletClient,
  };
}
