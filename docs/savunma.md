---
marp: true
theme: default
size: 16:9
paginate: true
lang: tr
title: HumanPass
author: Can Batu ve Enes
---

<!-- _paginate: false -->
<!-- _backgroundColor: #102840 -->
<!-- _color: #ffffff -->

# **HumanPass**

Kontrollü web otomasyonlarında davranış sinyalleri
ve işleme bağlı ek doğrulama

Can Batu ve Enes
*22 Aralık 2026*

<!--
Bir otomasyon doğrulama sorusunu çözebiliyorsa, o sorunun ardından verilen yetki bize neyi gösterir? Önce yaptığımız ölçümü, ardından tek bir oyun kaydını göstereceğim.
Kaynak — docs/bitirme-raporu.md, Araştırma sorusu ve gözlem birimi.
-->

---

## Aynı görevlerde hangi kararlar çıkıyor?

Her ziyarette yeni bir tarayıcı açtık. Otomasyon katalogda bir defter buldu, kurmaca bir form doldurdu ve örnek oy gönderdi.

**4 otomasyon tarifi × 5 tekrar = 20 ziyaret**

Her ziyaret üç karar üretebilir. Yalnız son görev oy yazar.
Bu yüzden 60 görev ve 20 olası oy izledik.

<!--
Tarifler seçiciler, klavye ağırlıklı giriş, işaretçi tıklaması ve görünür eylemlerden seçimle çalışıyor. Sabit beş tohumla tariflerin başlangıç sırasını değiştirdik. İnsan katılımcı yok.
Kaynak — docs/study-methods.md, Önceden belirlenen koşullar. research/automation.ts, schedule.
-->

---

## Sunucu hangi olayları karara katıyor?

Sunucu yalnız karar anına kadar kabul ettiği kayıtları kullanır.

| Sentetik örnekte sıra | Sunucu ne gördü? |
| --- | --- |
| 5. kayıt | Oy için karar verdi. Tarayıcı kanıtı eksikti. |
| 6. kayıt | Tarayıcının 10. ve 11. olaylarını aldı. |

İlk karar **yetersiz kanıt** olarak kalır. Skor üretilmez.
Geç gelen olaylar önceki kararı değiştirmez.

<!--
Bu örnek deneydeki 60 görevin dışında. Beşinci adımda bilinmeyen bilgiyi geriye dönük eklersek o anda verilemeyecek bir kararı raporlamış oluruz. Tarayıcı ve sunucunun sıra numaraları ayrı.
Kaynak — tests/fixtures/study.synthetic.ts ve docs/study-protocol.md, Ortak okuma provası.
-->

---

## İki skor aralığı aynı karara çıkıyor

Kural, görev süresiyle tekrarlanan ve başarısız isteklerin payını kullanır. Eşikleri ölçümden önce sabitledik.

| Skor | Gerekçe | Oy için koşul |
| --- | --- | --- |
| 0,20 altında | Düşük risk | Ek soru gerekmez |
| 0,20 dahil, 0,50 altında | Kararsız | Ek doğrulama gerekir |
| 0,50 ve üzeri | Yüksek | Ek doğrulama gerekir |
| Skor yok | Yetersiz kanıt | Ek doğrulama gerekir |

<!--
Hatasız ve tekrarsız örnekte 250 ms görev 0,45 ve 100 ms görev 0,54 skor üretir. İkisi aynı karara çıkar. Kanıt eksikse durum kodu ayrıca korunur. Skoru bir insan ya da bot olasılığı olarak yorumlamıyoruz.
Kaynak — lib/risk/score.ts ve docs/bitirme-raporu.md, Skor ve belirsizlik.
-->

---

## Dört tarif de tüm görevleri tamamladı

| Tarif | Ziyaret | Karar | Görev süresi medyanı | Oy |
| --- | ---: | ---: | ---: | ---: |
| Anlamsal seçici | 5/5 | 15/15 | 225 ms | 5/5 |
| Klavye ağırlıklı | 5/5 | 15/15 | 217 ms | 5/5 |
| İşaretçi | 5/5 | 15/15 | 241 ms | 5/5 |
| Görünür eylem seçimi | 5/5 | 15/15 | 225 ms | 5/5 |
| **Tümü** | **20/20** | **60/60** | **225 ms** | **20/20** |

Süre, görevin başlangıcından gönderim isteğine kadar geçen zamanı gösterir. Ölçüm sürümü 46a0173.

<!--
Genel medyanı 60 süre üzerinden hesapladık. Oy sorusunu yanıtlama süresi buna dahil değil. Tarif başına beş tekrar ve ortak tarayıcı araçları, bir hız sıralaması çıkarmak için yeterli dayanak sağlamıyor.
Kaynak — docs/deney-sonuclari.md, 22 Aralık 2026 temel ölçümü, 46a0173.
-->

---

## 60 kararın 20’sinde soru açıldı

Sunucu her görevde ek doğrulama kararı verdi. Uygulama yalnız oy gönderirken soru sordu.

| Görev | Kararsız skor | Yüksek skor | Açılan soru |
| --- | ---: | ---: | ---: |
| Katalog araması | 19 | 1 | 0 |
| Kurmaca form | 20 | 0 | 0 |
| Örnek oy | 0 | 20 | 20 |
| **Tümü** | **39** | **21** | **20** |

