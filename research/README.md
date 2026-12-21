# Enes · Model ve AI ajanı

**Enes, model geliştirme ve model deneyleri senin sorumluluğunda.** Can Batu uygulamayı, veri toplamayı, scripted botları, kör test ortamını ve teslimi yürütüyor. [Görev kartları](../docs/ekip-gelistirme-plani.md) iş bölümünü, [durum tablosu](../docs/arastirma-durumu.md) açık kabul koşullarını gösteriyor.

## İlk gün · 22 Aralık 2026

İki ayrı model işi var. **P05’te** yerel dil modeli laboratuvarda bir sonraki tarayıcı eylemini seçiyor. **P12’de** scikit-learn modeli davranış sinyallerinden otomasyon riskini hesaplıyor. İlk iş P05 provası. Gerçek verili P12 eğitimi G2’yi bekliyor.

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

| Kart | Enes’in çıktısı | Başlama koşulu |
| --- | --- | --- |
| P07B | [Kalite tablosu](dataset.py) ve köken bazında eksik kayıtlar | Sentetik test şimdi, gerçek kabul için izinli pilot |
| P08C | Gerçek geliştirme ajanlarının koşu ve kullanım kaydı | G1 ve önceden ayrılan aileler |
| P10 | [Grup bazlı ayrım](prepare.py), aynı kişi ve controller ailesinin farklı bölümlere sızmadığını gösteren testler | Sentetik test şimdi, özel ayırmayı Can yürütür |
| P12 | [Kurallar ve lojistik regresyon](train.py), sürümlü model JSON’u ve [Python–TypeScript karşılaştırması](parity.ts) | Gerçek eğitim için G2 |
| P19 | Tarayıcı, sunucu ve birleşik sinyallerle altı karşılaştırma, validation üzerinden gerekçeli eşik seçimi | G2 sonrasında, test verisini açmadan |
| P24 | [Tekrar üretilebilir analiz](evaluate.py), belirsizlik aralıkları ve P26 için nicel bölüm | G3 ve Can’ın P23 koşuları sonrası |

[Deney protokolünü](../docs/study-protocol.md) ve [veri komutlarını](manifests/README.md) izle. Katılımcı kimliğini, controller adını veya kökeni model girdisi yapma. Kör dosyaları geliştirme dizinine alma. P13 entegrasyonu Can’da. Özellik sırasını ve sürümü değiştirmeden önce Can’la eşleştir.
