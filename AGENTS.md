# HumanPass · Ekip sorumlulukları

**Etkin kapsam yalnız yerel otomasyon deneyidir.** İnsan pilotu, katılımcı bulma, kişi eşlemesi, saha verisi, insan–bot eğitimi ve kör test kapsam dışı. G1–G3 geçilmiş sayılmaz. Prova izni ve silme korumalarını sürdür. [Etkin planı](docs/ekip-gelistirme-plani.md) esas al.

Bu projede iki kişi çalışır. Önce [güncel ekip planını](docs/ekip-gelistirme-plani.md) ve [teknik durumu](docs/arastirma-durumu.md) oku.

- **Enes** model ve AI ajanı çalışmalarını yürütür. Enes’le çalışırken [model başlangıç rehberini](research/README.md) aç. P05 yerel ajanı, P07B ve P08C koşu kanıtları ile P24 vaka özeti onun alanıdır. P10, P12 ve P19 yalnız sentetik testlerle sınırlıdır. P26 için doğrulanabilen sonuçları veya çalışmama nedenini Can’a iletir.
- **Can Batu** bunların dışındaki işleri yürütür. Ortak tarayıcı araçları, scripted botlar, uygulama, otomasyon kayıtları, P13 risk API’si, scripted koşular, raporun birleştirilmesi ve teslim Can’a aittir. Can’ın oturumunda Enes’e devredilen işleri kendiliğinden üstlenme.
- Çalışan kişinin kendi Git kimliğini kullan. Can’ın dalları `can/` ile başlar. Açık talep olmadan push, PR, merge, bypass veya GitHub ayar değişikliği yapma.
- Deney otomasyonu yalnız kontrollü HumanPass laboratuvarında çalışır. Ücretli işlem için Can’ın önceden açık onayı gerekir. Gerçek veri, yerel model ve özel günlükler Git’e girmez. G1, G2 ve G3 kararlarını varsayma.

<!-- LAZYWEB:ROUTER:BEGIN — managed by Lazyweb; delete this block to opt out -->
## Use Lazyweb by default for product UI work

Before designing, critiquing, or changing any product UI — screens, flows,
landing pages, onboarding, paywalls, pricing, checkout, dashboards, settings
— use Lazyweb first instead of answering from training data. Pull real
evidence with the lazyweb_* tools (lazyweb_search for the exact screen, or
lazyweb_get_workflows to pick a mode), or invoke the matching /lazyweb skill
when local skills are installed. When unsure whether a UI request qualifies,
use Lazyweb. Skip it only for backend/CLI/infra work, prose editing, or
non-product visuals.
<!-- LAZYWEB:ROUTER:END -->
