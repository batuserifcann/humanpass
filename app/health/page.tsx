"use client";

import { useCallback, useEffect, useState } from "react";

import { WalletConnect } from "@/components/wallet-connect";
import { MONAD_CHAIN_ID, useMonadNetwork } from "@/hooks/use-monad-network";

type HealthResponse = {
  ok: boolean;
  app: { ready: boolean };
  blockchain: { ready: boolean; issues: string[] };
  chainId?: number;
  rpc: "ok" | "error" | "not_configured";
  contract: "ok" | "error" | "not_configured";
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

function StatusDot({ ok }: { ok: boolean | null }) {
  if (ok === null)
    return <span className="inline-block h-2.5 w-2.5 rounded-full bg-text-muted" />;
  return (
    <span
      className={`inline-block h-2.5 w-2.5 rounded-full ${ok ? "bg-emerald-400" : "bg-red-400"}`}
    />
  );
}

function Row({
  label,
  value,
  ok,
}: {
  label: string;
  value: string;
  ok?: boolean | null;
}) {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span className="flex items-center gap-2 text-text-muted">
        {ok !== undefined && <StatusDot ok={ok ?? null} />}
        {label}
      </span>
      <span
        className={`font-semibold ${ok === false ? "text-red-400" : ok === true ? "text-emerald-400" : "text-text-primary"}`}
      >
        {value}
      </span>
    </div>
  );
}

function statusLabel(s: "ok" | "error" | "not_configured") {
  return s === "ok" ? "Tamam" : s === "error" ? "Hata" : "Yapılandırılmadı";
}

