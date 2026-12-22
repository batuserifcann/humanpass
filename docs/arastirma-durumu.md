# HumanPass · Teknik durum ve teslim

**Etkin kapsam** · Yerel otomasyon, işlem öncesi sinyaller ve ek doğrulama. İnsan pilotu iptal edildi. Katılımcı bulmak, kişi kodu tutmak, sahada veri toplamak veya insan–bot sınıflandırıcısı eğitmek yapılacaklar listesinde yok. [İş bölümü ve danışman metni](ekip-gelistirme-plani.md) geçerli.

| Sorumlu | Yapılan iş | Kalan iş |
| --- | --- | --- |
| Can Batu | P01–P04, P06, P07A, P08A/B/D. İzin, SQLite, silme ve yerel oturum sınırları. PR #10 ile `46a0173` üzerinde eski demo kaldırıldı. Ana adres araştırma ekranına gider. | Yeni sürümlerin CI sonucunu ayrıca doğrula. Önceki inceleme istisnası yeni PR’a taşınmaz. |
| Can Batu | P05, P09, P11, P13–P18, P20–P22. Gerçek tarayıcı, kayıt, karar, grant, oy ve panel. [20 ziyaretin denetimi](deney-sonuclari.md) tamamlandı. | İkinci bilgisayarda kurulum ve demo. Mobil emülasyon ve seçili klavye testleri insan deneyimini ölçmez. |
| Enes | P05 ajan adaptörü ve P07B/P08C koşu kayıt altyapısı hazır. AI koşusu `not_run`. | [İlk gün rehberi](../research/README.md) ile yerel modelin seçtiği adımları, deneme sayısını, hataları ve maliyeti kaydet. |
| Enes | P10, P12, P19 ve P24 için sentetik grup ayrımı, eğitim ve Python–TypeScript eşlik testleri mevcut. | Ajan vaka notunu ve analiz sınırlarını P26 için Can’a ilet. Gerçek iki sınıflı eğitim yapma. |
| Can Batu | P25. [Yöntem](study-methods.md) ve [22 Aralık ölçümü](deney-sonuclari.md) hazır. `46a0173` üzerinde 20/20 ziyaret, 60/60 karar ve 20 oy. Aynı kaydın yeniden denetimi eşleşti. | Farklı bilgisayardaki tekrarı ayrı raporla. Yeni denemelere önceki süreleri taşıma. |
| Can Batu | P26. [Teknik rapor](bitirme-raporu.md) karar gerekçelerini, sentetik gecikmeleri ve yöntem sınırlarını ayırıyor. Ajan kolu `not_run`. | Danışmanın kapsam yanıtı ve kurum biçimi bekleniyor. Enes'in doğrulanmış vaka özetini veya çalışmama nedenini ayrı ekle. |
| Can Batu | P27. [Dokuz slayt](savunma.md), konuşmacı notları ve [üretim provası](demo-senaryosu.md) hazır. | Gerçek sunum süresini ölç, ikinci cihazda ortak demoyu ve çevrimdışı gösterimi kaydet. |
| Can Batu | P28. [Paket doğrulaması](teslim-manifesti.md) ve deneme geçmişi mevcut. Adayın tam sürümü ve özeti ZIP'in yanında tutulur. | [Kontrol listesini](teslim-kontrol-listesi.md) aday başına uygula. Nihai sürüm, saklama kararı, kanal ve gerçek teslim zamanı açık. |

## 22 Aralık üretim provası

P27 ön denemesinde `46a0173` uygulamasının üretim derlemesi ve henüz commit edilmemiş testler kullanıldı. Mobil iptal akışında 18 senaryodan biri SQLite kilidiyle durdu. Ekran toplamanın durduğunu gösterdiğinde sunucu iptal kaydını henüz tamamlamamış olabiliyordu. İlk sonuç 17/18 olarak saklandı. Bu bir tarayıcı testi hatasıydı. Ölçüm ziyaretlerinin paydasına dahil edilmedi.

`292fecf` içindeki düzeltme iptal isteğinin HTTP 200 yanıtını ve gövdesini bekliyor. Ardından ilgili doğrulamanın iptal durumunu ve sıfır oyu kontrol ediyor. Can'ın alanındaki bu test, üretim derlemesinde `HUMANPASS_LAB_PRODUCTION=1 npm run test:lab -- --project=mobile -g 'P20/P22 · cancel' --repeat-each=5` ile 5/5, ardından iki profilde 18/18 geçti. Bu geliştirme provası, son ZIP'in temiz kurulum kaydından ayrıdır.

## Kapsam dışı kalanlar

Eski G1 insan pilotu, G2 veri kilidi ve G3 model seçimi geçilmedi. P23 kör otomasyon ve P24 kör test analizi uygulanmadı. Ayrılmış tarifler kullanılmadı. Sentetik örnekler insan verisi değildir. Tek makinedeki ölçümden yanlış alarm, adalet, insan tespiti veya kullanıcı deneyimi sonucu çıkarılamaz.
