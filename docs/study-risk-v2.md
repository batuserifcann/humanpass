# Risk V2 R40 yerel operatör kılavuzu

## Kapsam

V1 web her zaman açık ve tek yetkili karardır. V2 çevrimdışıdır, V1'i değiştirmez. `independent` varsayılan kapalı, yalnız R38 sonrası tarayıcısız CLI'dır. G1, G2, G3 dışarıdadır. Bileşenler izole kalır, insan verisi ve model eğitimi yoktur. `lowBelow=0.35`, `highAt=0.7`, `flagAt=0.5`, `historyCap=0.05` (`lab-v2-1`) deneyseldir, değişmez, rampalar kalibre değildir. Eksik kanıt `insufficient`, dışlananlar `excluded`, sınır kaybı `boundary_loss` olur, varsayılan puanla doldurulmaz.

## Gölge

3117 portu boş olmalı, kökte sırayla çalıştırın. `id` son satırdaki UUID'dir. `--capture` bir kez yazar, sonra `--capture` olmadan salt okunur iki kez çalışır. Geçici dosyalar karşılaştırılır, kayıt ve eski raporlar ezilmez.

    npm run build
    node_modules/.bin/ts-node -P scripts/tsconfig.research.json scripts/run-risk-v2.ts
    id="SON_SATIRDAKI_UUID"
    export HUMANPASS_RISK_MODE=shadow HUMANPASS_STUDY_PHASE=rehearsal HUMANPASS_MEASUREMENTS=1 HUMANPASS_BLIND=0 HUMANPASS_G3=''
    tmp=$(mktemp -d)
    node_modules/.bin/ts-node -P scripts/tsconfig.research.json scripts/report-risk-v2.ts "$id" --capture
    node_modules/.bin/ts-node -P scripts/tsconfig.research.json scripts/report-risk-v2.ts "$id" > "$tmp/rapor-1.json"
    node_modules/.bin/ts-node -P scripts/tsconfig.research.json scripts/report-risk-v2.ts "$id" > "$tmp/rapor-2.json"
    diff -u "$tmp/rapor-1.json" "$tmp/rapor-2.json"

Rapor salt okunur `consent_active=1` okur, iki JSON özdeş olmalı. Başarı 50 oturum, 150 karar, ziyarette üç karar ve sıfır hata, geçersiz, eksik geçmiş ister, yoksa çıkış 1'dir. `plan.json` `source` birebir `sourceDigest()`, sürüm `lab-v2-1`, `study_source` tek `rehearsal` olmalı. Kod/matris değişirse yeni çalışma açın.

## Ölçüm

`measure-risk-v2.ts` R38 kapısı öncesi V1'e karşı V1+V2 CPU ve heap ölçer. Sonuçlar bütçesizdir, kalibrasyon veya canlı hız kanıtı sayılmaz.

    node_modules/.bin/ts-node -P scripts/tsconfig.research.json scripts/measure-risk-v2.ts
    npm run measure:paired

## R38 kapısı

R38 sekiz ölçüttür. Operatör her birini doğrulayıp özel yerel `<gate-file>` dosyasını elle doldurur. Dosya paylaşılmaz, depoya girmez, hazırlığı yetki vermez, `sourceDigest()` değişince geçersizdir. Biçim `{source,version,checks}` olup `source` tam 64 hex `sourceDigest()`, `version` `lab-v2-1`'dir. `checks` içinde `consistency`, `explanation`, `missing`, `transaction`, `devices`, `inputs`, `performance`, `comparison` birer kez bulunur. `name` bu addır, `status` varsayılan `not_run`, `evidence` boştur. Yalnız doğrulanan `passed` olur, en az 10 karakterlik açıklayıcı `evidence` yazılır.

## Bağımsız

Sekiz ölçüt geçmeden çalışmaz. G3, paid, agent ortam değişkenleri boş/kapalı olmalı, tarayıcı kullanılmaz.

    unset HUMANPASS_STUDY_DB
    export HUMANPASS_RISK_MODE=independent HUMANPASS_STUDY_PHASE=rehearsal HUMANPASS_MEASUREMENTS=1 HUMANPASS_BLIND=0 HUMANPASS_G3=''
    node_modules/.bin/ts-node -P scripts/tsconfig.research.json scripts/independent-risk-v2.ts "<gate-file>"
    id="URETILEN_UUID"
    node_modules/.bin/ts-node -P scripts/tsconfig.research.json scripts/audit-independent-risk-v2.ts "$id"
    node_modules/.bin/ts-node -P scripts/tsconfig.research.json scripts/audit-independent-risk-v2.ts "$id"

Veri `data/independent/UUID` altına yazılır, üretilen UUID `id` içine atanır. Senaryo 25 doğal vaka (`touch`, `pen`, `keyboard`, `fast`, `slow` beşer), `comparator=true` ile 5 `math` ve 3 terminal vakadır.

## Dokunuş

Tek dokunuş (`press`) yetersiz kanıttır, `insufficient` olur ve doğrulama `null` skorla sonuçlanır, yetki vermez. Doğal `touch` `press`, `release`, `activate` taşır, tek tekrar `retryAt=1`'dir. Üç yanlış yanıt her başarısız ziyareti bitirir. `failAt` 0, 1, 2'dir, `retryAt` yoktur, durdurma terminaldir, kalan adımlar geçmiş sayılmaz.

## Test

`risk-v2-*.test.ts`, `risk-v2-privacy.spec.ts` ve `verification.spec.ts` testleridir. `tests/fixtures/verification-page.tsx` ile `tests/fixtures/playwright.verify.config.ts` yalnız izole kaynak kopyasına `app/check-v2/page.tsx` ve kök `playwright.verify.config.ts` olarak kopyalanır, ürüne eklenmez. Orada `playwright test --config playwright.verify.config.ts` çalıştırılır. `tests/fixtures/playwright.privacy.config.ts` gizlilik testi `data/measurements` altında taze UUID klasörü ve gölge ortam ister. `HUMANPASS_MEASUREMENT_RUN` ile `HUMANPASS_RESEARCH_RUN` aynı UUID'ye, `HUMANPASS_STUDY_DB` bu klasördeki `study.sqlite` yoluna eşitlenir.

## Şablon ve veri

Toplu, anonim şablon `tarih`, `ortam`, `mod`, `version`, `source`, `gozlem`, `durumlar`, `gate`, `sinirlilik` alanlarını taşır. `<...>` içine gerçek gözlem yazılır, sonuç uydurulmaz. Kişisel veri, ham paket, oturum kimliği, özel kanıt konmaz. Payda `shadow` için `plan` olan 50 ziyaret, 150 karardır. `independent` için o çalışmanın gerçek vaka ve karar sayılarıdır. `sinirlilik` kalibrasyon, doğruluk, canlı performans, güvenlik ve etkinlik iddiası olmadığını belirtir. Veri `data/measurements/<id>` içinde yalnız yerelde kalır, paylaşılmaz. Rıza silinirse yerel veri silinir. Rıza değişince `consent_active=1` 50 ziyareti sağlamayıp hata verebilir, koruma gevşetilmez. V1 dönüşü `unset HUMANPASS_RISK_MODE HUMANPASS_STUDY_PHASE HUMANPASS_MEASUREMENTS HUMANPASS_BLIND HUMANPASS_G3` ve `npm run test:lab` çalıştırmaktır.
