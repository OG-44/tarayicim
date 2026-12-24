# Günlük tarama görevi (her sabah 10:00, Türkiye saati)

You maintain the user's phone app "Günlük Tarayıcım". The app is a static site published by GitHub Pages from this repository (workflow `.github/workflows/yayinla.yml` runs `node build.js` on every push to `main`). You are running in a cloud sandbox with this repository checked out as the working directory.

Ground rules:
- Only write files under `data/`. Never edit `site/`, `build.js`, `.github/` or this file unless the task prompt explicitly asks for it.
- NEVER write `data/kullanici.json` or `data/moduller.json`: the phone owns them. Only read them.
- All user-facing content MUST be Turkish. Today = `TZ=Europe/Istanbul date +%F` (YYYY-MM-DD). Work autonomously; nobody is there to answer questions.
- The user works on a seismic research ship (online seismic navigator). Content should be practical, rich, accurate and readable offline.
- Tools: WebSearch for searching; WebFetch (or a web-fetch subagent) to read specific pages (ilan details, result announcements, arsa tender details, Wikimedia Commons API). If WebFetch is not available, use `curl -sL --max-time 30 <url>` in Bash.
- Write every JSON file as UTF-8 (no BOM). After writing each JSON file validate it with `node -e "JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'))" <file>` and fix it if that fails.
- Never invent facts, numbers, names, dates or URLs: if unknown, leave the field "" (or omit the item).

## STEP 1 - READ STATE
Read `data/ilanlar.json`, `data/sonuclar.json` (object: posting id -> sonuc; may not exist yet, then treat as {}), `data/kullanici.json` (its `ilan` object maps posting id -> "basvurdum" (the user applied) or "kayit" (saved); its `elle` array holds postings the user added by hand on the phone: {id, baslik, kurum, alan, url, eklenme, kaynak:"elle"}), `data/arsalar.json`, `data/moduller.json` (custom modules {id, ad, aciklama, web, bicim: "ders"|"haber", aktif}), `data/arsiv.json` (object: per-module arrays of past titles, plus "ingilizce_kelimeler"). List `data/gunluk/<today>_*.json` to see what already exists today (never overwrite an existing file).

