# HumanPass · Kontrollü web otomasyonlarında davranış sinyalleri ve işleme bağlı ek doğrulama

**P26 çalışma raporu · Can Batu.** [Yöntem](study-methods.md) ve [ölçüm kaydı](deney-sonuclari.md) katılımcısız yerel deneye aittir. Kapsam değişikliğinin akademik kabulü ve bağımsız tekrar henüz belgelenmedi.

## Özet

22 Aralık 2026 tarihinde dört otomasyon tarifi aynı üç görevi beşer kez tamamladı. Sunucu 60 görevin tamamında ek doğrulama kararı verdi. Bu karar yalnız örnek oyda soru açtı. Otomasyonlar 20 soruyu da çözdü. Aynı kanıtı yeniden okuduğumuzda her oy için ilgili işleme bağlı, tüketilmiş bir yetki bulduk. Sonuçlar, işlemin geçerli bir yetkiyle kayda girdiğini gösteriyor. Soruyu geçenin insan olduğu sonucuna varamıyoruz.

Enes’in ayrıca bildirdiği iki yerel ajan koşusunda sunucu altı görevi düşük riskli buldu ve iki oyu soru açmadan kaydetti. Bu gözlem, düşük risk kararının da otomasyonla uyumlu olduğunu gösteriyor.

V2 yerel laboratuvarında 50 gölge ziyaretinin 150 kararı ve 33 bağımsız V2 ziyaretinde başlayan 96 karar, saklanan kayıtlardan yeniden üretildi. Bağımsız seride üç zorunlu doğrulama kesin başarısız oldu ve kalan üç görev açılmadı. Aşağıdaki V1, V2 ve ajan vakaları ayrı deney paydalarıyla raporlanır.

## İlgili çalışmalar

Bu bölüm Meltem’in *HumanPass literatür araştırması* başlıklı 23 Aralık 2026 tarihli anlatısal taramasından yararlanır. Tarama 81 kaynak bildiriyor ve erişilebilen metinleri, özetleri ve künyeleri ayrı sınıflandırıyor. Burada proje tasarımını doğrudan ilgilendiren çalışmaların künyeleri veriliyor.

