# HumanPass — ekip geliştirme planı

Güncel teknik durum ve açık kabul koşulları [ayrı tabloda](arastirma-durumu.md) izlenir. Aşağıdaki takvim başlangıç planıdır.

**Dönem:** 17 Kasım 2026–7 Ocak 2027 · **Ekip:** Can, Üye 2, Üye 3, Üye 4.

Bu belge yalnızca inceleme ve plandır. Aşağıdaki geliştirme görevleri henüz başlatılmamıştır. Plan hazırlanırken uygulama kodu, sözleşmeler, CODEOWNERS ve GitHub ayarları değiştirilmedi. Saatler ve veri adetleri planlama varsayımıdır; deney sonucu veya verilmiş müsaitlik taahhüdü değildir.

## 1. Mevcut durum ve hedefle arasındaki fark

### İncelenen başlangıç

İnceleme tabanı yerel `main` üzerindeki `c93c0fedaecee62a7320d0b6565de875b1adcdaf` commit'idir. Hazırlık commit'i `f8cc8ca`, bunun atasıdır; son commit yalnız `.github/CODEOWNERS` ekliyor. Yerel `origin/main` referansı aynı commit'te; uzak sunucu yeniden sorgulanmadı. Başlangıç çalışma ağacı temizdi.

- Fiziksel bir `AGENTS.md` bulunmadı; görevde verilen Lazyweb/UI talimatı uygulandı. `README.md`, `docs/mevcut-durum.md`, uygulama/API kodları, sözleşmeler, testler ve `.github/` incelendi.
- `.github/CODEOWNERS` içeriği `* @batuserifcann`. Bunun Can'a ait hesap olduğu varsayılıyor. `main` koruması ve Can onayı zorunluluğu kullanıcı tarafından verilen çalışma kuralıdır; dosyanın varlığı tek başına uzak koruma ayarlarını kanıtlamaz.
- `.github/workflows/` veya başka bir CI yapılandırması bulunmadı. CI kurulması yeni bir iş; tamamlanmış yerel kurulum düzeltmelerini tekrar yapmak yeni bir iş değildir.

| Durum | Kodda doğrulanan karşılığı | Bu plan bakımından anlamı |
| --- | --- | --- |
| Hazır başlangıç | Next.js 15 / React 19; `.nvmrc`, `package.json`, `.env.example`, `lib/env.ts`, `hardhat.config.ts`; anahtarsız açılış yolu, `start`, otomatik TypeChain üretimi | Node/env/build/cüzdan hazırlığını yeniden geliştirme görevi yapma; mevcut kontrolleri CI ve regresyona taşı. |
| Mevcut doğrulama demosu | `app/verify/page.tsx`, `app/api/challenge/{start,verify}/route.ts`, `components/challenges/`, `lib/eip712.ts` | Beş challenge türü, nonce/süre/deneme/imza kontrolleri var. Bunlar insan/otomasyon sınıflandırıcısı değildir. |
| Mevcut blockchain yolu | `contracts/HumanPass.sol`, `contracts/interfaces/IHumanPass.sol`, `contracts/examples/HumanProtectedAction.sol`, `lib/server/proof-receipt.ts` | Süreli cüzdan proof'u, rol ve receipt/işlem/olay eşleştirmesi mevcut; çalışır kaynak bileşenlerini koru. Gerçek testnet proof işlemi bu incelemede doğrulanmadı. |
| Hazırlık ayrı gösteriliyor | `app/api/health/route.ts`, `lib/server/health.ts`, `app/health/page.tsx` | `app.ready` ile `blockchain.ready` ayrımı tamamlanmış; yeniden yapılmayacak. |
| Demo tüketiciler | `app/vote/page.tsx`, `app/rewards/page.tsx`, ilgili API'ler ve bellek store'ları | Oylama imzası ve proof kontrolü var; kupon örnek ödül. Reward claim cüzdan sahipliği imzası istemiyor. Bunları üretim yetkilendirmesi olarak kullanma. |
| Sınırlı geçmiş | `lib/server/{challenge-store,proof-cache,vote-store,reward-store,rate-limiter}.ts`, `app/humans/page.tsx`, `lib/humanpass-events.ts` | Süreç belleği, restart/çoklu instance sınırları ve sınırlı log taraması var; araştırma verisi için kalıcı kayıt henüz yok. |
| Sunum simülasyonu | `app/simulator/page.tsx` içindeki `Math.random()` olayları | Gerçek saldırı, tespit sonucu, veri seti veya başarı ölçümü değildir. Ana deneyin veri kaynağı yapılmayacak. |
| İstemciye güvenen kamera | `components/challenges/camera-liveness-challenge.tsx` ve verify API'nin `camera_liveness` kolu | Sunucu kamera kanıtı doğrulamıyor. Kamera geçişi ground truth insan etiketi olamaz; gerçek kamera/donanım akışı yeniden denenmedi. |
| Eksik çekirdek | Davranış SDK'sı, güvenilir deney etiketleri, kalıcı veri, risk/kararsızlık motoru, işleme bağlı ek doğrulama ve karar paneli yok | Aşağıdaki yeni geliştirme kapsamı budur. |

### Bu incelemede çalıştırılan kontroller

| Kontrol | Bu turdaki sonuç / sınır |
| --- | --- |
| `npm run lint` | Başarılı, uyarı sınırı sıfır. |
| `npm run typecheck` | Başarılı; ön komut sözleşme derlemesini/TypeChain üretimini içeriyor. |
| `npm test` | 16 dosyada **164 test geçti**. API/SDK testlerinde RPC ve verifier mock'ları var; sayının kendisi tespit başarısı değildir. |
| `npm run test:contracts` | **16 test geçti**; Hardhat'ın geçici test ağı, gerçek Monad işlemi değil. |
| `node:sqlite` uygunluk denemesi | Node 22.20.0 üzerinde yalnız bellekte tablo açılabildi; API deneysel uyarısı verdi. Repoya store/şema uygulanmadı. |
| Build, üretim tarayıcısı ve E2E | Bu planlama turunda yeniden çalıştırılmadı. `docs/mevcut-durum.md` önceki hazırlıkta build, 42 demo E2E ve 28 anahtarsız E2E başarısı kaydediyor; bunlar güncel CI sonucu veya gerçek testnet doğrulaması diye sunulmaz. |

### Teslim edilecek çekirdek

Tek bir kontrollü web deney alanında şu zincir teslim edilir: **izinli oturum → tarayıcı ve sunucu sinyalleri → sürümlü özellikler → basit risk değerlendirmesi/belirsizlik → gerekirse işleme bağlı ek doğrulama → gerekçeli karar kaydı ve panel → yeniden üretilebilir deney raporu**.

- Ana öğrenme hedefi **insan–otomasyon** ayrımıdır. Scripted bot ve gerçek LLM karar döngüsüyle çalışan ajanlar ayrı köken etiketleriyle incelenir. Klasik bot–AI ajanı için kesin üçüncü sınıf yalnız yeterli bağımsız veri varsa araştırılır.
- En az kural tabanı ve lojistik regresyon karşılaştırılır; yalnız tarayıcı, yalnız sunucu ve birleşik sinyal deneyleri yapılır. Düşük performans da raporlanabilir bir sonuçtur; teslimin kabulü belirli bir doğruluk yüzdesine bağlanmaz.
- Tek bir zararsız laboratuvar işlemi ek doğrulama ile korunur. Panel karar, zaman, kanıt yeterliliği, gerekçe ve sürümleri gösterir. Tüm eski sayfaları yeni motora taşımak zorunlu değildir.
- Çekirdeğin çalışma yolu cüzdan, MON veya LLM API'sine bağımlı olmaz. Gerçek ajan verisi erişimi yoksa bu alt grubun ölçülemediği yazılır; scripted botlara AI etiketi verilmez.

**Süre kalırsa:** O01 kontrollü çok hesaplı koordinasyon, O02 sentetik LLM API veri toplama senaryosu, O03 veri yeterliyse üçüncü sınıf araştırması. En fazla biri, 21 Aralık'tan önce, çekirdek tamamlanmış ve kişi bazında serbest saat doğrulanmışsa açılır.

**Ertelenenler:** derin öğrenme/sekans modelleri, büyük ölçekli veri toplama, gerçek sitelere saldırı, CAPTCHA aşma yarışı, gerçek LLM servisi koruması, üretim SLA'sı, genel kimlik/Sybil çözümü, dağıtık veri/queue mimarisi, yeni blockchain protokolü/sözleşmesi, mainnet ve tüm demo tüketicilerinin yeniden yazılması.

### Blockchain kararı

Varsayılan: mevcut sözleşme, ABI, SDK, receipt kontrolleri, health ve testler **legacy proof demosu olarak korunur**; ana risk araştırmasının ön koşulu olmaz. Aynı cüzdan proof'u birden çok hesap/kişinin gerçekten insan olduğunu veya yeni web işleminin güvenliğini kanıtlamaz. Sözleşmede `operationId`, `challengeId`, nonce/istek hash'i bulunmadığından yeni işleme özel doğrulamayı on-chain proof ile eşitleme. P01'de ekip, raporda blockchain'i bağımsız gösterim olarak tutmayı veya gerekçeli bir opsiyon olarak tartışmayı kaydeder. Yeni deploy ve sözleşme değişikliği bu takvimin çekirdek işi değildir.

## 2. Dört kişilik sorumluluklar ve kapasite

Yetkinlik bilinmediği için aşağıdaki dağılım bir başlangıç varsayımıdır. İlk üç günde her kişi bir küçük dikey çıktı üzerinde yeterliliğini/müsaitliğini gösterir; eşleşmeler değişirse saat ve bağımlılıklar da güncellenir. Hiçbir kişinin tek başına bütün frontend'i veya bütün araştırmayı sahiplenmesi beklenmez.

| Kişi | Birincil sorumluluk ve somut teknik işi | Başkasının işini inceleme sorumluluğu | Kendi teknik inceleyicisi |
| --- | --- | --- | --- |
| Can | Risk API'si, belirsizlik politikası, korunan işlem kontrolü; pilot API güvenilirliği; veri toplama; koordinasyon ve CODEOWNER incelemesi | Üye 4'ün veri/ek doğrulama kodu; tüm diğer PR'ların zorunlu Can onayı | Üye 4; yedek Üye 3. Zorunlu onay mekanizması D0 kararıdır. |
| Üye 2 | Tarayıcı toplayıcısı, izin/katılımcı akışı, istemci özellikleri; panel ve ek doğrulama UX'i; veri toplama ve E2E | Üye 3'ün koşucu/etiketleri, Can'ın karar API'sinin kullanıcıya yansıması | Üye 3; panelde Üye 4. |
| Üye 3 | Script/ajan deney koşucuları; veri ayrımı, temel modeller ve ölçüm; kendi katılımcı grubu; raporun nicel kısmı | Üye 2'nin veri minimizasyonu/özellikleri; Üye 4'ün CI ve kör deney kayıtları | Üye 4; modelde Can. |
| Üye 4 | CI, sunucu kayıtları/SQLite, sunucu özellikleri, tek kullanımlık ek doğrulama kayıtları ve panel API'si; kör testler | Can'ın teknik PR'ları; Üye 3'ün veri/tekrar üretim kontrolleri; Üye 2'nin paneli | Can; CI'da Üye 3. |

