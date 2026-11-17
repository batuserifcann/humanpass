"use client";

import { getClientEnv } from "@/lib/env";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useReadContract } from "wagmi";

import { ErrorCallout } from "@/components/error-callout";
import { StatusBadge } from "@/components/status-badge";
import { WalletConnect } from "@/components/wallet-connect";
import { WrongNetworkBanner } from "@/components/wrong-network-banner";
import { useMonadNetwork } from "@/hooks/use-monad-network";
import { humanPassAbi } from "@/lib/contracts/HumanPass.abi";
import { useDemoAccount } from "@/lib/e2e-wallet";

const CONTRACT_ADDRESS = getClientEnv().humanPassContractAddress;
const REWARD_NAME = "Hackathon Kahve Kuponu";

type Reward = {
  name: string;
  claimCode: string;
  claimedAt: string;
};

type RewardStatusResponse = {
  ok: boolean;
  claimed?: boolean;
  reward?: Reward;
  error?: string;
  message?: string;
};

type ClaimResponse = {
  ok: boolean;
  reward?: Reward;
  error?: string;
  message?: string;
};

function formatExpiry(validUntil: number): string {
  const remaining = validUntil - Math.floor(Date.now() / 1000);
  if (remaining <= 0) return "Süresi Doldu";

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  return `${mins}d ${secs}s kaldı`;
}

