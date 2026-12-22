# HumanPass · Can Batu ve Enes’in çalışma planı

**Katılımcı toplanmayacak.** Bitirme çalışmasının teknik kapsamı kontrollü yerel otomasyon ve işlem güvenilirliğidir. Danışmanın bu daraltılmış kapsamı kabul ettiğine ilişkin kayıt yok. Can Batu kapsamı danışmana sunar. İnsan pilotu ve gerçek verili insan–bot sınıflandırması teslim koşullarından çıkarıldı.

[Enes’in ilk gün rehberi](../research/README.md) · [Teknik durum](arastirma-durumu.md) · [Deney yöntemi](study-methods.md) · [Sonuçlar](deney-sonuclari.md)

## İş bölümü ve bağımlılıklar

| Kartlar | Sorumlu | Etkin iş ve doğrulama |
| --- | --- | --- |
| P01, P02 | Can Batu | DTO v1, deney kapsamı, CI ve anahtarsız temiz kurulum. Değişen kapsamı raporla tutarlı tut. |
| P03, P04, P06, P08A/B/D | Can Batu | Yalnız yerel prova. İzin öncesi telemetriyi engelle, oturum, kayıt ve silme bağlarını test et. Katılımcı listesi ve saha arşivi oluşturma. |
| P05, P07A, P09, P11 | Can Batu | Dört scripted tarif, ayrılmış çalışma dizini, süreler, sıralı alım ve karar tekrarı. Başarısız denemeleri koru. |
| P05, P07B, P08C | Enes | Ücretsiz yerel modelin eylem seçtiği koşu. Model, seed, adım, maliyet ve hata kanıtı. Model çalışmadıysa `not_run`. |
| P10, P12, P19 | Enes | Python analizi, grup sızıntısı ve skor eşliği yalnız sentetik testlerde. İnsan etiketli model eğitimi, eşik seçimi ve doğruluk iddiası yok. |
| P13–P18 | Can Batu | Tek risk motoru, işleme bağlı oy, tek kullanımlık grant, karar paneli ve erişilebilirlik için teknik kontroller. |
| P20–P23 | Can Batu | API ve tarayıcı regresyonları, ağ ve kanıt hataları, tekrar ve eşzamanlılık. P23 kör aileleri kilitli kalır, yerel tariflerle karıştırılmaz. |
| P24, P26 katkısı | Enes | [Deneme özetini](../research/README.md#can-batuya-teslim) ve yöntem sınırlılıklarını Can’a ilet. Aynı seed ile tekrarı ve başarısız denemeleri dahil et. Kör analiz yapma. |
| P25–P28 | Can Batu | Yöntem, rapor, sunum, demo, paket bütünlüğü ve teslim kaydı. P26 için Enes’in doğrulanabilir ajan çıktısını ayrıca ekle. |

## Kabul sınırları

1. Can, temiz sürümden `npm run study:benchmark` çalıştırır. Beklenen 20 ziyaret ve 60 görev sabittir. Rapor, yeniden okuma ve hata durumları [yöntemde](study-methods.md) tanımlanır.
2. Enes’in ajan denemeleri scripted koşulardan bağımsızdır. Aynı görevler, girdiler ve yerel araçlar kullanılır. Ajan kararı sabit bir betikle tamamlanamaz. Model adı, controller, oturum, köken ve mutlak zamanlar skora girmez.
3. Başka makinede tekrarlandığında süreler ve kararlar değişebilir. Aynı kapalı kayıtta yeniden hesaplanan karar, işlem bağı ve rapor eşleşmelidir. Uyuşmazlıklar kayda alınır.
4. Eski G1 insan pilotu, G2 gerçek veri kilidi ve G3 model seçimi **geçilmedi**. Bu çalışmanın başarı ölçütü olarak kullanılamazlar. Eski tasarım ve kart ayrıntıları Git geçmişinde `5c252db:docs/ekip-gelistirme-plani.md` altında korunur.
5. Her üye kendi kimliğiyle çalışır. GitHub incelemesi ve akademik kabul ayrı kaydedilir. Masraf üst sınırı 0 USD.

## Danışmana sunulacak kapsam

Önerilen başlık **Kontrollü web otomasyonlarında davranış sinyalleri ve işleme bağlı ek doğrulamanın deneysel incelenmesi**. Çalışmada dış katılımcı bulunmuyor. Dört otomasyon tarifinde 20 ziyaretin görev sürelerini, 60 kararı ve 20 oyun işlem bağlarını inceledik. Yerel dil modelinin araç seçtiği [iki ziyareti](ajan-vakasi.md) ayrı bir vaka olarak ele aldık. Donanım ve sunucu modu farklı olduğundan bu iki çalışmadan performans sıralaması çıkarmıyoruz. İnsan ve otomasyon ayrımı, insanlarda yanlış alarm, adalet ve gerçek kullanıcı deneyimi hakkında başarı iddiamız yok. Bu kapsamın bitirme projesi için uygunluğunu değerlendirmenizi ve kullanmamız gereken rapor şablonunu paylaşmanızı rica ederiz.
