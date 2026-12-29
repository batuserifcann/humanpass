# Etkinlikler, veri sözlüğü ve doğrulama

[Plan](README.md) · [Ham hareket protokolü](ham-hareket-secenegi.md) · Sürüm 0.2 · Ziyaretçi ölçümleri plan aşamasında.

## 1. Sekiz görev

Süreler oyun için hedef sürelerdir. Her görevde atlama ve yardım var. Hatalar oyun içi hedeflerle ilgilidir. Araştırmada görev başına bir temel özet hesaplanır. Asıl çalışmada görevden önce ham kayıt rızası verilmişse T2, T3, T4 ve T6'nın sınırlandırılmış hareket dizileri de gönderim öncesi cihaz belleğinde tutulur. Diğer dört görev araştırmaya yalnız özet verir.

| Kod ve hedef süre | Ziyaretçinin talimatı ve bitiş | Araştırma özetine eklenen alanlar |
|---|---|---|
| T1 · Işığı yakala · 12 sn | “Halka yıldıza döndüğünde bas.” Kısa ve değişken beklemelerle 3 tur. Erken basış sonraki uyaranı başlatmaz. | Geçerli tur sayısı, erken basış sayısı, geçerli tepki sürelerinin ortancası (ms). Görünmeyen tur sayılmaz. |
| T2 · Hedef avı · 14 sn | “Sırayla beliren 6 hedefi seç.” İki boy, yakın ve uzak hedefler dengeli. Doğru seçim sonraki hedefi açar. | İlk seferde isabet, yanlış basış sayısı, seçim süresi ortancası, merkeze uzaklık / hedef yarıçapı ortancası. Uygunsa fare yaklaşma özeti. |
| T3 · Halkayı tamamla · 15 sn | “İşaretten başla, halkayı bir tur izle ve bırak.” İlk bırakışta biter. Serbest çizim veya imza istenmez. | Sabit halkaya ortalama mutlak radyal sapma / yarıçap, uçlar arası mesafe / çap, geçilen 12 açısal dilim sayısı. Yarım çizgi tam daire sayılmaz. |
| T4 · Parçayı yerleştir · 15 sn | “İki parçayı eşleşen yuvalara taşı.” Bırakma veya seçip yerleştirme alternatifleri. | Başarılı yerleştirme, yanlış bırakma, yeniden tutma sayısı, sürükleme süresi ve yol verimliliği ortancası. Alternatifte sürükleme ölçülmez. |
| T5 · Ayarı tuttur · 12 sn | “İşaretçiyi önce 30’a, sonra 75’e getirip doğrula.” 0–100 ölçek. Doğrulama sonucu kilitler. | Mutlak son hata ortalaması, hedefi aşma ve yön değiştirme sayıları, ilk harekete kadar süre. İki birimden küçük yön dalgalanması sayılmaz. |
| T6 · Yıldızı takip et · 10 sn | “Yıldıza dokunup hareketini izle.” 8 saniyelik önceden belirli rota. Başlangıçtan önce kısa alıştırma. | Ölçülebilen süre, rota ile işaretçi uzaklığının alan köşegenine oranının ortancası, hedef içinde geçirilen geçerli süre oranı, temas kesilme sayısı. |
| T7 · Ürünü bul · 20 sn | “Katalogdan mavi çizgili kupayı bul ve seç.” 12 kurmaca ürün, renk yanında yazı ve desen. | İlk seçime kadar süre, yanlış seçim sayısı, kaydırılan toplam mesafe / alan yüksekliği, kaydırma yönü değişimleri. Uygunsa fare yaklaşma özeti. |
| T8 · Sepeti düzenle · 18 sn | “Örnek sepette defteri iki adet yap, kalemi çıkar, sonucu kontrol et.” Herkese aynı başlangıç sepeti. Gerçek sipariş yok. | Doğru son durum, eylem sayısı, geri alınan işlem sayısı, ilk eylem ve bitiş süreleri. Uygunsa fare yaklaşma özeti. |

