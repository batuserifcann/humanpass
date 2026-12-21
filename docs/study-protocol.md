# HumanPass deney protokolü v1 · P01

Bu belge [ekip planındaki](ekip-gelistirme-plani.md) P01 için ortak kayıt ve yorumlama kurallarını tanımlar. Can Batu ve Enes’in ortak incelemesi bekleniyor. Buradaki kayıtlar sentetik örneklerdir. Risk ve örnek oy API’leri [sunucu sözleşmesini](arastirma-entegrasyonu.md) uygular. Sentetik prova, gerçek toplayıcı, öğrenilmiş model veya katılımcı akışının doğrulandığı anlamına gelmez.

## 1. Araştırma sorusu ve kontrollü görevler

Aynı web görevlerinde karar öncesi tarayıcı ve sunucu sinyalleri insan ile otomasyonu ne ölçüde ayırabilir? Sabit algoritmalar ve sonraki eylemi modelin seçtiği ajanlar benzer davranabilir. Kökenlerini ayrı kaydederiz, ana karşılaştırmada ikisini de otomasyon olarak ele alırız. Üç sınıfı güvenilir biçimde ayırabildiğimizi varsaymayız.

Bir **ziyaret** tek tarayıcı oturumudur. Bütün kökenler aynı sırada, aynı sentetik girdilerle, aynı arayüz ve istek yoluyla görev sürümü `1`'i kullanır. Koşuculara ayrı bir kestirme yol verilmez. Tarayıcı ve cihaz dağılımı mümkün olduğunca eşleştirilir. Klavye kullanımı, yavaş ağ veya sekme değişimi tek başına otomasyon göstergesi sayılmaz.

| Sıra | `taskId` | Başlangıç ve bitiş |
| --- | --- | --- |
| 1 | `catalog_search` | Sentetik katalog açılır, verilen ürün kodu aranır ve eşleşen sonuç seçilir. |
| 2 | `synthetic_form` | Görevde verilen kurmaca değerler girilir ve form gönderimi istenir. |
| 3 | `sample_vote` | Örnek seçeneklerden belirtilen seçilir ve oy gönderimi istenir. |

Her görev başlangıcında ayrı bir `operationId` açılır. Bir **örnek**, bu işlemin değerlendirilmesinden önceki kanıt penceresidir. Tam ziyaret üç örnek verir. Tek tek olaylar bağımsız katılımcı sayılmaz. Eksik ve başarısız ziyaretler sayılır, boşlukları uydurma olaylarla doldurulmaz. Hesap, cüzdan, gerçek oy, para ve dış siteler kapsam dışındadır.

İstemci olayları eksiltilebilir, değiştirilebilir veya tekrar gönderilebilir. Sunucu gözlemleri bunlardan bağımsızdır. Bu deney davranışsal otomasyon riskini araştırır. Kimlik, tekil kişi, saldırıya dayanıklılık veya üretim yetkilendirmesi garantisi vermez.

## 2. Kayıt, sıra ve zaman

| Kayıt | Sahibi ve bağları |
| --- | --- |
| `StudySession` | Sunucu bir ziyarete opak `studySessionId` verir. Bu araştırma referansı kimlik doğrulama çerezi değildir. `taskVersion` ve sıralı `operations` bu ziyarete aittir. Her `StudyOperation` benzersiz bir işlem kimliği ve görev kodu taşır. |
| `BrowserEventBatch` | Tarayıcı tek oturum ve işlem için `batchId` ile boş olmayan sıralı `events` gönderir. İçteki olaylar oturum ve işlem bağını zarftan alır. |
| `ServerObservation` | Sunucu aynı oturum ve işlem için kendi `serverSeq`, `receivedAtMs`, istek türü ve sonucunu kaydeder. Olay gönderiminde `batchId` ile eşleştirir. |
| `StudyProvenance` | Araştırmacı veya deney koşucusu ayrı bir manifest kaydını oturuma bağlar. Tarayıcı gönderiminde bulunmaz. |
| `StudyAssessment` | Tek `assessmentId` ile oturum, işlem, kanıt penceresi, karar zamanı, durum, skor, gerekçeler, kullanılan/eksik sinyaller ve sürümler birlikte okunur. |

