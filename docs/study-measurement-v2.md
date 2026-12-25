# HumanPass V2 · Yerel davranış ölçümü

Bu çalışma, kurmaca girdilerle üretilen tarayıcı olaylarının ne kadar doğru kaydedildiğini sınar. İnsan katılımcı, model eğitimi ve kör test kapsam dışıdır. Sonuçlar insan tanıma başarısı veya gerçek telefon performansı göstermez.

## Deney düzeni

Dört otomasyon tarifi, 11, 29, 47, 83 ve 101 tohumlarıyla sırayla çalışır. Masaüstünde 20 ziyaret ve 60 görev planlanır. Başarısız ziyaretler sayılır. Ek altı senaryo ayrı değerlendirilir. İkisi masaüstünde, dördü Pixel 5 emülasyonunda çalışır. Her biri ilk görevi bitirir ve ikinci görev açıldığında ilk kararın kaydedildiğini denetler. Test adresi yalnız `127.0.0.1:3117` olur. Mevcut 3115 demosu kullanılmaz.

## Kayıt sınırları

V2 yalnız açıkça etkinleştirilen yerel provada çalışır. İzin ve görev başlangıcından önce ölçüm yapılmaz. Durdurma yeni kayıtları keser. Geri çekme, ziyaretle ilişkili aralık ve görev kayıtlarını siler. Tuş değeri, metin, ham koordinat, form içeriği veya cihaz kimliği ölçüme girmez.

Tarayıcı, görev başlangıcından itibaren 100 ms aralıklarla hareketi ve kaydırmayı özetler. Boş aralıklar gönderilmez. Son bölümün gerçek süresi korunur. Tuş ve temas gibi ayrık olaylar sıralı işaretlerle temsil edilir. Görev sonundaki V1 olay paketlerinin ardından, değerlendirmeden önce, işlem başına bir V2 paketi gönderilir. Her paketin üst sınırı 64 KiB, ziyaretin toplam sınırları 1 MiB ve 512 sunucu gözlemidir.

Sunucu V2 sıra numarasını kendisi verir, görev özetini hesaplar ve ilk karar anında kabul edilen son ölçümü sabitler. V2 isteği V1’in süre, istek, tekrar ve hata girdilerine eklenmez. Tekrar gönderilen karar isteği bu sınırı ilerletmez. Geç gelen kayıtlar kararın parçası olamaz. Oy için işleme bağlı tek kullanımlık yetki kuralları geçerlidir.

## Ölçüm ve kabul örnekleri

| Özellik | Ölçüm | Sabit girdiyle kontrol |
|---|---|---|
| Hareket | Yol, görünür alanın köşegenine bölünür. Basılı hareket ayrıca sayılır. | 800 × 600 alanda 250 piksel yol 0,25 köşegen eder. Geri dönüş toplam yolu silmez. |
| Yön | Ardışık hareket vektörleri en az 90° açı yaptığında dönüş sayılır. | Dik dönüş bir kez sayılır. İki ayrı temas birbirine bağlanmaz. |
| Hız ve ivme | Görev hızının birimi köşegen/s, ardışık dolu aralıkların hız farkının merkezler arası süreye oranı köşegen/s² olur. | Sabit hızda ivme sıfırdır. Tek aralıktan ivme türetilmez. |
| Kaydırma | Net değişim ve toplam yol görünür alan yüksekliği cinsindendir. | Yarım ekran aşağı ve yukarı hareketin neti sıfır, toplam yolu bir ekrandır. |
| Tuş ritmi | Ardışık basışlar arasındaki süre ms cinsindendir. | Tek basışta aralık yoktur. 120 ms arayla iki basış bir aralık üretir. |
| Temas ve eylem | Basma ve bırakma arasındaki süre, iptal ve hedef seçimi ayrı tutulur. | Tek dokunuşla tetiklenen seçim bir kez sayılır. |
| Karma kullanım | Bilinen giriş yöntemi değişiklikleri sırayla kaydedilir. | Fare, klavye ve tekrar fare iki geçiş verir. |
| Odak ve tepki | Görev başlangıç işaretinden ilk etkileşime kadar süre, görünmezlik ve odak kaybı ms cinsindendir. | Gizlenme ve odak kaybı ayrı ölçülür. Başlangıç işareti yoksa tepki üretilmez. |

