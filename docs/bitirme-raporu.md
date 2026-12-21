# HumanPass · İşlem öncesi otomasyon riskinin değerlendirilmesi

**P26 çalışma raporu · Can Batu.** Bu sürüm uygulama, [katılımcı yöntemi](study-methods.md), analiz tasarımı ve [sonuç durumunu](deney-sonuclari.md) bir araya getirir. Bilimsel sonuçlar, kurum izinleri ve bağımsız inceleme bekleniyor.

## Araştırma sorusu ve gözlem birimi

Aynı görevleri yapan bir insan, kurallı otomasyon ve bir modelin yönettiği ajan, işlem öncesinde hangi tarayıcı ve sunucu sinyalleriyle ayırt edilebilir? Birincil hedef insan ve otomasyon ayrımıdır. İki farklı otomasyon kaynağının aynı eylem dizisini üretebilmesi, üçlü sınıflandırmanın sınırını oluşturur.

Kontrollü ziyaret sırasıyla katalog araması, kurmaca form ve örnek oydan oluşur. Bir gözlem birimi tek bir işlem için karar anına kadar kabul edilmiş kanıttır. Bir kişinin görevleri ve tekrarlı ziyaretleri istatistiksel olarak bağımsız kabul edilmez. Ziyaretler katılımcı veya controller ailesi üzerinden tek bir veri bölümünde tutulur. Aynı controller’ın tohum veya gecikme varyantları farklı bölümlere ayrılamaz.

Köken, tarayıcının kendi beyanından çıkarılamaz. İnsan için izin ve gözlem, script için sürümlü koşu kaydı, ajan için modelin gerçekten eylem seçtiğini gösteren kayıt aranır. Karışık veya doğrulanamayan kökenin etiketi `unknown` kalır. Köken, katılımcı kodu, controller kimliği, erişim bilgileri ve mutlak tarihler model girdisine dahil edilmez. [Protokol](study-protocol.md) olay düzeyindeki izin listesini ve veri silme kurallarını tanımlar.

## Mimari ve zaman sınırı

Sunucu, araştırma oturumunu çerezin özetiyle bulur. İstemci yalnız işlem kimliği ve gerekiyorsa oy seçeneği gönderir. Sunucu izin ve oturum süresini denetler. Mevcut araştırma API’si, birleştirilmiş kanıtı SQLite’tan okur. Yerel arayüzde açık izin sonrası tarayıcı dinleyicileri çalışır. Her görev başında sunucu işlem kimliği üretir. Sunucu geçerli olay gruplarını, tekrar ve retleri sıralar. Tek bir yazma transaction’ı ziyaret ve işlem özetini günceller. İlk HTTP regresyonu sentetik kayıtlarla çalışmaya devam eder. Ayrı tarayıcı testleri gerçek alım, karar, doğrulama ve oy API’lerini kullanır.

Karar paneli yalnız açıkça etkinleştirildiğinde ve geçerli ziyaret çereziyle okunur. Ana ve kör dosyalar incelenemez. Karar ve oy sonucu ayrı gösterilir. İzni geri çekmek canlı SQLite ziyaretini bağlı işlem, doğrulama, grant ve oylarla birlikte siler. Haricî kopyaların ve model türevlerinin kaldırılması ayrıca veri sorumlusunun görevidir.

Tarayıcının ziyaret başlangıcından beri geçen süresi ile sunucunun Unix zamanı farklı saatlerdir. Her ikisinin birimi milisaniyedir. Tarayıcı ve sunucu kendi artan sıra numaralarını kullanır. Bir olay, sunucu batch’i kabul etmeden değerlendirmeye giremez. İlk kararın kanıt aralığı ve son kullanma zamanı tekrar isteğinde aynı kalır. Bu kural aynı milisaniyedeki geç alımları ve karar sonrası doğrulama sonucunu dışarıda tutar.

[Ortak örnekte](../tests/fixtures/study.synthetic.ts) oya ait 10 ve 11 numaralı olaylar tarayıcıda oluşmuştur. Sunucu bunları 6. sırada almıştır. Karar ise 5. sırada kesilmiştir. Sonradan tam görünen bu ziyarette o anki doğru cevap `insufficient_evidence` ve `null` skordur. Geriye dönük olarak tüm ziyaret kullanılsaydı, karar anında bulunmayan bilgi ölçüme sızardı.

## Skor ve belirsizlik

[Değerlendirici](../lib/risk/score.ts) `study-v1` için dört sayısal özet okur. Görev süresi `d` milisaniye, toplam istek sayısı `n`, tekrar `r` ve başarısız istek `f` olsun. Kullanılabilir tarayıcı aralığında en az iki sıra ve sunucuda en az iki tekrarsız başarılı istek aranır. Eksik, tutarsız veya geleceğe ait kanıtla skor üretilmez.

`rules-v1` için başlangıç kuralı aşağıdaki skoru üretir.

```text
s = 0.6 × max(0, 1 − d / 1000) + 0.4 × (r + f) / n
```

