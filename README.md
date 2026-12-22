# HumanPass

**Enes, buradan başla → [Yerel AI ajanı ve model görevleri](research/README.md).** Katılımcı toplamıyoruz. Önce sentetik testleri çalıştır, sonra ücretsiz yerel modelin üç görevde tarayıcı adımlarını seçmesini dene. [Deneme özetini](research/README.md#can-batuya-teslim) Can Batu’ya ilet.

**Can Batu** uygulama, scripted botlar, kayıt bütünlüğü, risk API’si, testler ve teslimden sorumlu. [İş bölümü](docs/ekip-gelistirme-plani.md) · [Güncel durum](docs/arastirma-durumu.md)

Bitirme çalışması, aynı üç görevde farklı otomasyon tariflerinin hangi kararlara yol açtığını ve işleme bağlı doğrulamanın nasıl çalıştığını ölçer. İnsan katılımcı yok. İnsan–bot ayrımı, insanlarda yanlış alarm ve kullanılabilirlik hakkında sonuç çıkarılmaz. Modelin eylem seçtiği AI kolu ayrı izlenir.

**Tek komutla ölçüm** için temiz kurulumdan sonra `npm run study:benchmark` çalıştır. Komut boş 3115 portunda kendi yerel sunucusunu açıp kapatır. [Yöntem](docs/study-methods.md) · [Ölçülen sonuçlar](docs/deney-sonuclari.md)

## Laboratuvarı aç

Node 22.20.0 ve npm 11.11.0 kullan. İlk kurulumda ağ gerekir. Proje kökünde çalıştır.

```sh
npm ci
npm run lab
```

[HumanPass’i aç](http://127.0.0.1:3115/). Ana adres `/research` ekranına yönlendirir. İzin verdikten sonra katalog araması, kurmaca form ve örnek oy adımlarını dene. Kararları aynı ziyaretin panelinden inceleyebilir ve ziyaret verilerini silebilirsin. Kayıtlar Git dışında `data/rehearsal.sqlite` içindedir. Yalnız yerel prova yap. Bu ekranı dış katılımcılara açma.

- `npm run demo` üretim derlemesini alır ve aynı yerel laboratuvarı açar. [Sunum senaryosu](docs/demo-senaryosu.md)
- [Savunma sunumu ve konuşmacı notları](docs/savunma.md) 22 Aralık tarihli `46a0173` ölçümünü kullanır. Yeni bir teslim adayı için kendi sürümünü ve sonuçlarını ayrıca kaydet.
- `npm run lab` prova ayarlarını kendisi sağlar. Ortam dosyası veya harici hizmet gerekmez. Tek başına `npm run dev` ve `npm start` bu ayarları sağlamaz. Veritabanı yolu yoksa oturum açılamaz.
- `GET /api/health` uygulamanın yanıt verdiğini gösterir. `study.configured` yalnız veritabanı yolu, prova modu ve risk politikasının yapılandırmasını bildirir. Dosyaya erişimi sınamaz ve kayıt oluşturmaz.

[Görev tablosu ve açık kabuller](docs/arastirma-durumu.md) · [Protokol](docs/study-protocol.md) · [Kullanıcı yöntemi](docs/study-methods.md) · [Veri ve ML komutları](research/manifests/README.md)

## Araştırma çalışmasını sınama

Laboratuvarı kapat. Aynı dizindeki sunucular ve derleme `.next` klasörünü paylaşır. 3100, 3114 ve 3116 portları boş olmalı. Paket regresyonları Git ve Info-ZIP unzip kullanır.

```sh
npx playwright install chromium
python3.12 -m venv data/.venv
source data/.venv/bin/activate
python -m pip install -r research/requirements.txt
npm run test:ml
npm run check:can -- --full
HUMANPASS_LAB_PRODUCTION=1 npm run test:lab
```

`npm run check:can` kısa kontrolde lint, tip denetimi, Vitest ve HTTP/SQLite testini çalıştırır. Tam kontrol ayrıca tarayıcı akışını, sentetik sayımı, risk ölçümünü, yapılandırmasız açılışı ve üretim derlemesini denetler. Yalnız uçtan uca testler için `npm run test:e2e` kullan.

Tam kontrolü temiz bir commit veya doğrulanmış ZIP kullanarak çalıştır. Son komut mevcut üretim derlemesini ayrı bir geçici veritabanıyla sınar. Git çalışma kopyasında `npm run package:can` paket üretir. `npm run package:can -- --verify` mevcut paketi aynı commit ile karşılaştırır.

[Entegrasyon ve inceleme](docs/arastirma-entegrasyonu.md) · [Pilot raporu](research/pilot-integrity-report.md) · [Teknik rapor](docs/bitirme-raporu.md) · [Teslim provası](docs/teslim-kontrol-listesi.md) · [Paket manifesti](docs/teslim-manifesti.md)
