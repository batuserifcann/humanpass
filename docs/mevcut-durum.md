# Mevcut durum — 17 Kasım 2026

Bu not hackathon kodunun başlangıç durumunu açıklar. Ürün hedefleri, kaynak kodda tamamlanmış özellikler olarak değerlendirilmez.

## Bileşenler

| Bileşen | Mevcut davranış / sınır |
| --- | --- |
| Next.js App Router + React | Landing, rehberli demo, doğrulama, durum, aktivite, humans, simulator, developer ve health ekranları. |
| Cüzdan katmanı | Wagmi, RainbowKit, React Query; Browser Wallet ve isteğe bağlı WalletConnect. Monad Testnet'e ağ geçişi. |
| Challenge API | Sayı dizisi, refleks, yazma, soru ve kamera türleri; nonce, 120 saniye süre, 3 deneme, EIP-712 cüzdan imzası ve tüketilmiş challenge kontrolü. |
| Verifier | Sunucu anahtarıyla `issueHumanProof(user, 600)` gönderir. Eksik ayarlar veya hata durumunda simüle edilmiş başarı üretmez. |
| HumanPass sözleşmesi | Yetkili verifier'ın verdiği süreli adres proof'u; `isHuman`, `getHumanUntil`, revoke ve owner tarafından verifier değişimi. Mevcut deploy sınırı 900 saniye. |
| Consumer sözleşmesi | `HumanProtectedAction`, `IHumanPass` üzerinden proof okuyan örnektir; uygulama demo işlemleri bu sözleşmeye gönderilmez. |
| TypeScript SDK / aktivite | Zincir durumunu ve proof olaylarını okur. RPC hatası doğrulanmış proof veya başarılı boş geçmiş sayılmaz. SDK ayrı yayımlanmış paket değildir. |
| Oylama | Kullanıcı oy mesajı imzalar; sunucu proof kontrolü yapıp süreç belleğine oy kaydeder. Zincir üstü anket değildir. |
| Ödüller | Süreç belleğinde örnek kahve kuponu üretir; gerçek ödül teslimi veya token transferi yoktur. Claim API'si proof sahibi adres ister ama cüzdan sahipliği imzası istemez; üretim yetkilendirmesi değildir. |
| Humans | Bu sunucu sürecinin proof önbelleğinden beslenir; zincirdeki tüm insanları, tüm verifier'ları veya revoke durumunu eksiksiz temsil etmez. |
| Simulator | Rastgele üretilen sunum olayları ve etiketler; gerçek bot/ajan saldırısı, tespiti veya ölçülmüş başarı oranı değildir. |
| Kamera | Tarayıcıda yüz/baş hareketi kontrolü, harici jsDelivr model yüklemesi. Sunucu kamera kanıtını doğrulamaz; geçerli cüzdan imzası ve kamera challenge oturumuna güvenir. Gerçek kamera başarısı bu çalışma kapsamında doğrulanmadı. |

Kalıcı veritabanı, kuyruk, ML eğitim/veri toplama hattı veya davranış temelli risk motoru yok. Mevcut kamera kütüphanesinin modeli, gelecekteki otomasyon risk sınıflandırıcısı değildir.

## Başlangıç düzeltmeleri

- Node sürümü ve kilitli kurulum yolu belirtildi; `start` eklendi, `demo` aynı build yoluna bağlandı.
- Tip kontrolü TypeChain üretimini otomatik yapar. Sözleşme derleyicisi/EVM hedefi değiştirilmedi.
- Next.js ve Hardhat `.env.local` kullanır. Kullanılmayan chain/duration ayarları örnekten çıkarıldı; gerçek süre davranışı korundu.
- Cüzdan bağlantı sağlayıcısı eklendi; proje kimliği olmadan Browser Wallet kullanılabilir. WalletConnect isteğe bağlıdır.
- Sunucu RPC ayarı uygulanır; eksik yapılandırma ve RPC hataları açıklayıcı yanıt verir. Yapılandırılmamış ekranlarda sonsuz proof bekleme durumu gösterilmez.
- Yapılandırma/gas hatasını simüle edilmiş başarıya çeviren yol kaldırıldı.
- Health, uygulama erişimini (`app.ready`) ve blockchain hazırlığını (`blockchain.ready`) ayırır. HTTP 200 tek başına blockchain hazırlığı değildir.
- Rastgele challenge testleri deterministik hale getirildi; kontrol yapmadan geçen erken dönüşler kaldırıldı. Sayfa taramaları bağımsız E2E testlerine ayrıldı.

## Proof doğrulamasının sınırı

Başarılı API yanıtı için şu kontroller yapılır:

1. Oturum, cüzdan, nonce, süre, challenge cevabı ve EIP-712 imzası doğrulanır.
2. Sunucu RPC'sinin chain ID'si gönderimden önce ve receipt sonrasında 10143 olmalı; işlemdeki chain ID de eşleşmeli.
3. Receipt başarılı olmalı; receipt ve sorgulanan işlem hash'i bu istek için gönderilen hash ile aynı olmalı.
4. İşlem ve receipt hedefi beklenen sözleşme, göndereni sunucunun verifier adresi olmalı. İşlem girdisi tam olarak ilgili kullanıcı için `issueHumanProof(user, 600)` olmalı.
5. Receipt içindeki `HumanProofIssued` olayı beklenen sözleşmeden gelmeli; kullanıcı, işlem hash'i ve blok bilgileri eşleşmeli. Tek bir eşleşen issuance olayı bulunmalı; kaldırılmış olay kabul edilmez.
6. Olayın süresi aynı blok zamanına göre 600 saniye olmalı. Blok hash/numarası, işlem ve receipt ile eşleşmeli.