Sabit zamanlı testler tam milisaniye eşitliği ve kesirli ölçümler için en fazla 0,000001 mutlak fark kullanır. Tarayıcıda olay sırası, sayısı ve hareketin yönü kontrol edilir. İki koşunun süreleri eşit olmak zorunda değildir. Aynı kayıt aynı sürümde yeniden okunduğunda özetler eşleşmelidir.

Fare, dokunma, kalem ve klavye ayrı işaretlenir. Birden fazla eşzamanlı temas olduğunda yalnız birincil işaretçi izlenir. Tarayıcının giriş yöntemi hakkında bilgi vermediği durumlarda kaynak bilinmiyor olarak kaydedilir. Tuş tekrarı yeni bir basış sayılmaz. Kalem bu sürümde sentetik olaylarla sınanır.

Kullanılmayan bir yöntem, bilinmeyen kaynak, yetersiz örnek ve kayıp kayıt birbirinden ayrılır. Hiçbiri tek başına risk göstergesi değildir. Zorunlu bir test başarısızsa veya çalıştırılamadıysa aşama açık kalır.

## Yerel doğrulama

Node 22.20.0 kullanılan proje kökünde aşağıdaki komutları sırayla çalıştır. Üretim derlemesinin kaynaklarla aynı olması için her uygulama değişikliğinden sonra yeniden derle.

```sh
npm run lint
npm run typecheck
npm test -- --maxWorkers=2
npm run build
HUMANPASS_LAB_PRODUCTION=1 npm run test:lab
npm run measure:behavior
npm run test:measurements
```

Son komut, her denemeye ayrı bir dizin ve SQLite dosyası açar. Çıktının son satırındaki koşu kodunu aşağıda KOSU değişkenine yaz.

```sh
KOSU="koşu-kodu"
npm run report:measurements -- "$KOSU"
npm run report:measurements -- "$KOSU"
```

İlk rapor her ziyaretin kararlarını ve ölçüm özetlerini yeniden hesaplar. İkinci çalıştırma kayıtlı raporu değiştirmeden karşılaştırır. Kaynakların özeti, deney sırası veya kayıtlar uyuşmazsa komut hata verir. Eksik ziyaret, tamamlanmamış görev ve hatalı ölçüm varsa başarılı sonuç kabul edilmez. Özel kayıtlar ve ziyaret kodları `data/measurements/` altında kalır. Bu dizini paylaşma ve Git'e ekleme.

`measure:behavior` yalnız sentetik bir örnekte V1 özetine V2 paketini ayrıştırma, doğrulama ve özetleme işlerini eklemenin işlemci süresini yaklaşık olarak ölçer. İlk 20 tekrar ısınma içindir. Sonraki 100 çiftin çalışma sırası dönüşümlüdür. Tarayıcı raporundaki süreler ise yerel HTTP isteğinin başından yanıtın alınmasına kadar geçen süredir. İkisi farklı büyüklükleri ölçer.

Yöntem sayıları, art arda aynı yöntemle yapılan işlemler birleştirildikten sonra kalan kullanım bölümlerini gösterir. Örneğin fare, klavye, fare sırası iki fare bölümü ve bir klavye bölümü verir. Bağlantı kopukluğu veya bilinmeyen kaynak üzerinden geçiş varsayılmaz. Bir görevin tuş veya temas ölçümü bulunmaması tek başına hata değildir.

## 23 Aralık 2026 · Yerel doğrulama