T1–T2, T3–T4, T5–T6 ve T7–T8 dört bloktur. Öğrenme etkisini gözlemek için araştırmada blokların dört döngüsel sırası dengeli atanır. Blok içi sıra sabittir. Eşdeğer iki hedef ve rota düzeni önceden belirlenir. Varyant ve sıra, cihaz gruplarında olabildiğince dengelenir. T8, T7 atlandığında da çalışır. Demo tek sırayla ilerleyebilir.

**İlk sürüme alınmayanlar** · Labirent, takip ve çizim görevleriyle örtüşüyor. Serbest metin ve yazı ritmi mobil klavyede aynı olayı üretmeyebilir ve gereksiz veri riski taşır. Klavye erişimi yine desteklenir. Basılan tuşun değeri, yazı, pano ve tuş dizisi alınmaz.

## 2. Bir kaydın içeriği

| Katman | Asgari alanlar | Kullanım |
|---|---|---|
| İzin ve başvuru kayıtları | Onam referansı, gerekiyorsa ayrı imzalı form, yetişkinlik beyanı, metin sürümleri, karar zamanları, araştırma rızası, ham kayıt, model ve açık veri tercihleri, geri çekme durumu | Yetkili sorumlu. İzinler veri seçimi ve iptal işlemlerinde kullanılır. Analiz ölçülerine girmez. |
| Kapalı oturum | Rastgele oturum numarası, protokol ve ölçüm sürümü, sıra ve düzen kodu, stand/QR, gözetim durumu, geniş ekran sınıfı | Tek ziyaretin görevlerini gruplar. Stand ile fare, QR ile dokunma eş anlamlı değildir. |
| Görev | Kod, sıra, yöntem (fare, dokunma, kalem, klavye, karışık, bilinmiyor), uygulama biçimi, durum, etkin süre, ilk geçerli eylem süresi, hata sayısı ve yukarıdaki görev alanları | Tamamlandı, atlandı, kesildi, teknik hata ayrılır. Atlanan görev için sahte ölçüm üretilmez. |
| Ham hareket | T2, T3, T4, T6 için oturum bağı, görev ve düzen sürümü, giriş türü, hedef geometrisi veya rota ve başlangıcı, parça ve olay sırası, göreli süre, oyun alanına göre ölçeklenen x ve y, hareket, basma ve bırakma, kesinti bilgisi | Asıl çalışmada ayrı izin ve görev sınırı. Analiz kopyaları yetkili ortamda kalır. |
| Ham veriden türetilen ölçü | Kaynak parça bağı, kullanılan ölçü, zaman penceresi, hesaplama sürümü, sonuç veya eksiklik nedeni | Geri çekme ve yeniden hesaplama için kaynakla ilişkilendirilir. Temel özetten ayrı tutulur. |
| Kalite | Geçerli örnek veya pencere sayısı, eksiklik nedeni, odak kesintisi var/yok, alan boyutu değişti mi, giriş değişti mi | Yalnız yöntem ve kalite incelemesi. Kimlik, zaman, ağ ve kalite alanları sınıflandırma girdisi olmaz. |
| Araştırma kökeni | Gözetimli gönüllü, uzaktan gönüllü beyanı, kontrollü otomasyon veya sentetik prova | Ayrı erişim. Gönüllü beyanı doğrulanmış insan etiketi değildir. Provalar saha havuzuna girmez. |
| Stand gözetim kaydı | Oturum kodu, etkinlik tarihi, görevli referansı, gözlenen başlangıç ve gönderim durumu | Onam ve gelen oturumu denetlemek için ayrı kayıt. İsim ve imza yetkili onam dosyasında kalır. Görevli veya gözetim bilgisi model girdisi olmaz. |

**Araştırma paketinin dışında** · Görev alanı dışındaki hareket, tam ekran koordinatı veya boyutu, mutlak olay zamanı, ekran kaydı, serbest çizim, basılan tuş ve metin, imza, tarayıcı veya cihaz parmak izi, IP, tam kullanıcı aracısı, fiziksel konum, kamera, ses, basınç, sağlık ve demografi. Ağ hizmeti sırasında görülebilen teknik bilgiler ayrıca envanterlenir.

