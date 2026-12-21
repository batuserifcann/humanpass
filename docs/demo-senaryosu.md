# HumanPass yerel laboratuvar provası

Bir defa Node 22.20.0 ve npm 11.11.0 ile `npm ci`, `npx playwright install chromium` ve `npm run build` çalıştır. İlk kurulumda ağ gerekir. Laboratuvarı aynı anda başka bir Next sunucusu veya E2E ile çalıştırma. Üretim derlemesini boş blockchain ayarlarıyla al.

## Canlı yerel işlem

1. `npm run lab -- --production` çalıştır. Geliştirmede derleme olmadan `npm run lab` kullanılabilir. [Laboratuvarı aç](http://127.0.0.1:3115/research). Bu komut yerel prova veritabanını ve keşif amaçlı kuralları seçer.
2. Onay kutusunu işaretleyene kadar başlangıç düğmesi kapalıdır. Geliştirici provası için kayıt kapsamını oku. Kayıt iznini verdikten sonra M42 kodunu ara, defteri seç, Mavi yaz ve 2 seç. A seçeneğiyle deneme oyu gönder.
3. Hız ve istekler kararı etkiler. Kısa işlemde ek doğrulama çıkabilir. Yanlış yanıt verip kalan denemeyi kontrol et, ardından ekrandaki toplamı yaz. İptal veya süre aşımında oy oluşmamalı. Tek başarılı kayıt HTTP 201 ile doğrulanır.
4. Kararları incele bağlantısından üç görevi karşılaştır. İşlem, gerekçe, eksik sinyal, sürüm ve oy durumunu kontrol et. Panel yalnız aynı geçerli ziyaretin kayıtlarını gösterir. İzni geri çek ve sil düğmesi bu ziyareti siler. Prova örneklerini ölçüm dosyalarından ayrı tut.
5. Oturum 30 dakika, karar en fazla 120 saniyedir. Yeni ziyaret eski kararı uzatmaz. Araştırma kayıtları `data/rehearsal.sqlite` içindedir. Sunucuyu Ctrl+C ile kapat.

## Kontrollü prova ve hata örneği

- Sunucu açıkken ayrı terminalde `npm run study:run -- semantic 11` komutu aynı ekranda bir yerel scripted ziyaret gerçekleştirir. `keyboard`, `pointer` ve `reactive` diğer geliştirme tarifleridir. Koşu günlüğü `data/runs/` içindedir. Bunlar gerçek AI ajanı değildir.
- Sunucuyu kapat. `npm run -s report:pilot` kayıtlı sentetik örneği yeniden sayar. `npm run test:lab -- -g missing` son tamamlama olayını düşürüp gerçek sunucuda eksik kanıt, ek doğrulama ve kayıt akışını gösterir. `--headed` eklenebilir. 3116 portu boş olmalı. Bu hata enjeksiyonunu gerçek deney olarak raporlama.
- `npm run test:research` önceki fixture tabanlı HTTP testidir. Yeni tarayıcı akışı için `npm run test:lab` kullan. Anahtarsız demo için Monad, harici model, cüzdan ve RPC gerekmez. Zincir yapılandırması yokken blockchain demosunu atla.

## Ölçüm ve sunum

Diğer sunucuyu kapattıktan sonra [deneyi](study-methods.md) çalıştır. Canlı sunumda [sonuç tablosu](deney-sonuclari.md) ile aynı kayıtlardan tekrar denetimi göster. Bir işlemde yetki tüketildiğini ve otomasyonun da soruyu çözebildiğini açıkla. Yerel geliştirici provasını insan örneklemi olarak sayma.
