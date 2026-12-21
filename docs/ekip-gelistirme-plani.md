# HumanPass · Can Batu ve Enes’in çalışma planı

**Enes modelden ve model deneylerinden, Can Batu diğer tüm işlerden sorumlu.** Bu dağılım bundan sonraki çalışmayı belirler. Mevcut commit’lerin yazarlığı korunur. [Teknik durum](arastirma-durumu.md) yapılan işleri ve açık kabul koşullarını gösterir.

## 1. İlk iş ve iş bölümü

**Enes, [model başlangıç rehberini](../research/README.md) aç.** Önce sentetik testleri çalıştır. Ardından P05 için ücretsiz yerel modelin kendi seçtiği adımlarla bir laboratuvar provası yap ve sonucu kaydet. Gerçek ajan koşusu halen `not_run`. İnsan pilotu ve kör test kapalı.

| Sorumlu | Görevler | Diğer kişiye vereceği çıktı |
| --- | --- | --- |
| Enes | P05 AI ajanı, P07B kalite analizi, P08C geliştirme ajanı koşuları, P10 veri ayrımı, P12 eğitim, P19 doğrulama ve P24 final analiz | Koşu kanıtı, veri ve model sürümleri, doğrulama tablosu, politika JSON’u ve raporun nicel bölümü |
| Can Batu | P01–P04, P05 scripted bot ve ortak tarayıcı araçları, P06, P07A, P08A/B/D, P09, P11, P13–P18, P20–P23, P25–P28 | İzin ve veri altyapısı, sürümlü özellikler, risk API’si, uygulama, testler, kör kayıtlar, birleşik rapor, demo ve teslim |

Can P26 raporunu birleştirir ve P28 paketini hazırlar. Enes P24 çıktısının yöntemini, sınırlarını ve tekrar üretim komutunu verir. Ortak dosyalarda ilgili değişikliği diğer kişi inceler. İnceleme, yazarlık ve araştırma onayı ayrı kaydedilir.

## 2. Veri ve kod devri

- **Can → Enes.** [Ortak DTO](../lib/study/contracts.ts), [özellik sırası](../lib/risk/types.ts) ve [örnekler](../tests/fixtures/study.synthetic.ts) kullanılır. G2 sonrası Enes’e yalnızca özel `development/` içeriği verilir. Katılımcı eşlemesi ve kör veriler Can’da kalır.
- **Enes → Can.** [Eğitim kodu](../research/train.py) ve [eşlik testi](../research/parity.ts) ile politika sürümü, özellik sırası ve eşikleri doğrulanır. Can [mevcut risk motoruna](../lib/risk/score.ts) bağlar. Eksik kanıtta skor `null` kalır.
- **Kör değerlendirme.** Enes P10 ayırma kodunu geliştirir. Can gerçek ayırmayı özel ortamda yürütür ve test kayıtlarını korur. G3 öncesi Enes test girdilerini veya sonuçlarını görmez. G3 sonrası Can P23’ü çalıştırır. Enes kilitli P24 analizini yapar, Can ayrı ortamda tekrarlar.

## 3. Araştırma kapıları

Eski takvim ve kişi başı saatler geçersizdir. Katılımcı hedefleri ve kalite koşulları korunur. Önceki plan Git geçmişinde `a50d8e5:docs/ekip-gelistirme-plani.md` altında bulunur.

- **G1 bekliyor.** Can izin ve bütünlük kanıtlarını, Enes köken bazlı kalite tablosunu hazırlar. İkisi de kontrol eder.
- **G2 bekliyor.** Can veri sürümünü ve kör arşivi kilitler. Enes geliştirme verisinin özetini ve grup ayrımını doğrular. G2 öncesi eğitim yalnız sentetik testlerde yapılır.
- **G3 bekliyor.** Enes validation ile model ve eşikleri seçer. Can API eşliğini ve iki makinedeki akışı kontrol eder. Yazılı karar ve sürüm kilidi öncesi test açılmaz.

Kritik yol: **P01 → P03/P04/P05/P06 → P07/G1 → P08/P10/G2 → P12/P13/P19 → P20/G3 → P23/P24 → P26/P27/P28**. P14'ün erken sözleşmesi, P15'in ilk çalışan grant PR'ı ve P14'ün işlem kontrolü ayrı aşamalardır; aşağıdaki faz bağımlılıkları çevrim oluşturmaz. Panel ve ek doğrulama model eğitimini beklemeden sürümlü fixture'la geliştirilebilir; gerçek entegrasyon ve kabul P13/P15 olmadan tamamlanamaz.

### G1 pilot kararı

Hedef pilot: 8 izinli insan × 2 ziyaret × 3 görev = 48 görev örneği; 3 scripted tarif × 4 ziyaret × 3 görev = 36; erişim/bütçe varsa 2 gerçek ajan yapılandırması × 4 ziyaret × 3 görev = 24. Bunlar hedeflerdir, toplanmış veri değildir.

Geçiş koşulları: kaynak etiketi doğrulanabilen kayıtlar; şemaya uygun batch oranı ≥%95; oturum birleştirmesi/doğru sıra ≥%95; gerekli tarayıcı ve sunucu özelliklerinin bulunurluğu ≥%90; en az üç basit özellikte en az üç farklı sonlu değer ve her sinyal kaynağından en az bir kullanılabilir özellik; tekrar kayıt/replay ve izin geri çekme testlerinin geçmesi. Aynı oranlar her köken için ayrı kontrol edilir; başarısız kayıtlar sessizce atılıp kalite yükseltilmez. Bunlar kalite kabul hedefleridir, tespit doğruluğu değildir.

- **Geçerse:** ana veri toplama açılır. Gerçek eğitim ayrıca G2 gerektirir.
- **Kısmen geçerse:** en çok iki gün gecikme payıyla hatalı toplayıcı düzeltilir; kararsız sinyal çekirdekten çıkarılır, sürüm değişimi kaydedilir. Model karmaşıklığı artırılmaz.
- **İnsan izni/veri yoksa:** yalnız sentetik teknik prova sürer. İnsan ayrımı/genellemesi sonucu iddia edilemez; kapsam ve teslim iddiası danışmanla yeniden onaylanır. AI erişimi olmaması tek başına insan–scripted bot çekirdeğini durdurmaz.

## 4. Veri, etiket, deney ve teknik sınırlar

### Ortak deney alanı ve asgari arayüz

Teknik kapsam ve sürüm sınırları aşağıda yer alır.