Ağırlıklar ve bir saniyelik referans keşif amaçlıdır. Hızlı bir insan veya bağlantı sorunu yaşayan bir katılımcı için yanlış alarm oluşabilir. Bu skor kalibre edilmiş insan ya da bot olasılığı değildir.

Lojistik seçenekte eğitimde hesaplanan ortalama ve pozitif ölçekle her özellik standartlaştırılır. Katsayılarla ağırlıklandırılmış toplam ve sabit terime sigmoid uygulanır. [Yükleyici](../lib/risk/model.ts) girdi sırasını, sürümü ve katsayıların sonlu olmasını denetler. Eksik veya bozuk modelde otomatik olarak kurala geçmez. Bağımsız Python hesabı ile TypeScript sonucu iki sentetik vektörde `1e-6` tolerans içinde karşılaştırıldı. Eğitimden gelecek gerçek dışa aktarım ayrıca sınanmalıdır.

| Durum | Gerekçe | Örnek oy için sonuç |
| --- | --- | --- |
| `s < lowBelow` | `low_score` | `low_risk` kararıyla bağlı oy işlenebilir. |
| `lowBelow ≤ s < verifyAt` | `ambiguous_score` | `needs_verification` ile ek doğrulama gerekir. |
| `s ≥ verifyAt` | `elevated_score` | `needs_verification` ile ek doğrulama gerekir. |
| Skor yok | Eksik/geçersiz kanıt, az sinyal veya değerlendirici yokluğu | `insufficient_evidence` kalır. Geçerli ek doğrulama olmadan işlem yapılmaz. |

Eşikler yalnız validation bölümünde seçilir. Sentetik eşikler deney sonucu değildir. Veri bölümleri ve sürümler kilitlendikten sonra kör test sonucuyla yeniden ayar yapılmaz.

## İşlem bütünlüğü ve sınırlar

[İşlem bağı](../lib/study/operation.ts) oturum, işlem, karar, görev, oy gövdesinin özeti ve son kullanım zamanını aynı SHA-256 özetine dahil eder. Karar en çok 120 saniye geçerlidir ve oturumdan uzun yaşayamaz. Özet, değişen bağları saptamak için kullanılır. Sunucu veritabanını değiştirebilen bir tarafa karşı bağımsız imza güvencesi sağlamaz.

[Yazma işlemi](../lib/server/research-operations.ts) SQLite’ta `BEGIN IMMEDIATE` ile başlar. Gerekli durumda geçerli ve kullanılmamış doğrulama kaydını tüketmekle oyu yazmak aynı transaction içindedir. Yazma hatası ikisini de geri alır. İki ayrı Node sürecinin aynı kayıtla denemesinde beklenen sonuç bir HTTP 201 ve bir HTTP 409 yanıtıdır. Yeniden başlatılan süreç önceki kararı okur. Metin, kesir veya güvenli tam sayı dışında bir doğrulama süresi reddedilir. Bu deneyler tek bilgisayardaki dosya tabanlı SQLite davranışını sınar.

Hackathon demosu ayrı bir cüzdan kanıtı kullanır. `issueHumanProof(user, duration)` ve `HumanProofIssued(user, validUntil)` araştırma işlem kimliğini veya gövde özetini içermez. Dolayısıyla bu kayıt yeni bir oyu, tekil bir kişiyi ya da farklı hesaplar arasındaki ilişkiyi doğrulamaz. Eski proof süresi Unix saniyesi olarak korunmuştur.

## Yerel gecikme deneyi

Kaynak `57b500fd4ac50a6fcdbd0af9229a761f8aea6ede`. [Ölçüm betiği](../scripts/measure-research.ts) temiz kaynak paketinde `npm run -s measure:risk` ile çalıştırıldı. Donanım Apple M2, 16 GiB, macOS arm64, Node 22.20.0. Tek eşzamanlı istekle üç senaryo dönüşümlü yürütüldü. Her senaryoda 20 ısınma çifti dışarıda tutuldu. Ardından 100 ayrı işlemde ilk isteği aynı işlemin tekrarı izledi. Süre, sunucu işleyicisinin çağrılmasından yanıt JSON’unun okunmasına kadar ölçüldü. Yüzdelikler sıralı dizinin 50. ve 95. elemanlarıdır.

| Sentetik senaryo | İlk p50 (ms) | İlk p95 (ms) | Tekrar p50 (ms) | Tekrar p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| Kural | 0,957 | 1,199 | 0,319 | 0,379 |
| Lojistik, örnek katsayılar | 0,954 | 1,098 | 0,323 | 0,388 |
| Eksik tarayıcı kanıtı | 0,955 | 1,233 | 0,316 | 0,392 |

İlk istek karar kaydı yazar. Tekrar, donmuş kararı okur. Bu farkı yalnız model hesaplama süresine bağlayamayız. Ağ, kullanıcı etkileşimi ve toplayıcı bu ölçümün dışında kalır. Planın 100 ms p95 ek gecikme hedefi, aynı yükte toplama açık ve kapalı karşılaştırması gerektirir. Bu hedefin geçtiği sonucuna varılamaz.

