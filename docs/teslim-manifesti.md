# HumanPass · P28 teslim manifesti

**Paket türü** — İzinli yerel laboratuvar, ortak kaynaklar, çevrimdışı analiz ve regresyonlar için kaynak paketi. Bu kayıt ekip adına final teslim, dağıtım veya gerçek deney kabulü anlamına gelmez.

## Paket üretimi ve sürüm bağı

Temiz Git çalışma alanında `npm run package:can` çalıştırın. Node, Git ve Info-ZIP unzip gerekir. Betik yalnız commit edilmiş dosyalardan ZIP üretir. Çalışma dizininden klasör kopyalamaz. Paket içindeki `SOURCE_REVISION` tam commit kimliğidir. Paket kendi özetini içermez. Aynı klasördeki dış manifest ve SHA-256 dosyası ZIP’e aittir.

Üretim sonunda betik paketi denetler. Aynı işlemi tekrar yapmak için üretim ortamında aynı commit üzerindeyken `npm run package:can -- --verify` kullanın. Bu işlem ZIP'i değiştirmez. Depodan beklenen dosya listesini yeniden oluşturur. Yan dosyaları, ZIP bütünlüğünü, tekrarlı veya eksik girdileri ve gömülü sürümü kontrol eder. Son adımda Git'in bellekte yeniden oluşturduğu ZIP ile tüm baytları karşılaştırır. Bu denetimde 32 MiB tampon sınırı vardır. Başka bir Git veya sıkıştırma sürümünde baytlar değişebilir. Teslim alınan kopyada ayrıca bağımsız olarak kaydedilmiş SHA-256 değerine bakın. Tek başına yan dosya kaynağın kime ait olduğunu doğrulamaz.

| Çıktı | Kullanım |
| --- | --- |
| `.sisyphus/delivery/humanpass-<ilk 12 karakter>.zip` | Kaynak, testler, sentetik örnek, teknik rapor ve kurulum belgeleri |
| `.zip.json` | Tam commit, ZIP adı, SHA-256 ve içerik listesi |
| `.zip.sha256` | Dosya bütünlüğünü denetleme girdisi |
| `.sisyphus/evidence/research-check.json` | Kontrolün çalıştığı dizinde yazılan sonuç. Paketle eşleştirmeden önce commit’i kontrol edin. |
| `.sisyphus/evidence/checks/*.json` | Tamamlanan kontrol denemelerinin ayrı sonuçları. Hata kodu ve varsa durdurma sinyali her komutta saklanır. |

Bağımlılık kilidi ve yerel laboratuvar betikleri pakete dahildir. Gerçek ortam dosyaları, yerel SQLite, deney verisi, tarayıcı izleri, ekran görüntüleri, node_modules, derleme önbelleği ve .git dahil edilmez. Kaynakta gerçek veri tutulmaması ayrıca inceleme şartıdır. Kaynak arşivinin ilk kurulumu ağ erişimi gerektirebilir.

## Entegre laboratuvar paketi

Kaynak arşivinde GitHub Actions tanımı, laboratuvar Playwright yapılandırması, sunucu ve arayüz, [Python bağımlılıkları](../research/requirements.txt), [yerel otomasyon deneyi](study-methods.md), analiz testleri ve [kurulum senaryosu](demo-senaryosu.md) bulunur. Sanal ortam, data dizini ve koşu günlükleri dışarıda kalır. Temiz kurulumdaki otomatik kontrolün kapsamı [kontrol listesinde](teslim-kontrol-listesi.md) yer alır.

V2 adayında iki V2 Playwright yapılandırması, gölge ve bağımsız deney komutları, [V2 kılavuzu](study-risk-v2.md) ve [kabul kaydı](study-risk-v2-acceptance.md) zorunlu kaynak dosyalarıdır. [Bitirme raporu](bitirme-raporu.md) literatür ve ajan vakasını içerir. AdSERP kaynakları ve kabul koşusu için yerelde oluşturulan yetkilendirme dosyası paket kapsamı dışındadır.

Yeni teknik çalışma [araştırma durumu](arastirma-durumu.md) üzerinden izlenir. Aşağıdaki eski paket ölçümleri yalnız ilgili sürümlere aittir. Nihai commit ve ZIP özeti, yeni paketin yanında üretilen .zip.json ve .zip.sha256 dosyalarından okunur.

[Savunma slaytları](savunma.md) düzenlenebilir metin olarak pakettedir. PDF, yerel test çıktıları ve aday teslim tutanağı ZIP'in dışında saklanır. ZIP'in özeti ancak üretimden sonra hesaplanabildiği için aday tutanağına tam commit, ZIP özeti, ölçüm sürümü, kanıt özeti ve testlerin çalıştığı ortamı ayrı yazın. Gerçek teslim zamanını yalnız gönderim gerçekleştiğinde kaydedin.

## Yerel ajan belgeleri

Kaynak paketinde [anonim vaka kaydı](ajan-vakasi.md), [ajan adaptörü](../research/runners/agent.ts) ve [koşucu testleri](../tests/study/runners.test.ts) yer alır. Teslimden önce bu üç yolu ZIP listesiyle karşılaştırın. Model ağırlıkları ve Enes’in özel kayıtları pakete girmez. Otomatik testlerde model yanıtlarını benzetiyoruz.

## Önceki denetim kaydı

`57b500fd4ac5` kaynak paketine ait eski test dökümü Git geçmişindeki `bb1429c:docs/teslim-manifesti.md` belgesinde bulunur. [Teknik rapordaki](bitirme-raporu.md) eski gecikme ölçümleri bu kaynak sürümüne aittir. Güncel sürümün testlerini ve paket özetini ayrıca doğrulayın.

## Etkin teslim koşulları

[Kontrol listesi](teslim-kontrol-listesi.md) ve [ölçüm kaydı](deney-sonuclari.md) geçerlidir. Kaynak paketi katılımcı daveti veya kayıt şablonu içermez. Yeni deney üretilebilir. Eski ölçümün özel dosyaları paketten yeniden oluşturulamaz. Akademik onay ve kurum teslimi kaydı bulunmuyor.