function shortAddress(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

const ISSUE_LABELS: Record<string, string> = {
  CONTRACT_NOT_CONFIGURED: "Geçerli bir HumanPass sözleşme adresi ayarlanmalı.",
  VERIFIER_NOT_CONFIGURED: "Doğrulayıcı cüzdanın sunucu anahtarı ayarlanmalı.",
  WRONG_CHAIN: "RPC, Monad Testnet yerine başka bir zincire bağlı.",
  RPC_UNAVAILABLE: "RPC'ye erişilemiyor.",
  CONTRACT_UNAVAILABLE: "Sözleşme RPC üzerinden okunamadı.",
  VERIFIER_MISMATCH: "Sunucu cüzdanı sözleşmenin yetkili doğrulayıcısı değil.",
  PROOF_DURATION_UNSUPPORTED: "Sözleşmenin izin verdiği süre 600 saniyelik proof için yetersiz.",
  VERIFIER_INSUFFICIENT_FUNDS: "Doğrulayıcı cüzdana testnet MON eklenmeli.",
  VERIFIER_BALANCE_UNAVAILABLE: "Doğrulayıcı cüzdanın bakiyesi okunamadı.",
};

export default function HealthPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [fetchError, setFetchError] = useState(false);

  const fetchHealth = useCallback(async () => {
    setIsLoading(true);
    setFetchError(false);
    try {
      const res = await fetch("/api/health");
      if (!res.ok) throw new Error("Health request failed");
      const data = (await res.json()) as HealthResponse;
      setHealth(data);
      setCheckedAt(new Date());
    } catch {
      setFetchError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  const overallOk = health?.blockchain.ready ?? null;
  const { connectedChainId, isConnected, isCorrectNetwork } = useMonadNetwork();

  return (
    <main className="relative flex min-h-screen flex-col items-center overflow-x-hidden px-6 py-12">
      <div className="w-full max-w-2xl">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-text-primary">Sistem Sağlığı</h1>
            <p className="mt-1 text-text-secondary">
              Uygulama erişimi ve blockchain doğrulama hazırlığı ayrı kontrol edilir.
            </p>
          </div>
          <WalletConnect />
        </div>

        {/* Overall banner */}
        <div
          className={`mb-6 flex items-center gap-3 rounded-xl border px-5 py-4 ${
            isLoading
              ? "border-surface-border bg-surface-secondary"
              : overallOk === true
                ? "border-emerald-500/30 bg-emerald-500/10"
                : overallOk === false
                  ? "border-red-500/30 bg-red-500/10"
                  : "border-amber-500/30 bg-amber-500/10"
          }`}
        >
          {isLoading ? (
            <>
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-monad-purple border-t-transparent" aria-hidden="true" />
              <span className="text-text-secondary">Sistem sağlığı kontrol ediliyor…</span>
            </>
          ) : fetchError ? (
            <span className="font-semibold text-red-400">/api/health erişilemedi</span>
          ) : (
            <>
              <StatusDot ok={overallOk} />
              <span
                className={`font-bold ${overallOk ? "text-emerald-400" : "text-red-400"}`}
              >
                {overallOk ? "Blockchain doğrulaması hazır" : "Blockchain doğrulaması kullanılamıyor"}
              </span>
            </>
          )}
        </div>

        {health && (
          <div className="card-base bg-card-shine space-y-5">
            <Row label="Uygulama" value={health.app.ready ? "Çalışıyor" : "Hazır değil"} ok={health.app.ready} />
            <Row label="Blockchain doğrulaması" value={health.blockchain.ready ? "Hazır" : "Hazır değil"} ok={health.blockchain.ready} />
            {!health.blockchain.ready && (
              <div className="text-sm text-text-secondary">
                <p>Uygulamayı inceleyebilirsiniz. Proof üretimi için aşağıdaki sorunları giderin.</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {health.blockchain.issues.map(issue => <li key={issue}>{ISSUE_LABELS[issue] ?? "Blockchain hazırlık kontrolü tamamlanamadı."}</li>)}
                </ul>
              </div>
            )}
            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-text-muted">
                Ağ
              </h2>
              <Row
                label="RPC"
                value={statusLabel(health.rpc)}
                ok={health.rpc === "ok" ? true : health.rpc === "not_configured" ? null : false}
              />
              {health.chainId !== undefined && (
                <Row label="RPC zincir ID'si" value={String(health.chainId)} ok={health.chainId === MONAD_CHAIN_ID} />
              )}
              <Row label="Beklenen zincir ID" value={String(MONAD_CHAIN_ID)} />
              {isConnected && (
                <Row
                  label="Cüzdan zincir ID"
                  value={connectedChainId !== undefined ? String(connectedChainId) : "Unknown"}
                  ok={isCorrectNetwork}
                />
              )}
              {isConnected && (
                <Row
                  label="Doğru ağ"
                  value={isCorrectNetwork ? "Evet" : "Hayır — yanlış ağ"}
                  ok={isCorrectNetwork}
                />
              )}
            </section>

            <div className="border-t border-surface-border" />

            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-text-muted">
                Kontrat
              </h2>
              <Row
                label="HumanPass kontratı"
                value={statusLabel(health.contract)}
                ok={
                  health.contract === "ok"
                    ? true
                    : health.contract === "not_configured"
                      ? null
                      : false
                }
              />
              <Row
                label="Kontrat adresi ayarlandı"
                value={health.config.contractConfigured ? "Evet" : "Hayır"}
                ok={health.config.contractConfigured}
              />
              <Row
                label="Dağıtım bloğu ayarlandı"
                value={health.config.deployBlockConfigured ? "Evet" : "Hayır"}
                ok={health.config.deployBlockConfigured ?? null}
              />
            </section>

            <div className="border-t border-surface-border" />

            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-text-muted">
                Doğrulayıcı Cüzdan
              </h2>
              {health.verifier.error && (
                <p className="text-sm text-red-400">{health.verifier.error}</p>
              )}
              {health.verifier.address && (
                <Row label="Adres" value={shortAddress(health.verifier.address)} />
              )}
              {health.verifier.balanceMON !== undefined && (
                <Row
                  label="Bakiye"
                  value={`${health.verifier.balanceMON} MON`}
                  ok={health.verifier.hasGas}
                />
              )}
              <Row
                label="Gas var"
                value={health.verifier.hasGas ? "Evet" : "Hayır (doldurma gerekli)"}
                ok={health.verifier.hasGas}
              />
            </section>
          </div>
        )}

        <div className="mt-6 flex items-center justify-between text-xs text-text-muted">
          {checkedAt && <span>Son kontrol: {checkedAt.toLocaleTimeString()}</span>}
          <button
            onClick={fetchHealth}
            disabled={isLoading}
            className="ml-auto rounded-lg border border-surface-border bg-surface-secondary px-3 py-1.5 font-semibold transition-colors hover:border-monad-purple hover:text-monad-purple-light disabled:opacity-50"
          >
            {isLoading ? "Kontrol Ediliyor…" : "Yenile"}
          </button>
        </div>
      </div>
    </main>
  );
}