**Saat hesabı:** H1–H6 kişi başı **16 saat/hafta**, H7 **12 saat**, H8 (5–7 Ocak, üç gün) **8 saat**. Her kişi toplam **116 saat**, ekip toplam **464 saat**. 1 Ocak'ta birleşme veya yeni teslim planlanmaz.

| Kapasite türü | Can | Diğer her üye | Ekip toplamı |
| --- | --- | --- | --- |
| Görev kartlarındaki üretim/deney/rapor emeği | 71 s | 79 s | 308 s |
| PR incelemesi + koordinasyon | 29 s | 21 s | 92 s |
| Öğrenme, hata ve gecikme payı | 16 s | 16 s | 64 s |
| Toplam | 116 s | 116 s | 464 s |

H1–H6 Can: 10 s görev + 4 s inceleme/koordinasyon + 2 s pay; diğerleri: 11 + 3 + 2. H7 Can: 7 + 3 + 2, diğerleri: 8 + 2 + 2. H8 Can: 4 + 2 + 2, diğerleri: 5 + 1 + 2. Kartlardaki saatlere kendi uygulama testi/dokümantasyonu dahildir; inceleyicinin saati 92 saatlik ayrı bütçededir. Ortak işlerin kişi payları ayrıca yazılmıştır; mükerrer toplanmaz. Opsiyonlar yeni kapasite yaratmaz ve gecikme payını önceden tüketme taahhüdü değildir.

## 3. Haftalık takvim, paralellik ve birleşme kapıları

Hücrelerde parantez içleri görev saatidir. Haftalık toplamlar yukarıdaki inceleme ve gecikme payıyla birlikte hesaplanır.

| Hafta | Can | Üye 2 | Üye 3 | Üye 4 | Entegrasyon / çıkış kapısı |
| --- | --- | --- | --- | --- | --- |
| **H1 · 17–23 Kasım** — herkes 16 s | P01(8), P14 sözleşme taslağı(2) | P03(8), P06(3) | P05(8), P10(3) | P02(6), P04(5) | 18 Kasım D0 onay yolu; 20 Kasım arayüz taslağı; 23 Kasım tek bir sentetik oturumun tarayıcı→kayıt yolunun birleşmesi. P03/P04/P05 aynı sözleşmeyle paralel. |
| **H2 · 24–30 Kasım** — herkes 16 s | P07A(10) | P03(6), P06(5) | P05(4), P07B(6), P10(1) | P04(9), P09(2) | 27 Kasım pilot provası; **30 Kasım G1 veri kullanılabilirliği kararı**. G1 öncesi öğrenilmiş model yok. |
| **H3 · 1–7 Aralık** — herkes 16 s | P08A(8), P13 arayüz/kural yolu(2) | P08B(8), P11(3) | P08C(8), P10(3) | P08D(8), P09(3) | G1 sonrası dört kişi paralel toplar. 4 Aralık ilk veri paketi; **7 Aralık G2 train/validation ve holdout manifest'i kilidi**. Henüz görülmemiş test otomasyonları H6'da çalıştırılır. |
| **H4 · 8–14 Aralık** — herkes 16 s | P13(8), P14(2) | P16A(8), P17(3) | P12(11) | P09(3), P15(5), P16B(3) | 11 Aralık risk cevabı + panel fixture'ı; 14 Aralık baseline/özellik entegrasyonu. Model P12, G2'yi bekler; panel/ek doğrulama sabit sözleşme fixture'ıyla paralel yürür. |
| **H5 · 15–21 Aralık** — herkes 16 s | P13(4), P14(4), P20(2) | P16A(4), P17(4), P18(3) | P19(11) | P15(5), P16B(4), P20(2) | 18 Aralık gerçek risk→ek doğrulama→işlem→panel provası. **21 Aralık G3 özellik, model/eşik ve özellik sürümü dondurma.** Opsiyon kapısı yalnız çekirdek geçmişse. |
| **H6 · 22–28 Aralık** — herkes 16 s | P21(8), P26(2) | P22(8), P25(3) | P24(11) | P23(8), P24(3) | **Yeni özellik yok.** Kör testler, hata düzeltme, ablation/sonuç analizi; 24 Aralık ara kontrol, **28 Aralık sonuç kilidi**. Test sonucu görülerek eşik yeniden ayarlanmaz. |
| **H7 · 29 Aralık–4 Ocak** — herkes 12 s | P21(4), P26(3) | P26(8) | P26(8) | P27(8) | Rapor, sınırlılıklar, demo paketi; 31 Aralık ve 4 Ocak prova. 1 Ocak boş bırakılır. Yalnız kritik düzeltmeler. |
| **H8 · 5–7 Ocak** — herkes 8 s | P26(2), P28(2) | P28(5) | P28(5) | P28(5) | 5 Ocak temiz makine teslim provası; 6 Ocak son dosyalar; **7 Ocak final teslim**. Yeni veri/model/özellik eklenmez. |

Kritik yol: **P01 → P03/P04/P05/P06 → P07/G1 → P08/P10/G2 → P12/P13/P19 → P20/G3 → P23/P24 → P26/P27/P28**. P14'ün erken sözleşmesi, P15'in ilk çalışan grant PR'ı ve P14'ün işlem kontrolü ayrı aşamalardır; aşağıdaki faz bağımlılıkları çevrim oluşturmaz. Panel ve ek doğrulama model eğitimini beklemeden sürümlü fixture'la geliştirilebilir; gerçek entegrasyon ve kabul P13/P15 olmadan tamamlanamaz.

### G1 — 30 Kasım pilot kararı

Hedef pilot: 8 izinli insan × 2 ziyaret × 3 görev = 48 görev örneği; 3 scripted tarif × 4 ziyaret × 3 görev = 36; erişim/bütçe varsa 2 gerçek ajan yapılandırması × 4 ziyaret × 3 görev = 24. Bunlar hedeflerdir, toplanmış veri değildir.

Geçiş koşulları: kaynak etiketi doğrulanabilen kayıtlar; şemaya uygun batch oranı ≥%95; oturum birleştirmesi/doğru sıra ≥%95; gerekli tarayıcı ve sunucu özelliklerinin bulunurluğu ≥%90; en az üç basit özellikte en az üç farklı sonlu değer ve her sinyal kaynağından en az bir kullanılabilir özellik; tekrar kayıt/replay ve izin geri çekme testlerinin geçmesi. Aynı oranlar her köken için ayrı kontrol edilir; başarısız kayıtlar sessizce atılıp kalite yükseltilmez. Bunlar kalite kabul hedefleridir, tespit doğruluğu değildir.

- **Geçerse:** ana veri toplama ve iki sınıflı baselinelar açılır.
- **Kısmen geçerse:** en çok iki gün gecikme payıyla hatalı toplayıcı düzeltilir; kararsız sinyal çekirdekten çıkarılır, sürüm değişimi kaydedilir. Model karmaşıklığı artırılmaz.
- **İnsan izni/veri yoksa:** yalnız sentetik teknik prova sürer. İnsan ayrımı/genellemesi sonucu iddia edilemez; kapsam ve teslim iddiası danışmanla yeniden onaylanır. AI erişimi olmaması tek başına insan–scripted bot çekirdeğini durdurmaz.

## 4. Veri, etiket, deney ve teknik sınırlar

### Ortak deney alanı ve asgari arayüz

Aşağıdakilerin tamamı **önerilen yeni bileşenlerdir**, mevcut özellikler değildir:

- Next.js içindeki `app/research/page.tsx`: aynı üç zararsız görev (sentetik katalogda arama, kişisel veri içermeyen form, örnek oy/işlem). İnsanlar ve bütün otomasyonlar aynı UI/API ve görev sürümünü kullanır. Yeni kullanıcı hesabı/cüzdan zorunluluğu yoktur.
- `lib/study/contracts.ts`: `studySessionId`, `operationId`, `schemaVersion`, artan `seq`, göreli olay zamanları ve yalnız izinli olay alanları. Sunucu kendi alım zamanını da yazar. Katılımcı, controller ve gerçek köken etiketi model girdisi olamaz.
- `app/api/research/events/route.ts`, `lib/server/study-store.ts`: tek Node süreci + yerel SQLite. `node:sqlite` mevcut Node'da bellek denemesiyle erişilebilir, fakat deneysel; P04'te dar adapter, sürüm sabitleme, transaction/restart testi ve kapasite sınırı gerekir. Serverless/çoklu instance veya yeni harici DB servisi çekirdek değildir. Ölçüm verisi `data/study.sqlite` altında **önerilen yeni, Git dışında veri dosyasıdır**.
- `research/` altındaki **önerilen yeni** Python değerlendirme araçları: ayrı sanal ortam, kilitli sürümler; scikit-learn ile train/validation işlemleri. İlk iş veri/split aracıdır; öğrenilmiş model kodu G1/G2 sonrasına konur. Mikroservis/uzak model sunucusu kurulmaz.
- `lib/risk/types.ts`, `app/api/research/assess/route.ts`: `assessmentId`, `operationId`, `state`, `automationScore` (yoksa `null`), `reasonCodes`, `featureVersion`, `modelVersion`, kanıt aralığı ve değerlendirme zamanı. Yeni protokolde zaman birimi açıkça milisaniyedir; legacy proof'un saniye/milisaniye alanları topluca değiştirilmez.

Karar durumları `low_risk`, `needs_verification`, `insufficient_evidence` olacaktır. Az/eksik sinyal, model bulunmaması veya uygun olmayan giriş `insufficient_evidence` üretir; sıfır risk/insan etiketi üretmez. Eşikler ve kararsızlık bandı validation'da seçilir. Model çıktısı kalibrasyon kanıtı olmadan kesin olasılık/güven beyanı sayılmaz; bu politika görülmemiş otomasyonu mutlaka yakalama garantisi değildir.

### Toplanacak sinyaller ve izin

