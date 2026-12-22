# HumanPass

HumanPass, aynı web görevlerini farklı yollarla tamamlayan otomasyonların hangi risk kararlarını aldığını inceleyen yerel bir araştırma laboratuvarıdır. Sunucu her görev için karar verir. Yalnız örnek oy adımında ek doğrulama isteyebilir. Oy kaydederken doğrulama yetkisinin o işleme ait olduğunu ve daha önce kullanılmadığını denetler.

## Otomasyonlar hangi kararları aldı?

`8d27d3f` sürümünde aynı kuralı kullanan iki yerel çalışmada farklı sonuçlar gördük.

| Çalışma | Tamamlanan ziyaret | Karar | Kaydedilen oy |
| --- | ---: | --- | --- |
| [Can’ın dört scripted tarifi](docs/deney-sonuclari.md) | 20/20 | 60 ek doğrulama kararı | 20 oy, her biri tek kullanımlık yetkiyle |
| [Enes’in Qwen2.5 7B vakası](docs/ajan-vakasi.md) | 2/2 | 6 düşük risk kararı | 2 oy, ek soru açılmadan |

Scripted çalışmada yalnız oy adımında soru açıldı. Otomasyonlar 20 soruyu da çözdü. Enes’in bildirdiği iki ziyarette her görev bir saniyeyi aştı ve yinelenen veya hatalı istek yoktu. Bu girdilerle risk skoru sıfır çıktı. **Düşük risk kararı da doğru aritmetik yanıtı da oy verenin insan olduğunu kanıtlamıyor.**

Scripted kayıtları aynı veritabanından yeniden denetledik. Ajan için Enes’in anonim özetindeki skorları kontrol ettik. Donanım ve sunucu modu farklı olduğu için iki grubun hızını doğrudan karşılaştırmıyoruz.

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
| `8d27d3f` · Ajan değişikliğinden sonra scripted kontrol | 20/20 | 60/60 | 20/20 | 223 ms |

Her satır ayrı bir scripted ölçümdür. Her ölçümde 60 kararın tamamı `needs_verification` oldu. Süre, görev başlangıcından gönderim niyetine kadar geçen zamanı kapsar. Soruyu yanıtlama süresi bu ölçüme girmez.

Bu tablodaki ölçümler aynı bilgisayarda yapıldı. İnsan katılımcı yok. İnsan–bot ayrımı, yanlış alarm oranı veya kullanılabilirlik hakkında sonuç çıkarılamaz. G1–G3 geçilmedi.

### Yerel ajanı ayrı çalıştırma

[Ajan rehberi](research/README.md) çevrimdışı Ollama kurulumunu ve çağrı kayıtlarını açıklar. Model her adımda görünür araçlardan birini seçer. Geçmiş her koşuda sıfırlanır. Geçersiz seçimde koşu hata verir. Enes’in [vaka tablosunda](docs/ajan-vakasi.md) aynı tohumla iki güncel koşu ve önceki beş deneme yer alır. Bunların üçü başarısız oldu. Testler benzetilmiş model yanıtlarıyla çalışır.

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

[PR #13](https://github.com/batuserifcann/humanpass/pull/13) ajan geçmişini koşu bazında ayırdı ve yanlış yanıt sonrası tekrarı destekledi. [PR kontrolü](https://github.com/batuserifcann/humanpass/actions/runs/51166582429) geçti. `8d27d3f` yerel incelemesinde 115 Vitest, 9 Python ve 18 üretim tarayıcı testi geçti.

## Ekip ve açık işler

| Sorumlu | Sıradaki iş |
| --- | --- |
| Can Batu | Danışmanın kapsam yanıtını al, raporu kurum biçimine uyarla, süreli savunma provası yap ve nihai teslimi kaydet. |
| Enes | Anonim özeti iletti. Özel model günlüklerini yerel tut ve saklama kararını Can ile kaydet. |
| Birlikte | İkinci bilgisayarda temiz kurulum yap. İzinli yerel provayı, eksik kanıtı ve yanlış yanıtı incele. |

[İş bölümü](docs/ekip-gelistirme-plani.md) · [Teknik durum](docs/arastirma-durumu.md) · [Protokol](docs/study-protocol.md) · [Entegrasyon](docs/arastirma-entegrasyonu.md) · [Veri ve ML komutları](research/manifests/README.md) · [Teslim kontrol listesi](docs/teslim-kontrol-listesi.md) · [Paket manifesti](docs/teslim-manifesti.md)
