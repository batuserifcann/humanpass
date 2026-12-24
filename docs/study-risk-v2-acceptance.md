# HumanPass V2 ikinci aşama kabul kaydı

24 Aralık 2026 · Yerel sentetik laboratuvar · `lab-v2-1`

Kaynak özeti `bccd07e8e51367ee8a2040a8540c5afa11ba90ce3fe24f3a27bc2cb6aec78ccf`

[Çalıştırma kılavuzu](study-risk-v2.md) · [Önceki gölge koşusu](study-risk-v2-results.md)

## Gölge serisi

50 ziyaret ve 150 görev planlandı ve tamamlandı. Masaüstü 40 ziyaret ve 120 görev, Pixel 5 emülasyonu 10 ziyaret ve 30 görev üretti. İki salt okunur denetimde ilk kayda göre 150/150 eşleşme ve özdeş JSON çıktı. Eksik, geçersiz veya belirsiz kayıt çıkmadı. Önceki kaynakla yeni denetim `SOURCE_MISMATCH` ile reddedildi.

| Görev | V1 kontrol önerisi | V1 uygulanan kontrol | V2 geçir | V2 izle | V2 doğrula | V2 puan yok |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Katalog | 28 | 0 | 39 | 11 | 0 | 0 |
| Form | 26 | 0 | 11 | 14 | 25 | 20 |
| Oy | 34 | 34 | 3 | 18 | 29 | 5 |

V1 34 aritmetik kontrolünü tamamladı, 34 yetki tüketti ve 50 oy kaydetti. V2 önerisi 60 görevde V1 önerisinden, 50 görevde uygulanan kontrolden ayrıldı. Gölge serisinde V2’nin 54 doğrulama önerisi yalnızca rapora girdi. Bunların 25’inde davranışsal puan yoktu. 66 kararın gerekçesi tek bulguydu. Politika ayarları önceki koşuyla aynı kaldı.

## Bağımsız V2 serisi

Sekiz R38 kontrolü doğrulandıktan sonra komut satırı serisi yeni yerel veritabanında çalıştı. 33 ziyarette 99 görev planlandı. 96 karar üretildi ve tamamı iki özdeş salt okunur denetimde eşleşti. 93 işlem tamamlandı. Katalog, form ve oyda birer kesin başarısızlık ilgili ziyareti durdurdu. Başarısız işlem kaydedilmedi. Sonraki üç görev çalıştırılamadı. Başarılı doğrulamalardan gelen 68 yetki tüketildi ve 30 oy kaydedildi.

| Grup | Ziyaret | Planlanan | Başlayan | Tamamlanan | Başarısız | Çalıştırılamayan |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Doğal yöntem seçimi | 25 | 75 | 75 | 75 | 0 | 0 |
| Matematik karşılaştırması | 5 | 15 | 15 | 15 | 0 | 0 |
| Kesin başarısızlık | 3 | 9 | 6 | 3 | 3 | 3 |