- Tarayıcıda normalize hareket/scroll özetleri, odak/görünürlük değişimi, tıklama sırası, tuşlar arası süreler, tamamlama süresi. **Tuş/metin değeri, parola, serbest form içeriği, ekran görüntüsü, kamera/ses ve biyometrik şablon insan verisine alınmaz.** Kimlik/fingerprint üretimi yoktur.
- Sunucuda aynı çalışma oturumunun istek sayısı, zaman aralıkları, tekrar/başarısız istekler ve işlem sırası. Ham IP kalıcı araştırma verisine yazılmaz. UA/cihaz bilgisi gerekiyorsa kaba grup yalnız kalite/alt grup analizi içindir; varsayılan model girdisi değildir.
- Önerilen teknik üst sınırlar: pointer/scroll örneklemesi en çok 10 Hz, batch ≤64 KiB ve ziyaret toplamı ≤1 MiB. İstemci verisi güvenilir kimlik kanıtı değildir; allowlist, sıra/süre kontrolü ve sunucu sinyaliyle karşılaştırma gerekir. Karar anından sonraki cevap/challenge sonucu o kararın özelliğine karışmaz.
- P06'da danışman/üniversitenin izin gerekliliği yazılı netleşir. Gerekli onay olmadan insan pilotu başlamaz. Varsayılan katılım 18+ gönüllü, açık bilgilendirme, zorunluluk/ücret yok; erişilebilirlik ihtiyacı kaydedilecekse ayrıca isteğe bağlı ve ayrıştırılmış olur.
- Katılımcı kimliği ile rastgele katılımcı kodu eşlemesi Üye 2'de, araştırma verisinden ayrı tutulur. Aynı kişi iki ziyaretinde aynı araştırma kodunu kullanır; cookie silmek yeni kişi sayılmaz. İzin geri çekilmesi veriden ve ilgili yeniden üretim paketinden silme/sürüm yenileme işlemini tetikler.
- Gerçek veriler Git/GitHub/CI artifact'ına konmaz. CI ve halka açık demo yalnız sentetik fixture kullanır. Varsayılan silme tarihleri: ham kayıtlar **14 Ocak 2027**, takma kimlikli özellik/etiket dosyaları **7 Şubat 2027**; daha kısa kurum/izin koşulu varsa o uygulanır. Toplu sonuçlar ve sentetik örnekler raporda kalabilir. Bu tarihler izin metninde netleşmeden toplama yapılmaz.

### Köken etiketleri ve yanlılık kontrolü

| Köken | Etiketi doğrulayan kanıt | Etiket sayılmayacak şey |
| --- | --- | --- |
| İnsan | İzin kaydı + araştırmacının gözettiği manuel görev + sabit katılımcı kodu | Wallet, `isHuman`, challenge geçişi veya istemcinin `human=true` demesi |
| Scripted bot | Sürümlü controller kodu/hash'i, çalıştırma manifest'i, seed ve adım günlüğü; kararlar sabit/algoritmik | Bir LLM çağrısı yapmayan koşucuyu AI diye adlandırmak |
| AI ajanı | LLM'nin sonraki eylemi seçtiği kayıtlı karar–araç döngüsü; sağlayıcı/model/prompt/araç sürümü, kullanım ve hata kaydı | Önceden yazılmış script'e LLM etiketi eklemek; yalnız modelin cevap metni |
| Belirsiz/karma | Elle müdahale, etiketi doğrulanamayan veya karışık kontrol ayrı işaretlenir | Bu kayıtları zorla insan/AI sınıfına koymak veya hata oldukları için rapordan gizlemek |

Araştırmacı/harness manifest'i kökeni atar; açık events endpoint'i etiket seçtirmez. Aynı headed tarayıcı/cihaz dağılımı mümkün olduğunca bütün kökenlerde kullanılır; `navigator.webdriver`, controller adı, model adı, katılımcı ID'si, toplama günü/mutlak saat, ekip üyesi ve çalıştırma dosya yolu modele verilmez. Otomasyonların hepsinin headless, insanların hepsinin farklı browser'da olmasıyla kolay bir laboratuvar artefaktı öğrenilmemeli. Klavye ağırlıklı insan, yavaş ağ, sekme değiştirme ve eksik olay durumları da planlı olarak denenir.

Script ve AI ajanı aynı araçları ve benzer eylem politikalarını kullanırsa gözlenen davranışlar örtüşebilir. Köken etiketinin biliniyor olması, bu kökenin yalnız web sinyallerinden kesin ayırt edilebileceği anlamına gelmez; bu olasılık P19'un araştırma sorusudur.

### Veri hedefi ve ayrım

Bir **ziyaret** aynı browser oturumundaki üç görevi içerir; bir **görev örneği** bir korunacak işlem öncesi kanıt penceresidir. Yüzlerce DOM olayı bağımsız yüzlerce katılımcı değildir.

| Ana veri hedefi, pilot hariç | Train | Validation | Test / toplama zamanı |
| --- | --- | --- | --- |
| 40 yeni insan × 2 ayrı gün ziyareti × 3 görev = **240 görev örneği** | 24 kişi / 144 örnek | 8 kişi / 48 örnek | 8 kişi / 48 örnek; H3'te ayrılıp kör saklanır |
| 6 scripted controller ailesi × 12 ziyaret × 3 görev = **216 örnek** | 3 aile / 108 örnek | 1 aile / 36 örnek | 2 yeni aile / 72 örnek; H6'da çalıştırılır |
| Erişim varsa 3 gerçek ajan yapılandırması × 10 ziyaret × 3 görev = **90 örnek** | 1 yapılandırma / 30 örnek | 1 / 30 örnek | 1 görülmemiş yapılandırma / 30 örnek; H6'da çalıştırılır |

Bunlar küçük, kontrollü bir fizibilite çalışmasının hedefleridir; istatistiksel güç hesabıyla üretim sertifikasyonu değildir. İnsan hedefi yetişmezse **en az 24 kişi (14/5/5)** ile ancak danışmanın kabul ettiği ön çalışma raporu yapılır; belirsizlik ve geniş aralıklar açık yazılır. Bunun altı gerçek insan genellemesi iddiasını askıya alır. Eğitimde olmayan yalnız iki scripted aile veya tek ajan yapılandırması bütün görülmemiş otomasyon evrenini temsil etmez.

