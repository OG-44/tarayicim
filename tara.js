// Günlük tarama: haberleri ve ilanları internetten toplar, Gemini ile Türkçe özetler,
// dersleri yazar ve data/ klasörüne kaydeder. GitHub Actions her sabah çalıştırır.
// Elle denemek için: GEMINI_API_KEY=... node tara.js   (anahtar yoksa sadece haber başlıkları toplanır)
'use strict';
const fs = require('fs'), path = require('path');
const R = __dirname, DATA = path.join(R, 'data'), GUN = path.join(DATA, 'gunluk');
const KEY = process.env.GEMINI_API_KEY || '';
const SADECE = (process.env.SADECE || '').split(',').filter(Boolean); // deneme için: SADECE=gundem,vet
const NOW = new Date();
const TODAY = new Date(NOW.getTime() + 3 * 3600e3).toISOString().slice(0, 10);
const YIL = TODAY.slice(0, 4);
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const AY = AYLAR[+TODAY.slice(5, 7) - 1];
const AYYIL = `${AY} ${YIL}`;
const GUNTR = `${+TODAY.slice(8, 10)} ${AY} ${YIL}`;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const log = (...a) => console.log(...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch { return d; } };
const wr = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n'); };
const hatalar = [];
const calis = id => !SADECE.length || SADECE.includes(id);

/* ---------------- metin yardımcıları ---------------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
const coz = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m));
const etiketsiz = s => coz(String(s || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const kisalt = (s, n) => (s = String(s || '').trim()).length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s;
const ascii = s => String(s || '').toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' }[c]));
const slug = s => ascii(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const kelimeler = s => new Set(ascii(s).split(/[^a-z0-9]+/).filter(w => w.length > 2));
const benzer = (a, b) => { const A = kelimeler(a), B = kelimeler(b); if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.min(A.size, B.size); };
const trZaman = d => { if (!d || isNaN(d)) return ''; const t = new Date(d.getTime() + 3 * 3600e3); return `${t.getUTCDate()} ${AYLAR[t.getUTCMonth()]} ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`; };
const tarihMi = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const gunFark = s => Math.round((Date.parse(s) - Date.parse(TODAY)) / 864e5);

/* ---------------- internet ---------------- */
async function getir(url, ms = 20000) {
  const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(ms), headers: { 'User-Agent': UA, 'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.8', Accept: 'text/html,application/xhtml+xml,application/xml,application/rss+xml,application/json;q=0.9,*/*;q=0.8' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  let cs = (r.headers.get('content-type') || '').match(/charset=["']?([\w-]+)/i)?.[1];
  if (!cs) cs = buf.subarray(0, 3000).toString('latin1').match(/charset=["']?([\w-]+)/i)?.[1];
  try { return new TextDecoder(cs || 'utf-8').decode(buf); } catch { return buf.toString('utf8'); }
}
const etiket = (x, n) => { const m = x.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i')); return m ? m[1] : ''; };
function rss(xml) {
  return xml.split(/<item[\s>]/i).slice(1).map(c => ({
    baslik: etiketsiz(etiket(c, 'title')), url: coz(etiket(c, 'link')).trim(), ozet: etiketsiz(etiket(c, 'description')),
    kaynak: etiketsiz(etiket(c, 'source') || etiket(c, 'News:Source')), tarih: etiket(c, 'pubDate') ? new Date(coz(etiket(c, 'pubDate')).trim()) : null
  })).filter(x => x.baslik && /^https?:/.test(x.url));
}
const bingAsil = u => { try { const x = new URL(u); if (/bing\.com$/.test(x.hostname) && x.searchParams.get('url')) return x.searchParams.get('url'); } catch { } return u; };
const kaynakAdi = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const PAZAR = { tr: { mkt: 'tr-TR', g: 'hl=tr&gl=TR&ceid=TR:tr' }, en: { mkt: 'en-US', g: 'hl=en-US&gl=US&ceid=US:en' } };
const say = { bing: 0, google: 0, ddg: 0, hata: 0 };
async function dene(ad, fn) { try { const r = await fn(); say[ad] += r.length; return r; } catch (e) { say.hata++; log(`  ${ad} hata: ${e.message}`); return []; } finally { await sleep(700); } }
async function haberAra(q, dil = 'tr') {
  const p = PAZAR[dil];
  let r = await dene('bing', async () => rss(await getir(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&mkt=${p.mkt}&setlang=${dil}`)).map(x => ({ ...x, url: bingAsil(x.url) })));
  if (r.length < 3) r = r.concat(await dene('google', async () => rss(await getir(`https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:3d')}&${p.g}`)).map(x => {
    const m = x.baslik.match(/^(.*) - ([^-]+)$/); return m ? { ...x, baslik: m[1], kaynak: x.kaynak || m[2] } : x;
  })));
  return r.map(x => ({ ...x, kaynak: x.kaynak || kaynakAdi(x.url) }));
}
async function webAra(q, dil = 'tr') {
  const p = PAZAR[dil];
  let r = await dene('bing', async () => rss(await getir(`https://www.bing.com/search?format=rss&q=${encodeURIComponent(q)}&mkt=${p.mkt}&setlang=${dil}`)));
  if (r.length < 3) r = r.concat(await dene('ddg', async () => {
    const h = await getir(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}&kl=${dil === 'tr' ? 'tr-tr' : 'us-en'}`);
    const out = [];
    const re = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
    let m; while ((m = re.exec(h)) && out.length < 10) {
      let u = coz(m[1]); try { const x = new URL(u, 'https://duckduckgo.com'); u = x.searchParams.get('uddg') || x.href; } catch { }
      if (/^https?:/.test(u) && !/duckduckgo\.com\/y\.js/.test(u)) out.push({ baslik: etiketsiz(m[2]), url: u, ozet: etiketsiz(m[3]), kaynak: '', tarih: null });
    }
    return out;
  }));
  return r.map(x => ({ ...x, kaynak: x.kaynak || kaynakAdi(x.url) }));
}
async function sayfaMetni(url, n = 3000) {
  try {
    let h = await getir(bingAsil(url), 15000);
    h = h.replace(/<(script|style|noscript|svg|nav|header|footer|aside|form)[\s\S]*?<\/\1>/gi, ' ');
    const ps = [...h.matchAll(/<(p|li|h1|h2|h3|td)[^>]*>([\s\S]*?)<\/\1>/gi)].map(m => etiketsiz(m[2])).filter(t => t.length > 25);
    let t = ps.join('\n');
    if (t.length < 400) t = etiketsiz(etiket(h, 'body') || h);
    return t.slice(0, n);
  } catch (e) { return ''; } finally { await sleep(500); }
}
// Aynı haberi bir kez al; sorgular arasında sırayla karıştır ki çeşitlilik olsun.
function harmanla(gruplar, sinir, maxSaat) {
  const gor = new Set(), out = [];
  const iz = gruplar.map(g => g.filter(x => !maxSaat || !x.tarih || isNaN(x.tarih) || (NOW - x.tarih) / 3600e3 <= maxSaat));
  for (let i = 0; out.length < sinir && iz.some(g => g.length > i); i++) for (const g of iz) {
    const x = g[i]; if (!x || out.length >= sinir) continue;
    const k = x.url.replace(/[?#].*$/, ''), b = ascii(x.baslik).slice(0, 60);
    if (gor.has(k) || gor.has(b)) continue; gor.add(k); gor.add(b); out.push(x);
  }
  return out;
}
const kayitListesi = xs => xs.map((x, i) => `[${i + 1}] ${x.baslik} | ${x.kaynak || ''} | ${x.tarih && !isNaN(x.tarih) ? x.tarih.toISOString().slice(0, 10) : 'tarih yok'} | ${kisalt(x.ozet, 300)}`).join('\n');

/* ---------------- Gemini ---------------- */
const BASE = process.env.GEMINI_BASE || 'https://generativelanguage.googleapis.com/v1beta';
let MODELLER = null, aiSayisi = 0, aiSon = 0, aiKapali = !KEY;
const hata5xx = {};
async function modelListesi() {
  if (process.env.GEMINI_MODEL) return [process.env.GEMINI_MODEL];
  try {
    const r = await fetch(`${BASE}/models?pageSize=300`, { headers: { 'x-goog-api-key': KEY }, signal: AbortSignal.timeout(30000) });
    const j = await r.json();
    if (r.status === 400 || r.status === 401 || r.status === 403) { hatalar.push('Gemini anahtarı kabul edilmedi'); aiKapali = true; log('Model listesi:', r.status, JSON.stringify(j).slice(0, 300)); return []; }
    const ad = m => m.name.replace(/^models\//, '');
    const sur = m => parseFloat(ad(m).match(/gemini-(\d+(?:\.\d+)?)/)?.[1] || '0');
    const uygun = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /^gemini-/.test(ad(m)) && /flash/.test(ad(m)) && !/omni/.test(ad(m)));
    const temiz = uygun.filter(m => !/lite|live|image|tts|audio|transcri|embed|vision|thinking|exp|robot|computer|native|preview|latest|\d{3}$/.test(ad(m)));
    const yedek = uygun.filter(m => !temiz.includes(m) && !/live|image|tts|audio|transcri|embed|robot|computer|native/.test(ad(m)));
    const s = [...temiz.sort((a, b) => sur(b) - sur(a)), ...yedek.sort((a, b) => sur(b) - sur(a) || (/lite/.test(ad(a)) - /lite/.test(ad(b))))].map(ad);
    log('Kullanılabilir modeller:', s.slice(0, 8).join(', '));
    return s.length ? s : ['gemini-2.5-flash'];
  } catch (e) { log('Model listesi alınamadı:', e.message); return ['gemini-2.5-flash']; }
}
function jsonAl(t) {
  t = String(t || '').replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(t); } catch { }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) try { return JSON.parse(t.slice(a, b + 1)); } catch { }
  return null;
}
async function ai(istem, { sicaklik = 0.4 } = {}) {
  if (aiKapali) return null;
  if (!MODELLER) MODELLER = await modelListesi();
  if (aiKapali || !MODELLER.length) return null;
  for (let deneme = 0; deneme < 5 && MODELLER.length; deneme++) {
    const bekle = aiSon + 7000 - Date.now(); if (bekle > 0) await sleep(bekle);
    aiSon = Date.now();
    log(`  yapay zekâ isteği → ${MODELLER[0]} (${Math.round(istem.length / 1000)} bin karakter)`);
    let r, j;
    try {
      r = await fetch(`${BASE}/models/${MODELLER[0]}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY }, signal: AbortSignal.timeout(240000),
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: istem }] }], generationConfig: { temperature: sicaklik, responseMimeType: 'application/json', maxOutputTokens: 24000 } })
      });
      j = await r.json().catch(() => ({}));
    } catch (e) { log('  AI ağ hatası:', e.message); await sleep(8000); continue; }
    const hs = JSON.stringify(j);
    if (r.status === 429) {
      if (/limit: 0\b|"limit":\s*"?0\b/.test(hs)) { log(`  ${MODELLER[0]} ücretsiz değil, sıradakine geçiliyor`); MODELLER.shift(); continue; }
      if (/PerDay|per day|daily/i.test(hs)) { log(`  ${MODELLER[0]} günlük kotası doldu`); MODELLER.shift(); if (!MODELLER.length) { aiKapali = true; hatalar.push('Gemini günlük kotası doldu'); } continue; }
      const d = (j.error?.details || []).find(x => x.retryDelay)?.retryDelay; log(`  ${MODELLER[0]} hız sınırı, ${d || '30s'} bekleniyor: ${(j.error?.message || '').slice(0, 160)}`); await sleep(Math.min(d ? parseFloat(d) * 1000 + 1500 : 30000, 70000)); continue;
    }
    if (r.status >= 500) {
      const m = MODELLER[0]; hata5xx[m] = (hata5xx[m] || 0) + 1;
      log(`  ${m} sunucu hatası ${r.status}: ${(j.error?.message || '').slice(0, 160)}`);
      if (hata5xx[m] >= 2 && MODELLER.length > 1) { MODELLER.shift(); log(`  sıradaki modele geçiliyor: ${MODELLER[0]}`); } else await sleep(10000);
      continue;
    }
    hata5xx[MODELLER[0]] = 0;
    if (r.status === 404 || r.status === 400 && /not found|not supported/i.test(hs)) { log(`  ${MODELLER[0]} kullanılamıyor (${r.status})`); MODELLER.shift(); continue; }
    if (r.status === 401 || r.status === 403) { aiKapali = true; hatalar.push('Gemini anahtarı kabul edilmedi'); log('  AI yetki hatası:', hs.slice(0, 300)); return null; }
    if (!r.ok) { log('  AI hata', r.status, hs.slice(0, 400)); return null; }
    log(`  ← cevap geldi (${Math.round((Date.now() - aiSon) / 1000)} sn)`);
    aiSayisi++;
    const txt = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    const o = jsonAl(txt);
    if (o) return o;
    log('  AI cevabı JSON değil:', (j.candidates?.[0]?.finishReason || ''), txt.slice(0, 200));
  }
  return null;
}
const KURAL = `Kurallar: Bütün metinler Türkçe olsun (İngilizce kaynakları Türkçeye çevir). Uydurma bilgi, rakam, isim, tarih YAZMA; bilmediğin alanı "" bırak. Sadece istenen JSON nesnesini döndür.`;