function formatClaimedAt(value: string) {
  return new Date(value).toLocaleString("tr-TR", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function RewardsPage() {
  const { address, isConnected } = useDemoAccount();
  const { isWrongNetwork: isWrongChain } = useMonadNetwork();
  const [reward, setReward] = useState<Reward | null>(null);
  const [isClaimed, setIsClaimed] = useState(false);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const { data: isHuman, isError: isHumanReadError } = useReadContract({
    address: CONTRACT_ADDRESS as `0x${string}` | undefined,
    abi: humanPassAbi,
    functionName: "isHuman",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address && CONTRACT_ADDRESS) },
  });

  const { data: humanUntil, isError: isHumanUntilReadError } = useReadContract({
    address: CONTRACT_ADDRESS as `0x${string}` | undefined,
    abi: humanPassAbi,
    functionName: "getHumanUntil",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address && CONTRACT_ADDRESS) },
  });

  const nowSeconds = Math.floor(Date.now() / 1000);
  const isExpired = humanUntil !== undefined && humanUntil > 0 && humanUntil < nowSeconds;
  const proofStatus = useMemo(() => {
    if (!isConnected || !address) return "not_verified" as const;
    if (!CONTRACT_ADDRESS || isHumanReadError || isHumanUntilReadError) return "not_verified" as const;
    if (isHuman === undefined) return "pending" as const;
    if (!isHuman || isExpired) return "not_verified" as const;
    return "verified" as const;
  }, [address, isConnected, isExpired, isHuman, isHumanReadError, isHumanUntilReadError]);
  const hasProofReadError = isHumanReadError || isHumanUntilReadError;

  const fetchRewardStatus = useCallback(async () => {
    if (!address) {
      setReward(null);
      setIsClaimed(false);
      return;
    }

    setIsLoadingStatus(true);
    try {
      const res = await fetch(`/api/reward/status?address=${encodeURIComponent(address)}`);
      const data = (await res.json()) as RewardStatusResponse;

      if (!res.ok) {
        setError(data.message ?? data.error ?? "REWARD_STATUS_FAILED");
        return;
      }

      setIsClaimed(Boolean(data.claimed));
      setReward(data.reward ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "REWARD_STATUS_FAILED");
    } finally {
      setIsLoadingStatus(false);
    }
  }, [address]);

  useEffect(() => {
    setError(null);
    setSuccess(false);
    fetchRewardStatus();
  }, [fetchRewardStatus]);

  const handleClaim = async () => {
    if (!address || isClaiming) return;

    setIsClaiming(true);
    setError(null);
    setSuccess(false);

    try {
      const res = await fetch("/api/reward/claim", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const data = (await res.json()) as ClaimResponse;

      if (!res.ok) {
        if (data.error === "ALREADY_CLAIMED") {
          setIsClaimed(true);
          await fetchRewardStatus();
        }

        setError(data.message ?? data.error ?? "REWARD_CLAIM_FAILED");
        return;
      }

      setReward(data.reward ?? null);
      setIsClaimed(true);
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "REWARD_CLAIM_FAILED");
    } finally {
      setIsClaiming(false);
    }
  };

  const canClaim = isConnected && !isWrongChain && proofStatus === "verified" && !isClaimed;

  return (
    <main className="relative flex min-h-screen flex-col items-center overflow-x-hidden px-6 py-12">
      <div className="w-full max-w-4xl">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-monad-cyan/30 bg-monad-cyan/10 px-3 py-1 text-xs font-semibold text-monad-cyan">
              İkinci Tüketici Demo
            </div>
            <h1 className="text-3xl font-bold text-text-primary">HumanPass Korumalı Ödüller</h1>
            <p className="mt-1 max-w-2xl text-text-secondary">
              Cüzdanınızda aktif bir on-chain HumanPass kanıtı olduktan sonra bir hackathon ödülü talep edin.
            </p>
          </div>
          <WalletConnect />
        </div>

        <WrongNetworkBanner className="mb-6" />
        {!CONTRACT_ADDRESS && (
          <ErrorCallout title="Blockchain doğrulaması yapılandırılmamış"
            message="Uygulamayı inceleyebilirsiniz. Bu işlem için geçerli bir HumanPass sözleşme adresi ayarlanmalı. Kurulum ayrıntıları README ve Sistem Sağlığı sayfasında bulunuyor."
            variant="info" className="mb-6" />
        )}

        {isConnected && !isWrongChain && hasProofReadError && (
          <ErrorCallout
            title="RPC Kullanılamıyor"
            message="HumanPass şu anda kanıtınızı Monad üzerinden okuyamıyor. Genel RPC hız sınırına takılmış olabilir; biraz bekleyip tekrar deneyin."
            variant="warning"
            className="mb-6"
          />
        )}

        {error && (
          <ErrorCallout
            title={isClaimed ? "Zaten Talep Edildi" : error === "Active HumanPass proof required." ? "Doğrulama Gerekli" : "Ödül Talebi Başarısız"}
            message={error}
            variant={error === "Active HumanPass proof required." || isClaimed ? "warning" : "error"}
            className="mb-6"
          />
        )}

        {success && reward && (
          <div className="mb-6 rounded-lg border border-emerald-500/30 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            <p className="font-semibold">Talep Kabul Edildi</p>
            <p className="mt-0.5 text-text-secondary">
              Ödül kodunuz hazır: <span className="font-mono text-emerald-600">{reward.claimCode}</span>
            </p>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <section className="card-base bg-card-shine overflow-hidden p-0">
            <div className="border-b border-surface-border bg-surface-card p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-monad-cyan">Öne Çıkan Ödül</p>
                  <h2 className="mt-2 text-2xl font-black text-text-primary">{REWARD_NAME}</h2>
                  <p className="mt-2 text-sm text-text-secondary">
                    Ödüllerin oylamayla aynı HumanPass kanıtını yeniden kullanabileceğini gösteren bir demo kahve kuponu.
                  </p>
                </div>
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-surface-border bg-surface-secondary">
                  <svg className="h-7 w-7 text-monad-purple" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 11.25v8.25a1.5 1.5 0 01-1.5 1.5H5.25a1.5 1.5 0 01-1.5-1.5v-8.25M12 4.875A2.625 2.625 0 109.375 7.5H12m0-2.625V7.5m0-2.625A2.625 2.625 0 1114.625 7.5H12m0 0V21m-8.625-9.75h18c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125h-18c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
                  </svg>
                </div>
              </div>
            </div>

            <div className="space-y-5 p-6">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-surface-border bg-surface-secondary p-4">
                  <p className="text-xs text-text-muted">Cüzdan</p>
                  <p className="mt-1 break-all font-mono text-sm text-text-primary">
                    {address ?? "Bağlı değil"}
                  </p>
                </div>
                <div className="rounded-lg border border-surface-border bg-surface-secondary p-4">
                  <p className="mb-2 text-xs text-text-muted">HumanPass</p>
                  {proofStatus === "verified" ? (
                    <StatusBadge variant="verified" />
                  ) : proofStatus === "pending" ? (
                    <StatusBadge variant="pending" />
                  ) : (
                    <StatusBadge variant="not_verified" />
                  )}
                  {humanUntil !== undefined && humanUntil > 0 && !isExpired && (
                    <p className="mt-2 text-xs text-text-muted">{formatExpiry(Number(humanUntil))}</p>
                  )}
                </div>
                <div className="rounded-lg border border-surface-border bg-surface-secondary p-4">
                  <p className="mb-2 text-xs text-text-muted">Ödül Durumu</p>
                  {isLoadingStatus ? (
                    <StatusBadge variant="pending" label="Yükleniyor..." />
                  ) : isClaimed ? (
                    <StatusBadge variant="verified" label="Talep Edildi" />
                  ) : (
                    <StatusBadge variant="pending" label="Talep Edilmedi" />
                  )}
                </div>
              </div>

              {!isConnected && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-50 p-4 text-sm text-amber-700">
                  Bu ödülü talep etmeden önce Monad Testnet cüzdanınızı bağlayın.
                </div>
              )}

              {isConnected && proofStatus !== "verified" && (
                <div className="rounded-lg border border-red-500/30 bg-red-50 p-4">
                  <p className="font-semibold text-red-700">Doğrulanmamış cüzdan — engellendi</p>
                  <p className="mt-1 text-sm text-text-secondary">
                    Aktif HumanPass kanıtı gerekli. Bir kez doğrulayın, ardından ödülü talep etmek için geri dönün.
                  </p>
                  <Link href="/verify" className="btn-primary mt-4 inline-flex">
                    HumanPass ile Doğrula
                  </Link>
                </div>
              )}

              {proofStatus === "verified" && !isClaimed && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-50 p-4">
                  <p className="font-semibold text-emerald-700">Doğrulanmış insan — talep kabul edildi</p>
                  <p className="mt-1 text-sm text-text-secondary">
                    Aktif kanıtınız bu tüketici işleminin kilidini başka bir zorluk olmadan açar.
                  </p>
                </div>
              )}

              {isClaimed && reward && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-50 p-4">
                  <p className="font-semibold text-emerald-700">Ödül zaten talep edildi</p>
                  <p className="mt-1 text-sm text-text-secondary">Bu cüzdanın yinelenen talepleri engellenir.</p>
                  <div className="mt-4 rounded-lg border border-surface-border bg-surface-primary p-4">
                    <p className="text-xs text-text-muted">Demo talep kodu</p>
                    <p className="mt-1 font-mono text-xl font-black text-monad-cyan">{reward.claimCode}</p>
                    <p className="mt-2 text-xs text-text-muted">Talep edildi: {formatClaimedAt(reward.claimedAt)}</p>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleClaim}
                disabled={!canClaim || isClaiming}
                className="btn-primary w-full py-3 text-base disabled:opacity-50"
              >
                {isClaiming ? "Talep Ediliyor..." : isClaimed ? "Ödül zaten talep edildi" : "Kahve Kuponu Talep Et"}
              </button>

              <div className="flex flex-wrap gap-3 text-sm">
                <Link href="/verify" className="btn-secondary">HumanPass ile Doğrula</Link>
                <Link href="/status" className="btn-secondary">Kanıt durumunu kontrol et</Link>
              </div>
            </div>
          </section>

          <aside className="space-y-4">
            {[
              ["Kahve Kuponu", "Bugün korunan MVP ödülü"],
              ["Hackathon Atıştırmalık Kartı", "Aynı kanıt etkinlik ayrıcalıklarını da kapsayabilir"],
              ["Monad İnsan Rozeti Erişimi", "Bu demo için NFT basımına gerek yok"],
              ["Sürpriz Ödül", "Herhangi bir hassas işlem kanıt kontrolünü yeniden kullanabilir"],
            ].map(([name, body]) => (
              <div key={name} className="rounded-xl border border-surface-border bg-surface-card p-4">
                <p className="font-semibold text-text-primary">{name}</p>
                <p className="mt-1 text-sm text-text-secondary">{body}</p>
              </div>
            ))}

            <div className="rounded-xl border border-monad-purple/30 bg-monad-purple/5 p-5">
              <h3 className="font-bold text-monad-purple">Yeniden kullanılabilir kanıt katmanı</h3>
              <p className="mt-2 text-sm text-text-secondary">
                Oylama ve ödüller aynı on-chain HumanPass kanıtını okur. Tüketici uygulamalarının kendi zorluk sistemlerine ihtiyacı yok.
              </p>
              <Link href="/developers" className="mt-4 inline-flex text-sm font-semibold text-monad-cyan hover:text-monad-purple-light">
                Entegrasyon örneğini gör
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
