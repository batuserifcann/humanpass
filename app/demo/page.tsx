"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

const PROBLEM_CARDS = [
  ["Oylama manipülasyonu", "Botlar ve sahte cüzdanlar topluluk oylamalarını manipüle edebilir."],
  ["Ödül suistimali", "Gerçek kullanıcılar için ayrılan kampanyalar otomasyon sistemleri tarafından tüketilebilir."],
  ["Oyun ve topluluk spam’i", "AI agent’lar ve botlar oyunlara, sohbetlere ve etkinliklere sahte etkileşim ekleyebilir."],
  ["Güven kaybı", "Uygulamalar, kritik işlemleri yapan kişinin gerçekten insan olup olmadığını anlayamaz."],
] as const;

const MONAD_POINTS = [
  "Proof public ve doğrulanabilir şekilde Monad üzerinde tutulur.",
  "Consumer app’ler aynı proof’u bağımsız olarak kontrol edebilir.",
  "Uygulamalar challenge sisteminin detaylarını bilmek zorunda değildir.",
  "EVM uyumluluğu sayesinde Solidity ve mevcut Web3 araçlarıyla kolay entegre edilir.",
  "Kısa süreli proof modeli, kullanıcıyı kalıcı kimlik sistemlerine zorlamadan kritik işlemleri korur.",
] as const;

const DEMO_STEPS = [
  {
    id: "simulator",
    title: "Bot koruması",
    body: "Önce simulator bölümünde botların ve AI agent’ların vote veya reward claim gibi işlemleri yapmaya çalıştığını göstereceğiz. HumanPass proof olmadığı için bu işlemler engellenir.",
  },
  {
    id: "protected-action",
    title: "Korunan işlem denemesi",
    body: "Vote veya Rewards sayfasında verified olmayan bir cüzdanla işlem yapılmaya çalışılır. Uygulama aktif HumanPass proof olmadığı için işlemi bloklar.",
  },
  {
    id: "verify",
    title: "İnsan doğrulama",
    body: "Kullanıcı Verify sayfasına gider ve rastgele gelen insan etkileşimi challenge’larından birini tamamlar.",
  },
  {
    id: "signature",
    title: "EIP-712 imza",
    body: "Kullanıcı, challengeId, nonce, wallet, chainId ve contract adresine bağlı typed data mesajını imzalar. Bu imza eski challenge’ların tekrar kullanılmasını engeller.",
  },
  {
    id: "proof",
    title: "On-chain proof",
    body: "Backend verifier, challenge ve imzayı doğruladıktan sonra Monad üzerindeki HumanPass contract’ına kısa süreli proof yazar.",
  },
  {
    id: "status",
    title: "Proof kontrolü",
    body: "Status ve Activity sayfalarında proof’un aktif olduğu, ne zaman biteceği ve hangi transaction ile üretildiği gösterilir.",
  },
  {
    id: "consumer",
    title: "Korunan işlemin açılması",
    body: "Aynı kullanıcı artık Vote ve Rewards gibi örnek consumer app’lerde işlem yapabilir.",
  },
  {
    id: "developers",
    title: "Geliştirici entegrasyonu",
    body: "Developers sayfasında herhangi bir Monad uygulamasının HumanPass’i isHuman(address) veya TypeScript SDK ile nasıl entegre edebileceği gösterilir.",
  },
] as const;

const SECURITY_LAYERS = [
  ["Nonce ve challengeId", "Her verification isteği benzersiz challengeId ve nonce ile oluşturulur."],
  ["Expiry", "Challenge’lar kısa süre içinde geçerliliğini kaybeder."],
  ["Replay protection", "Başarıyla kullanılan challenge tekrar kullanılamaz."],
  ["EIP-712 signature", "Kullanıcı imzası wallet, challengeId, nonce, chainId ve contract adresine bağlanır."],
  ["On-chain proof", "Doğrulama sonucu Monad üzerindeki contract state’ine yazılır."],
  ["Public audit trail", "Proof üretimi contract event’leri üzerinden Activity sayfasında takip edilebilir."],
] as const;