/* ---------------- SVG görseller ---------------- */
const xe = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;');
function sar(s, n) { const out = []; let l = ''; for (const w of String(s || '').split(/\s+/)) { if ((l + ' ' + w).trim().length > n && l) { out.push(l); l = w; } else l = (l + ' ' + w).trim(); } if (l) out.push(l); return out; }
const svgBas = (H, renk) => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 ${H}' font-family='Segoe UI, Arial, sans-serif'><rect width='800' height='${H}' fill='#ffffff'/><rect width='800' height='8' fill='${renk}'/>`;
function akisSvg(renk, baslik, adimlar) {
  adimlar = (adimlar || []).filter(Boolean).slice(0, 6).map(a => sar(a, 54).slice(0, 2));
  if (adimlar.length < 2) return '';
  let y = 78; const p = [];
  adimlar.forEach((ls, i) => {
    const h = 24 + ls.length * 22;
    p.push(`<rect x='100' y='${y}' width='640' height='${h}' rx='12' fill='${i % 2 ? '#ffffff' : '#f3f6f8'}' stroke='${renk}' stroke-width='2'/>`);
    p.push(`<circle cx='62' cy='${y + h / 2}' r='19' fill='${renk}'/><text x='62' y='${y + h / 2 + 6}' text-anchor='middle' font-size='17' font-weight='700' fill='#ffffff'>${i + 1}</text>`);
    ls.forEach((l, k) => p.push(`<text x='120' y='${y + 29 + k * 22}' font-size='16' fill='#1d2b3a'>${xe(l)}</text>`));
    y += h;
    if (i < adimlar.length - 1) { p.push(`<line x1='420' y1='${y + 2}' x2='420' y2='${y + 18}' stroke='${renk}' stroke-width='3'/><polygon points='412,${y + 16} 428,${y + 16} 420,${y + 26}' fill='${renk}'/>`); y += 28; }
  });
  const H = Math.max(300, y + 24);
  return `${svgBas(H, renk)}<text x='40' y='50' font-size='22' font-weight='700' fill='${renk}'>${xe(kisalt(baslik, 60))}</text>${p.join('')}</svg>`;
}
function panoSvg(renk, baslik, kutular) {
  kutular = (kutular || []).filter(k => k && k.etiket && k.deger).slice(0, 6);
  if (kutular.length < 2) return '';
  const sat = Math.ceil(kutular.length / 2), H = Math.max(300, 80 + sat * 124);
  const p = kutular.map((k, i) => {
    const x = 30 + (i % 2) * 380, y = 72 + Math.floor(i / 2) * 124;
    return `<rect x='${x}' y='${y}' width='360' height='108' rx='12' fill='#f6f4f1' stroke='#e2dcd3'/><text x='${x + 18}' y='${y + 28}' font-size='15' fill='#5a6470'>${xe(kisalt(k.etiket, 38))}</text><text x='${x + 18}' y='${y + 64}' font-size='26' font-weight='700' fill='${renk}'>${xe(kisalt(k.deger, 22))}</text><text x='${x + 18}' y='${y + 92}' font-size='13' fill='#5a6470'>${xe(kisalt(k.not || '', 48))}</text>`;
  }).join('');
  return `${svgBas(H, renk)}<text x='30' y='48' font-size='22' font-weight='700' fill='#1d2b3a'>${xe(kisalt(baslik, 60))}</text>${p}</svg>`;
}
function depremSvg(renk, list) {
  list = list.slice(0, 8); if (!list.length) return '';
  const H = Math.max(300, 90 + list.length * 46);
  const p = list.map((d, i) => {
    const y = 76 + i * 46, w = Math.max(30, Math.round((d.mag / 9) * 330));
    const rk = d.mag >= 7 ? '#b42318' : d.mag >= 6 ? '#c25e00' : renk;
    return `<text x='30' y='${y + 22}' font-size='14' fill='#1d2b3a'>${xe(kisalt(d.yer, 40))}</text><rect x='380' y='${y + 4}' width='${w}' height='26' rx='6' fill='${rk}'/><text x='${388 + w}' y='${y + 23}' font-size='15' font-weight='700' fill='#1d2b3a'>M${d.mag.toFixed(1)}</text><text x='30' y='${y + 39}' font-size='13' fill='#5a6470'>${xe(d.zaman)} · ${d.derinlik} km</text>`;
  }).join('');
  return `${svgBas(H, renk)}<text x='30' y='48' font-size='22' font-weight='700' fill='#1d2b3a'>Son 3 günün önemli depremleri</text>${p}</svg>`;
}

