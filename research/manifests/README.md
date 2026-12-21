# Yerel veri ve kabul işlemleri

[Enes’in model rehberi](../README.md) ilk kurulumu ve geliştirme görevlerini açıklar. Can Batu gerçek kayıtları, özel ayırma işlemini ve kör veri arşivini yönetir. Aşağıdaki özel yollar örnektir. Gerçek kayıtları paylaşma. Model geliştiricisine yalnız development klasörünü ver. Kör klasör ve ilk SQLite kopyası ayrı kullanıcı veya makinede kalmalı. Dizinlerin ayrı olması aynı işletim sistemi hesabında bağımsız körlük sağlamaz.

## Prova

Repo kökünde Python 3.12 ve ayrı ortam kullan. `npm run test:ml` yalnız geçici sentetik örneklerle çalışır.

```sh
python3.12 -m venv data/.venv
source data/.venv/bin/activate
python -m pip install -r research/requirements.txt
npm run test:ml
```

Prova sunucusunda en az bir ziyaret başlattıktan sonra aşağıdaki komut kayıtları tek okuma transaction'ında denetler. Çıktı adındaki SHA-256 dosya içeriğine aittir. Aynı isimli dosya varsa üzerine yazılmaz.

```sh
HUMANPASS_STUDY_DB=data/rehearsal.sqlite npm run -s study:snapshot
```

## Özel veri sorumlusunun akışı

Yazılı onaydan önce aşağıdaki gerçek aşamaları çalıştırma. Kurumun onaylı metni, sorumlu ve kesin silme tarihleri katılımcıya ayrıca verilmelidir. Yerel prova arayüzü tek başına insan daveti için hazır değildir.

- Her aşamada yeni bir dosya seç. Sunucuda `HUMANPASS_STUDY_DB`, `HUMANPASS_STUDY_PHASE` (pilot, main veya holdout), `HUMANPASS_PROTOCOL_RECORD` (özel onay kaydı referansı) ve gerekirse `HUMANPASS_RISK_POLICY` tanımla. `npm run dev -- --hostname 127.0.0.1 -p 3115` ile yalnız laboratuvarı aç. `npm run lab` her zaman rehearsal verisi üretir. Aşama değiştirerek bir prova dosyası ana veriye dönüştürülemez. Onay referansının doğruluğu insan sorumluluğundadır.
- Aynı aşama değeriyle `npm run study:run -- keyboard 11` gibi tekil koşular yap. Tüm kökenlerde tarayıcı koşullarını eşleştir. Gerekirse `HUMANPASS_HEADED=1` kullan. Hataları ve eksik koşuları da özel envanterde tut. UUID ile adlandırılan JSON günlüklerinde adım, seed, sürüm ve controller özeti bulunur.
- AI kolu ancak çevrimdışı ve ücretsiz yerel model doğrulandığında `HUMANPASS_LOCAL_INFERENCE=free-offline` ve `HUMANPASS_LOCAL_MODEL` ile `npm run study:run -- agent 11` kullanır. Yerel Ollama arabirimi 127.0.0.1:11434 ile sınırlı. Ücretli sağlayıcı desteklenmiyor. Çalıştırma tekil, en fazla 30 adım ve 180 saniyedir. Her gerçek karar için giriş/çıkış tokenları ve sıfır maliyet aranır. Erişim yoksa not_run kalır. Aynı modelin küçük prompt varyantlarını bağımsız grup sayma.
- Her aşamanın SQLite dosyasıyla `npm run -s study:snapshot` çalıştır. Ham çerez, nonce, grant, kullanıcı metni veya anahtar ekleme. Oturum bağını çevrimdışı doğrula. Özel links JSON dizisinde her ziyaret için `session`, `origin`, `phase`, `verified`, `evidenceRef` gerekir. İnsan satırına `participantCode`, `visitDay` (1 veya 2) ve `consentActive` ekle. Otomasyon satırına `controllerGroupId`, ajan için ayrıca `model`, `provider`, `decisionCalls` ve `costUSD` ekle. Kör otomasyon satırının kaynağı holdout, deney bölümü `phase=main` olur. Karma ve doğrulanamayan kayıtlar unknown kalır. Kanıtı incelemeden verified işaretleme.
- Geri çekmede özel JSON ile `npm run study:withdraw < data/withdraw.json` çalıştır. Girdi aynı katılımcının `participantCode` değeri ve [CSV örneğindeki](../participant-template.csv) alanları taşıyan `humanManifest` dizisidir. İzin alanı JSON boolean, gün sayıdır. Bu işlem yalnız belirtilen SQLite dosyasındaki listelenmiş ziyaretleri ve bağlı kayıtları siler. Türev ve yedekleri [veri politikasına](../../docs/study-data-policy.md) göre ayrıca kaldır. Başka katılımcının kodunu veya ziyaretini listeye katma.