- Next.js içindeki `app/research/page.tsx`: aynı üç zararsız görev (sentetik katalogda arama, kişisel veri içermeyen form, örnek oy/işlem). İnsanlar ve bütün otomasyonlar aynı UI/API ve görev sürümünü kullanır. Yeni kullanıcı hesabı/cüzdan zorunluluğu yoktur.
- `lib/study/contracts.ts`: `studySessionId`, `operationId`, `schemaVersion`, artan `seq`, göreli olay zamanları ve yalnız izinli olay alanları. Sunucu kendi alım zamanını da yazar. Katılımcı, controller ve gerçek köken etiketi model girdisi olamaz.
- `app/api/research/events/route.ts`, `lib/server/study-store.ts`: tek Node süreci + yerel SQLite. `node:sqlite` mevcut Node'da bellek denemesiyle erişilebilir, fakat deneysel; P04'te dar adapter, sürüm sabitleme, transaction/restart testi ve kapasite sınırı gerekir. Serverless/çoklu instance veya yeni harici DB servisi çekirdek değildir. Ölçüm verisi `data/study.sqlite` altında **önerilen yeni, Git dışında veri dosyasıdır**.
- [Python analiz araçları](../research/README.md) ayrı sanal ortamda çalışır. Enes eğitim ve validation için scikit-learn kullanır. Çevrimiçi değerlendirme TypeScript içinde kalır.
- `lib/risk/types.ts`, `app/api/research/assess/route.ts`: `assessmentId`, `operationId`, `state`, `automationScore` (yoksa `null`), `reasonCodes`, `featureVersion`, `modelVersion`, kanıt aralığı ve değerlendirme zamanı. Yeni protokolde zaman birimi açıkça milisaniyedir; legacy proof'un saniye/milisaniye alanları topluca değiştirilmez.

Karar durumları `low_risk`, `needs_verification`, `insufficient_evidence` olacaktır. Az/eksik sinyal, model bulunmaması veya uygun olmayan giriş `insufficient_evidence` üretir; sıfır risk/insan etiketi üretmez. Eşikler ve kararsızlık bandı validation'da seçilir. Model çıktısı kalibrasyon kanıtı olmadan kesin olasılık/güven beyanı sayılmaz; bu politika görülmemiş otomasyonu mutlaka yakalama garantisi değildir.

### Toplanacak sinyaller ve izin

- Tarayıcıda normalize hareket/scroll özetleri, odak/görünürlük değişimi, tıklama sırası, tuşlar arası süreler, tamamlama süresi. **Tuş/metin değeri, parola, serbest form içeriği, ekran görüntüsü, kamera/ses ve biyometrik şablon insan verisine alınmaz.** Kimlik/fingerprint üretimi yoktur.
- Sunucuda aynı çalışma oturumunun istek sayısı, zaman aralıkları, tekrar/başarısız istekler ve işlem sırası. Ham IP kalıcı araştırma verisine yazılmaz. UA/cihaz bilgisi gerekiyorsa kaba grup yalnız kalite/alt grup analizi içindir; varsayılan model girdisi değildir.
- Önerilen teknik üst sınırlar: pointer/scroll örneklemesi en çok 10 Hz, batch ≤64 KiB ve ziyaret toplamı ≤1 MiB. İstemci verisi güvenilir kimlik kanıtı değildir; allowlist, sıra/süre kontrolü ve sunucu sinyaliyle karşılaştırma gerekir. Karar anından sonraki cevap/challenge sonucu o kararın özelliğine karışmaz.
- P06'da danışman/üniversitenin izin gerekliliği yazılı netleşir. Gerekli onay olmadan insan pilotu başlamaz. Varsayılan katılım 18+ gönüllü, açık bilgilendirme, zorunluluk/ücret yok; erişilebilirlik ihtiyacı kaydedilecekse ayrıca isteğe bağlı ve ayrıştırılmış olur.
- Katılımcı kimliği ile rastgele katılımcı kodu eşlemesi Can’da, araştırma verisinden ayrı tutulur. Aynı kişi iki ziyaretinde aynı araştırma kodunu kullanır; cookie silmek yeni kişi sayılmaz. İzin geri çekilmesi veriden ve ilgili yeniden üretim paketinden silme/sürüm yenileme işlemini tetikler.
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
| 40 yeni insan × 2 ayrı gün ziyareti × 3 görev = **240 görev örneği** | 24 kişi / 144 örnek | 8 kişi / 48 örnek | 8 kişi / 48 örnek; G2 için ayrılıp kör saklanır |
| 6 scripted controller ailesi × 12 ziyaret × 3 görev = **216 örnek** | 3 aile / 108 örnek | 1 aile / 36 örnek | 2 yeni aile / 72 örnek; G3 sonrası çalıştırılır |
| Erişim varsa 3 gerçek ajan yapılandırması × 10 ziyaret × 3 görev = **90 örnek** | 1 yapılandırma / 30 örnek | 1 / 30 örnek | 1 görülmemiş yapılandırma / 30 örnek; G3 sonrası çalıştırılır |

Bunlar küçük, kontrollü bir fizibilite çalışmasının hedefleridir; istatistiksel güç hesabıyla üretim sertifikasyonu değildir. İnsan hedefi yetişmezse **en az 24 kişi (14/5/5)** ile ancak danışmanın kabul ettiği ön çalışma raporu yapılır; belirsizlik ve geniş aralıklar açık yazılır. Bunun altı gerçek insan genellemesi iddiasını askıya alır. Eğitimde olmayan yalnız iki scripted aile veya tek ajan yapılandırması bütün görülmemiş otomasyon evrenini temsil etmez.