Otomasyonlar 20 aritmetik sorunun tamamını çözdü.

<!--
Kayıtsız karar veya yetersiz kanıt çıkmadı. Görevler hep aynı sıradaydı. Oyların yüksek skorunu tek başına görev türüne bağlayamayız.
Kaynak — docs/deney-sonuclari.md, Aynı kararın iki gerekçesi. Aynı kapalı kaydın salt okunur toplu sayımı.
-->

---

## Bir yetki yalnız bir oyu kaydedebilir

Sunucu yetkiyi ziyarete, işleme, karara ve seçilen oya bağlar. Yetkiyi tüketirken oyu aynı veritabanı işlemi içinde yazar.

**20 oy ve 20 tüketilmiş yetki eşleşti.**

Ayrı bir regresyon testinde iki süreç aynı oyu göndermeyi deniyor. Beklenen sonuç bir kabul (HTTP 201), bir ret (HTTP 409) ve tek oy kaydı.

<!--
Kararın ömrü en fazla 120 saniye. Sunucu yeni bir denemeyle bu süreyi uzatmıyor. Bir yazma hatası halinde veritabanı iki adımı da geri alıyor. Kapalı kaydı yeniden okurken ilk kararın bağını ve tüketim zamanını kontrol ettik.
Kaynak — lib/study/operation.ts, lib/server/research-operations.ts ve tests/api/research-restart.test.ts.
-->

---

## Yerel ajan iki oyu da soru açılmadan kaydetti

Enes, Qwen2.5 7B ile aynı üç görevi iki kez çalıştırdı. Sunucu altı görevde de sıfır skorla düşük risk kararı verdi.

| Görev süresi | İlk koşu | Aynı tohumla tekrar |
| --- | ---: | ---: |
| Katalog araması | 2 677 ms | 2 658 ms |
| Kurmaca form | 2 736 ms | 2 839 ms |
| Örnek oy | 1 713 ms | 1 801 ms |

Her görev bir saniyeyi aştı. Sunucu hatalı veya yinelenen istek görmedi.

<!--
Enes’in özetinde her görevde iki istek var. Ajanın iki koşusu, önceki 20 ziyaretten ayrı. Aynı 8d27d3f sürümündeki scripted kontrolde yine 20 soru açıldı. Donanım ve sunucu modu farklıydı. Modelin etkisini tek başına ölçmedik. Önceki üç başarısız denemeyi de vaka kaydında gösteriyoruz.
Kaynak — docs/ajan-vakasi.md, Enes’in anonim koşu özeti. docs/deney-sonuclari.md, 8d27d3f kontrolü.
-->

---

## V2 kararları yeniden üretilebildi

| Yerel seri | Ziyaret | Karar eşleşmesi |
| --- | ---: | ---: |
| Gölge V2 | 50 | 150/150 |
| Bağımsız V2 | 33 | 96/96 |

Bağımsız seride altı doğrulama yöntemi sunuldu. Üç kesin başarısızlık ziyareti durdurdu ve üç görev açılmadı.

<!--
Gölge serisinde işlemi V1 yürüttü. V2, aynı kanıtla ayrı bir öneri hesapladı. V2, bağımsız seride komut satırında işlem kararı verdi. Eşleşme, kararın aynı kayıttan yeniden üretilebildiğini gösterir. Web provası V1 akışında.
Kaynak — docs/study-risk-v2-acceptance.md. Literatür gerekçesi — docs/bitirme-raporu.md, İlgili çalışmalar.
-->

---

## Canlı prova sırasında neyi izleyeceğiz?

1. İzin öncesinde araştırma isteği var mı?
2. Hatalı bir yanıt oy oluşturuyor mu?
3. Başarılı örnek oy için panelde kaç karar ve kaç kayıt var?
4. İzni geri çekince ziyaret verileri siliniyor mu?

Bu prova, 20 ziyaretlik ölçümden ayrı bir oturumda çalışır.

<!--
Önceden derlenmiş laboratuvarı aç. M42, çizgili defter, Mavi, 2 ve kütüphaneyi seç. Hızlı gönder. Soru çıkmazsa düşük risk kararını açıkla ve hazırlanan eksik kanıt testini göster. Oturum kimliği ve çerezleri yansıtma.
Kaynak — docs/demo-senaryosu.md ve tests/e2e/research-lab.spec.ts.
-->

---

<!-- _backgroundColor: #102840 -->
<!-- _color: #ffffff -->

## **Doğrulama neyi gösterdi?**

Dört tarif de aritmetik soruyu çözdü. Yerel ajan ise iki ziyarette de düşük risk kararı aldı.

**Bu sonuçtan oy verenin insan olduğu çıkarılamaz.**

Donanım ve sunucu modu farklıydı. İnsan katılımcı olmadığı için yanlış alarm oranını veya insan tespit başarısını ölçmedik.

<!--
Aynı kaydı yeniden okuduğumuzda 20 oyun yetkileri eşleşti. Enes’in iki ziyaretinde soru açılmadığından modelin soruyu çözme becerisi hakkında çıkarım yapamayız.
Kaynak — docs/bitirme-raporu.md, Sonuçların yorumlanması. docs/study-methods.md, Yorum sınırı.
-->
