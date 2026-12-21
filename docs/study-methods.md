# P25 · Katılımcısız deney yöntemi

**Soru** · Üç kontrollü görevi aynı tarayıcıda yürüten otomasyon tarifleri ne kadar sürüyor? Sabit politika hangi kararları üretiyor ve ek kontrol gerektiren oylar geçerli bir yetkiyle mi kaydediliyor?

## Önceden belirlenen koşullar

- [Koşu planı ve denetim](../research/automation.ts) dört geliştirme tarifini 11, 29, 47, 83 ve 101 tohumlarıyla eşleştirir. Her turda başlangıç tarifi döner. Dört tarif aynı araçları paylaşır. Beş tohum aynı tarifin tekrarıdır. Yirmi bağımsız otomasyon ailesi varsayılmaz.
- [Tarifler](../research/runners/scripted.ts) sırasıyla anlamsal seçiciler, klavye ağırlıklı giriş, düğme merkezine işaretçi tıklaması ve görünür eylem listesinden seçim kullanır. Klavye tarifi tamamen klavye kullanan bir kişiyi temsil etmez. Bütün girdiler kurmacadır.
- Her ziyarette yeni başsız Chromium, tek yerel sunucu, bir oturum ve aynı üç görev bulunur. Eşzamanlılık bir, üst sınır 30 adım ve 180 saniyedir. Yalnız `127.0.0.1:3115` hedeflenir. Araştırma oturumu yalnız prova izni sonrasında açılır. Otomasyonun kutuyu işaretlemesi insan izni sayılmaz.
- [Sabit kural](../lib/risk/score.ts) için `rehearsal-v1` kullanılır. Skor 0,20 altında düşük risk, 0,20–0,50 arasında kararsız, 0,50 ve üzerinde yüksek risk gerekçesi üretir. Kararsız ve yüksek skor ek doğrulama ister. Eksik kanıtta skor `null` kalır. Ek doğrulama yalnız örnek oyda uygulanır.
- Deneme sayısı 20, planlanan karar sayısı 60’tır. Kayıtsız görevler ayrıca eksik sayılır. Mevcut bir `insufficient_evidence` kararı ile hiç oluşmamış bir karar farklıdır. Süre ve istek medyanları yalnız ölçülebilen değerlerden hesaplanır. Oy ve ek doğrulama sayıları görev sayısından ayrı tutulur. Başarısız denemeler silinmez ve yenileriyle değiştirilmez.

## Yeniden üretim

Node 22.20.0, npm 11.11.0 ve temiz çalışma dizini gerekir. Arşivde `SOURCE_REVISION` bulunmalıdır. İlk kurulumda ağ gerekir. Başka Next süreci çalıştırma. 3115 boş olmalı.

```sh
npm ci
npx playwright install chromium
npm run study:benchmark
```

[Komut](../scripts/benchmark.ts) üretim derlemesini alır, çalışma planını kaydeder ve yalnız loopback üzerinde Next.js başlatır. Bir deney kimliğiyle ayrılmış `data/benchmarks/<kimlik>/` altında plan, koşu günlükleri, SQLite ve `report.json` oluşur. Aynı sürümde `npm run study:benchmark -- <kimlik>` yalnız saklanan kanıtları yeniden okur. Bu komut yeni tarayıcı açmaz. Rapor, ham kayıt özeti veya sürüm farklıysa işlem hata verir. Yeni deney ayrı kimlik alır. Ham dosyaları Git’e veya teslim ZIP’ine ekleme.

Her kayıt için sunucu kesimindeki olaylar yeniden özetlenir. Aynı risk motorunun kararı, işlem bağı, oy seçeneği ve gerektiğinde tüketilen grant veritabanıyla karşılaştırılır. Yanlış kaynak, oturum tekrarı, bozuk karar veya eksik günlük denetimi durdurur. Teknik olarak başarısız ama kaydedilmiş denemeler rapora dahil edilir ve komut başarısız döner. Özeti almak dosyaların kaynağını tek başına kanıtlamaz.

## Yorum sınırı

Ölçümler aynı sistem üzerindeki yazılım davranışını betimler. İnsan örneklemi, katılımcı kodu, kullanıcı yükü ölçümü veya doğrulanmış insan etiketi yoktur. Sentetik eğitim ve hata enjeksiyonu ayrı yazılım testleridir. Ajan denemeleri model çağrısı kanıtıyla ayrıca raporlanır. Yerel hız, ara yüz bekleme süreleri ve otomasyon araçları sonuçları etkiler. Eşikler bu deneye göre ayarlanmaz.