const DEMO_LINKS = [
  ["/simulator", "Bot Simulator", "Botların ve AI agent’ların HumanPass olmadan kritik işlemlerden nasıl engellendiğini gösterir."],
  ["/verify", "Verify", "Kullanıcının HumanPass proof almak için tamamladığı doğrulama akışıdır."],
  ["/status", "Status", "Bir wallet’ın aktif proof durumunu, süresini ve transaction bilgisini gösterir."],
  ["/activity", "Activity", "Monad üzerindeki proof event’lerini ve transaction geçmişini gösterir."],
  ["/vote", "Vote Demo", "HumanPass ile korunan örnek oylama uygulamasıdır."],
  ["/rewards", "Rewards Demo", "Aynı HumanPass proof’u ile korunan örnek ödül claim akışıdır."],
  ["/developers", "Developers", "HumanPass’in başka uygulamalar tarafından nasıl entegre edilebileceğini gösterir."],
  ["/health", "Health Check", "Demo öncesi RPC, contract, verifier wallet ve network durumunu kontrol eder."],
] as const;

const TECH_FLOW = [
  "Kullanıcı",
  "Verify Challenge",
  "Nonce, Expiry ve Replay Protection",
  "EIP-712 Typed Signature",
  "Backend Verifier",
  "HumanPass Contract on Monad",
  "Consumer Apps: Vote, Rewards, Games, Events",
] as const;

const STEP_DURATION_MS = 12_000;
const TOTAL_DURATION_MS = STEP_DURATION_MS * DEMO_STEPS.length;

function TimerBar({ progress }: { progress: number }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-black/10">
      <div
        className="h-full rounded-full bg-text-primary transition-all duration-500"
        style={{ width: `${progress * 100}%` }}
      />
    </div>
  );
}

function SectionHeading({ eyebrow, title, body }: { eyebrow: string; title: string; body?: string }) {
  return (
    <div className="mb-6">
      <p className="mono-kicker">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-black tracking-tight text-text-primary sm:text-4xl">{title}</h2>
      {body && <p className="mt-3 max-w-3xl leading-7 text-text-secondary">{body}</p>}
    </div>
  );
}

