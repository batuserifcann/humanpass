# Yerel otomasyon ölçümü · scripted-v1

**20 ziyaret, 60 karar, 20 kaydedilmiş örnek oy.** Her oy ek kontrol gerektirdi ve bütün tarifler aritmetik soruyu çözdü. Bu gözlem, bir otomasyonun da doğrulamayı tamamlayabildiğini gösterir. İnsanların davranışı veya doğruluk oranı ölçülmedi.

## 22 Aralık 2026, ajan değişikliklerinden sonra scripted kontrol

Can Batu, `8d27d3fb6a8153aa2f0db4ce4cee56fe1b9438b6` kaynak arşivinde 20:40:21 UTC'de yeni bir ölçüm başlattı. Yerel bağımlılıkların kopyası kullanıldı. macOS arm64, Node 22.20.0, başsız Chromium ve üretim derlemesinde `scripted-v1` planı uygulandı. Bu deneme, temiz kurulum kontrolünden ayrıdır.

| Tarif | Ziyaret | Ek doğrulama kararı | Yetkiyle kaydedilen oy | Görev medyanı |
| --- | ---: | ---: | ---: | ---: |
| semantic | 5/5 | 15/15 | 5/5 | 243 ms |
| keyboard | 5/5 | 15/15 | 5/5 | 220 ms |
| pointer | 5/5 | 15/15 | 5/5 | 222 ms |
| reactive | 5/5 | 15/15 | 5/5 | 212 ms |
| Tümü | 20/20 | 60/60 | 20/20 | 223 ms |

Kararları, işlem bağlarını ve raporu aynı kayıttan yeniden hesapladık. Kanıt SHA-256 değeri iki okumada da `61af547c20d52b0a5797dfc94f4acc99492a1e5bb1d2023e816a0cc526ced945` oldu. Enes’in aynı kaynak sürümünde farklı bir bilgisayarda bildirdiği [iki yerel ajan koşusu](ajan-vakasi.md) bu tabloya dahil değildir.

## 22 Aralık 2026, raporun temel ölçümü

Kaynak `46a01738e872309a632d6fcc562ba1fa985f1470`, başlangıç 09:57:35 UTC. Apple M2, 16 GiB, macOS arm64, Node 22.20.0, npm 11.11.0 ve başsız Chromium 148.0.7778.96. [Üretim koşusu ve yeniden okuma](study-methods.md) aynı makinede başarıyla bitti. Kaynak ZIP'i yeni bir alt dizine açıldı ve bağımlılıklar `npm ci` ile kuruldu. Next.js üst dizindeki kilit dosyasını da algıladı. Bu koşu bağımsız kurulum kanıtı olarak kullanılmadı.

Kanıt SHA-256 `4716450a03fc895575ee53023fbd0b4b1f9a965a9ece9f28e321a344f72f90f6`. Aynı planı, veritabanını ve günlükleri tekrar okuyan komut kararları, işlem bağlarını, oyları ve raporu doğruladı. Kaynak ZIP'inin özeti ayrıdır.

| Tarif | Tamamlanan ziyaret | Karar | Görev medyanı (ms) | Ek kontrolle kaydedilen oy |
| --- | ---: | ---: | ---: | ---: |
| semantic | 5/5 | 15/15 | 225 | 5/5 |
| keyboard | 5/5 | 15/15 | 217 | 5/5 |
| pointer | 5/5 | 15/15 | 241 | 5/5 |
| reactive | 5/5 | 15/15 | 225 | 5/5 |
| Tümü | 20/20 | 60/60 | 225 | 20/20 |

Sunucuda görev başına istek medyanı 2 idi. 60 kararın tamamı `needs_verification` oldu. Düşük risk, yetersiz kanıt, kayıtsız görev ve başarısız ziyaret sayıları sıfırdı. Veritabanındaki 20 oy ve tüketilen 20 yetki yeniden denetimle uyumluydu.

### Aynı kararın iki gerekçesi

