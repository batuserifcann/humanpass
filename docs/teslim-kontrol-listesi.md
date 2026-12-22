# P21 ve P28 · Teslim kontrol listesi

Bu listeyi her aday sürüm için yeniden uygulayın. Kaynak paketini, çalışan deneyi ve akademik teslimi ayrı kaydedin. Eski takvimden tarih veya onay devralmayın.

## 1. Kaynağı doğrula

1. Git çalışma alanında `git status --short` ile beklenmeyen değişiklik olmadığını kontrol edin. `git rev-parse HEAD` ile commit’i kaydedin. Paket üretimi için `npm run package:can` kullanın. Sonradan dosya yazmadan doğrulamak için aynı kaynak sürümünde `npm run package:can -- --verify` çalıştırın.
2. [Manifestteki](teslim-manifesti.md) dosya listesini kontrol edin. ZIP’in yanındaki SHA-256 dosyasını, ZIP’le aynı dizinde `shasum -a 256 -c humanpass-<sürüm>.zip.sha256` ile doğrulayın. Beklenen özeti ayrıca teslim kaydıyla karşılaştırın.
3. Paketi başka bir projenin altında olmayan boş bir dizine çıkarın. `SOURCE_REVISION` içeriği beklenen commit olmalı. Mevcut projeden .env dosyası, node_modules, .next, derleyici çıktısı veya veritabanı kopyalamayın.

## 2. Temiz kurulum ve otomatik prova

Node 22.20.0, npm 11.11.0, Python 3.12, Git, Info-ZIP unzip ve Playwright Chromium gerekir. Paket testleri geçici Git depoları oluşturur. Aynı dizindeki geliştirme sunucusunu kapatın. 3100, 3114, 3115 ve 3116 portları boş olmalı. İlk kurulumda npm ve Python paketleri ile eksikse Chromium için ağ gerekebilir.

```sh
node --version
npm --version
python3.12 --version
npm ci
npx playwright install chromium
python3.12 -m venv data/.venv
source data/.venv/bin/activate
python -m pip install -r research/requirements.txt
npm run test:ml
npm run check:can -- --full
npm run -s measure:collection
HUMANPASS_LAB_PRODUCTION=1 npm run test:lab
```

`check:can` kısa modda lint, tip denetimi, Vitest ve araştırma HTTP testlerini çalıştırır. Tam mod bunların ardından laboratuvar tarayıcı testlerini, sentetik pilot sayımını, gecikme ölçümünü, yapılandırmasız açılışı ve üretim derlemesini çalıştırır. İlk başarısızlıkta durur. `.sisyphus/evidence/research-check.json` içinde doğru commit, `full=true`, `passed=true` ve 9 başarılı komut aranır. Arşivde Git temizlik alanları `null` olur. Bunlar temiz çalışma alanı beyanı sayılmaz.

- [ ] Pilot örneğinde 1 ziyaret ve 3 görev, boş girdide tanımsız oranlar var.
- [ ] Grant olmadan korunan oy reddediliyor. Eşzamanlı tekrar sonucunda bir kayıt var. Süreç yeniden başlayınca işlem tekrarlanmıyor.
- [ ] Yetki geri çekme ve veri silme sonrası aynı oturumla işlem yapılamıyor.
- [ ] Ana adres araştırma ekranını açıyor. Veritabanı yapılandırılmadığında oturum açma isteği HTTP 503 döndürüyor.
- [ ] Üretim derlemesi başarılı. Süre ve başarısızlıklar saklandı. Hata varsa kart, sürüm, tekrarlama komutu, sorumlu ve tekrar test sonucu yazıldı.

Tam Git kontrolü başlangıç ve bitişte temiz çalışma alanı gerektirir. Kısa kontrol geliştirme sırasında değişikliklerle çalışabilir. Son raporun yanında `.sisyphus/evidence/checks/` her koşunun ayrı JSON kaydını tutar. Hatalı komut satırı seçenekleri kontrol başlamadan reddedilir. Ayrı çalışan Python, çiftli ölçüm ve üretim provası bu dokuz komutun dışındadır. Çıktılarını ve başarısız denemeleri ayrıca saklayın.

Ek olarak [laboratuvar senaryosunu](demo-senaryosu.md) ağsız üretim provasında uygulayın. İzin öncesi araştırma isteği çıkmadığını, üç kararın ve tek oyun yazıldığını, panel filtresi ile geri çekmeyi doğrulayın. Tarayıcıdaki dış istek engeli tüm cihazın çevrimdışı çalıştığını göstermez. GitHub Actions iş akışı yerel çalıştırmayla doğrulanmış sayılmaz.

## 3. Katılımcısız çalışma ve akademik teslim

- [ ] Can, 3115 portu boşken `npm run study:benchmark` çalıştırır. Raporu aynı kimlikle yeniden okur. Yeni koşuyu önceki sürümün sayılarıyla değiştirmez.
- [ ] Can ve Enes ikinci makinede bir izinli yerel prova, bir yetersiz kanıt ve bir hatalı doğrulama örneğini inceler. İnsan verisi veya AI etiketi eklemez.
- [x] Enes `8d27d3f` üzerindeki iki koşuyu ve önceki denemeleri [anonim vaka kaydı](ajan-vakasi.md) için iletti. Bu işaret yalnız bu sürümün özetini kapsar. Aday ZIP üzerinde yeni bir model koşusu anlamına gelmez.
- [ ] Can kapsam değişikliği için danışman yanıtını, kurum şablonunu, kaynakları, demo ve sunumu kontrol eder. İnsan sınıflandırma başarımı veya ekip onayı varsaymaz.
- [ ] Teslim commit’i, ZIP özeti, sınırlılıklar, kanıtların saklama kararı, teslim kanalı ve gerçek teslim zamanı kayda girer.

Savunmada karar kesimini, eksik kanıt ile düşük risk farkını, doğrulama sonucunun oyla bağını ve botun neden aritmetik kontrolü geçebildiğini göster.

## 4. İkinci bilgisayarda ortak prova tutanağı

Bu tabloyu paket dışında kopyalayın. Her gözlemi gerçekleştiği sırada yazın. Önceki Windows ajan denemeleri ile aynı makinede açılan temiz dizin bu kontrolü karşılamaz.

| Kontrol | Kayda girecek gözlem | Sonuç |
| --- | --- | --- |
| Kaynak ve ortam | Tarih, cihaz, işletim sistemi, Node ve Chromium sürümleri, tam commit, ZIP SHA-256 | Bekliyor |
| Yerel ziyaret | İzin öncesi araştırma isteği sayısı, üç karar, oy kaydı ve geri çekme sonrası sonuç | Bekliyor |
| Eksik kanıt | Son tamamlama olayı gelmeyince karar, skor ve ek soru | Bekliyor |
| Yanlış yanıt | Hatalı yanıttan sonraki oy sayısı ve geçerli yanıttan sonraki oy sayısı | Bekliyor |
| Ortak okuma | [Örnek işlem](study-protocol.md#ortak-okuma-provası) için iki bağımsız yorum ve varsa görüş ayrılığı | Bekliyor |
| Savunma | Gerçek süre, çevrimdışı açılan dosyalar, aksaklıklar ve tekrar sonucu | Bekliyor |

Oturum kimliği, ham istek, çerez veya yetki değerlerini tutanağa eklemeyin.
