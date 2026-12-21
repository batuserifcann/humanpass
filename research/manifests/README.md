# Yerel veri ve kabul işlemleri

Etkin yol [yerel otomasyon ölçümüdür](../../docs/study-methods.md). İnsan ve kör test veri işlemleri bu sürümde kullanılmaz. Aşağıdaki sentetik testler bağımsız çalışır.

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

## Arşiv

Katılımcılı çalışmanın özel veri, eğitim ve kör değerlendirme talimatları Git geçmişinde `5c252db:research/manifests/README.md` altında saklıdır. Bu deneyde kullanılmaz.
