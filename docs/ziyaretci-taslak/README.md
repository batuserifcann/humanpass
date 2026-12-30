# HumanPass • Ziyaretçi deneyimi ve araştırma planı

**Sürüm 0.2 · Ham hareket kaydı dahil araştırma planı · İnsan katılımına kapalı**

İzmir Bakırçay Üniversitesi, Yönetim Bilişim Sistemleri Bölümü öğrencilerinin önerisi. Henüz danışman belirlenmedi. Kurum adına onay, ortaklık, veri sorumluluğu veya yayın izni beyan etmiyoruz. Bu belgeler [etkin ekip planını](../ekip-gelistirme-plani.md) ve [yerel kayıt politikasını](../study-data-policy.md) değiştirmez. G1–G3 açık. Mevcut laboratuvar internete açılmayacak. Kod, davet, pilot, eğitim ve yayın bu planın gerçekleşmiş işleri değildir.

**Okuma sırası** · [Etkinlikler ve ölçüm sözlüğü](olcum.md) · [Ham hareket protokolü](ham-hareket-secenegi.md) · [Ziyaretçi metinleri ve KVKK](kvkk.md) · [Kurul başvurusu ve açık veri planı](arastirma.md)

## Stand demosunu aç

Yerel gösterimi başlatmak için proje kökünde şu komutları çalıştır.

```sh
npm run build
npm run start -- --hostname 127.0.0.1 --port 3119
```