Bu koşu, `35962c4` üzerine eklenen yerel değişikliklerle yapıldı. Koşu planı ve denetimin kaynak özeti aynıydı (`2c1adad4e1336a2cffbbb2ee78a469e682cb75ddd43f9e36b96f2a0627ca3197`). İkinci okuma aynı raporu üretti. Lint, TypeScript denetimi ve üretim derlemesi geçti. Birim ve API testleri 187/187, üretim derlemesindeki mevcut laboratuvar testleri 18/18, yeni tarayıcı testleri 26/26 geçti.

**Ana seri** · 20 ziyaretin tamamında üçer görev kaydedildi. 60 karar ve 60 V2 ölçümü yeniden hesaplandı. İlk tepki 60 görevde, tuş aralığı 15 görevde ölçüldü. 45 görevde klavye kaynağı bilinmiyordu. Standart tariflerde sürekli hareket, kaydırma, dokunma veya yöntem geçişi oluşmadı. Bu seriden hareket dağılımı çıkarılamaz. V1, 60 kararda ek doğrulama gereksinimi bildirdi. Oy adımında 20 otomasyonun tamamı aritmetik sorusunu yanıtlayıp örnek oyu kaydetti. V2 bu kararlara katılmadı.

**Ek seri** · Altı katalog görevinin altısı da kayıtlı karar sınırıyla eşleşti. Üçünde hareket, ikisinde basılı hareket, ikisinde yön değişimi, ikisinde ivme, ikisinde kaydırma ve üçünde dokunma süresi ölçüldü. Üç karma kullanım senaryosunda toplam yedi yöntem geçişi görüldü. Tek hareket aralığı bulunan bir görevde ivme için örnek yetersizdi. Sayımlar aynı görevi birden fazla özellikte içerebilir.

| Ana seride yerel HTTP süresi | İstek | Ortanca | 95. yüzdelik |
|---|---:|---:|---:|
| V1 olayları | 60 | 8,6 ms | 13,7 ms |
| V2 ölçümleri | 60 | 5,6 ms | 6,3 ms |
| V1 değerlendirmesi | 60 | 4,4 ms | 4,9 ms |

V2 paketlerinin toplamı ana seride 29.282 bayt, ek seride 8.603 bayttı. 203 baytlık tek bir sabit örnekte işlemci süresi farkı ortancada yaklaşık 0,006 ms, 95. yüzdelikte 0,018 ms çıktı. Bu sayılar ağ gecikmesi, gerçek telefon veya yoğun yük altında performans tahmini sağlamaz.

**Ön denemeler** · İlk denemede yanıt gövdesini bekleyen test zaman aşımına uğradı. Bir sonraki zamanlama kontrolünde V2 aktarım süreleri eksikti. İstemci artık yanıtı süre sınırı içinde tüketiyor. İlk 20 ziyaretlik seride altı ek senaryonun beşi karar yazılmadan sonlandı. Yeni denetim o kayıtta yalnız bir ek görevi doğruladı ve eski koşuyu reddetti. Testler artık ikinci görevin açılmasını bekliyor. Sonuçlar yeni ve ayrı bir koşudan alındı.

Bu kontroller yalnız ölçüm altyapısını sınar. Bir sonraki aşamaya geçmeden önce ölçüm kapsamını planla karşılaştırmak gerekir. Gerçek cihaz, insan verisi, model, kör test ve sınıflandırma doğruluğu hakkında sonuç yoktur.

## Ek ölçümlerin tanımı ve kabul örnekleri

Aşağıdaki örnekler sabit zamanlı testler içindir. Zamanlar görev başlangıcına göre milisaniyedir. Olay sayıları ve tam milisaniyeler tam olarak eşleşmelidir. Normalleştirilmiş değerler için mutlak fark en çok 0,000001 olabilir. Gerçek tarayıcıda süre eşitliği yerine sıra, yön ve gözlenen olay sayıları denetlenir.

