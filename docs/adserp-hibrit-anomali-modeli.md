# HumanPass · AdSERP Hibrit Davranışsal Anomali ve Yüzdelik Risk Motoru (`adserp-hybrid-mcd-if-v2-lopo`)

Bu belge, HumanPass için gerçek insan web etkileşimlerinden (**AdSERP**, SIGIR 2025) eğitilen, hiçbir bot örneği ezberlemeden **"fare tabanlı insan hareket sınırlarını"** öğrenen, dokunmatik/klavye erişilebilirlik kullanıcılarında yanlış alarm üretmeden V2 çok-kipli (multimodal) katmana devreden ve sınır dışına çıkan fare otomasyonlarını (**klasik Playwright betikleri, sahte yörünge çizen 60 Hz botlar ve gerçek yerel `qwen2.5:7b` yapay zekâ ajanı**) açıklanabilir **%0 – %100 aykırılık yüzdesiyle** yakalayan hibrit risk motorunun teknik mimarisini ve yeniden üretilebilir doğrulama protokolünü açıklar.

---

## 1. Motivasyon ve Problem Tanımı

Önceki temel risk kuralımız (`rules-v1`), görev süresine (`durationMs < 1000 ms`) ve bozuk/tekrarlı sunucu isteklerine bakıyordu:

$$\text{score}_{\text{rules-v1}} = 0.6 \cdot \max\!\left(0,\, 1 - \frac{\text{durationMs}}{1000}\right) + 0.4 \cdot \frac{\text{duplicates} + \text{failures}}{\text{requests}}$$

* **Klasik hızlı botlarda (`semantic`):** Görev `< 1000 ms` sürdüğü için `needs_verification` (`~0.27 – 0.34`) üreterek botu yakaladı.
* **Gerçek yapay zekâ ajanında (`qwen2.5:7b`, Ollama `0.40.25` yerel koşusu):** Model her adımda çıkarım yaparken doğal olarak `~700 – 850 ms` gecikme yaşadığı için görev süreleri `> 1.700 ms` (toplam ziyaret `18,5 – 18,9 sn`) sürdü ve sıfır hatalı istek gönderdi. Sonuç olarak `rules-v1` ajana **3 görevde de `0.000` risk skoru (`low_risk`)** verdi.

**Temel Mühendislik İçgörüsü:** Bir yapay zekâ ajanı veya yavaşlatılmış bir bot toplam görev süresini kolayca aşabilir; ancak **insan merkezi sinir sistemi ve el-bilek biyomekaniğinin tıklama öncesi son 2,5 saniyede ürettiği mikro-kinematik imzayı** (hızlanma-frenleme eğrisi, el kavisi, açısal mikro-sapma entropisi ve `85 – 135 ms` fiziksel fare tuşu basılı tutma süresi) standart DOM otomasyonlarıyla taklit edemez.

---

## 2. Veri Seti ve Ham Veri Keşfi: AdSERP (SIGIR 2025)

