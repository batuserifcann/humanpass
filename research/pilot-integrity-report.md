# P07A · Pilot bütünlüğü ve P08A sayımı

**Durum** — Sentetik prova yapıldı. Gerçek pilotun teknik kabulü ve G1 kararı bekliyor.
Bu rapor [protokol v1](../docs/study-protocol.md) ile [ekip planındaki G1 koşullarını](../docs/ekip-gelistirme-plani.md) birlikte kullanır. Pilot ile ana örneklem ayrı tutulur.

## Tekrarlanabilir prova

Node 22.20.0 ve npm 11.11.0 ile proje kökünde çalıştırın.

```sh
npm run -s report:pilot
npm test -- tests/api/research-pilot.test.ts tests/api/visit-report.test.ts
npm test -- tests/api/research-regression.test.ts tests/api/research-restart.test.ts
```

İlk komut yalnız [elle yazılmış ziyareti](../tests/fixtures/study.synthetic.ts) okur. `source=synthetic` çıktısında 1/1 sıralı ziyaret, 3/3 geçerli batch, 3/3 tamamlanan görev, sıfır tekrar ve sıfır başarısız istek beklenir. Bu örnek G1 kararı vermez. Üçüncü görevin son batch'i kayıt sonunda mevcuttur. Karar verilirken sunucuya ulaşmadığı için o kararın skoru yine `null` kalır.

| Kontrollü bozulma | Denetlenen davranış |
| --- | --- |
| Başka ziyaret, başka işlem veya ikinci kabul | Yanlış bağ ya da tekrarlı kabul hata üretir. Aynı batch'in kayıtlı tekrarı olay sayısını artırmaz. |
| Eksik sıra, geri giden saat | Tarayıcı ve sunucu saatleri kendi içlerinde sınanır. Dışa aktarımın dosya sırası olay sırası sayılmaz. |
| Fazladan alan, hatalı istek türü veya hızlı örnekleme | Hata türüne göre etkilenen ziyaretler sayılır. Geçersiz batch paydada kalır. |
| Boş, eksik veya geç gelen istemci sinyali | Boş payda için oran `null`. Eksik kanıt otomatik oy izni vermez. Geç kayıt eski kararı yenilemez. |
| Süreç kapanması, eşzamanlı oy veya yazma hatası | Ayrı süreç aynı kararı okur. İki denemede tek oy kalır. Yazma hatası doğrulama hakkını tüketmez. |
| İzin geri çekme | Araştırma API'si oturumu reddeder. Testte oturum silindiğinde karar ve oy da silinir. Diğer veri depoları ayrıca sınanacak. |

## Yerel kayıtlarla kullanım

Yalnız izin süreci tamamlandığında, geri çekilen kayıtlar tüm türevlerden çıkarıldıktan sonra ve yetkili makinede çalıştırın. Kimlikleri, gerçek verileri ve bu verilerden üretilen çıktıları Git veya CI ile paylaşmayın. Girdi standart girdiden okunur. Örnek yollar yeni bir servis veya mevcut veri dosyası varsaymaz.

```sh
npm run -s report:pilot -- --stdin < data/pilot-local.json
npm run -s report:pilot -- --stdin < data/can-human-local.json
```

- P07A girdisi `{"visits":[{"session":…,"batches":[…],"observations":[…]}]}` biçimindedir. Alanlar sırasıyla StudySession, BrowserEventBatch ve ServerObservation kullanır. Sunucu gözlemlerini kayıt sırasıyla verin. Sayım etiket istemez. P07B sorumlusu doğrulanmış her kökenin dilimini ayrı çalıştırır ve toplamla mutabakat yapar. Kökeni belirsiz kayıtlar ayrı sayılır.
- Girişteki her gerçek başlatma, tamamlanmamış olsa da bir ziyaret olarak temsil edilir. Ham gövdesi saklanmayan retlerin sayısını P04 sayacıyla ayrıca uzlaştırın. Dosyada bulunmayan denemeleri bu komut tahmin edemez. Yinelenen oturum kimliği, hatalı zarf veya çözülemeyen bağ raporu durdurur. Kaynağı düzeltmeden satır silmeyin.
- `batchValidity` şemaya uygun batch / sunulan batch, `visitOrder` bütünlük ve sıra denetiminden geçen ziyaret / ziyaret, `completion` görülen görev bitişi / (3 × ziyaret) oranıdır. Kısmi başlangıç sıralı olabilir. `fullyCompletedVisits` üç görevi tamamlayan ve hatasız ziyaretleri sayar. `errorVisits` aynı hatayı ziyaret başına bir kez sayar. Süreç, özet dışına kimlik çıkarmaz.
- P08A insan dilimi için aynı nesneye ayrı `humanManifest` dizisi eklenir. Her ziyarete tam bir satır gerekir. Örnek sentetik satır `{"studySessionId":"session-001","participantCode":"person-a","visitDay":1,"consentActive":true,"evidenceRef":"ref-a"}`. Bu biçim yalnız çevrimdışı sayım içindir. İzin kaydı ile kanıtı Can Batu doğrular. Kod kişiyi tanımlamaz. Aynı kişinin aynı gün tekrarlarında aynı 1 veya 2 gün numarasını kullanın. Alanın farklı bir gün olduğunu program belirleyemez.
- `participants` tekil kodları, `twoCompleteDays` iki ayrı tam günü olanları sayar. `tasksOnCompleteDays` aynı kişi ve gün için en fazla üç görev sayar. Kısmi günler ve tekrarlar genel sayımlarda kalır. Ana çalışma hedefi toplam 40 yeni kişi, 80 ziyaret, 240 görevdir. Scripted botlar ayrı girişle sayılır. Pilot katılımcıları ve kör test sonuçları bu sayımlara eklenmez.

## Gerçek koşu kaydı ve G1

| Kanıt | Plan hedefi | Gerçek veriyle durum |
| --- | --- | --- |
| Pilot sürümü, izin, köken ve çekilme mutabakatı | Her kapsam içi ziyaret için doğrulanmış bağ | Bekliyor |
| Şema ve oturum sırası | Her kökende ayrı ayrı en az %95 | Bekliyor |
| İstemci ve sunucu özellikleri | Her kökende en az %90 bulunurluk, en az 3 özellikte 3 farklı sonlu değer, iki kaynak da temsil ediliyor | Enes’in P07B incelemesi bekleniyor |
| Tekrar, restart, izin silme | Gerçek P03/P04/P05/P06 yolunda tekrar ve Enes’in bağımsız kontrolü | Sentetik doğrulama mevcut |
| Can Batu’nun ana veri sayımı | İnsan ve scripted bot sayımları, eksikler, Enes’in anonim toplamları kontrolü | G1 sonrası |

Her koşuda veri sürümü, protokol, kod commit'i, kapsam dışı bırakma nedenleri, gerçek pay/payda ve gözden geçiren ayrı kaydedilir. Enes kalite tablosunu üretir. Can Batu sonuçları aynı manifestten tekrar üretir. Eksik girdi varsa kararı bekletin. Yetersiz sinyali eşik değiştirerek gizlemeyin.
