import Link from "next/link";

const CONTRACT_ADDRESS =
  process.env.NEXT_PUBLIC_HUMANPASS_CONTRACT_ADDRESS ?? "0x<HumanPass Contract>";

const SDK_QUICKSTART = `import { requireHuman } from "@/lib/humanpass-sdk";

const result = await requireHuman(userAddress);

if (!result.ok) {
  redirect("/verify"); // reason: HUMANPASS_REQUIRED | PROOF_EXPIRED | INVALID_ADDRESS
}

allowProtectedAction(); // result.status has full proof details`;

const SDK_STATUS = `import { getHumanPassStatus } from "@/lib/humanpass-sdk";

// Full status object — read once, use everywhere
const status = await getHumanPassStatus(address);
// { 
//   address: "0x...",
//   isHuman: true,
//   humanUntil: 1747000000,     // Unix timestamp seconds
//   expiresInSeconds: 3547,
//   contractAddress: "0x...",
//   chainId: 10143
// }`;

const REWARD_SNIPPET = `import { requireHuman } from "@/lib/humanpass-sdk";

const result = await requireHuman(wallet);

if (!result.ok) {
  throw new Error("HumanPass required");
}

claimReward();`;

const REACT_HOOK = `import { useReadContract } from "wagmi";
import { humanPassAbi } from "@/lib/contracts/HumanPass.abi";

const CONTRACT = process.env.NEXT_PUBLIC_HUMANPASS_CONTRACT_ADDRESS;

export function ProtectedPage({ address }) {
  const { data: isHuman } = useReadContract({
    address: CONTRACT,
    abi: humanPassAbi,
    functionName: "isHuman",
    args: [address],
  });

  if (!isHuman) return <RedirectToVerify />;
  return <YourProtectedContent />;
}`;

const SOLIDITY_SNIPPET = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

// Minimal interface — copy this or import IHumanPass.sol from the repo
interface IHumanPass {
    function isHuman(address user) external view returns (bool);
    function getHumanUntil(address user) external view returns (uint256);
}

contract MyApp {
    IHumanPass public humanPass;

    constructor(address humanPassAddress) {
        humanPass = IHumanPass(humanPassAddress);
    }

    modifier onlyHuman() {
        require(humanPass.isHuman(msg.sender), "HumanPass required");
        _;
    }

    function vote(uint8 option) external onlyHuman {
        // Only verified humans reach this line
    }

    function claimReward() external onlyHuman {
        // Bots cannot call this
    }
}`;

const VIEM_SNIPPET = `import { createPublicClient, http } from "viem";
import { monadTestnet } from "viem/chains";

const HUMANPASS = "${CONTRACT_ADDRESS}";
const ABI = [
  { name: "isHuman", type: "function", stateMutability: "view",
    inputs: [{ name: "wallet", type: "address" }],
    outputs: [{ name: "", type: "bool" }] },
] as const;

const client = createPublicClient({
  chain: monadTestnet,
  transport: http(),
});