export default function DemoPage() {
  const [guideActive, setGuideActive] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stepRefs = useRef<(HTMLElement | null)[]>([]);

  const stopGuide = useCallback(() => {
    setGuideActive(false);
    setActiveStep(0);
    setElapsed(0);
    if (intervalRef.current) clearInterval(intervalRef.current);
  }, []);

  const startGuide = useCallback(() => {
    setGuideActive(true);
    setActiveStep(0);
    setElapsed(0);
    const startTime = Date.now();

    intervalRef.current = setInterval(() => {
      const ms = Date.now() - startTime;
      const step = Math.min(Math.floor(ms / STEP_DURATION_MS), DEMO_STEPS.length - 1);
      setElapsed(ms);
      setActiveStep(step);
      stepRefs.current[step]?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (ms >= TOTAL_DURATION_MS) stopGuide();
    }, 250);
  }, [stopGuide]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const progress = Math.min(elapsed / TOTAL_DURATION_MS, 1);
  const remainingSeconds = Math.max(Math.ceil((TOTAL_DURATION_MS - elapsed) / 1000), 0);

  return (
    <main className="relative min-h-screen overflow-x-hidden px-6 py-10">
      <div className="mx-auto w-full max-w-7xl space-y-8">
        <section className="premium-panel grid gap-8 overflow-hidden p-7 lg:grid-cols-[0.95fr_1.05fr] lg:p-10">
          <div>
            <div className="eyebrow">Jüri sunum ekranı</div>
            <h1 className="mt-6 text-5xl font-black tracking-[-0.055em] text-text-primary sm:text-6xl">
              HumanPass Demo
            </h1>
            <h2 className="mt-3 text-2xl font-black tracking-tight text-text-primary">
              60 Saniyelik Demo
            </h2>
            <p className="mt-5 text-lg leading-8 text-text-secondary">
              AI agent’ların, botların ve sahte kullanıcıların internet üzerindeki etkileşimleri giderek daha belirsiz hale getirdiği bir döneme giriyoruz. HumanPass, uygulamaların kritik işlemlerden önce kullanıcının gerçekten insan olduğunu doğrulamasını sağlayan Monad tabanlı kısa süreli insanlık kanıtı sistemidir.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              {!guideActive ? (
                <button onClick={startGuide} className="btn-primary px-7 py-3 text-base">
                  Canlı demo akışını başlat
                </button>
              ) : (
                <button onClick={stopGuide} className="btn-secondary px-7 py-3 text-base">
                  Akışı durdur
                </button>
              )}
              <Link href="/verify" className="btn-secondary">Verify sayfasına git</Link>
            </div>

            {guideActive && (
              <div className="mt-7 space-y-2">
                <TimerBar progress={progress} />
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-text-muted">
                  {remainingSeconds}s kaldı / Adım {activeStep + 1}/{DEMO_STEPS.length}
                </p>
              </div>
            )}
          </div>

          <div className="rounded-[1.5rem] border border-black/10 bg-[#111111] p-6 text-white shadow-glow">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-white/45">Ana mesaj</p>
            <p className="mt-5 text-xl font-semibold leading-9 text-white/86">
              HumanPass bir kimlik sistemi değildir. Kullanıcının kim olduğunu kalıcı olarak kanıtlamaya çalışmaz. Bunun yerine, belirli bir anda belirli bir işlemi gerçekleştiren cüzdanın arkasında gerçek bir insan olduğuna dair kısa süreli ve doğrulanabilir bir proof üretir.
            </p>
          </div>
        </section>

        <section className="premium-panel p-7 lg:p-10">
          <SectionHeading
            eyebrow="Problem"
            title="Problem: İnternette insan ile yapay zekayı ayırmak zorlaşıyor"
            body="Yapay zeka agent’ları, botlar ve otomasyon sistemleri artık oyunlarda, oylamalarda, ödül kampanyalarında, sosyal platformlarda ve topluluk uygulamalarında gerçek kullanıcılar gibi davranabiliyor. Bu durum, consumer uygulamalar için yeni bir güven problemi oluşturuyor."
          />
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {PROBLEM_CARDS.map(([title, body]) => (
              <div key={title} className="card-base bg-card-shine">
                <h3 className="font-black text-text-primary">{title}</h3>
                <p className="mt-3 text-sm leading-6 text-text-secondary">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="premium-panel p-7 lg:p-10">
            <SectionHeading
              eyebrow="Çözüm"
              title="Çözüm: Kısa süreli HumanPass proof"
              body="HumanPass, kullanıcıya kısa bir insan etkileşimi challenge’ı sunar. Kullanıcı challenge’ı başarıyla tamamladıktan sonra EIP-712 typed signature imzalar. Backend verifier bu imzayı, challenge nonce’unu, süresini ve cüzdan adresini doğrular. Her şey doğruysa Monad üzerindeki HumanPass contract’ına kısa süreli bir proof yazar."
            />
            <div className="rounded-2xl border border-emerald-700/20 bg-emerald-50 p-5">
              <p className="font-bold text-emerald-800">Sonuç</p>
              <p className="mt-2 leading-7 text-text-secondary">
                Bu proof aktif olduğu sürece başka uygulamalar sadece isHuman(address) çağrısıyla kullanıcının aktif HumanPass sahibi olup olmadığını kontrol edebilir.
              </p>
            </div>
          </div>

          <div className="premium-panel p-7 lg:p-10">
            <SectionHeading
              eyebrow="Monad"
              title="Neden Monad?"
              body="HumanPass’in değeri, proof’un tek bir backend içinde kapalı kalmamasıdır. Proof Monad üzerinde tutulduğu için farklı uygulamalar tarafından okunabilir, doğrulanabilir ve yeniden kullanılabilir hale gelir."
            />
            <ul className="space-y-3">
              {MONAD_POINTS.map((point) => (
                <li key={point} className="rounded-2xl border border-black/10 bg-white/60 px-4 py-3 text-sm leading-6 text-text-secondary">
                  {point}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="premium-panel p-7 lg:p-10">
          <SectionHeading
            eyebrow="Canlı akış"
            title="Canlı Demo Akışı"
            body="Bu sayfa üzerinden HumanPass’in nasıl çalıştığını adım adım göstereceğiz."
          />
          <div className="grid gap-4 lg:grid-cols-2">
            {DEMO_STEPS.map((step, index) => {
              const isActive = guideActive && activeStep === index;
              return (
                <article
                  key={step.id}
                  ref={(el) => { stepRefs.current[index] = el; }}
                  className={`rounded-2xl border bg-white/70 p-5 transition-all duration-500 ${isActive ? "scale-[1.01] border-text-primary shadow-glow" : "border-surface-border"}`}
                >
                  <div className="flex gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-text-primary text-sm font-black text-white">
                      {String(index + 1).padStart(2, "0")}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-black text-text-primary">{step.title}</h3>
                        {isActive && <span className="rounded-full bg-black px-3 py-1 text-xs font-bold uppercase tracking-widest text-white">Aktif</span>}
                      </div>
                      <p className="mt-2 text-sm leading-6 text-text-secondary">{step.body}</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="premium-panel p-7 lg:p-10">
            <SectionHeading eyebrow="Teknik" title="Teknik Akış" />
            <div className="space-y-2">
              {TECH_FLOW.map((item, index) => (
                <div key={item}>
                  <div className="rounded-2xl border border-black/10 bg-white/70 px-4 py-3 text-center text-sm font-bold text-text-primary">
                    {item}
                  </div>
                  {index < TECH_FLOW.length - 1 && <div className="py-1 text-center text-text-muted">↓</div>}
                </div>
              ))}
            </div>
            <p className="mt-5 leading-7 text-text-secondary">
              HumanPass’te consumer app’ler challenge sisteminin tamamını tekrar kurmak zorunda değildir. Uygulama sadece Monad üzerindeki HumanPass contract’ını okuyarak cüzdanın aktif proof sahibi olup olmadığını kontrol eder.
            </p>
          </div>

          <div className="premium-panel p-7 lg:p-10">
            <SectionHeading eyebrow="Güvenlik" title="Teknik Güvenlik Katmanları" />
            <div className="grid gap-4 sm:grid-cols-2">
              {SECURITY_LAYERS.map(([title, body]) => (
                <div key={title} className="card-base bg-card-shine">
                  <h3 className="font-black text-text-primary">{title}</h3>
                  <p className="mt-3 text-sm leading-6 text-text-secondary">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="premium-panel p-7 lg:p-10">
          <SectionHeading eyebrow="Yönlendirme" title="Demo Butonları" />
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {DEMO_LINKS.map(([href, label, body]) => (
              <Link key={href} href={href} className="card-base bg-card-shine group min-h-40">
                <p className="font-black text-text-primary">{label}</p>
                <p className="mt-3 text-sm leading-6 text-text-secondary">{body}</p>
                <span className="mt-5 inline-flex text-sm font-bold text-text-primary group-hover:underline">
                  Aç
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="premium-panel bg-[#111111] p-7 text-white lg:p-10">
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-white/45">Son mesaj</p>
          <h2 className="mt-4 text-3xl font-black tracking-tight text-white">HumanPass’in ana fikri</h2>
          <p className="mt-4 max-w-4xl text-lg leading-8 text-white/72">
            HumanPass bir voting app değildir. Voting ve Rewards sadece örnek kullanım alanlarıdır. Asıl ürün, Monad üzerinde çalışan ve farklı consumer uygulamaların kritik işlemlerden önce gerçek insan kontrolü yapmasını sağlayan yeniden kullanılabilir bir proof-of-human session layer’dır.
          </p>
        </section>
      </div>
    </main>
  );
}
