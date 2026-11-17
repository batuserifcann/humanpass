"use client";

import { getClientEnv } from "@/lib/env";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useReadContract } from "wagmi";
import { WalletConnect } from "@/components/wallet-connect";
import { ErrorCallout } from "@/components/error-callout";
import { StatusBadge } from "@/components/status-badge";
import { humanPassAbi } from "@/lib/contracts/HumanPass.abi";
import { WrongNetworkBanner } from "@/components/wrong-network-banner";
import { useDemoAccount, useDemoSignMessage } from "@/lib/e2e-wallet";
import { useMonadNetwork } from "@/hooks/use-monad-network";
import { VOTE_OPTIONS, type VoteOptionId } from "@/lib/server/vote-store";
import { monadTestnet } from "@/lib/wagmi/config";

const CONTRACT_ADDRESS = getClientEnv().humanPassContractAddress;

const VOTE_OPTION_LABELS: Record<VoteOptionId, string> = {
  sdk: "HumanPass SDK Yayınla",
  votes: "Tüketici Oylarını Koru",
  events: "Etkinlik Giriş Rozetleri",
};

function formatExpiry(validUntil: number): string {
  const remaining = validUntil - Math.floor(Date.now() / 1000);
  if (remaining <= 0) return "Süresi Doldu";
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  return `${mins}d ${secs}s kaldı`;
}

function buildVoteMessage(params: {
  address: string;
  optionId: string;
  nonce: string;
  chainId: number;
  timestamp: number;
}) {
  return [
    "HumanPass vote",
    `Wallet: ${params.address}`,
    `Option: ${params.optionId}`,
    `Nonce: ${params.nonce}`,
    `Chain: ${params.chainId}`,
    `Timestamp: ${params.timestamp}`,
  ].join("\n");
}

function createNonce() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

type Results = Record<VoteOptionId, number>;

