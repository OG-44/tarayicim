// Siteyi _site klasörüne hazırlar: uygulama dosyaları + veriler + özet dosyaları (api/*.json).
// GitHub Actions her yüklemede çalıştırır; elle denemek için: node build.js
'use strict';
const fs = require('fs'), path = require('path');
const R = __dirname, OUT = path.join(R, '_site'), DATA = path.join(R, 'data'), GUN = path.join(DATA, 'gunluk');
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch { return d; } };
const wr = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); };
const flatten = v => v == null ? '' : typeof v === 'string' ? (v.startsWith('<svg') ? '' : v)
  : Array.isArray(v) ? v.map(flatten).join(' ')
  : typeof v === 'object' ? Object.entries(v).filter(([k]) => k !== 'gorsel').map(([, x]) => flatten(x)).join(' ') : String(v);

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(R, 'site'), OUT, { recursive: true });
fs.cpSync(DATA, path.join(OUT, 'data'), { recursive: true });

const list = [];
let bozuk = 0;
for (const n of fs.existsSync(GUN) ? fs.readdirSync(GUN).filter(n => n.endsWith('.json')) : []) {
  const e = rd(path.join(GUN, n), null);
  if (!e || !e.modul || !e.tarih) { bozuk++; continue; }
  list.push({ id: n.slice(0, -5), e });
}
list.sort((a, b) => (a.e.tarih < b.e.tarih ? 1 : -1));

const sonuclar = rd(path.join(DATA, 'sonuclar.json'), {});
const ilanlar = rd(path.join(DATA, 'ilanlar.json'), []).map(j => (sonuclar[j.id] ? { ...j, sonuc: sonuclar[j.id] } : j));

wr(path.join(OUT, 'api', 'ozet.json'), {
  ilanlar,
  arsalar: rd(path.join(DATA, 'arsalar.json'), []),
  durum: rd(path.join(DATA, 'durum.json'), {}),
  moduller: rd(path.join(DATA, 'moduller.json'), []),
  kullanici: rd(path.join(DATA, 'kullanici.json'), {}),
  sonuclar,
  gunluk: list.map(({ id, e }) => ({ id, tarih: e.tarih, modul: e.modul, baslik: e.veri?.baslik || '', saat: e.olusturma || '' })),
  adresler: [], pinVar: false, ses: false,
  yayin: new Date().toISOString()
});
wr(path.join(OUT, 'api', 'ara.json'), list.map(({ id, e }) => ({ id, tarih: e.tarih, modul: e.modul, baslik: e.veri?.baslik || '', metin: flatten(e.veri).toLocaleLowerCase('tr').replace(/\s+/g, ' ').slice(0, 3000) })));
const kel = [];
for (const { e } of list) if (e.modul === 'ingilizce') for (const w of e.veri?.kelimeler || []) kel.push({ ...w, tarih: e.tarih });
wr(path.join(OUT, 'api', 'kelimeler.json'), kel);
console.log(`Site hazır: ${list.length} günlük içerik, ${ilanlar.length} ilan${bozuk ? `, ${bozuk} bozuk dosya atlandı` : ''}.`);