/* ---------------- durum ---------------- */
const ilanlar = rd(path.join(DATA, 'ilanlar.json'), []);
const sonuclar = rd(path.join(DATA, 'sonuclar.json'), {});
const kullanici = rd(path.join(DATA, 'kullanici.json'), {});
const arsalar = rd(path.join(DATA, 'arsalar.json'), []);
const moduller = rd(path.join(DATA, 'moduller.json'), []).filter(m => m && m.id && m.aktif !== false);
const arsiv = rd(path.join(DATA, 'arsiv.json'), {});
const sorgular = rd(path.join(DATA, 'sorgular.json'), {});
const elle = Array.isArray(kullanici.elle) ? kullanici.elle : [];
const ozet = { ilan: 0, ilanAlan: {}, arsa: 0, sonuc: [], basliklar: {} };
// DENEME=true: her bölümü yeniden üretir ama data/ yerine _deneme/ klasörüne yazar (yayınlanmaz).
const DENEME = /^(true|1)$/i.test(process.env.DENEME || '');
const CIKTI = DENEME ? path.join(R, '_deneme') : DATA;
const gunDosya = m => path.join(CIKTI, 'gunluk', `${TODAY}_${m}.json`);
const varMi = m => !DENEME && fs.existsSync(gunDosya(m));
function gunYaz(modul, veri) {
  const vardi = varMi(modul); // haberler gün içinde yeniden yazılır: arşive bir kez girsin
  wr(gunDosya(modul), { tarih: TODAY, modul, kaynak: 'zamanlanmis', olusturma: new Date().toISOString(), veri });
  const a = (arsiv[modul] = arsiv[modul] || []);
  if (vardi && a.length) a[a.length - 1] = veri.baslik; else a.push(veri.baslik);
  ozet.basliklar[modul] = veri.baslik;
  log(`  ✓ ${modul}: ${veri.baslik}`);
  if (DENEME) log('    ' + JSON.stringify({ ...veri, gorsel: veri.gorsel ? `[SVG ${veri.gorsel.svg.length} bayt]` : undefined }).slice(0, 2500));
}

/* ---------------- 1) başvuru sonuçları ---------------- */
async function sonucTara() {
  const basvuru = Object.entries(kullanici.ilan || {}).filter(([, v]) => v === 'basvurdum').map(([id]) => id);
  if (DENEME && !basvuru.length) basvuru.push('tpao-172-daimi-isci-2026-12');
  if (!basvuru.length) { log('Başvuru işaretli ilan yok.'); return; }
  for (const id of basvuru) {
    const j = ilanlar.find(x => x.id === id) || elle.find(x => x.id === id);
    if (!j) continue;
    const eski = sonuclar[id];
    const kisa = kisalt(j.baslik, 60);
    const qs = [`${j.kurum} ${kisa} sonuçları`, `${j.kurum} ${/kura/i.test(j.tur + j.baslik) ? 'kura sonuçları asil yedek' : 'sınav sonuçları sözlü sınav listesi'} ${YIL}`];
    const bul = [];
    for (const q of qs) bul.push(...(await webAra(q)).slice(0, 6), ...(await haberAra(q)).slice(0, 6));
    const aday = harmanla([bul], 10);
    if (!aday.length) continue;
    for (const x of aday.slice(0, 4)) x.metin = await sayfaMetni(x.url, 2200);
    const o = await ai(`Kullanıcı şu kamu ilanına başvurdu:
Kurum: ${j.kurum}
İlan: ${j.baslik}
Son başvuru: ${j.sonBasvuru || 'bilinmiyor'} · Sonucun beklendiği yer: ${j.sonucBeklenen || 'bilinmiyor'}
Daha önce kaydedilen sonuç bilgisi: ${eski ? JSON.stringify({ tarih: eski.tarih, tur: eski.tur, ozet: eski.ozet }) : 'yok'}
Bugün: ${TODAY}

Aşağıdaki arama sonuçlarında BU ilanın sonucuyla ilgili RESMİ ya da açıkça güvenilir bir duyuru var mı? (sınava çağrılanlar listesi, sınav/kura sonucu, kura tarihi açıklanması, yerleştirme sonucu, evrak teslimi, göreve başlama). Başka bir ilanın ya da eski yılın sonucunu, "ne zaman açıklanacak?" tahmin haberlerini SAYMA. Daha önce kaydedilen bilgiden yeni bir gelişme yoksa "yeni": false de.
Kullanıcının kendisinin kazanıp kazanmadığını bilemezsin, tahmin etme; nereden bakacağını söyle.

Sadece şu JSON: {"yeni": true|false, "no": kaynak numarası, "tarih": "YYYY-MM-DD duyuru tarihi", "tur": "kısa tür, örn. Sözlü sınav listesi / Kura sonucu / Kura tarihi açıklandı", "ozet": "1-2 cümle: ne açıklandı, sonraki adım ve son tarih", "sonucBeklenen": "resmî bir tarih açıklandıysa nerede/ne zaman, yoksa \\"\\""}
${KURAL}

ARAMA SONUÇLARI:
${aday.map((x, i) => `[${i + 1}] ${x.baslik} | ${x.url} | ${x.tarih && !isNaN(x.tarih) ? x.tarih.toISOString().slice(0, 10) : ''}\n${kisalt(x.ozet, 250)}${x.metin ? '\nSayfa metni: ' + x.metin : ''}`).join('\n\n')}`, { sicaklik: 0.1 });
    if (!o) continue;
    if (o.sonucBeklenen && ilanlar.find(x => x.id === id)) ilanlar.find(x => x.id === id).sonucBeklenen = o.sonucBeklenen;
    const k = aday[(o.no | 0) - 1];
    if (!o.yeni || !k || !tarihMi(o.tarih) || o.tarih > TODAY || !o.ozet) continue;
    if (j.sonBasvuru && o.tarih < j.sonBasvuru && !/tarih/i.test(o.tur || '')) continue;
    if (eski && eski.url === k.url && eski.tur === o.tur) continue;
    sonuclar[id] = { tarih: o.tarih, tur: kisalt(o.tur || 'Duyuru', 40), ozet: o.ozet, url: k.url, guncelleme: new Date().toISOString() };
    ozet.sonuc.push(`${j.kurum}: ${o.tur}`);
    log(`  ✓ sonuç: ${j.kurum} · ${o.tur}`);
  }
}

