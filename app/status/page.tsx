"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import { ErrorCallout } from "@/components/error-callout";
import { StatusBadge, type StatusBadgeVariant } from "@/components/status-badge";
import { WalletConnect } from "@/components/wallet-connect";
import { WrongNetworkBanner } from "@/components/wrong-network-banner";
import { useDemoAccount } from "@/lib/e2e-wallet";

type ProofStatusResponse = {
  address: string;
  status: "verified" | "not_verified" | "expired";
  humanUntil: number;
  secondsRemaining: number;
  latestTxHash?: string;
  error?: string;
};

type WalletEvent = {
  type: "ISSUED" | "REVOKED";
  txHash: string;
  blockNumber: string;
  validUntil?: number;
};

type ActivityResponse = {
  events: WalletEvent[];
};

const EXPLORER_URL = "https://testnet.monadexplorer.com";

function formatCountdown(seconds: number) {
  if (seconds <= 0) return "Süresi Doldu";

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  return `${minutes}dk ${remainingSeconds}s kaldı`;
}

function getStatusLabel(status: ProofStatusResponse["status"]) {
  if (status === "verified") return "Doğrulandı";
  if (status === "expired") return "Süresi Doldu";
  return "Doğrulanmadı";
}

export default function StatusPage() {
  const { address } = useDemoAccount();
  const [lookupAddress, setLookupAddress] = useState("");
  const [status, setStatus] = useState<ProofStatusResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [walletEvents, setWalletEvents] = useState<WalletEvent[]>([]);

  useEffect(() => {
    if (address && !lookupAddress) {
      setLookupAddress(address);
    }
  }, [address, lookupAddress]);

  const fetchStatus = useCallback(async (addressToLookup: string) => {
    const trimmedAddress = addressToLookup.trim();
    if (!trimmedAddress) return;

    setIsLoading(true);
    setError(null);

    try {
      const [statusRes, eventsRes] = await Promise.all([
        fetch(`/api/proof/status?address=${encodeURIComponent(trimmedAddress)}`),
        fetch(`/api/activity?address=${encodeURIComponent(trimmedAddress)}`),
      ]);

      const data = (await statusRes.json()) as ProofStatusResponse;

      if (!statusRes.ok) {
        setStatus(null);
        setError(data.error ?? "STATUS_LOOKUP_FAILED");
        return;
      }

      setStatus(data);

      if (eventsRes.ok) {
        const eventsData = (await eventsRes.json()) as ActivityResponse;
        setWalletEvents(eventsData.events ?? []);
      }
    } catch (err) {
      setStatus(null);
      setError(err instanceof Error ? err.message : "STATUS_LOOKUP_FAILED");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (address) {
      fetchStatus(address);
    }
  }, [address, fetchStatus]);

  useEffect(() => {
    if (!lookupAddress.trim()) return;

    const refresh = () => {
      if (document.visibilityState === "visible") {
        fetchStatus(lookupAddress);
      }
    };

    const interval = setInterval(refresh, 10_000);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [fetchStatus, lookupAddress]);

  const handleSubmit = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    fetchStatus(lookupAddress);
  };

  return (
    <main className="relative flex min-h-screen flex-col items-center overflow-x-hidden px-6 py-12">
      <div className="w-full max-w-3xl">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-text-primary">Kanıt Durumu</h1>
            <p className="mt-1 text-text-secondary">
              Herhangi bir cüzdanın HumanPass kanıt durumunu kontrol edin.
            </p>
          </div>
          <WalletConnect />
        </div>

        <form onSubmit={handleSubmit} className="card-base bg-card-shine mb-6 space-y-4">
          <label className="block text-sm font-semibold text-text-primary" htmlFor="address">
            Cüzdan adresi
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="address"
              value={lookupAddress}
              onChange={(event) => setLookupAddress(event.target.value)}
              placeholder="0x..."
              className="min-w-0 flex-1 rounded-lg border border-surface-border bg-surface-secondary px-4 py-3 font-mono text-sm text-text-primary outline-none transition-colors placeholder:text-text-muted focus:border-monad-purple"
            />
            <button type="submit" disabled={isLoading} className="btn-primary disabled:opacity-60">
              {isLoading && (
                <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
              )}
              {isLoading ? "Kontrol ediliyor..." : "Durumu Kontrol Et"}
            </button>
          </div>
        </form>

        <WrongNetworkBanner className="mb-6" />

        {error && (
          <ErrorCallout
            title={error === "INVALID_ADDRESS" ? "Geçersiz Adres" : "Durum Sorgulama Başarısız"}
            message={
              error === "INVALID_ADDRESS"
                ? "Geçerli bir EVM cüzdan adresi girin."
                : error === "CONTRACT_NOT_CONFIGURED"
                  ? "Blockchain doğrulaması yapılandırılmamış. Geçerli bir HumanPass sözleşme adresi ayarlanmalı."
                  : "HumanPass şu anda bu kanıtı Monad üzerinden okuyamadı. Genel RPC geçici olarak kullanılamıyor olabilir."
            }
            variant={error === "INVALID_ADDRESS" ? "warning" : "error"}
            className="mb-6"
          />
        )}

        {status && (
          <section className="card-base bg-card-shine space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm text-text-muted">Wallet</p>
                <p className="break-all font-mono text-sm text-text-primary">{status.address}</p>
              </div>
              <StatusBadge
                variant={status.status as StatusBadgeVariant}
                label={getStatusLabel(status.status)}
              />
            </div>

            {status.status === "verified" && (
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-3">
                <p className="font-semibold text-emerald-400">
                  {formatCountdown(status.secondsRemaining)}
                </p>
                <p className="mt-1 text-sm text-text-secondary">
                  Kanıt şu tarihte sona eriyor: {new Date(status.humanUntil * 1000).toLocaleString()}.
                </p>
              </div>
            )}

            {status.status === "expired" && (
              <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-3">
                <p className="font-semibold text-amber-400">Süresi Doldu</p>
                <p className="mt-1 text-sm text-text-secondary">
                  Bu cüzdanın bir kanıtı vardı, ancak artık geçerli değil.
                </p>
                <Link href="/verify" className="btn-primary mt-4 inline-flex">
                  Yeniden Doğrula →
                </Link>
              </div>
            )}

            {status.status === "not_verified" && (
              <p className="text-text-secondary">Aktif HumanPass kanıtı bulunamadı.</p>
            )}

            {status.latestTxHash && (
              <a
                href={`${EXPLORER_URL}/tx/${status.latestTxHash}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex text-sm font-semibold text-monad-cyan hover:text-monad-purple-light"
              >
                Kanıt işlemini görüntüle →
              </a>
            )}
          </section>
        )}

        {walletEvents.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-3 text-sm font-semibold text-text-primary">Son Zincir Aktivitesi</h2>
            <div className="space-y-2">
              {walletEvents.map((event) => (
                <div
                  key={`${event.txHash}-${event.blockNumber}`}
                  className="flex items-center justify-between rounded-lg border border-surface-border bg-surface-secondary px-4 py-3 text-sm"
                >
                  <div className="flex items-center gap-3">
                    {event.type === "ISSUED" ? (
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-400">
                        Verildi
                      </span>
                    ) : (
                      <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-400">
                        İptal Edildi
                      </span>
                    )}
                    <span className="text-xs text-text-muted">Blok {event.blockNumber}</span>
                  </div>
                  <a
                    href={`${EXPLORER_URL}/tx/${event.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-xs text-monad-cyan hover:text-monad-purple-light"
                  >
                    {event.txHash.slice(0, 10)}…{event.txHash.slice(-6)}
                  </a>
                </div>
              ))}
            </div>
            <p className="mt-2 text-right text-xs text-text-muted">
              <Link href="/activity" className="text-monad-cyan hover:text-monad-purple-light">
                Tüm aktiviteyi görüntüle →
              </Link>
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
