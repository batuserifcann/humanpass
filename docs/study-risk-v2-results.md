# HumanPass V2 gölge değerlendirmesi

Yerel otomasyon deneyinde işlemleri V1 yönetti. V2 aynı kayıtlar üzerinden öneri üretti. [Çalıştırma kılavuzu](study-risk-v2.md) bu karşılaştırmayı tekrarlamak için gereken komutları içeriyor. Politika sürümü `lab-v2-1`, kaynak özetinin ilk 12 karakteri `849bcc691b11`.

## Örneklem ve sonuçlar

Planlanan, başlatılan ve tamamlanan ziyaret sayısı 50'dir. Bunların 40'ı masaüstü, 10'u Pixel 5 emülasyonlu mobil ziyarettir ve her ziyarette 3 görev vardır. Hata veya eksik geçmiş yoktur. Yeniden okumada 150 eşleşme elde edilmiş ve iki özdeş rapor üretilmiştir.

V2, 125 görevi puanladı. 20 form ve 5 oy için yeterli kanıt yoktu. V2’nin 54 doğrulama önerisinin 25’i bu nedenle oluştu.

V1, 90 görevde kontrol gerektiğini bildirdi. Uygulama yalnızca oy verirken kontrol yaptı. Otomasyon 34 kontrolü geçti, 34 tek kullanımlık yetki tüketildi ve toplam 50 oy kaydedildi. V2’nin doğrulama önerisi 150 görevin 56’sında V1’in önerisinden, 48’inde fiilen uygulanan kontrolden farklıydı.

|Görev|V1 kontrol istedi|V1 kontrol uyguladı|V2 geçir|V2 izle|V2 doğrula|
|---|---|---|---|---|---|
|Katalog|28|0|41|9|0|
|Form|28|0|11|14|25|
|Oy|34|34|5|16|29|

Aşağıdaki her grupta 5 ziyaret ve 15 görev vardır.

|Otomasyon profili|Puanlanan görev / 15|V1 oy kontrolü / 5|V2 form kontrolü önerisi / 5|V2 oy kontrolü önerisi / 5|
|---|---|---|---|---|
|base-keyboard|10|5|2|5|
|base-pointer|10|5|5|5|
|base-reactive|10|5|5|5|
|base-semantic|10|5|5|5|
|extra keyboard|15|4|1|0|
|mouse|15|0|0|4|
|mouseKeys|15|0|0|5|
|synthetic pen|15|0|0|0|
|mobile touch|10|5|5|0|
|mobile touchKeys|15|5|2|0|

## Gerekçeler ve sınırlılıklar

Mobil simülasyondaki 10 oyda V2 orta risk hesapladı. Temas ve zamanlama gruplarından yalnızca temas eşiği aştı. Puanlı görevlerde doğrulama önermek için iki bağımsız bulgu gerektiğinden V2 bu oyların tümünde “izle” önerdi. Ek klavye grubunda da tek bulgu vardı ve sonuç “izle” oldu. Sentetik kalem grubundaki beş oyda V2 düşük risk hesaplayıp “geçir” önerdi.

Deneyde insan katılımcı ve fiziksel mobil cihaz kullanılmadı. Bu sonuçlardan insanlarla otomasyonu ayırma başarısı hesaplanamaz. Eşikler deneysel ve R38 kabul kontrolleri henüz tamamlanmadı. Aynı örneğe göre eşik ayarlamadan yeni bir seride tek bulgulu kararları yeniden incelemek gerekiyor.