| Ölçüm ve giriş | Olumlu örnek | Sınır |
|---|---|---|
| Fare veya kalemle sürükleme | Basılı hareket 50 ms'den 120 ms'ye uzanırsa iki aralığın toplamı 70 ms olur. | Aynı anda gelen iki örneğin süre farkı sıfırdır. İki ayrı teması birleştirme. |
| Hareket arası bekleme | 0 ve 300 ms'de başlayan dolu aralıklar arasında 200 ms boşluk vardır. | İlk hareketten önceki ve son hareketten sonraki zaman bekleme sayılmaz. |
| Kaydırma yönü ve süre | 20 ve 60 ms'de eşit ters yönlü iki hareket bir dönüş ve 40 ms süre verir. | Tek olaydan ritim çıkarma. Aynı yönü iki kez sayma. |
| Kaydırma arası boşluk | Aralarında iki tam boş aralık bulunan kaydırmalarda 200 ms ara vardır. | Sürekli kaydırmada boşluk sıfırdır. |
| Klavye beklemesi | 10, 80 ve 200 ms'deki basışlarda en uzun aralık 120 ms olur. | Tek basıştan bekleme çıkarma. Otomatik tekrarları fiziksel basışa ekleme. |
| Metin girişi | Toplu giriş ve otomatik tekrar farklı olaylardır. | Kaynağı belirtilmeyen girişi fiziksel veya sanal klavye olarak tahmin etme. |
| İlk hedef seçimi | Görevin 230. ms'sindeki ilk etkinleştirme için 230 ms ölçülür. | Yalnız hareket varsa seçim süresi üretme. |
| Odak ve görünürlük | 50–100 ms odak kaybı ve 70–90 ms gizlenme ayrı ayrı 50 ve 20 ms verir. | Aynı sürenin iki kez toplanmasını önle. |
| Görev geçmişi | Üçüncü kararda yalnız ilk iki tamamlanmış görevle karşılaştır. | İlk görevde geçmiş yoktur. Başka ziyaretin işlemlerini kullanma. |

Fiziksel tuş, sanal klavye, otomatik doldurma ve yardımcı teknolojilerin aynı tarayıcı olaylarını üretmesi mümkündür. Bu durumda yalnız gözlenen olay türü bildirilir. Birden fazla karakterin tek seferde gelmesi tek başına otomasyon kanıtı sayılmaz.

## M01–M24 doğrulama dizini

Aşağıdaki kısa dosya adlarında birim testlerinin kökü `tests/study/measurement-`, API testlerinin kökü `tests/api/measurement-` ve tarayıcı testlerinin kökü `tests/e2e/measurement-` şeklindedir. Sayısal doğruluk sabit örneklerle, tarayıcı bağlantısı ise yerel Chromium ile sınanır. Önceki denemelerin süreleri yeni sürümün ölçümlerine katılmaz.

