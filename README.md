# HumanPass

**Enes, buradan başla → [Yerel AI ajanı ve model görevleri](research/README.md).** Katılımcı toplamıyoruz. Önce sentetik testleri çalıştır, sonra ücretsiz yerel modelin üç görevde tarayıcı adımlarını seçmesini dene. [Deneme özetini](research/README.md#can-batuya-teslim) Can Batu’ya ilet.

**Can Batu** uygulama, scripted botlar, kayıt bütünlüğü, risk API’si, testler ve teslimden sorumlu. [İş bölümü](docs/ekip-gelistirme-plani.md) · [Güncel durum](docs/arastirma-durumu.md)

Bitirme çalışması, aynı üç görevde farklı otomasyon tariflerinin hangi kararlara yol açtığını ve işleme bağlı doğrulamanın nasıl çalıştığını ölçer. İnsan katılımcı yok. İnsan–bot ayrımı, insanlarda yanlış alarm ve kullanılabilirlik hakkında sonuç çıkarılmaz. Modelin eylem seçtiği AI kolu ayrı izlenir.

**Tek komutla ölçüm** için temiz kurulumdan sonra `npm run study:benchmark` çalıştır. Komut boş 3115 portunda kendi yerel sunucusunu açıp kapatır. [Yöntem](docs/study-methods.md) · [Ölçülen sonuçlar](docs/deney-sonuclari.md)

[Monad hackathon demosu](docs/mevcut-durum.md) bağımsız olarak korunur. Aşağıdaki laboratuvar ve otomasyon deneyi cüzdan, zincir veya harici yapay zekâ hizmeti kullanmaz.

## Laboratuvarı aç

Node 22.20.0 ve npm 11.11.0 ile kurulumdan sonra `npm run lab` çalıştır ve [araştırma ekranını](http://127.0.0.1:3115/research) aç. Prova için cüzdan, blockchain anahtarı ve AI servisi gerekmez. Veriler Git dışında `data/rehearsal.sqlite` dosyasında tutulur. Yalnızca yerel deneme yap. Bu ekranı katılımcılara açma.

[Görev tablosu ve açık kabuller](docs/arastirma-durumu.md) · [Protokol](docs/study-protocol.md) · [Kullanıcı yöntemi](docs/study-methods.md) · [Veri ve ML komutları](research/manifests/README.md) · [Deney durumu](docs/deney-sonuclari.md)

## Araştırma çalışmasını sınama

Aşağıdaki komutları bağımlılıkları kurduktan sonra sırayla çalıştırın. Araştırma provası Node 22.20.0, Python 3 ve boş 3114 portu gerektirir. Tam prova ayrıca Chromium ile boş 3100 ve 3116 portlarını kullanır. Python analiz testleri için [ayrı ortamı](research/manifests/README.md) kurup etkinleştir. Kişisel veri veya blockchain anahtarı gerekmez.

```sh
npm run -s report:pilot
npm run -s measure:risk
npm run check:can
npm run test:lab
npm run test:ml
npm run check:can -- --full
```

[Entegrasyon ve inceleme](docs/arastirma-entegrasyonu.md) · [Pilot raporu](research/pilot-integrity-report.md) · [Teknik rapor](docs/bitirme-raporu.md) · [Teslim provası](docs/teslim-kontrol-listesi.md) · [Paket manifesti](docs/teslim-manifesti.md)

## Hızlı başlangıç

Geliştirme ortamı Node **22.20.0** ve npm **11.11.0** ile doğrulanır. Node sürümü `.nvmrc` içinde bulunur. NVM kullanıyorsanız:

```bash
nvm install
nvm use
node --version
npm --version
npm ci
cp .env.example .env.local
npm run dev
```

NVM zorunlu değildir; aynı Node/npm sürümlerini başka bir yöntemle de kurabilirsiniz. Kilit dosyası kullanıldığı için `npm ci` tercih edin. Mevcut alt bağımlılıklarda peer/deprecation uyarıları çıkabilir; bunlar için `--force`, `--legacy-peer-deps` veya toplu yükseltme kullanmayın.

Uygulama varsayılan olarak [localhost:3000](http://localhost:3000) adresinde açılır. Port doluysa terminaldeki adresi kullanın veya `npm run dev -- -p 3001` çalıştırın.

**Blockchain anahtarı, sözleşme adresi, WalletConnect kimliği veya cüzdan olmadan uygulama açılır.** Sayfalar incelenebilir; blockchain gerektiren işlemler yapılandırma eksikliğini gösterir. Eksik yapılandırma veya gas hatası sahte başarılı proof'a dönüştürülmez.

Araştırmada yerel SQLite dosyasını Node oluşturur. Ayrı veritabanı sunucusu, Redis, Docker veya yerel blockchain servisi gerekmez. Sözleşme testleri Hardhat'ın kendi geçici test ağını kullanır; uygulama için yeni bir yerel ağ eklenmemiştir.

## Ortam değişkenleri

Tek yerel ayar dosyası `.env.local` kullanın. Next.js ve Hardhat bu dosyayı yükler; ayrıca `.env` kopyası oluşturmayın. Kabukta tanımlanan değişkenler önceliklidir. `.env.local` Git tarafından yok sayılır; anahtarları commit etmeyin veya terminal çıktısıyla paylaşmayın.

| Değişken | Kullanım |
| --- | --- |
| `NEXT_PUBLIC_MONAD_RPC_URL` | Tarayıcı RPC'si. Boşsa `https://testnet-rpc.monad.xyz`. Tarayıcıya açık olduğundan gizli token içeren URL kullanmayın. |
| `NEXT_PUBLIC_HUMANPASS_CONTRACT_ADDRESS` | Monad Testnet'teki HumanPass sözleşme adresi. Blockchain okumaları ve proof üretimi için gerekli; sayfaları açmak için gerekmez. |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | İsteğe bağlı WalletConnect proje kimliği. Boşsa Browser Wallet bağlantısı kullanılabilir; tarayıcı cüzdan eklentisi gerekir. |
| `NEXT_PUBLIC_HUMANPASS_DEPLOY_BLOCK` | İsteğe bağlı deploy blok numarası; aktivite taramasının başlangıcını belirler. |
| `MONAD_RPC_URL` | Sunucu ve deploy RPC'si. Boşsa tarayıcı RPC'sine, o da boşsa genel testnet RPC'sine döner. Özel RPC kimlik bilgilerini yalnız burada tutun. |
| `VERIFIER_PRIVATE_KEY` | Yalnız sunucuda kullanılan testnet cüzdan anahtarı. Proof üretimi ve mevcut deploy komutu için gerekli; okuma ve sayfa açılışı için gerekmez. |
| `RL_*_MAX` | İsteğe bağlı süreç içi rate limit ayarları; isimler ve varsayılanlar `.env.example` içinde. |

Zincir ID **10143**, proof isteği **600 saniye**, mevcut deploy betiğinin sözleşme üst sınırı **900 saniye**. Eski örnekteki chain/duration ortam değişkenleri bu davranışı değiştirmediği için kaldırıldı.

Ayar değişikliklerinden sonra sunucuyu yeniden başlatın. `NEXT_PUBLIC_*` değişiklikleri için üretim build'ini de yeniden alın.

## Gerçek Monad Testnet akışı

Gerçek proof üretmek için şunların tamamı gerekir:

1. Erişilebilir Monad Testnet RPC'si (chain ID 10143).
2. Bu repodaki `HumanPass` sözleşmesinin testnet'e dağıtılmış adresi.
3. `VERIFIER_PRIVATE_KEY` adresinin sözleşmenin `verifier()` adresiyle eşleşmesi.
4. Verifier cüzdanında işlem ücretini karşılayacak testnet MON ve sözleşmede en az 600 saniyelik `maxDuration()`.
5. Kullanıcının Monad Testnet'e bağlı tarayıcı cüzdanı ve imza onayı.

Mevcut bir sözleşme varsa adresini ve isteğe bağlı deploy bloğunu `.env.local` içine girin. Adresin doğru zincirdeki doğru sözleşmeye ait olduğunu kontrol edin.

Sözleşme henüz yoksa mevcut deploy komutu kullanılabilir:

```bash
npm run compile:contracts
npm run deploy:monad
```

`deploy:monad` **gerçek testnet işlemi gönderir ve gas harcar**. Anahtarın ait olduğu hesap deploy'u yapar, owner olur ve başlangıç verifier'ı olarak atanır. Çıktıdaki `contractAddress` ve `deploymentBlock` değerlerini ilgili `NEXT_PUBLIC_*` alanlarına girip uygulamayı yeniden başlatın. Bu çalışma sırasında gerçek testnet deploy'u yapılmadı.

[Testnet RPC](https://testnet-rpc.monad.xyz) ve [explorer](https://testnet.monadexplorer.com) harici servislerdir. Testnet MON temini ve cüzdan kurulumu repoda otomatikleştirilmez.

Ardından `/health` sayfasını açın. Hazırlık kontrolü olumluysa `/verify` üzerinden challenge ve EIP-712 imzasını tamamlayın; `/status` veya `/activity` üzerinden sonucu kontrol edin. Aynı proof `/vote` ve `/rewards` demolarında okunur. Kamera yolu kamera izni, localhost/HTTPS ve jsDelivr üzerinden model indirmesi gerektirir; normal challenge seçenekleri de korunur.

## Health: uygulama ve blockchain hazırlığı

`GET /api/health`, health değerlendirmesi tamamlandığında HTTP **200** döndürür:

- `ok` ve `app.ready`: uygulamanın health API'si çalışıyor.
- `blockchain.ready`: RPC doğru zincirde, sözleşme okunabiliyor, verifier yetkili, süre sınırı uygun ve bakiye eşiği yeterli.
- `blockchain.issues`: eksik yapılandırma veya erişim sorunlarının güvenli hata kodları.

Blockchain hazırlığı başarısızken uygulama sağlıklı biçimde açık kalabilir. **HTTP 200 veya `ok: true`, proof üretiminin hazır olduğu anlamına gelmez.** Blockchain'e bağlı bir kontrol `blockchain.ready` alanını değerlendirmeli. Beklenmeyen health değerlendirme hatası HTTP 503 döndürür. Gas için 0.01 MON eşiği bir hazırlık göstergesidir; bir sonraki işlemin ücret veya başarı garantisi değildir.

## Çalıştırma ve kontroller

```bash
npm run dev                    # Geliştirme
npm run build                  # Sözleşme derlemesi + Next.js üretim build'i
npm start                      # Hazır üretim build'ini çalıştır
npm run demo                   # Build + start

npm run lint
npm run typecheck              # Önce TypeChain tiplerini otomatik üretir
npm test                       # Birim, API, SDK ve yapılandırma testleri
npm run test:api                # Yalnız API testleri
npm run test:contracts          # Geçici Hardhat ağında sözleşme testleri
```

İlk sözleşme derlemesi Solidity 0.8.28 derleyicisini indirir. Paket kurulumu, ilk derleyici indirmesi ve Chromium kurulumu için ağ erişimi gerekir. Üretilen `artifacts/`, `cache/` ve `typechain-types/` klasörleri Git'e eklenmez. `typecheck` öncesinde elle dosya üretmek gerekmez.

Tarayıcı kontrolleri:

```bash
npx playwright install chromium
npm run test:e2e
npm run test:e2e:unconfigured
```

İki komut masaüstü ve mobil Chromium'da çalışır; test sunucusu için **3100 portu boş olmalı**. Aynı checkout'ta build, dev ve E2E sunucularını aynı anda çalıştırmayın; hepsi `.next` dizinini kullanır.

- `test:e2e`: API/RPC yanıtları ve imzalar test verileriyle kontrol edilir; ekranları, örnek oylama akışını ve hata durumlarını sınar. Gerçek zincire işlem göndermez.
- `test:e2e:unconfigured`: blockchain ayarları boş, RPC erişilemez ve E2E cüzdan kısayolu kapalıyken gerçek uygulama/API davranışını sınar. Bağlantı testinde yalnız test dosyasındaki EIP-1193 sağlayıcısı kullanılır.

Testler kendi ortam değişkenlerini belirler. `NEXT_PUBLIC_E2E_MOCKS` normal kurulum ayarı değildir; üretimde cüzdan kısayolu etkinleşmez. Ekran görüntüleri ve hata izleri `.sisyphus/evidence/` altında, Git dışında tutulur.

## Sorun giderme

- **Blockchain doğrulaması yapılandırılmamış:** sözleşme adresini ve `/health` çıktısını kontrol edin. Sadece sayfaları incelemek için bunları doldurmanız gerekmez.
- **Cüzdan seçeneği var ama bağlanmıyor:** bir EIP-1193 tarayıcı cüzdanı kurulu/etkin olmalı. WalletConnect için ayrıca proje kimliği gerekir.
- **Yanlış ağ veya RPC:** cüzdan ve sunucu RPC'si Monad Testnet (10143) üzerinde olmalı.
- **Verifier kullanılamıyor:** sunucu anahtarını, sözleşmedeki verifier adresini ve gas bakiyesini kontrol edin. Anahtarı tarayıcı değişkenine taşımayın.
- **Receipt eşleşmedi / işlem doğrulanamadı:** başarı kaydedilmez. API bir `txHash` döndürmüşse önce explorer ve `/status` üzerinden işlemi kontrol edin; zaman aşımı, zincirde işlemin kesinlikle başarısız olduğu anlamına gelmez.
- **Solidity indirilemiyor:** Hardhat'ın derleyici indirme erişimini kontrol edin. Bu, testnet cüzdanı gerektiren bir işlem değildir.

Güncel doğrulama sonuçları ve geliştirmeden önce gereken kararlar [mevcut durum notunda](docs/mevcut-durum.md) tutulur.
