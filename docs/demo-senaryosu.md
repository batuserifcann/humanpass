# HumanPass yerel laboratuvar provası

Bir defa Node 22.20.0 ve npm 11.11.0 ile `npm ci`, `npx playwright install chromium` ve `npm run build` çalıştır. İlk kurulumda ağ gerekir. Laboratuvarı aynı anda başka bir Next sunucusu veya E2E ile çalıştırma. Canlı provada çerezleri, ziyaret kodunu, ham kayıtları ve yerel günlükleri yansıtma.

## Sunum öncesi üretim kontrolü

Derlemeden sonra 3116 portu boşken `HUMANPASS_LAB_PRODUCTION=1 npm run test:lab` çalıştır. Komut kendi üretim sunucusunu açar ve her senaryoda geçici SQLite kaydı kullanır. 9 senaryonun hem masaüstü hem Pixel 5 emülasyonunda geçmesini bekle. Üretim modunda tarayıcı bağlamı yalnız yerel sunucuya HTTP(S) isteği gönderebilir. Bu kontrol işletim sisteminin ağ bağlantısını kesmez. Servis çalışanları devre dışıdır. [Playwright yönlendirme kapsamı](https://playwright.dev/docs/api/class-browsercontext#browser-context-route).

Başarısızlıkta yeniden çalıştırmadan önce konsol çıktısını ve `.sisyphus/evidence/lab-production/` klasörünü yerel olarak ayrı bir adla sakla. İptal senaryosunda ekrandaki durma mesajı sunucu yazmasından önce görünebilir. İptal isteğinin yanıtını, kayıttaki iptal sonucunu ve sıfır oyu birlikte kontrol et.

## Canlı yerel işlem

1. `npm run lab -- --production` çalıştır. Geliştirmede derleme olmadan `npm run lab` kullanılabilir. [Laboratuvarı aç](http://127.0.0.1:3115/research). Bu komut yerel prova veritabanını ve keşif amaçlı kuralları seçer.
2. Onay kutusunu işaretleyene kadar başlangıç düğmesi kapalıdır. Geliştirici provası için kayıt kapsamını oku. Kayıt iznini verdikten sonra M42 kodunu ara, defteri seç, Mavi yaz ve 2 seç. A seçeneğiyle deneme oyu gönder.
3. Hız ve istekler kararı etkiler. Kısa işlemde ek doğrulama çıkabilir. Yanlış yanıt verip kalan denemeyi kontrol et, ardından ekrandaki toplamı yaz. İptal veya süre aşımında oy oluşmamalı. Tek başarılı kayıt HTTP 201 ile doğrulanır.
4. Kararları incele bağlantısından üç görevi karşılaştır. İşlem, gerekçe, eksik sinyal, sürüm ve oy durumunu kontrol et. Panel yalnız aynı geçerli ziyaretin kayıtlarını gösterir. İzni geri çek ve sil düğmesi bu ziyareti siler. Prova örneklerini ölçüm dosyalarından ayrı tut.
5. Oturum 30 dakika, karar en fazla 120 saniyedir. Yeni ziyaret eski kararı uzatmaz. Araştırma kayıtları `data/rehearsal.sqlite` içindedir. Sunucuyu Ctrl+C ile kapat.

## Kontrollü prova ve hata örneği

- Sunucu açıkken ayrı terminalde `npm run study:run -- semantic 11` komutu aynı ekranda bir yerel scripted ziyaret gerçekleştirir. `keyboard`, `pointer` ve `reactive` diğer geliştirme tarifleridir. Koşu günlüğü `data/runs/` içindedir. Bunlar gerçek AI ajanı değildir.
- Sunucuyu kapat. `npm run -s report:pilot` kayıtlı sentetik örneği yeniden sayar. `npm run test:lab -- -g missing` son tamamlama olayını düşürüp gerçek sunucuda eksik kanıt, ek doğrulama ve kayıt akışını gösterir. `--headed` eklenebilir. 3116 portu boş olmalı. Bu hata enjeksiyonunu gerçek deney olarak raporlama.
- `npm run test:research` önceki fixture tabanlı HTTP testidir. Yeni tarayıcı akışı için `npm run test:lab` kullan. Yerel prova için harici model gerekmez.

## Ölçüm ve sunum

Diğer sunucuyu kapattıktan sonra [deneyi](study-methods.md) çalıştır. Canlı sunumda [sonuç tablosu](deney-sonuclari.md) ile aynı kayıtlardan tekrar denetimi göster. Bir işlemde yetki tüketildiğini ve otomasyonun da soruyu çözebildiğini açıkla. Yerel geliştirici provasını insan örneklemi olarak sayma.

### Altı dakikalık savunma planı

| Süre hedefi | Slaytlar | Gösterilecek kanıt |
| --- | --- | --- |
| 0:00–1:00 | 1–2 | Dört tarif, beş tekrar ve ziyaret başına üç görev. |
| 1:00–2:00 | 3–4 | Beşinci sunucu kaydındaki kesim, geç gelen olay ve skorun neden boş kaldığı. |
| 2:00–3:15 | 5–7 | 39 kararsız ve 21 yüksek skor. Yalnız oyda soru. Tek kullanımlık yetki ve tekrar isteği. |
| 3:15–3:50 | 8 | [Ajan vakası](ajan-vakasi.md). Enes’in iki koşusu ve altı düşük risk kararı. Donanım ve sunucu modu farklı. |
| 3:50–5:30 | 9 | Yerel ziyaret, yanlış yanıt, tek oy, panel filtresi ve geri çekme. |
| 5:30–6:00 | 10 | Otomasyon da soruyu çözebildi. İnsan tespiti ve saha başarımı ölçülmedi. |

Bu süreler plan değeridir. [Savunma kaynağı](savunma.md) Marp biçimindedir. Konuşmacı notları her slaydın altındaki yorumlarda bulunur. PDF hazırlamak için Marp CLI 4.5.1 kurulu ortamda proje kökünden `marp docs/savunma.md --pdf -o HumanPass.pdf` çalıştır ve çıktıyı Git dışında sakla. Kurum şablonu henüz sağlanmadı.

Soru çıkmazsa düşük risk kararını göster. Senaryoyu zorlamak için eşikleri değiştirme. Önceden derlenmiş ayrı kopyada `HUMANPASS_LAB_PRODUCTION=1 npm run test:lab -- --project=desktop -g missing --headed` ile eksik kanıtı göster. Sunucu açılamazsa kayıtlı toplu tabloyu ve sunumu kullan. Canlı gösterimin yapılamadığını belirt.
