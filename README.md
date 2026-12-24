# Günlük Tarayıcım

Telefondan kullanılan kişisel bir uygulama: kamu iş ilanları (enerji sistemleri, veteriner hekim, sismik navigatör, işçi ve kura alımları), başvuru sonuçlarının takibi, Malatya arsa ihaleleri, günlük haberler (gündem, enerji, sismik, Malatya), veteriner ve kişisel gelişim dersleri, günlük İngilizce.

- `site/`: uygulamanın kendisi (HTML, CSS, JavaScript).
- `data/`: içerikler.
- `tara.js` ve `.github/workflows/gunluk.yml`: her sabah 09:40'ta (Türkiye saati) GitHub Actions çalışır. Haberleri ve ilanları internetten toplar (Bing / Google Haberler, USGS, AFAD), Google Gemini ile Türkçe özetler, dersleri yazar, `data/` klasörüne kaydeder, siteyi yayınlar ve ntfy ile telefona bildirim gönderir.
  - Gemini anahtarı depo sırrı olarak durur: Settings → Secrets and variables → Actions → `GEMINI_API_KEY`. Anahtar yoksa sadece haber başlıkları toplanır.
  - Elle çalıştırmak için: Actions → Günlük tarama → Run workflow. Bugünün dosyası zaten varsa o bölüm atlanır.
- `build.js` ve `.github/workflows/yayinla.yml`: her yüklemede siteyi GitHub Pages'te yayınlar.
- `GOREV.md`: aynı taramanın Claude bulut görevi için yazılmış talimatları (ücretli Claude planı olursa kullanılabilir).

`data/kullanici.json` (başvuru işaretleri) ve `data/moduller.json` (eklenen tarayıcılar) telefondan yazılır; tarama bunları sadece okur.