## G1 ve G2

```sh
python research/prepare.py qc data/pilot.json data/pilot-links.json
python research/collection.py data/main.json data/main-links.json data/opt-in.json
python research/prepare.py split data/main.json data/main-links.json data/groups.json data/pilot-people.json data/g1.json data/v1 data/opt-in.json
python research/train.py data/v1/development data/g2.json
```

1. Özel opt-in dizisi boş olabilir. Katılmışsa her satır yalnız session, optIn, browser (chromium, firefox, webkit, other) ve interaction (keyboard, pointer, touch, mixed) içerir. Bunlar eğitim girdisi olmaz. Son argüman isteğe bağlıdır. Sadece açıkça izin veren kör insan grubunun satırları özel quality.json dosyasında kilitlenir. Finalde tarayıcı ve etkileşim türü ayrı incelenir. Küçük hücreleri paylaşma.
2. G1 belgesinde quality alanına QC çıktısı, record alanına inceleme referansı yazılır. G1, restart, replay ve withdrawal ancak gerçekten doğrulandıysa true olur. source değeri observed olmalıdır. Eksik kökenleri, maliyeti ve başarısızlıkları incele. QC kararı tek başına araştırmayı açmaz.
3. groups dosyası tekil group ve origin çiftlerinden oluşan dizi, pilot-people bir kod dizisidir. Teste ayrılacak screen-state ve goal-stack ailelerini en başta kaydet. Tüm controller ailelerini ve varsa ajan gruplarını kayıtlar toplanmadan önce belirle. `research/dataset.py` içindeki assign fonksiyonuyla görev dağılımını önceden üret. Test otomasyonlarını G3'ten önce çalıştırma. Pilot katılımcısını ana gruba ekleme.
4. Split çıktısının özetini inceleyip özel onayda G2 alanına yaz. record zorunludur. Eğitim yalnız train ve validation dosyalarını okur. Çıktı validation-results.json ve onun özetidir. Her karşılaştırmada 0,01 ile 0,99 arasındaki 99 eşik için iki sınıfın alarm sayısı ve kararsızlık bandı dışındaki görev sayısı vardır. Eksik kanıt bu taramaya girmez. Kapsama tüm beklenen görevlerle ayrıca verilir. Controller özeti tek ailede dağılım tahmini vermez. Bir aileyle tüm ajanlara genelleme yapma.

## G3 ve final

Özel G3 belgesinde G3 alanına validation çıktısı özetini, selected alanına yalnız rules-v1-fused veya logistic-fused, record alanına gerekçeli inceleme referansını yaz. Kilitleme öncesinde sürüm, eşikler, tekrar üretim ve iki makine provasını kontrol et. Sonradan değişen seçim farklı deneydir.

Sunucuyu ayrı holdout dosyasıyla, `HUMANPASS_BLIND=1` ve tam kilitli politika metniyle başlat. Politika metnini üretmek için repo kökünde aşağıdaki komut kullanılabilir.

```sh
export HUMANPASS_RISK_POLICY="$(python -c 'import json; v=json.load(open("data/v1/development/validation-results.json")); a=json.load(open("data/g3.json")); print(json.dumps(v["comparisons"][a["selected"]]["policy"],sort_keys=True))')"
```

```sh
python research/holdout.py data/v1 data/g3.json screen-state 11
python research/holdout.py data/v1 data/g3.json goal-stack 11
python research/evaluate.py data/v1 data/g3.json data/log.json data/holdout.json data/holdout-links.json
```

Koşular tekil örneklerdir. Kör log dizisine tüm koşu günlüklerini bir kez ekle. Atlanan, süre aşımına uğrayan ve başarısız koşuları mutabakata kat. Ayrılan ajan erişilemiyorsa kayıtlı model adıyla, yerel çıkarım izni kapalıyken aynı koşucudan not_run günlüğü oluştur. Ajan kolu hiç kaydedilmediyse bu adımı atla. Başarısız veya zaman aşımına uğramış ziyaretin özel bağını origin=unknown ile sakla. Etiketi belirsiz kayıtlar sınıflandırma metriklerine katılmaz. Denenen tüm koşuların süreleri ve maliyetleri, oturumsuz hatalar ve doğrulanmamış ziyaretler ayrıca raporlanır. no_verified_visits deneme yapıldığı halde doğrulanmış ziyaret bulunmadığını gösterir. Değerlendirme girdileri sabitken aynı komut aynı final.json özetini vermeli. Çalışma kaydı değiştiyse yeni sürüm aç. Teste göre ayar yapma.
