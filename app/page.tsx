import Link from "next/link";
import { WalletConnect } from "@/components/wallet-connect";

const STEPS = [
  ["01", "Kanıt al", "Cüzdan bağlanır, kısa insan-sinyali görevi tamamlanır."],
  ["02", "Zincire yaz", "Monad üzerinde kısa ömürlü HumanPass kanıtı yayınlanır."],
  ["03", "Her yerde kullan", "Oylama ve ödül akışları aynı kanıtı okur."],
] as const;

const DEMO_POINTS = [
  "Bot isteği HumanPass yoksa kapıda durur.",
  "İnsan bir kez doğrulanır; hassas işlemler açılır.",
  "Geliştirici tek kontrol ile entegre eder.",
] as const;

const USE_CASES = ["Oylama", "Ödül", "Raffle", "Etkinlik", "Oyun", "Governance"] as const;

export default function Home() {
  return (
    <main className="relative min-h-screen overflow-hidden">
      <section className="mx-auto grid min-h-[calc(100vh-65px)] w-full max-w-7xl items-center gap-12 px-6 py-16 lg:grid-cols-[1.08fr_0.92fr] lg:py-20">
        <div className="space-y-8">
          <div className="eyebrow">HumanPass on Monad</div>
          <div className="space-y-5">
            <h1 className="max-w-4xl text-5xl font-black tracking-[-0.055em] text-text-primary sm:text-6xl lg:text-7xl">
              AI ajanları interneti istila ediyor.
            </h1>
            <p className="max-w-2xl text-lg leading-8 text-text-secondary sm:text-xl">
              HumanPass, tüketici uygulamalarında hassas işlemleri kısa ömürlü on-chain insan kanıtı ile korur. Kimlik veritabanı yok. Biyometri yok. Tek proof, birden çok demo.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href="/demo" className="btn-primary px-7 py-3 text-base">
              Demo&apos;yu Başlat
            </Link>
            <Link href="/verify" className="btn-secondary px-7 py-3 text-base">
              Doğrulamaya Git
            </Link>
            <WalletConnect />
          </div>

          <div className="grid gap-3 pt-4 sm:grid-cols-3">
            {STEPS.map(([number, title, body]) => (
              <div key={number} className="rounded-2xl border border-black/10 bg-white/60 p-4 backdrop-blur">
                <p className="mono-kicker">{number}</p>
                <h2 className="mt-3 font-bold text-text-primary">{title}</h2>
                <p className="mt-1 text-sm leading-6 text-text-secondary">{body}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="premium-panel relative overflow-hidden p-4 sm:p-6">
          <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full bg-surface-secondary blur-3xl" />
          <div className="relative rounded-[1.5rem] border border-black/10 bg-[#111111] p-5 text-white shadow-glow">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.24em] text-white/50">2 minute demo</p>
                <h2 className="mt-2 text-2xl font-black tracking-tight">Proof gateway</h2>
              </div>
              <span className="rounded-full border border-white/15 px-3 py-1 text-xs font-semibold text-white/70">Live</span>
            </div>

            <div className="mt-6 space-y-3">
              {DEMO_POINTS.map((point, index) => (
                <div key={point} className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
                  <div className="flex items-start gap-3">
                    <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-black text-black">
                      {index + 1}
                    </span>
                    <p className="text-sm leading-6 text-white/78">{point}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 rounded-2xl bg-white p-4 text-text-primary">
              <div className="flex items-center justify-between">
                <div>
                  <p className="mono-kicker">Status</p>
                  <p className="mt-1 text-lg font-black">Verified human</p>
                </div>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">Active proof</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-surface-secondary p-3">
                  <p className="text-text-muted">Network</p>
                  <p className="font-bold">Monad Testnet</p>
                </div>
                <div className="rounded-xl bg-surface-secondary p-3">
                  <p className="text-text-muted">Unlocks</p>
                  <p className="font-bold">Vote + Reward</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-6 pb-20">
        <div className="grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="premium-panel p-8">
            <p className="mono-kicker">Presentation focus</p>
            <h2 className="mt-4 text-3xl font-black tracking-tight text-text-primary">2 dakikada üç ekran yeterli.</h2>
            <p className="mt-4 leading-7 text-text-secondary">
              Demo yolu artık sade: rehberli demo, doğrulama, ardından oylama veya ödül. Humans, health ve aktivite gibi jüri için ikincil ekranlar ana navigasyondan çıkarıldı.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/demo" className="btn-primary">60 saniyelik akış</Link>
              <Link href="/vote" className="btn-secondary">Oylama demosu</Link>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {USE_CASES.map((item) => (
              <div key={item} className="card-base bg-card-shine min-h-32">
                <p className="mono-kicker">Protected</p>
                <h3 className="mt-5 text-xl font-black text-text-primary">{item}</h3>
                <p className="mt-2 text-sm leading-6 text-text-secondary">Aynı kısa ömürlü proof ile kapı kontrolü.</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-black/10 px-6 py-8 text-center text-sm text-text-muted">
        HumanPass - Monad üzerinde kısa ömürlü insan kanıtı katmanı
      </footer>
    </main>
  );
}
