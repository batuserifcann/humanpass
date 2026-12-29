# HumanPass • Ham hareket kayıt protokolü

**Sürüm 0.2 · Asıl araştırma eki · Katılımcı kullanımına kapalı.** Ham hareket kaydı [ziyaretçi planına](README.md), [ölçüm sözlüğüne](olcum.md) ve [KVKK metinlerine](kvkk.md) işlendi. Demo ve özet pilotu cihaz dışına hareket dizisi göndermez.

## Araştırma gerekçesi

Belirli bir görevin hareket dizisinden hesaplanan hız, yavaşlama, duraklama ve yön düzeltme ölçülerinin, görev ve giriş yöntemi değiştiğinde kontrollü otomasyon örnekleriyle karşılaştırmayı nasıl etkilediğini incelemek. Örneğin hedefe basmadan önceki son 100, 200 ve 400 ms'de yavaşlamayı karşılaştırmak için tek bir hız ortalaması yetersizdir. Aynı kayıt üzerinde farklı zaman pencerelerini deneyebilmek aynı kişiden görevi tekrarlamasını isteme ihtiyacını azaltır.

Önce sentetik kayıtlarla özetlerin hangi sorularda yetersiz kaldığını göster. Mevcut ölçüler yeterliyse veya aynı soru daha kısa izlerle yanıtlanabiliyorsa uzun kaydı alma. Yeni bir ölçü önerildiğinde amaç, gerekli alan, süre, beklenen çıktı ve izin kapsamını yazılı kontrol et. Kişi tanıma, oturumlar arasında kişi eşleştirme, sağlık çıkarımı ve başka ürün geliştirme bu önerinin dışında.

## En az hangi kayıt işe yarar?

| [Görev](olcum.md) | Saklanabilecek bölüm | Örnek sonraki ölçü |
|---|---|---|
| T2 Hedef avı | Altı hedefin her birinde ilk geçerli seçimin basma anından önce en çok 2,5 saniye, hedefin görünmesinden itibaren. İlgili basma ile bırakma olayları dahil. Dokunmada yalnız ilgili temas. | Hedefe yaklaşma eğrisi, son düzeltme süresi |
| T3 Halkayı tamamla | Belirli kalıbı izleyen tek çizginin ilk temas ile bırakma arası, en çok 15 saniye | Eğrilik, açısal hız, çizgi boyunca duraklama |
| T4 Parçayı yerleştir | İki parçanın ilk sürükleme denemeleri, her biri en çok 8 saniye | Tutarken yön değişimi, bırakma öncesi yavaşlama |
| T6 Yıldızı takip et | Yalnız 8 saniyelik tanımlı rota boyunca geçerli hareket parçaları | Hedefi izleme gecikmesi ve düzeltme süresi |

T1, T5, T7 ve T8 araştırma paketine yalnız özet verir. Süre sınırı oyunu kesmez. Kesilen bölüm işaretlenir. Sayfa arka plana geçince, görev alanı terk edilince, boyut değişince veya temas iptal edilince parça kapanır. Görev dışı boşluklar ve ayrı temaslar birleştirilmez. Giriş yöntemi değişirse parça kesilir. Klavye alternatifi, karma kullanımda güvenilir biçimde ayrıştırılamayan hareket ve yetersiz örnek için ham dizi yerine eksiklik nedeni tutulur.

**Her parça için** rastgele oturum bağı, görev ve düzen sürümü, giriş türü, parça numarası, hedef geometrisi veya sürümlü rota referansı ve kesinti bilgisi saklanır. Hareketli hedef için rota başlangıcının parça saatiyle ilişkisi de tutulur. **Her olay için** sıra, parça başlangıcından itibaren monoton milisaniye, olay türü ve görev alanına göre iki koordinat gerekir. Koordinat kökeni görev alanının sol üst köşesidir. İki eksen ile hedef ölçüleri aynı alan köşegenine bölünür. Böylece açı ve oranlar korunur. Kayıt, tarayıcının sunduğu olaylardan oluşur. Tam ekran pikseli ve gerçek dünya saati araştırma dizisine girmez. Hareket tekrar çizilebildiği için kayıt kişisel veri koruması altında kalır.

