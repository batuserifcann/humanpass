# Can’ın entegrasyon ve inceleme notları

Bu not [ortak protokolü](study-protocol.md) uygulayacak ekip içindir. GitHub’daki PR durumu, deneyin kabul durumu ve teknik inceleme birbirinden ayrı kaydedilir. #6 için inceleme şartı tek seferliğine atlandı. Bu bir ekip onayı sayılmaz.

## Birlikte yapılacak ilk kontrol

Her üye [örnekteki üçüncü işlem](study-protocol.md#ortak-okuma-provası) için önce kendi yorumunu yazar. Can Batu tarayıcı sırasını, son alımı ve karar gerekçesini inceler. Enes köken kaydını ve model girdilerini denetler. Beklenen yorum, 6. alımın 5. sırada kesilen kararı değiştirmediğidir. Üçüncü işlemde skor `null` kalır. Sonucu ve anlaşmazlıkları inceleme kaydında belirtin. Otomatik test dört bağımsız yorum yerine geçmez.

## Sunucu sınırları

`POST /api/research/assess` ve `POST /api/research/actions` çalışıyor. İkisi de Node üzerinde aynı SQLite dosyasını kullanır. Yerel laboratuvarda oturum, olay, özellik ve grant sağlayıcıları gerçek sunucu yolunu kullanır. [Test veritabanı](../tests/fixtures/research-db.ts) yalnız uyumluluk örneğidir. İçindeki sabit çerez ve grant gerçek akışta kullanılamaz.

| Sağlayıcı | Karar yolunun beklediği sözleşme |
| --- | --- |
| P04 · Can Batu | `HUMANPASS_STUDY_DB` mevcut dosyayı göstermeli. `study_sessions` içinde `study_session_id`, benzersiz `session_hash`, etkin izin için `consent_active=1` ve `expires_at_ms` gerekir. Sunucu opak `hp_study` çerezinin SHA-256 özetini kullanır. Araştırma oturum kimliği çerez değildir. |
| P04/P09/P11 · Can Batu | `study_operation_evidence_v1` her `study_session_id` ve `operation_id` çifti için tek satır döndürür. `task_id`, `task_version=1`, `schema_version=1` ve `evidence_json` gerekir. Kanıtın bağları ve karar öncesi kesimi sağlayıcıda denetlenir. |
| P12/P19 · Enes | `HUMANPASS_RISK_POLICY` sunucuda ayrıştırılan JSON metnidir. `version`, `mode`, `lowBelow` ve `verifyAt` zorunlu. `logistic` için `model` alanı [yükleyicinin](../lib/risk/model.ts) doğrulamasından geçer. Gerçek eşikleri validation ile seçip veri, özellik, politika ve model sürümlerini birlikte sabitleyin. |
| P15 · Can Batu | `study_grants` içinde benzersiz `grant_hash`, `binding_hash`, tam sayı `expires_at_ms` ve başlangıçta `NULL` olan `consumed_at_ms` beklenir. Bağ yalnız sunucudaki [karardan](../lib/study/operation.ts) türetilir. Grant kısa ömürlü ve rastgele olmalı. Oturum geri çekilince grant kalıntılarını da silin. |
| P16B · Can Batu | `study_decisions_v1` ve `study_vote_commits_v1` üzerinden karar ve işlem durumunu ayırın. Karara sonradan skor eklemeyin. Yetkisiz, başka oturuma ait veya kör gruptaki kayıtları göstermeyin. |

`evidence_json` için [Evidence tipini](../lib/risk/types.ts) izleyin. `featureVersion=study-v1`, `integrity=ok`, `lastReceivedAtMs`, `evidenceWindow` ve `features` alanları gerekir. Özellik sırası `durationMs, requestCount, duplicateCount, failedCount`. Ölçülmeyen alan `null` olmalı. Girişte etiket veya ilave alan varsa değerlendirme yetersiz kanıta düşer. Bu sürümde tarayıcıdan yalnız tamamlanma süresi skorlanır. Protokoldeki diğer olay türleri otomatik olarak model girdisi olmaz.

## Yerel oturum ve onay

`npm run lab` özel prova dosyasını ve ilk keşif politikasını seçer. İzin sonrası POST sessions gövdesi `{"consent":true,"version":1}` olur. Sunucu oturum referansı ile ayrı bir HttpOnly çerez üretir. POST tasks yalnız taskId alır ve sunucu işlem kimliği döndürür. POST events protokolün BrowserEventBatch kaydını en fazla 64 KiB olarak alır. Oturum başına 1 MiB ve 512 gözlem sınırı uygulanır. DELETE sessions bağlı kayıtları siler. Silme isteğinde X-Study-Visit zorunludur. Sunucu ziyaret kodu ile HttpOnly çerezini aynı kayıt üzerinde doğrular. Başlık eksikse 400, sekmelerdeki ziyaretler uyuşmuyorsa 403 döner. Açık görev sekmesi panele geçerken ve panelde filtre değiştirirken aynı ziyaret kodunu gönderir. Bu kod yalnızca geçerli sayfanın belleğinde tutulur.

Ek doğrulama başlangıcında operationId, assessmentId ve optionId gönderilir. Doğrulama buna nonce ve ondalık sayı dizgesi olan answer ekler. İptal için nonce yeterlidir, aynı üç işlem alanı korunur. GET decisions isteği state ile filtrelenir, page sayfasında en fazla üç karar döner. İnceleme aynı ziyaret ve izinli prova veya pilot kaynağıyla sınırlıdır.

## İstemci akışı

Aynı origin üzerinden `application/json` kullanın. Gövde sınırı 2048 bayt. Kimlikler 1–128 karakterlik harf, rakam, alt çizgi veya tire dizisidir. Çerez ve grant en az 32 karakter gerektirir. Oturum kimliği, köken, istemci skoru ve kanıt gövdeden alınmaz. Aşağıdaki kimlikler temsilidir.

1. Arama veya formda `{"operationId":"op-001"}` gönderin. Örnek oyda `{"operationId":"op-003","optionId":"a"}` kullanın. Seçenekler `a` ve `b`. Sunucu `assessment` ve `expiresAtMs` döndürür. Süre geçtiğinde aynı işlemi yeniden değerlendirerek süreyi uzatmayın.
2. `low_risk` dışındaki iki durumda ek doğrulama gerekir. Eksik kanıtı kullanıcıya ayrı gösterin. Başarılı doğrulama ilk risk kararını değiştirmez. Yalnız oy için step-up/start ve step-up/verify çalıştırın. İptalde step-up/cancel kullanın.
3. Yalnız örnek oyda `actions` gövdesi `{"operationId":"op-003","assessmentId":"karar-kimligi","optionId":"a"}` biçimindedir. Gerekiyorsa aynı işleme verilmiş `grant` ekleyin. Yalnız HTTP 201 işlem kaydıdır. Karar için HTTP 200 tek başına oy kaydı oluşturmaz.
4. 400/413/415 durumunda gövdeyi, 401/403 durumunda oturum, izin ve doğrulama koşullarını denetleyin. 409 için hata kodunu okuyun. `ALREADY_COMMITTED` ve `OPERATION_MISMATCH` farklıdır. 410 süresi geçmiş karar, 503 kullanılamayan hizmet veya bozuk kayıt demektir. İletişim kesilirse sonucu varsaymayın.

## İnceleme sırası ve kayıt

| Kartlar | Can’ın arayacağı kanıt |
| --- | --- |
| P04, P06, P07B | Tekrarlı alım ve silme testi, ayrı izin kaydı, her kökende G1 pay ve paydası, başarısız kayıtların korunması. |
| P08D, P09 | Yalnız kör grup sayımı, örtüşme olmaması, sunucu saatinin ve karar öncesi pencerenin doğruluğu. |
| P12, P19 | Eğitim dönüşümleri yalnız train verisiyle öğrenilmiş. Validation eşikleri, sabit özellik sırası ve aynı örneklerde Python/TS farkı en fazla `1e-6`. Gerçek model gelince [sentetik karşılaştırmayı](../tests/study/score.test.ts) gerçek export ile ayrıca tekrarlayın. |
| P15, P16B, P17 | Aynı bağla iki istekten yalnız biri başarılı. Farklı oy/oturum, süre aşımı ve izin geri çekme reddediliyor. Panelde eksik kanıt gizlenmiyor. |
| P20, P21 | Blockchain kapalı, gerçek toplayıcı ve P15 açık. Bir düşük riskli, bir ek doğrulamalı, bir eksik kanıtlı senaryoyu iki makinede deneyin. Yeniden başlatınca kayıt adedi ve gerekçeler değişmemeli. |
| P25, P26, P28 | Sonuçların kaynak sürümleri, katılımcı sınırları, demo ve paket hash’leri eşleşiyor. Can’ın teknik metnini Enes kontrol eder. |

Her incelemede kart, PR, incelenen commit, komut, beklenen ve görülen sonuç, açık hata ve karar kaydedilir. Teknik inceleyen ile CODEOWNER adımlarını ayırın. İncelemesi yapılmamış bir değişiklik için onay yazmayın.

Enes ücretsiz yerel ajan provasının erişim ve kullanım kaydını tutar. Gerçek koşu yapılmadıysa AI kolu `not_run` kalır. Harcama için önceden Can’ın açık onayı gerekir. Üçüncü sınıf ve ek deneylerin seçimi veri yeterliliğine bağlıdır. Eski plan tarihleri yeni başlangıç, etik onay veya dondurma kararı sayılmaz.