## 3. Hesaplama kuralları

- Görev görünür ve hazır olduğunda monoton yerel saat başlar. T1 tepki başlangıcı uyaranın çizildiği kareye bağlanır. Tarayıcı gecikmesi ve ekran yenilemesi ölçümü etkiler. Fiziksel refleks ölçümü iddiası yok. Gizlenme ve duraklatmada süre kesilir, kesintiye uğrayan tepki turu geçersizdir.
- Hareketler sadece aktif görev alanında izlenir. Boyut değişirse mevcut parçayı sonlandır. Farklı temasları birleştirme. Aynı anlı iki olaydan hız türetme. T6'da izlenen süreler arasında 100 ms'den uzun veri boşluğunu başarıya yazma. 8 saniyenin 6 saniyesinden azı gözlenebiliyorsa oran yetersiz sayılır. Bu eşikler pilot öncesi öneridir.
- Yol verimliliği başlangıç ve bitiş uzaklığının toplam yola oranıdır. Yol yoksa tanımsızdır. T3 kapalı bir şekil olduğu için bu oranı başarı sayma. T3'te kapanış aralığı çapın %10'u altında ve en az 10 dilim geçilmişse “çok yakın” ifadesi kullanılabilir.
- T7 kaydırmada ardışık konum farklarının mutlak değerlerini topla. Başlangıca dönülmesi mesafeyi sıfırlamaz. Bir ekran aşağı ve yukarı iki ekran yol eder. Hatalı veya eksik örnekler için sıfır yerine neden saklanır.
- Oyun sırasında olay gönderimi yapılmaz. Temel özet için geçici ara değerler görev sonunda temizlenir. Ham kayıt seçilmişse izinli diziler son ekrana kadar bellekte kalır. Daire animasyonu için cihazda tutulan geçici örnek oturum kapanırken temizlenir.

### AdSERP ile karşılaştırılabilir bölüm

Enes’in ayrı araştırma dalındaki kinematics-2500ms-v1, fare basışından önceki 2.500 ms'yi kullanıyor. T2, T7 ve T8'de yalnız uygun fare seçimleri için sekiz ölçü cihazda hesaplanacak. Yaklaşma örnekleri en fazla o pencere boyunca bellekte kalır. Başka görevin veya onam ekranının verisi pencereye taşınmaz. Her özellik için geçerli pencere sayısı ve görev ortalaması tutulur.

| Özellik | Anlam |
|---|---|
| window_move_density, approach_density_1s | Son 2,5 ve 1 saniyedeki hareket sayısının logaritmik dönüşümleri |
| path_efficiency, speed_cv | Doğrudan uzaklık / yol ve hızın standart sapması / ortalama hız |
| deceleration_ratio, angle_entropy | Son 200 ms hızının hız dağılımının 90. yüzdeliğine oranı ve dönüş açılarının sekiz dilimdeki çeşitliliği |
| dt_cv, click_hold_log_ms | Hareket örnekleri arası sürenin değişkenliği ve basılı tutma süresinin logaritmik dönüşümü |

Dokunma öncesi imleç izi bulunmaması normaldir. Bu sekizli uygun fare seçimlerinde hesaplanır. T2'nin hızlı ardışık seçimlerinde önceki hedefin etkisi olabilir. T7 doğal seçim karşılaştırması için birincil, T2 ve T8 keşifseldir. [Mevcut 100 ms özetleri](../study-measurement-v2.md) sekiz özelliği birebir yeniden üretmeye yetmeyebilir. Eşlik iddiası ayrı daldaki tanımlarla sentetik doğrulama gerektirir. İzinli T2 fare dizilerinde kayıt penceresinin elverdiği ölçüler yeniden hesaplanabilir. T7 ve T8'de daha sonra analiz edilebilecek alanlar kaydedilmiş özetlerle sınırlıdır.

