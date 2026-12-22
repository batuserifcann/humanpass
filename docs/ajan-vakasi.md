# Yerel ajan vakası

Enes’in anonim özetine göre `8d27d3f` sürümünde Qwen2.5 7B iki ziyarette de üç görevi tamamladı. Sunucu altı karara da düşük risk verdi ve iki örnek oyu ek soru açmadan kaydetti. [Scripted ölçümün](deney-sonuclari.md) 20 ziyaretine bu koşuları eklemedik.

## Kanıtın kapsamı

Enes, kendi bilgisayarındaki koşucu günlüklerinden kullanım sayılarını ve prova veritabanından görev sonuçlarını aktardı. Can Batu tarafında [ajan kodu](../research/runners/agent.ts), [koşucu](../research/runners/run.ts), [birim testleri](../tests/study/runners.test.ts) ve paylaşılan sayıların [risk kuralıyla](../lib/risk/score.ts) tutarlılığı incelendi. Özel günlükleri ve veritabanını aktarmadık. Aynı model koşularını bağımsız olarak tekrarlamadık. Dolayısıyla aşağıdaki tablolar Enes’in vaka kaydıdır. Birim testleri benzetilmiş model yanıtları kullanır.

## Güncel sürümde iki ziyaret

Kaynak `8d27d3fb6a8153aa2f0db4ce4cee56fe1b9438b6`. Her iki koşuda tohum 11, yerel model `qwen2.5:7b` (kimlik öneki `845dbda0ea48`), sağlayıcı Ollama 0.40.25 ve bildirilen hizmet bedeli 0 USD. Her adımda model görünür araçlar arasından seçim yaptı. Koşucu girdi değerlerini ve tarayıcı etkileşimlerini ortak araçlarla uyguladı.

| Koşu | Durum | Görev | Model çağrısı | Toplam süre (ms) | Giriş tokenı | Çıkış tokenı |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| İlk | `completed` | 3/3 | 10/10 | 14 290 | 1 533 | 313 |
| Aynı tohumla tekrar | `completed` | 3/3 | 10/10 | 14 379 | 1 533 | 313 |

| Görev | İlk süre (ms) | Tekrar (ms) | Her koşuda istek | Her iki koşuda skor ve karar |
| --- | ---: | ---: | ---: | --- |
| Katalog araması | 2 677 | 2 658 | 2 | 0, `low_risk` |
| Kurmaca form | 2 736 | 2 839 | 2 | 0, `low_risk` |
| Örnek oy | 1 713 | 1 801 | 2 | 0, `low_risk` |

Altı görevde de yinelenen veya hatalı istek bildirilmedi. Her görev bir saniyeden uzun sürdüğü için `rules-v1` hız bileşeni sıfırdı. İstek bileşeni de sıfırdı. Yeterli kanıt koşuluyla sonuç 0,20 eşiğinin altında ve gerekçe `low_score`. İki ziyarette de Kütüphane seçeneği kayda geçti. Bu iki koşuda aritmetik yanıt tekrarı sınanmadı.

Görev süreleri görev başlangıcından gönderim niyetine kadardır. Koşu süresi tarayıcının açılması ve görev geçişleri gibi ek süreleri de kapsar. Enes aynı ekrandaki ardışık `atMs` değerleri arasında ilk koşuda 750–855 ms, tekrarda 694–883 ms ölçtü. Bu aralıklar planlı 0–100 ms beklemeyi, tarayıcı işlemlerini ve yerel HTTP çağrısını da içerir. Ollama’nın `eval_duration` değeri ayrıca kaydedilmedi. Saf çıkarım süresini bu aralıklardan belirleyemiyoruz.

## Önceki denemeler

Aşağıdaki sonuçlar geliştirme geçmişini gösterir. Enes önceki kayıtları ayrı sakladığını bildirdi.

| Kaynak | Durum | Model çağrısı | Süre (ms) | Giriş / çıkış tokenı | Gözlem |
| --- | --- | ---: | ---: | ---: | --- |
| `bb1429c` ilk | `failed` | 30/30 | 20 320 | 2 364 / 413 | `step_limit`, 0 görev |
| `bb1429c` tekrar | `failed` | 30/30 | 14 694 | 2 364 / 413 | `step_limit`, 0 görev |
| Ara deneme, sürüm bildirilmedi | `failed` | 1/1 | 1 552 | 112 / 6 | `invalid_tool`, 0 görev |
| `8403741` ilk | `completed` | 10/10 | 14 452 | 1 453 / 310 | Üç görev tamamlandı |
| `8403741` tekrar | `completed` | 10/10 | 14 025 | 1 453 / 310 | Üç görev tamamlandı |

Enes ilk sürümde ürün kodu girişinin 27 kez tekrarlandığını, ara denemede ise modelin örnek bir düğme adını seçtiğini bildirdi. Güncel ajan her koşuya boş geçmişle başlar. Bir seçim doğrulanıp tarayıcı eylemi hatasız döndükten sonra geçmişe girer. Yanıt aracı yeniden seçilebilir. Önceki sayılar modele ayrıca iletilir. Birden fazla değişiklik birlikte yapıldığı için düzelmeyi tek bir müdahaleye bağlayamıyoruz.

## Ortam ve yorum sınırı

Enes’in bildirdiği ortam Windows 11 Education x64 (26H2, 10.0.26300.10251), Intel Core i5-13500H (16 mantıksal iş parçacığı), 16 GB RAM, RTX 4060 Laptop GPU (8 GB) ve Intel Iris Xe Graphics. Node 22.24.0, Playwright 1.60.0 ve başsız Chromium 148.0.7778.96 ile yerel geliştirme sunucusu (`npm run lab`, Turbopack) kullanıldı. Politika `rehearsal-v1`.

Aynı tohumla iki başarı, tek model ailesinde iki gözlemdir. Scripted deney farklı donanımda ve üretim derlemesinde çalıştı. Deneyler arasında modelin etkisini tek başına ayıramıyoruz. İki sonuçtan genel determinizm, insan tespiti veya karşılaştırmalı başarı oranı çıkarılamaz. Bu kayıt, ortak ikinci cihaz teslim provasını da kapsamıyor.
