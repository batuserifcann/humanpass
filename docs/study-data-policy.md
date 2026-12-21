# Veri işlemleri ve pilot hazırlığı

Yerel prova insan örneklemine girmez. Yazılı kurum kararı, gözetmen, iletişim, onaylanmış [izin metni](consent-template.md), süreler ve silme sorumlusu kaydedilmeden insan toplama kapalıdır. Eski taslakta ham veri için 14 Ocak 2027, özellikler için 7 Şubat 2027 önerilmişti. Bunlar kesinleşmiş tarihler değildir.

1. Önce sekiz gönüllü için iki ayrı gün planla. G1 geçerse pilot dışından 40 yeni kişi hedefle. Her dilimde 10 kişi, kişi başına iki ayrı günde üçer görev hedeflenir. Klavye ve farklı tarayıcılarla katılım olanağı tanı. Davetleri otomatik gönderme.
2. Kişiye rastgele tek kod ver. Ad ve iletişim eşlemesini ayrı, erişimi sınırlı bir ortamda tut. İki ziyaretin sunucu referansını gözetmen bu koda bağlar. Aynı gün tekrarı ikinci gün değildir. Form alanlarına gerçek bilgi girilmez. Karma kontrolü unknown olarak say.
3. Başarısız ve kısmi başlangıçlar da sayılır. İzin kaydı, gözlem, kod ve gün mutabakatı yap. Tarayıcı ve erişilebilirlik grupları yalnız ayrı izinli kalite tablosunda kalır. Holdout için ayrı SQLite dosyası ve kapalı inceleme kullan. Gerçek veri ve türevlerini Git, CI, yedekleme ve ekran kaydının dışında tut.
4. Geri çekmede yeni kayıtları durdur. Kodun tüm ziyaretlerini özel eşlemede bul. Geçerli oturumu arayüzden, diğerlerini yerel silme aracıyla kaldır. Snapshot, koşu eşlemesi, türetilmiş özellik, split, model, rapor ve yedekleri envanterden bulup imha et. Kalan veriden yeni sürüm üret. Eski kilitler geçersizdir. Kişisel bilgi içermeyen işlem sayısı, tarih ve ikinci kontrolü kaydet. Otomatik silme garantisi verilmez.