### Olay alımı açık ve kapalı prova

`5a4b746` sürümündeki `npm run -s measure:collection` komutu Apple M2, 16 GiB, macOS ve Node 22.20.0 üzerinde çalıştırıldı. Tek eşzamanlı istekle 20 ısınma çifti ve 100 ölçüm çifti kullanıldı. Sıra dönüşümlüydü. Bir kolda iki sentetik olay alındı, diğerinde tarayıcı olayı yoktu. İki kol da gerçek alım ve karar işleyicilerini geçici SQLite dosyasıyla kullandı.

| Ölçüm | p50 (ms) | p95 (ms) |
| --- | ---: | ---: |
| İlk karar, olaylı | 1,681 | 3,912 |
| İlk karar, olaysız | 1,628 | 3,800 |
| Eşlenmiş karar süresi farkı | 0,048 | 1,000 |
| Alım dahil eşlenmiş fark | 1,501 | 6,387 |

Farklar her çift içinde alındı, ardından yüzdelikler hesaplandı. Olaysız kol yetersiz kanıt, olaylı kol ek doğrulama üretti. Bu nedenle fark, karar dalı ve alım maliyetini birlikte yansıtır. Ölçüm başka tarayıcı testlerinin de çalıştığı yerel makinede yapıldı. Ağ, DOM, yüksek eşzamanlılık ve gerçek saha yükü ölçülmedi. 100 ms hedefi için yalnız bu sentetik yükte gözlem vardır.

## Deney tasarımı ve tekrar üretim

G1 öncesi yalnız yazılım provası yürütülür. Köken kanıtını gözetmen veya koşucu sağlar. Sunucu olay gövdesinden etiket almaz. G1 kalite sayımında retler şema paydasında, eksik görevler ziyaret başına üç görev paydasında kalır. Pilot hataları sınıflandırma sonuçlarıyla gizlenmez.

G2 veri bölümlemesinde tohum 1731’dir. Aynı kişi, controller ailesi veya oturum bölümler arasında paylaşılmaz. Görev süresi, istek sayısı, tekrar ve hata sayısı `study-v1` modeline girer. Ek klavye, hareket, tıklama, görünürlük ve sunucu zamanlama özetleri kalite analizine ayrılır. Bu seçim, mevcut risk API’siyle aynı özellik sırasını korur. Özellikle kısa, hatasız ziyaretlerde sunucu sayımları sabit kalabilir. Bu, sunucu modelinin araştırma değerini sınırlayabilir.

Python işlem hattı skora uygun örneklerde medyan dönüşümü, standartlaştırma ve lojistik regresyonu her eğitim katında yeniden öğrenir. Zorunlu kanıt eksikse değer doldurup karar üretmez. Grup bazlı iki katlı çapraz doğrulamada her katta iki sınıf da aranır. Tarayıcı, sunucu ve birleşik kural karşılaştırmalarında çıkarılan kaynağın terimi sıfırlanır, ağırlıklar yeniden ölçeklenmez.

Validation taraması 0,01 ile 0,99 arasında 0,01 adımlıdır. İnsan alarm hedefini (%5) sağlayan eşikler içinde otomasyon yakalamayı yükseltir. Hedef sağlanamıyorsa en düşük aşım kaydedilir. Eşitlikte daha düşük alarm ve ardından düşük eşik seçilir. Belirsizlik bandı üst sınırı düşük eşikten 0,10 yüksek ve en fazla 1’dir. Bu genişlik bir yöntem varsayımıdır. İki durumda da oy için ek doğrulama gerekir. G3 için yalnız birleşik bir politika seçilebilir.

Kör testte [değerlendirici](../research/evaluate.py) veri ve seçim özetlerini denetler, kilitli karşılaştırmaları tekrar eğitmeden uygular. Test grupları model veya eşik seçmekte kullanılmaz. Örneklem, grup aralıkları ve eksik koşular [sonuç kaydında](deney-sonuclari.md) açıklanır.

## Sonuçların yorumlanması

[Prova](../research/pilot-integrity-report.md) ve regresyonlar, belirlenen girişlerde yazılımın ne yaptığını gösterir. Etiketli insan ve otomasyon deneyleri olmadan yanlış alarm oranı, yakalama oranı, PR-AUC, kapsama, doğrulama terki veya cihaz grupları arasındaki farklar için sayısal iddia yoktur.

P24 gerçek veri analizi tamamlandığında her tabloya veri ve split manifesti özeti, özellik, model ve eşik sürümleri, çalıştırma komutu, grup sayıları ve belirsizlik aralığı bağlanmalı. P25 yönteminde izin, çekilme ve katılımcı seçim etkisi açıklanmalı. Çalışmayan ajan kolu `not_run` kalır. İnsan ile otomasyon ayrımından AI ajanını tanıma, çok hesap tespiti veya gerçek trafik kapasitesi sonucu çıkarılmamalıdır.
