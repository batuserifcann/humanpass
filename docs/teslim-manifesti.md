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

Bağımlılık kilidi ve yerel laboratuvar betikleri pakete dahildir. Gerçek ortam dosyaları, yerel SQLite, deney verisi, tarayıcı izleri, ekran görüntüleri, node_modules, derleme önbelleği ve .git dahil edilmez. Kaynakta gerçek veri tutulmaması ayrıca inceleme şartıdır. Kaynak arşivinin ilk kurulumu ağ erişimi gerektirebilir.

## Entegre laboratuvar paketi

Kaynak arşivinde GitHub Actions tanımı, laboratuvar Playwright yapılandırması, sunucu ve arayüz, [Python bağımlılıkları](../research/requirements.txt), [yerel otomasyon deneyi](study-methods.md), analiz testleri ve [kurulum senaryosu](demo-senaryosu.md) bulunur. Sanal ortam, data dizini ve koşu günlükleri dışarıda kalır. Temiz kurulumdaki otomatik kontrolün kapsamı [kontrol listesinde](teslim-kontrol-listesi.md) yer alır.

Yeni teknik çalışma [araştırma durumu](arastirma-durumu.md) üzerinden izlenir. Aşağıdaki eski paket ölçümleri yalnız ilgili sürümlere aittir. Nihai commit ve ZIP özeti, yeni paketin yanında üretilen .zip.json ve .zip.sha256 dosyalarından okunur.

## Önceki denetim kaydı

`57b500fd4ac5` kaynak paketine ait eski test dökümü Git geçmişindeki `bb1429c:docs/teslim-manifesti.md` belgesinde bulunur. [Teknik rapordaki](bitirme-raporu.md) eski gecikme ölçümleri bu kaynak sürümüne aittir. Güncel sürümün testlerini ve paket özetini ayrıca doğrulayın.

## Etkin teslim koşulları

[Kontrol listesi](teslim-kontrol-listesi.md) ve [ölçüm kaydı](deney-sonuclari.md) geçerlidir. Kaynak paketi katılımcı daveti veya kayıt şablonu içermez. Yeni deney üretilebilir. Eski ölçümün özel dosyaları paketten yeniden oluşturulamaz. Akademik onay ve kurum teslimi kaydı bulunmuyor.