API'nin `validUntil` alanı olaydan alınan Unix **saniyesidir**. Mevcut süreç içi önbellek ve `/api/humans/live` milisaniye kullandığı için dönüşüm önbellek sınırında yapılır. Challenge `issuedAt` / `expiresAt` alanları da mevcut imza protokolünde milisaniyedir.

**Sözleşme `challengeId`, nonce, kullanıcı imzası veya istek hash'i almaz ve olaya yazmaz.** Bu nedenle olayın belirli bir challenge'a bağı zincir üzerinde bağımsız olarak kanıtlanamaz. Sunucu bu ilişkiyi imzalanmış oturum ve o istek için gönderdiği işlemin hash'i üzerinden kurar. Aynı kullanıcıya daha sonra verilen başka bir proof tek başına eski challenge'ın kanıtı değildir. Bu sınırlılık yeni sözleşme veya kalıcı istek kayıt sistemi eklenerek çözülmedi.

RPC'den gelen yanıtlar güvenilen veri kaynağıdır; bu kontroller bir light client veya kriptografik receipt kanıtı değildir. Bir receipt kalıcı finality garantisi sunmaz. RPC kesintisi/zaman aşımından sonra işlem zincirde başarılı olmuş olabilir; API o durumda başarı veya önbellek kaydı üretmez. Yeniden denemeden önce tx hash ve zincir durumu incelenmeli. Süreç yeniden başlatılınca challenge→işlem ilişkisi ve önbellek korunmaz.

## Bilinen sınırlar ve açık kararlar

- Challenge'lar demo kalitesinde sinyallerdir. Kamera istemcisine ve refleks zaman damgasına güvenilir; otomasyonla geçilemezlik iddiası yoktur.
- Challenge, proof önbelleği, oylar, kuponlar ve rate limitler süreç belleğinde tutulur. Yeniden başlatma ve birden çok instance tutarlılığı yoktur. Eşzamanlı challenge doğrulama/verifier nonce yönetimi üretim garantisi vermez.
- Aktivite okuması sınırlı blok aralığı ve daha küçük fallback aralığı kullanır; eksiksiz tarihçe/indexer değildir.
- Blockchain'in yeni sürümdeki rolü; insan/klasik otomasyon/ajan ayrımının tehdit modeli ve başarı ölçütleri; toplanacak verinin gizlilik/izin/saklama sınırları ekipçe kararlaştırılmalı.
- Davranış analizi, risk skoru, belirsizlik yönetimi, işleme özel doğrulama, koordineli hesap kullanımı ve LLM veri toplama tespiti gelecekteki hedeflerdir. Bu çalışmada bunlara servis iskeleti veya görev dağılımı eklenmedi.
- `info.md`, eski hackathon tasarım notudur; mevcut özelliklerin doğrulama kaynağı değildir. `scripts/deploy-monad.ts` kullanılmayan placeholder'dır; gerçek mevcut deploy komutu `deploy:monad` ile `deploy-humanpass.ts` dosyasını çalıştırır. ABI'nin JSON ve TypeScript kopyaları mevcut derlenmiş sözleşmeyle eşleşir; ABI export betiği otomatik build adımı değildir.

## Doğrulama kaydı

Node 22.20.0 / npm 11.11.0 ile aşağıdaki kontroller yapıldı. Test verileriyle geçen akışlar, gerçek testnet proof işleminin doğrulanması anlamına gelmez.

| Kontrol | Sonuç |
| --- | --- |
| Temiz `npm ci` (mevcut indirme önbelleğiyle `--offline`) | Başarılı; bağımlılık sürümleri değiştirilmedi. Mevcut `@next/env` 15.5.18 doğrudan bağımlılık olarak belirtildi. |
| `npm run lint` | Başarılı, uyarı sınırı sıfır. |
| Temiz üretilen klasörlerle `npm run typecheck` | Başarılı; sözleşmeler ve TypeChain tipleri otomatik üretildi. |
| `npm test` | 16 dosyada **164 test geçti**. |
| `npm run test:contracts` | **16 test geçti**, geçici Hardhat ağında. |
| `npm run build` | Başarılı; lint ve tip kontrolü dahil. |
| `npm run test:e2e` | Masaüstü/mobil Chromium'da **42 test geçti**, API/RPC mock'larıyla. |
| `npm run test:e2e:unconfigured` | Masaüstü/mobil Chromium'da **28 test geçti**, anahtarlar/sözleşme ayarları boş ve RPC erişilemezken; gerçek API hata yanıtları, test sağlayıcısıyla cüzdan bağlantısı ve yenileme kontrolü dahil. |
| `npm start` + üretim tarayıcı kontrolü | Ana sayfa HTTP 200, Browser Wallet seçeneği, yapılandırılmamış doğrulama uyarısı, hydration ve JavaScript hata kontrolü geçti. Health HTTP 200 / `app.ready: true` / `blockchain.ready: false`; RPC chain ID 10143. |
| `.env.example` kopyasıyla kurulum | Gizli değer içermeyen `.env.local` hazırlandı; Hardhat'ın boş RPC ayarında genel testnet'e döndüğü ve hesabın yapılandırılmadığı doğrulandı. Dosya Git dışında. |

Paket kurulumunda mevcut peer/deprecation, build'de caniuse-lite güncellik uyarıları var; kontrolleri geçmek için kapatılmadı ve toplu bağımlılık yükseltmesi yapılmadı.

Gerçek sözleşme adresi ve verifier yapılandırması bulunmadığından bu çalışmada canlı testnet deploy'u veya gerçek proof işlemi yapılmadı. Herkese açık RPC'nin `eth_chainId` yanıtı 10143 olarak doğrulandı; sözleşme yetkisi, gas ve gerçek işlem başarısı bununla doğrulanmış sayılmaz.
