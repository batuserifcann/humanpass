# HumanPass · AdSERP Hibrit Davranışsal Anomali ve Yüzdelik Risk Motoru (`adserp-hybrid-mcd-if-v2-lopo`)

Bu belge, HumanPass için gerçek insan web etkileşimlerinden (**AdSERP**, SIGIR 2025) eğitilen, hiçbir bot örneği ezberlemeden **"insan hareket sınırlarını"** öğrenen ve sınır dışına çıkan tüm otomasyonları (**klasik betikler, DOM botları, sahte yörünge çizen 60 Hz botlar ve yerel `qwen2.5:7b` yapay zekâ ajanı**) açıklanabilir **%0 – %100 aykırılık yüzdesiyle** yakalayan hibrit risk motorunun tüm teknik mimarisini açıklar.

---

## 1. Neden Yeni Bir Modele İhtiyaç Duyduk? (Motivasyon ve Problem)

Önceki temel risk kuralımız (`rules-v1`), görev süresine (`durationMs < 1000 ms`) ve bozuk/tekrarlı sunucu isteklerine bakıyordu:
$$\text{score}_{\text{rules-v1}} = 0.6 \cdot \max\!\left(0,\, 1 - \frac{\text{durationMs}}{1000}\right) + 0.4 \cdot \frac{\text{duplicates} + \text{failures}}{\text{requests}}$$

* **Klasik hızlı botlarda (`semantic`):** Görev `< 1000 ms` sürdüğü için `needs_verification` (`~0.27 – 0.34`) üreterek botu yakaladı.
* **Gerçek yapay zekâ ajanında (`qwen2.5:7b`, Ollama yerel koşusu `8d27d3f`):** Model her adımda ne yapacağını düşünürken doğal olarak `~700 – 850 ms` çıkarım gecikmesi yaşadığı için görev süreleri `1713 – 2839 ms` aralığında gerçekleşti ve sıfır hatalı istek gönderdi. Sonuç olarak `rules-v1` ajana **3 görevde de `0.000` risk skoru (`low_risk`)** verdi ve ek doğrulama (step-up) bile çıkarmadan oyu kabul etti.

**Temel Mühendislik İçgörüsü:** Bir yapay zekâ ajanı veya yavaşlatılmış bir bot toplam süreyi kolayca taklit edebilir; ancak **insan merkezi sinir sistemi ve el-bilek biyomekaniğinin tıklama öncesi son 2,5 saniyede ürettiği mikro-kinematik imzayı** (hızlanma-frenleme eğrisi, el kavisi, açısal mikro-sapma entropisi ve `85 – 135 ms` fiziksel fare tuşu basılı tutma süresi) taklit edemez.

---

## 2. Veri Seti ve Ham Veri Keşfi: AdSERP (SIGIR 2025)