- Pilot katılımcıları nihai testte yer almaz; ana tabloda pilot hariç yeni kişiler sayılır. Pilot verisi yalnız geliştirme/train olarak ayrı işaretlenir.
- Bütün ziyaretler/görev pencereleri **katılımcı bazında** tek split'te kalır. Script/ajan için bütün seed ve jitter türevleri aynı **controller köken grubu** içinde tutulur. Prompt'un küçük varyasyonu bağımsız aile sayılmaz.
- `P10` sabit seed ve grup manifest'i üretir; kişi, session ve controller kesişimi sıfır olmalı. G2'de tutarlı SQLite snapshot'ı ve özellik tablosu hash ile sabitlenir; eğitim canlı değişen DB'yi okumaz. Öğrenilen imputasyon, ölçekleme, özellik seçimi ve model yalnız train'de fit edilir. Grup bazlı CV train içinde kalır. Bu ayrımın gerekçesi [scikit-learn veri sızıntısı rehberi](https://scikit-learn.org/stable/common_pitfalls.html) ve [GroupKFold](http://scikit-learn.org/stable/modules/generated/sklearn.model_selection.GroupKFold) ile uyumludur.
- Validation eşik/kararsızlık bandı ve sınırlı model seçimi içindir; test bu amaçla kullanılmaz. Eşik için ayrı veri kullanma gereği [resmî eşik rehberinde](https://scikit-learn.org/stable/modules/classification_threshold.html) açıklanır.
- Can kör test manifest'ini/verisini ayrı özel klasörde tutar. P12/P19 ve panel geliştirme yalnız train/validation/sentetik veriyi görür. G3 sürüm kilidinden sonra test açılır. Teste bakıldıktan sonra ayar değişirse bu açıkça yeni deney olarak işaretlenir; aynı test üzerinde tekrar tekrar seçilmiş sonuç final sonuç diye verilmez.

### Model, metrik, maliyet ve başarı tanımı

- Önce sabit, açıklanabilir kurallar; sonra imputasyon/ölçekleme + lojistik regresyon. En fazla küçük bir hiperparametre ızgarası train grup-CV'sinde. Karmaşık ağaç/sekans modeli bu veriyle zorunlu değildir. Modelin JSON ağırlık/ölçekleme/özellik sırası dışa aktarımıyla TypeScript inference'ı kullanılır; uzak Python servisi eklenmez.
- Offline Python–TypeScript skoru aynı fixture'larda mutlak fark ≤`1e-6` olmalı. Sayısal skorun sürümü ve kullanılan sinyaller kararla kaydedilir. Gerekçeler gözlenen özelliklerdir; nedensel açıklama veya kanıtlanmış fail etiketi değildir.
- Ana metrikler: insanlarda yanlış otomasyon alarmı/ek doğrulama oranı; otomasyon yakalama oranı; PR-AUC ve sınıf sayıları; belirsiz bırakma oranı ve coverage; ek doğrulama tamamlama/terk ve süre; p50/p95 ek gecikme. Tarayıcı-only, sunucu-only, birleşik; bilinen ve görülmemiş controller; browser/erişilebilirlik grupları ayrı gösterilir.
- Validation'da insan yanlış alarmı için **%5 çalışma hedefi** denenir; ulaşılmazsa gerçekleşen trade-off yazılır. Bu oran gerçekleşmiş sonuç veya teslim garantisi değildir. Görev düzeyi tahminler kişi/controller kümeleriyle bootstrap edilir; kişi düzeyinde en az bir yanlış alarm ayrıca binom güven aralığıyla raporlanır. Küçük insan test grubunda sıfır alarm bile düşük FPR garantisi değildir; bootstrap sıfır aralığıyla kesinlik iddia edilmez.
- Önerilen pilot performans sınırı: aynı makinede toplama kapalı/açık karşılaştırmasında p95 ek server değerlendirme süresi ≤100 ms; ölçüm donanımı/yükü yazılır. Bu bir canlı trafik kapasite iddiası değildir.
- Geçerli harcama izni **0 USD**. Yalnızca ücretsiz ve çevrimdışı yerel ajan provası yapılabilir. Ücretli kullanım için Can’ın önceden açık onayı gerekir.
- Ajan ziyareti başına en çok 30 araç adımı, 180 saniye ve 0 USD; tek eşzamanlı koşu. Token/kullanım ve gerçek maliyet her çağrıda kaydedilir; üst sınırdan önce kesilir, toplu otomatik retry yoktur. Limitte kesilen koşu başarısız/eksik olarak raporlanır; script ile doldurulmaz. Ajan sağlayıcısına yalnız sentetik görev içeriği gönderilir. Üçüncü kişilerin API/web sitelerine toplu istek atılmaz.

## 5. Görev kartları

Kartlar kabul ölçütlerini tanımlar. Önerilen dosya adları ilk tasarıma aittir. Gerçek dosya yolları için [entegrasyon notuna](arastirma-entegrasyonu.md) ve [model rehberine](../research/README.md) bakın. O01–O03 kapsam dışı seçeneklerdir.

### P01 — Deney sözleşmesi ve kapsam kararı

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** tek görev alanı, veri/karar DTO v1, tehdit modeli, etiket kuralları ve blockchain'in bağımsız konumunu yazılı kilitlemek.
- **Repo:** mevcut `README.md`, `docs/mevcut-durum.md`, `lib/eip712.ts`, `contracts/HumanPass.sol`; **önerilen yeni dosyalar:** `docs/study-protocol.md`, `lib/study/contracts.ts`.
- **Ön koşul → bağımlı:** bu plan ve D0 → P03/P04/P05/P06/P10/P13/P14/P16A.
- **Kabul:** alan/etiket/zaman birimleri açık; hiçbir kimlik/etiket model girdisi değil; `insufficient_evidence` ve on-chain bağ sınırı tanımlı; Can ve Enes protokolü gözden geçirmiş.
- **Doğrulama:** örnek sentetik kayıt ve kararın iki kişi tarafından aynı yorumlanması; sözleşme fixture testi.
- **Hedef PR:** P01.1 protokol/karar kaydı, P01.2 yalnız ortak tipler ve fixture; boş gelecek servisleri yok.

### P02 — Mevcut kontrolleri CI'a taşıma

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** mevcut hazırlık kontrollerini tekrar yazmadan PR üzerinde otomatik çalıştırmak.
- **Repo:** mevcut `package.json`, `vitest.config.ts`, `playwright.config.ts`, `.github/CODEOWNERS`; **önerilen yeni dosya:** `.github/workflows/ci.yml`.
- **Ön koşul → bağımlı:** mevcut test komutları ve D0 → bütün kod PR'ları/P20/P21.
- **Kabul:** Node 22.20.0/npm 11.11.0, kilitli kurulum, lint/typecheck/unit/contract/build ve iki E2E modu; gerçek anahtar gerekmez. Aynı `.next`/portu paylaşan E2E modları aynı job'da ardışık veya ayrı izole job'larda çalışır; veri seti artifact'a çıkmaz.
- **Doğrulama:** bir doğru fixture ve kasıtlı hatalı test dalında beklenen CI sonucu; hata düzeltilmeden merge yok.
- **Hedef PR:** tek workflow ve gerekli küçük test çalıştırma notu. Branch protection/required-check ayarları bu PR'ın otomatik işi değildir; yetkili ekip kararına ayrı bırakılır.

### P03 — Ortak görev ekranı ve tarayıcı toplayıcısı

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** insan ve koşucuların aynı görevleri yaptığı, izin sonrası çalışan küçük browser SDK'sı.
- **Repo:** mevcut `app/layout.tsx`, `app/vote/page.tsx`, `components/error-callout.tsx`; **önerilen yeni dosyalar:** `app/research/page.tsx`, `lib/study/browser-collector.ts`, `tests/e2e/research-collection.spec.ts`.
- **Ön koşul → bağımlı:** P01 DTO, P04.1 alım endpoint'i → P05/P07/P08/P11.
- **Kabul:** üç sentetik görev, başlat/durdur/izin geri çekme; sıra ve session bağları; whitelist ve payload limitleri; metin/tuş değeri/kamera yok; sayfadan ayrılma ve çift listener sorunu yok.
- **Doğrulama:** sahte saat/DOM olaylarıyla birim test; izin öncesi istek sayısı sıfır; masaüstü/klavye akışı E2E.
- **Hedef PR:** P03.1 bir görevin çalışan dikey akışı, P03.2 kalan görevler ve toplama yaşam döngüsü. Tüm eski sayfalara SDK yayma yok.

### P04 — Sunucu alımı, oturum ve kalıcı deney kaydı

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** araştırma kayıtlarının restart'ta kaybolmaması ve istemcinin etiket/oturum karıştırmasını önlemek.
- **Repo:** mevcut `lib/server/rate-limiter.ts`, `lib/server/challenge-store.ts`, `.gitignore`; **önerilen yeni dosyalar:** `app/api/research/events/route.ts`, `app/api/research/sessions/route.ts`, `lib/server/study-store.ts`, `tests/api/research-events.test.ts`.
- **Ön koşul → bağımlı:** P01 → P03/P07/P09/P15/P16B.
- **Kabul:** HttpOnly oturum kimliği, şema/boyut/sıra/süre sınırları, tekrar batch idempotency'si; SQLite transaction/restart ve silme yolu; ham IP/PII yok; gerçek veri Git dışında. İstemciden actor etiketi alınmaz.
- **Doğrulama:** bozuk/tekrarlanan/başka session'a ait batch, eşzamanlı istek, restart ve izin silme entegrasyon testleri; boş DB'den kurulum.
- **Hedef PR:** P04.1 session + tek batch kalıcılığı; P04.2 limit/idempotency/silme. Legacy bellek store'larını topluca migrate etme yok.

### P05 — Script/ajan koşucusu ve köken kanıtı

- **Sorumlu / inceleyen:** Enes yerel AI ajanını, Can Batu scripted botları ve ortak araçları geliştirir. Birbirlerinin değişikliklerini incelerler.
- **Amaç / çıktı:** aynı görev alanında tekrar üretilebilir scripted ve erişim varsa gerçek LLM araç döngüsü çalıştırmak.
- **Dosyalar** · [research/runners/agent.ts](../research/runners/agent.ts), [research/runners/run.ts](../research/runners/run.ts), [research/runners/scripted.ts](../research/runners/scripted.ts), [tests/study/runners.test.ts](../tests/study/runners.test.ts)
- **Ön koşul → bağımlı:** P01, P03/P04 ilk dikey akış → P07/P08/P23/P19.
- **Kabul:** seed/controller hash/görev sürümü ve hatalar kaydedilir; test controller'ları train'e karışmaz; agent etiketi gerçek karar çağrısıyla desteklenir; 0 USD ve koşu limitleri uygulanır. API yoksa açık `not_run`, sahte agent yok; anahtar yalnız koşucu ortamında, log/DB/repoda değil.
- **Doğrulama:** aynı seed'de tekrar koşu, API'siz scripted koşu, bütçe/timeout/hata fixture'ları; bir gerçek ajan döngüsünün maliyet kaydı (yetki varsa).
- **Hedef PR:** P05.1 scripted koşucu/manifest; P05.2 küçük agent adapter ve bütçe kesicisi. Genel ajan platformu veya gerçek servis taraması yok.

### P06 — İzin, katılımcı ve pilot hazırlığı

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** izinli ve iki ziyareti aynı kişiye bağlanan pilot/ana katılımcı düzeni.
- **Repo:** mevcut `docs/mevcut-durum.md`, `components/challenges/camera-liveness-challenge.tsx` (kapsam dışında tutma); **önerilen yeni dosyalar:** `docs/consent-template.md`, `docs/study-data-policy.md`, `research/participant-template.csv` (yalnız sentetik örnek).
- **Ön koşul → bağımlı:** P01 ve danışmanın gerekli izin süreci → P07/P08.
- **Kabul:** danışman/izin kapısı net, sekiz pilot gönüllüsü ve ana hedef için davet planı; araştırma kodu, geri çekme ve silme tarihleri; gerçek isim listesi depoda yok.
- **Doğrulama:** sahte katılımcıyla iki ziyaret ve silme provası; formu ikinci ekip üyesi anlayabilmeli.
- **Hedef PR:** yalnız protokol/anonim örnek belgeler; gerçek katılımcı listesi veya otomatik mesaj gönderimi yok.

### P07A — Pilotun API ve oturum güvenilirliği

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** modelden önce tarayıcı→sunucu→kayıt bağının ve bozuk veri davranışının teknik doğrulaması.
- **Repo:** mevcut `tests/api/`, `lib/server/rate-limiter.ts`; **önerilen yeni dosyalar:** `tests/api/research-pilot.test.ts`, `research/pilot-integrity-report.md`.
- **Ön koşul → bağımlı:** P03/P04/P05/P06 kullanılabilir akışı → G1/P08/P13.
- **Kabul:** karışık oturum, tekrar batch, saat kayması, eksik istemci sinyali ve restart ayrı test edilmiş; G1 oranları sayılabiliyor; başarısız veri doğrulanmış insan/başarılı işlem üretmiyor.
- **Doğrulama:** kontrollü hata enjeksiyonu + pilot kayıtlarından etiketsiz bütünlük sorgusu; Enes bağımsız tekrarlar.
- **Hedef PR:** pilot entegrasyon testleri ve ölçüm özeti; risk modeli/başarı oranı eklemek yok.

### P07B — Pilot veri kullanılabilirliği kararı

- **Sorumlu / inceleyen:** Enes / Can Batu.
- **Amaç / çıktı:** öğrenilecek sinyal var mı sorusuna veri kalitesi ve etiket kökeniyle cevap vermek.
- **Dosyalar** · [research/dataset.py](../research/dataset.py), [research/prepare.py](../research/prepare.py), [research/tests/test_dataset.py](../research/tests/test_dataset.py)
- **Ön koşul → bağımlı:** P05/P06/P07A pilot kayıtları → G1/P08/P09/P11/P12.
- **Kabul:** G1'in bütün pay/payda değerleri, köken bazlı eksiklik/başarısızlık, en az üç değişken sinyal, maliyet ve geç/geçme gerekçesi; pilotta model doğruluğu final sonuç gibi sunulmaz.
- **Doğrulama:** Can’ın aynı manifest'ten aynı QC tablosunu üretmesi; G1'deki özellik/değer ve bulunurluk eşiklerinin otomatik sayılması.
- **Hedef PR:** QC betiği ve kimliksiz karar notu; gerçek ham veri commit edilmez.

### P08A–P08D — Ana veri toplama

G1 sonrasında pilot dışından toplam 40 yeni insan, iki ayrı günde 80 ziyaret ve 240 görev hedeflenir. Her kişi yalnız bir kez sayılır. Eksik günler, retler ve başarısız oturumlar ayrıca gösterilir.

| Kart | Sorumlu | Kabul kanıtı |
| --- | --- | --- |
| P08A | Can Batu | İzinli ziyaret ve gün sayımı, geliştirme scripted koşularının kaydı |
| P08B | Can Batu | Tekrar ve eksik ziyaretlerin dökümü, ayrı izinli cihaz ve etkileşim grupları |
| P08C | Enes | Geliştirme ajanı için doğrulanmış karar, araç, kullanım, maliyet ve başarısız koşu kayıtları |
| P08D | Can Batu | Kör arşiv özeti, erişim ayrımı ve geliştirme verisinde test kimliği bulunmadığının kontrolü |

Can ve Enes [veri işlemlerini](../research/manifests/README.md) izler. Kör kayıt paylaşmadan grup sayımlarını çapraz kontrol eder.

### P09 — Sunucu özelliklerini çıkarma

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** istemci davranışından bağımsız zamanlama/tekrar/istek sırası özetleri.
- **Repo:** mevcut `lib/server/rate-limiter.ts`, `app/api/vote/route.ts`; **önerilen yeni dosyalar:** `lib/study/server-features.ts`, `tests/server/study-features.test.ts`.
- **Ön koşul → bağımlı:** P04 kayıt sözleşmesi, P07 QC → P12/P13/P19. Pilot sayımlarından sonra sürümlü özellik çıkarımı yapılır.
- **Kabul:** pencere sınırları ve eksik veri işaretleri deterministik; karar sonrası kayıt/label/IP girdisi yok; çevrimdışı ve sunucu aynı özetleri üretir.
- **Doğrulama:** sabit zamanlı sentetik istek dizileri ve karar anından sonraki olayları dışlama testi.
- **Hedef PR:** sayımlar/zamanlama, ardından parity/eksik veri testleri; fingerprint veya yeni trafik servisi yok.

### P10 — Veri sürümü, grup ayrımı ve değerlendirme iskeleti

- **Sorumlu / inceleyen:** Enes / Can Batu.
- **Amaç / çıktı:** veri öğrenmeden önce doğru manifest ve sızıntı kontrollerini kurmak.
- **Dosyalar** · [research/snapshot.ts](../research/snapshot.ts), [research/dataset.py](../research/dataset.py), [research/prepare.py](../research/prepare.py), [research/tests/test_dataset.py](../research/tests/test_dataset.py)
- **Ön koşul → bağımlı:** P01/P06; gerçek manifest kilidi için P08 → G2/P12/P19/P23/P24.
- **Kabul:** tutarlı snapshot ve export; kişi/session/controller kesişimi sıfır; pilot test dışında; seed/dataset/özellik hash'i ve sayılar sürümlü; tanımsız/mükerrer grupta işlem hata verir.
- **Doğrulama:** kasıtlı kişi/oturum sızıntısı fixture'ı başarısız olmalı; aynı girdiden aynı manifest üretilmeli.
- **Hedef PR:** P10.1 sentetik veri üzerinde snapshot/split/manifest CLI ve testler; P10.2 gerçek veri manifest kilidi. P08, P10.1 taslağını bekler; P10.2 ise P08'i bekler. P12 öncesi öğrenilmiş model yok.

### P11 — Tarayıcı özelliklerini kaliteyle sabitleme

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** pilotun gerçekten kullanılabilir browser özetlerini sürümlemek.
- **Repo:** mevcut `components/challenges/reaction-challenge.tsx`; **önerilen yeni dosyalar:** `lib/study/browser-features.ts`, `tests/sdk/browser-features.test.ts`.
- **Ön koşul → bağımlı:** P03/P07B → P12/P13/P19.
- **Kabul:** en az üç kullanılabilir özet + eksiklik maskesi; tuş değeri/kimlik/future leakage yok; klavye-only insan eksik mouse yüzünden otomatik bot sayılmaz.
- **Doğrulama:** mouse/klavye/arka plan sekme fixture'ları ve veri alanı allowlist testi.
- **Hedef PR:** küçük extractor + parity fixture; karmaşık davranış modeli değil.

### P12 — İlk kurallar ve temel öğrenilmiş model

- **Sorumlu / inceleyen:** Enes / Can Batu.
- **Amaç / çıktı:** tekrarlanabilir insan–otomasyon baseline karşılaştırması ve JSON inference paketi.
- **Dosyalar** · [research/train.py](../research/train.py), [research/parity.ts](../research/parity.ts), [research/requirements.txt](../research/requirements.txt), [research/tests/test_train.py](../research/tests/test_train.py)
- **Ön koşul → bağımlı:** G1 ve G2, P09/P11 dondurulan özellikleri → P13/P19/P24.
- **Kabul:** kural ve lojistik baseline; imputasyon/ölçek train-only; grup CV; model/özellik sırası/hash dışa aktarımı; test verisi okunmaz. İyileşme yoksa saklanmaz, açık raporlanır.
- **Doğrulama:** sızıntı fixture'ı, sabit seed tekrar üretimi ve ilk Python/TS karşılaştırması.
- **Hedef PR:** P12.1 offline baselinelar; P12.2 yalnız seçilen basit modelin export'u. Yeni ML servisi yok.

### P13 — Risk API'si ve belirsizlik politikası

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** sürümlü skor/gerekçe ve üç durumlu kararın gerçek sunucu yolunda üretilmesi.
- **Repo:** mevcut `lib/env.ts`, `components/error-callout.tsx`, `app/api/proof/status/route.ts` (ayrı legacy yol); **önerilen yeni dosyalar:** `lib/risk/types.ts`, `lib/risk/score.ts`, `app/api/research/assess/route.ts`, `tests/api/assess.test.ts`.
- **Ön koşul → bağımlı:** P01/P07, gerçek inference için P09/P11/P12; final eşikler P19 → P14/P16/P20/P23.
- **Kabul:** eksik sinyal/modelde `insufficient_evidence`; sürüm/gerekçe/window kaydı; Python/TS farkı ≤`1e-6`; eski on-chain proof yeni risk cevabı yerine geçmiyor. Model modu kapalıysa `rules-v1` açıkça etiketli.
- **Doğrulama:** bozuk/az/çelişkili sinyal, model yokluğu ve normal fixture; latency karşılaştırması; test setiyle ayar yok.
- **Hedef PR:** P13.1 API/kural/kararsızlık; P13.2 export loader ve parity. Göstermelik sabit insan cevabı yok.

### P14 — İşleme bağlanan sunucu kontrolü

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** yalnız bir laboratuvar işleminin risk/ek doğrulama politikasına göre işlenmesi; başka işleme grant taşınamaması.
- **Repo:** mevcut `app/api/vote/route.ts`, `lib/eip712.ts` (doğrudan yeniden amaçlandırılmaz); **önerilen yeni dosyalar:** `lib/study/operation.ts`, `app/api/research/actions/route.ts`, `tests/api/research-action.test.ts`.
- **Ön koşul → bağımlı:** P14.1 sözleşme taslağı P01'i bekler; P14.2 kodu P13 ve P15.1 çalışan grant kaydını bekler → P17/P20/P21. P15 yalnız erken P14.1'e bağımlıdır, P14.2'ye değil.
- **Kabul:** operation/session/action/payload özeti ve expiry bağları; düşük risk dışındaki işlem geçerli grant ister; farklı payload/oturum/replay reddedilir; grant tüketimi ve işlem transaction içinde tek seferliktir.
- **Doğrulama:** iki eşzamanlı commit, farklı işlem/gövde, expiry ve servisin kullanılamaması testleri.
- **Hedef PR:** P14.1 küçük protokol kararı; P14.2 tek korunmuş laboratuvar eylemi. Legacy vote/rewards'u topluca taşıma yok.

### P15 — Ek doğrulama oturumu ve tek kullanımlık grant

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** gerekli işlem için kısa süreli challenge/grant; cüzdan veya blockchain gerektirmeyen araştırma yolu.
- **Repo:** mevcut `lib/server/challenge-store.ts`, `lib/server/challenge-schema.ts`, `components/challenges/number-sequence-challenge.tsx`; **önerilen yeni dosyalar:** `app/api/research/step-up/start/route.ts`, `app/api/research/step-up/verify/route.ts`, `lib/server/step-up-store.ts`.
- **Ön koşul → bağımlı:** P04, P07A, P14.1 → P14.2/P17/P20.
- **Kabul:** server nonce, ≤120 s expiry, deneme sınırı; grant rastgele opak değer olarak üretilir, DB'de özeti tutulur; operation/session/payload bağları ve atomic tek kullanım; hata durumunda otomatik onay yok. Challenge geçişi eğitim etiketi veya güçlü insan kanıtı sayılmaz.
- **Doğrulama:** replay/eşzamanlılık/yanlış operation ve izin silme testleri; kapalı blockchain ile gerçek API entegrasyonu.
- **Hedef PR:** P15.1 çalışan kayıt/start/verify yolu; P15.2 yarış/expiry testleri. Kamera veya yeni Solidity doğrulaması eklenmez.

### P16A — Karar panelinin arayüzü

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** oturum/işlem bazında karar listesi ve gerekçeli ayrıntı görünümü.
- **Repo:** mevcut `app/activity/page.tsx`, `app/status/page.tsx`, `components/status-badge.tsx`; **önerilen yeni dosyalar:** `app/research/review/page.tsx`, `components/research/decision-detail.tsx`.
- **Ön koşul → bağımlı:** P01 karar DTO'su; fixture ile başlanır, gerçek kabul P13/P16B'yi bekler → P18/P20/P22.
- **Kabul:** filtrelenebilir karar listesi; işlem, gerekçe, kullanılan/eksik sinyaller, model/özellik sürümü ve belirsizlik açık; loading/error/empty durumları; ham PII/gerçek kişi adı yok. Erişim varsayılanı yerel araştırmacıdır; kamuya açık admin ürünü değil.
- **Doğrulama:** sentetik düşük risk/belirsiz/ek doğrulama fixture'ları ve operasyondan ayrıntıya E2E; diğer ekip üyesi aynı kararı/gerekçeyi bulabilmeli.
- **Hedef PR:** liste/detay, ardından gerçek API bağlantısı; geniş dashboard tasarım sistemi yok. UI öncesi AGENTS gereği referans kontrolü yapılır; bu planlamadaki Lazyweb taraması zayıf/komşu sonuç verdi, doğrulanmış yerleşim kanıtı sayılmadı.

### P16B — Karar/audit kaydı ve panel API'si

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** panelin uydurma simülatör verisi yerine gerçek araştırma kararlarını okuması.
- **Repo:** mevcut `app/api/activity/route.ts`, `lib/server/proof-cache.ts` (legacy ayrımı); **önerilen yeni dosyalar:** `lib/server/assessment-store.ts`, `app/api/research/decisions/route.ts`.
- **Ön koşul → bağımlı:** P04 ve P01; gerçek karar yazımı P13 → P16A/P20/P21.
- **Kabul:** append edilen kararın assessment/operation/model/feature sürümü yeniden okunur; filtre/sayfalama; test holdout panelden geliştirme aşamasında görünmez; kullanıcı gövdesiyle audit kararı değiştirilemez.
- **Doğrulama:** restart, yetkisiz/bozuk filtre ve başka session kaydı; gerçek karar-fixture ayrımı entegrasyon testi.
- **Hedef PR:** audit store, ardından salt okunur panel API'si. Yeni genel kullanıcı/rol yönetimi ürünü yok.

### P17 — İşleme özel doğrulamanın kullanıcı akışı

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** belirsizlik ve ek doğrulamanın ceza/kalıcı insan etiketi gibi sunulmadığı tek işlem akışı.
- **Repo:** mevcut `app/verify/page.tsx`, `components/challenges/number-sequence-challenge.tsx`, `components/error-callout.tsx`; **önerilen yeni dosya:** `components/research/step-up.tsx`.
- **Ön koşul → bağımlı:** P14.1/P15 fixture; gerçek kabul P13/P14.2/P15 → P18/P20/P22.
- **Kabul:** hangi işlem için istendiği, belirsizlik ve yeniden deneme/iptal açık; çift tıklama iki commit üretmez; eski grant/geri tuşu/expiry güvenli; blockchain bağlantısı olmadan çalışır.
- **Doğrulama:** low-risk, eksik kanıt, challenge doğru/yanlış/expired, iptal ve API hatası E2E.
- **Hedef PR:** mevcut küçük challenge bileşenini kullanan akış + testler; ayrı yeni challenge kataloğu yok.

### P18 — İnsan hata yükü ve cihaz/erişilebilirlik kontrolü

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** sistemi kullanamayan insanları otomasyon diye cezalandırma riskini ve challenge yükünü görünür kılmak.
- **Repo:** mevcut `tests/e2e/unconfigured.spec.ts`, `components/error-callout.tsx`; **önerilen yeni dosya:** `tests/e2e/research-accessibility.spec.ts`.
- **Ön koşul → bağımlı:** P16A/P17 ilk sürümü → P20/P22/P25.
- **Kabul:** klavye-only, yavaş ağ/eksik mouse ve mobil dar görünüm; belirsizlikte kalıcı engel veya kesin bot etiketi yok; challenge süresi/terk kaydı ölçülebilir.
- **Doğrulama:** aynı fixture ile mouse ve klavye akışları; performans/fairness sonucu iddiası yerine gözlenen sınırlılık kaydı.
- **Hedef PR:** hata metni/erişilebilirlikte küçük düzeltmeler ve test; tasarım yenilemesi yok.

### P19 — Validation, ablation ve sınıf ayrımı fizibilitesi

- **Sorumlu / inceleyen:** Enes / Can Batu.
- **Amaç / çıktı:** baselineları aynı split'te kıyaslayıp eşik/kararsızlık bandını ve iddia sınırını kilitlemek.
- **Dosyalar** · [research/train.py](../research/train.py), [research/tests/test_train.py](../research/tests/test_train.py), [docs/deney-sonuclari.md](../docs/deney-sonuclari.md)
- **Ön koşul → bağımlı:** P10/P12/P13 parity → G3/P23/P24/O03.
- **Kabul:** iki baseline × browser/server/fused karşılaştırması; insan alarmı–coverage trade-off'u ve gerekçeli seçim; controller artefaktı kontrolü; klasik/AI ayrımı yeterli değilse açık karar. Holdout okunmaz.
- **Doğrulama:** manifest ve model hash'leriyle aynı validation tablosu; Can ikinci çalıştırmayı kontrol eder.
- **Hedef PR:** deney betikleri + sürüm/karar kaydı; en iyi görünen test sonucuna göre model seçme yok.

### P20 — Çekirdeği birleştirme ve özellik dondurma

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** gerçek araştırma yolu tek işlemde risk→gerekçe→ek doğrulama→commit→audit olarak tamamlanır.
- **Repo:** mevcut `tests/e2e/`, `app/health/page.tsx`; **önerilen yeni dosya:** `tests/e2e/research-flow.spec.ts`.
- **Ön koşul → bağımlı:** P13/P14/P15/P16/P17/P18/P19 → G3/P21/P22/P23.
- **Kabul:** blockchain kapalıyken gerçek backend akışı; hatada işlem yok; sürümler sabit; bütün parçalar `main` üzerinde birleşmiş. Fixture'la geçen panel tek başına kabul değil.
- **Doğrulama:** iki ayrı ekip makinesinde aynı senaryo ve eski demo regresyonu.
- **Hedef PR:** yalnız entegrasyon düzeltmesi ve dikey E2E; yeni kapsam/altyapı yok.

### P21 — Sistem güvenilirliği ve regresyon kapısı

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** final pakette replay, veri bağları ve legacy davranışların bozulmadığını doğrulamak.
- **Repo:** mevcut `tests/api/challenge-verify.test.ts`, `tests/api/health.test.ts`, `test/HumanPass.test.ts`, `lib/server/proof-receipt.ts`; **önerilen yeni dosya:** `tests/api/research-regression.test.ts`.
- **Ön koşul → bağımlı:** P20/G3 → P26/P27/P28.
- **Kabul:** yarış/replay, izin silme, yanlış işlem, bozuk veri/model yokluğu ve restart testleri; eski testler kaldırılmadan geçer. Sorunlar test kapatarak çözülemez.
- **Doğrulama:** CI + veri içermeyen temiz kurulum; kritik hata listesi kapalı veya açık engel olarak kayıtlı.
- **Hedef PR:** dar hata düzeltmesi ve regresyon; dondurma sonrası yeni ürün özelliği yok.

### P22 — Uçtan uca kullanıcı testi

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** gerçek araştırma API'siyle masaüstü/mobil hata ve kullanıcı akışlarını sınamak.
- **Repo:** mevcut `playwright.config.ts`, `tests/e2e/demo.spec.ts`, `tests/e2e/unconfigured.spec.ts`; **önerilen yeni dosya:** `tests/e2e/research-flow.spec.ts`.
- **Ön koşul → bağımlı:** P18/P20 → P25/P26/P27.
- **Kabul:** aynı sonucun listeden ayrıntıya izlenmesi; izin, low-risk/unknown/step-up, çift işlem ve kapanan oturum senaryoları; gerçek backend ile test edildiği açık, LLM/RPC mock'ları ayrıca etiketli.
- **Doğrulama:** headless tarayıcı ve bir manuel klavye provası; app hatası/false-success sıfır açık engel.
- **Hedef PR:** E2E kapsamı ve küçük kullanıcı akışı hataları; yeni ekran yok.

### P23 — Kör ve görülmemiş otomasyon testi

- **Sorumlu / inceleyen:** Can Batu / Enes (yalnız G3 sonrasında).
- **Amaç / çıktı:** eğitim controller'larını jitter ile çoğaltmak yerine ayrılmış iki scripted aile ve bir agent yapılandırmasında bağımsız test.
- **Repo:** mevcut `tests/e2e/` yaklaşımı; **önerilen yeni dosyalar:** `research/runners/holdout.ts`, `research/holdout-manifest.schema.json`.
- **Ön koşul → bağımlı:** P05/P10, G3 sürüm kilidi → P24/P26.
- **Kabul:** iki ayrılmış controller'ın tasarım/kod kökeni train'den farklı; koşular aynı görev/sinyal bütçesiyle; başarısız/timeout koşular ve gerçek agent erişim durumu sayılmış; kilit hash'i değişmemiş.
- **Doğrulama:** Enes yalnız nihai çalıştırmada manifest kesişimini ve hash'leri kontrol eder; değiştirilmiş modeli tekrar deneyip en iyiyi seçmek yok.
- **Hedef PR:** koşucu kodu, sentetik manifest ve anonim toplu özet; gerçek katılımcı holdout'u Git dışında.

### P24 — Final analiz ve tekrar üretim

- **Sorumlu / inceleyen:** Enes / Can Batu.
- **Amaç / çıktı:** başarıyı varsaymadan nihai metrikler, güven aralıkları, ablation ve başarısızlık analizi.
- **Dosyalar** · [research/evaluate.py](../research/evaluate.py), [research/tests/test_reproduce.py](../research/tests/test_reproduce.py), [docs/deney-sonuclari.md](../docs/deney-sonuclari.md)
- **Ön koşul → bağımlı:** P19 kilidi + P23 + kör insan verisi → P26/P27/P28.
- **Kabul:** pay/payda ve grup sayıları; insan yanlış alarmı/kararsızlık/coverage; bilinen–görülmemiş ve köken kırılımları; CI'lar; başarısız koşular; maliyet/gecikme; bir komutla aynı tablolar. Sonuç yoksa sayı uydurulmaz.
- **Doğrulama:** Can ayrı ortamda üretir ve Enes’in tablolarını raporla karşılaştırır.
- **Hedef PR:** değerlendirme/anonim sonuçlar; ham veri ve tekrar eğitimle test iyileştirmesi yok.

### P25 — Kullanıcı/izin yöntemi ve sınırlılık bölümü

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** katılım, erişilebilirlik, görev yükü, izin ve geri çekme işlemlerinin rapora hazır yöntemi.
- **Repo:** mevcut `docs/mevcut-durum.md`; **önerilen yeni dosya:** `docs/study-methods.md`.
- **Ön koşul → bağımlı:** P06/P08/P18/P22 → P26.
- **Kabul:** hedef ve gerçekleşen katılımcı sayıları ayrı; eksik/çekilen veriler sayılmış; yöntem ve örneklem sınırı açık; gerçek isim yok.
- **Doğrulama:** manifest sayımları ve izin/silme prosedürü çapraz kontrolü.
- **Hedef PR:** yalnız yöntem ve sınırlılık metni.

### P26 — Bitirme raporu ve iddia kontrolü

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** problem, yöntem, mimari, veri/etik, baselinelar, sonuç ve sınırları birleştiren rapor.
- **Repo:** mevcut `README.md`, `docs/mevcut-durum.md`; **önerilen yeni dosya:** `docs/bitirme-raporu.md`.
- **Ön koşul → bağımlı:** yöntem taslağı P01/P25 ile başlayabilir; final P21/P24'ü bekler → P28.
- **Kabul:** her sonuç bir koşu/veri/model sürümüne bağlı; hedef/sonuç ve mock/gerçek ölçüm ayrılmış; AI/çok hesaplı genelleme ile blockchain sınırlılıkları açık; test sayıları tespit doğruluğu sayılmıyor.
- **Doğrulama:** her tablo için manifest ve komut kontrolü; başka bir üye metinden aynı deney sonucuna ulaşabiliyor.
- **Hedef PR:** bölüm bazlı küçük dokümantasyon PR'ları; akademik biçime son dönüşüm ayrı teslim çıktısıdır.

### P27 — Tekrar kurulabilir demo ve paket

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** internete veya gerçek katılımcı verisine ihtiyaç duymayan dürüst final gösterimi ve paket manifest'i.
- **Repo:** mevcut `README.md`, `package.json`, `tests/e2e/`; **önerilen yeni dosyalar:** `docs/demo-senaryosu.md`, `research/fixtures/demo.synthetic.json`, `docs/teslim-manifesti.md`.
- **Ön koşul → bağımlı:** P20/P21/P22/P24 → P28.
- **Kabul:** sentetik kayıttan replay açıkça etiketli; gerçek API ile bir canlı yerel işlem de gösterilir; hiçbiri gerçek zamanlı bot başarısı diye sunulmaz. Blockchain demosu ayrı ve yapılandırma yoksa atlanır; hata/unknown örneği görünür.
- **Doğrulama:** başka makinede kurulum/prova; anahtar/ham veri paket içinde değil.
- **Hedef PR:** demo fixture'ı, komut/senaryo ve dar kurulum hataları; yeni dağıtım altyapısı yok.

### P28 — Final prova, arşiv ve teslim

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** sürümü belli, raporuyla uyumlu ve tekrar açılabilir teslim.
- **Repo:** mevcut `README.md`; **önerilen yeni dosyalar:** `docs/teslim-kontrol-listesi.md`, `docs/teslim-manifesti.md`.
- **Ön koşul → bağımlı:** P21/P24/P26/P27 → final teslim.
- **Kabul:** temiz makine komutları, rapor/slide/demo sürümleri ve bilinen sorunlar tutarlı; herkes mimari/deney/sınır sorularını cevaplayabiliyor; veri silme sorumlusu/tarihleri atanmış.
- **Doğrulama:** Tam prova, dosya özeti kontrolü ve teslim kaydı. Yeni özellik ve test sonucuna göre model değişikliği yok.
- **Hedef PR:** teslim belgeleri ve yalnız zorunlu düzeltme; gerçek verili arşiv Git'e eklenmez.

### O01 — Koordineli çok hesaplı kullanım (koşullu)

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** aynı kontrollü operatörün çoklu takma hesap/oturumlarını, benzer zamanda gelen bağımsız insan oturumlarından ayırmayı deneyen küçük çalışma.
- **Repo:** mevcut `lib/server/vote-store.ts`, `app/simulator/page.tsx` (simülasyon ayrımı); **önerilen yeni dosya:** `research/scenarios/coordinated.ts`.
- **Ön koşul → bağımlı:** G1/G2 ve P20 çekirdeği erkenden geçmiş; ≥6 serbest ekip saati → yalnız P26 ek bölüm.
- **Kabul:** koordineli ve benzer yoğunluklu bağımsız kontrol grubu, bilinen operatör etiketi; ağ/IP eşitliği insan/kimlik kanıtı değil; yanlış alarm ve kısıtlar sayılmış.
- **Doğrulama:** aynı toplam istek hacminde iki koşul; yalnız kendi laboratuvarı.
- **Hedef PR:** bir koşucu + anonim analiz notu. Genel fraud graph/Sybil ürünü yok; çekirdek tamamlanmadan açılmaz.

### O02 — LLM API'sinden sistematik veri toplama (koşullu)

- **Sorumlu / inceleyen:** Can Batu / Enes.
- **Amaç / çıktı:** sentetik bir cevap korpusunda normal sorgu ve kontrollü sıralı/bulk sorgu davranışını sunucu sinyalleriyle incelemek.
- **Repo:** mevcut `lib/server/rate-limiter.ts`; **önerilen yeni dosya:** `research/scenarios/llm-collection.ts`.
- **Ön koşul → bağımlı:** P20 ve maliyet izleme; ≥6 serbest saat → yalnız P26 ek bölüm.
- **Kabul:** yerel deterministik mock korpus ana deneydir; gerçek model çağrısı varsa ayrı ve bütçeli. Bulk davranışı ile gerçekten veri elde etme başarısı ayrı ölçülür; model extraction/LLM koruması çözüldü denmez.
- **Doğrulama:** aynı sorgu hacminde normal/bulk kontrolü; hiçbir üçüncü taraf API'sine tarama yok.
- **Hedef PR:** tek kontrollü senaryo ve anonim sonuç notu; yeni gateway/modül/ürün ekranı yok.

### O03 — Scripted bot–AI ajanı üçüncü sınıfı (koşullu)

- **Sorumlu / inceleyen:** Enes / Can Batu.
- **Amaç / çıktı:** ikili çekirdekten ayrı, köken ayrımının mümkün olup olmadığını araştırmak.
- **Repo:** mevcut `docs/mevcut-durum.md`; **önerilen yeni dosya:** `research/agent-type-experiment.py`.
- **Ön koşul → bağımlı:** P19 veri yeterlilik kararı; en az üç bağımsız AI train controller grubu + ayrı validation/test grupları, benzer scripted çeşitliliği ve ≥8 serbest saat → P26 ek bölüm.
- **Kabul:** grup ayrımı ve macro-F1/confusion/abstention; sağlayıcı/prompt etiketinin feature'a sızmadığı kontrol; başarısızlık da sonuç. Ana veri hedefindeki tek AI train grubu tek başına bu eşiği sağlamaz; varsayılan olarak ek veri yoksa ertelenir.
- **Doğrulama:** köken gruplu train-CV/validation; ayrı kilitli test. Ana insan–otomasyon teslimini bekletmez.
- **Hedef PR:** küçük baseline analiz betiği ve sınırlılık; yeni ürün kararı veya karmaşık model yok.

## 6. Çalışma düzeni ve açık kararlar

- Her kişi kendi Git kimliğini kullanır. Can’ın dalları `can/` ile başlar. Her değişiklik tek bir iş ve ilgili testleri kapsar. Paylaşmadan önce Git durumunu ve ortak tabanı doğrulayın.
- D0 açık. Enes’in teknik incelemesi Can’ın değişikliklerine ikinci bir bakış sağlar. GitHub onay kuralları ve CODEOWNERS ayrıca geçerlidir. Ekip dağılımı GitHub izinlerini değiştirmez.
- İzin, saklama, silme ve kurum koşullarını Can danışmanla netleştirir. Onay gelmeden insan verisi toplanmaz. Blockchain demosu bağımsız kalır.
- Her değişiklikte ilgili testleri, sürümü, veri kaynağını, gizlilik etkisini ve bilinen sınırları kaydedin. [Teslim kontrol listesi](teslim-kontrol-listesi.md) son teknik provayı tanımlar. G3 sonrasında test sonuçlarına göre model veya eşik değiştirilemez.