| Görev | Süre medyanı (ms) | Kararsız skor | Yüksek skor | Karar |
| --- | ---: | ---: | ---: | ---: |
| Katalog araması | 245,5 | 19 | 1 | 20 |
| Kurmaca form | 240,5 | 20 | 0 | 20 |
| Örnek oy | 137,5 | 0 | 20 | 20 |
| Tümü | 225 | 39 | 21 | 60 |

Bu ek dökümde aynı kapalı SQLite kaydındaki `study_decisions_v1` satırları, `task_id` ve `decision_json` içindeki ilk gerekçe koduna göre salt okunur olarak sayıldı. `ambiguous_score` ve `elevated_score` aynı karara yol açtı. Yalnız oy adımında soru gösterildi. Tüm oylar yüksek skor bandındaydı. Görev türü ve sırası birlikte değiştiği için farkın nedenini bu deneyle ayıramıyoruz.

## 21 Aralık 2026 ölçümü (önceki sürüm)

- Kaynak `a0709e770bb6698c9d838fc2510880dc399cd087`, Node 22.20.0, npm 11.11.0, macOS arm64, başsız Chromium. Başlangıç 21 Aralık 2026 21:21:15 UTC.
- [Ölçüm komutu ve yöntem](study-methods.md) · `npm run study:benchmark`. Üretim derlemesi, yerel sunucu ve yeni SQLite dosyası. Görev sürümü 1, politika `rehearsal-v1`, kural `rules-v1`, eşikler 0,20 ve 0,50. Tohumlar 11, 29, 47, 83 ve 101.
- Plan, SQLite ve sıralı günlük özetleri üzerinden SHA-256 `75c4f6ed6856b9f3f72b32d3e246972da6bf7572ba35ebbf4933527a40967884`. Aynı kaynak ve yerel kanıtlarla çevrimdışı tekrar raporla eşleşti. Ziyaret kimlikleri, çerezler ve ham kanıt paylaşılmadı.

| Tarif | Tamamlanan ziyaret | Karar | Görev medyanı (ms) | Ek kontrolle kaydedilen oy |
| --- | ---: | ---: | ---: | ---: |
| semantic | 5/5 | 15/15 | 222 | 5/5 |
| keyboard | 5/5 | 15/15 | 216 | 5/5 |
| pointer | 5/5 | 15/15 | 226 | 5/5 |
| reactive | 5/5 | 15/15 | 222 | 5/5 |
| Tümü | 20/20 | 60/60 | 222 | 20/20 |

Görev medyanları aramada 259,5 ms, formda 225 ms, oyda 122,5 ms olarak ölçüldü. Her görev türünde 20 gözlem vardı. Görev başına sunucu istek sayısının medyanı 2 idi. Süreler, tarayıcıdaki görev başlangıcından gönderim niyetine kadardır. Model çıkarım süresi veya sunucu gecikmesi olarak okunamaz.

### Önceki koşunun kararları ve yorum sınırları

- 60 `needs_verification`, 0 `low_risk`, 0 `insufficient_evidence`. Eksik karar ve başarısız ziyaret yok. Yalnız son görev oy yazdığı için 20 ek kontrol yapıldı. Yeniden hesaplanan kararlar ve tüketilen yetkiler kayıtlarla eşleşti.
- Aynı karar dört tarifte de görüldü. Bu örneklemde durum etiketi tarifleri ayırmadı. Tek sınıf, paylaşılan araçlar, beş tekrar ve tek makine genellemeyi sınırlar. Bu sonuç bir tespit doğruluğu, bot engelleme oranı veya insan olasılığı değildir.
- Eksik kanıt, tekrar, yanlış yanıt, iptal ve ağ kesintisi ayrı regresyon senaryolarıdır. Yukarıdaki sayılara dahil edilmedi. Sentetik ML testleri de ayrı tutuldu.
- Bu eski ölçümde ajan durumu `not_run` idi. İnsan verisi yok. Scripted kayıtları ajan gibi yorumlanamaz. G1–G3 geçilmedi. İnsan yanlış alarmı, PR-AUC ve insan–bot başarımı hesaplanamaz.