- Her bağımsız kayıt `schemaVersion: 1` taşır. Görev içeriğinin sürümü şema sürümünden ayrıdır. Bilinmeyen sürüm ve izin listesi dışındaki alanlar kabul edilmez. Kimlikler opaktır, gerçek kişi veya köken kodlamaz.
- Yeni zaman ve süre alanları **negatif olmayan güvenli tam sayı milisaniyedir**. `elapsedMs` ziyaret başlangıcındaki monoton tarayıcı saatine göredir. İşlem değişiminde sıfırlanmaz. `receivedAtMs` ve `assessedAtMs` sunucunun Unix zamanıdır. Bu iki saat alanı arasında doğrudan çıkarma yapılmaz.
- Tarayıcı `seq` ve sunucu `serverSeq` oturum başına ayrı ayrı 1'den başlar, birer artar. Eşit zamanlar sıralarıyla ayrılır. Tarayıcı zamanı geriye gidemez. Boşluk, çakışma ve yanlış oturum/işlem bağı bütünlük sorunudur. Eksik aralık yeniden numaralandırılmaz.
- Aynı oturumda aynı `batchId` ve içerikle yeniden gönderim tek olay dizisi sayılır. Sunucu tekrarı ayrıca gözlemler. Aynı kimlikle farklı içerik veya işlem kabul edilmez.
- `evidenceWindow` yalnız ilgili işlemin başlangıcından karar için kaydın kesildiği ana kadar gözlenen veriyi kapsar. `serverSeq` ve `browserSeq` aralıklarının iki ucu da dahildir. Kaynak yoksa ilgili aralık `null` olur. Tarayıcı olayları ancak bu sunucu aralığında kabul edilmiş batch'lerden gelir. Sunucu alım zamanı karar zamanını aşamaz. Aynı milisaniyede sonradan gelenleri de donmuş sıra sınırı dışlar.
- Geç gelen olaylar, karar cevabı, sonraki doğrulama ve işlem sonucu eski karara veya onun eğitim özelliklerine eklenmez. Başarısız istek ancak sonucu kesim anında biliniyorsa kullanılabilir.

## 3. İzinli sinyaller ve veri minimizasyonu

Tarayıcı olaylarının ortak alanları `type`, `seq` ve `elapsedMs` ile sınırlıdır. Aşağıdaki tablo her türe eklenebilecek alanların tamamını verir.

| Tür | Ek veri ve birim |
| --- | --- |
| `pointer` | `distance` örnekleme aralığındaki yolun görünür alan köşegenine oranı, sıfır veya üzeri. Ham koordinat yok. |
| `scroll` | `delta` dikey kaydırmanın görünür alan yüksekliğine oranı, aşağı yön pozitif. |
| `focus`, `visibility` | Sırasıyla `focused` ve `visible` mantıksal değerleri. |
| `click` | `target` yalnız `search`, `result`, `submit`, `option` veya `vote`. Sıra `seq` ile belirlenir. |
| `key_interval` | `intervalMs` aynı görevde ardışık iki tuş arasındaki süre. İlk tuş için süre uydurulmaz. |
| `task_complete` | `durationMs` görev başlangıcından gönderim niyetine kadar geçen süre. Sunucu sonucu içermez. |

Sunucu `task_start` ve `event_batch` isteklerinin sırasını, zamanını ve `accepted`, `duplicate` veya `failed` sonucunu gözlemler. `server_requests` bu kayıtlardan türetilecek sayı, aralık, tekrar ve başarısızlık sinyallerini ifade eder. Ham istek gövdesi, başlıklar ve hata metni saklanmaz.

**Başlangıç varsayımı:** pointer ve scroll ayrı ayrı en fazla 10 Hz, bir batch en fazla 64 KiB, ziyaret en fazla 1 MiB UTF-8 JSON olay verisi. Sınırlar pilotta incelenecek. Tarayıcı kaydına tuş/kod, metin, parola, form içeriği, DOM seçicisi veya URL eklenmez. Araştırma verisinde ham IP, tam User-Agent, parmak izi, kamera, ses, biyometri, ekran görüntüsü, cüzdan, anahtar veya çerez bulunmaz.

İnsan pilotu öncesinde danışman ve kurumun izin koşulları, saklama ve silme tarihleri P06'da yazılı netleşmelidir. Eski takvim onay sayılmaz. Varsayılan katılım 18+ gönüllüler içindir. Bilgilendirme ve açık izin öncesinde araştırma olayı veya isteği üretilmez. Durdurma toplama akışını keser. Geri çekmede ilgili kayıtlar ve türevleri silinir, etkilenen veri ve yeniden üretim paketleri sürümlenir. Can Batu kişi–kod eşlemesini araştırma verisinden ayrı tutar. Gerçek veri Git, GitHub, CI çıktıları ve açık demoya girmez.

## 4. Köken doğrulama ve eğitim ayrımı

`evidenceRef` ayrı tutulan kanıt kaydına opak bir referanstır. Referansın varlığı tek başına doğrulama sayılmaz. Kökeni araştırmacı veya koşucu kanıtı inceleyerek atar. Tarayıcı beyanı, cüzdan, kamera, challenge veya simülatör etiketi bu amaçla kullanılamaz.

| `origin` | Gerekli kanıt |
| --- | --- |
| `human` | Geçerli izin, gözetimli manuel görev ve ziyaretler arasında sabit `participantCode`. |
| `scripted_bot` | Sabit veya algoritmik adımlar, sürümlü controller kodu/hash'i, seed, koşu manifest'i ve adım günlüğü. |
| `ai_agent` | Modelin sonraki eylemi seçtiği gerçek karar–araç döngüsü, sağlayıcı/model/prompt/araç sürümleri, kullanım ve hata kayıtları. Yalnız metin üretmek yeterli değildir. |
| `unknown` | Kanıt eksikliği, karma kontrol veya elle müdahale. Ayrı raporlanır, denetimli eğitim ve sınıf ölçümlerine alınmaz. |