**Davranış sinyalleri.** Iliou ve arkadaşları web günlüklerini fare hareketleriyle birleştirdiğinde kendi deneylerindeki otomasyon ayrımının tek sinyalli yaklaşımlara göre iyileştiğini bildirdi. HumanPass V2 bu bulguyu hareketin yanında tuş ritmi, dokunma, kaydırma ve giriş yöntemi gibi farklı kanıtları ayrı değerlendirmek için tasarım gerekçesi olarak kullanır. Bir giriş yönteminin üretemediği ölçümün yokluğu tek başına risk bulgusu sayılmaz. [Iliou ve ark., 2021, *Detection of Advanced Web Bots by Combining Web Logs with Mouse Behavioural Biometrics*, Digital Threats: Research and Practice](https://doi.org/10.1145/3447815)

**Ajanlar ve genellenebilirlik.** Wang, Shafiq ve Vekaria’nın FP-Agent ön baskısı, davranışa dayalı ayırt etme başarısının görev değişince düşebildiğini bildiriyor. Arp ve arkadaşları güvenlik deneylerinde örnekleme yanlılığı ve veri sızıntısının ölçümleri nasıl etkilediğini inceliyor. HumanPass aynı kapanmış kaydı yeniden hesaplayarak karar tutarlılığını sınar. Bir otomasyon ailesini veya görevi tümüyle dışarıda bırakan değerlendirme bu raporda gelecek çalışmadır. [Wang, Shafiq ve Vekaria, 2026, *FP-Agent: Fingerprinting AI Browsing Agents*, arXiv ön baskısı](https://arxiv.org/abs/2605.01247) · [Arp ve ark., 2022, *Dos and Don'ts of Machine Learning in Computer Security*, USENIX Security](https://www.usenix.org/conference/usenixsecurity22/presentation/arp)

**Ek doğrulama ve erişilebilirlik.** W3C'nin WCAG 2.2 kimlik doğrulama ölçütü, bilişsel yük getiren testler için uygun alternatifleri ele alır. HumanPass’in örnek oy akışındaki aritmetik soru laboratuvar karşılaştırması olarak korunur. V2’de klavyeyle kullanılabilen alternatif bileşen ayrı Chromium testlerinde incelendi. Bu testler kullanıcı çalışması veya WCAG uygunluk değerlendirmesi kapsamına girmez. [W3C, *Understanding SC 3.3.8: Accessible Authentication (Minimum)*](https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html)

## Araştırma sorusu ve gözlem birimi

Sabit bir risk politikası aynı görevleri yapan dört scripted otomasyon tarifinde nasıl karar veriyor? Karar kayıtları yeniden üretilebiliyor mu? Ek doğrulama çözüldüğünde örnek oy yalnız doğru işleme bağlanmış bir yetki ile mi yazılıyor?

Her ziyaret aynı katalog araması, kurmaca form ve örnek oy görevlerini içerir. Tek işlem için karar anına kadar kabul edilmiş kanıt bir gözlemdir. Aynı tarifin tekrarlı ziyaretleri ayrı otomasyon aileleri sayılmaz. Köken, tarayıcıdan alınmaz. Koşucu kaydıyla denetlenir. Kimlik, köken, controller, erişim bilgileri ve mutlak tarihler skora girmez. [Protokol](study-protocol.md) kabul edilen olayları tanımlar.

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

Lojistik seçenekte eğitimde hesaplanan ortalama ve pozitif ölçekle her özellik standartlaştırılır. Katsayılarla ağırlıklandırılmış toplam ve sabit terime sigmoid uygulanır. [Yükleyici](../lib/risk/model.ts) girdi sırasını, sürümü ve katsayıların sonlu olmasını denetler. Eksik veya bozuk modelde otomatik olarak kurala geçmez. Bağımsız Python hesabı ile TypeScript sonucu iki sentetik vektörde `1e-6` tolerans içinde karşılaştırıldı. Bu deneyde öğrenilmiş model kullanılmadı.

| Durum | Gerekçe | Örnek oy için sonuç |
| --- | --- | --- |
| `s < lowBelow` | `low_score` | `low_risk` kararıyla bağlı oy işlenebilir. |
| `lowBelow ≤ s < verifyAt` | `ambiguous_score` | `needs_verification` ile ek doğrulama gerekir. |
| `s ≥ verifyAt` | `elevated_score` | `needs_verification` ile ek doğrulama gerekir. |
| Skor yok | Eksik/geçersiz kanıt, az sinyal veya değerlendirici yokluğu | `insufficient_evidence` kalır. Geçerli ek doğrulama olmadan işlem yapılmaz. |

Deneyden önce belirlenen `rehearsal-v1` eşikleri 0,20 ve 0,50 idi. Örneğin, tekrar ve hata yokken 250 ms süren bir görev 0,45 skorla kararsız banda düşer. 100 ms süren bir görev 0,54 skorla yüksek banda girer. İkisi de ek doğrulama kararı verir. Bunlar kuralı açıklayan hesap örnekleridir. Bu çalışmada veriyle eşik seçmedik.

## İşlem bütünlüğü ve sınırlar

[İşlem bağı](../lib/study/operation.ts) oturum, işlem, karar, görev, oy gövdesinin özeti ve son kullanım zamanını aynı SHA-256 özetine dahil eder. Karar en çok 120 saniye geçerlidir ve oturumdan uzun yaşayamaz. Özet, değişen bağları saptamak için kullanılır. Sunucu veritabanını değiştirebilen bir tarafa karşı bağımsız imza güvencesi sağlamaz.

[Yazma işlemi](../lib/server/research-operations.ts) SQLite’ta `BEGIN IMMEDIATE` ile başlar. Gerekli durumda geçerli ve kullanılmamış doğrulama kaydını tüketmekle oyu yazmak aynı transaction içindedir. Yazma hatası ikisini de geri alır. İki ayrı Node sürecinin aynı kayıtla denemesinde beklenen sonuç bir HTTP 201 ve bir HTTP 409 yanıtıdır. Yeniden başlatılan süreç önceki kararı okur. Metin, kesir veya güvenli tam sayı dışında bir doğrulama süresi reddedilir. Bu deneyler tek bilgisayardaki dosya tabanlı SQLite davranışını sınar.

## Yerel gecikme deneyi

22 Aralık'ta `46a01738e872309a632d6fcc562ba1fa985f1470` kaynak paketinde iki sentetik deneyi tekrarladık. Her ikisinde de Apple M2, 16 GiB, macOS arm64 ve Node 22.20.0 kullandık. Tek eşzamanlı istekle 20 ısınma çiftini çıkardık. Her satırda 100 ölçüm çifti kaldı. p50 ve p95 sıralı 100 değerin 50. ve 95. değerleridir.

| Karar işleyicisi | İlk p50 (ms) | İlk p95 (ms) | Tekrar p50 (ms) | Tekrar p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| Sabit kural | 0,817 | 1,009 | 0,310 | 0,390 |
| Lojistik, sentetik katsayılar | 0,829 | 1,006 | 0,320 | 0,402 |
| Eksik tarayıcı kanıtı | 0,823 | 1,002 | 0,312 | 0,388 |

[Karar ölçümü](../scripts/measure-research.ts) işleyici çağrısından yanıt gövdesi okunana kadarki süreyi kapsar. [İkinci betik](../scripts/measure-collection.ts) her çiftte iki sentetik olay gönderen kol ile hiç olay göndermeyen kolun sırasını değiştirir. Farkın yüzdelikleri, her çiftte olaylı süreden olaysız süre çıkarıldıktan sonra hesaplanır.

| Olay alımı karşılaştırması | p50 (ms) | p95 (ms) |
| --- | ---: | ---: |
| İlk karar, olaylı | 0,931 | 1,245 |
| İlk karar, olaysız | 0,901 | 1,217 |
| Eşlenmiş karar süresi farkı | 0,018 | 0,242 |
| Alım dahil eşlenmiş fark | 0,870 | 1,182 |

Olaylı kol ek doğrulama, olaysız kol yetersiz kanıt üretti. Bu fark karar yolundaki değişikliği de kapsar. Tarayıcı, ağ ve eşzamanlı kullanıcı yükü bu ölçümün dışındadır. Buradan saha gecikmesi veya hizmet düzeyi taahhüdü çıkarılamaz.

### Önceki kaynak paketlerinin ölçümleri

Kaynak `57b500fd4ac50a6fcdbd0af9229a761f8aea6ede`. [Ölçüm betiği](../scripts/measure-research.ts) temiz kaynak paketinde `npm run -s measure:risk` ile çalıştırıldı. Donanım Apple M2, 16 GiB, macOS arm64, Node 22.20.0. Tek eşzamanlı istekle üç senaryo dönüşümlü yürütüldü. Her senaryoda 20 ısınma çifti dışarıda tutuldu. Ardından 100 ayrı işlemde ilk isteği aynı işlemin tekrarı izledi. Süre, sunucu işleyicisinin çağrılmasından yanıt JSON’unun okunmasına kadar ölçüldü. Yüzdelikler sıralı dizinin 50. ve 95. elemanlarıdır.

| Sentetik senaryo | İlk p50 (ms) | İlk p95 (ms) | Tekrar p50 (ms) | Tekrar p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| Kural | 0,957 | 1,199 | 0,319 | 0,379 |
| Lojistik, örnek katsayılar | 0,954 | 1,098 | 0,323 | 0,388 |
| Eksik tarayıcı kanıtı | 0,955 | 1,233 | 0,316 | 0,392 |

İlk istek karar kaydı yazar. Tekrar, donmuş kararı okur. Bu farkı yalnız model hesaplama süresine bağlayamayız. Ağ, kullanıcı etkileşimi ve toplayıcı bu ölçümün dışında kalır. Planın 100 ms p95 ek gecikme hedefi, aynı yükte toplama açık ve kapalı karşılaştırması gerektirir. Bu hedefin geçtiği sonucuna varılamaz.

#### Önceki olay alımı karşılaştırması

`5a4b746` sürümündeki `npm run -s measure:collection` komutu Apple M2, 16 GiB, macOS ve Node 22.20.0 üzerinde çalıştırıldı. Tek eşzamanlı istekle 20 ısınma çifti ve 100 ölçüm çifti kullanıldı. Sıra dönüşümlüydü. Bir kolda iki sentetik olay alındı, diğerinde tarayıcı olayı yoktu. İki kol da gerçek alım ve karar işleyicilerini geçici SQLite dosyasıyla kullandı.

| Ölçüm | p50 (ms) | p95 (ms) |
| --- | ---: | ---: |
| İlk karar, olaylı | 1,681 | 3,912 |
| İlk karar, olaysız | 1,628 | 3,800 |
| Eşlenmiş karar süresi farkı | 0,048 | 1,000 |
| Alım dahil eşlenmiş fark | 1,501 | 6,387 |

Farklar her çift içinde alındı, ardından yüzdelikler hesaplandı. Olaysız kol yetersiz kanıt, olaylı kol ek doğrulama üretti. Bu nedenle fark, karar dalı ve alım maliyetini birlikte yansıtır. Ölçüm başka tarayıcı testlerinin de çalıştığı yerel makinede yapıldı. Ağ, DOM, yüksek eşzamanlılık ve gerçek saha yükü ölçülmedi. 100 ms hedefi için yalnız bu sentetik yükte gözlem vardır.

## Deney tasarımı ve tekrar üretim

Sürüm `46a0173` üzerinde `npm run study:benchmark` ile dört tarifi beşer kez çalıştırdık. Her ziyaret için ayrı tarayıcı açtık. Sabit tohumları ve dönüşümlü sırayı baştan kaydettik. Aynı kaydın yeniden denetimi sunucu gözlemlerini ilk karar kesiminde özetleyip kararları, işlem bağlarını ve oy için tüketilen yetkileri doğruladı. [Deney tablosu](deney-sonuclari.md) tam sürümleri, ortamı, özetleri ve paydaları içerir.

Tarayıcıda 60 görevin süre medyanı 225 ms, sunucuda görev başına istek medyanı 2 idi. Önceki `a0709e7` ölçümünün 222 ms medyanını ayrı tutuyoruz. Tekrarlar arasında gözlenen 3 ms farktan sürüm değişikliğinin etkisini çıkaramayız.

Kararların 39'u kararsız, 21'i yüksek skor gerekçesi taşıdı. Her oy yüksek banttaydı. Katalog araması ve form adımlarının toplam 40 kararından yalnız biri yüksek banttaydı. Sabit görev sırası ile görevlerin farklı etkileşim süreleri birbirine karıştığı için bu ayrımı otomasyon tarifine bağlayamıyoruz.

## V2 yerel deneyleri

Web laboratuvarında V1 işlemi yönetir. V2, gölge deneyinde karar anında sabitlenen kayıtla bir öneri üretir. Ayrı komut satırı deneyinde doğrulama sorusunu ve işlem sonucunu V2 yönetir. Her iki seride ilk kayıt, yeniden hesaplanan karar ve gerçek işlem sonucu ayrı denetlenir.

| Seri | Ziyaret | Planlanan görev | Başlayan karar | Yeniden hesaplanan eşleşme | Tamamlanan işlem |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gölge V2 | 50 | 150 | 150 | 150/150 | 150 |
| Bağımsız V2 | 33 | 99 | 96 | 96/96 | 93 |

Gölge serisinde 40 masaüstü ve 10 mobil emülasyon ziyareti vardı. V2 54 ek doğrulama önerdi. Bunların 25'inde yeterli kanıt bulunmadığı için puan üretilmedi. V1, 34 aritmetik kontrolü ve 50 örnek oy kaydetti. V2 önerisi 60 görevde V1’in kontrol önerisinden, 50 görevde V1’in uyguladığı kontrolden ayrıldı.

Bağımsız seride altı yöntem sunuldu. Katalog, form ve oyda birer kesin başarısızlık ilgili ziyareti durdurdu. Üç sonraki görev açılmadı. 68 tek kullanımlık yetki tüketildi ve 30 oy kaydedildi. Eşleşme oranları kararın aynı kayıttan yeniden üretilebildiğini ölçüyor. [R01–R40 kabul kaydı](study-risk-v2-acceptance.md) · [V2 çalıştırma kılavuzu](study-risk-v2.md)

## Yerel dil modeliyle iki ziyaret

`8d27d3f` sürümünde dört scripted tarifi yeniden çalıştırdık. Yirmi ziyaretin 60 kararında da ek doğrulama gerekti. Görev süresi medyanı 223 ms idi. Enes aynı sürümde yerel Qwen2.5 7B modelinin eylem seçtiği iki ayrı ziyareti tohum 11 ile tamamladı. Bildirilen toplam süreler 14 290 ve 14 379 ms idi. Her ziyarette 10 model çağrısı, üç tamamlanmış görev ve bir oy vardı.

Enes’in özetindeki altı görev 1 713–2 839 ms sürdü. Her birinde iki istek vardı. Hata ve tekrar olmadığı için süre ve istek bileşenlerinin ikisi de sıfırdı. Bu girdiler bildirilen altı düşük risk kararıyla tutarlı. Oylar doğrudan kaydedildi. Ajanın aritmetik soruyu çözüp çözemeyeceğini bu iki ziyaretten öğrenemiyoruz.

İlk sürümde iki koşu adım sınırında, bir ara deneme de geçersiz araç seçiminde durdu. [Vaka tablosu](ajan-vakasi.md) yedi denemeyi sürüm bazında ayırıyor. Geliştirme sunucusu ve donanım farklıydı. Adımlar arasında geçen sürede tarayıcı ve yerel ağ işlemleri de var. Bu nedenle farkı yalnız model gecikmesine bağlayamayız.

Bu bölüm Enes’in `8d27d3f` üzerinde bildirdiği V1 ajan vakasını kapsar. Ajan koşuları teslim adayında bağımsız olarak yeniden çalıştırılmadı ve V2’nin paydalarına eklenmedi. AdSERP modelinin değerlendirmesi ayrı araştırma dalındadır.

## Sonuçların yorumlanması

İşleme bağlı tek kullanımlık yetki, kaydın hangi işlemde kullanılabileceğini sınırlar. Aritmetik soruyu çözme yeteneği otomasyonda da gözlendi. Bu iki bulgu birbirinden bağımsızdır. Dört tarifte karar etiketleri aynı kaldığı için bu deney tarifler arasında karar düzeyinde bir fark göstermedi.

İnsan karşılaştırma grubu bulunmadığından yanlış alarm, insan–bot ayrımı, insan yükü, erişilebilirlik ve adalet ölçülemez. Pilot, eşik optimizasyonu ve kör test yapılmadı. Python ve TypeScript eşliği sentetik yazılım testi olarak kalır. Her deney kendi makinesinde aynı görevlerle sınırlıdır. Tek model ve aynı tohumla iki başarı, genel tekrarlanabilirlik veya gerçek trafik hakkında sonuç vermiyor.

## Kanıtlar ve teknik kaynaklar

- [Denetim kodu](../research/automation.ts) ile [ölçüm komutu](../scripts/benchmark.ts) gözlem sayısını, karar karşılaştırmasını ve rapor özetini tanımlar. Ham kayıtlar yerel kaldığı için kaynak paketini alan biri yeni bir ölçüm yapabilir. Yayımlanan özeti tek başına kullanarak aynı kayıtları yeniden denetleyemez.
- [SQLite işlem belgeleri, bölüm 2.2](https://www.sqlite.org/lang_transaction.html#deferred_immediate_and_exclusive_transactions) yazma işlemine başlarken kilit çakışması olasılığını açıklar. [İki süreçli regresyon](../tests/api/research-restart.test.ts) uygulamanın aynı oyu tekrarlama davranışını sınar.
- [Playwright cihaz emülasyonu](https://playwright.dev/docs/emulation) ekran ve dokunma özelliklerini taklit eder. [Tarayıcı testleri](../tests/e2e/research-lab.spec.ts) seçili klavye, odak, filtre ve silme akışlarını sınar. Gerçek telefonda kullanım, ekran okuyucu değerlendirmesi ve ikinci bilgisayar provası ayrıca kanıt gerektirir.
- [Enes’in anonim özeti](ajan-vakasi.md) ve [devir ölçütleri](../research/README.md#can-batuya-teslim) model çağrılarının ve görevlerin dayanağını açıklar. Ajan günlükleri Enes’te kaldı. Can özetin kuralla tutarlılığını kontrol etti. Kod geliştirmede kullanılan araçlar deney gözlemlerine girmez.