| Kart | Beklenen davranış | Denetim |
|---|---|---|
| M01 | Birimler, sınırlar, veri dışlama | Bu belgedeki iki örnek tablosu ve `study-methods.md` |
| M02 | V1 kararının ve dört girdinin sabit kalması | `baseline`, `lifetime` |
| M03 | Sürüm, izin verilen alanlar ve gerçek sıfır | `contract`, `details` |
| M04 | 100 ms sınırları, ortak saat ve kısa son aralık | `windows`, `lifetime` |
| M05 | Yol, dönüş, hız, ivme, basılı hareket süresi | `motion`, `summary`, `rhythm` |
| M06 | Ters kaydırma, tam yol, süre ve aralar | `scroll`, `rhythm`, `details` |
| M07 | Tuş ritmi, tekrar, toplu giriş ve belirsiz kaynak | `keys`, `collector` |
| M08 | Temas, iptal ve seçim sayısı | `contact`, `mobile` |
| M09 | Odak, tepki ve yöntem geçişleri | `sequence`, `desktop`, `hybrid` |
| M10 | Durum, birim, örnek sayısı ve geçmiş | `details`, `summary`, `research/measurement-audit.ts` |
| M11 | Çift başlatma, durdurma, sayfadan ayrılma | `lifetime`, `keys` |
| M12 | Eski ve yeni SQLite şemaları | API `store`, `regression` |
| M13 | Sıra, tekrar, ziyaret ve paket sınırları | API `regression`, `transport` |
| M14 | İlk kararda donan kanıt ve eşzamanlı tekrar | API `regression` |
| M15 | Kayıp ve zaman aşımında tek V1 gönderimi | `transport`, `paired` |
| M16 | Silme sırasında aktarım, başka ziyaretin korunması, tek oy | API `regression`, `research-lab.spec.ts` ve mevcut işlem testleri |
| M17 | Sürüm, sıra, eksik parça ve özetin yeniden hesabı | API `regression`, `report:measurements` |
| M18 | Ayrı veritabanı ve tek işçi | `playwright.measurement.config.ts`, `scripts/measurement-run.ts` |
| M19 | Masaüstü girişleri ve durdurma | `desktop` |
| M20 | Dokunma, kaydırma, iptal ve karma kullanım | `mobile`, `hybrid` |
| M21 | Dört tarif, beş tohum, üç görev | `matrix`, `report` |
| M22 | Eksik görev paydası, yöntem ve senaryo dökümü | `breakdown`, `report`, `report:measurements` |
| M23 | CPU, tarayıcı ve aktarım maliyeti | `cost`, `measure:behavior`, `measure:paired` |
| M24 | Son kaynak, test sayıları ve sınırlılıklar | Aşağıdaki son koşu kaydı |

Ek denetimde `npm run test:research`, `npm run test:lab` ve `npm run test:e2e:unconfigured` sırayla çalıştırılır. Ardından üretim derlemesi yenilenir. `npm run measure:paired` ayrı bir veritabanında altı çift katalog görevini ve iki ağ hatasını çalıştırır. Bu koşunun kodu, 20 ziyaretlik rapor komutunda kullanılmaz.

Her çiftte aynı yerel sunucuda tarayıcıdaki V2 toplama seçeneği değiştirilir. Başlangıç sırası her çiftte tersine çevrilir. Tarayıcı işlem süresi, denetimli olarak üretilen 80 hareket olayının işlenmesini kapsar. Görev süresi, tarayıcı otomasyonunun beklemelerini de içerir. İlk görevin sonuna kadar ölçülen bu fark tüm ziyaretlere genellenemez. Sunucudaki V2 tabloları iki koşulda da açıktır.

## Son koşu · M23 maliyet karşılaştırması

Chromium 148.0.7778.96 ile altı çiftte her koşulda bir olay paketi ve bir değerlendirme isteği görüldü. V2 açıkken bunlara bir ölçüm paketi eklendi. Aşağıdaki hücrelerde önce ortanca, sonra 95. yüzdelik verilmiştir.

| Ölçüm | Tarayıcı V2 kapalı | Tarayıcı V2 açık |
|---|---:|---:|
| Katalog görevi (ms) | 528,48 / 960,62 | 517,46 / 539,43 |
| 80 sentetik olayın işlenmesi (ms) | 0,90 / 1,25 | 0,85 / 1,08 |
| Olay paketi aktarımı (ms) | 8,85 / 50,75 | 7,80 / 11,03 |
| V2 aktarımı (ms) | İstek yok | 6,25 / 10,95 |
| Değerlendirme isteği (ms) | 7,70 / 98,85 | 5,65 / 8,35 |
| V2 istek gövdesi (bayt) | İstek yok | 1.293 / 1.294,5 |

Her çiftte açık koşuldan kapalı koşul çıkarıldığında görev süresi farkının ortancası −5,09 ms, 95. yüzdeliği +15,63 ms oldu. Altı çift hızlanma sonucu çıkarmaya yetmez. Ayrı işlemci ölçümünde 203 baytlık paketle 100 çiftin ek işlem süresi ortancada 0,010 ms, 95. yüzdelikte 0,026 ms oldu.