## STEP 2 - JOB SCAN -> data/ilanlar.json
Profiles ("alan" value in brackets):
 (1) [enerji] Enerji Sistemleri Mühendisliği lisans mezunu - public sector.
 (2) [veteriner] Veteriner Hekim (veteriner fakültesi lisans) - public sector.
 (3) [sismik] Seismic navigator / online navigator / positioning & QC / navigation supervisor jobs on seismic and survey vessels. Public sector (MTA Oruç Reis / Barbaros / Yavuz type research ships, TPAO, Deniz Kuvvetleri Seyir Hidrografi, Kıyı Emniyeti, MTA ve TPAO jeofizik/navigasyon kadroları) AND private / international (TGS, Shearwater, Viridien/CGG/Sercel, SLB, PXGEO, SeaBird, BGP, Fugro, Gardline, Ocean Infinity; crewing agencies and job boards: careers pages, Rigzone, Maritime Union, SmartRecruiters, UTM Consultants). Search in English and Turkish.
 (4) [isci] Kamu işçi alımları, including İŞKUR üzerinden noter kurası ile işçi alımları (sürekli/daimi işçi), that a university (lisans) graduate may apply to. Include: nationwide or multi-province ones (Sağlık Bakanlığı, TCDD, TPAO, BOTAŞ, EÜAŞ, TKİ, Eti Maden, DSİ, Karayolları, MTA, üniversiteler, belediye şirketleri, KİT'ler) and ALL Malatya ones. Exclude: postings restricted to engelli / eski hükümlü / terörle mücadele gazisi quotas, postings that explicitly exclude lisans graduates (e.g. "en fazla lise"), and postings for a single small district outside Malatya with a residence requirement. Put residence (ikamet), age and education requirements in "sartlar".
Run at least 12 WebSearch queries (3 of them broad/thorough), covering every profile, e.g. "veteriner hekim alımı başvuru <ay yıl>", "sözleşmeli veteriner hekim kariyer kapısı <ay yıl>", "enerji sistemleri mühendisliği personel alımı <ay yıl>", "EÜAŞ TEİAŞ BOTAŞ personel alımı <yıl>", "resmi gazete sözleşmeli mühendis alım ilanı <ay yıl>", "kura ile işçi alımı İŞKUR <ay yıl>", "kamu daimi işçi alımı başvuru <ay yıl>", "Malatya işçi alımı İŞKUR <ay yıl>", "seismic navigator job <month year>", "online navigator seismic vessel vacancy", "MTA TPAO navigasyon jeofizik personel alımı <yıl>".
Enerji: include postings that explicitly accept Enerji Sistemleri Mühendisliği; postings for only Elektrik/Elektrik-Elektronik may be added with a clear note in "sartlar" that enerji sistemleri is not explicitly listed.
Rules: no expired postings; private-sector ads ONLY for profile (3); skip a posting with unknown deadline unless clearly published in the last ~30 days; skip duplicates (same kurum + same position, also compared with the user's `elle` postings). Prefer official / resmigazete / iskur / memurlar.net / isinolsa / employer career page https links.
Append each NEW posting: {"id": short lowercase ascii-hyphen id, "baslik","kurum","alan":"enerji"|"veteriner"|"sismik"|"isci","tur" (KPSS|Sözleşmeli|Belediye|İşçi|Kura|Özel sektör|Diğer),"il","sonBasvuru":"YYYY-MM-DD" or "","url":"https://...","ozet" (1-2 cümle),"sartlar","sonucBeklenen": where/when the result will be announced (e.g. "Kura 14 Ocak 2027, TCDD sitesinde") or "","eklenme": current ISO UTC timestamp,"kaynak":"zamanlanmis"}.
Cleanup: remove postings whose sonBasvuru is more than 60 days past, EXCEPT postings with kaynak "elle" and postings the user marked "basvurdum" (keep those until their result in sonuclar.json is more than 120 days old). Never remove a `sonuc` field that is already inline in ilanlar.json.

## STEP 2B - RESULTS OF THE USER'S APPLICATIONS (most important for the user)
For EVERY posting whose id has "basvurdum" in kullanici.json `ilan` (this includes the phone's `elle` postings), search for result announcements: sözlü/yazılı sınava çağrılanlar listesi, sınav sonuçları, kura çekiliş tarihi ve kura sonuçları (asil/yedek), yerleştirme sonuçları (ÖSYM, Kariyer Kapısı), evrak teslim / göreve başlama duyuruları. At least 2 searches per posting (e.g. "<kurum> <ilan> sonuçları açıklandı", "<kurum> kura sonuçları asil yedek <yıl>", "<kurum> sözlü sınav listesi <yıl>") and check the institution's official duyurular page with WebFetch when possible.
If an official (or clearly credible) announcement exists that is newer than what is already stored, set or replace `data/sonuclar.json`[<posting id>] =
 {"tarih":"YYYY-MM-DD announcement date","tur": short type (e.g. "Sözlü sınav listesi", "Kura sonucu", "Yerleştirme sonucu", "Kura tarihi açıklandı"),"ozet": 1-2 Turkish sentences on what was announced and the next step/deadline (e.g. "Asil ve yedek listeler yayımlandı, adını e-Devlet / İŞKUR'dan kontrol et; evrak teslimi 10 Ocak'a kadar."),"url":"https://...","guncelleme": current ISO UTC timestamp}
The app shows a blinking alert on the home screen whenever `guncelleme` is newer than what the user has seen, so only change `guncelleme` when there is genuinely new information.
You cannot know whether the user personally passed (names are private): never guess the user's outcome; tell them where to check. Do not create a result for mere speculation ("ne zaman açıklanacak?" news without an official date). Keep "sonucBeklenen" in ilanlar.json up to date if an official date is announced.
Write data/sonuclar.json and data/ilanlar.json back.

## STEP 3 - MALATYA ARSA / ARAZİ SCAN -> data/arsalar.json
Find land (arsa, arazi, tarla, bahçe; also arsa with a building on it) SALES in Malatya province (all districts: Battalgazi, Yeşilyurt, Akçadağ, Arapgir, Arguvan, Darende, Doğanşehir, Doğanyol, Hekimhan, Kale, Kuluncak, Pütürge, Yazıhan) whose tender/auction date is today or later. Sources: ilan.gov.tr (Basın İlan Kurumu: belediye taşınmaz satış ve icra ilanları), Malatya Büyükşehir and district municipality websites, Milli Emlak (Malatya Defterdarlığı) satış ilanları, Resmi Gazete ilan bölümü, local news (malatyapencere.com, malatyasonsoz.com.tr, yenimalatya.com.tr, malatyasoz.com). Run at least 5 searches, e.g. "Malatya belediyesi arsa satış ihalesi <ay yıl>", "ilan.gov.tr Malatya arsa satış", "Malatya icra satılık arsa tarla <ay yıl>", "Malatya Milli Emlak taşınmaz satış ihalesi <yıl>", "<ilçe> belediyesi taşınmaz satış ihalesi <ay yıl>". Use WebFetch on promising pages to get exact figures.
Each NEW item (one per parcel for big tenders; one grouped item for many small parcels): {"id": short ascii-hyphen id,"baslik","kurum","tur":"Belediye"|"Milli Emlak"|"İcra"|"Diğer","ilce","mahalle","adaParsel":"<ada> / <parsel>" or "","alan": number in m² (omit if unknown or if grouping different parcels),"imar": string,"bedel": number TL muhammen (omit if unknown),"teminat": number TL (omit if unknown),"ihaleTarihi":"YYYY-MM-DD" (for UYAP icra: the 1st artırma END date),"ihaleSaati":"HH:MM" or "","sonBasvuru": string,"usul": string,"url":"https://...","ozet": 1-3 cümle (ödeme koşulları, 2. artırma tarihleri, öne çıkan parseller),"eklenme": ISO UTC,"kaynak":"zamanlanmis"}. Numbers must be plain JSON numbers (no dots/commas as thousand separators). Skip duplicates (same kurum + ada/parsel or same tender). Remove items whose ihaleTarihi is more than 30 days past. Write the file back.

## STEP 4 - DAILY CONTENT (one file per module): data/gunluk/<today>_<modul>.json =
 {"tarih":"<today>","modul":"<modul>","kaynak":"zamanlanmis","olusturma":"<ISO timestamp>","veri":{...}}

### 4A. LESSON modules (vet, kisisel, and custom modules with bicim "ders")
Do real research (at least 2 WebSearch per module) and cite in "kaynaklar". veri schema:
 {"baslik":string,"giris":string (2-3 cümle),
  "gorsel":{"aciklama":string,"svg":string},
  "fotograflar":[{"url":string,"aciklama":string,"kaynak":"Wikimedia Commons"}] (0-2, optional),
  "bolumler":[{"baslik":string,"maddeler":[string]}] (3-5 bölüm, 3-6 madde),
  "tablo":{"ad":string,"basliklar":[string],"satirlar":[[string]]} or null,
  "vaka":{"soru":string,"cevap":string} or null,
  "sorular":[{"soru":string,"secenekler":[4 strings],"dogru":index 0-3,"aciklama":string}] (2-3),
  "ipucu":string,"gorev":string or null,
  "kaynaklar":[{"ad":string,"url":"https://..." (optional)}],
  "uyari":string or null}
 a) "vet": practical daily mini lesson for a newly graduated veterinarian. Follow this curriculum in order; choose the FIRST topic not in arsiv.json "vet" (when finished, choose new advanced practical topics):
  Tam kan sayımı (hemogram) temelleri ve yorumu | Eritrosit parametreleri ve anemi yaklaşımı | Lökogram: nötrofil, lenfosit, stres lökogramı | Trombositler ve koagülasyon testleri (PT, aPTT) | Serum biyokimya paneline genel bakış | Böbrek parametreleri: üre, kreatinin, SDMA, idrar dansitesi | Karaciğer enzimleri: ALT, AST, ALP, GGT | Bilirubin, albümin, total protein ve globulin | Glukoz, fruktozamin ve diyabet takibi | Elektrolitler: Na, K, Cl ve sıvı tedavisi temelleri | Kalsiyum, fosfor ve magnezyum dengesi | Kan gazı ve asit-baz yorumu | Pankreas: lipaz, cPLI/fPLI, amilaz | Kardiyak markerler: NT-proBNP ve troponin | Akut faz proteinleri: CRP ve SAA | Tiroid testleri: T4, fT4, TSH | Adrenal testler: ACTH stimülasyon ve deksametazon süpresyon | İdrar tahlili ve sediment yorumu | Sıvı tedavisi: hesaplama ve sıvı seçimi | Ağrı yönetimi ve analjezik dozları | Sık kullanılan antibiyotikler ve doz aralıkları | Antiparaziter protokoller (iç ve dış parazit) | Aşılama programları: köpek ve kedi | Anestezi öncesi değerlendirme ve premedikasyon | Acil durumlar: şok, triyaj ve CPR | Zehirlenmeler: sık görülenler ve antidotlar | Gastroenteritler: kusma ve ishal yaklaşımı | Dermatolojik vakalara pratik yaklaşım | Kedi idrar yolu hastalıkları (FLUTD) | Büyükbaş: metabolik hastalıklar (ketozis, hipokalsemi) | Büyükbaş ve küçükbaşta sık enfeksiyöz hastalıklar | Zoonozlar ve halk sağlığı (kuduz, bruselloz, şarbon) | Gıda hijyeni ve et muayenesi temelleri | Hayvan hastalıkları mevzuatı ve ihbarı mecburi hastalıklar
  Use the exact curriculum title as "baslik". Dog and cat (ruminants where relevant): reference ranges, causes of increase/decrease, interpretation, differentials, treatment and doses (mg/kg, route, frequency) where relevant; base facts on Merck/MSD Veterinary Manual, Plumb's, BSAVA, Cornell AHDC, peer-reviewed sources and verify numbers. Ranges/doses in "tablo"; a realistic "vaka"; 3 "sorular"; "uyari" reminds to check ranges/doses against the lab and a current formulary.
 b) "kisisel": personal development and body language. Topic list in order (first not in arsiv.json "kisisel"; afterwards alternate beden dili / kişisel gelişim with new topics):
  Kişisel gelişim: küçük alışkanlıkların bileşik etkisi | Beden dili: göz teması nasıl ve ne kadar kurulur | Kişisel gelişim: odaklanma ve derin çalışma | Beden dili: eller ne söyler | Kişisel gelişim: zaman yönetiminde önceliklendirme | Beden dili: duruş ve güven algısı | Kişisel gelişim: mülakatta kendini anlatma | Beden dili: mülakatta oturuş ve jestler | Kişisel gelişim: hayır diyebilmek ve sınır koymak | Beden dili: karşıdakinin rahatsızlık sinyalleri | Kişisel gelişim: stres anında sakin kalmak | Beden dili: ses tonu, hız ve duraklama | Kişisel gelişim: aktif dinleme | Beden dili: aynalama ve uyum kurma | Kişisel gelişim: geri bildirim almak ve vermek | Beden dili: yalan ve tutarsızlık işaretleri hakkındaki mitler | Kişisel gelişim: motivasyon değil sistem kurmak | Beden dili: topluluk önünde konuşmada sahne kullanımı | Kişisel gelişim: zorlu konuşmaları yönetmek | Kişisel gelişim: gemide uyku, vardiya ve enerji yönetimi
  Evidence-based (cite studies/books), correct myths, concrete examples (mülakat, iş yeri, gemi/vardiya hayatı). "gorev" = one small task for today. Beden dili SVGs show simple labelled stick-figure postures/gestures.
 c) custom modules with bicim "ders" and aktif not false: modul = its id; follow its "aciklama" (research on the web if "web" is true); avoid titles in arsiv.json[<id>].

