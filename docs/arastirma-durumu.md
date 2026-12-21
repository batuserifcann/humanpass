# HumanPass teknik durum ve araştırma kabulü

Başlangıç noktası `main@371a440`. Zaman çizelgesindeki eski tarihler onay sayılmaz. [Enes model ve AI ajanı çalışmalarını](../research/README.md), Can Batu diğer işleri üstlenir. [Görev planı](ekip-gelistirme-plani.md) güncel dağılımı gösterir. Bu not yerel çalışma ile bilimsel kabul arasındaki farkları izler.

| Kart | Teknik çıktı | Açık kabul kanıtı |
| --- | --- | --- |
| P01 | DTO v1 ve üç görev korunuyor | Ortak yorum ve ekip kaydı |
| P02 | GitHub Actions, kilitli kurulum, ardışık E2E ve ayrı ML testi | GitHub’da başarılı ve kasıtlı başarısız koşu |
| P03, P04, P06 | Açık izin, toplama, kalıcı SQLite, geri çekme, [izin taslağı](consent-template.md) | Danışman, kurum, sorumlular, tarihler, gönüllüler |
| P05 | Dört geliştirme tarifi, kontrollü yerel karar döngüsü ve maliyet kesicisi | Gerçek model erişimi ve maliyet günlüğü. AI durumu not_run |
| P07A/B | Sıra ve tekrar denetimi, ret paydası, köken bazlı kalite hesabı | Gerçek pilot, bağımsız tekrar ve G1 |
| P08A–D | Özel manifest, ziyaret/gün ve izinli cihaz sayımı, ayrı kör dizin | Gerçek toplama, ret ve eksik günler, erişim ayrımı |
| P09/P11 | Aynı kesimde çevrimiçi ve çevrimdışı özetler, eksiklik maskeleri | Pilot bulunurluğu ve özellik seçimi |
| P10 | Grup sicili, doğrulanmış bağlar, sabit tohum ve hash denetimi | G2 veri kilidi |
| P12/P13/P19 | Mevcut karar API’si, iki yöntem ve üç sinyal kümesi, eğitim içi grup CV, Python–TS eşliği | Gerçek eğitim, validation, hassasiyet analizi ve eşik kararı |
| P14/P15/P17 | Oya bağlı ek kontrol, deneme sınırı, iptal ve tek kullanım | İnsan yükü ve saha sınırlılıkları |
| P16A/B | Tek ziyaretin filtreli kararları, eksik sinyaller, oy sonucu, panel kısıtları | Ekipçe gerekçe okuma provası |
| P18/P20–22 | Klavye, mobil emülasyon, gecikme, ağ kesintisi, süre, geri çekme, tekrar ve yarış testleri | İkinci makine, manuel erişilebilirlik, CI, main birleşimi ve G3 |
| P23/P24 | Ayrılmış iki planner, kör kayıt kontrolü, tekrar üretim ve grup aralıkları | Görülmemiş ailelerle gerçek koşu, kör insan verisi ve sonuç kilidi |
| P25/P26 | [Yöntem](study-methods.md), [birleşik çalışma raporu](bitirme-raporu.md), [sonuç sınırları](deney-sonuclari.md) | Nicel sonuçlar, kaynak ve akademik biçim incelemesi |
| P27/P28 | [Yerel demo](demo-senaryosu.md), [paket](teslim-manifesti.md) ve [kontrol listesi](teslim-kontrol-listesi.md) | Bağımsız makine, final slaytları, imzalar ve kurum teslim kaydı |

## Araştırma kapıları

- **G1 bekliyor.** Gerçek insan ve scripted pilotunda köken başına geçerli batch ve sıralı ziyaret oranı en az %95, gerekli özellik bulunurluğu en az %90 olmalı. En az üç değişken sinyalin her birinde en az üç sonlu değer ve her iki kaynak temsil edilmeli. Tekrar, yeniden başlatma, silme ve etiket incelemesi ayrıca gerekir.
- **G2 bekliyor.** Pilot dışındaki kişileri, tüm controller ailelerini ve rezervleri deneyden önce kaydet. Özel sunucuda hazırla. Tek bir kişinin, oturumun veya ailenin birden fazla bölüme girmesine izin verme. Test sonuçlarını geliştirme ortamına aktarma.
- **G3 bekliyor.** Gerçek validation, model ve eşik seçimi, politika özeti, özellik sürümü, iki makinede entegrasyon ve yazılı karar olmadan kör testi açma. Sentetik birim testleri bu onayları vermez.

## Sınırlar

Yalnız tek Node sunucusu ve yerel SQLite hedeflenir. Kayıtların doğruluğu işletim sistemi ve gözetmen kontrollerine dayanır. Kullanıcı kendi tarayıcı sinyalini değiştirebilir. Panelde üç karar aynı oturumla sınırlıdır. Aritmetik soru otomasyona dayanıklılık veya kimlik kanıtı sunmaz. Üçüncü sınıf, gerçek web hedefleri, yeni zincir ve ücretli model çalışmaları bu uygulamaya dahil değildir.
