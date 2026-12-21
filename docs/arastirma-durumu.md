# HumanPass · Teknik durum ve teslim

**Etkin kapsam** · Yerel otomasyon, işlem öncesi sinyaller ve ek doğrulama. İnsan pilotu iptal edildi. Katılımcı bulmak, kişi kodu tutmak, sahada veri toplamak veya insan–bot sınıflandırıcısı eğitmek yapılacaklar listesinde yok. [İş bölümü ve danışman metni](ekip-gelistirme-plani.md) geçerli.

| Sorumlu | Yapılan iş | Kalan iş |
| --- | --- | --- |
| Can Batu | P01–P04, P06, P07A, P08A/B/D. İzin, SQLite, silme ve yerel oturum sınırları. PR #8 CI geçti ve `5c252db` ile birleşti. | Yeni katılımcısız sürümü ayrı PR ve CI üzerinden doğrula. Önceki inceleme istisnası yeni PR’a taşınmaz. |
| Can Batu | P05, P09, P11, P13–P18, P20–P22. Gerçek tarayıcı, kayıt, karar, grant, oy ve panel. [20 ziyaretin denetimi](deney-sonuclari.md) tamamlandı. | İkinci bilgisayarda kurulum ve demo. Otomatik klavye ve mobil testlerinin sınırlarını belirt. |
| Enes | P05 ajan adaptörü ve P07B/P08C koşu kayıt altyapısı hazır. AI koşusu `not_run`. | [İlk gün rehberi](../research/README.md) ile yerel modelin seçtiği adımları, deneme sayısını, hataları ve maliyeti kaydet. |
| Enes | P10, P12, P19 ve P24 için sentetik grup ayrımı, eğitim ve Python–TypeScript eşlik testleri mevcut. | Ajan vaka notunu ve analiz sınırlarını P26 için Can’a ilet. Gerçek iki sınıflı eğitim yapma. |
| Can Batu | P25–P28 yöntem, sonuç, rapor, demo ve paket komutları hazır. | Kapsamı danışmana teyit ettir, Enes’in doğrulanmış çıktısını veya çalıştırılmadı kaydını ekle. Sunum provası, kurum biçimi, son sürüm ve teslim kaydını tamamla. |

## Kapsam dışı kalanlar

Eski G1 insan pilotu, G2 veri kilidi ve G3 model seçimi geçilmedi. P23 kör otomasyon ve P24 kör test analizi uygulanmadı. Ayrılmış tarifler kullanılmadı. Sentetik örnekler insan verisi değildir. Tek makinedeki ölçümden yanlış alarm, adalet, insan tespiti veya kullanıcı deneyimi sonucu çıkarılamaz. Monad demosu ayrı kalır.
