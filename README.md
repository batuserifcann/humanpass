# HumanPass

HumanPass, aynı web görevlerini farklı yollarla tamamlayan otomasyonların hangi risk kararlarını aldığını inceleyen yerel bir araştırma laboratuvarıdır. Sunucu her görev için karar verir. Yalnız örnek oy adımında ek doğrulama isteyebilir. Oy kaydederken doğrulama yetkisinin o işleme ait olduğunu ve daha önce kullanılmadığını denetler.

## Temel bulgu
Dört otomasyon tarifi de aritmetik doğrulamayı geçti. Denetimde 20 oyun her biri için ilgili işleme bağlı, tüketilmiş bir yetki bulundu. Sorunun doğru yanıtlanması, oy verenin insan olduğunu göstermiyor.

[Deney yöntemi](docs/study-methods.md) · [Sonuçlar](docs/deney-sonuclari.md) · [Teknik rapor](docs/bitirme-raporu.md) · [Savunma slaytları](docs/savunma.md) · [Enes’in ajan rehberi](research/README.md)

## Yerel demoyu çalıştır

Node 22.20.0 ve npm 11.11.0 kullan. İlk kurulumda ağ bağlantısı gerekir. Proje kökünde çalıştır.

```sh
npm ci
npm run lab
```

[Laboratuvarı aç](http://127.0.0.1:3115/). Ana adres `/research` ekranına yönlendirir. Prova için ortam dosyası, API anahtarı veya yerel model gerekmez.

1. Kayıt kapsamını oku ve prova iznini ver. İzin öncesinde davranış kaydı başlamaz.
2. `M42` kodunu ara ve çizgili defteri seç. Formda renk için `Mavi`, adet için `2` gir.
3. Kütüphane seçeneğine örnek oy ver. Ek doğrulama açılırsa ekrandaki toplamı yaz.
4. **Kararları incele** bağlantısından üç görevi karşılaştır. **İzni geri çek ve sil** ile bu ziyaretin kayıtlarını kaldır.

Üretim derlemesiyle prova için laboratuvarı kapatıp `npm run demo` çalıştır. [Demo senaryosu](docs/demo-senaryosu.md) yanlış yanıt, iptal ve eksik kanıt örneklerini de içerir.

Yalnız yerel prova yap. Sunucuyu dış katılımcılara açma. Prova veritabanı `data/rehearsal.sqlite` altında tutulur. `GET /api/health` yanıtındaki `study.configured` yapılandırmayı bildirir. Dosyaya erişimi sınamaz ve ziyaret oluşturmaz.

## Deneyi tekrarla

Laboratuvarı kapat ve 3115 portunu boş bırak. Kurulumdan sonra temiz bir Git çalışma kopyasında veya doğrulanmış kaynak ZIP’inde çalıştır.

```sh
npx playwright install chromium
npm run study:benchmark
```

Komut üretim derlemesini alır, yerel sunucuyu başlatır ve sonunda kapatır. Dört tarifin her biri beş kez çalışır. Her ziyaret yeni bir Chromium oturumunda katalog araması, kurmaca form ve örnek oy görevlerini yürütür.

**Aynı kaydı yeniden denetlemek için** aynı kaynak sürümünde `npm run study:benchmark -- <kimlik>` çalıştır. `<kimlik>` yerine ilk koşunun yazdırdığı deney kimliğini koy. Komut yeni ziyaret açmadan kararları, işlem bağlarını ve raporu karşılaştırır.

Plan, veritabanı, günlükler ve `report.json` dosyası `data/benchmarks/<kimlik>/` altında kalır. Başarısız denemeleri koru. Ham kayıtları Git’e veya teslim paketine ekleme. [Kayıt politikası](docs/study-data-policy.md)

### 22 Aralık 2026 ölçümleri

| Kaynak sürümü | Tamamlanan ziyaret | Karar | Kaydedilen oy | Görev süresi medyanı |
| --- | ---: | ---: | ---: | ---: |
| `46a0173` · Rapor ve sunum | 20/20 | 60/60 | 20/20 | 225 ms |
| `dc3b0d4` · Temiz ZIP provası | 20/20 | 60/60 | 20/20 | 224 ms |

Her iki koşuda da 60 kararın tamamı `needs_verification` oldu. Yalnız oy adımında soru açıldığı için her koşuda 20 soru çözüldü. Süre, görev başlangıcından gönderim niyetine kadar geçen zamanı kapsar. Soruyu yanıtlama süresi bu ölçüme girmez.

Ölçümler aynı bilgisayarda yapıldı. İnsan katılımcı yok. İnsan–bot ayrımı, yanlış alarm oranı veya kullanılabilirlik hakkında sonuç çıkarılamaz. Modelin eylem seçtiği AI kolu `not_run`. G1–G3 geçilmedi.

## Testler ve teslim paketi

Tam kontrol için Python 3.12, Git, Info-ZIP unzip ve Playwright Chromium gerekir. 3100, 3114 ve 3116 portlarını boş bırak. Sunucular ve derleme aynı `.next` dizinini kullandığından komutları sırayla çalıştır.

```sh
npx playwright install chromium
python3.12 -m venv data/.venv
source data/.venv/bin/activate
python -m pip install -r research/requirements.txt
npm run test:ml
npm run check:can -- --full
HUMANPASS_LAB_PRODUCTION=1 npm run test:lab
```

- `npm run check:can` lint, tip denetimi, Vitest ve HTTP/SQLite testlerini çalıştırır. `--full` ayrıca tarayıcı akışlarını, sentetik sayımı, risk ölçümünü, yapılandırmasız açılışı ve üretim derlemesini denetler.
- Son komut üretim derlemesini masaüstü ve Pixel 5 emülasyonunda ayrı bir geçici veritabanıyla sınar. Bu adım tam kontrolün dışındadır.
- Temiz Git çalışma kopyasında `npm run package:can` ZIP’i, manifesti ve SHA-256 dosyasını `.sisyphus/delivery/` altında üretir. Aynı commit’te `npm run package:can -- --verify` mevcut paketi yeniden doğrular.

[PR #11 kontrolü](https://github.com/batuserifcann/humanpass/actions/runs/51051668753) ve [birleşme sonrası main kontrolü](https://github.com/batuserifcann/humanpass/actions/runs/51052636970) geçti. İkinci kontrol `dffd3d7` sürümüne aittir.

## Ekip ve açık işler

| Sorumlu | Sıradaki iş |
| --- | --- |
| Can Batu | Danışmanın kapsam yanıtını al, raporu kurum biçimine uyarla, süreli savunma provası yap ve nihai teslimi kaydet. |
| Enes | [Yerel ajan rehberini](research/README.md) izle. Doğrulanabilir koşu özetini veya çalışmama gerekçesini Can’a ilet. |
| Birlikte | İkinci bilgisayarda temiz kurulum yap. İzinli yerel provayı, eksik kanıtı ve yanlış yanıtı incele. |

[İş bölümü](docs/ekip-gelistirme-plani.md) · [Teknik durum](docs/arastirma-durumu.md) · [Protokol](docs/study-protocol.md) · [Entegrasyon](docs/arastirma-entegrasyonu.md) · [Veri ve ML komutları](research/manifests/README.md) · [Teslim kontrol listesi](docs/teslim-kontrol-listesi.md) · [Paket manifesti](docs/teslim-manifesti.md)