- Pilot katılımcıları nihai testte yer almaz; ana tabloda pilot hariç yeni kişiler sayılır. Pilot verisi yalnız geliştirme/train olarak ayrı işaretlenir.
- Bütün ziyaretler/görev pencereleri **katılımcı bazında** tek split'te kalır. Script/ajan için bütün seed ve jitter türevleri aynı **controller köken grubu** içinde tutulur. Prompt'un küçük varyasyonu bağımsız aile sayılmaz.
- `P10` sabit seed ve grup manifest'i üretir; kişi, session ve controller kesişimi sıfır olmalı. G2'de tutarlı SQLite snapshot'ı ve özellik tablosu hash ile sabitlenir; eğitim canlı değişen DB'yi okumaz. Öğrenilen imputasyon, ölçekleme, özellik seçimi ve model yalnız train'de fit edilir. Grup bazlı CV train içinde kalır. Bu ayrımın gerekçesi [scikit-learn veri sızıntısı rehberi](https://scikit-learn.org/stable/common_pitfalls.html) ve [GroupKFold](http://scikit-learn.org/stable/modules/generated/sklearn.model_selection.GroupKFold) ile uyumludur.
- Validation eşik/kararsızlık bandı ve sınırlı model seçimi içindir; test bu amaçla kullanılmaz. Eşik için ayrı veri kullanma gereği [resmî eşik rehberinde](https://scikit-learn.org/stable/modules/classification_threshold.html) açıklanır.
- Üye 4 kör test manifest'ini/verisini ayrı özel klasörde tutar. P12/P19 ve panel geliştirme yalnız train/validation/sentetik veriyi görür. 21 Aralık sürüm kilidinden sonra test açılır. Teste bakıldıktan sonra ayar değişirse bu açıkça yeni deney olarak işaretlenir; aynı test üzerinde tekrar tekrar seçilmiş sonuç final sonuç diye verilmez.

### Model, metrik, maliyet ve başarı tanımı

- Önce sabit, açıklanabilir kurallar; sonra imputasyon/ölçekleme + lojistik regresyon. En fazla küçük bir hiperparametre ızgarası train grup-CV'sinde. Karmaşık ağaç/sekans modeli bu veriyle zorunlu değildir. Modelin JSON ağırlık/ölçekleme/özellik sırası dışa aktarımıyla TypeScript inference'ı kullanılır; uzak Python servisi eklenmez.
- Offline Python–TypeScript skoru aynı fixture'larda mutlak fark ≤`1e-6` olmalı. Sayısal skorun sürümü ve kullanılan sinyaller kararla kaydedilir. Gerekçeler gözlenen özelliklerdir; nedensel açıklama veya kanıtlanmış fail etiketi değildir.
- Ana metrikler: insanlarda yanlış otomasyon alarmı/ek doğrulama oranı; otomasyon yakalama oranı; PR-AUC ve sınıf sayıları; belirsiz bırakma oranı ve coverage; ek doğrulama tamamlama/terk ve süre; p50/p95 ek gecikme. Tarayıcı-only, sunucu-only, birleşik; bilinen ve görülmemiş controller; browser/erişilebilirlik grupları ayrı gösterilir.
- Validation'da insan yanlış alarmı için **%5 çalışma hedefi** denenir; ulaşılmazsa gerçekleşen trade-off yazılır. Bu oran gerçekleşmiş sonuç veya teslim garantisi değildir. Görev düzeyi tahminler kişi/controller kümeleriyle bootstrap edilir; kişi düzeyinde en az bir yanlış alarm ayrıca binom güven aralığıyla raporlanır. Küçük insan test grubunda sıfır alarm bile düşük FPR garantisi değildir; bootstrap sıfır aralığıyla kesinlik iddia edilmez.
- Önerilen pilot performans sınırı: aynı makinede toplama kapalı/açık karşılaştırmasında p95 ek server değerlendirme süresi ≤100 ms; ölçüm donanımı/yükü yazılır. Bu bir canlı trafik kapasite iddiası değildir.
- LLM API toplam harcama tavanı **30 USD**: pilot ≤5, ana ajan koşuları ≤15, yedek/opsiyon ≤10. Bu fiyat tahmini değil izin verilecek bütçedir. P05 seçilen sağlayıcının güncel birim fiyatını/anahtar yetkisini başlangıçta kaydeder; bütçe yoksa AI kolu ertelenir.
- Ajan ziyareti başına en çok 30 araç adımı, 180 saniye ve 0.15 USD; tek eşzamanlı koşu. Token/kullanım ve gerçek maliyet her çağrıda kaydedilir; üst sınırdan önce kesilir, toplu otomatik retry yoktur. Limitte kesilen koşu başarısız/eksik olarak raporlanır; script ile doldurulmaz. Ajan sağlayıcısına yalnız sentetik görev içeriği gönderilir. Üçüncü kişilerin API/web sitelerine toplu istek atılmaz.

## 5. Görev kartları

**Okuma anahtarı:** “Mevcut” yollar incelemede bulundu. **Önerilen yeni dosya** olarak işaretlenenler henüz yoktur. Kartlardaki “inceleyen” teknik eş inceleyicidir; Can dışındaki yazarlar için ayrıca Can'ın CODEOWNER onayı gerekir. Can yazarlı PR'lar D0 çözülmeden merge edilemez. Her kartın üretim emeği §2/§3'teki saatlere dahildir.

### P01 — Deney sözleşmesi ve kapsam kararı

- **Sorumlu / inceleyen:** Can / Üye 4.
- **Amaç / çıktı:** tek görev alanı, veri/karar DTO v1, tehdit modeli, etiket kuralları ve blockchain'in bağımsız konumunu yazılı kilitlemek.
- **Repo:** mevcut `README.md`, `docs/mevcut-durum.md`, `lib/eip712.ts`, `contracts/HumanPass.sol`; **önerilen yeni dosyalar:** `docs/study-protocol.md`, `lib/study/contracts.ts`.
- **Ön koşul → bağımlı:** bu plan ve D0 → P03/P04/P05/P06/P10/P13/P14/P16A. DTO taslağı 20 Kasım'a kadar birleşir.
- **Efor / zaman:** 8 s Can, H1.
- **Kabul:** alan/etiket/zaman birimleri açık; hiçbir kimlik/etiket model girdisi değil; `insufficient_evidence` ve on-chain bağ sınırı tanımlı; dört kişi protokolü gözden geçirmiş.
- **Doğrulama:** örnek sentetik kayıt ve kararın dört kişi tarafından aynı yorumlanması; sözleşme fixture testi.
- **Hedef PR:** P01.1 protokol/karar kaydı, P01.2 yalnız ortak tipler ve fixture; boş gelecek servisleri yok.

### P02 — Mevcut kontrolleri CI'a taşıma

- **Sorumlu / inceleyen:** Üye 4 / Üye 3.
- **Amaç / çıktı:** mevcut hazırlık kontrollerini tekrar yazmadan PR üzerinde otomatik çalıştırmak.
- **Repo:** mevcut `package.json`, `vitest.config.ts`, `playwright.config.ts`, `.github/CODEOWNERS`; **önerilen yeni dosya:** `.github/workflows/ci.yml`.
- **Ön koşul → bağımlı:** mevcut test komutları ve D0 → bütün kod PR'ları/P20/P21.
- **Efor / zaman:** 6 s Üye 4, H1.
- **Kabul:** Node 22.20.0/npm 11.11.0, kilitli kurulum, lint/typecheck/unit/contract/build ve iki E2E modu; gerçek anahtar gerekmez. Aynı `.next`/portu paylaşan E2E modları aynı job'da ardışık veya ayrı izole job'larda çalışır; veri seti artifact'a çıkmaz.
- **Doğrulama:** bir doğru fixture ve kasıtlı hatalı test dalında beklenen CI sonucu; hata düzeltilmeden merge yok.
- **Hedef PR:** tek workflow ve gerekli küçük test çalıştırma notu. Branch protection/required-check ayarları bu PR'ın otomatik işi değildir; yetkili ekip kararına ayrı bırakılır.

### P03 — Ortak görev ekranı ve tarayıcı toplayıcısı

- **Sorumlu / inceleyen:** Üye 2 / Üye 3.
- **Amaç / çıktı:** insan ve koşucuların aynı görevleri yaptığı, izin sonrası çalışan küçük browser SDK'sı.
- **Repo:** mevcut `app/layout.tsx`, `app/vote/page.tsx`, `components/error-callout.tsx`; **önerilen yeni dosyalar:** `app/research/page.tsx`, `lib/study/browser-collector.ts`, `tests/e2e/research-collection.spec.ts`.
- **Ön koşul → bağımlı:** P01 DTO, P04.1 alım endpoint'i → P05/P07/P08/P11.
- **Efor / zaman:** 14 s Üye 2; H1 8, H2 6.
- **Kabul:** üç sentetik görev, başlat/durdur/izin geri çekme; sıra ve session bağları; whitelist ve payload limitleri; metin/tuş değeri/kamera yok; sayfadan ayrılma ve çift listener sorunu yok.
- **Doğrulama:** sahte saat/DOM olaylarıyla birim test; izin öncesi istek sayısı sıfır; masaüstü/klavye akışı E2E.
- **Hedef PR:** P03.1 bir görevin çalışan dikey akışı, P03.2 kalan görevler ve toplama yaşam döngüsü. Tüm eski sayfalara SDK yayma yok.

### P04 — Sunucu alımı, oturum ve kalıcı deney kaydı

- **Sorumlu / inceleyen:** Üye 4 / Can.
- **Amaç / çıktı:** araştırma kayıtlarının restart'ta kaybolmaması ve istemcinin etiket/oturum karıştırmasını önlemek.
- **Repo:** mevcut `lib/server/rate-limiter.ts`, `lib/server/challenge-store.ts`, `.gitignore`; **önerilen yeni dosyalar:** `app/api/research/events/route.ts`, `app/api/research/sessions/route.ts`, `lib/server/study-store.ts`, `tests/api/research-events.test.ts`.
- **Ön koşul → bağımlı:** P01 → P03/P07/P09/P15/P16B.
- **Efor / zaman:** 14 s Üye 4; H1 5, H2 9.
- **Kabul:** HttpOnly oturum kimliği, şema/boyut/sıra/süre sınırları, tekrar batch idempotency'si; SQLite transaction/restart ve silme yolu; ham IP/PII yok; gerçek veri Git dışında. İstemciden actor etiketi alınmaz.
- **Doğrulama:** bozuk/tekrarlanan/başka session'a ait batch, eşzamanlı istek, restart ve izin silme entegrasyon testleri; boş DB'den kurulum.
- **Hedef PR:** P04.1 session + tek batch kalıcılığı; P04.2 limit/idempotency/silme. Legacy bellek store'larını topluca migrate etme yok.

### P05 — Script/ajan koşucusu ve köken kanıtı

- **Sorumlu / inceleyen:** Üye 3 / Üye 2.
- **Amaç / çıktı:** aynı görev alanında tekrar üretilebilir scripted ve erişim varsa gerçek LLM araç döngüsü çalıştırmak.
- **Repo:** mevcut `tests/e2e/demo.spec.ts`, `playwright.config.ts`, `app/simulator/page.tsx` (yalnız simülasyonla ayrım için); **önerilen yeni dosyalar:** `research/runners/scripted.ts`, `research/runners/agent.ts`, `research/run-manifest.schema.json`.
- **Ön koşul → bağımlı:** P01, P03/P04 ilk dikey akış → P07/P08/P23/P19.
- **Efor / zaman:** 12 s Üye 3; H1 8, H2 4.
- **Kabul:** seed/controller hash/görev sürümü ve hatalar kaydedilir; test controller'ları train'e karışmaz; agent etiketi gerçek karar çağrısıyla desteklenir; 30 USD ve koşu limitleri uygulanır. API yoksa açık `not_run`, sahte agent yok; anahtar yalnız koşucu ortamında, log/DB/repoda değil.
- **Doğrulama:** aynı seed'de tekrar koşu, API'siz scripted koşu, bütçe/timeout/hata fixture'ları; bir gerçek ajan döngüsünün maliyet kaydı (yetki varsa).
- **Hedef PR:** P05.1 scripted koşucu/manifest; P05.2 küçük agent adapter ve bütçe kesicisi. Genel ajan platformu veya gerçek servis taraması yok.

### P06 — İzin, katılımcı ve pilot hazırlığı

- **Sorumlu / inceleyen:** Üye 2 / Can.
- **Amaç / çıktı:** izinli ve iki ziyareti aynı kişiye bağlanan pilot/ana katılımcı düzeni.
- **Repo:** mevcut `docs/mevcut-durum.md`, `components/challenges/camera-liveness-challenge.tsx` (kapsam dışında tutma); **önerilen yeni dosyalar:** `docs/consent-template.md`, `docs/study-data-policy.md`, `research/participant-template.csv` (yalnız sentetik örnek).
- **Ön koşul → bağımlı:** P01 ve danışmanın gerekli izin süreci → P07/P08.
- **Efor / zaman:** 8 s Üye 2; H1 3, H2 5.
- **Kabul:** danışman/izin kapısı net, sekiz pilot gönüllüsü ve ana hedef için davet planı; araştırma kodu, geri çekme ve silme tarihleri; gerçek isim listesi depoda yok.
- **Doğrulama:** sahte katılımcıyla iki ziyaret ve silme provası; formu ikinci ekip üyesi anlayabilmeli.
- **Hedef PR:** yalnız protokol/anonim örnek belgeler; gerçek katılımcı listesi veya otomatik mesaj gönderimi yok.

### P07A — Pilotun API ve oturum güvenilirliği

- **Sorumlu / inceleyen:** Can / Üye 4.
- **Amaç / çıktı:** modelden önce tarayıcı→sunucu→kayıt bağının ve bozuk veri davranışının teknik doğrulaması.
- **Repo:** mevcut `tests/api/`, `lib/server/rate-limiter.ts`; **önerilen yeni dosyalar:** `tests/api/research-pilot.test.ts`, `research/pilot-integrity-report.md`.
- **Ön koşul → bağımlı:** P03/P04/P05/P06 kullanılabilir akışı → G1/P08/P13.
- **Efor / zaman:** 10 s Can, H2; pilot oturumuna teknik destek dahildir.
- **Kabul:** karışık oturum, tekrar batch, saat kayması, eksik istemci sinyali ve restart ayrı test edilmiş; G1 oranları sayılabiliyor; başarısız veri doğrulanmış insan/başarılı işlem üretmiyor.
- **Doğrulama:** kontrollü hata enjeksiyonu + pilot kayıtlarından etiketsiz bütünlük sorgusu; Üye 4 bağımsız tekrarlar.
- **Hedef PR:** pilot entegrasyon testleri ve ölçüm özeti; risk modeli/başarı oranı eklemek yok.

### P07B — Pilot veri kullanılabilirliği kararı

- **Sorumlu / inceleyen:** Üye 3 / Üye 2; G1 kararında Can ve Üye 4 de imza verir.
- **Amaç / çıktı:** öğrenilecek sinyal var mı sorusuna veri kalitesi ve etiket kökeniyle cevap vermek.
- **Repo:** mevcut `docs/mevcut-durum.md`; **önerilen yeni dosyalar:** `research/pilot-qc.py`, `docs/pilot-karari.md`.
- **Ön koşul → bağımlı:** P05/P06/P07A pilot kayıtları → G1/P08/P09/P11/P12.
- **Efor / zaman:** 6 s Üye 3, H2.
- **Kabul:** G1'in bütün pay/payda değerleri, köken bazlı eksiklik/başarısızlık, en az üç değişken sinyal, maliyet ve geç/geçme gerekçesi; pilotta model doğruluğu final sonuç gibi sunulmaz.
- **Doğrulama:** Üye 2'nin aynı manifest'ten aynı QC tablosunu üretmesi; G1'deki özellik/değer ve bulunurluk eşiklerinin otomatik sayılması.
- **Hedef PR:** QC betiği ve kimliksiz karar notu; gerçek ham veri commit edilmez.

### P08A–P08D — Ana veriyi dört kişiyle toplama

Aşağıdaki her satır ayrı görev ve ayrı PR'dır. Ortak sözleşme: P06/P07/G1 ve P10 split taslağı ön koşul; P10/G2/P12/P23 bağımlı işlerdir. Mevcut `docs/mevcut-durum.md` ve **önerilen yeni dosyalar** `research/collect-checklist.md`, `research/manifests/README.md` ilgilidir. Gerçek kayıtlar bu yollara commit edilmez.

| Görev kimliği ve adı | Sorumlu / inceleyen | Amaç ve somut çıktı | Efor / zaman | Ölçülebilir kabul kriteri | Doğrulama yöntemi | Hedef PR kapsamı |
| --- | --- | --- | --- | --- | --- | --- |
| P08A · Can veri dilimi | Can / Üye 2 | Hedef 10 yeni insanın iki ziyareti; atanmış scripted koşu dilimi | 8 s, H3 | Hedef 60 insan görev örneği; kaynak/izin/ziyaret bağı tam; gerçek sayı ve eksikler manifest'te | Üye 2 örnek kayıt ve sayım çapraz kontrolü | Yalnız anonim toplama özeti ve sentetik manifest testi |
| P08B · Üye 2 veri dilimi | Üye 2 / Üye 3 | Hedef 10 yeni insan; klavye/browser çeşitliliği kontrolü | 8 s, H3 | Aynı 60 örnek hedefi; gizli alan sızıntısı yok; tekrar kişi yok | Üye 3 kalite ve grup anahtarı kontrolü | Kendi diliminin anonim özeti/kalite fixture'ı |
| P08C · Üye 3 veri dilimi | Üye 3 / Üye 4 | Hedef 10 yeni insan; train/validation agent koşuları (erişim varsa) | 8 s, H3 | Aynı insan hedefi; API maliyeti/gerçek köken kayıtlı; script ajan diye etiketlenmemiş | Üye 4 manifest ve kullanım kaydı kontrolü | Kendi diliminin özeti ve koşucu düzeltmesi varsa ayrı küçük PR |
| P08D · Üye 4 veri dilimi | Üye 4 / Can | Hedef 10 yeni insan; test grubunu kör arşive ayırmak | 8 s, H3 | Aynı insan hedefi; test kimlikleri train/validation paylaşımında yok; hash'li arşiv | Can split sayımı görür, kör sonuçları görmez | Kör veri tutma protokolü ve sentetik split testi |

40 kişi hedefi ortak toplamdır, satır sayıları gerçekleşmiş kayıt değildir. Her kişi başarısız/eksik oturumları da sayar. P08 dilimlerinin üstüne ayrı bir 32 saatlik ortak toplama işi eklenmez.

### P09 — Sunucu özelliklerini çıkarma

- **Sorumlu / inceleyen:** Üye 4 / Can.
- **Amaç / çıktı:** istemci davranışından bağımsız zamanlama/tekrar/istek sırası özetleri.
- **Repo:** mevcut `lib/server/rate-limiter.ts`, `app/api/vote/route.ts`; **önerilen yeni dosyalar:** `lib/study/server-features.ts`, `tests/server/study-features.test.ts`.
- **Ön koşul → bağımlı:** P04 kayıt sözleşmesi, P07 QC → P12/P13/P19. H2 yalnız basit pilot sayımları; H3/H4 sürümlü extractor.
- **Efor / zaman:** 8 s Üye 4; H2 2, H3 3, H4 3.
- **Kabul:** pencere sınırları ve eksik veri işaretleri deterministik; karar sonrası kayıt/label/IP girdisi yok; çevrimdışı ve sunucu aynı özetleri üretir.
- **Doğrulama:** sabit zamanlı sentetik istek dizileri ve karar anından sonraki olayları dışlama testi.
- **Hedef PR:** sayımlar/zamanlama, ardından parity/eksik veri testleri; fingerprint veya yeni trafik servisi yok.

### P10 — Veri sürümü, grup ayrımı ve değerlendirme iskeleti

- **Sorumlu / inceleyen:** Üye 3 / Üye 4.
- **Amaç / çıktı:** veri öğrenmeden önce doğru manifest ve sızıntı kontrollerini kurmak.
- **Repo:** mevcut `tests/`, `.gitignore`; **önerilen yeni dosyalar:** `research/split.py`, `research/export_dataset.py`, `research/requirements.txt`, `research/tests/test_split.py`, `research/manifest.schema.json`.
- **Ön koşul → bağımlı:** P01/P06; gerçek manifest kilidi için P08 → G2/P12/P19/P23/P24.
- **Efor / zaman:** 7 s Üye 3; H1 3, H2 1, H3 3.
- **Kabul:** tutarlı snapshot ve export; kişi/session/controller kesişimi sıfır; pilot test dışında; seed/dataset/özellik hash'i ve sayılar sürümlü; tanımsız/mükerrer grupta işlem hata verir.
- **Doğrulama:** kasıtlı kişi/oturum sızıntısı fixture'ı başarısız olmalı; aynı girdiden aynı manifest üretilmeli.
- **Hedef PR:** P10.1 sentetik veri üzerinde snapshot/split/manifest CLI ve testler; P10.2 H3 gerçek veri manifest kilidi. P08, P10.1 taslağını bekler; P10.2 ise P08'i bekler. P12 öncesi öğrenilmiş model yok.

### P11 — Tarayıcı özelliklerini kaliteyle sabitleme

- **Sorumlu / inceleyen:** Üye 2 / Üye 3.
- **Amaç / çıktı:** pilotun gerçekten kullanılabilir browser özetlerini sürümlemek.
- **Repo:** mevcut `components/challenges/reaction-challenge.tsx`; **önerilen yeni dosyalar:** `lib/study/browser-features.ts`, `tests/sdk/browser-features.test.ts`.
- **Ön koşul → bağımlı:** P03/P07B → P12/P13/P19.
- **Efor / zaman:** 3 s Üye 2, H3.
- **Kabul:** en az üç kullanılabilir özet + eksiklik maskesi; tuş değeri/kimlik/future leakage yok; klavye-only insan eksik mouse yüzünden otomatik bot sayılmaz.
- **Doğrulama:** mouse/klavye/arka plan sekme fixture'ları ve veri alanı allowlist testi.
- **Hedef PR:** küçük extractor + parity fixture; karmaşık davranış modeli değil.

### P12 — İlk kurallar ve temel öğrenilmiş model

- **Sorumlu / inceleyen:** Üye 3 / Can.
- **Amaç / çıktı:** tekrarlanabilir insan–otomasyon baseline karşılaştırması ve JSON inference paketi.
- **Repo:** mevcut `package.json` (Node yolunu koruma); **önerilen yeni dosyalar:** `research/train.py`, `research/baselines.py`, `research/export-model.py`, `research/tests/test_pipeline.py`.
- **Ön koşul → bağımlı:** G1 ve G2, P09/P11 dondurulan özellikleri → P13/P19/P24. H4 dışında öğrenilmiş model geliştirme planlanmaz.
- **Efor / zaman:** 11 s Üye 3, H4.
- **Kabul:** kural ve lojistik baseline; imputasyon/ölçek train-only; grup CV; model/özellik sırası/hash dışa aktarımı; test verisi okunmaz. İyileşme yoksa saklanmaz, açık raporlanır.
- **Doğrulama:** sızıntı fixture'ı, sabit seed tekrar üretimi ve ilk Python/TS karşılaştırması.
- **Hedef PR:** P12.1 offline baselinelar; P12.2 yalnız seçilen basit modelin export'u. Yeni ML servisi yok.

### P13 — Risk API'si ve belirsizlik politikası

- **Sorumlu / inceleyen:** Can / Üye 4.
- **Amaç / çıktı:** sürümlü skor/gerekçe ve üç durumlu kararın gerçek sunucu yolunda üretilmesi.
- **Repo:** mevcut `lib/env.ts`, `components/error-callout.tsx`, `app/api/proof/status/route.ts` (ayrı legacy yol); **önerilen yeni dosyalar:** `lib/risk/types.ts`, `lib/risk/score.ts`, `app/api/research/assess/route.ts`, `tests/api/assess.test.ts`.
- **Ön koşul → bağımlı:** P01/P07, gerçek inference için P09/P11/P12; final eşikler P19 → P14/P16/P20/P23.
- **Efor / zaman:** 14 s Can; H3 2 (arayüz/kurallar), H4 8, H5 4.
- **Kabul:** eksik sinyal/modelde `insufficient_evidence`; sürüm/gerekçe/window kaydı; Python/TS farkı ≤`1e-6`; eski on-chain proof yeni risk cevabı yerine geçmiyor. Model modu kapalıysa `rules-v1` açıkça etiketli.
- **Doğrulama:** bozuk/az/çelişkili sinyal, model yokluğu ve normal fixture; latency karşılaştırması; test setiyle ayar yok.
- **Hedef PR:** P13.1 API/kural/kararsızlık; P13.2 export loader ve parity. Göstermelik sabit insan cevabı yok.

### P14 — İşleme bağlanan sunucu kontrolü

- **Sorumlu / inceleyen:** Can / Üye 4.
- **Amaç / çıktı:** yalnız bir laboratuvar işleminin risk/ek doğrulama politikasına göre işlenmesi; başka işleme grant taşınamaması.
- **Repo:** mevcut `app/api/vote/route.ts`, `lib/eip712.ts` (doğrudan yeniden amaçlandırılmaz); **önerilen yeni dosyalar:** `lib/study/operation.ts`, `app/api/research/actions/route.ts`, `tests/api/research-action.test.ts`.
- **Ön koşul → bağımlı:** P14.1 sözleşme taslağı P01'i bekler; P14.2 kodu P13 ve P15.1 çalışan grant kaydını bekler → P17/P20/P21. P15 yalnız erken P14.1'e bağımlıdır, P14.2'ye değil.
- **Efor / zaman:** 8 s Can; H1 2 taslak, H4 2, H5 4.
- **Kabul:** operation/session/action/payload özeti ve expiry bağları; düşük risk dışındaki işlem geçerli grant ister; farklı payload/oturum/replay reddedilir; grant tüketimi ve işlem transaction içinde tek seferliktir.
- **Doğrulama:** iki eşzamanlı commit, farklı işlem/gövde, expiry ve servisin kullanılamaması testleri.
- **Hedef PR:** P14.1 küçük protokol kararı; P14.2 tek korunmuş laboratuvar eylemi. Legacy vote/rewards'u topluca taşıma yok.

### P15 — Ek doğrulama oturumu ve tek kullanımlık grant

- **Sorumlu / inceleyen:** Üye 4 / Can.
- **Amaç / çıktı:** gerekli işlem için kısa süreli challenge/grant; cüzdan veya blockchain gerektirmeyen araştırma yolu.
- **Repo:** mevcut `lib/server/challenge-store.ts`, `lib/server/challenge-schema.ts`, `components/challenges/number-sequence-challenge.tsx`; **önerilen yeni dosyalar:** `app/api/research/step-up/start/route.ts`, `app/api/research/step-up/verify/route.ts`, `lib/server/step-up-store.ts`.
- **Ön koşul → bağımlı:** P04, P07A, P14.1 → P14.2/P17/P20.
- **Efor / zaman:** 10 s Üye 4; H4 5, H5 5.
- **Kabul:** server nonce, ≤120 s expiry, deneme sınırı; grant rastgele opak değer olarak üretilir, DB'de özeti tutulur; operation/session/payload bağları ve atomic tek kullanım; hata durumunda otomatik onay yok. Challenge geçişi eğitim etiketi veya güçlü insan kanıtı sayılmaz.
- **Doğrulama:** replay/eşzamanlılık/yanlış operation ve izin silme testleri; kapalı blockchain ile gerçek API entegrasyonu.
- **Hedef PR:** P15.1 çalışan kayıt/start/verify yolu; P15.2 yarış/expiry testleri. Kamera veya yeni Solidity doğrulaması eklenmez.

### P16A — Karar panelinin arayüzü

- **Sorumlu / inceleyen:** Üye 2 / Üye 4.
- **Amaç / çıktı:** oturum/işlem bazında karar listesi ve gerekçeli ayrıntı görünümü.
- **Repo:** mevcut `app/activity/page.tsx`, `app/status/page.tsx`, `components/status-badge.tsx`; **önerilen yeni dosyalar:** `app/research/review/page.tsx`, `components/research/decision-detail.tsx`.
- **Ön koşul → bağımlı:** P01 karar DTO'su; fixture ile başlanır, gerçek kabul P13/P16B'yi bekler → P18/P20/P22.
- **Efor / zaman:** 12 s Üye 2; H4 8, H5 4.
- **Kabul:** filtrelenebilir karar listesi; işlem, gerekçe, kullanılan/eksik sinyaller, model/özellik sürümü ve belirsizlik açık; loading/error/empty durumları; ham PII/gerçek kişi adı yok. Erişim varsayılanı yerel araştırmacıdır; kamuya açık admin ürünü değil.
- **Doğrulama:** sentetik düşük risk/belirsiz/ek doğrulama fixture'ları ve operasyondan ayrıntıya E2E; üç başka ekip üyesi aynı kararı/gerekçeyi bulabilmeli.
- **Hedef PR:** liste/detay, ardından gerçek API bağlantısı; geniş dashboard tasarım sistemi yok. UI öncesi AGENTS gereği referans kontrolü yapılır; bu planlamadaki Lazyweb taraması zayıf/komşu sonuç verdi, doğrulanmış yerleşim kanıtı sayılmadı.

### P16B — Karar/audit kaydı ve panel API'si

- **Sorumlu / inceleyen:** Üye 4 / Can.
- **Amaç / çıktı:** panelin uydurma simülatör verisi yerine gerçek araştırma kararlarını okuması.
- **Repo:** mevcut `app/api/activity/route.ts`, `lib/server/proof-cache.ts` (legacy ayrımı); **önerilen yeni dosyalar:** `lib/server/assessment-store.ts`, `app/api/research/decisions/route.ts`.
- **Ön koşul → bağımlı:** P04 ve P01; gerçek karar yazımı P13 → P16A/P20/P21.
- **Efor / zaman:** 7 s Üye 4; H4 3, H5 4.
- **Kabul:** append edilen kararın assessment/operation/model/feature sürümü yeniden okunur; filtre/sayfalama; test holdout panelden geliştirme aşamasında görünmez; kullanıcı gövdesiyle audit kararı değiştirilemez.
- **Doğrulama:** restart, yetkisiz/bozuk filtre ve başka session kaydı; gerçek karar-fixture ayrımı entegrasyon testi.
- **Hedef PR:** audit store, ardından salt okunur panel API'si. Yeni genel kullanıcı/rol yönetimi ürünü yok.

### P17 — İşleme özel doğrulamanın kullanıcı akışı

- **Sorumlu / inceleyen:** Üye 2 / Can.
- **Amaç / çıktı:** belirsizlik ve ek doğrulamanın ceza/kalıcı insan etiketi gibi sunulmadığı tek işlem akışı.
- **Repo:** mevcut `app/verify/page.tsx`, `components/challenges/number-sequence-challenge.tsx`, `components/error-callout.tsx`; **önerilen yeni dosya:** `components/research/step-up.tsx`.
- **Ön koşul → bağımlı:** P14.1/P15 fixture; gerçek kabul P13/P14.2/P15 → P18/P20/P22.
- **Efor / zaman:** 7 s Üye 2; H4 3, H5 4.
- **Kabul:** hangi işlem için istendiği, belirsizlik ve yeniden deneme/iptal açık; çift tıklama iki commit üretmez; eski grant/geri tuşu/expiry güvenli; blockchain bağlantısı olmadan çalışır.
- **Doğrulama:** low-risk, eksik kanıt, challenge doğru/yanlış/expired, iptal ve API hatası E2E.
- **Hedef PR:** mevcut küçük challenge bileşenini kullanan akış + testler; ayrı yeni challenge kataloğu yok.

### P18 — İnsan hata yükü ve cihaz/erişilebilirlik kontrolü

- **Sorumlu / inceleyen:** Üye 2 / Üye 3.
- **Amaç / çıktı:** sistemi kullanamayan insanları otomasyon diye cezalandırma riskini ve challenge yükünü görünür kılmak.
- **Repo:** mevcut `tests/e2e/unconfigured.spec.ts`, `components/error-callout.tsx`; **önerilen yeni dosya:** `tests/e2e/research-accessibility.spec.ts`.
- **Ön koşul → bağımlı:** P16A/P17 ilk sürümü → P20/P22/P25.
- **Efor / zaman:** 3 s Üye 2, H5.
- **Kabul:** klavye-only, yavaş ağ/eksik mouse ve mobil dar görünüm; belirsizlikte kalıcı engel veya kesin bot etiketi yok; challenge süresi/terk kaydı ölçülebilir.
- **Doğrulama:** aynı fixture ile mouse ve klavye akışları; performans/fairness sonucu iddiası yerine gözlenen sınırlılık kaydı.
- **Hedef PR:** hata metni/erişilebilirlikte küçük düzeltmeler ve test; tasarım yenilemesi yok.

### P19 — Validation, ablation ve sınıf ayrımı fizibilitesi

- **Sorumlu / inceleyen:** Üye 3 / Can.
- **Amaç / çıktı:** baselineları aynı split'te kıyaslayıp eşik/kararsızlık bandını ve iddia sınırını kilitlemek.
- **Repo:** mevcut `docs/mevcut-durum.md`; **önerilen yeni dosyalar:** `research/validate.py`, `research/ablation.py`, `docs/validation-karari.md`.
- **Ön koşul → bağımlı:** P10/P12/P13 parity → G3/P23/P24/O03.
- **Efor / zaman:** 11 s Üye 3, H5; 8 s model/eşik/ablation, 3 s scripted–AI sinyal yeterliliği incelemesi.
- **Kabul:** iki baseline × browser/server/fused karşılaştırması; insan alarmı–coverage trade-off'u ve gerekçeli seçim; controller artefaktı kontrolü; klasik/AI ayrımı yeterli değilse açık karar. Holdout okunmaz.
- **Doğrulama:** manifest ve model hash'leriyle aynı validation tablosu; Can ikinci çalıştırmayı kontrol eder.
- **Hedef PR:** deney betikleri + sürüm/karar kaydı; en iyi görünen test sonucuna göre model seçme yok.

### P20 — Çekirdeği birleştirme ve özellik dondurma

- **Sorumlu / inceleyen:** Can / Üye 4; Üye 4 kendi değişikliğinin tek inceleyicisi olmaz, onun kısmını Can inceler.
- **Amaç / çıktı:** gerçek araştırma yolu tek işlemde risk→gerekçe→ek doğrulama→commit→audit olarak tamamlanır.
- **Repo:** mevcut `tests/e2e/`, `app/health/page.tsx`; **önerilen yeni dosya:** `tests/e2e/research-flow.spec.ts`.
- **Ön koşul → bağımlı:** P13/P14/P15/P16/P17/P18/P19 → G3/P21/P22/P23.
- **Efor / zaman:** toplam 4 s (Can 2, Üye 4 2), H5.
- **Kabul:** blockchain kapalıyken gerçek backend akışı; hatada işlem yok; sürümler sabit; bütün parçalar `main` üzerinde birleşmiş. Fixture'la geçen panel tek başına kabul değil.
- **Doğrulama:** iki ayrı ekip makinesinde aynı senaryo ve eski demo regresyonu.
- **Hedef PR:** yalnız entegrasyon düzeltmesi ve dikey E2E; yeni kapsam/altyapı yok.

### P21 — Sistem güvenilirliği ve regresyon kapısı

- **Sorumlu / inceleyen:** Can / Üye 4.
- **Amaç / çıktı:** final pakette replay, veri bağları ve legacy davranışların bozulmadığını doğrulamak.
- **Repo:** mevcut `tests/api/challenge-verify.test.ts`, `tests/api/health.test.ts`, `test/HumanPass.test.ts`, `lib/server/proof-receipt.ts`; **önerilen yeni dosya:** `tests/api/research-regression.test.ts`.
- **Ön koşul → bağımlı:** P20/G3 → P26/P27/P28.
- **Efor / zaman:** 12 s Can; H6 8, H7 4.
- **Kabul:** yarış/replay, izin silme, yanlış işlem, bozuk veri/model yokluğu ve restart testleri; eski testler kaldırılmadan geçer. Sorunlar test kapatarak çözülemez.
- **Doğrulama:** CI + veri içermeyen temiz kurulum; kritik hata listesi kapalı veya açık engel olarak kayıtlı.
- **Hedef PR:** dar hata düzeltmesi ve regresyon; dondurma sonrası yeni ürün özelliği yok.

### P22 — Uçtan uca kullanıcı testi

- **Sorumlu / inceleyen:** Üye 2 / Üye 3.
- **Amaç / çıktı:** gerçek araştırma API'siyle masaüstü/mobil hata ve kullanıcı akışlarını sınamak.
- **Repo:** mevcut `playwright.config.ts`, `tests/e2e/demo.spec.ts`, `tests/e2e/unconfigured.spec.ts`; **önerilen yeni dosya:** `tests/e2e/research-flow.spec.ts`.
- **Ön koşul → bağımlı:** P18/P20 → P25/P26/P27.
- **Efor / zaman:** 8 s Üye 2, H6.
- **Kabul:** aynı sonucun listeden ayrıntıya izlenmesi; izin, low-risk/unknown/step-up, çift işlem ve kapanan oturum senaryoları; gerçek backend ile test edildiği açık, LLM/RPC mock'ları ayrıca etiketli.
- **Doğrulama:** headless tarayıcı ve bir manuel klavye provası; app hatası/false-success sıfır açık engel.
- **Hedef PR:** E2E kapsamı ve küçük kullanıcı akışı hataları; yeni ekran yok.

### P23 — Kör ve görülmemiş otomasyon testi

- **Sorumlu / inceleyen:** Üye 4 / Üye 3 (sonuçlar ancak kilitten sonra paylaşılır).
- **Amaç / çıktı:** eğitim controller'larını jitter ile çoğaltmak yerine ayrılmış iki scripted aile ve bir agent yapılandırmasında bağımsız test.
- **Repo:** mevcut `tests/e2e/` yaklaşımı; **önerilen yeni dosyalar:** `research/runners/holdout.ts`, `research/holdout-manifest.schema.json`.
- **Ön koşul → bağımlı:** P05/P10, G3 sürüm kilidi → P24/P26.
- **Efor / zaman:** 8 s Üye 4, H6.
- **Kabul:** iki ayrılmış controller'ın tasarım/kod kökeni train'den farklı; koşular aynı görev/sinyal bütçesiyle; başarısız/timeout koşular ve gerçek agent erişim durumu sayılmış; kilit hash'i değişmemiş.
- **Doğrulama:** Üye 3 yalnız nihai çalıştırmada manifest kesişimini ve hash'leri kontrol eder; değiştirilmiş modeli tekrar deneyip en iyiyi seçmek yok.
- **Hedef PR:** koşucu kodu, sentetik manifest ve anonim toplu özet; gerçek katılımcı holdout'u Git dışında.

### P24 — Final analiz ve tekrar üretim

- **Sorumlu / inceleyen:** Üye 3 / Üye 2; Üye 4 koşu/artefakt desteği verir.
- **Amaç / çıktı:** başarıyı varsaymadan nihai metrikler, güven aralıkları, ablation ve başarısızlık analizi.
- **Repo:** mevcut `docs/mevcut-durum.md`; **önerilen yeni dosyalar:** `research/evaluate.py`, `research/reproduce.py`, `docs/deney-sonuclari.md`.
- **Ön koşul → bağımlı:** P19 kilidi + P23 + kör insan verisi → P26/P27/P28.
- **Efor / zaman:** toplam 14 s (Üye 3: 11, Üye 4: 3), H6.
- **Kabul:** pay/payda ve grup sayıları; insan yanlış alarmı/kararsızlık/coverage; bilinen–görülmemiş ve köken kırılımları; CI'lar; başarısız koşular; maliyet/gecikme; bir komutla aynı tablolar. Sonuç yoksa sayı uydurulmaz.
- **Doğrulama:** Üye 4 ayrı ortamda üretir, Üye 2 tablo/rapor tutarlılığını inceler; 28 Aralık sonuç kilidi.
- **Hedef PR:** değerlendirme/anonim sonuçlar; ham veri ve tekrar eğitimle test iyileştirmesi yok.

### P25 — Kullanıcı/izin yöntemi ve sınırlılık bölümü

- **Sorumlu / inceleyen:** Üye 2 / Can.
- **Amaç / çıktı:** katılım, erişilebilirlik, görev yükü, izin ve geri çekme işlemlerinin rapora hazır yöntemi.
- **Repo:** mevcut `docs/mevcut-durum.md`; **önerilen yeni dosya:** `docs/study-methods.md`.
- **Ön koşul → bağımlı:** P06/P08/P18/P22 → P26.
- **Efor / zaman:** 3 s Üye 2, H6.
- **Kabul:** hedef ve gerçekleşen katılımcı sayıları ayrı; eksik/çekilen veriler sayılmış; yöntem ve örneklem sınırı açık; gerçek isim yok.
- **Doğrulama:** manifest sayımları ve izin/silme prosedürü çapraz kontrolü.
- **Hedef PR:** yalnız yöntem ve sınırlılık metni.

### P26 — Bitirme raporu ve iddia kontrolü

- **Sorumlu / inceleyen:** Üye 3 / Can; Can'ın yazdığı teknik bölümün inceleyicisi Üye 4.
- **Amaç / çıktı:** problem, yöntem, mimari, veri/etik, baselinelar, sonuç ve sınırları birleştiren rapor.
- **Repo:** mevcut `README.md`, `docs/mevcut-durum.md`; **önerilen yeni dosya:** `docs/bitirme-raporu.md`.
- **Ön koşul → bağımlı:** yöntem taslağı P01/P25 ile başlayabilir; final P21/P24'ü bekler → P28.
- **Efor / zaman:** toplam 23 s: Can 7 (H6 2/H7 3/H8 2), Üye 2 H7 8, Üye 3 H7 8.
- **Kabul:** her sonuç bir koşu/veri/model sürümüne bağlı; hedef/sonuç ve mock/gerçek ölçüm ayrılmış; AI/çok hesaplı genelleme ile blockchain sınırlılıkları açık; test sayıları tespit doğruluğu sayılmıyor.
- **Doğrulama:** her tablo için manifest ve komut kontrolü; başka bir üye metinden aynı deney sonucuna ulaşabiliyor.
- **Hedef PR:** bölüm bazlı küçük dokümantasyon PR'ları; akademik biçime son dönüşüm ayrı teslim çıktısıdır.

### P27 — Tekrar kurulabilir demo ve paket

- **Sorumlu / inceleyen:** Üye 4 / Üye 2.
- **Amaç / çıktı:** internete veya gerçek katılımcı verisine ihtiyaç duymayan dürüst final gösterimi ve paket manifest'i.
- **Repo:** mevcut `README.md`, `package.json`, `tests/e2e/`; **önerilen yeni dosyalar:** `docs/demo-senaryosu.md`, `research/fixtures/demo.synthetic.json`, `docs/teslim-manifesti.md`.
- **Ön koşul → bağımlı:** P20/P21/P22/P24 → P28.
- **Efor / zaman:** 8 s Üye 4, H7.
- **Kabul:** sentetik kayıttan replay açıkça etiketli; gerçek API ile bir canlı yerel işlem de gösterilir; hiçbiri gerçek zamanlı bot başarısı diye sunulmaz. Blockchain demosu ayrı ve yapılandırma yoksa atlanır; hata/unknown örneği görünür.
- **Doğrulama:** 31 Aralık ve 4 Ocak başka makinede kurulum/prova; anahtar/ham veri paket içinde değil.
- **Hedef PR:** demo fixture'ı, komut/senaryo ve dar kurulum hataları; yeni dağıtım altyapısı yok.

### P28 — Final prova, arşiv ve teslim

- **Sorumlu / inceleyen:** Can / Üye 4; Üye 4'ün paket bölümünü Can kontrol eder.
- **Amaç / çıktı:** 7 Ocak'ta sürümü belli, raporuyla uyumlu ve tekrar açılabilir teslim.
- **Repo:** mevcut `README.md`; **önerilen yeni dosyalar:** `docs/teslim-kontrol-listesi.md`, `docs/teslim-manifesti.md`.
- **Ön koşul → bağımlı:** P21/P24/P26/P27 → final teslim.
- **Efor / zaman:** toplam 17 s, H8: Can 2, Üye 2/3/4 ayrı ayrı 5. Can raporun son 2 saatini ayrıca P26'dan kullanır; burada mükerrer sayılmaz.
- **Kabul:** temiz makine komutları, rapor/slide/demo sürümleri ve bilinen sorunlar tutarlı; herkes mimari/deney/sınır sorularını cevaplayabiliyor; veri silme sorumlusu/tarihleri atanmış.
- **Doğrulama:** 5 Ocak tam prova, 6 Ocak dosya/hash kontrolü, 7 Ocak teslim kaydı. Yeni özellik ve test sonucuna göre model değişikliği yok.
- **Hedef PR:** teslim belgeleri ve yalnız zorunlu düzeltme; gerçek verili arşiv Git'e eklenmez.

### O01 — Koordineli çok hesaplı kullanım (koşullu)

- **Sorumlu / inceleyen:** Üye 4 / Can.
- **Amaç / çıktı:** aynı kontrollü operatörün çoklu takma hesap/oturumlarını, benzer zamanda gelen bağımsız insan oturumlarından ayırmayı deneyen küçük çalışma.
- **Repo:** mevcut `lib/server/vote-store.ts`, `app/simulator/page.tsx` (simülasyon ayrımı); **önerilen yeni dosya:** `research/scenarios/coordinated.ts`.
- **Ön koşul → bağımlı:** G1/G2 ve P20 çekirdeği erkenden geçmiş; ≥6 serbest ekip saati (Üye 4:3, Can/Üye 2/Üye 3:1'er) → yalnız P26 ek bölüm.
- **Efor / zaman:** en çok 6 s, H5 içinde; diğer opsiyonları dışlar, temel haftalık kapasiteyi artırmaz.
- **Kabul:** koordineli ve benzer yoğunluklu bağımsız kontrol grubu, bilinen operatör etiketi; ağ/IP eşitliği insan/kimlik kanıtı değil; yanlış alarm ve kısıtlar sayılmış.
- **Doğrulama:** aynı toplam istek hacminde iki koşul; yalnız kendi laboratuvarı.
- **Hedef PR:** bir koşucu + anonim analiz notu. Genel fraud graph/Sybil ürünü yok; 21 Aralık'a yetişmezse ertelenir.

### O02 — LLM API'sinden sistematik veri toplama (koşullu)

- **Sorumlu / inceleyen:** Üye 3 / Üye 4.
- **Amaç / çıktı:** sentetik bir cevap korpusunda normal sorgu ve kontrollü sıralı/bulk sorgu davranışını sunucu sinyalleriyle incelemek.
- **Repo:** mevcut `lib/server/rate-limiter.ts`; **önerilen yeni dosya:** `research/scenarios/llm-collection.ts`.
- **Ön koşul → bağımlı:** P20 ve maliyet izleme; ≥6 serbest saat (Üye 3:3, diğerleri:1'er) → yalnız P26 ek bölüm.
- **Efor / zaman:** en çok 6 s H5; O01/O03'ü dışlar; mevcut 30 USD tavanı içinde.
- **Kabul:** yerel deterministik mock korpus ana deneydir; gerçek model çağrısı varsa ayrı ve bütçeli. Bulk davranışı ile gerçekten veri elde etme başarısı ayrı ölçülür; model extraction/LLM koruması çözüldü denmez.
- **Doğrulama:** aynı sorgu hacminde normal/bulk kontrolü; hiçbir üçüncü taraf API'sine tarama yok.
- **Hedef PR:** tek kontrollü senaryo ve anonim sonuç notu; yeni gateway/modül/ürün ekranı yok.

### O03 — Scripted bot–AI ajanı üçüncü sınıfı (koşullu)

- **Sorumlu / inceleyen:** Üye 3 / Can.
- **Amaç / çıktı:** ikili çekirdekten ayrı, köken ayrımının mümkün olup olmadığını araştırmak.
- **Repo:** mevcut `docs/mevcut-durum.md`; **önerilen yeni dosya:** `research/agent-type-experiment.py`.
- **Ön koşul → bağımlı:** P19 veri yeterlilik kararı; en az üç bağımsız AI train controller grubu + ayrı validation/test grupları, benzer scripted çeşitliliği ve ≥8 serbest saat (Üye 3:4, Üye 4:2, Can/Üye 2:1'er) → P26 ek bölüm.
- **Efor / zaman:** en çok 8 s H5; diğer opsiyonları dışlar; ana test seti ayar için açılmaz.
- **Kabul:** grup ayrımı ve macro-F1/confusion/abstention; sağlayıcı/prompt etiketinin feature'a sızmadığı kontrol; başarısızlık da sonuç. Ana veri hedefindeki tek AI train grubu tek başına bu eşiği sağlamaz; varsayılan olarak ek veri yoksa ertelenir.
- **Doğrulama:** köken gruplu train-CV/validation; ayrı kilitli test. Ana insan–otomasyon teslimini bekletmez.
- **Hedef PR:** küçük baseline analiz betiği ve sınırlılık; yeni ürün kararı veya karmaşık model yok.

## 6. Ekip çalışma düzeni ve kabul kapıları

- Her yeni kart/alt PR, güncel `main` çekildikten sonra ayrı `codex/Pxx-kisa-konu` veya ekipçe seçilmiş eşdeğer branch'te açılır. Aynı branch'e ilgisiz görev eklenmez; uzun süreli bir entegrasyon dalı tutulmaz.
- Hedef PR tek davranış veya deney çıktısı, genellikle 1–2 çalışma günü; mümkünse 300–400 mantık satırını aşmadan ayrılır. Veri/üretilen dosya büyüklüğü bu hedefi aşmak için gerekçe değildir. Kartların çok PR'a bölünebildiği hedef alanlarında yazılıdır.
- PR açıklaması: görev ID'si, girdi/çıktı ve sözleşme sürümü, test/deney komutu, veri/etiket kaynağı, gizlilik etkisi, bilinen sınır ve ekran/çıktı örneği. Gerçek veri, secret, API anahtarı veya ham kimlik yok.
- Teknik inceleme bir iş günü hedefiyle; sonrasında Can CODEOWNER onayı. Can'ın 4 saatlik haftalık inceleme/koordinasyon bütçesi görünür tutulur; aynı anda kişi başı bir ana görev, Can'ın kuyruğunda en çok iki hazır PR hedeflenir.
- Salı/Cuma yaklaşık 30'ar dakika kısa eşleşme/inceleme; haftalık tabloda belirtilen Cuma/Pazartesi noktalarında birleşmiş `main` üzerinden dikey gösterim. 1 Ocak yerine 31 Aralık; son hafta 5 ve 7 Ocak. Toplantı saati H1'de ortak müsaitliğe göre belirlenir.
- Arayüz değişimi önce küçük sözleşme/fixture PR'ı, sonra tüketiciler; bağlı PR, ön koşul PR merge edilip güncel `main` alınmadan final merge edilmez. Model/panel fixture entegrasyonu gerçek akışın yerine kabul edilmez.
- Her kod PR'ında ilgili yeni testler + mevcut lint/typecheck/unit; sözleşmeye dokunulursa contract testleri; akışa dokunulursa iki mevcut E2E modu ve araştırma E2E'si. Haftalık `main` kapısında bütün paket. Veri/rapor PR'ında split/hash/tekrar üretim kontrolleri; test çalıştırılmadıysa açık yazılır.
- 21 Aralık'tan sonra yalnız hata düzeltme/entegrasyon, kör deney, analiz ve rapor. Kritik pipeline hatası nedeniyle tekrar deney gerekirse eski sonuç korunur, neden ve yeni sürüm yazılır. Test verisine bakıp daha iyi eşik seçmek düzeltme sayılmaz.

**D0 — Can'ın kendi PR'ları:** teknik inceleyici önerisi Üye 4, yedek Üye 3. GitHub'da yazar kendi PR'ını onaylayamaz; bu [resmî onay belgesinde](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/approving-a-pull-request-with-required-reviews) açıklanır. Mevcut tek CODEOWNER gerçekten Can ise Üye 4'ün teknik incelemesi zorunlu owner onayını otomatik karşılamaz. **Yetkili depo sahibi, 18 Kasım'a kadar Can yazarlı PR'ların onay yolunu ve gereken yetkileri kararlaştırmalıdır.** Bu plan ayar değiştirmez, admin bypass veya göstermelik yazar değişimi önermez. İkinci CODEOWNER eklemek de tek başına her PR'da Can onayını zorunlu kılmaz; birden çok owner'dan birinin onayı yeterli olabilir ([CODEOWNERS kuralları](https://docs.github.com/en/github/creating-cloning-and-archiving-repositories/about-code-owners)). Can'ın diğer PR'lardaki onay zorunluluğu korunacak şekilde gerçek mekanizma netleşmeden Can PR'ları merge planına alınmaz. Çözülemezse kritik yol blokajıdır; bağımsız izin/koşucu/CI işleri ilerler, takvim riski gizlenmez.

## 7. İlk hafta başlangıç işleri ve açık kararlar

| Kişi | 17–23 Kasım'da ilk başlayacağı somut işler | Haftanın bitiş kanıtı |
| --- | --- | --- |
| Can | P01 veri/karar sözleşmesi ve kapsam; P14.1 operation/session/payload bağ taslağı; D0 için depo sahibiyle kararın kaydı | 8 + 2 s teknik çıktı; diğerlerinin uygulayabildiği DTO/fixture; kendi PR'ı için gerçek inceleme yolu kararı |
| Üye 2 | P03 tek görevde izinli browser collector; P06 izin metni/katılımcı kodu ve pilot davet planı | 8 + 3 s; izin öncesi veri göndermeyen bir çalışan görev; gerçek isim içermeyen protokol |
| Üye 3 | P05 iki küçük scripted controller/manifest; P10 sentetik gruplarda split testi | 8 + 3 s; aynı görevin tekrar koşusu, kayıtlı köken; bilerek sızıntılı fixture'ın reddi |
| Üye 4 | P02 mevcut komutlarla CI; P04.1 session+batch'i restart sonrası okuyabilen küçük dikey kayıt | 6 + 5 s; onaylı workflow PR'ı ve sentetik tarayıcı→kayıt entegrasyonu |

Bu ilk işler de gelecekteki geliştirmedir; plan hazırlanırken uygulanmadı.

### Planı etkileyen açık kararlar

| Karar | Sorumlu / son tarih | Varsayılan ve gecikme etkisi |
| --- | --- | --- |
| D0 · Can PR onayı/yetkiler | Depo sahibi + ekip, **18 Kasım** | Teknik inceleyen Üye 4 önerilir; mekanik merge koşulu onaylanana kadar Can PR'ları bekler. Mevcut ayarlar bu görevde değiştirilmez. |
| D1 · Gerçek haftalık saatler/yetkinlik | Her üye + Can, **20 Kasım** | 16/12/8 s varsayımı; eksik kapasitede önce bütün opsiyonlar, sonra veri/ekran çeşitliliği azaltılır. İzin, split, belirsizlik ve temel karşılaştırma kalitesinden vazgeçilmez. Kişi başı 12 s ve altı nominal çekirdeği aynı eforla karşılamaz; takvim/kapsam yeniden kararlaştırılır. 14 s düzeyinde gecikme payının büyük kısmı tüketileceği de açıkça kaydedilir. |
| D2 · Katılımcı izni/etik süreç ve silme | Üye 2 + danışman, **23 Kasım, insan pilotundan önce** | Gereken izin yoksa insan toplama yok; yalnız sentetik prova. Nihai insan genellemesi iddiası bu karara bağlı. |
| D3 · LLM erişimi ve 30 USD tavanı | Can + Üye 3, **23 Kasım** | Onay/anahtar yoksa scripted çekirdek devam, AI kolu `not_run`; güncel model/ücret P05'te kaydedilir, burada fiyat/başarı varsayılmaz. |
| D4 · Blockchain'in rapordaki rolü | Dört kişi + danışman, **23 Kasım** | Bağımsız mevcut demo, ana deney bağımsız; yeni protokol/deploy zorunlu değil. |
| D5 · Pilot kullanılabilirliği | Dört kişi, **30 Kasım** | G1 karar ağacı uygulanır; model ekleyerek veri hatası örtülmez. |
| D6 · İnsan sayısı ve veri ayrımı | Üye 3 + Üye 4, **7 Aralık** | 40 kişi hedef; 24 altı için insan genelleme iddiası askıda. Test grubu değişikliği ve çekilmeler sürümlenir. |
| D7 · Baseline/üçüncü sınıf/opsiyon seçimi | Can + Üye 3, **14 Aralık** | İkili model ve belirsizlik çekirdektir. O01/O02/O03'ten en çok biri, serbest kişi saatleri ve veri eşiği varsa; aksi halde hepsi ertelenir. Son tarih 21 Aralık kaymaz. |

Finalde beklenen değer, yeni özellik sayısı değil; hangi sinyallerin hangi kontrollü koşullarda işe yaradığının, nerede yanlış alarm veya belirsizlik oluştuğunun ve hangi iddiaların veriyle desteklenemediğinin tekrar üretilebilir biçimde gösterilmesidir.