Tarayıcıdan stand ekranını aç. Demo etkinlikleri ve sonuçları tarayıcı belleğinde çalışır. Sonraki ziyaretçiye geçmek için “Başa dön”ü kullan. Oyun sırasında “Deneyimden çık” da oturumu temizler. [Stand ekranı](http://127.0.0.1:3119/stand)

## Standda şifreli araştırma kaydını aç

Bu Mac'te kayıt modu, gönderimden itibaren **30 gün** ve basılı aydınlatma metni **1.2** olarak ayarlandı. Yeniden başlatmak için Finder'da `~/Library/Application Support/HumanPass Stand Tools` içindeki **HumanPass Stand Başlat.command** dosyasını açın. Bu başlatıcı arşiv parolasını macOS Anahtar Zinciri'ndeki **HumanPass Stand Archive** girdisinden alır. Terminal penceresini açık bırakın.

Başka bir kurulumda aynı ayarları terminalden kullanabilirsiniz.

```sh
npm run build
HP_STAND_RETENTION_DAYS=30 HP_STAND_NOTICE_VERSION=1.2 bash scripts/stand-record.sh serve
```

Elle başlatmada terminal arşiv parolası ister. Aynı arşivi açmak için aynı parola gerekir. Başlatıcı kullanıldığında parolayı Anahtar Zinciri sağlar. Terminalde çıkan sekiz haneli görevli kodu yalnız o sunucu çalışırken geçerlidir. Katılımcının görevi için kayıt ekranını açın. [Araştırma kayıt ekranı](http://127.0.0.1:3121/stand)

1. Katılımcı, görevli ekranında aydınlatmayı, gönüllü onamı ve açık rıza seçeneklerini tıklayıp İngilizce okuyabilir. Tam aydınlatmayı erişilebilir tutun. İmzalı gönüllü onam ve yazılı özet rızasını alın. Ham fare kaydı için ayrıca verilen tercihi kontrol edin.
2. “Görevliyle araştırmaya katıl” ekranında formu teyit edip görevli kodunu girin. Ekrandaki `HP-…` oturum kodunu imzalı kâğıda yazın. Kâğıt formları kilitli dosyaya kaldırın.
3. Katılımcı görevleri tamamladığında son ekranda özetleri ve seçildiyse ham fare kaydını saklayabilir. Ham kaydı son anda kaldırabilir veya kaydetmeden çıkabilir. Şifreli kayıt teyidini gördükten sonra oturum kodunu katılımcıya verin.

Ham diziler Hedef Avı, Halkayı Tamamla, Parçayı Yerleştir ve Yıldızı Takip Et ile sınırlıdır. Sürükleme yerine tıklayarak yerleştirme seçilirse ilgili ham sürükleme dizisi oluşmaz. Kayda yalnız oyun alanındaki fare konumu, göreli milisaniye, olay türü ve görev geometrisi girer. Arşiv varsayılan olarak Mac'te `~/Library/Application Support/HumanPass Stand` klasöründedir. Her oturum ayrı AES-256-GCM dosyasıdır. Kâğıt onamın adı ve imzası uygulamaya girilmez. Anahtar arşiv parolasından türetilir ve disk dosyasına yazılmaz.

Çözülen oturum dosyasında `summaries` sekiz görevin sonucu, `segments` izinli fare dizileridir. Her dizide `task` görev numarasını, `trial` hedefi veya denemeyi, `samples` zaman sırasındaki olayları, `truncated` ise kayıt penceresinin kesildiğini gösterir. Konum ve hedef geometrisi oyun alanının köşegenine göre ölçeklenir. T6'nın `routeOffsetMs` alanı parçayı sekiz saniyelik yola bağlar. Ayırma, sekme değişimi veya oyun alanı boyutunun değişmesi bir diziyi kesebilir.

Yetkili görevli kendi oturumu altında aşağıdaki komutlarla arşivi yönetebilir. `read` komutu veriyi terminalde çözer. Bu nedenle katılımcı ekranında veya oturum kaydı alan terminalde kullanmayın. `delete` verilen kodun kayıt dosyasını kalıcı olarak kaldırır. İmha kaydını kurumun ayrı günlüğünde tutun.

```sh
bash scripts/stand-record.sh list
bash scripts/stand-record.sh read HP-OTURUMKODU
bash scripts/stand-record.sh delete HP-OTURUMKODU
```

Süresi dolmuş kayıtlar arşiv açılışında ve kayıt sunucusu çalışırken düzenli olarak kaldırılır. Sunum başında deneme oturumunu gerçek kayıt klasöründen ayrı bir arşivle yapın. Kullanılan aydınlatma sürümünü, saklama süresini ve görevlileri envanterle eşleştirin. [Saklama envanteri](saklama-envanteri.csv) · [Katılımcı metinleri](sunum-kvkk-ve-onam.md)

## Araştırma taslağı

Asıl çalışmada dört görev için isteğe bağlı ham hareket kaydı var. Ziyaretçi aynı etkinlikleri veri göndermeden deneyebilir. Araştırmaya katılanlar temel görev özetlerini göndermeyi seçer. Ham kayıt, model çalışması ve anonim açık veri hazırlığı için ayrı tercihler yapılır. Pilotun araştırma verisi görev özetleriyle sınırlıdır.

## 1. Ziyaretçi ne yapacak?

Sunumda araştırma katılımının ana yolu görevlinin yönlendirdiği stand bilgisayarıdır. Ziyaretçiler fareyle görev yapar. QR bağlantısı giriş bilgilerini ve stand yönlendirmesini gösterir. Kişisel telefonda araştırmaya katılım, kurulun kabul ettiği onam yöntemi teyit edilirse ikinci yol olarak açılabilir. [Sunumda kullanılacak katılımcı metinleri](sunum-kvkk-ve-onam.md)

| Aşama | Ziyaretçinin gördüğü | Araştırma kaydı |
|---|---|---|
| Karşılama | “Bir hedefe ulaşırken nasıl hareket ediyorsun?” Süre, görevler, hareket azaltma ve erişilebilir kullanım | Yok. Sunucuya erişimin teknik verileri ayrıca açıklanır. |
| Seçim | İlk sürümde yalnız “Kaydetmeden dene”. İzinler tamamlanırsa aynı görünürlükte “Araştırmayı incele” | Seçime kadar davranış dinleyicisi yok. Red, okumaya ayrılan süre ve seçim hareketleri analiz edilmez. |
| Araştırma yolu | Aydınlatma, 18 yaş beyanı, onaylı yazılı onam ve özetler için açık rıza. Sunum sürümünde isteğe bağlı ham kayıt rızası. Her adımda demoya dönüş | Onaylı yazılı onamda ad, soyad, tarih ve imza. Görevli, formu rastgele oturum koduyla eşleştirir. Oyun verisine ad, soyad ve imza girmez. |
| Alıştırma | Bir örnek hedefle dokunma veya tıklama. Yavaş ilerleme ve geçme serbest | Alıştırma ölçüme katılmaz. |
| Deneyim | 8 kısa görev. İlerleme, “Atla”, “Duraklat”, “Ayrıl” her zaman görünür | Özetler ve ham kayıt seçilmişse dört görevin sınırlandırılmış hareket dizileri gönderime kadar cihaz belleğinde tutulur. |
| Sonuç | Tamamlanan görev sayısı, kişisel ölçüler ve gönderilecek verilerin listesi. “Araştırma verimi gönder” veya “Göndermeden bitir”. Ham tercih gönderimden önce kapatılabilir. | Katılımcı gönderimi başlatır. Paket temel özetleri ve geçerli rıza varsa ham dizileri içerir. Demo cihaz içinde tamamlanır. |
| Çıkış | Teşekkür, gönderim durumu, gerekiyorsa çekilme kodu. “Oturumu kapat” | Ekran ve geçici bellek temizlenir. Kişisel sonuçlar genel ekrana yansıtılmaz. |

**Süre hedefi** · Görevler yaklaşık 116 saniye, alıştırma ve geçişler yaklaşık 25–45 saniye. Bilgilendirme, okuma, imza ve sorular için süre sınırı yok. Bunlar tasarım tahmini. Hız yarışı, zaman aşımı cezası ve geri sayımla onay yok.

**Stand akışı** · Sıradaki ziyaretçi önceki sonuçları, tercihleri veya kodu görmemeli. Görev alanında hareketsizlikte önce gizlilik perdesi ve devam seçeneği, ardından uyarıyla oturum sonlandırma. Sonuç ekranında ayrı “Süreyi uzat” ve “Şimdi temizle” eylemleri. Kodu isteyen kişi özel olarak kaydedebilir. Tarayıcı geri tuşu ve sayfa geri yükleme eski içeriği getirmemeli. Kamera ve ziyaretçinin telefonunda ekran görüntüsü izni istenmez.

**Standda oturum teyidi** · Onam tamamlanınca görevli rastgele oturum kodunu verir. Ziyaretçinin standda göreve başladığını ve sonucu gönderip göndermediğini bu kodla kaydeder. Telefon numarasıyla teyit yerine onaylı onam belgesi, görevli kaydı ve araştırma oturumu aynı kodla bağlanır. [Araştırma kayıtlarının doğrulanması](arastirma.md)

**QR akışı** · Sunumda bilgilendirme ve standa yönlendirme. Kurulca kabul edilen onam yöntemi teyit edildiğinde QR üzerinden araştırmaya katılım da planlanabilir. Uzaktan beyana dayanan oturumlar stand görevlisinin gözettiği oturumlardan ayrı işaretlenir.

**Erişilebilirlik** · Renkle birlikte şekil ve yazı değişir. Klavye ve tek dokunuş alternatifleri sunulur. Sürükleme yerine seçip hedefi işaretlemek, çizimi atlamak mümkün. Farklı yöntemler aynı hareket puanına zorlanmaz. Motor beceri, sağlık veya engellilik hakkında sonuç çıkarılmaz. Yardım ve erişilebilirlik tercihleri sağlık etiketi olarak kaydedilmez.

## 2. Akılda kalacak son

Son daire geçici olarak cihazda tutulur. Çizgi 2–3 saniyede ışık noktalarına, ardından HumanPass işaretine dönüşür. Görev atlandıysa hazır bir halka kullanılır. Hareket azaltma seçiliyse sabit görsel gelir. Animasyon cihazda üretilir. Daireye ait sınırlı hareket dizisi ancak ham kayıt rızası geçerli olduğunda araştırma paketine girebilir.

> **Aynı hedefe herkes başka bir yol çiziyor.**
>
> Senin yolunu da gördük. HumanPass’ı denediğin için teşekkürler.

- Demo veya göndermeden çıkışta “Etkinlik kayıtların bu cihazda temizlendi.”
- Sunucu teyidinde “Araştırma verin alındı.” Alınan veri türleri ayrıca gösterilir. “Katkın için teşekkür ederiz. Tercihlerini yönetmek için kodunu sakla.”
- Belirsiz bağlantıda “Gönderimin tamamlandığını doğrulayamadık. Kodunla durumunu kontrol edebilirsin.”
- Örnek kişisel sonuçlar “6 hedefin 5’ini ilk denemede seçtin” ve “Dairenin başlangıç ve bitiş noktaları birbirine çok yakındı.” İkincisi ancak önceden tanımlanmış eşik sağlanırsa kullanılır. Sayısal alternatif kapanış aralığıdır.
- İnsanlık yüzdesi, teşhis, sıralama, kimlik doğrulaması veya ödül yok.

**Genel ekran** · İlk sürümde aynı görevde iki önceden üretilmiş ve açıkça “sentetik örnek” olarak işaretlenmiş otomasyon izi yan yana oynatılır. Sunumu yapan kişi kendi örneğini ayrı cihazda anlatabilir. Ziyaretçilerin anlık hareketleri, sayaçları, son katılan bilgisi ve fotoğrafları yayımlanmaz. Gerçek toplu veriler ancak yayın incelemesinden sonra ayrı sürümde değerlendirilebilir.

## 3. Aşamalar ve çıkış ölçütleri

| Aşama | Yapılacak iş | Geçiş koşulu |
|---|---|---|
| Taslak | Plan ve eklerini ekipte gözden geçir. Sekretarya sorularını ve veri sorumluluğunu çöz. | Araştırma sorusu, yöntem, ham kayıt kapsamı ve görev sahipleri karara bağlanır. |
| Teknik prova | Ayrı uygulama planı, sentetik tarayıcı girdileri, çevrimdışı stand senaryosu | Kodlama için ayrı talep. Tüm gizlilik, ölçüm ve silme kontrolleri sentetik veride geçer. |
| Sunum | Yalnız cihaz içi demo ve sentetik ekran | Kurumun gösterim, ağ ve alan izinleri netleşir. Araştırma uçları kapalı. Etik kapsam belirsizse yalnız önceden üretilmiş gösterim. |
| Araştırma hazırlığı | Yeni kapsam kararı, etik kurul ve kurum izinleri, veri sorumlusu, hukuki dayanak, saklama takvimi, barındırma ve güvenlik | Yazılı uygunluk, onaylı belgeler ve sürüm eşleşmesi olmadan insan pilotu açılmaz. |
| Pilot ve inceleme | Onaylı sınırlar içinde özetlerle uygulanabilirlik çalışması | Veri kalitesi, cihaz farkları ve çekilme işlemleri değerlendirilir. Değişiklikler önce yeniden kurula gider. |
| Asıl araştırma | Onaylı koşullarda temel özetler ve isteğe bağlı ham kayıt | Ham kayıt yetkisi, son ekran gönderimi ve saklama tarihleri doğrulanır. |
| Analiz ve yayın | Yetkili ortamda ham izlerden ölçü çıkarma, ayrı model ve açık veri izinlerini uygulama | Açık sürüm yalnız temel özetlerden üretilen, anonimliği doğrulanmış grup tablolarını içerir. |

**İş bölümü** · Can için öneri, deneyim, ölçüm, izin ve silme akışları, sentetik prova, başvuru koordinasyonu ve sunum. Enes’in değerlendireceği konu, AdSERP özelliklerinin eşliği ve ileride ayrı izinle yapılabilecek model çalışması. Kodlama veya model görevi atanmış sayılmaz. KVKK metinlerini, gönüllü onamı ve değişen akışlara göre revizyonlarını Codex yazar. Resmî karar ve son metin onayı yetkili kişi ve kuruma aittir.

**Planlama referansları** · [İsteğe bağlı katılım örnekleri](https://www.lazyweb.com/agentic-search/56e70153-16a5-4250-bac4-4dd948756bb40) ve [kişisel sonuç örnekleri](https://www.lazyweb.com/agentic-search/59e3adc5-b199-4271-80b8-aada1a6d849e) yalnız etkileşim tasarımına fikir verir. Hukuki metinler üniversite ve KVKK kaynaklarına dayanır.