export async function checkHuman(address: string): Promise<boolean> {
  return client.readContract({
    address: HUMANPASS,
    abi: ABI,
    functionName: "isHuman",
    args: [address as \`0x\${string}\`],
  });
}`;

const EIP712_SNIPPET = `// HumanPass uses EIP-712 typed data — users see exactly what they sign
import { useSignTypedData } from "wagmi";

const DOMAIN = {
  name: "HumanPass",
  version: "1",
  chainId: 10143, // Monad Testnet
  verifyingContract: "${CONTRACT_ADDRESS}",
};

const TYPES = {
  HumanPassVerification: [
    { name: "wallet",      type: "address" },
    { name: "challengeId", type: "string"  },
    { name: "nonce",       type: "string"  },
    { name: "issuedAt",    type: "uint256" },
    { name: "expiresAt",   type: "uint256" },
    { name: "purpose",     type: "string"  },
  ],
};

const { signTypedDataAsync } = useSignTypedData();

const signature = await signTypedDataAsync({
  domain: DOMAIN,
  types: TYPES,
  primaryType: "HumanPassVerification",
  message: {
    wallet: address,
    challengeId: challenge.challengeId,
    nonce: challenge.nonce,
    issuedAt: BigInt(challenge.issuedAt),
    expiresAt: BigInt(challenge.expiresAt),
    purpose: "Request HumanPass proof",
  },
});`;

function CodeBlock({ code }: { code: string }) {
  return (
    <pre className="overflow-x-auto rounded-lg border border-surface-border bg-surface-secondary p-4 text-xs leading-relaxed text-text-primary">
      <code>{code}</code>
    </pre>
  );
}

export default function DevelopersPage() {
  return (
    <main className="relative flex min-h-screen flex-col items-center overflow-x-hidden px-6 py-12">
      <div className="w-full max-w-4xl">
        {/* Header */}
        <div className="mb-10">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-monad-cyan/30 bg-monad-cyan/10 px-3 py-1 text-xs font-semibold text-monad-cyan">
            GELİŞTİRİCİ DÖKÜMANTASYONU
          </div>
          <h1 className="text-3xl font-bold text-text-primary">HumanPass&apos;i Herhangi Bir Monad Uygulamasına Entegre Edin</h1>
          <p className="mt-2 max-w-2xl text-text-secondary">
            HumanPass, tekrar kullanılabilir bir insan kanıtı oturum katmanıdır. Monad üzerindeki herhangi bir
            tüketici uygulaması, hassas eylemleri bir HumanPass kontrolünün arkasına alabilir — tek bir fonksiyon
            çağrısı, herhangi bir kontrat, herhangi bir arayüz. Kullanıcılar bir kez doğrular. Entegre edilen her
            uygulama bundan faydalanır. Tüketici uygulamaları hiçbir zaman meydan okumalarla veya imzalarla
            etkileşime girmez — sadece zincir üzerindeki kanıt durumunu okurlar.
          </p>
        </div>

        {/* Architecture */}
        <section className="mb-10">
          <h2 className="mb-4 text-xl font-bold text-text-primary">Nasıl Çalışır</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { step: "1", title: "Kullanıcı Doğrular", body: "HumanPass üzerinde bir insan meydan okuması tamamlar. Monad üzerindeki cüzdanına zincir üzerinde bir kanıt verilir." },
              { step: "2", title: "Uygulamanız Kontrol Eder", body: "Kontratınız veya arayüzünüz isHuman(address) çağrısı yapar. Tek bir okuma. HumanPass&apos;e backend çağrısı yok." },
              { step: "3", title: "Eylem Kilitlenir", body: "Doğrulanmış insanlar ilerler. Botlar ve doğrulanmamış cüzdanlar otomatik olarak engellenir." },
            ].map((item) => (
              <div key={item.step} className="card-base bg-card-shine">
                <span className="mb-3 block text-3xl font-bold text-monad-cyan">{item.step}</span>
                <h3 className="mb-1 font-bold text-text-primary">{item.title}</h3>
                <p className="text-sm text-text-secondary">{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Quickstart */}
        <section className="mb-10">
          <h2 className="mb-3 text-xl font-bold text-text-primary">Hızlı Başlangıç</h2>
          <p className="mb-4 text-sm text-text-secondary">
            Herhangi bir eylemi <code className="text-monad-cyan">requireHuman</code> ile kilitleyin. Hiçbir zaman hata fırlatmaz — tip güvenli bir sonuç döner.
          </p>
          <CodeBlock code={SDK_QUICKSTART} />
          <p className="mt-4 mb-2 text-sm text-text-secondary">
            Ödül talep örneği — aynı kontrol kahve kuponlarını, etkinlik avantajlarını ve çekilişleri korur:
          </p>
          <CodeBlock code={REWARD_SNIPPET} />
          <p className="mt-4 mb-2 text-sm text-text-secondary">
            Veya tam durum nesnesini okuyun:
          </p>
          <CodeBlock code={SDK_STATUS} />
        </section>

        {/* Contract info */}
        <section className="mb-10 rounded-xl border border-surface-border bg-surface-secondary p-6">
          <h2 className="mb-4 text-lg font-bold text-text-primary">Kontrat Bilgisi</h2>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="text-text-muted">Ağ</span>
              <span className="font-semibold text-text-primary">Monad Testnet (Chain ID: 10143)</span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="shrink-0 text-text-muted">Kontrat</span>
              <span className="break-all font-mono text-monad-cyan">{CONTRACT_ADDRESS}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-text-muted">Anahtar fonksiyon</span>
              <code className="rounded bg-surface-card px-2 py-0.5 text-xs text-monad-purple-light">
                isHuman(address) → bool
              </code>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-text-muted">Kanıt süresi</span>
              <span className="text-text-primary">Doğrulama başına 10 dakika (MVP)</span>
            </div>
          </div>
        </section>

        {/* Code examples */}
        <section className="mb-10 space-y-8">
          <h2 className="text-xl font-bold text-text-primary">Kod Örnekleri</h2>

          <div>
            <h3 className="mb-2 font-semibold text-text-primary">React / wagmi — canlı okuma</h3>
            <p className="mb-3 text-sm text-text-secondary">
              İstemci bileşenlerinde reaktif kanıt durumu için <code className="text-monad-cyan">useReadContract</code> kullanın.
            </p>
            <CodeBlock code={REACT_HOOK} />
          </div>

          <div>
            <h3 className="mb-2 font-semibold text-text-primary">Solidity — IHumanPass ile entegrasyon</h3>
            <p className="mb-3 text-sm text-text-secondary">
              Arayüzü kopyalayın veya repodan{" "}
              <code className="text-monad-cyan">IHumanPass.sol</code> dosyasını içe aktarın. Kurucunuzda
              dağıtılmış HumanPass adresini geçirin. Botlar fonksiyonlarınızı çağırdığında anında geri döner.
            </p>
            <CodeBlock code={SOLIDITY_SNIPPET} />
          </div>

          <div>
            <h3 className="mb-2 font-semibold text-text-primary">TypeScript / viem — ham okuma</h3>
            <p className="mb-3 text-sm text-text-secondary">
              Backend API rotası, sunucu eylemi veya ara yazılımda işleme başlamadan önce doğrulama için kullanın.
            </p>
            <CodeBlock code={VIEM_SNIPPET} />
          </div>
        </section>

        {/* EIP-712 signature section */}
        <section className="mb-10">
          <h2 className="mb-3 text-xl font-bold text-text-primary">EIP-712 Tip İmzalar</h2>
          <p className="mb-4 text-sm text-text-secondary">
            HumanPass, EIP-712 tip veri imzaları kullanır; böylece kullanıcılar tam olarak neyi imzaladıklarını bilirler
            ve backend her kanıt isteğini belirli bir cüzdana, meydan okumaya, nonce&apos;a, zincire ve kontrata bağlayabilir.
            Düz mesaj imzalama reddedilir.
          </p>
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            {[
              { label: "Cüzdan bağlama", body: "İmza bağlı cüzdan adresine bağlıdır. Farklı bir anahtardan gelen imza reddedilir." },
              { label: "Meydan okuma bağlama", body: "İmzalanan challengeId ve nonce, çapraz meydan okuma veya tekrar oynatılmış imzaları önler." },
              { label: "Zincir bağlama", body: "Domain chainId Monad Testnet&apos;tir. Diğer zincirlerden gelen imzalar geçersizdir." },
              { label: "Kontrat bağlama", body: "Domain verifyingContract HumanPass kontrat adresidir. Çapraz kontrat tekrar oynatması engellenir." },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-surface-border bg-surface-secondary p-4">
                <p className="mb-1 text-xs font-semibold text-monad-cyan">{item.label}</p>
                <p className="text-xs text-text-secondary">{item.body}</p>
              </div>
            ))}
          </div>
          <CodeBlock code={EIP712_SNIPPET} />
        </section>

        {/* Use cases */}
        <section className="mb-10 rounded-xl border border-surface-border bg-surface-secondary p-6">
          <h2 className="mb-3 font-bold text-text-primary">Tek Katman, Her Uygulama</h2>
          <ul className="space-y-2 text-sm text-text-secondary">
            {[
              "Yönetişim — gerçek kullanıcılar tekliflere oy verir, sybil manipülasyonu yok",
              "Oyun — botsuz liderlik tabloları ve eşleştirme",
              "Airdrop — adil token dağılımı, çiftçi bot yok",
              "Ödüller ve çekilişler — otomatik kahve kuponu, etkinlik avantajı veya ödül boşaltma yok",
              "Etkinlik avantajları — atıştırma geçişleri, rozet erişimi ve katılımcı-özel dağıtımlar",
              "Sohbet ve forumlar — AI spamini protokol katmanında ortadan kaldırın",
              "Etkinlikler ve biletler — bir kanıt, bir insan, bir giriş",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-0.5 text-monad-cyan">→</span>
                {item}
              </li>
            ))}
          </ul>
        </section>

        {/* Event-based auditability */}
        <section className="mb-10 rounded-xl border border-surface-border bg-surface-secondary p-6">
          <h2 className="mb-3 text-xl font-bold text-text-primary">Olay Tabanlı Denetlenebilirlik</h2>
          <p className="mb-4 text-sm text-text-secondary">
            Her kanıt verme ve iptal etme işlemi zincir üzerinde bir olay yayar. Uygulamalar{" "}
            <code className="text-monad-cyan">isHuman(address)</code> ile mevcut durumu kontrol edebilir veya{" "}
            <code className="text-monad-cyan">HumanProofIssued</code> olay kayıtlarını tam geçmiş için okuyabilir.
            Kanıt katmanı şeffaf ve birleştirilebilirdir — herhangi bir arayüze güven gerektirmez.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              {
                label: "Mevcut durum",
                body: "isHuman(address) → bool. Tek okuma, herhangi kontrat, herhangi arayüz. HumanPass&apos;e backend çağrısı yok.",
              },
              {
                label: "Geçmiş denetimi",
                body: "Kontrat kayıtlarından HumanProofIssued/HumanProofRevoked olaylarını okuyarak panolar oluşturun veya geçmiş doğrulamayı kanıtlayın.",
              },
              {
                label: "Birleştirilebilirlik",
                body: "Olaylar kanıt katmanını açık hale getirir: cüzdanlar, keşifçiler ve diğer protokoller kanıt geçmişini bağımsız olarak indeksleyebilir ve görüntüleyebilir.",
              },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-surface-border bg-surface-secondary p-4">
                <p className="mb-1 text-xs font-semibold text-monad-cyan">{item.label}</p>
                <p className="text-xs text-text-secondary">{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Network note */}
        <div className="mb-10 rounded-lg border border-surface-border bg-surface-secondary px-5 py-4 text-sm text-text-secondary">
          <p className="font-semibold text-monad-cyan mb-1">Monad Testnet — Chain ID 10143</p>
          <p>
            HumanPass&apos;i entegre eden uygulamalar, kanıt imzaları istemeden veya korunmuş eylemleri çağırmadan önce
            Monad Testnet zincir ID 10143&apos;u kontrol etmelidir. Kullanıcı yanlış ağdaysa, devam etmeden önce ağ değiştirmesi
            için uyarılmalıdır. wagmi&apos;nin{" "}
            <code className="text-monad-cyan">useSwitchChain</code> kullanın veya zincir ID 10143 ile{" "}
            <code className="text-monad-cyan">wallet_addEthereumChain</code> çağrısı yapın.
          </p>
        </div>

        <div className="mb-10 rounded-lg border border-surface-border bg-surface-secondary px-5 py-4 text-sm text-text-secondary">
          <p className="font-semibold text-emerald-400 mb-1">Tekrar kullanılabilir tüketici koruması</p>
          <p>
            HumanPass, ödülleri, çekilişleri, etkinlik avantajlarını, oyunları, oyları ve diğer hassas tüketici
            eylemlerini koruyabilir. Oylama ve kahve kuponu demosu aynı zincir üzerindeki kanıtı okur.
          </p>
        </div>

        {/* Positioning note */}
        <div className="mb-10 rounded-lg border border-surface-border bg-surface-secondary px-5 py-4 text-xs text-text-muted">
          <p className="font-semibold text-text-secondary mb-1">MVP notu</p>
            <p>HumanPass, global bir kimlik sistemi veya kusursuz bot tespiti değildir. Meydan okumalar, demo kalitesinde insan sinyalleridir — bar önemli ölçüde yükseltir ancak üretim güvenliği sertifikaları değildir. Temel değer, Monad üzerinde verilen kısa ömürlü zincir üzeri kanıttır. Gelecek çalışmalar arasında daha güçlü meydan okumalar, kanıt yenileme ve çapraz uygulama kanıt paylaşım standartları bulunmaktadır.</p>
        </div>

        {/* CTAs */}
        <div className="flex flex-wrap gap-3">
          <Link href="/verify" className="btn-primary">HumanPass&apos;inizi Alın</Link>
          <Link href="/simulator" className="btn-secondary">Bot Simülatörünü Görün</Link>
          <Link href="/vote" className="btn-secondary">Oy Demo</Link>
          <Link href="/rewards" className="btn-secondary">Ödül Demo</Link>
          <Link href="/demo" className="btn-secondary">60 Saniyelik Demo</Link>
        </div>
      </div>
    </main>
  );
}
