# HumanPass · P28 teslim manifesti

**Paket türü** — İzinli yerel laboratuvar, ortak kaynaklar, çevrimdışı analiz ve regresyonlar için kaynak paketi. Bu kayıt ekip adına final teslim, dağıtım veya gerçek deney kabulü anlamına gelmez.

## Paket üretimi ve sürüm bağı

Temiz Git çalışma alanında `npm run package:can` çalıştırın. Node ve Git gerekir. Betik yalnız commit edilmiş dosyalardan ZIP üretir. Çalışma dizininden klasör kopyalamaz. Paket içindeki `SOURCE_REVISION` tam commit kimliğidir. Paket kendi özetini içermez. Aynı klasördeki dış manifest ve SHA-256 dosyası ZIP’e aittir.

| Çıktı | Kullanım |
| --- | --- |
| `.sisyphus/delivery/humanpass-<ilk 12 karakter>.zip` | Kaynak, testler, sentetik örnek, teknik rapor ve kurulum belgeleri |
| `.zip.json` | Tam commit, ZIP adı, SHA-256 ve içerik listesi |
| `.zip.sha256` | Dosya bütünlüğünü denetleme girdisi |
| `.sisyphus/evidence/research-check.json` | Kontrolün çalıştığı dizinde yazılan sonuç. Paketle eşleştirmeden önce commit’i kontrol edin. |

Dahil edilenler arasında bağımlılık kilidi, Solidity kaynağı, ABI ve boş ayarlar için `.env.example` vardır. Gerçek ortam dosyaları, yerel SQLite, deney verisi, tarayıcı izleri, ekran görüntüleri, node_modules, derleme önbelleği ve .git dahil edilmez. Kaynakta gerçek veri tutulmaması ayrıca inceleme şartıdır. Kaynak arşivinin ilk kurulumu ağ erişimi gerektirebilir.

## Entegre laboratuvar paketi

Kaynak arşivinde GitHub Actions tanımı, laboratuvar Playwright yapılandırması, sunucu ve arayüz, [Python bağımlılıkları](../research/requirements.txt), örnek katılımcı CSV’si, analiz testleri ve [kurulum senaryosu](demo-senaryosu.md) bulunur. Sanal ortam, data dizini ve koşu günlükleri dışarıda kalır. Temiz kurulumdaki otomatik kontrolün kapsamı [kontrol listesinde](teslim-kontrol-listesi.md) yer alır.

Yeni teknik çalışma [araştırma durumu](arastirma-durumu.md) üzerinden izlenir. Aşağıdaki eski paket ölçümleri yalnız ilgili sürümlere aittir. Nihai commit ve ZIP özeti, yeni paketin yanında üretilen .zip.json ve .zip.sha256 dosyalarından okunur.

## Önceki denetim kaydı

| Bileşen | Sürüm veya kabul koşulu |
| --- | --- |
| Referans | `2a82821`, PR #6 ile birleştirilen sunucu |
| Teknik prova | `57b500fd4ac50a6fcdbd0af9229a761f8aea6ede`. [Teknik rapordaki](bitirme-raporu.md) ölçümler bu kaynak sürümündendir. Sonraki belge güncellemeleri paket kimliğini değiştirir. |
| Çalışma ortamı | macOS arm64, Apple M2, 16 GiB, Node 22.20.0, npm 11.11.0. Temiz dizin aynı makinede açıldı. |
| Deney sözleşmesi | Şema 1, görev 1, `study-v1`, sentetik `rules-v1` ve örnek lojistik katsayılar |
| Otomatik kontrol | [Kontrol listesi](teslim-kontrol-listesi.md) ve `npm run check:can -- --full`. GitHub CI ve ikinci makine ayrıca doğrulanır. |
| Gerçek veri, split ve model | G1, G2 ve P19 kararları ile onaylı sürüm özetleri bekleniyor. Veri pakete girmez. |
| Akademik dosyalar | P26 teknik metni mevcut. Güncel planda Enes model sonuçlarını, Can Batu birleşik raporu, slaytları ve P27 demosunu hazırlar. Final dosyaları, SHA-256 ve onay kaydı bekleniyor. |

## Teknik prova sonucu

`57b500fd4ac5` kaynak paketi boş bir klasöre açıldı. Yerel ayarlar ve çalışma veritabanı taşınmadı. `npm ci --prefer-offline --no-audit --no-fund` ve ardından `npm run check:can -- --full` çalıştırıldı. ZIP SHA-256 değeri `8e6d8fb7db7e51cc13e3131eeaa534d64147ecff9e99a4c79801ef9f3a44c897`. Bu özet yalnız teknik provaya aittir. Belgelerle birlikte yeni paket üretildiğinde yanındaki özeti kullanın.

| Denetim | Sonuç |
| --- | --- |
| ESLint, TypeScript, Hardhat derlemesi | Geçti |
| Vitest | 22 dosyada 218 test geçti |
| Solidity | 16 test geçti |
| Araştırma HTTP ve SQLite | 1 test geçti. Oturum, kanıt ve doğrulama kaydı sentetik |
| Pilot ve gecikme | İki komut da geçti. Sayımlar ve süreler [pilot raporunda](../research/pilot-integrity-report.md) ve [teknik bölümde](bitirme-raporu.md) |
| Desktop Chrome ve mobil emülasyon | 42 mock testi ve 28 yapılandırmasız test geçti |
| Üretim derlemesi | Başarılı. Dağıtım yapılmadı |

Toplam 305 test yazılım davranışını denetler. Node SQLite deneysel API uyarısı ve eski tarayıcı verisi uyarısı görüldü. Bağımlılık yükseltmesi yapılmadı. İlk kurulum testinde Chromium bu makinede önceden mevcuttu.

**Düzeltilen hata** — Geçersiz SQLite süreleri önceki sürümde oy yazılmasına yol açabiliyordu. `58f57cd` değişikliğiyle bozuk süre reddedildi. Üç bozulma testi, ayrı süreçlerde yarış ve tekrar testi geçti. İncelenen sentetik senaryolarda açık kritik hata kalmadı. Tam sistem kanıtı aşağıdaki koşullara bağlıdır.

## Kapanış koşulları

- P20 entegrasyonu iki ekip makinesinde çalışmalı. G3 sonrasında aynı sürümde CI ve regresyon tekrarlanmalı. Açık kritik hatalar, doğrulama komutu ve sorumlu ile kaydedilmeli.
- Pilottaki kalite, kör değerlendirme ve ek doğrulama yükü birbirinden ayrılmalı. Her sonuç veri ve işlem sürümüne bağlanmalı. Hedef sayılar ölçüm olarak sunulamaz.
- Katılımcı izin koşulları ve veri silme sorumluları yazılı netleşmeli. Geçmiş plan tarihleri burada taahhüt sayılmaz.
- Son teslimde sürüm, ZIP özeti, rapor/slayt/demo özetleri, ikinci makine sonucu, açık sınırlılıklar, teslim alanı ve gerçek teslim zamanı birlikte kaydedilmeli. Bu kayıt için doğrulanmış bir teslim yok.
