# Enes · Model ve AI ajanı

**Enes, model geliştirme ve model deneyleri senin sorumluluğunda.** Can Batu uygulamayı, scripted botları, yerel ölçümü ve teslimi yürütüyor. [Görev kartları](../docs/ekip-gelistirme-plani.md) iş bölümünü, [durum tablosu](../docs/arastirma-durumu.md) açık kabul koşullarını gösteriyor.

## İlk gün

**Önceliğin P05.** Ücretsiz yerel bir dil modeli HumanPass ekranında katalog araması, kurmaca form ve örnek oy için her adımı kendisi seçsin. Can’ın [20 scripted ziyareti](../docs/deney-sonuclari.md) ayrı bir ölçümdür. Ajan sonuçlarını bu sayılara ekleme. Yerel çalışma için API anahtarı gerekmiyor.

**P10, P12 ve P19 yalnız sentetik testler.** İnsan verisi toplanmayacak. İnsan–bot sınıflandırıcısı eğitme, gerçek eşik seçme veya kör test açma. Modelin tarayıcıyı yönetmesi ile uygulamanın risk skoru üretmesi iki ayrı iştir.

## Kurulum ve ilk koşu

1. **Doğru sürümü kontrol et.** Mevcut klonda önce `git status --short --branch` çalıştır. Yerel değişiklik yoksa `git switch main` ve `git pull --ff-only origin main` ile güncelle. Geliştirme için kendi dalını aç. Proje kökünde `research/runners/agent.ts`, `research/automation.ts` ve bu rehber bulunmalı. Git kullanıyorsan `git status --short --branch` ve `git log -1 --oneline` ile kaynak sürümünü doğrula. ZIP’te sürüm `SOURCE_REVISION` dosyasında. Commit’leri kendi Git kimliğinle oluştur.
2. **Temeli doğrula.** Proje kökünde Node 22.20.0, npm 11.11.0 ve Python 3.12 kullan. İlk kurulumda ağ gerekir.

```sh
npm ci
npx playwright install chromium
python3.12 -m venv data/.venv
source data/.venv/bin/activate
python -m pip install -r research/requirements.txt
npm run test:ml
HUMANPASS_CHECK_PYTHON=1 npm test -- tests/study/runners.test.ts tests/study/score.test.ts
```

3. **Yerel laboratuvarı aç.** İlk terminalde `npm run lab` çalıştır. [Laboratuvar](http://127.0.0.1:3115/research) açıldıktan sonra ikinci terminalde `npm run study:run -- semantic 11` ile aynı arayüzü kontrol et. Bu koşu scripted bot olarak kalır.
4. **Gerçek ajanı dene.** [Ajan adaptörü](runners/agent.ts) yalnız yerel Ollama servisinin `127.0.0.1:11434/api/generate` adresini kullanıyor. Ücretsiz, cihazda kurulu ve çevrimdışı çalıştığı doğrulanmış bir model seç. Bulut yönlendirmesi veya ücretli servis kullanma. Aşağıdaki örnekte model adını kendi kurulumundaki tam adla değiştir. MLX ağırlıkları bu adaptörle doğrudan çalışmaz.

```sh
HUMANPASS_LOCAL_INFERENCE=free-offline HUMANPASS_LOCAL_MODEL='yerel-model-adi' npm run study:run -- agent 11
```

5. **Sonucu kaydet.** Aynı seed ile tekrarla. Her denemede `data/runs/` altındaki özel günlükten model, sağlayıcı, prompt ve controller özeti, adımlar, token sayıları, süre, hata ve maliyeti kontrol et. En fazla 30 adım, 180 saniye, tek eşzamanlı koşu ve 0 USD. Model erişimi yoksa `not_run`, çalıştıysa gerçek durumu yaz. Başarısız denemeyi sakla. Eylemleri modele seçtir. Eksik kararı hazır bir script ile tamamlama.

## Can Batu’ya teslim

İlk deneme ve aynı seed ile tekrar için birer satır doldur. Model çalışmadıysa nedeni belirt ve bilinmeyen alanlara `ölçülmedi` yaz. Gerçek hata veya süre aşımını `not_run` olarak değiştirme.

| Kod sürümü | Yerel model ve sürüm | Seed | Durum | Doğrulanan model çağrıları | Süre (ms) | Giriş ve çıkış tokenları | Maliyet (USD) | Hata veya sınırlılık |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| … | … | … | … | … | … | … | … | … |

`completed` için üç görevin tamamlandığını ve adımlarda model kullanım kayıtlarının bulunduğunu denetle. Sadece ağırlık dosyasının bulunması ajan kanıtı sağlamaz. Scripted kontrolü ve sentetik testleri ayrı belirt. Can’a yalnız özet gönder. Çerez, oturum kimliği, grant, model dosyası ve ham günlük paylaşma.

## Sonraki işler

- P07B ve P08C için gerçek yerel ajan denemelerinin eksiklerini, hata ve kullanım sayılarını raporla. Geçerli bir çalıştırmada her eylemin model tarafından seçildiğini doğrula. Bir ajanı farklı tohumlarla çalıştırmak yeni bağımsız model aileleri oluşturmaz.
- P10, P12 ve P19 için grup ayrımı, eğitim ve eşik seçimi yalnız sentetik test kapsamındadır. İnsan sınıfı yok. Scripted kayıtlarını insan yerine koyma, P13 için öğrenilmiş politika yayımlama.
- P24 ve P26 için ajan ortamını ve sınırlılıkları yaz. Can’ın [ölçümündeki](../docs/study-methods.md) koşullardan farklılıkları belirt. Model gecikmesi, tarayıcı veya araç farkları açıklanmadan performans karşılaştırması yapma.

[Protokol](../docs/study-protocol.md) ve [güncel plan](../docs/ekip-gelistirme-plani.md) geçerli. İnsan pilotu, eğitim ve kör test bu teslimde yok.