Ağ kesintisi ve 1.500 ms zaman aşımı ayrı denendi. Her ikisinde de tek V1 olay paketi ve tek değerlendirme isteği görüldü. SQLite karar sınırında birer kez `network` ve `timeout` kaydedildi. Tarayıcıdan gelen bu etiketler yalnız tanı içindir. Kontrol grubundaki altı kapalı koşulun sıfır sıra numarası beklenen durumdur ve ana seriye eklenmez.

## Son koşu · M24 yerel kabul kaydı

23 Aralık 2026, `can/v2-davranis-olcumu` dalı, `35962c4` tabanı üzerinde yerel değişiklikler. Node 22.20.0 ve npm 11.11.0 kullanıldı. Koşu planı ile yeniden hesaplanan kaynak özeti `05e819b74c8afe0441adae13200d013272298b4ff1fe7af0f812eaccbe3b4959` olarak eşleşti. Bu özet uygulama ve test kaynaklarını kapsar. Önceki 187 testlik kayıt ilk denemeye aittir.

| Denetim | Sonuç |
|---|---|
| Lint, TypeScript, üretim derlemesi ve Git fark kontrolü | Geçti |
| Birim ve API testleri | 33 dosyada 224/224 |
| Geliştirme ortamında araştırma, laboratuvar ve yapılandırmasız çalışma | 1/1, 18/18, 6/6 |
| Üretim derlemesinde mevcut laboratuvar | 18/18 |
| Yeni ölçüm serisi ve altı ek senaryo | 26/26 |
| Eşlenmiş maliyet, zaman aşımı ve bağlantı kaybı | 3/3 |
| Aynı kayıtla bağımsız yeniden okuma | Kaynak ve rapor eşleşti, hata sayısı 0 |

20 ziyaret, 60 karar ve 60 ölçüm doğrulandı. İlk görevler dışındaki 40 kararda önceki görevler bulunuyordu. İlk tepki 60 görevde gözlendi. Tuş ritmi 10 görevde ölçüldü, beşinde örnek yetersizdi ve 45 görevde kaynak bilinmiyordu. Ana seri sürekli hareket ve kaydırma üretmedi. 20 otomasyon da V1 aritmetik sorusunu geçip birer örnek oy kaydetti.

Altı ek senaryonun her biri ayrı işlemle eşleşti. Üç görevde hareket, ikisinde ivme, ikisinde kaydırma, üçünde dokunma süresi ölçüldü. Yedi yöntem geçişi kaydedildi. Tek hareket aralığı içeren görevde ivme hesaplanmadı. Masaüstü odak testi görünmeyen, geçici bir yerel çerçeveye odak aktarır ve tarayıcının ürettiği odak olaylarını kontrol eder. Mobil çalışma Pixel 5 emülasyonuyla, kalem ve sanal klavye sınırları sentetik girdilerle sınırlıdır.

Ana seride 60 V2 gövdesi 29.246 bayt, ek seride altı gövde 10.129 bayttı. Ana seride yerel V2 aktarımı ortancada 5,8 ms, 95. yüzdelikte 8,8 ms sürdü. Değerlendirme için aynı değerler 5,1 ve 7,1 ms oldu.

Eksik kayıt kontrolü için yalıtılmış bir kopyada tek ziyaretin koşu dosyası çıkarıldı. Denetleyici kayıtlı raporu reddetti. Yeniden hesaplanan rapor 20 ziyaret hedefini, 60 beklenen görevi, 19 tamamlanmış ziyareti ve 57 kararı gösterdi. Üç eksik görev kendi senaryo ve görev gruplarına yazıldı. Asıl koşu korundu.

M01–M24 için yerel otomasyon kapsamındaki kabul kontrolleri geçti. İnsan sınıflandırması, gerçek cihaz doğrulaması, risk politikası değişikliği ve yayın kapsam dışındadır.