**Kayda girmez** izin sayfası, serbest yazı ve imza, tuşlar, başka sayfalar, ekran görüntüsü, basınç, cihaz parmak izi, reklam kimliği ve IP. Ağ günlükleri ayrı incelenir. Ham seçimi kapalıyken araştırma için saklanacak olay dizisi oluşturulmaz. Cihazda hesaplanan oyun sonucu ve geçici animasyon ayrı kalır.

## İzinlerin kapsamı

[KVKK metinleri ve gönüllü onam](kvkk.md) katılımcıya sunulacak sürümdür. Temel özet rızası araştırma için gerekir. Ham kayıt tercihi asıl çalışmada isteğe bağlıdır. Ham diziden türetilen ölçülerin modelde kullanılması için hem ham kayıt hem model izni geçerli olmalıdır. Modelin girdisi hesaplanan sayısal ölçülerdir. Açık veri için temel özetler ve ayrı yayın hazırlığı rızası kullanılır.

## İşletim ve geri çekme

- Ham veriyi almak için araştırma ve ham kayıt seçimleri görevden önce mevcut olmalı. Sonradan izin vermek geçmiş oyunları kapsamaz. Gönderimden önce ham izni kaldırılırsa geçici dizi silinir, sadece temel özet gönderilebilir.
- Önerilen saklama üst sınırı gönderimden itibaren 90 gün veya çalışmanın kesin imha tarihi, hangisi erkense. Bu süre çalışma kopyalarına, yedeklere, oturuma bağlanabilen ham türevlere ve bu türevlerle eğitilmiş deneysel model dosyalarına da uygulanır. Onay sürecinde Enes'in ölçüm takvimi bu süreye göre planlanır.
- Ham veriler, izin belgeleri ve türetilmiş ölçüler ayrı erişimlerle korunur. Kurumca yetkilendirilirse Enes hesaplamayı kapalı ve şifreli ortamda yapar. Erişimler kaydedilir. Kişisel bilgisayara kopyalama, Git, dış yapay zekâ hizmeti ve herkese açık depo kullanılmaz.
- Her türevi kaynak kaydı ve hesaplama sürümüyle ilişkilendir. Ham izin geri alındığında yeni kullanımı durdur, ham diziyi ve sadece ondan türeyen bağlantılı verileri imha sürecine al. Etkilenen model çalışmalarını durdur ve gerekiyorsa kalan izinli verilerle yenile. Temel özet izni sürüyorsa bağımsız hesaplanan temel özet korunabilir. Araştırmadan tam çekilmede tüm bağımlı işlemleri değerlendir. Başka yasal saklama yükümlülüklerini ayrıca belgele.

## Kurum incelemesi

[Sekretarya yazısı ve başvuru dosyası](arastirma.md) dört görevin ham kayıt kapsamını içerir. Veri sorumlusu işlemenin hukuki sebebini, ölçülülüğünü, olası biyometrik niteliğini, aktarımı ve hak başvuru yolunu değerlendirir. Daha önce onaylanmış ölçme aracı veya uygulama değişirse kurul yönergesine göre yeniden onay alınır.

[6698 sayılı Kanun, md. 3–7, 9–12 ve 28](https://www.mevzuat.gov.tr/mevzuatmetin/1.5.6698.pdf) · [KVKK biyometrik veri rehberi](https://www.kvkk.gov.tr/SharedFolderServer/CMSFiles/bd06f5f4-e8cc-487e-abe1-d32dc18e2d7e.pdf) · [İzmir Bakırçay Üniversitesi etik kurul yönergesi md. 8–9](https://ada.bakircay.edu.tr/Yuklenenler/Sosyal_Be%C5%9Feri_Fen_ve_M%C3%BChendisl.pdf)