* **Birincil Kaynak:** *AdSERP: A Versatile Dataset of Mouse and Eye Movements on Search Engine Results Pages* (Kayhan Latifzadeh, Jacek Gwizdka, Luis A. Leiva — University of Luxembourg & UT Austin, ACM SIGIR '25, DOI: `10.1145/3726302.3730325`, Zenodo Kaydı: `15236546`, Lisans: **CC-BY-4.0** açık akademik/araştırma lisansı).
* **Kullanılan Alt Arşiv:** Yalnızca tarayıcı içi JavaScript (`evtrack`) ile toplanan `mouse-movement-data.zip` (`9,66 MiB`; göz takibi verileri kullanılmadı, ham insan CSV dosyaları gizlilik ve depo kuralları gereği yalnızca yerel `data/external/adserp/raw/` altında tutulur ve GitHub'a yüklenmez).
* **Doğrulanan Ölçek:**
  * **47 gerçek insan katılımcı** (`p004` .. `p051`)
  * **2.776 gerçek web oturumu** (CSV dosyası)
  * **1.169.334 gerçek tarayıcı DOM olayı**:
    * `mousemove`: `583.503`
    * `scroll`: `288.062` + `wheel`: `43.066`
    * `mouseover` / `mouseout`: `235.154`
    * `mousedown`: `2.980` · `mouseup`: `2.956` · `click`: `2.889` (2.776 oturumun **2.775'inde [%99,96]** gerçek tıklama mevcut)

### Ham Veride Yakalanan Kritik Mühendislik Detayı (`mousedown` vs `click`)
Ham CSV satırları incelendiğinde `evtrack` kütüphanesinin bağlantı yönlendirmesini yakalamak için `click` olayını `mouseup` olayından **~1.500 ms sonra** gecikmeli kaydettiği tespit edildi:

```text
1671196604481,781,1064,mousemove   <- Son imleç hareketi
1671196604653,781,1064,mousedown   <- Gerçek parmak basışı (+172 ms sabitleme)
1671196604825,781,1064,mouseup     <- Gerçek parmak bırakışı (+172 ms basılı tutma / dwell)
1671196606217,781,1064,click       <- evtrack yönlendirme gecikmesi (+1564 ms yapay gecikme)
```

Bu bulgu sayesinde tüm tıklama pencereleri yapay gecikmeli `click` yerine gerçek fiziksel **`mousedown` ve `mouseup`** zaman damgalarına kilitlendi.

---

## 3. Zaman ve Ekran Ölçeğinden Bağımsız 8 Biyomekanik Özellik (`kinematics-2500ms-v1`)

Farklı ekran çözünürlüklerinde ve farklı görev uzunluklarında ölçek kaymasını azaltmak için iki temel normalizasyon uygulanır:
1. **Uzamsal Normalizasyon:** Tüm $(\Delta x, \Delta y)$ piksel farkları görünüm alanı (viewport) köşegenine bölünür: $D = \sqrt{W^2 + H^2}$.
2. **Zamansal Pencere Normalizasyonu (`2.500 ms` Yerel Eylem Penceresi):** Tüm oturumun toplam hareket sayısı yerine her tıklama eyleminin (`mousedown`) hemen öncesindeki **`2.500 ms` yerel yaklaşma penceresi** analiz edilir ve görevdeki tıklama pencerelerinin ortalaması alınır.

| # | Özellik Adı | Matematiksel Tanım | Gerçek İnsan Ortancası (IQR: %25 – %75, `N = 2.776`) | Fiziksel ve Biyomekanik Anlamı |
| --- | --- | --- | --- | --- |
| 1 | `window_move_density` | $\log_{10}(1 + N_{\text{move, 2.5s}})$ | **1.653** (`1.431 – 1.848`) | Tıklama öncesi 2,5 sn'deki fare yörünge yoğunluğu. Canlı Playwright ve `qwen2.5:7b` koşularında `0.30 – 0.40` çıkar. |
| 2 | `approach_density_1s` | $\log_{10}(1 + N_{\text{move, 1.0s}})$ | **1.146** (`0.903 – 1.230`) | Tıklamadan önceki son 1 saniyede hedefe aktif yaklaşma yoğunluğu. |
| 3 | `path_efficiency` | $\frac{\lVert p_{\text{son}} - p_{\text{ilk}} \rVert}{\sum_i \lVert p_i - p_{i-1} \rVert} \in [0, 1]$ | **0.751** (`0.551 – 0.893`) | Kuş uçuşu mesafenin alınan yola oranı. İnsan bileği doğal bir kavis (~%75) çizer; düz çizgi botları `1.000`, hareketsiz tıklamalar `0.000` üretir. |
| 4 | `speed_cv` | $\frac{\sigma_v}{\mu_v + 10^{-9}}$ | **1.087** (`0.899 – 1.320`) | Anlık hızın değişkenlik katsayısı. *Fitts Yasası* gereği insan hızlanıp yavaşlayan çan eğrisi üretir; sabit hızlı botlarda `0`'a yaklaşır. |
| 5 | `deceleration_ratio` | $\frac{\bar{v}_{\text{son 200ms}}}{P_{90}(v)}$ | **0.289** (`0.163 – 0.562`) | Son 200 ms'deki hızın tepe (%90) hıza oranı. İnsan hedefi tutturmak için tepe hızının ~%29'una kadar **fren yapar**; sabit hızlı/Bezier botları frensiz çarpar. |
| 6 | `angle_entropy` | $-\frac{1}{\log_2 8}\sum_{b=1}^8 p_b \log_2 p_b$ | **0.351** (`0.268 – 0.431`) | Ardışık hareket vektörleri arasındaki dönüş açılarının ($|\Delta\theta| \in [0,\pi]$, 8 dilim) normalize Shannon entropisi. İnsan kas mikro-düzeltmelerini ölçer. |
| 7 | `dt_cv` | $\frac{\sigma_{\Delta t}}{\mu_{\Delta t} + 10^{-9}}$ | **0.922** (`0.720 – 1.119`) | Tarayıcı olay zaman aralıklarının ($\Delta t \in [4, 250]\text{ ms}$) değişkenliği. Sabit zamanlayıcı (`16 ms`) kullanan botlarda düşer. |
| 8 | `click_hold_log_ms` | $\log_{10}(1 + t_{\text{mouseup}} - t_{\text{mousedown}})$ | **2.041** (`1.934 – 2.135`, **~109 ms**) | Fiziksel fare tuşuna basılı tutma süresi (insanda **85 – 135 ms**). Canlı Playwright ve `qwen2.5:7b` tıklamalarında `0.18 – 0.57` (`0.5 – 2.7 ms`) çıkar. |

---

## 4. Üç Parçalı Hibrit Model Mimarisi (`256` Ağaç + `MinCovDet` + `1001-ECDF`)

Model **tek-sınıflı / denetimsiz anomali tespiti** yaklaşımıyla eğitilir: eğitim sırasında **hiçbir bot verisi görmez**, yalnızca gerçek insan oturumlarının dağılımını öğrenir. Doğrulama aşamasında hiperparametre seçimi ve dış test tamamen birbirinden ayrılmış **47 katlı İç İçe Kişi-Bazlı Çapraz Doğrulama (Nested Leave-One-Person-Out CV)** protokolü kullanılır (bkz. Bölüm 5). Üretim artefaktı (`lib/risk/adserp-model.json`), doğrulama tamamlandıktan sonra 47 katılımcının tamamı (`2.776` oturum) üzerinden yuvarlanmamış IEEE-754 `float64` hassasiyetle dışa aktarılır.

### Adım A · Aykırı Değerlere Dayanıklı Ölçekleme (`RobustScaler`)
Her özellik $x_j$, eğitim kümesindeki gerçek insan dağılımının ortancası ($\text{med}_j$) ve çeyrekler açıklığına ($\text{IQR}_j = Q_{75,j} - Q_{25,j}$) göre ölçeklenir:

$$z_j = \frac{x_j - \text{med}_j}{\max(\text{IQR}_j, 10^{-3})}$$

### Adım B · 1. Bacak: `Robust Mahalanobis (MinCovDet)` — İlişkisel İnsan Elipsi ve Açıklanabilirlik
`Minimum Covariance Determinant` (`support_fraction = 0.85`), eğitim verisindeki en temiz %85'lik çekirdek insan kümesinin merkezini ($\boldsymbol{\mu}_{\text{MCD}}$) ve ters kovaryans (hassasiyet) matrisini ($\boldsymbol{\Sigma}_{\text{MCD}}^{-1}$) öğrenir:

$$d_{\text{Mahal}}^2(\mathbf{z}) = (\mathbf{z} - \boldsymbol{\mu}_{\text{MCD}})^\top \boldsymbol{\Sigma}_{\text{MCD}}^{-1} (\mathbf{z} - \boldsymbol{\mu}_{\text{MCD}}), \qquad S_{\text{MCD}}(\mathbf{z}) = \ln\!\left(1 + d_{\text{Mahal}}^2(\mathbf{z})\right)$$

Her özellik için işaretli sapma skoru hesaplanarak en yüksek $|\zeta_j|$ değerine sahip ilk 3 özellik Türkçe fiziksel açıklama olarak sunulur:

$$\zeta_j = \frac{z_j - \mu_{\text{MCD}, j}}{\sqrt{\Sigma_{\text{MCD}, jj}}}$$

### Adım C · 2. Bacak: `Isolation Forest` (`256` İzolasyon Ağacı, `max_samples = 256`)
`256` rastgele bölme ağacı (`max_samples = 256`), bir örneğin ortalama yaprak derinliğini ($\bar{h}(\mathbf{z})$) ölçer. Normal insan hareketleri yoğun küme içinde derin yapraklarda izole olurken, otomasyonlar erken bölmelerde kısa yoldan izole olur:

$$S_{\text{IF}}(\mathbf{z}) = 2^{-\frac{\bar{h}(\mathbf{z})}{c(256)}}$$

### Adım D · Hibrit Birleşim (`0.15 MCD + 0.85 IF`) ve 1001 Noktalık `ECDF` Yüzdelik Cetveli
İki bacak kendi insan eğitim dağılımının ortanca ve IQR değerleriyle normalize edilerek birleştirilir:

$$S_{\text{hibrit}}(\mathbf{z}) = 0.15 \cdot \frac{S_{\text{MCD}}(\mathbf{z}) - \text{med}(S_{\text{MCD}})}{\text{IQR}(S_{\text{MCD}})} + 0.85 \cdot \frac{S_{\text{IF}}(\mathbf{z}) - \text{med}(S_{\text{IF}})}{\text{IQR}(S_{\text{IF}})}$$

*Not:* İç çapraz doğrulama (Inner CV) 24/47 dış katmanda saf `IsolationForest` (`α = 0.00, ne = 256, ms = 256`) seçmektedir; üretim modelinde ilişkisel kovaryans hassasiyetini ve açıklanabilirlik dalını aktif tutmak için `α = 0.15` (`0.15 MCD + 0.85 IF`) kullanılmıştır. Bölüm 5.4'teki ablasyon tablosunun gösterdiği gibi `α = 0.00` ile `α = 0.15` arasında insan geçiş oranı (`%84,65` vs `%84,37`) ve canlı `Qwen2.5:7b` tespiti (`%100,0` vs `%100,0`) açısından pratik fark yoktur.

Eğitimdeki gerçek insan oturumlarının $S_{\text{hibrit}}$ değerlerinden `%0.0`'dan `%100.0`'a kadar `0.1` adımlı **1001 noktalık ECDF referans cetveli** üretilir ve ikili arama (`binary search`, `side="right"`) ile **%0,0 – %100,0 aykırılık yüzdesine** çevrilir:
* **`%0,0 – %84,9` (`low_risk` · `low_score`):** Doğal insan sınırları içinde → Ek doğrulama sormadan geçir.
* **`%85,0 – %94,9` (`needs_verification` · `ambiguous_score`):** Uç davranış bölgesi → Nazik ek doğrulama (Step-Up) iste.
* **`%95,0 – %100,0` (`needs_verification` · `elevated_score`):** Yüksek otomasyon şüphesi → Step-Up doğrulama zorunlu.

---

## 5. Yeniden Üretilebilir Doğrulama: 47 Katlı Nested LOPO-CV ve Deney Sonuçları

Tüm değerlendirme kodu depoda [`research/adserp_evaluate.py`](../research/adserp_evaluate.py) içinde yer alır ve hiçbir sabit/elle yazılmış metrik içermez; ürettiği anonim sonuç özeti [`research/adserp-evaluation-summary.json`](../research/adserp-evaluation-summary.json) dosyasından [`research/adserp_train.py`](../research/adserp_train.py) tarafından dinamik olarak okunur.

### 5.1 İç İçe Çapraz Doğrulama (Nested LOPO-CV) Tasarımı ve Sızıntı Önleme
90 hiperparametre kombinasyonu arasından en iyi sonucu aynı dış katman üzerinde seçmenin yaratabileceği **seçim iyimserliğini (selection optimism)** ortadan kaldırmak için iki kademeli **Nested CV** uygulanmıştır:
1. **Dış Döngü (47 Katlı Leave-One-Person-Out):** Her dış katmanda $p \in \{1 \dots 47\}$ numaralı katılımcının tüm oturumları tamamen dışarıda tutulur (toplam `2.776` kesinlikle görülmemiş dış-katman insan oturumu).
2. **İç Döngü (46 Eğitim Katılımcısı Üzerinde 5 Katlı `GroupKFold`):** Yalnızca eğitimdeki 46 kişi 5 kişi-ayrık iç katmana bölünür. `90` kombinasyonluk hiperparametre ızgarası (`support_fraction ∈ {0.75, 0.85, 0.90}` × `n_estimators ∈ {64, 128, 256}` × `max_samples ∈ {128, 256}` × `α ∈ {0.00, 0.15, 0.35, 0.50, 1.00}`) yalnızca bu iç katmanlarda sınanır (`47 × 5 × 90 = 21.150` iç katman + `4.230` dış katman değerlendirmesi; 8 çekirdekte çalışma süresi `319,6 sn`).
3. **Sıkı Veri Ayrımı:** İç seçim kriteri $J_{\text{inner}}$, **gerçek canlı `Qwen2.5:7b` veya canlı Playwright koşularına hiçbir şekilde bakmaz**; yalnızca iç katman insan kalibrasyon hatası (`|%85 geçiş - 0.85|` ve `|%95 altı - 0.95|`) ile iç katman sentetik kontrol ayrımını kullanır. Seçilen tek konfigürasyon 46 kişinin tamamında yeniden eğitilip dışarıda bırakılan 47. kişi ve gerçek canlı koşular üzerinde **yalnızca bir kez** değerlendirilir.

> **Önemli Metrik Notu (`ROC-AUC` vs Sabit Eşik Oranları):** `ROC-AUC`, rastgele seçilen bir otomasyon örneğinin rastgele seçilen bir gerçek insan oturumundan daha yüksek anomali skoru alma olasılığını (tüm olası eşikler boyunca sıralama ayrımını) ölçer; **tek bir eşikteki sınıflandırma doğruluğu (`% doğruluk`) anlamına gelmez**. Bu nedenle raporda sabit karar kapılarındaki çalışma noktaları (`%85` Step-Up kapısı ve `%95` Yüksek Risk kapısı için `TPR` / `FPR`) `ROC-AUC` değerinden ayrı olarak açıkça raporlanmıştır.

### 5.2 Görülmemiş 47 Gerçek İnsanda Dış-Katman (Out-of-Fold) Kalibrasyonu (`N = 2.776`)

| Metrik (47 Katlı Nested LOPO-CV, Görülmemiş Gerçek İnsanlar) | Değer | Açıklama |
| --- | --- | --- |
| **Toplam Katılımcı / Oturum Sayısı** | **47 kişi / 2.776 oturum** | Her oturum yalnızca o kişinin eğitim dışında olduğu dış katmanda ölçüldü |
| **Havuzlanmış Doğrudan Geçiş (`< %85` · `low_risk`)** | **%85,19** | `%85` Step-Up kapısındaki gerçek insan yanlış alarm / ek doğrulama oranı (**`FPR@85% = %14,81`**) |
| **Kişi Başı Doğrudan Geçiş Ortalaması (`± SS` / Ortanca)** | **%85,16 ± %8,62** (Ortanca: **%86,54**) | Kişiler arası doğal davranış çeşitliliğini yansıtır |
| **Havuzlanmış `%95` Altında Kalma Oranı** | **%94,34** | `%95` Yüksek Risk kapısındaki gerçek insan yanlış alarm oranı (**`FPR@95% = %5,66`**) |
| **Havuzlanmış Ortanca Risk Yüzdesi (Kişi Başı Ort.)** | **%50,75** (**%49,92**) | Teorik ideal `%50,0` ECDF merkeziyle tam uyumlu kalibrasyon |

### 5.3 Gerçek Canlı Tarayıcı Koşuları ile Sentetik Testlerin Ayrı Ayrı Sonuçları

Gerçek tarayıcı kinematik ölçümleri [`research/measure_kinematics_live.ts`](../research/measure_kinematics_live.ts) betiği ile canlı yerel `/research` laboratuvarı (`Playwright Chromium`, `1280×800`, `D = 1509,4 px`) ve canlı yerel **Ollama `0.40.25` `qwen2.5:7b` (`845dbda0ea48`)** üzerinde çalıştırılmış, ham koordinat veya oturum kimliği içermeyen anonim özetleri [`research/live-kinematics-evidence.json`](../research/live-kinematics-evidence.json) dosyasına kaydedilmiştir. Sentetik birim/stres testi örnekleri bu canlı koşulardan tamamen ayrı tutulmuştur.

#### A. Gerçek Canlı Chromium + Yerel Ollama `Qwen2.5:7b` ve Playwright Koşuları (Ampirik Kanıt)

| Canlı Koşu Grubu (Kaynak: `live-kinematics-evidence.json`) | Benzersiz Örnek (`N`) | Katman Değerlendirmesi | Giriş Kipi (`Modality`) | Nested LOPO Ort. Risk (`± SS`) | `TPR @ %85` (Step-Up) | `TPR @ %95` (Yüksek Risk) | Nested `ROC-AUC` (`vs 2.776` İnsan) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Canlı `qwen2.5:7b` Görev Pencereleri** (`2` tam koşu × `3` görev: arama, form, oy; `10/10` doğrulanmış model çağrısı, `1533` giriş / `313` çıkış tokenı) | **6 görev** | `282` (`6×47`) | `mouse` | **%99,99 ± %0,016** *(Üretim: `%100,0`)* | **%100,0 (`6/6`)** | **%100,0 (`6/6`)** | **0.99850** |
| **Canlı `qwen2.5:7b` Tam Ziyaretleri** (`18.511 ms` ve `18.926 ms`, `seed=11`, tekrar `#1` ve `#2`) | **2 ziyaret** | `94` (`2×47`) | `mouse` | **%99,99 ± %0,024** *(Üretim: `%100,0`)* | **%100,0 (`2/2`)** | **%100,0 (`2/2`)** | **0.99820** |
| **Canlı Playwright Fare Botu Görevleri** (`semantic`, `pointer`, `reactive` × `3` görev) | **9 görev** | `423` (`9×47`) | `mouse` | **%99,99 ± %0,020** *(Üretim: `%100,0`)* | **%100,0 (`9/9`)** | **%100,0 (`9/9`)** | **0.99850** |
| **Canlı Playwright Fare Botu Ziyaretleri** (`semantic`, `pointer`, `reactive` tam ziyaret) | **3 ziyaret** | `141` (`3×47`) | `mouse` | **%99,97 ± %0,052** *(Üretim: `%100,0`)* | **%100,0 (`3/3`)** | **%100,0 (`3/3`)** | **0.99820** |
| **Birleşik Canlı Fare Otomasyonu Görevleri** (`6` Qwen + `9` Playwright görev penceresi) | **15 görev** | `705` (`15×47`) | `mouse` | **%99,99** | **%100,0 (`15/15`)** | **%100,0 (`15/15`)** | **0.99850** |
| **Canlı Playwright `keyboard` Botu** (`3` görev + `1` tam ziyaret, sıfır fare olayı, `25` klavye eylemi) | **4 pencere** | — | `keyboard_only` | **`insufficient_evidence` (`non_mouse_modality`)** | **4/4 V2'ye Devir** | **4/4 V2'ye Devir** | *Fare modeli kapsam dışı (V2 klavye sinyaline devredilir)* |

*Canlı `Qwen2.5:7b` Fiziksel Sapma Analizi:* Her iki gerçek `qwen2.5:7b` koşusunda da ajan toplam `18,5 – 18,9 sn` sürerek hız tabanlı `rules-v1` kuralını atlatmasına rağmen, tıklama başına yalnızca `1–2` sentetik `pointermove` üretmesi (`window_move_density = 0.30 – 0.39`, `-6.3σ` .. `-6.8σ`) ve fare tuşunu `~1.2 – 2.7 ms` basılı tutması (`click_hold_log_ms = 0.29 – 0.57`, `-9.0σ` .. `-10.7σ`) nedeniyle **6 görevin 6'sında da `%100,0` (`elevated_score`)** olarak yakalanmıştır.

#### B. Sentetik Birim ve 60 Hz Stres Testi Kıyaslamaları (Canlı Koşulardan Ayrı)

| Sentetik Test Grubu (Çoklu Tohumlu / Rastgeleleştirilmiş) | Benzersiz Örnek (`N`) | Katman Değerlendirmesi | Nested LOPO Ort. Risk (`± SS`) | `TPR @ %85` (Step-Up) | `TPR @ %95` (Yüksek Risk) | Nested `ROC-AUC` (`vs 2.776` İnsan) |
| --- | --- | --- | --- | --- | --- | --- |
| **Sentetik Birim Testi Qwen Fikstürü** (`synthetic_qwen_fixture`) | **1** | `47` | **%99,97 ± %0,050** | **%100,0** | **%100,0** | **0.99820** |
| **Sentetik 60 Hz Düz Çizgi Fare Botu** (`seeds 100..129`, sabit hız, anlık tıklama) | **30** | `1.410` | **%98,29 ± %0,402** | **%100,0** | **%100,0** | **0.98090** |
| **Sentetik 60 Hz Bezier + Sahte `85–115 ms` Basılı Tutma Botu** (`seeds 200..229`) | **30** | `1.410` | **%96,51 ± %0,381** | **%100,0** | **%89,86** | **0.96234** |
| **Sentetik 60 Hz Rastgele Titremeli (Jitter) + Sahte `80–110 ms` Basılı Tutma Botu** (`seeds 300..329`) | **30** | `1.410` | **%89,67 ± %1,573** | **%79,72** | **%23,05** | **0.89378** |
| **Birleşik 90 Sentetik 60 Hz Zorlayıcı (Adversarial) Yörünge** (`30 + 30 + 30`) | **90** | `4.230` | **%94,82** | **%93,24** | **%70,97** | **0.94567** |

### 5.4 `256` Ağaçta Hibrit Ağırlık Ablasyon Tablosu (`support_fraction = 0.85, max_samples = 256`)

| Ağırlık Yapısı (`α` MCD / `1-α` IF) | Görülmemiş İnsan `< %85` (`N=2.776`) | Görülmemiş İnsan `< %95` | Canlı `Qwen2.5:7b` (`N=6`) | Sentetik 60Hz Bezier (`N=30`) | Sentetik 60Hz Titremeli (`N=30`) | Sentetik 90 Zorlayıcı `ROC-AUC` |
| --- | --- | --- | --- | --- | --- | --- |
| **Saf Robust Mahalanobis (`α = 1.00`)** | `%84,47` | `%94,45` | `%99,96` | `%87,05` | `%83,57` | `0.89530` |
| **50/50 Hibrit (`α = 0.50`)** | `%84,33` | `%94,63` | `%100,00` | `%94,16` | `%87,18` | `0.93056` |
| **35/65 Hibrit (`α = 0.35`)** | `%84,40` | `%94,63` | `%100,00` | `%95,25` | `%88,27` | `0.93760` |
| **Üretim Seçimi (`α = 0.15` · `0.15 MCD + 0.85 IF`)** | **%84,37** | **%94,49** | **%100,00** | **%96,14** | **%89,30** | **0.94348** |
| **Saf Isolation Forest (`α = 0.00` + MCD Açıklama)** | `%84,65` | `%94,27` | `%100,00` | `%96,52` | `%89,88` | `0.94603` |

---

## 6. Alan Genellenebilirliği, Sınırlılıklar, Erişilebilirlik ve HumanPass V2 Birleşim Mimarisi

### 6.1 AdSERP Alan Genellenebilirliği (SERP Arama → Form Doldurma ve Oylama)
* **Alan Farkı (Domain Shift):** AdSERP veri seti masaüstü tarayıcıda (`1280×1024`) Google arama sonuç sayfalarını (SERP) inceleyen ve sonuç bağlantılarına tıklayan 47 gerçek kullanıcıdan toplanmıştır. HumanPass görevleri ise katalog araması, açılır liste/sayı alanı içeren form doldurma ve tek soruluk doğrulamalı oylama akışlarından oluşur.
* **Nasıl Azaltıldı?** Model sayfa düzenine, kaydırma miktarına veya toplam oturum süresine **bakmaz**; yalnızca bir hedefe tıklamadan hemen önceki `2.500 ms` yerel yaklaşma penceresindeki Fitts Yasası biyomekaniğini (`frenleme`, `hız CV`, `açı entropisi`, `tuş basılı tutma süresi`) ölçer. Fiziksel fare ile bir arama sonucuna tıklamakla bir form gönderme butonuna tıklamak benzer motor kontrol yasalarına tabidir.
* **Kalan Sınırlılıklar:** Çok yakın ardışık form elemanları arasındaki kısa mesafeli tıklamalarda (`< 30 px`) veya dizüstü trackpad kullanımında yaklaşma örnek sayısı masaüstü harici fareye göre daha düşük olabilir. Ayrıca rastgele gürültü ve sahte `80–110 ms` basılı tutma eklenmiş gelişmiş 60 Hz yörüngelerde `%85` kapısındaki yakalama oranı `%79,72`'ye (`%95` kapısında `%23,05`'e) düşmektedir; bu da fare kinematiğinin tek başına her gelişmiş taklidi `%100` yakalayamayacağını, klavye ritmi ve odak/görev geçmişiyle desteklenmesi gerektiğini kanıtlar.

### 6.2 Mobil, Dokunmatik ve Yalnızca Klavye Erişilebilirliği (`ModalitySummary` & V2 Devri)
Fare kinematiği modeli yalnızca **fiziksel fare/trackpad (`primaryModality === "mouse"`)** etkileşimleri için geçerlidir. Dokunmatik ekran (`pointerType === "touch"`), kalem (`"pen"`) veya ekran okuyucu / yalnızca klavye (`Tab` + `Enter`/`Space`, `MouseEvent.detail === 0`) kullanan gerçek insanların yanlışlıkla bot sayılmasını önlemek için `kinematics-collector.ts` ve `adserp-anomaly.ts` içinde **Giriş Kipi Kapısı (Input Modality Gate)** kurulmuştur:
* `primaryModality` değeri `"touch"`, `"pen"` veya `"keyboard_only"` olduğunda model **skor üretmeyi reddeder** ve temiz biçimde `state: "insufficient_evidence"`, `reasonCode: "non_mouse_modality"` döndürür.
* Böylece üst seviye **HumanPass V2** karar motoru:
  * `modality === "mouse"` olduğunda AdSERP gerçek insan referanslı kinematik yüzdelik skorunu (`8` biyomekanik özellik) V2 sinyalleriyle birleştirir,
  * `reasonCode === "non_mouse_modality"` olduğunda ise bu dalı pas geçip değerlendirmeyi tamamen V2'nin **klavye ritmi, dokunmatik hareket, kaydırma, odak/görünürlük ve görev geçmişi** sinyallerine yönlendirir.
* Ayrıca V2'nin mevcut `100 ms` özet pencereleri bu 8 mikro-kinematik özelliği (özellikle `angle_entropy`, `deceleration_ratio` ve `mousedown–mouseup` basılı tutma süresini) tam üretmeye yetmediği için, tarayıcı içinde çalışan `createKinematicsCollector()` ham koordinatları dışarı çıkarmadan bu 8 boyutsuz sayıyı doğrudan istemcide özetleyip V2 telemetrisine tek bir hafif nesne olarak ekleyecek şekilde tasarlanmıştır.

---

## 7. Dosya Yapısı, Gizlilik ve `1e-9` Python ↔ TypeScript Sayısal Eşliği

`enes/adserp-model` dalında mevcut uygulama dosyalarına dokunulmadan aşağıdaki modüler yapı kurulmuştur:

1. **[`research/adserp_evaluate.py`](../research/adserp_evaluate.py) ve [`research/adserp-evaluation-summary.json`](../research/adserp-evaluation-summary.json):** 47 katlı Nested LOPO-CV, 5 katlı iç `GroupKFold` 90 hiperparametre taraması (`21.150` iç + `4.230` dış değerlendirme), ablasyon tablosu ve canlı vs. sentetik ayrım metriklerini sıfırdan üreten yeniden üretilebilir değerlendirme kodu ve anonim çıktısı.
2. **[`research/adserp_train.py`](../research/adserp_train.py) ve [`lib/risk/adserp-model.json`](../lib/risk/adserp-model.json) (`783,7 KB`):** Sabitlenmiş metrik içermez; doğrulama özetini dinamik okur, 47 katılımcının `2.776` oturumu üzerinde `MinCovDet + 256 Ağaçlı IsolationForest + 1001-ECDF` modelini eğitir, dışa aktarım sırasında yerel `scikit-learn` Cython `score_samples` ve `mahalanobis` çıktılarıyla tüm `2.776` oturumda **`< 1e-12` maksimum mutlak hata** öz-doğrulamasını zorunlu kılar ve yuvarlanmamış `float64` JSON olarak kaydeder.
3. **[`research/measure_kinematics_live.ts`](../research/measure_kinematics_live.ts) ve [`research/live-kinematics-evidence.json`](../research/live-kinematics-evidence.json):** Canlı Chromium + yerel Ollama `qwen2.5:7b` (`2` tam koşu / `6` görev) ve Playwright botlarının (`semantic`, `pointer`, `reactive`, `keyboard`) gerçek tarayıcı kinematiklerini ham koordinat veya oturum kimliği olmadan yakalayan ölçüm betiği ve anonim kanıt dosyası.
4. **[`lib/study/kinematics-collector.ts`](../lib/study/kinematics-collector.ts):** Tarayıcı içinde `pointermove`, `pointerdown`, `pointerup`, `keydown` ve `click (detail===0)` olaylarını dinler; `finishWithModality()` çağrıldığında yalnızca 8 boyutsuz kinematik özelliği ve `ModalitySummary` özetini döndürüp ham `(x, y)` koordinatlarını RAM'den anında siler (**Privacy-by-Design**).
5. **[`lib/risk/adserp-anomaly.ts`](../lib/risk/adserp-anomaly.ts):** Saf TypeScript içinde `< 0,5 ms` sürede giriş kipi kontrolünü (`non_mouse_modality`), `Robust Mahalanobis + 256 Ağaçlı Isolation Forest + 1001-ECDF` yüzdelik skorunu ve Türkçe en belirleyici 3 fiziksel açıklamayı hesaplar.
6. **[`app/api/research/anomaly/route.ts`](../app/api/research/anomaly/route.ts) ve [`app/research/anomaly/page.tsx`](../app/research/anomaly/page.tsx):** Katı şema doğrulamalı (`POST /api/research/anomaly`, koordinat sızıntısında HTTP `400`) değerlendirme uç noktası ve canlı `Qwen2.5:7b` vs. sentetik profilleri ve klavye/dokunmatik V2 devir durumunu gösteren etkileşimli `/research/anomaly` laboratuvar arayüzü.
7. **[`tests/study/adserp-anomaly.test.ts`](../tests/study/adserp-anomaly.test.ts):** Canlı vs. sentetik Qwen testleri, dokunmatik/klavye `non_mouse_modality` devir testleri, gizlilik sınır testleri ve `HUMANPASS_CHECK_PYTHON=1` ile **8 özelliğin tamamı, `MinCovDet` skoru, `256` ağaçlı `IsolationForest` skoru, birleşik `hybridScore`, `riskPercentile` ve `automationScore` için `1e-9` Python ↔ TypeScript tam sayısal eşlik testi**.