## 4. Gönderim ve hata halleri

1. Araştırma yetkisi, sürümü ve kapsamı doğrulanmadan davranış gönderimi yapılamaz. Ham kayıt için ek rıza ilgili görevden önce geçerli olmalıdır. Ham kayıt veya araştırma tercihi sonradan açılırsa önceki oyunlara uygulanmaz.
2. Onamdan sonra, ilk görevden önce yalnız kullanıcıya gösterilen rastgele bir çekilme kodu hazırlanır. Kod URL, günlük, rapor veya analiz dosyasına yazılmaz. Sunucuda doğrulama karşılığı ayrı tutulur. Kullanıcı cihazında otomatik kalıcı saklama yok.
3. Çıkıştan önce kişi özetleri, varsa ham kayıt içeren görevleri ve seçtiği amaçları görür. Ham seçimini kapatırsa diziler cihazdan silinir ve yalnız temel özetleri gönderebilir. “Göndermeden bitir” hem özetleri hem ham dizileri siler. Onam kaydı ayrı takvime tabidir. Gönderim, kişinin “Araştırma verimi gönder” eylemiyle başlar.
4. Gönderim tek işlem olarak doğrulanır. Bilinmeyen alan, geçersiz aralık, eski sürüm, izinsiz ham dizi veya geri alınmış izin varsa paket reddedilir. Aynı gönderim tekrarı çift oturum üretmez. İzin iptaliyle yarışan yazma iptal edilen kapsama ait yeni kayıt oluşturamaz.
5. Sunucu teyidi kaybolursa durum sorgulanır. Kod yalnız durum, tercih daraltma ve çekilme için kullanılır. Ham sonuçlara erişim sağlamaz. Silme teyidi gelmeden “silindi” gösterilmez. Kodu bulunmayan kişi için resmî başvuru kanalı açık kalır.

## 5. İlk teknik kabul tablosu

| Sentetik sınama | Geçme koşulu |
|---|---|
| Demo, red, alıştırma, geri tuşu, ortak ekran | Ağ ve yerel depoda araştırma kaydı yok. Önceki sonuç görünmüyor. |
| Her görevin düzgün, hatalı, atlanmış ve yetersiz örneği | Sekiz görevin her birinde dört durum. 32 kontrolün tamamında beklenen değer veya eksiklik nedeni doğrulanır. |
| Sabit izler | T1 erken basış sayılır. T2 merkez hatası 0. T3 yarım daire kapanmış sayılmaz. T4 düz yol 1. T5 75 yerine 78 için hata 3. T6 5 s yetersiz. T7 gidiş dönüş 2. T8 geri alınan adım ayrı sayılır. |
| Erişilebilirlik ve donanım | Fare, gerçek Android ve iPhone, klavye, kalem, karışık giriş, yakınlaştırma, ekran dönüşü ve hareket azaltma ayrı kontrol edilir. Emülasyon ayrıca etiketlenir. |
| İzinler | Araştırma reddi, pilotta özet yolu ve asıl çalışmada üç ek tercihin sekiz birleşimi sınanır. Ham izin kapalıyken hareket dizisi birikmez. Model girdisine ham türev girmesi iki geçerli ek izin gerektirir. Açık paket yalnız temel özetlerden üretilir. |
| Ham örnek | T2'de en çok altı seçim penceresi, T3'te tek çizgi, T4'te en çok iki sürükleme ve T6'nın 8 saniyesi kontrol edilir. Kesinti, saat ve konum dönüşümü sentetik örneklerle doğrulanır. |
| Paket ve silme | Gönderim öncesi ham izni kapatma, çift gönderim, kesinti, geç paket, ham izin iptali, tam çekilme, ham türev ve model karantinası, yedekten dönüş ve dışa aktarım denetlenir. |
| Yayın | Küçük grup, benzersiz uç değer, örtüşen tablolar ve sürümlerden fark alma testleri yayını gerektiğinde durdurur. |

Bu kontroller planlandı. Henüz hiçbiri bu modülde çalıştırılmadı.