export default function VotePage() {
  const { address, isConnected } = useDemoAccount();
  const { signMessageAsync } = useDemoSignMessage();
  const { isWrongNetwork: isWrongChain } = useMonadNetwork();

  const [results, setResults] = useState<Results>({ sdk: 0, votes: 0, events: 0 });
  const [userVote, setUserVote] = useState<VoteOptionId | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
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
  }, [isConnected, address, isHuman, isExpired, isHumanReadError, isHumanUntilReadError]);
  const hasProofReadError = isHumanReadError || isHumanUntilReadError;

  const fetchResults = useCallback(async () => {
    try {
      const res = await fetch("/api/vote/results");
      const data = (await res.json()) as { results: Results };
      setResults(data.results);
    } catch {}
  }, []);

  const checkUserVote = useCallback(async () => {
    if (!address) return;
    try {
      const res = await fetch("/api/vote/results");
      const data = (await res.json()) as { results: Results };
      setResults(data.results);
    } catch {}
  }, [address]);

  useEffect(() => {
    fetchResults();
    const interval = setInterval(fetchResults, 3000);
    return () => clearInterval(interval);
  }, [fetchResults]);

  useEffect(() => {
    if (address) {
      checkUserVote();
    } else {
      setUserVote(null);
      setSuccess(false);
      setError(null);
    }
  }, [address, checkUserVote]);

  const handleVote = async (optionId: VoteOptionId) => {
    if (!address || isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    setSuccess(false);

    try {
      const nonce = createNonce();
      const timestamp = Date.now();
      const message = buildVoteMessage({
        address,
        optionId,
        nonce,
        chainId: monadTestnet.id,
        timestamp,
      });

      const signature = await signMessageAsync({ message });

      const res = await fetch("/api/vote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          address,
          optionId,
          signature,
          nonce,
          chainId: monadTestnet.id,
          timestamp,
        }),
      });

      const data = (await res.json()) as { error?: string; results?: Results };

      if (!res.ok) {
        setError(data.error ?? "VOTE_FAILED");
        return;
      }

      setSuccess(true);
      setUserVote(optionId);
      if (data.results) {
        setResults(data.results);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "VOTE_FAILED");
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalVotes = results.sdk + results.votes + results.events;

  return (
    <main className="relative flex min-h-screen flex-col items-center overflow-x-hidden px-6 py-12">
      <div className="w-full max-w-3xl">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-monad-purple/30 bg-monad-purple/10 px-3 py-1 text-xs font-semibold text-monad-purple">
              Korumalı İşlem
            </div>
            <h1 className="text-3xl font-bold text-text-primary">Korumalı Oylama</h1>
            <p className="mt-1 text-text-secondary">
              HumanPass ile korunan bir demo anketinde oy kullanın.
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
            title={
              error === "NOT_HUMAN"
                ? "Doğrulanmadı"
                : error === "ALREADY_VOTED"
                  ? "Zaten Oy Kullanıldı"
                  : error === "INVALID_SIGNATURE"
                    ? "Geçersiz İmza"
                    : error === "CONTRACT_NOT_CONFIGURED"
                      ? "Blockchain Doğrulaması Yapılandırılmamış"
                      : error === "RPC_UNAVAILABLE"
                      ? "RPC Kullanılamıyor"
                      : "Oylama Başarısız"
            }
            message={
              error === "NOT_HUMAN"
                ? "Cüzdanınızda geçerli bir HumanPass kanıtı yok. Lütfen önce doğrulayın."
                : error === "ALREADY_VOTED"
                  ? "Bu cüzdan zaten oy kullandı."
                  : error === "INVALID_SIGNATURE"
                    ? "Oy imzası doğrulanamadı."
                    : error === "CONTRACT_NOT_CONFIGURED"
                      ? "Geçerli bir HumanPass sözleşme adresi ayarlanmalı."
                    : error === "RPC_UNAVAILABLE"
                      ? "HumanPass kanıtınızı Monad üzerinden doğrulayamadı. Genel RPC geçici olarak kullanılamıyor olabilir."
                      : error
            }
            variant={error === "NOT_HUMAN" ? "warning" : "error"}
            className="mb-6"
          />
        )}

        {success && (
          <div className="mb-6 rounded-lg border border-emerald-500/30 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 text-base leading-none" aria-hidden="true">
                OK
              </span>
              <div>
                <p className="font-semibold">Oy Kaydedildi</p>
                <p className="mt-0.5 text-text-secondary">
                  Oyunuz kaydedildi ve sonuçlar güncellendi.
                </p>
              </div>
            </div>
          </div>
        )}

        {!isConnected ? (
          <div className="card-base bg-card-shine flex flex-col items-center gap-4 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-surface-border bg-surface-secondary">
              <svg className="h-6 w-6 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-text-primary">
              Cüzdanınızı Bağlayın
            </h2>
            <p className="max-w-md text-text-secondary">
              Korumalı oylamaya katılmak için Monad Testnet cüzdanınızı bağlamanız gerekiyor.
            </p>
          </div>
        ) : (
          <>
            <div className="mb-6 flex items-center gap-3">
              <span className="text-sm text-text-muted">HumanPass durumu:</span>
              {proofStatus === "verified" ? (
                <StatusBadge variant="verified" />
              ) : proofStatus === "pending" ? (
                <span className="inline-flex items-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-monad-purple border-t-transparent" aria-hidden="true" />
                  <StatusBadge variant="pending" />
                </span>
              ) : (
                <StatusBadge variant="not_verified" />
              )}
              {humanUntil !== undefined && humanUntil > 0 && !isExpired && (
                <span className="text-xs text-text-muted">
                  {formatExpiry(Number(humanUntil))}
                </span>
              )}
            </div>

            {proofStatus !== "verified" && (
              <div className="card-base bg-card-shine mb-6 flex flex-col items-center gap-4 py-10 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-monad-purple/30 bg-monad-purple/10">
                  <svg className="h-6 w-6 text-monad-purple" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
                  </svg>
                </div>
                <h2 className="text-xl font-semibold text-text-primary">
                  Doğrulama Gerekli
                </h2>
                <p className="max-w-md text-text-secondary">
                  {isExpired
                    ? "HumanPass kanıtınızın süresi doldu. Oylamaya devam etmek için lütfen yeniden doğrulayın."
                    : "Bu demoda oy kullanmak için geçerli bir HumanPass kanıtına ihtiyacınız var. Önce doğrulama aşamasını tamamlayın."}
                </p>
                <Link href="/verify" className="btn-primary mt-2">
                  {isExpired ? "Yeniden Doğrula" : "HumanPass Al"}
                </Link>
              </div>
            )}

            {proofStatus === "verified" && userVote && (
              <div className="card-base bg-card-shine mb-6 flex flex-col items-center gap-3 py-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-50">
                  <svg className="h-6 w-6 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <h2 className="text-lg font-semibold text-text-primary">
                  Zaten oy kullandınız
                </h2>
                <p className="text-text-secondary">
                  Seçiminiz:{" "}
                  <strong className="text-monad-cyan">
                    {VOTE_OPTION_LABELS[userVote]}
                  </strong>
                </p>
              </div>
            )}

            {proofStatus === "verified" && !userVote && (
              <div className="mb-8 grid gap-4 sm:grid-cols-3">
                {VOTE_OPTIONS.map((option, index) => (
                  <button
                    key={option.id}
                    onClick={() => handleVote(option.id)}
                    disabled={isSubmitting}
                    className="card-base bg-card-shine group flex flex-col items-center gap-3 py-8 text-center transition-transform hover:-translate-y-1 disabled:opacity-50 disabled:hover:translate-y-0"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full border border-monad-purple/30 bg-monad-purple/10 text-sm font-bold text-monad-purple">
                      {index + 1}
                    </span>
                    <h3 className="text-base font-semibold text-text-primary">
                      {VOTE_OPTION_LABELS[option.id]}
                    </h3>
                    <span className="text-sm font-semibold text-monad-purple transition-colors group-hover:text-monad-purple-light">
                      {isSubmitting ? "İmzalanıyor..." : "Oy Ver"}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="card-base bg-card-shine">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-bold text-text-primary">Canlı Sonuçlar</h3>
                <span className="text-xs text-text-muted">
                  {totalVotes} oy
                </span>
              </div>
              <div className="space-y-4">
                {VOTE_OPTIONS.map((option) => {
                  const count = results[option.id];
                  const percentage = totalVotes > 0 ? (count / totalVotes) * 100 : 0;

                  return (
                    <div key={option.id}>
                      <div className="mb-1 flex items-center justify-between text-sm">
                        <span className="text-text-secondary">{VOTE_OPTION_LABELS[option.id]}</span>
                        <span className="font-mono text-text-primary">
                          {count} (%{percentage.toFixed(1)})
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface-secondary">
                        <div
                          className="h-full rounded-full bg-black transition-all duration-500"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
