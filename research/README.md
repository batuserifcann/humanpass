# Enes · Model ve AI ajanı

**Enes, model geliştirme ve model deneyleri senin sorumluluğunda.** Can Batu uygulamayı, scripted botları, yerel ölçümü ve teslimi yürütüyor. [Görev kartları](../docs/ekip-gelistirme-plani.md) iş bölümünü, [durum tablosu](../docs/arastirma-durumu.md) açık kabul koşullarını gösteriyor.

## İlk gün · 22 Aralık 2026

İki ayrı model işi var. **P05’te** yerel dil modeli laboratuvarda bir sonraki tarayıcı eylemini seçiyor. **P12’de** scikit-learn modeli davranış sinyallerinden otomasyon riskini hesaplıyor. İlk iş P05 provası. İnsan verisi toplanmayacak. P12 yalnız sentetik yazılım doğrulaması olarak kalıyor.

1. **Doğru sürümü kontrol et.** Proje kökünde `research/runners/agent.ts`, `research/train.py` ve bu rehber bulunmalı. Git kullanıyorsan `git status --short --branch` ve `git log -1 --oneline` ile kaynak sürümünü doğrula. ZIP’te sürüm `SOURCE_REVISION` dosyasında. Commit’leri kendi Git kimliğinle oluştur.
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

**İlk teslimin** Can’a iletilecek kısa bir prova özeti. Kod sürümü, model sürümü, seed, deneme sayısı, doğrulanabilen model çağrıları, sonuç, varsa hata ve maliyet yeterli. Tarayıcı oturumu, kişi kodu, çerez, grant ve ham günlük paylaşma. Bu aşamada model ağırlığı indirilmiş olması tek başına gerçek ajan koşusuna kanıt sağlamaz.

## Sonraki işler

- P07B ve P08C için gerçek yerel ajan denemelerinin eksiklerini, hata ve kullanım sayılarını raporla. Geçerli bir çalıştırmada her eylemin model tarafından seçildiğini doğrula. Bir ajanı farklı tohumlarla çalıştırmak yeni bağımsız model aileleri oluşturmaz.
- P10, P12 ve P19 için grup ayrımı, eğitim ve eşik seçimi yalnız sentetik test kapsamındadır. İnsan sınıfı yok. Scripted kayıtlarını insan yerine koyma, P13 için öğrenilmiş politika yayımlama.
- P24 ve P26 için ajan ortamını ve sınırlılıkları yaz. Can’ın [ölçümündeki](../docs/study-methods.md) koşullardan farklılıkları belirt. Model gecikmesi, tarayıcı veya araç farkları açıklanmadan performans karşılaştırması yapma.

[Protokol](../docs/study-protocol.md) ve [güncel plan](../docs/ekip-gelistirme-plani.md) geçerli. İnsan pilotu, eğitim ve kör test bu teslimde yok.
