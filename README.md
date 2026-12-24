# Günlük Tarayıcım

Telefondan kullanılan kişisel bir uygulama: kamu iş ilanları (enerji sistemleri, veteriner hekim, sismik navigatör, işçi ve kura alımları), başvuru sonuçlarının takibi, Malatya arsa ihaleleri, günlük haberler (gündem, enerji, sismik, Malatya), veteriner ve kişisel gelişim dersleri, günlük İngilizce.

- `site/`: uygulamanın kendisi (HTML, CSS, JavaScript).
- `data/`: içerikler. Her sabah 10:00'da (Türkiye saati) bulutta çalışan Claude görevi günceller.
- `GOREV.md`: sabah görevinin talimatları.
- `build.js` ve `.github/workflows/yayinla.yml`: her yüklemede siteyi GitHub Pages'te yayınlar.

`data/kullanici.json` (başvuru işaretleri) ve `data/moduller.json` (eklenen tarayıcılar) telefondan yazılır.