Her iki otomasyon kökeni `controllerGroupId` ile gruplanır. AI erişimi veya bütçe onayı yoksa koşu durumu `not_run` olarak raporlanır. Bu bir köken etiketi değildir, yerine script veya hayali oturum eklenmez.

- **Model girdisi** yalnız izinli davranış özetleri ve eksiklik işaretlerinden oluşur. Kimlikler, köken, kanıt referansları, controller, sağlayıcı/model, ekip üyesi, dosya yolu, cihaz grubu, mutlak saat, toplama günü, `webdriver` ve karar alanları girdi olamaz. Kimlikler yalnız bağlama ve gruplamada, doğrulanmış köken yalnız hedef ve analizde kullanılır.
- Aynı kişi, oturum veya controller ailesi eğitim, doğrulama ve test kümelerinden yalnız birinde yer alır. Seed, jitter ve küçük prompt değişiklikleri aileyi değiştirmez. Pilot ayrı tutulur, nihai teste girmez. Sentetik fixture'lar hiçbir deney kümesine girmez.
- Ayrım manifest'i sabitlenir. Dönüşümler, eksik değer doldurma ve model yalnız eğitim verisine uydurulur. Eşik ve kararsızlık bandı doğrulama verisinde seçilir. Kör test, seçimler kilitlenene kadar geliştirmeye ve panele kapalı kalır.

## 5. Bir kararı okuma

| `state` | `automationScore` | Yorum |
| --- | --- | --- |
| `low_risk` | Sonlu, 0–1 dahil | Mevcut kanıt ve politika altında düşük risk. İnsan kimliğini kanıtlamaz. |
| `needs_verification` | Sonlu, 0–1 dahil | Yüksek skor veya kararsızlık bandı nedeniyle ek doğrulama gerekir. Kesin bot etiketi vermez. |
| `insufficient_evidence` | Yalnız `null` | Kanıt az, eksik veya geçersiz ya da gerekli değerlendirici yok. Sıfır risk, insan veya otomatik onay sonucuna çevrilmez. |

`reasonCodes` boş olamaz. `usedSignals` ve `missingSignals` çakışmaz. Eksiklik, gerekli olup kullanılamayan sinyali ifade eder. İsteğe bağlı hareket sinyalinin yokluğu tek başına yetersizlik değildir. `featureVersion` ve `modelVersion` kullanılan sürümleri belirtir, çalışmayan aşama için `null` yazılır. Skor kalibrasyon olmadan olasılık olarak yorumlanmaz. P01 eşik seçmez veya skor hesaplamaz.

### Ortak okuma provası

`tests/fixtures/study.synthetic.ts` içindeki `session-001` için aşağıdaki kararlar elle yazılmıştır. Ayrı manifest scripted kökeni temsil eder. Hiçbiri ölçülmüş sonuç değildir.

| İşlem | Görev | Tarayıcı sırası | Sunucu sırası | Karar ve gerekçe | Skor |
| --- | --- | --- | --- | --- | --- |
| `op-001` | Katalog | 1–4 | 1–2 | `low_risk` · `low_score` | 0.12 |
| `op-002` | Form | 5–9 | 3–4 | `needs_verification` · `elevated_score` | 0.78 |
| `op-003` | Oy | `null` | 5–5 | `insufficient_evidence` · `missing_browser_evidence` | `null` |

Can Batu olay sırasını, sunucu alımlarını ve kararları kontrol eder. Enes köken kaydını ve modele giren alanları inceler. Her üye şu soruyu bağımsız yanıtlar. **Üçüncü işlemde 10–11 numaralı olaylar ve bilinen scripted köken neden skor üretmiyor?** Olayların batch'i 6. sunucu kaydında, karar kesiminden sonra ulaştı. Köken model girdisi olamaz. Karar yetersiz kanıt olarak kalır. İki bağımsız yorum karşılaştırılıp kaydedilmelidir.

## 6. Bağımsız blockchain demosu ve inceleme

[Mevcut demoda](mevcut-durum.md) EIP-712 mesajı challenge ve nonce içerir. Sözleşmenin `issueHumanProof(user, duration)` çağrısı ve `HumanProofIssued(user, validUntil)` olayı ise `operationId`, `challengeId`, nonce veya istek özeti taşımaz. Sunucu imzalı oturum ile gönderdiği işlem hash'ini zincir dışında eşler. Zincir olayı tek başına belirli bir araştırma işlemini doğrulayamaz. Proof karar veya köken yerine geçmez. Legacy `validUntil` Unix saniyesi, önbellek ve challenge zamanları milisaniye olarak korunur.

Ekip üç görevi, ikili araştırma hedefini, sinyal bütçesini, AI erişimi yokken izlenecek yolu ve bağımsız demo konumunu gözden geçirecek. İnsan izni ve saklama süreleri ayrıca onaylanacak. Bu belge toplama, işlem yetkilendirme, ek doğrulama veya dağıtım başlatmaz.
