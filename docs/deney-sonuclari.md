# Deney sonuçlarının durumu

**Bilimsel sonuç bekleniyor.** G1 kabulü, G2 ana veri kilidi ve G3 model seçimi yapılmadı. Aşağıdaki kayıt yazılım doğrulamasıdır. Bir kontrolün geçmesi, sınıflandırmanın doğru olduğunu göstermez.

| Kanıt | Durum ve sınır |
| --- | --- |
| Yerel scripted prova | Dört farklı UI tarifiyle beş ziyaret, 15 görev. Kontrol edilen alım sırası ve kayıtlar tutarlıydı. Tek makinede, yerel prova politikasıyla, pilot dışında. |
| Python / TypeScript | Yapay eğitim satırlarından üretilen birleşik tahminler için tolerans 1e-6. Gerçek eğitim dışa aktarımı yok. |
| Model karşılaştırması | İki yöntem × üç sinyal kümesi sentetik testte çalışıyor. Bir kazanan seçilmedi. |
| Ek kontrol | Yerel yanlış yanıt, tekrar, iptal, süre aşımı ve ağ kesintisi senaryoları var. İnsan yükü veya terk oranı ölçülmedi. |
| İnsan ve kör otomasyon | Henüz deney yapılmadı. Gerçek AI koşusu `not_run`. Scripted–AI üçüncü sınıfı için veri yok. |

## Gerçek sonuç için kayıt şablonu

Her tabloda ana veri sürümü ve SHA-256 özeti, grup dağılımı, öznitelik sürümü, veri toplama protokolü, kod commit’i, G2/G3 kayıtları, seçilen politikanın özeti ve tekrar üretim komutu bulunmalı. Sayıları [özel analiz](../research/manifests/README.md) çıktısından al. Eksik paydalarda sıfır yazma.

- Toplam beklenen görev, skorlu görev ve kapsama. Aynı kişide en az bir alarm için pay, payda ve tam binom aralığı.
- Her sınıfta skorlu görevler içinde düşük eşiği aşma oranı. Kararsız bant, skor üretilememe ve ek kontrol gereksinimi ayrı raporlanır. İnsan yanlış alarmı, tüm ek doğrulama yükünü tek başına ifade etmez.
- PR eğrisi alanı ve ortalama kesinlik, yalnız iki sınıf da mevcutsa. Görev düzeyinde 2.000 tekrarlı grup bootstrap aralıkları. İki bağımsız grup yoksa veya aralık tek değere çöküyorsa belirsizliği sıfır sayma.
- Bilinen controller ile görülmemiş aileler aynı ölçüm değildir. Ana grup ayrımında test yalnız görülmemiş ailelerden oluşur. Bilinen aileler için eğitim içi grup CV verilir. Testte ayrı bilinen grup olmadığı açıkça yazılır.
- Süre aşımı ve başarısız koşular dahil maliyet, ek kontrol yükü, süre yüzdelikleri ve cihaz kırılımları. İsteğe bağlı küçük gruplarda kimlik açıklama riskini incele. Görev veya cihazlar için genelleme sınırlarını belirt.

Gerçek test açıldıktan sonra yeniden eğitim, eşik taraması veya en iyi koşuyu seçme yoktur. Protokol hatası yeni çalışma gerektirirse gerekçeyi, eski ve yeni sürümleri ayır.