* **Birincil Kaynak:** *AdSERP: A Versatile Dataset of Mouse and Eye Movements on Search Engine Results Pages* (Kayhan Latifzadeh, Jacek Gwizdka, Luis A. Leiva — University of Luxembourg & UT Austin, ACM SIGIR '25, DOI: `10.1145/3726302.3730325`, Zenodo Kaydı: `15236546`, Lisans: **CC-BY-4.0** açık akademik/araştırma lisansı).
* **Kullanılan Alt Arşiv:** Yalnızca tarayıcı içi JavaScript (`evtrack`) ile toplanan `mouse-movement-data.zip` (`9,66 MiB`, göz takibi verileri kullanılmadı).
* **Doğrulanan Ölçek:**
  * **47 gerçek insan katılımcı** (`p004` .. `p051`)
  * **2.776 gerçek web oturumu** (CSV dosyası)
  * **1.169.334 gerçek tarayıcı DOM olayı**:
    * `mousemove`: `583.503`
    * `scroll`: `288.062` + `wheel`: `43.066`
    * `mouseover` / `mouseout`: `235.154`
    * `mousedown`: `2.980` · `mouseup`: `2.956` · `click`: `2.889` (2.776 oturumun **2.775'inde [%99,96]** gerçek tıklama mevcut)

### Ham Veride Yakalanan Kritik Mühendislik Detayı (`mousedown` vs `click`)
Ham CSV satırları incelendiğinde `evtrack` kütüphanesinin sayfa yönlendirmesini yakalamak için `click` olayını `mouseup` olayından **~1.500 ms sonra** gecikmeli yazdığı tespit edildi:
```text
1671196604481,781,1064,mousemove   <- Son imleç hareketi
1671196604653,781,1064,mousedown   <- Gerçek parmak basışı (+172 ms sabitleme)
1671196604825,781,1064,mouseup     <- Gerçek parmak bırakışı (+172 ms basılı tutma / dwell)
1671196606217,781,1064,click       <- evtrack yönlendirme gecikmesi (+1564 ms yapay gecikme!)
```
Bu keşif sayesinde tüm tıklama pencereleri yapay gecikmeli `click` yerine gerçek fiziksel **`mousedown` ve `mouseup`** zaman damgalarına kilitlendi.

---

## 3. Zaman ve Ekran Ölçeğinden Bağımsız 8 Biyomekanik Özellik (`kinematics-2500ms-v1`)

Farklı ekran çözünürlüklerinde (13" laptop, 27" monitör) ve farklı görev uzunluklarında (2 saniyelik hızlı oy tıklaması vs. 20 saniyelik sayfa incelemesi) modelin bozulmaması için iki temel normalizasyon uygulandı:
1. **Uzamsal Normalizasyon:** Tüm $(\Delta x, \Delta y)$ piksel farkları görünüm alanı (viewport) köşegenine bölünür: $D = \sqrt{W^2 + H^2}$.
2. **Zamansal Pencere Normalizasyonu (`2.500 ms` Eylem Penceresi):** Tüm oturumun toplam hareket sayısı yerine her tıklama eyleminin (`mousedown`) hemen öncesindeki **`2.500 ms` yerel yaklaşma penceresi** analiz edilir ve oturumdaki tıklamaların ortalaması alınır.

| # | Özellik Adı | Matematiksel Tanım | Gerçek İnsan Ortancası (IQR: %25 – %75) | Fiziksel ve Biyomekanik Anlamı |
| --- | --- | --- | --- | --- |
| 1 | `window_move_density` | $\log_{10}(1 + N_{\text{move, 2.5s}})$ | **1.663** (`1.447 – 1.851`, ~45 örnek) | Tıklama öncesi 2,5 sn'deki fare yörünge yoğunluğu. DOM tıklayan botlarda ve Qwen ajanında `0 – 0.30` çıkar. |
| 2 | `approach_density_1s` | $\log_{10}(1 + N_{\text{move, 1.0s}})$ | **1.146** (`0.903 – 1.230`, ~13 örnek) | Tıklamadan önceki son 1 saniyede hedefe aktif yaklaşma yoğunluğu. |
| 3 | `path_efficiency` | $\frac{\lVert p_{\text{son}} - p_{\text{ilk}} \rVert}{\sum_i \lVert p_i - p_{i-1} \rVert} \in [0, 1]$ | **0.751** (`0.548 – 0.892`) | Kuş uçuşu mesafenin gerçek alınan yola oranı. İnsan bileği doğal bir kavis (~%75) çizer; düz çizgi botları `1.000`, hareketsiz botlar `0.000` üretir. |
| 4 | `speed_cv` | $\frac{\sigma_v}{\mu_v + 10^{-9}}$ | **1.089** (`0.899 – 1.320`) | Anlık hızın değişkenlik katsayısı. *Fitts Yasası* gereği insan hızlanıp yavaşlayan çan eğrisi üretir; sabit hızlı botlarda `0`'a yaklaşır. |
| 5 | `deceleration_ratio` | $\frac{\bar{v}_{\text{son 200ms}}}{P_{90}(v)}$ | **0.289** (`0.163 – 0.562`) | Son 200 ms'deki hızın tepe (%90) hıza oranı. İnsan hedefi tutturmak için tepe hızının ~%29'una kadar **fren yapar**; sabit hızlı/Bezier botları frensiz (`~0.9 – 1.2`) çarpar. |
| 6 | `angle_entropy` | $-\frac{1}{\log_2 8}\sum_{b=1}^8 p_b \log_2 p_b$ | **0.351** (`0.268 – 0.431`) | Ardışık hareket vektörleri arasındaki dönüş açılarının ($|\Delta\theta| \in [0,\pi]$, 8 dilim) normalize Shannon entropisi. İnsan kas mikro-düzeltmelerini ölçer. |
| 7 | `dt_cv` | $\frac{\sigma_{\Delta t}}{\mu_{\Delta t} + 10^{-9}}$ | **0.922** (`0.720 – 1.119`) | Tarayıcı olay zaman aralıklarının ($\Delta t \in [4, 250]\text{ ms}$) değişkenliği. `setInterval` / `sleep(16ms)` kullanan botlarda `~0.00` çıkar. |
| 8 | `click_hold_log_ms` | $\log_{10}(1 + t_{\text{mouseup}} - t_{\text{mousedown}})$ | **2.041** (`1.934 – 2.135`, **~109 ms**) | Fiziksel fare tuşuna basılı tutma süresi (gerçek insanda **85 – 135 ms**). Playwright, Selenium ve Qwen ajanında `0 – 2 ms` (`0.00 – 0.48`) çıkar. |

---

## 4. Üç Parçalı Hibrit Model Mimarisi Nasıl Çalışır?

Model eğitim sırasında **hiçbir bot verisi görmez**; yalnızca kişi bazlı ayrılmış **37 gerçek insan katılımcının 2.183 web oturumu** ile eğitilir (kalan **10 gerçek insan katılımcının 593 oturumu** eğitimden tamamen gizli test seti olarak ayrılır — kişi sızıntısı sıfırdır).

### Adım A · Aykırı Değerlere Dayanıklı Ölçekleme (`RobustScaler`)
Her özellik $x_j$, eğitimdeki 37 gerçek insanın ortancası ($\text{med}_j$) ve çeyrekler açıklığına ($\text{IQR}_j = Q_{75,j} - Q_{25,j}$) göre ölçeklenir:
$$z_j = \frac{x_j - \text{med}_j}{\max(\text{IQR}_j, 10^{-3})}$$

### Adım B · 1. Bacak: `Robust Mahalanobis (MinCovDet)` — İlişkisel İnsan Elipsi ve Açıklanabilirlik
`Minimum Covariance Determinant` (`support_fraction = 0.85`), eğitim verisindeki en temiz %85'lik çekirdek insan kümesinin merkezini ($\boldsymbol{\mu}_{\text{MCD}}$) ve ters kovaryans (hassasiyet) matrisini ($\boldsymbol{\Sigma}_{\text{MCD}}^{-1}$) öğrenir:
$$d_{\text{Mahal}}^2(\mathbf{z}) = (\mathbf{z} - \boldsymbol{\mu}_{\text{MCD}})^\top \boldsymbol{\Sigma}_{\text{MCD}}^{-1} (\mathbf{z} - \boldsymbol{\mu}_{\text{MCD}}), \qquad S_{\text{MCD}}(\mathbf{z}) = \ln\!\left(1 + d_{\text{Mahal}}^2(\mathbf{z})\right)$$

* **Neden kritik?** 8 özelliğin birbiriyle uyumunu kontrol eder ve her özellik için işaretli sapma skoru üretir:
  $$\zeta_j = \frac{z_j - \mu_{\text{MCD}, j}}{\sqrt{\Sigma_{\text{MCD}, jj}}}$$
  En yüksek $|\zeta_j|$ değerine sahip ilk 3 özellik, kararın **insan tarafından okunabilir Türkçe fiziksel gerekçesini** oluşturur.

### Adım C · 2. Bacak: `Isolation Forest` (256 İzolasyon Ağacı, `max_samples = 256`) — Doğrusal Olmayan Aykırılık Avcısı
256 rastgele bölme ağacı (`max_samples = 256`), bir örneğin ortalama yaprak derinliğini ($\bar{h}(\mathbf{z})$) ölçer. Normal insan hareketleri kalabalık kümenin içinde kaldığı için derin yapraklarda (`uzun yol`) izole olurken, kurnaz otomasyonlar ilk birkaç bölmede (`kısa yol`) tek başına izole olur:
$$S_{\text{IF}}(\mathbf{z}) = 2^{-\frac{\bar{h}(\mathbf{z})}{c(256)}}$$
*(TypeScript motorumuz `scikit-learn` Cython ağaç düğümlerini `Math.fround` float32 eşliği ve Euler-harmonik yaprak düzeltmesiyle birebir çalıştırır.)*

### Adım D · LOPO-CV Seçimli Hibrit Birleşim (`0.15 MCD + 0.85 IF`) ve 1001 Noktalık `ECDF` Yüzdelik Cetveli (%0 – %100)
90 hiperparametrelik 47 katlı çapraz doğrulama taraması sonucunda en yüksek ayrım gücünü sağlayan ağırlıklarla (`0.15` Mahalanobis + `0.85` IsolationForest) iki bacak birleştirilir:
$$S_{\text{hibrit}}(\mathbf{z}) = 0.15 \cdot \frac{S_{\text{MCD}}(\mathbf{z}) - \text{med}(S_{\text{MCD}})}{\text{IQR}(S_{\text{MCD}})} + 0.85 \cdot \frac{S_{\text{IF}}(\mathbf{z}) - \text{med}(S_{\text{IF}})}{\text{IQR}(S_{\text{IF}})}$$

Eğitimdeki 2.183 gerçek insan oturumunun $S_{\text{hibrit}}$ değerlerinden `%0.0`'dan `%100.0`'a kadar `0.1` adımlı **1001 noktalık ECDF referans cetveli** oluşturulur. Yeni gelen bir etkileşimin skoru ikili arama (`binary search`) ile doğrudan **%0,0 – %100,0 aykırılık yüzdesine** çevrilir:
* **`%0,0 – %84,9` (`low_risk`):** Doğal insan sınırları içinde → Ek doğrulama sormadan geçir.
* **`%85,0 – %94,9` (`needs_verification` · `ambiguous_score`):** Uç davranış bölgesi → Nazik ek doğrulama (Step-Up) iste.
* **`%95,0 – %100,0` (`needs_verification` · `elevated_score`):** Yüksek otomasyon şüphesi → Step-Up doğrulama zorunlu.

---

## 5. Doğrulama ve Karşılaştırmalı Sınav Sonuçları

### 5.1 Hiç Görülmemiş 10 Gerçek İnsanda Yanlış Alarm ve Genelleme Testi
Modelin eğitimde **hiç görmediği** 10 gerçek katılımcıya ait 593 tam oturum ve hızlı form kullanımını temsil eden 544 adet `2,0` saniyelik kırpılmış tıklama kesiti üzerindeki performansı:

| Gerçek İnsan Grubu (Eğitim Dışı 10 Kişi) | Örnek Sayısı | Ortanca Risk Yüzdesi | Doğrudan Geçiş (`< %85`) | `%95` Yüksek Risk Altında Kalan | Teorik İdeal (`%50 / %85 / %95`) Uyumu |
| --- | --- | --- | --- | --- | --- |
| **Tam web oturumları** | 593 | **%51,7** | **%84,82** | **%94,27** | Teorik hedefle **%0,18** sapma içinde kusursuz kalibrasyon |
| **2,0 sn hızlı buton tıklamaları** | 544 | **%53,8** | **%84,01** | **%90,44** | Kısa süreli hızlı form tıklamalarında da gerçek insanı koruyor |

### 5.2 Otomasyonlara, Gelişmiş Botlara ve `Qwen2.5:7b` Ajanına Karşı Yakalama Gücü

| Senaryo | Eski `rules-v1` Kararı | Yeni Hibrit Motor Yüzdesi | Yeni Karar | Modelin Otomatik Tespit Ettiği En Aykırı Fiziksel Sinyaller |
| --- | --- | --- | --- | --- |
| **Doğal Fitts İnsan Yaklaşması** | `low_risk` | **< %85** | ✅ `low_risk` | Tüm sinyaller doğal insan IQR aralığında |
| **HumanPass `keyboard` Botu** | `needs_verification` | **%100,0** | 🚨 `elevated_score` | `click_hold_log_ms (-12.7σ)`, `window_move_density (-8.4σ)` |
| **HumanPass `semantic` / `reactive` Botu** | `needs_verification` | **%100,0** | 🚨 `elevated_score` | `click_hold_log_ms (-10.8σ)`, `window_move_density (-6.1σ)` |
| **HumanPass `pointer` Botu** | `needs_verification` | **%100,0** | 🚨 `elevated_score` | `click_hold_log_ms (-10.8σ)`, `window_move_density (-6.1σ)` |
| **`Qwen2.5:7b` Yerel AI Ajanı (`8d27d3f`)** | ❌ **`low_risk` (%0!)** | **%100,0** | 🚨 **`elevated_score`** | **Eski hız kuralını atlatmıştı; yeni model `click_hold_log_ms (-10.8σ)` ve `window_move_density (-6.1σ)` ile %100 yakaladı!** |
| **Gelişmiş 60Hz Düz Çizgi Fare Botu** | ❌ `low_risk` (yavaşsa) | **%98,0** | 🚨 `elevated_score` | `click_hold_log_ms (-9.7σ)`, `angle_entropy (-2.75σ)`, `deceleration_ratio (+2.67σ)` |
| **Gelişmiş 60Hz Bezier + 100ms Basılı Tutma Botu** | ❌ `low_risk` | **%94,9** | ⚠️ `ambiguous_score` / 🚨 Sınır | Kavis ve basılı tutmayı taklit etse bile `angle_entropy (-2.80σ)`, `deceleration_ratio (+2.49σ)` ve `speed_cv (-2.34σ)` ile yakalandı |

### 5.3 47 Kişilik Tam Çapraz Doğrulama (`Leave-One-Person-Out`) + 90 Kombinasyonlu Hiperparametre ve Ablasyon Taraması

Tek bir 37/10 bölmesine bağlı kalmamak için 47 katılımcının her biri sırayla dışarıda bırakılmış, kalan 46 kişiyle sıfırdan ölçekleyici + model + ECDF eğitilmiştir (**`141` `MinCovDet` + `282` `IsolationForest` = `423` baz model eğitimi ve `90 × 47 = 4.230` tam katman değerlendirmesi**, toplam `2.776` kör insan oturumu):

#### Kişi Bazlı Genelleme (47 Ayrı Kişinin Tamamı Kör Testte)
* **Kişi başı `< %85` doğrudan geçiş ortalaması:** **`%84,62 ± %8,71`** *(47 kişinin ortancası: **`%85,00` tam isabet**, IQR: `%80,00 – %91,67`; 47 kişiden 44'ünde oturumların `≥ %70`'i doğrudan geçti)*.
* **Kişi başı `< %95` yüksek risk altında kalma oranı:** **`%94,23 ± %5,65`** *(havuzlanmış 2.776 oturum: **`%94,27`**, ortanca: `%96,15`)*.
* **Kişi başı ortanca risk yüzdesi ortalaması:** **`%50,24 ± %13,46`** *(teorik ideal `%50,00` hedefinden yalnızca `%0,24` fark)*.

#### Ablasyon Tablosu (`n_estimators = 256, max_samples = 256, support_fraction = 0.85`)
| Ağırlık Yapısı | ROC-AUC (`2.776` İnsan vs `7` Bot Türü) | Kör İnsan `< %85` | `Qwen2.5:7b` | `60Hz Bezier + 100ms Basılı Tutma` | `Sahte Titremeli + 90ms Basılı Tutma` |
| --- | --- | --- | --- | --- | --- |
| **Saf Robust Mahalanobis (`α = 1.00`)** | `0.94590` | `%84,69` | `%99,98` | ❌ `%81,11` *(Kaçırdı)* | ❌ `%83,71` *(Kaçırdı)* |
| **50/50 Hibrit (`α = 0.50`)** | `0.96211` | `%84,62` | `%100,00` | ⚠️ `%90,26` | ⚠️ `%86,73` |
| **35/65 Hibrit (`α = 0.35`)** | `0.96775` | `%84,51` | `%100,00` | 🚨 `%92,68` | ⚠️ `%88,22` |
| **IF-Ağırlıklı Skor + MCD Açıklama (`α → 0.00–0.15`)** | **`0.97324`** | **`%84,65`** | **`%99,97–100`** | 🚨 **`%94,94 ± 0,71`** | 🚨 **`%90,29 ± 2,36`** |

Üretim modeli (`lib/risk/adserp-model.json`), LOPO-CV doğrulamasının ardından tüm 47 gerçek katılımcının 2.776 oturumu üzerinde seçilen optimal hiperparametrelerle (`256` ağaç, `max_samples = 256`, `support_fraction = 0.85`, `0.15 MCD + 0.85 IF`) eğitilerek dışa aktarılmıştır.

---

## 6. HumanPass Kod Entegrasyonu ve Gizlilik Mimarisi

Mevcut `/research` prova akışını ve 115 mevcut testi hiç bozmadan `enes/adserp-model` dalında aşağıdaki modüler yapı kurulmuştur:

1. **`research/adserp_train.py`:** AdSERP ham CSV dosyalarından 8 kinematik özelliği çıkarır, kişi bazlı 37/10 ayrımıyla `MinCovDet + IsolationForest (64 ağaç) + 1001 ECDF` modelini eğitir ve tek dosyada dışa aktarır.
2. **`lib/risk/adserp-model.json` (`102,9 KB`):** Çalışma anında Python gerektirmeyen taşınabilir model ağırlıkları, 64 karar ağacı, `8×8` hassasiyet matrisi ve yüzdelik cetveli.
3. **`lib/study/kinematics-collector.ts`:** Tarayıcı içinde `pointermove`, `pointerdown`, `pointerup` olaylarını geçici RAM'de dinler; `finish()` çağrıldığında yalnızca 8 boyutsuz sayıyı döndürüp ham `(x, y)` koordinatlarını bellekten anında siler (**Privacy-by-Design**: sunucuya hiçbir zaman ekran koordinatı veya DOM metni gitmez).
4. **`lib/risk/adserp-anomaly.ts`:** Saf TypeScript içinde `< 0,5 ms` sürede `Robust Mahalanobis + Isolation Forest + ECDF` yüzdelik skorunu ve Türkçe en belirleyici 3 fiziksel açıklamayı hesaplar.
5. **`app/api/research/anomaly/route.ts`:** `POST /api/research/anomaly` uç noktası; ham koordinat veya fazladan alan içeren istekleri HTTP `400` ile reddeder, geçerli 8 özellik için yüzdelik risk değerlendirmesi döndürür.
6. **`app/research/anomaly/page.tsx` (`/research/anomaly`):** Kullanıcının kendi gerçek fare hareketini canlı ölçebildiği ve tek tıkla `Qwen2.5:7b`, `pointer`, `keyboard`, `60Hz düz çizgi` ve `60Hz Bezier` botlarıyla karşılaştırabildiği etkileşimli laboratuvar ekranı.
7. **`tests/study/adserp-anomaly.test.ts`:** Birim testleri, gizlilik/şema sınır testleri ve Python `scikit-learn` ↔ TypeScript `1e-6` sayısal eşlik doğrulaması.