| Yöntem | Sunuldu | Başarılı | Başarısız | Yanlış yanıt | Toplam süre (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bağlam | 13 | 12 | 1 | 3 | 15 |
| Sıralama | 10 | 10 | 0 | 0 | 30 |
| Mantık | 5 | 5 | 0 | 0 | 4 |
| Etkileşim | 18 | 16 | 2 | 7 | 19 |
| Erişilebilir alternatif | 10 | 10 | 0 | 0 | 6 |
| Matematik | 15 | 15 | 0 | 0 | 13 |

Süreler komut satırı provasındaki soru açma ve yanıtlama kayıtlarından hesaplandı. Erişilebilirlik kontrolleri ayrı Chromium testinde klavye, erişilebilir ad, durum bildirimi ve hata odağını kapsadı. Fiziksel mobil cihaz, gerçek ekran okuyucu, insan verisi ve operatör davranışı ölçüm kapsamı dışındaydı. Ürün arayüzünün işlem yolu V1. V2 karar yetkisi yalnız bu yerel komut satırı serisinde kullanıldı.

## Sekiz kabul kontrolü

| Kontrol | Gözlenen kanıt |
| --- | --- |
| Karar tutarlılığı | Gölge kaydı 150/150 eşleşti, iki rapor özdeş, eski kaynak reddedildi. |
| Açıklanabilirlik | 150 gerekçe var. Puanı boş 25 görev yetersiz gruplar olarak kaydedildi. |
| Eksik kanıt | Sınır, kalite, geç paket, kayıp form paketi, ağ kopması ve zaman aşımı senaryoları geçti. |
| İşlem güvenliği | Bekleyen kontrol, tekrar, tek kayıt, yetki, izin geri çekme ve silme testleri geçti. |
| Cihaz kapsamı | 40 masaüstü, 10 mobil emülasyon ziyareti ve her iki profilde doğrulama bileşeni. |
| Giriş kapsamı | Fare, klavye, dokunma, sentetik kalem, karma giriş ve mobil kaydırma. |
| Performans | 20 ısınma ve 200 sabit çift. V1 ve V1+V2 duvar saati ortanca 0,005 ve 0,064 ms, 95. yüzdelik 0,029 ve 0,259 ms. CPU ortanca 6 ve 69 µs, 95. yüzdelik 30 ve 187 µs. Heap farkı ortanca 3.336 ve 25.656 bayt. Paketler 249 bayt ve birleşik 511 bayt. Tarayıcıda 6 çift ve 2 ağ testi geçti. |
| V1 ve V2 karşılaştırması | 150 aynı görev eşlemesi, öneriye göre 60 ve uygulanan kontrole göre 50 fark, gerçekleşen 50 oy. |

## R01–R40 izlenebilirlik

| Madde | Uygulama ve denetim kanıtı |
| --- | --- |
| R01 | `risk-v2-baseline.test.ts`, ölçüm açılıp kapanırken V1 kararı. |
| R02 | `evidence.ts` ve kanıt testleri, alan ve sürüm doğrulaması. |
| R03 | `risk-v2-evidence.test.ts` ve tekrar testi, sabit zaman ve sıra sınırı. |
| R04 | `risk-v2-quality.test.ts`, uygulanabilirlik ve iki bağımsız grup. |
| R05 | `risk-v2-motion.test.ts`, hareket örnekleri, ayrıca fare ve sentetik kalem serisi. |
| R06 | `risk-v2-contact.test.ts`, temas ve iptal, ayrıca mobil kaydırma. |
| R07 | `risk-v2-rhythm.test.ts` ve ölçüm testleri, ritim ve görünür süre. |
| R08 | `risk-v2-signals.test.ts` ve sıra testi, bağımlı bulgu ve karma giriş. |
| R09 | `risk-v2-policy.test.ts`, sürüm ve geçersiz ayar reddi. |
| R10 | `risk-v2-score.test.ts`, ağırlıklı değer, puansız durum ve sınırlar. |
| R11 | `risk-v2-decision.test.ts`, tek ve çoklu bulgu. |
| R12 | `risk-v2-evaluate.test.ts` ve rapor, kararlı gerekçeler. |
| R13 | `risk-v2-history.test.ts` ve tekrar testi, karar öncesi ziyaret geçmişi. |
| R14 | Geçmiş ve değerlendirme testleri, sınırlı yardım ve zorunlu kontrol. |
| R15 | Geçmiş testi, başka ziyaret, tekrar ve çelişkili kayıt. |
| R16 | Karar testi, üç görevde politika tablosu. |
| R17 | `risk-v2-progress.test.ts` ve bağımsız terminal örnekleri, sonuç ve görev durumu. |
| R18 | İlerleme ve eşzamanlılık testleri, işlem bağı ve tek tamamlama. |
| R19 | İlerleme ve tarayıcı gizlilik testi, izin, süre ve silme. |
| R20 | `risk-v2-challenges.test.ts` ve yöntem testleri, sunucu seçimi ve sabit soru. |
| R21 | Yöntem testi ve bağımsız bağlam sonuçları. |
| R22 | Yöntem ve doğrulama bileşeni testleri, sıra ve sıfırlama. |
| R23 | Mantık sorusu birim testi ve bağımsız yöntem sonuçları. |
| R24 | Etkileşim sorusu testleri, düğme kullanımı ve tek terminal sonuç. |
| R25 | İzole Chromium’da 6 kontrol, klavye, hata odağı, alternatif ve deneme hakkı. |
| R26 | Doğrulama, yöntem, ilerleme ve eşzamanlılık testleri. Süre dolumu istekleri 410 ile reddedilir. |
| R27 | `risk-v2-mode.test.ts` ve `risk-v2-gate.test.ts`, varsayılan V1 ve yalıtılmış komutlar. |
| R28 | V1 taban ve gölge tekrar testleri, 50 ziyaret ve 150 karşılaştırma. |
| R29 | `risk-v2-report.ts`, V1 önerisi, uygulama ve V2 önerisi ayrı. |
| R30 | `risk-v2-replay.test.ts`, ilk karar kaydı ve Playwright ile ziyaretin silinmesi. |
| R31 | `risk-v2-plan.test.ts`, 12 grup, sabit kaynak ve benzersiz 50 ziyaret. |
| R32 | 50/50 gölge ziyareti, üç görev ve altı ek giriş profili. |
| R33 | `risk-v2-race.test.ts`, iki SQLite bağlantısı ve üç terminal görev. Ayrıca ağ ve ölçüm kaybı. |
| R34 | `measure-risk-v2.ts` ile 200 çift, tarayıcıda 6 çift ve 2 ağ durumu. |
| R35 | `risk-v2-snapshot.test.ts`, eksik form kaydında katalog korunur ve oy geçmişi belirsiz işaretlenir. |
| R36 | V1/V2 farkları, yöntem önerisi ve görev, cihaz, profil paydaları. |
| R37 | 150 eşleşme, iki özdeş rapor ve eski kaynak reddi. |
| R38 | Sekiz kontrolün özel yerel kabul kaydı, kaynak doğrulaması ve mod testleri. |
| R39 | 33 ziyaret, 96/96 karar eşleşmesi, altı yöntem ve üç terminal durma. |
| R40 | Operatör kılavuzu, bu kabul kaydı ve önceki deneyin korunması. |

Lint, tip denetimi ve üretim derlemesi geçti. Vitest 57 dosyada 473 test geçirdi. Standart tarayıcı kontrolü 25, izolasyon kontrolü 6 ve özel gizlilik kontrolü 1 test geçirdi. Ölçüm gerilemesinde 26 senaryo geçti ve 60 kararın raporu yeniden üretildi. Bağımsız seri sonrasında V1 üretim provası 18/18 geçti. Koşu kayıtları yerel `data/` altında tutuldu.
