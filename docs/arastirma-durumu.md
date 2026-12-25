# HumanPass · Teknik durum ve teslim

**Etkin kapsam** · Yerel otomasyon, işlem öncesi sinyaller ve ek doğrulama. İnsan pilotu iptal edildi. Katılımcı bulmak, kişi kodu tutmak, sahada veri toplamak veya insan–bot sınıflandırıcısı eğitmek yapılacaklar listesinde yok. [İş bölümü ve danışman metni](ekip-gelistirme-plani.md) geçerli.

| Sorumlu | Yapılan iş | Kalan iş |
| --- | --- | --- |
| Can Batu | P01–P04, P06, P07A, P08A/B/D. İzin, SQLite, silme ve yerel oturum sınırları. PR #10 ile `46a0173` üzerinde eski demo kaldırıldı. Ana adres araştırma ekranına gider. | Yeni sürümlerin CI sonucunu ayrıca doğrula. Önceki inceleme istisnası yeni PR’a taşınmaz. |
| Can Batu | P05, P09, P11, P13–P18, P20–P22. Gerçek tarayıcı, kayıt, karar, grant, oy ve panel. [20 ziyaretin denetimi](deney-sonuclari.md) tamamlandı. | İkinci bilgisayarda kurulum ve demo. Mobil emülasyon ve seçili klavye testleri insan deneyimini ölçmez. |
| Enes | P05, P07B ve P08C. [PR #13](https://github.com/batuserifcann/humanpass/pull/13) ile koşuya özel geçmiş ve yanıt tekrarı eklendi. Enes, `8d27d3f` üzerinde iki tamamlanmış koşu bildirdi. | Özel kayıtları yerel tut. Model çağrıları Can’ın bilgisayarında tekrarlanmadı. |
| Enes | P10, P12 ve P19 sentetik testlerle sınırlı. P24 için [vaka ve sınırlılıklar](ajan-vakasi.md) P26’ya aktarıldı. | Ortak incelemede kökenin skor girdisi olmadığını denetle. |
| Can Batu | P25. [Yöntem](study-methods.md) ve [22 Aralık ölçümü](deney-sonuclari.md) hazır. `46a0173` üzerinde 20/20 ziyaret, 60/60 karar ve 20 oy. Aynı kaydın yeniden denetimi eşleşti. | Farklı bilgisayardaki tekrarı ayrı raporla. Yeni denemelere önceki süreleri taşıma. |
| Can Batu | P26. [Teknik rapor](bitirme-raporu.md) ayrı ajan vakasını ve `8d27d3f` scripted kontrolünü içeriyor. Aynı scripted kayıtla yeniden denetim eşleşti. | Danışmanın kapsam yanıtı ve kurum biçimi bekleniyor. |
| Can Batu | P27. [On slayt](savunma.md), konuşmacı notları ve [üretim provası](demo-senaryosu.md) hazır. | Gerçek sunum süresini ölç, ikinci cihazda ortak demoyu ve çevrimdışı gösterimi kaydet. |
| Can Batu | P28. [Paket doğrulaması](teslim-manifesti.md) ve deneme geçmişi mevcut. Adayın tam sürümü ve özeti ZIP'in yanında tutulur. | [Kontrol listesini](teslim-kontrol-listesi.md) aday başına uygula. Nihai sürüm, saklama kararı, kanal ve gerçek teslim zamanı açık. |

## V2 teslim adayı

`can/v2-davranis-olcumu` dalındaki yerel risk V2 serisi teslim adayıdır. [Kabul kaydında](study-risk-v2-acceptance.md) 150 gölge kararı ve 96 bağımsız kararın yeniden okunması belgelenir. Web demosu V1 ile çalışır. Bağımsız V2 serisi ayrı bir yerel veritabanında ve komut satırında çalıştırılır. [Bitirme raporu](bitirme-raporu.md) Meltem’in literatür taramasından seçilen çalışmaları ve Enes’in daha önce raporlanan V1 ajan vakasını içerir. AdSERP ayrı araştırma dalındadır.

Paketin sürüm ve bütünlük bilgisi paketin yanındaki manifestte kayıtlıdır. İkinci fiziksel makinede ortak prova, canlı sunum süresi, danışman kapsam yanıtı, kurum biçimi ve gerçek teslim kaydı ayrı kabullerdir.

## 23 Aralık · V2 ölçüm altyapısı

[Ölçüm protokolü ve sonuçları](study-measurement-v2.md) yerel geliştirme dalına aittir. M01–M24 yerel kontrolleri geçti. 224 birim ve API testi, 26 ölçüm senaryosu ve üç maliyet ve ağ testi doğrulandı. 20 ziyaretin 60 görevi ile altı ayrı etkileşim senaryosu yeniden denetlendi. Eksik ziyaret içeren kontrol kopyasında 60 görev hedefi korunarak 57 karar raporlandı. V1 kararları korunuyor. V2 yalnız yerel provada ayrıca açılabiliyor. Mobil testler Chromium emülasyonunda yapıldı. Yeni risk politikası, model eğitimi veya yayın yapılmadı.

## 22 Aralık üretim provası

P27 ön denemesinde `46a0173` uygulamasının üretim derlemesi ve henüz commit edilmemiş testler kullanıldı. Mobil iptal akışında 18 senaryodan biri SQLite kilidiyle durdu. Ekran toplamanın durduğunu gösterdiğinde sunucu iptal kaydını henüz tamamlamamış olabiliyordu. İlk sonuç 17/18 olarak saklandı. Bu bir tarayıcı testi hatasıydı. Ölçüm ziyaretlerinin paydasına dahil edilmedi.

`292fecf` içindeki düzeltme iptal isteğinin HTTP 200 yanıtını ve gövdesini bekliyor. Ardından ilgili doğrulamanın iptal durumunu ve sıfır oyu kontrol ediyor. Can'ın alanındaki bu test, üretim derlemesinde `HUMANPASS_LAB_PRODUCTION=1 npm run test:lab -- --project=mobile -g 'P20/P22 · cancel' --repeat-each=5` ile 5/5, ardından iki profilde 18/18 geçti. Bu geliştirme provası, son ZIP'in temiz kurulum kaydından ayrıdır.

## Kapsam dışı kalanlar

Eski G1 insan pilotu, G2 veri kilidi ve G3 model seçimi geçilmedi. P23 kör otomasyon ve P24 kör test analizi uygulanmadı. Ayrılmış tarifler kullanılmadı. Sentetik örnekler insan verisi değildir. Tek makinedeki ölçümden yanlış alarm, adalet, insan tespiti veya kullanıcı deneyimi sonucu çıkarılamaz.
