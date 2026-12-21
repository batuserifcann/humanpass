# P21 ve P28 · Teslim kontrol listesi

Bu listeyi her aday sürüm için yeniden uygulayın. Kaynak paketini, çalışan deneyi ve akademik teslimi ayrı kaydedin. Eski takvimden tarih veya onay devralmayın.

## 1. Kaynağı doğrula

1. Git çalışma alanında `git status --short` ile beklenmeyen değişiklik olmadığını kontrol edin. `git rev-parse HEAD` ile commit’i kaydedin. Paket üretimi için `npm run package:can` kullanın.
2. [Manifestteki](teslim-manifesti.md) dosya listesini kontrol edin. ZIP’in yanındaki SHA-256 dosyasını, ZIP’le aynı dizinde `shasum -a 256 -c humanpass-<sürüm>.zip.sha256` ile doğrulayın. Beklenen özeti ayrıca teslim kaydıyla karşılaştırın.
3. Paketi boş bir dizine çıkarın. `SOURCE_REVISION` içeriği beklenen commit olmalı. Mevcut projeden .env dosyası, node_modules, .next, derleyici çıktısı veya veritabanı kopyalamayın.

## 2. Temiz kurulum ve otomatik prova

Node 22.20.0, npm 11.11.0, Python 3.12 ve Playwright Chromium gerekir. Aynı dizindeki geliştirme sunucusunu kapatın. 3100, 3114 ve 3116 portları boş olmalı. İlk kurulumda npm paketleri, Solidity 0.8.28 ve eksikse Chromium için ağ gerekebilir.

```sh
node --version
npm --version
python3 --version
npm ci
npx playwright install chromium
python3.12 -m venv data/.venv
source data/.venv/bin/activate
python -m pip install -r research/requirements.txt
npm run test:ml
npm run check:can -- --full
npm run -s measure:collection
```

`check:can` kısa modda lint, tip denetimi, Vitest, Hardhat ve araştırma HTTP testlerini çalıştırır. Tam mod bunların ardından laboratuvar tarayıcı testlerini, sentetik pilot sayımını, gecikme ölçümünü, iki legacy tarayıcı modunu ve üretim derlemesini çalıştırır. İlk başarısızlıkta durur. `.sisyphus/evidence/research-check.json` içinde doğru commit, `full=true`, `passed=true` ve 11 başarılı komut aranır. Arşivde Git temizlik alanları `null` olur. Bunlar temiz çalışma alanı beyanı sayılmaz.

- [ ] Pilot örneğinde 1 ziyaret ve 3 görev, boş girdide tanımsız oranlar var.
- [ ] Grant olmadan korunan oy reddediliyor. Eşzamanlı tekrar sonucunda bir kayıt var. Süreç yeniden başlayınca işlem tekrarlanmıyor.
- [ ] Yetki geri çekme ve veri silme sonrası aynı oturumla işlem yapılamıyor.
- [ ] Blockchain ayarsızken uygulama açılıyor, sahte proof oluşmuyor. Mock modu ayrı sonuç olarak kayıtlı.
- [ ] Üretim derlemesi başarılı. Süre ve başarısızlıklar saklandı. Hata varsa kart, sürüm, tekrarlama komutu, sorumlu ve tekrar test sonucu yazıldı.

Ek olarak [laboratuvar senaryosunu](demo-senaryosu.md) ağsız üretim provasında uygula. İzin öncesi araştırma isteği çıkmadığını, üç kararın ve tek oyun yazıldığını, panel filtresi ile geri çekmeyi doğrula. Python çıktılarını ve çiftli ölçümü ayrıca sakla. GitHub Actions iş akışı yerel çalıştırmayla doğrulanmış sayılmaz.

## 3. Gerçek entegrasyon ve akademik teslim

| Kontrol | Kiminle | Kapatma kanıtı |
| --- | --- | --- |
| P01 ve P06 | Can Batu, Enes ve danışman | Ortak örnek yorumu, izin ve geri çekme yolu, saklama tarihleri |
| P07A/B, P08A | Can Batu ve Enes | G1 kararı, gerçek ziyaret sayımı, ret ve eksikler, çapraz kontrol |
| P13, P14, P20 | Can Batu ve Enes | Gerçek P04, P09/P11, P12/P19 ve P15 bağlantıları, P16/P17 kullanıcı akışı, iki makinede aynı sonuç, gecikme farkı |
| P21 | Can Batu | Birleşik sürümde CI, temiz kurulum ve kritik hata listesi |
| P24–P26 | Can Batu ve Enes | Kör ölçümler, sınırlılıklar, her iddia için komut ve manifest, teknik bölüm incelemesi |
| P27–P28 | Can Batu ve Enes | Demo, slayt, rapor, dosya özetleri, ikinci makine provası ve teslim kaydı |

Prova soruları için herkes birer örnekle cevap vermeli. Geç batch neden skoru değiştirmiyor? Yetersiz kanıtta işlem hangi koşulla yapılabiliyor? Test grubunu eğitimden nasıl ayırdık? On-chain proof niçin belirli bir oyu kanıtlamıyor? Gerçek katılımcı ve otomasyonlar hakkında hangi sonucu henüz söyleyemiyoruz?

Can Batu izin eşlemesini, sunucu ve arşiv kopyalarını ve silme kaydını kontrol eder. Enes etkilenen geliştirme verilerini ve model sürümlerini belirler. İki kişi silme sonucunu çapraz kontrol eder. Sorumlular ve tarihler yazılı kesinleşmeden insan verisi toplamayın. Teslim tarihi, hedef kurum, sürüm ve doğrulayan kişi ancak teslim gerçekten yapıldığında kaydedilir.
