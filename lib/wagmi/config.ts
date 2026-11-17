import { http, createConfig, cookieStorage, createStorage } from "wagmi";
import { connectorsForWallets } from "@rainbow-me/rainbowkit";
import { injectedWallet, walletConnectWallet } from "@rainbow-me/rainbowkit/wallets";
import { MONAD_TESTNET_RPC_URL, monadTestnet } from "../chains/monad";
import { getClientEnv } from "../env";

export { MONAD_TESTNET_RPC_URL, monadTestnet };

let _config: ReturnType<typeof createConfig> | null = null;

export function getConfig() {
  if (_config) return _config;
  const { walletConnectProjectId } = getClientEnv();
  // RainbowKit's wallet factories are client-only. Server rendering only needs
  // chain/storage configuration to restore the cookie state.
  const connectors = typeof window === "undefined" ? [] : connectorsForWallets(
    [{ groupName: "Cüzdanlar", wallets: walletConnectProjectId ? [injectedWallet, walletConnectWallet] : [injectedWallet] }],
    { appName: "HumanPass", projectId: walletConnectProjectId ?? "" },
  );
  _config = createConfig({
    connectors,
    chains: [monadTestnet],
    ssr: true,
    storage: createStorage({
      storage: cookieStorage,
    }),
    transports: {
      [monadTestnet.id]: http(MONAD_TESTNET_RPC_URL, { timeout: 10_000 }),
    },
  });
  return _config;
}

export type Config = ReturnType<typeof getConfig>;
export type { State } from "wagmi";