/* ---------------- 2) iş ilanları ---------------- */
const PROFIL = {
  enerji: { tarif: 'Enerji Sistemleri Mühendisliği lisans mezunu, kamu sektörü. Sadece elektrik/elektrik-elektronik isteyen ilanlar da olur ama sartlar alanına "enerji sistemleri açıkça yazmıyor" notu düş.', q: [['tr', `enerji sistemleri mühendisi alımı ${AYYIL}`], ['tr', `sözleşmeli mühendis alımı ilanı ${AYYIL}`], ['tr', `EÜAŞ TEİAŞ BOTAŞ personel alımı ${YIL}`]] },
  veteriner: { tarif: 'Veteriner Hekim (veteriner fakültesi lisans), kamu sektörü.', q: [['tr', `veteriner hekim alımı ${AYYIL}`], ['tr', `sözleşmeli veteriner hekim alımı ${YIL}`]] },
  sismik: { tarif: 'Sismik / online navigator, positioning, navigation QC işleri; sismik ve survey gemileri. Kamu (MTA, TPAO, Seyir Hidrografi) VE özel/uluslararası şirketler (TGS, Shearwater, Viridien, SLB, PXGEO, BGP, Fugro, Gardline...).', q: [['en', 'seismic navigator job vacancy'], ['en', 'online navigator seismic vessel vacancy'], ['en', 'offshore survey navigator job'], ['tr', `MTA TPAO jeofizik navigasyon personel alımı ${YIL}`]] },
  isci: { tarif: 'Kamu işçi alımları, İŞKUR üzerinden noter kurası ile sürekli/daimi işçi alımları; lisans mezununun başvurabileceği. Ülke geneli/çok illi olanlar ve TÜM Malatya ilanları. Engelli/eski hükümlü/gazi kontenjanına özel, "en fazla lise" diyen ve Malatya dışında tek küçük ilçeye ikamet şartlı ilanları alma.', q: [['tr', `kura ile işçi alımı İŞKUR ${AYYIL}`], ['tr', `kamu daimi işçi alımı ${AYYIL}`], ['tr', `Malatya işçi alımı İŞKUR ${AYYIL}`], ['tr', `sürekli işçi alımı noter kurası ${AYYIL}`]] }
};
async function ilanTara() {
  const bilinen = [...ilanlar, ...elle];
  const urller = new Set(bilinen.map(x => (x.url || '').replace(/[?#].*$/, '')));
  const gruplar = [];
  for (const [alan, p] of Object.entries(PROFIL)) for (const [dil, q] of p.q) {
    const r = [...await webAra(q, dil), ...await haberAra(q, dil)].filter(x => !urller.has(x.url.replace(/[?#].*$/, '')) && !(x.tarih && !isNaN(x.tarih) && (NOW - x.tarih) / 864e5 > 30));
    gruplar.push(r.map(x => ({ ...x, alan })));
  }
  const aday = harmanla(gruplar, 60);
  log(`  ${aday.length} aday ilan bulundu`);
  if (!aday.length) return;
  const mevcut = bilinen.map(x => `- ${x.kurum} — ${x.baslik}`).join('\n');
  const profilMetni = Object.entries(PROFIL).map(([k, p]) => `[${k}] ${p.tarif}`).join('\n');
  const s1 = await ai(`Bir iş ilanı tarayıcısısın. Bugün ${TODAY}. Profiller:
${profilMetni}
Özel sektör ilanları SADECE [sismik] için kabul. Süresi geçmiş ilanları, genel "kaç personel alınacak" tahmin haberlerini ve aşağıdaki MEVCUT listede zaten olan ilanları (aynı kurum + aynı pozisyon) ALMA.
MEVCUT:
${mevcut || '(yok)'}

Aşağıdaki aday kayıtlardan, profillere uyan GERÇEK ve hâlâ başvurulabilir olabilecek ilanları seç (en fazla 10). Aynı ilanı anlatan kayıtlardan sadece birini seç (tercihen resmî kaynak, memurlar.net, iskur, kariyerkapisi, resmigazete, şirket kariyer sayfası).
Sadece şu JSON: {"secilen":[{"no": kayıt numarası, "alan": "enerji"|"veteriner"|"sismik"|"isci"}]}

ADAYLAR:
${kayitListesi(aday)}`, { sicaklik: 0.1 });
  if (DENEME) log('    seçim: ' + JSON.stringify(s1).slice(0, 600));
  const sec = (s1?.secilen || []).map(s => { const no = (typeof s === 'object' ? +s.no : +s) | 0, k = aday[no - 1]; return k && { ...k, alan: PROFIL[s?.alan] ? s.alan : k.alan }; }).filter(x => x && x.url).slice(0, 10);
  if (!sec.length) { log('  uygun yeni ilan seçilmedi'); return; }
  for (const x of sec) x.metin = await sayfaMetni(x.url, 3200);
  const s2 = await ai(`Bugün ${TODAY}. Aşağıdaki ilan sayfalarından iş ilanı kaydı çıkar. Profiller:
${profilMetni}
Her kayıt için sayfada yazanlara dayan. Süresi geçmişse, profile uymuyorsa ya da gerçek bir ilan değilse "gecerli": false yaz.
Sadece şu JSON: {"ilanlar":[{"no": numara, "gecerli": true|false, "alan": "enerji"|"veteriner"|"sismik"|"isci", "baslik": "kısa başlık (kadro sayısı ve pozisyon)", "kurum": "kurum/şirket adı", "tur": "KPSS"|"Sözleşmeli"|"Belediye"|"İşçi"|"Kura"|"Özel sektör"|"Diğer", "il": "", "sonBasvuru": "YYYY-MM-DD ya da \\"\\"", "ozet": "1-2 cümle: başvuru yeri ve tarihleri", "sartlar": "eğitim, KPSS, yaş, ikamet şartları", "sonucBeklenen": "sonucun nerede/ne zaman açıklanacağı ya da \\"\\""}]}
${KURAL}

SAYFALAR:
${sec.map((x, i) => `[${i + 1}] (aday profil: ${x.alan}) ${x.baslik} | ${x.url}\nÖzet: ${kisalt(x.ozet, 300)}\nSayfa metni: ${x.metin || '(alınamadı)'}`).join('\n\n')}`, { sicaklik: 0.1 });
  for (const o of s2?.ilanlar || []) {
    const k = sec[(o.no | 0) - 1];
    if (!k || !o.gecerli || !o.baslik || !o.kurum || !PROFIL[o.alan]) continue;
    const son = tarihMi(o.sonBasvuru) ? o.sonBasvuru : '';
    if (son && son < TODAY) continue;
    if (!son && k.tarih && !isNaN(k.tarih) && (NOW - k.tarih) / 864e5 > 30) continue;
    if ([...ilanlar, ...elle].some(x => benzer(x.kurum, o.kurum) > 0.6 && benzer(x.baslik, o.baslik) > 0.6)) continue;
    let id = slug(`${o.kurum.split(/\s+/).slice(0, 3).join(' ')} ${o.baslik.split(/\s+/).slice(0, 4).join(' ')}`).slice(0, 44) + '-' + TODAY.slice(0, 7);
    while (ilanlar.some(x => x.id === id)) id += 'x';
    ilanlar.push({ id, baslik: o.baslik, kurum: o.kurum, alan: o.alan, tur: o.tur || 'Diğer', il: o.il || '', sonBasvuru: son, url: k.url, ozet: o.ozet || '', sartlar: o.sartlar || '', sonucBeklenen: o.sonucBeklenen || '', eklenme: new Date().toISOString(), kaynak: 'zamanlanmis' });
    ozet.ilan++; ozet.ilanAlan[o.alan] = (ozet.ilanAlan[o.alan] || 0) + 1;
    log(`  ✓ ilan: ${o.kurum} · ${o.baslik} (${son || 'tarih yok'})`);
  }
}
function ilanTemizle() {
  const ilan = kullanici.ilan || {};
  for (let i = ilanlar.length - 1; i >= 0; i--) {
    const j = ilanlar[i];
    if (j.kaynak === 'elle' || j.sonuc) continue;
    if (ilan[j.id] === 'basvurdum') { const s = sonuclar[j.id]; if (!s || gunFark(s.tarih) > -120) continue; }
    if (tarihMi(j.sonBasvuru) && gunFark(j.sonBasvuru) < -60) ilanlar.splice(i, 1);
  }
}

/* ---------------- 3) Malatya arsa ---------------- */
async function arsaTara() {
  const urller = new Set(arsalar.map(x => (x.url || '').replace(/[?#].*$/, '')));
  const qs = [`Malatya belediyesi arsa satış ihalesi ${AYYIL}`, `Malatya taşınmaz satış ihalesi ${YIL}`, `Malatya Milli Emlak satış ihalesi ${YIL}`, `Malatya icra satılık arsa tarla ${AYYIL}`, `ilan.gov.tr Malatya arsa satış`];
  const gruplar = [];
  for (const q of qs) gruplar.push([...await webAra(q), ...await haberAra(q)].filter(x => !urller.has(x.url.replace(/[?#].*$/, ''))));
  const aday = harmanla(gruplar, 40);
  if (!aday.length) return;
  const mevcut = arsalar.map(x => `- ${x.kurum} — ${x.baslik} (${x.ihaleTarihi || ''})`).join('\n');
  const s1 = await ai(`Bugün ${TODAY}. Malatya ili (Battalgazi, Yeşilyurt, Akçadağ, Arapgir, Arguvan, Darende, Doğanşehir, Doğanyol, Hekimhan, Kale, Kuluncak, Pütürge, Yazıhan) sınırları içindeki arsa/arazi/tarla/bahçe SATIŞ ihalelerini arıyoruz; ihale tarihi bugün ya da sonrası olmalı. Kiralama, başka il, süresi geçmiş ve MEVCUT listede olanları alma.
MEVCUT:
${mevcut || '(yok)'}
Uygun kayıtları seç (en fazla 6). Sadece JSON: {"secilen":[numara, ...]}
ADAYLAR:
${kayitListesi(aday)}`, { sicaklik: 0.1 });
  if (DENEME) log('    seçim: ' + JSON.stringify(s1).slice(0, 600));
  const sec = (s1?.secilen || []).map(n => aday[((typeof n === 'object' ? +n?.no : +n) | 0) - 1]).filter(Boolean).slice(0, 6);
  if (!sec.length) return;
  for (const x of sec) x.metin = await sayfaMetni(x.url, 3500);
  const s2 = await ai(`Bugün ${TODAY}. Aşağıdaki sayfalardan Malatya arsa/arazi satış ihalesi kaydı çıkar. Büyük ihalelerde parsel başına bir kayıt, çok sayıda küçük parselde tek toplu kayıt. İhale tarihi geçmişse ya da Malatya'da değilse "gecerli": false.
Sadece JSON: {"arsalar":[{"no": numara, "gecerli": true|false, "baslik": "", "kurum": "", "tur": "Belediye"|"Milli Emlak"|"İcra"|"Diğer", "ilce": "", "mahalle": "", "adaParsel": "<ada> / <parsel> ya da \\"\\"", "alan": m² sayı ya da null, "imar": "", "bedel": TL muhammen bedel sayı ya da null, "teminat": TL sayı ya da null, "ihaleTarihi": "YYYY-MM-DD", "ihaleSaati": "HH:MM ya da \\"\\"", "sonBasvuru": "", "usul": "", "ozet": "1-3 cümle: ödeme koşulları, 2. artırma, öne çıkan parseller"}]}
Sayılar düz JSON sayısı olsun (binlik ayıracı yok). ${KURAL}
SAYFALAR:
${sec.map((x, i) => `[${i + 1}] ${x.baslik} | ${x.url}\n${x.metin || kisalt(x.ozet, 300)}`).join('\n\n')}`, { sicaklik: 0.1 });
  for (const o of s2?.arsalar || []) {
    const k = sec[(o.no | 0) - 1];
    if (!k || !o.gecerli || !o.baslik || !tarihMi(o.ihaleTarihi) || o.ihaleTarihi < TODAY) continue;
    if (arsalar.some(x => (x.adaParsel && x.adaParsel === o.adaParsel && benzer(x.kurum, o.kurum) > 0.6) || (benzer(x.baslik, o.baslik) > 0.7 && x.ihaleTarihi === o.ihaleTarihi))) continue;
    const it = { id: slug(`${o.ilce || 'malatya'} ${o.baslik.split(/\s+/).slice(0, 4).join(' ')}`).slice(0, 40) + '-' + o.ihaleTarihi.slice(0, 7), baslik: o.baslik, kurum: o.kurum || '', tur: o.tur || 'Diğer', ilce: o.ilce || '', mahalle: o.mahalle || '', adaParsel: o.adaParsel || '', imar: o.imar || '', ihaleTarihi: o.ihaleTarihi, ihaleSaati: o.ihaleSaati || '', sonBasvuru: o.sonBasvuru || '', usul: o.usul || '', url: k.url, ozet: o.ozet || '', eklenme: new Date().toISOString(), kaynak: 'zamanlanmis' };
    for (const f of ['alan', 'bedel', 'teminat']) if (typeof o[f] === 'number' && o[f] > 0) it[f] = o[f];
    while (arsalar.some(x => x.id === it.id)) it.id += 'x';
    arsalar.push(it); ozet.arsa++;
    log(`  ✓ arsa: ${it.baslik} (${it.ihaleTarihi})`);
  }
}
function arsaTemizle() { for (let i = arsalar.length - 1; i >= 0; i--) if (tarihMi(arsalar[i].ihaleTarihi) && gunFark(arsalar[i].ihaleTarihi) < -30) arsalar.splice(i, 1); }

/* ---------------- 4) haber modülleri ---------------- */
const HABER = {
  gundem: { ad: 'Gündem', renk: '#b42318', kat: ['Türkiye', 'Ekonomi', 'Dünya', 'Spor', 'Bilim ve teknoloji'], q: [['tr', 'Türkiye gündem'], ['tr', 'ekonomi haberleri'], ['tr', 'dünya haberleri'], ['tr', 'spor haberleri'], ['tr', 'bilim teknoloji haberleri']], ust: true, tarif: 'Türkiye ve dünyanın öne çıkan haberleri. Siyaseti tarafsız anlat; kaynaklar çelişiyorsa o haberi alma.' },
  enerji: { ad: 'Enerji', renk: '#c25e00', kat: ['Petrol', 'Doğal gaz ve LNG', 'Elektrik', 'Yenilenebilir', 'Türkiye'], q: [['tr', 'enerji piyasası'], ['tr', 'Brent petrol fiyatı'], ['tr', 'doğal gaz LNG'], ['tr', 'elektrik piyasası EPDK EPİAŞ'], ['tr', 'yenilenebilir enerji güneş rüzgar'], ['tr', 'akaryakıt fiyatları'], ['en', 'oil gas LNG market']], pano: true, tarif: 'Petrol, doğal gaz/LNG, elektrik, yenilenebilir, nükleer, Türkiye enerji piyasası (EPDK, EPİAŞ, BOTAŞ, akaryakıt, Karadeniz gazı).' },
  sismik: { ad: 'Sismik', renk: '#0e6e86', kat: ['Deniz sismiği', 'Teknoloji', 'Depremler'], q: [['en', 'seismic survey vessel'], ['en', 'offshore seismic contract'], ['en', 'TGS Shearwater Viridien seismic'], ['en', 'ocean bottom node survey'], ['tr', 'sismik araştırma gemisi'], ['tr', 'deprem AFAD Kandilli']], deprem: true, tarif: 'Dünya deniz sismiği sektörü (sözleşmeler, sörveyler, gemiler, şirketler, Türk araştırma gemileri), teknoloji (OBN, streamer, veri işleme, yapay zekâ) ve depremler.' },
  malatya: { ad: 'Malatya', renk: '#8e1f5a', kat: ['Hava ve hizmetler', 'Gündem', 'Ekonomi ve kent', 'Yaşam'], q: [['tr', 'Malatya'], ['tr', 'Malatya belediyesi'], ['tr', 'Malatya hava durumu uyarı'], ['tr', 'Malatya elektrik su kesintisi'], ['tr', 'Malatya valiliği']], tarif: 'Malatya ve ilçelerinden günün haberleri. Ölen kişilerin ve özel kişilerin isimlerini YAZMA.' }
};
async function depremler() {
  const out = [];
  try {
    const j = JSON.parse(await getir('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson'));
    for (const f of j.features || []) {
      const p = f.properties, [lon, lat, dep] = f.geometry.coordinates, t = new Date(p.time);
      if ((NOW - t) / 864e5 > 3) continue;
      const tr = lat > 35.5 && lat < 42.5 && lon > 25.5 && lon < 45;
      if (p.mag >= 6 || tr) out.push({ mag: p.mag, yer: p.place || '', derinlik: Math.round(dep), zaman: trZaman(t), url: p.url, t, kaynak: 'USGS' });
    }
  } catch (e) { log('  USGS alınamadı:', e.message); }
  try {
    const f = d => d.toISOString().slice(0, 19).replace('T', ' '); // AFAD saatleri UTC
    const j = JSON.parse(await getir(`https://deprem.afad.gov.tr/apiv2/event/filter?start=${encodeURIComponent(f(new Date(NOW - 3 * 864e5)))}&end=${encodeURIComponent(f(NOW))}&minmag=4&orderby=magnitudedesc&limit=10&format=json`));
    for (const d of Array.isArray(j) ? j : []) {
      const mag = parseFloat(d.magnitude), t = new Date(String(d.date).replace(' ', 'T') + (/[Z+]/.test(d.date) ? '' : 'Z'));
      if (!(mag >= 4)) continue;
      if (out.some(x => Math.abs(x.t - t) < 180e3)) continue;
      out.push({ mag, yer: [d.location, d.province].filter(Boolean)[0] || 'Türkiye', derinlik: Math.round(parseFloat(d.depth) || 0), zaman: trZaman(t), url: 'https://deprem.afad.gov.tr/last-earthquakes', t, kaynak: 'AFAD' });
    }
  } catch (e) { log('  AFAD alınamadı:', e.message); }
  return out.sort((a, b) => b.mag - a.mag).slice(0, 8);
}
async function haberModulu(id, c) {
  const gruplar = [];
  if (c.ust) gruplar.push(await dene('google', async () => rss(await getir('https://news.google.com/rss?hl=tr&gl=TR&ceid=TR:tr')).map(x => { const m = x.baslik.match(/^(.*) - ([^-]+)$/); return m ? { ...x, baslik: m[1], kaynak: m[2] } : x; })));
  for (const [dil, q] of c.q) gruplar.push(await haberAra(q, dil));
  let kayit = harmanla(gruplar, 45, 48);
  if (kayit.length < 8) kayit = harmanla(gruplar, 45, 96);
  const dep = c.deprem ? await depremler() : [];
  if (!kayit.length && !dep.length) { hatalar.push(`${c.ad} haberleri bulunamadı`); return; }
  const o = kayit.length ? await ai(`"${c.ad}" haber bülteni hazırlıyorsun. Bugün ${GUNTR}. ${c.tarif}
Aşağıdaki numaralı kayıtlardan en önemli 6-10 haberi seç (aynı olayı anlatan kayıtlardan sadece birini, EN YENİ tarihli olanı al; yeni bir kayıt eskisini geçersiz kılıyorsa, örneğin "görüşülüyor" yerine "açıklandı", yenisini al; son 24 saatin haberlerini öne çıkar; reklam, magazin, "son dakika listesi" gibi genel sayfaları ve tekrarları alma). SADECE kayıtlardaki bilgileri kullan. Her biri için sade, tarafsız Türkçe başlık ve 1-2 cümlelik özet yaz. Kategori sadece şunlardan biri: ${c.kat.join(', ')}. En fazla 3 habere "onemli": true ver.
Sadece JSON: {"baslik": "günün en önemli manşeti (kendi cümlen)", "giris": "2 cümlelik günün özeti", "haberler": [{"no": kayıt numarası, "kategori": "", "onemli": false, "baslik": "", "ozet": ""}], "ipucu": "1-2 cümle: bu gelişmeler neden önemli?"${c.pano ? ', "gostergeler": [{"etiket": "örn. Brent petrol", "deger": "örn. 74,2 $/varil", "not": "kısa açıklama"}] (sadece kayıtlarda AÇIKÇA geçen güncel rakamlar, 2-6 tane; yoksa [])' : ''}}
${KURAL}

KAYITLAR:
${kayitListesi(kayit)}`) : null;
  let haberler, veri;
  if (o && Array.isArray(o.haberler)) {
    const kul = new Set();
    haberler = o.haberler.map(h => { const k = kayit[(h.no | 0) - 1]; if (!k || kul.has(h.no) || !h.baslik) return null; kul.add(h.no); return { kategori: c.kat.includes(h.kategori) ? h.kategori : c.kat[0], ...(h.onemli ? { onemli: true } : {}), baslik: h.baslik, ozet: h.ozet || '', kaynak: k.kaynak || kaynakAdi(k.url), zaman: trZaman(k.tarih), url: k.url }; }).filter(Boolean);
    veri = { baslik: o.baslik || haberler[0]?.baslik || c.ad, giris: o.giris || '', haberler, ipucu: o.ipucu || '', kaynaklar: [] };
    if (c.pano) { const svg = panoSvg(c.renk, 'Günün enerji göstergeleri', o.gostergeler); if (svg) veri.gorsel = { aciklama: 'Haberlerde geçen güncel enerji göstergeleri', svg }; }
  } else if (varMi(id)) {
    // Gün içi yenilemede yapay zekâ cevap vermediyse elimizdeki iyi bülteni bozma.
    log(`  ${c.ad}: yapay zekâ cevap vermedi, mevcut bülten korunuyor`); return;
  } else {
    // Yapay zekâ yoksa: haber başlıklarını olduğu gibi listele.
    haberler = kayit.slice(0, 10).map(k => ({ kategori: c.kat[0], baslik: k.baslik, ozet: kisalt(k.ozet, 220), kaynak: k.kaynak, zaman: trZaman(k.tarih), url: k.url }));
    veri = { baslik: haberler[0]?.baslik || `${c.ad}: günün depremleri`, giris: `${c.ad} için bugün bulunan başlıklar. Özetler kaynak sitelerden alındı.`, haberler, ipucu: '', kaynaklar: [] };
  }
  if (dep.length) {
    veri.haberler = veri.haberler.filter(h => h.kategori !== 'Depremler').concat(dep.map(d => ({ kategori: 'Depremler', ...(d.mag >= 7 ? { onemli: true } : {}), baslik: `M${d.mag.toFixed(1)} deprem: ${d.yer}`, ozet: `${d.derinlik} km derinlikte, ${d.zaman} (TSİ). Veri: ${d.kaynak}.`, kaynak: d.kaynak, zaman: d.zaman, url: d.url })));
    veri.gorsel = { aciklama: 'Son 3 günde dünyada M6 ve üzeri, Türkiye çevresinde M4 ve üzeri depremler (USGS, AFAD)', svg: depremSvg(c.renk, dep) };
  }
  if (!veri.haberler.length) { hatalar.push(`${c.ad} haberleri bulunamadı`); return; }
  gunYaz(id, veri);
}
async function ozelHaber(m) {
  if (!sorgular[m.id]) {
    const o = await ai(`Bir haber modülü için arama sorguları üret. Modül adı: "${m.ad}". Açıklama: "${m.aciklama || ''}". Türkçe ve gerekirse İngilizce, kısa haber arama sorguları (4-5 tane) ve 2-4 kategori adı üret.
Sadece JSON: {"sorgular":[{"dil":"tr"|"en","q":"..."}], "kategoriler":["..."]}`);
    sorgular[m.id] = o?.sorgular?.length ? { q: o.sorgular.filter(s => s.q).map(s => [s.dil === 'en' ? 'en' : 'tr', s.q]), kat: (o.kategoriler || []).filter(Boolean) } : { q: [['tr', m.ad]], kat: [] };
  }
  const s = sorgular[m.id];
  await haberModulu(m.id, { ad: m.ad, renk: '#1d2b3a', kat: s.kat.length ? s.kat : ['Haberler'], q: s.q, tarif: m.aciklama || '' });
}

/* ---------------- 5) dersler ---------------- */
const VET = ['Tam kan sayımı (hemogram) temelleri ve yorumu', 'Eritrosit parametreleri ve anemi yaklaşımı', 'Lökogram: nötrofil, lenfosit, stres lökogramı', 'Trombositler ve koagülasyon testleri (PT, aPTT)', 'Serum biyokimya paneline genel bakış', 'Böbrek parametreleri: üre, kreatinin, SDMA, idrar dansitesi', 'Karaciğer enzimleri: ALT, AST, ALP, GGT', 'Bilirubin, albümin, total protein ve globulin', 'Glukoz, fruktozamin ve diyabet takibi', 'Elektrolitler: Na, K, Cl ve sıvı tedavisi temelleri', 'Kalsiyum, fosfor ve magnezyum dengesi', 'Kan gazı ve asit-baz yorumu', 'Pankreas: lipaz, cPLI/fPLI, amilaz', 'Kardiyak markerler: NT-proBNP ve troponin', 'Akut faz proteinleri: CRP ve SAA', 'Tiroid testleri: T4, fT4, TSH', 'Adrenal testler: ACTH stimülasyon ve deksametazon süpresyon', 'İdrar tahlili ve sediment yorumu', 'Sıvı tedavisi: hesaplama ve sıvı seçimi', 'Ağrı yönetimi ve analjezik dozları', 'Sık kullanılan antibiyotikler ve doz aralıkları', 'Antiparaziter protokoller (iç ve dış parazit)', 'Aşılama programları: köpek ve kedi', 'Anestezi öncesi değerlendirme ve premedikasyon', 'Acil durumlar: şok, triyaj ve CPR', 'Zehirlenmeler: sık görülenler ve antidotlar', 'Gastroenteritler: kusma ve ishal yaklaşımı', 'Dermatolojik vakalara pratik yaklaşım', 'Kedi idrar yolu hastalıkları (FLUTD)', 'Büyükbaş: metabolik hastalıklar (ketozis, hipokalsemi)', 'Büyükbaş ve küçükbaşta sık enfeksiyöz hastalıklar', 'Zoonozlar ve halk sağlığı (kuduz, bruselloz, şarbon)', 'Gıda hijyeni ve et muayenesi temelleri', 'Hayvan hastalıkları mevzuatı ve ihbarı mecburi hastalıklar'];
const KISISEL = ['Kişisel gelişim: küçük alışkanlıkların bileşik etkisi', 'Beden dili: göz teması nasıl ve ne kadar kurulur', 'Kişisel gelişim: odaklanma ve derin çalışma', 'Beden dili: eller ne söyler', 'Kişisel gelişim: zaman yönetiminde önceliklendirme', 'Beden dili: duruş ve güven algısı', 'Kişisel gelişim: mülakatta kendini anlatma', 'Beden dili: mülakatta oturuş ve jestler', 'Kişisel gelişim: hayır diyebilmek ve sınır koymak', 'Beden dili: karşıdakinin rahatsızlık sinyalleri', 'Kişisel gelişim: stres anında sakin kalmak', 'Beden dili: ses tonu, hız ve duraklama', 'Kişisel gelişim: aktif dinleme', 'Beden dili: aynalama ve uyum kurma', 'Kişisel gelişim: geri bildirim almak ve vermek', 'Beden dili: yalan ve tutarsızlık işaretleri hakkındaki mitler', 'Kişisel gelişim: motivasyon değil sistem kurmak', 'Beden dili: topluluk önünde konuşmada sahne kullanımı', 'Kişisel gelişim: zorlu konuşmaları yönetmek', 'Kişisel gelişim: gemide uyku, vardiya ve enerji yönetimi'];
const GUVENLI = /(merckvetmanual|msdvetmanual|wsava|iris-kidney|bsava|vin\.com|cornell\.edu|vet\.cornell|tarimorman\.gov\.tr|who\.int|woah\.org|cdc\.gov|nih\.gov|ncbi\.nlm|apa\.org|hbr\.org|harvard\.edu|cambridge\.org|oxfordlearnersdictionaries|merriam-webster|dictionary\.cambridge|collinsdictionary|tdk\.gov\.tr|imo\.org)/i;
const DERS_JSON = `{"baslik": "", "giris": "2-3 cümle", "sema": {"baslik": "şemanın kısa başlığı", "adimlar": ["4-6 adım; her biri en fazla 55 karakter (akış ya da karar sırası)"]}, "bolumler": [{"baslik": "", "maddeler": ["3-6 dolu dolu madde"]}], "tablo": {"ad": "", "basliklar": [""], "satirlar": [[""]]} ya da null, "vaka": {"soru": "", "cevap": ""} ya da null, "sorular": [{"soru": "", "secenekler": ["4 şık"], "dogru": 0, "aciklama": ""}], "ipucu": "", "gorev": "" ya da null, "kaynaklar": [{"ad": "kitap / kılavuz / makale adı", "url": "sadece emin olduğun ana sayfa adresi ya da \\"\\""}], "uyari": "" ya da null}`;
function dersTemizle(o, renk, konu) {
  if (!o || !Array.isArray(o.bolumler) || o.bolumler.length < 2) return null;
  const v = { baslik: konu || o.baslik, giris: o.giris || '' };
  const svg = akisSvg(renk, o.sema?.baslik || konu || o.baslik, o.sema?.adimlar);
  if (svg) v.gorsel = { aciklama: o.sema?.baslik || '', svg };
  v.bolumler = o.bolumler.filter(b => b && b.baslik && Array.isArray(b.maddeler)).slice(0, 6);
  v.tablo = o.tablo && Array.isArray(o.tablo.basliklar) && Array.isArray(o.tablo.satirlar) && o.tablo.satirlar.length ? o.tablo : null;
  v.vaka = o.vaka?.soru && o.vaka?.cevap ? o.vaka : null;
  v.sorular = (o.sorular || []).filter(q => q && q.soru && Array.isArray(q.secenekler) && q.secenekler.length === 4 && q.dogru >= 0 && q.dogru <= 3).slice(0, 3);
  v.ipucu = o.ipucu || '';
  v.gorev = o.gorev || null;
  v.kaynaklar = (o.kaynaklar || []).filter(k => k && k.ad).map(k => { let u = ''; try { const x = new URL(k.url); if (GUVENLI.test(x.hostname)) u = x.origin + '/'; } catch { } return u ? { ad: k.ad, url: u } : { ad: k.ad }; });
  v.uyari = o.uyari || null;
  return v;
}
const sonraki = (liste, gecmis) => liste.find(t => !(gecmis || []).includes(t));
async function vetDers() {
  const konu = sonraki(VET, arsiv.vet);
  const o = await ai(`Yeni mezun bir veteriner hekim için günlük pratik mini ders yaz. Konu (başlık aynen bu olsun): "${konu || 'Kendin seç: daha önce işlenmemiş ileri düzey pratik bir konu'}".
${konu ? '' : 'Daha önce işlenen konular: ' + (arsiv.vet || []).join(' | ')}
Doğruluk çok önemli: Merck/MSD Veterinary Manual, Plumb's Veterinary Drug Handbook, BSAVA, WSAVA, IRIS gibi standart kaynaklarda yerleşik bilgileri kullan; emin olmadığın rakamı yazma. Köpek ve kedi (uygunsa ruminant): referans aralıkları, artış/azalış nedenleri, yorum, ayırıcı tanı; gerekiyorsa tedavi ve doz (mg/kg, yol, sıklık). Aralık ve dozları "tablo"ya koy. Gerçekçi bir "vaka", 3 "sorular". "uyari": aralık ve dozların laboratuvara ve güncel formülere göre kontrol edilmesi gerektiğini hatırlat. "gorev": null.
Sadece JSON: ${DERS_JSON}
${KURAL}`, { sicaklik: 0.3 });
  const v = dersTemizle(o, '#0b7f82', konu);
  if (v) gunYaz('vet', v); else hatalar.push('Veteriner dersi yazılamadı');
}
async function kisiselDers() {
  const konu = sonraki(KISISEL, arsiv.kisisel);
  const o = await ai(`Gemide çalışan (sismik araştırma gemisinde online navigatör) bir genç için günlük kişisel gelişim / beden dili dersi yaz. Konu: "${konu || 'Kendin seç; beden dili ve kişisel gelişim arasında dönüşümlü, daha önce işlenmemiş bir konu'}".
Daha önce işlenenler: ${(arsiv.kisisel || []).join(' | ')}
Bilimsel kanıta dayan (çalışma ve kitapları "kaynaklar"a yaz), yaygın mitleri düzelt, somut örnekler ver (mülakat, iş yeri, gemi ve vardiya hayatı). "gorev": bugün yapılacak küçük bir görev. "sema": konunun 4-6 adımlık pratik uygulama sırası. "tablo": yap / yapma ya da işaret / anlam tablosu. 2-3 soru. "uyari": null.
Sadece JSON: ${DERS_JSON}
${KURAL}`, { sicaklik: 0.6 });
  const v = dersTemizle(o, '#2f8a4a', konu);
  if (v) gunYaz('kisisel', v); else hatalar.push('Kişisel gelişim dersi yazılamadı');
}
async function ozelDers(m) {
  const o = await ai(`"${m.ad}" adlı günlük bilgi modülü için bugünün dersini yaz. Modülün amacı: "${m.aciklama || m.ad}". Daha önce işlenen başlıklar (tekrar etme): ${(arsiv[m.id] || []).join(' | ') || '(yok)'}.
Sadece JSON: ${DERS_JSON}
${KURAL}`, { sicaklik: 0.6 });
  const v = dersTemizle(o, '#1d2b3a', '');
  if (v) gunYaz(m.id, v); else hatalar.push(`${m.ad} içeriği yazılamadı`);
}
async function ingilizce() {
  const yasak = new Set((arsiv.ingilizce_kelimeler || []).map(w => w.toLowerCase()));
  for (let d = 0; d < 2; d++) {
    const o = await ai(`B1-B2 seviyesinde Türk bir öğrenci için günlük İngilizce dersi hazırla. Tema kullanışlı olsun (iş, mülakat, kamu hizmeti, gemi hayatı / denizcilik İngilizcesi, ara sıra veterinerlik ya da enerji kelimeleri). Daha önce işlenen temalar: ${(arsiv.ingilizce || []).slice(-15).join(' | ')}.
ŞU KELİMELERİ KULLANMA (daha önce öğrenildi): ${[...yasak].join(', ') || '(yok)'}
Sadece JSON: {"baslik": "tema (Türkçe)", "giris": "1 cümle", "sema": {"baslik": "", "adimlar": ["temayla ilgili 4-5 kısa kalıp ya da adım (en fazla 55 karakter)"]}, "kelimeler": [5 x {"kelime": "", "okunus": "IPA", "tur": "isim/fiil/sıfat/zarf", "anlam": "Türkçe anlam", "ornek": "İngilizce örnek cümle", "ornek_tr": "Türkçesi"}], "cumleler": [5 x {"en": "", "tr": "", "not": "kalıbın Türkçe açıklaması"}], "alistirma": [ilk 3: {"tip": "bosluk", "soru": "bugünkü kelimelerle ___ boşluklu İngilizce cümle", "cevap": "kelime"}, son 3: {"tip": "ceviri", "soru": "Çevir: <Türkçe cümle>", "cevap": "doğal İngilizce çeviri"}], "kaynaklar": [{"ad": "Cambridge Dictionary", "url": "https://dictionary.cambridge.org/"}]}
Sadece istenen JSON'u döndür.`, { sicaklik: 0.7 });
    if (!o || !Array.isArray(o.kelimeler)) continue;
    const kel = o.kelimeler.filter(w => w && w.kelime && !yasak.has(String(w.kelime).toLowerCase()));
    if (kel.length < 5 && d === 0) { o.kelimeler.forEach(w => w?.kelime && yasak.add(String(w.kelime).toLowerCase())); continue; }
    if (kel.length < 3) break;
    const v = { baslik: o.baslik || 'Günün İngilizcesi', giris: o.giris || '' };
    const svg = akisSvg('#2a55cc', o.sema?.baslik || v.baslik, o.sema?.adimlar); if (svg) v.gorsel = { aciklama: o.sema?.baslik || '', svg };
    v.kelimeler = kel.slice(0, 5);
    v.cumleler = (o.cumleler || []).filter(c => c && c.en).slice(0, 5);
    v.alistirma = (o.alistirma || []).filter(a => a && a.soru && a.cevap && (a.tip === 'bosluk' || a.tip === 'ceviri')).slice(0, 6);
    v.kaynaklar = [{ ad: 'Cambridge Dictionary', url: 'https://dictionary.cambridge.org/' }, { ad: 'Oxford Learner\'s Dictionaries', url: 'https://www.oxfordlearnersdictionaries.com/' }];
    gunYaz('ingilizce', v);
    (arsiv.ingilizce_kelimeler = arsiv.ingilizce_kelimeler || []).push(...v.kelimeler.map(w => w.kelime));
    return;
  }
  hatalar.push('İngilizce dersi yazılamadı');
}

/* ---------------- ana akış ---------------- */
async function adim(ad, fn) {
  const t = Date.now(); log(`\n» ${ad}`);
  try { await fn(); } catch (e) { hatalar.push(`${ad}: ${e.message}`); log(`  ✗ ${ad}:`, e.stack || e.message); }
  log(`  (${Math.round((Date.now() - t) / 1000)} sn)`);
}
(async () => {
  log(`Günlük tarama ${TODAY} · yapay zekâ ${KEY ? 'açık' : 'KAPALI (GEMINI_API_KEY yok)'}`);
  if (calis('sonuc')) await adim('Başvuru sonuçları', sonucTara);
  if (calis('ilan')) await adim('İş ilanları', ilanTara);
  // Haberler her taramada yenilenir; dersler günde bir kez (o gün yoksa) yazılır.
  for (const [id, c] of Object.entries(HABER)) if (id === 'gundem' && calis(id)) await adim(c.ad, () => haberModulu(id, c));
  if (calis('vet') && !varMi('vet')) await adim('Veteriner dersi', vetDers);
  if (calis('ingilizce') && !varMi('ingilizce')) await adim('İngilizce', ingilizce);
  if (calis('kisisel') && !varMi('kisisel')) await adim('Kişisel gelişim', kisiselDers);
  for (const [id, c] of Object.entries(HABER)) if (id !== 'gundem' && calis(id)) await adim(c.ad, () => haberModulu(id, c));
  for (const m of moduller) if (calis(m.id) && (m.bicim === 'haber' || !varMi(m.id))) await adim(m.ad, () => (m.bicim === 'haber' ? ozelHaber(m) : ozelDers(m)));
  if (calis('arsa')) await adim('Malatya arsa', arsaTara);
  ilanTemizle(); arsaTemizle();

  wr(path.join(CIKTI, 'ilanlar.json'), ilanlar);
  wr(path.join(CIKTI, 'sonuclar.json'), sonuclar);
  wr(path.join(CIKTI, 'arsalar.json'), arsalar);
  wr(path.join(CIKTI, 'arsiv.json'), arsiv);
  wr(path.join(CIKTI, 'sorgular.json'), sorgular);
  const alanAd = { enerji: 'enerji', veteriner: 'veteriner', sismik: 'navigatör', isci: 'işçi/kura' };
  const ilanMetni = ozet.ilan ? `${ozet.ilan} yeni iş ilanı (${Object.entries(ozet.ilanAlan).map(([k, n]) => `${n} ${alanAd[k]}`).join(', ')})` : 'Yeni iş ilanı yok';
  wr(path.join(CIKTI, 'durum.json'), { sonTarama: new Date().toISOString(), sonOzet: `${ilanMetni}, ${ozet.arsa} yeni arsa ilanı, ${ozet.sonuc.length} başvuru sonucu; haberler güncellendi${hatalar.length ? '. Sorunlar: ' + hatalar.join('; ') : ''}`, yapayZeka: { model: MODELLER?.[0] || null, cagri: aiSayisi }, arama: say });

  const parcalar = [];
  if (ozet.sonuc.length) parcalar.push(`Başvurduğun ilanda gelişme var: ${ozet.sonuc.join('; ')}!`);
  parcalar.push(ilanMetni + (ozet.arsa ? `, ${ozet.arsa} Malatya arsa ihalesi` : '') + '.');
  if (ozet.basliklar.gundem) parcalar.push(`Gündem: ${ozet.basliklar.gundem}.`);
  if (ozet.basliklar.vet) parcalar.push(`Ders: ${ozet.basliklar.vet}.`);
  // Bildirim: günün ilk taraması (dersler yazıldı) ya da yeni ilan / arsa / sonuç varsa. Gün içi boş yenilemelerde sessiz.
  const bildir = ozet.sonuc.length || ozet.ilan || ozet.arsa || ozet.basliklar.vet || ozet.basliklar.ingilizce || ozet.basliklar.kisisel;
  if (process.env.NTFY_TOPIC && !DENEME && bildir) fs.writeFileSync(path.join(R, '_bildirim.json'), JSON.stringify({ topic: process.env.NTFY_TOPIC, title: `Tarayıcım · ${+TODAY.slice(8, 10)} ${AY}`, message: kisalt(parcalar.join(' '), 240), priority: ozet.sonuc.length ? 4 : 3, tags: [ozet.sonuc.length ? 'tada' : 'sunrise'], click: process.env.APP_URL || '' }));
  log(`\nBitti. Yapay zekâ çağrısı: ${aiSayisi}, arama: ${JSON.stringify(say)}, sorunlar: ${hatalar.join(' | ') || 'yok'}`);
})();