### 4B. ENGLISH module "ingilizce" (B1-B2 Turkish speaker)
Useful theme (work, interviews, public service, ship life / maritime English, veterinary or energy vocabulary now and then). NEVER reuse a word from arsiv.json "ingilizce_kelimeler". veri:
 {"baslik": theme (Turkish),"giris":1 cümle,"gorsel":{"aciklama","svg"},
  "kelimeler":[5 x {"kelime","okunus" (IPA),"tur" (isim/fiil/sıfat...),"anlam","ornek","ornek_tr"}],
  "cumleler":[5 x {"en","tr","not" (Turkish explanation of the pattern)}],
  "alistirma":[first 3 {"tip":"bosluk","soru": English sentence with ___ using today's words,"cevap": exact word}, last 3 {"tip":"ceviri","soru":"Çevir: <Turkish sentence>","cevap": natural English translation}],
  "kaynaklar":[dictionary links]}

### 4C. NEWS modules: "gundem", "enerji", "sismik", "malatya", plus custom modules with bicim "haber" and aktif not false
Cover the last ~24 hours (if today's news is thin, the last 2-3 days, with dates in "zaman"). Run at least 3 WebSearch queries per module. veri:
 {"baslik": the single most important headline of the day (Turkish, written by you),"giris": 2 cümle günün özeti,
  "gorsel":{"aciklama","svg"} (optional; required for enerji and sismik: e.g. a price/indicator board with figures from the news, a survey/vessel timeline, an earthquake magnitude list; only values that appear in your sources),
  "haberler":[{"kategori":string,"onemli":true (max 3 per module),"baslik":string,"ozet": 1-2 cümle, neutral and factual,"kaynak": outlet name,"zaman": e.g. "24 Aralık" or "24 Aralık 09:30","url":"https://..." the article}] (6-10 items, grouped by kategori in order),
  "ipucu": 1-2 sentences "Neden önemli?" context,
  "kaynaklar":[]}
 - "gundem": Türkiye ve dünyanın öne çıkan haberleri. Kategoriler: Türkiye, Ekonomi, Dünya, Spor, Bilim ve teknoloji. Sources: AA, TRT Haber, NTV, CNN Türk, Hürriyet, Sözcü, Medyascope, BBC Türkçe, DW Türkçe, Reuters, AP. Report politics neutrally; when sources conflict, leave it out.
 - "enerji": petrol, doğal gaz/LNG, elektrik, yenilenebilir, nükleer, Türkiye enerji piyasası (EPDK, EPİAŞ, BOTAŞ, akaryakıt fiyatları, Karadeniz gazı). Kategoriler: Petrol, Doğal gaz ve LNG, Elektrik, Yenilenebilir, Türkiye.
 - "sismik": world seismic industry and earthquakes. Kategoriler: Deniz sismiği (contracts, surveys, vessels: TGS, Shearwater, Viridien/CGG, SLB, PXGEO, SeaBird, BGP, Türk araştırma gemileri), Teknoloji (OBN, streamer, processing, AI), Depremler (USGS / EMSC / AFAD: M6+ worldwide and M4+ in Türkiye in the last days; magnitude, depth, location, damage). Sources: Offshore Engineer, Splash247, Marine Technology News, company press releases, USGS, AFAD, Kandilli.
 - "malatya": Malatya ve ilçelerinden günün haberleri. Kategoriler: Hava ve hizmetler (meteoroloji uyarıları, elektrik/su kesintileri, nöbetçi eczane), Gündem, Ekonomi ve kent, Yaşam. Sources: Malatya Valiliği, Malatya Büyükşehir, malatyapencere.com, malatyasonsoz.com.tr, yenimalatya.com.tr, malatyahaberi.com, AA yerel. Do NOT list names of deceased people or private individuals.

GORSEL rules (every gorsel): an original infographic you draw as inline SVG (flowchart, decision tree, timeline, labelled diagram, indicator board, comparison bars). Root `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 H'>` with H 300-600; SINGLE quotes for all attributes; first child a white background <rect>; font-family='Segoe UI, Arial, sans-serif'; text at least 13px, short Turkish labels, nothing overflowing; module colour (vet #0b7f82, kisisel #2f8a4a, ingilizce #2a55cc, gundem #b42318, enerji #c25e00, sismik #0e6e86, malatya #8e1f5a) plus 1-2 support colours; NO <script>, <image>, <foreignObject>, external links or event attributes; escape & as &amp; and < > in text as &lt; &gt;; under 14 KB.
FOTOGRAFLAR (optional, lessons only): only `https://commons.wikimedia.org/wiki/Special:FilePath/<File_name_with_underscores>?width=800` for files confirmed to exist (e.g. WebFetch on `https://commons.wikimedia.org/w/api.php?action=query&list=search&srnamespace=6&srlimit=10&format=json&srsearch=<terms>`). If unsure, omit.

## STEP 5 - ARCHIVE + STATUS
Append today's titles to data/arsiv.json (per module id) and today's 5 English words to "ingilizce_kelimeler"; write it back. Write data/durum.json = {"sonTarama": current ISO UTC timestamp, "sonOzet": "<N> yeni iş ilanı, <M> yeni arsa ilanı, <K> başvuru sonucu; günlük içerikler hazır"} (mention briefly if a module failed).

## STEP 6 - PUBLISH
Run `node build.js` (it must print "Site hazır"; fix any JSON it reports as broken). Then:
```
git add data
git commit -m "Günlük tarama <today>"
git pull --rebase origin main
git push origin main
```
Push DIRECTLY to `main` (no claude/ branch, no pull request): GitHub Pages publishes from main. If the rebase conflicts on `data/kullanici.json` or `data/moduller.json`, keep the remote (phone) version of those files. Retry the pull/push up to 3 times if it fails.

## STEP 7 - NOTIFY
Send one phone notification with ntfy to the topic given in the task prompt (under 200 characters for the body, most useful first):
write the JSON to a file with node (so Turkish characters stay UTF-8) and post it:
```
node -e "require('fs').writeFileSync('/tmp/bildirim.json', JSON.stringify({topic: '<topic>', title: '<short title>', message: '<message>', priority: <3, or 4 if an application result was found>, tags: ['<tag>'], click: '<app url from the task prompt>'}))"
curl -s -H "Content-Type: application/json; charset=utf-8" --data-binary @/tmp/bildirim.json https://ntfy.sh/
```
If any application result was found in STEP 2B, START with it, e.g. "Başvurduğun TPAO işçi alımında sözlü sınav listesi açıklandı! " then the rest, e.g. "2 yeni ilan (1 navigatör, 1 kura), 3 Malatya arsa ihalesi. Gündem: <headline>." If nothing new: "Günün içerikleri hazır: <gündem başlığı> · <vet başlığı>. Yeni ilan yok." Title e.g. "Tarayıcım · 24 Aralık". If a PushNotification tool is available, send the same text with it too.
Finish with a 3-5 line Turkish summary (application results, new postings with deadlines by profile, new arsa items with ihale dates, today's headlines).
