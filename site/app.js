'use strict';
{
/* ================= sabitler ================= */
const MODS = [
  { id: 'ilan', ad: 'İlanlar', renk: '#c81d33', tip: 'ilan' },
  { id: 'arsa', ad: 'Arsa', renk: '#8a5a12', tip: 'arsa' },
  { id: 'haberler', ad: 'Haberler', renk: '#1d2b3a', tip: 'haberler' },
  { id: 'vet', ad: 'Veteriner', renk: '#0b7f82', tip: 'genel', kick: 'Günün veteriner hekimlik notu' },
  { id: 'kisisel', ad: 'Kişisel', renk: '#2f8a4a', tip: 'genel', kick: 'Kişisel gelişim ve beden dili' },
  { id: 'ingilizce', ad: 'İngilizce', renk: '#2a55cc', tip: 'ingilizce', kick: 'Günün İngilizcesi · 5 kelime, 5 cümle' }
];
const NEWS = [
  { id: 'gundem', ad: 'Gündem', renk: '#b42318', tip: 'haber', kick: 'Türkiye ve dünyadan günün öne çıkan haberleri' },
  { id: 'enerji', ad: 'Enerji', renk: '#c25e00', tip: 'haber', kick: 'Petrol, gaz, elektrik ve yenilenebilir enerji' },
  { id: 'sismik', ad: 'Sismik', renk: '#0e6e86', tip: 'haber', kick: 'Dünya sismik sektörü ve depremler' },
  { id: 'malatya', ad: 'Malatya', renk: '#8e1f5a', tip: 'haber', kick: 'Malatya\'dan günün haberleri' }
];
const HOME = { id: 'bugun', ad: 'Bugün', renk: '#0c4a6e' };
const PAGES = { kartlar: { ad: 'Kartlar', renk: '#2a55cc' }, ara: { ad: 'Ara', renk: '#0c4a6e' }, ekle: { ad: 'Ekle', renk: '#11181d' } };
const OZEL_RENK = ['#d9480f', '#b0306a', '#5c6f12', '#0a6fa8', '#7a4f24', '#6741d9'];
const SRS_GUN = [0, 1, 2, 4, 8, 16];
const WAVE = '<svg class="wave" viewBox="0 0 1200 46" preserveAspectRatio="none" aria-hidden="true"><path d="M0 26C120 8 240 44 360 26S600 8 720 26 960 44 1080 26 1200 18 1200 18V46H0Z" fill="#fff"/></svg>';

/* ================= yardımcılar ================= */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const link = u => /^https:\/\//i.test(String(u || '')) ? esc(u) : '';
const photo = u => /^https:\/\/(upload|commons)\.wikimedia\.org\//i.test(String(u || '')) ? esc(u) : '';
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const trDate = (s, o) => parse(s).toLocaleDateString('tr-TR', o || { weekday: 'long', day: 'numeric', month: 'long' });
const daysLeft = s => Math.round((parse(s) - parse(today())) / 864e5);
const svgSrc = s => typeof s === 'string' && /^\s*<svg[\s>]/i.test(s) ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s) : '';
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const canSay = 'speechSynthesis' in window;
function say(t) {
  if (T.on && T.play) tPause();
  if (useEmel()) { const a = unlock(); clip('en', t).then(url => { a.onended = a.onerror = null; a.src = url; a.play().catch(() => {}); }).catch(() => sayDevice(t)); return; }
  sayDevice(t);
}
function sayDevice(t) {
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t), v = voiceFor('en');
    if (v) u.voice = v;
    u.lang = v ? String(v.lang).replace('_', '-') : 'en-US'; u.rate = 0.9;
    speechSynthesis.speak(u);
  } catch {}
}

/* ================= sesli okuma ================= */
const SES_DEF = { ses: '', hiz: 1.05, ton: 1.15, tarz: 'neseli' };
const TARZ = { neseli: ['Neşeli', 1.05, 1.15], sakin: ['Sakin', 0.92, 1.0], canli: ['Canlı', 1.15, 1.25] };
const sesCfg = () => ({ ...SES_DEF, ...store.get('ses', {}) });
const setSes = o => store.set('ses', { ...sesCfg(), ...o });
const T = { q: [], i: 0, j: 0, on: false, play: false, mode: '', title: '', sig: '', tok: 0, u: null, voices: [], last: -1, tt: 0 };
/* data-r: okunacak öğe. Boş = görünen metin; metin = o metin; dizi = [[dil, metin], ...] */
const R = x => ` data-r="${x == null ? '' : esc(Array.isArray(x) ? JSON.stringify(x.filter(p => p && p[1])) : x)}"`;
function loadVoices() { try { T.voices = speechSynthesis.getVoices() || []; } catch { T.voices = []; } }
if (canSay) { loadVoices(); speechSynthesis.onvoiceschanged = () => { loadVoices(); if ($('sesSheet') && !$('sesSheet').hidden) renderSheet(); }; }
function vScore(v) {
  const n = v.name || ''; let s = 0;
  if (/Emel/i.test(n)) s += 60;
  if (/Seda|Filiz|Yelda|Zeynep|Ay[sş]e|Female|Kad[ıi]n|Aria|Jenny|Ava|Emma|Samantha|Zira|Libby|Sonia/i.test(n)) s += 30;
  if (/Natural|Neural|Enhanced|Premium|Geli[sş]mi[sş]/i.test(n)) s += 20;
  if (/Google/i.test(n)) s += 12;
  if (/Tolga|Ahmet|Cem\b|Male|Erkek|Guy|David|Mark|Ryan|Daniel|Fred/i.test(n)) s -= 50;
  return s;
}
const vPool = l => T.voices.filter(v => String(v.lang).toLowerCase().replace('_', '-').startsWith(l));
function voiceFor(l) {
  const p = vPool(l); if (!p.length) return null;
  const want = l === 'tr' ? sesCfg().ses : '';
  return (want && p.find(v => v.name === want)) || p.slice().sort((a, b) => vScore(b) - vScore(a))[0];
}
function clean(t) {
  return String(t || '')
    .replace(/CO₂/g, 'karbondioksit').replace(/[₀-₉]/g, c => String(c.charCodeAt(0) - 8320))
    .replace(/\s*\/\s*m²/g, ' metrekare başına').replace(/m²/g, ' metrekare')
    .replace(/mg\/kg/gi, ' miligram bölü kilogram').replace(/ml\/kg/gi, ' mililitre bölü kilogram')
    .replace(/\bM(\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?)(?![\w])/g, '$1 büyüklüğünde')
    .replace(/~\s*/g, 'yaklaşık ').replace(/(\d)\s*\$/g, '$1 dolar').replace(/\$\s*(\d[\d.,]*)/g, '$1 dolar')
    .replace(/&/g, ' ve ').replace(/[·•|]/g, ', ').replace(/[→←‹›»«▶]/g, ' ')
    .replace(/([.!?:])\s*\.+/g, '$1').replace(/\s+/g, ' ').trim();
}
function sentences(t) {
  const out = [];
  for (let x of t.split(/(?<=[.!?…:;])\s+/)) {
    x = x.trim();
    while (x.length > 220) { let k = x.lastIndexOf(', ', 200); if (k < 60) k = x.lastIndexOf(' ', 200); if (k < 30) k = 200; out.push(x.slice(0, k + 1)); x = x.slice(k + 1).trim(); }
    if (x) out.push(x);
  }
  return out;
}
function partsOf(el) {
  const v = el.dataset.r;
  if (!v) return [['tr', el.innerText || '']];
  if (v[0] === '[') { try { return JSON.parse(v); } catch { return []; } }
  return [['tr', v]];
}
const readEls = () => [...document.querySelectorAll('#hero [data-r], #view [data-r]')];
const pageQueue = () => readEls().map((el, r) => ({ parts: partsOf(el), r }));
const pageSig = () => { const id = curId(); return [id, S.day[id] || '', S.filt, S.afilt || '', id === 'haberler' ? store.get('newsTab', '') : ''].join('|'); };
let AU = null, SILENT = '';
function unlock() { // telefonlar ilk sesi bir dokunuşla başlatmayı ister
  if (!AU) { AU = new Audio(); AU.preload = 'auto'; }
  if (!SILENT) {
    const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => { b[o + i] = c.charCodeAt(0); });
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44);
    SILENT = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  if (AU.paused) { AU.onended = AU.onerror = null; AU.src = SILENT; AU.play().catch(() => {}); }
  return AU;
}
const useEmel = () => !!S.ozet?.ses && sesCfg().kaynak !== 'cihaz';
/* ses istekleri sırası: aynı anda en fazla 3 istek, çalınacak bölüm öne geçer */
const CL = new Map(), CQ = []; let cBusy = 0;
function pump() {
  while (cBusy < 3 && CQ.length) {
    const job = CQ.shift(); cBusy++;
    api('/api/ses', { method: 'POST', body: JSON.stringify(job.b) }).then(x => job.ok(x.url), e => { CL.delete(job.k); job.no(e); }).finally(() => { cBusy--; pump(); });
  }
}
function clip(l, t, urgent = true) {
  const c = sesCfg(), r = Math.round((c.hiz * (l === 'en' ? 0.9 : 1) - 1) * 100), p = Math.round((c.ton - 1) * 60), k = [l, r, p, t].join('|');
  if (!CL.has(k)) CL.set(k, new Promise((ok, no) => { const job = { k, b: { l, t, r, p }, ok, no }; urgent ? CQ.unshift(job) : CQ.push(job); }));
  else if (urgent) { const i = CQ.findIndex(j => j.k === k); if (i > 0) CQ.unshift(...CQ.splice(i, 1)); }
  pump();
  return CL.get(k);
}
function clearQueue() { for (const j of CQ.splice(0)) { CL.delete(j.k); j.no(new Error('iptal')); } }
function prefetch(n = 3) {
  let i = T.i, j = T.j;
  for (let k = 0; k < n; k++) {
    j++; if (j >= (T.q[i]?.s.length || 0)) { i++; j = 0; }
    const it = T.q[i]; if (!it) return;
    clip(it.s[j][0], it.s[j][1], false).catch(() => {});
  }
}
const halt = () => { T.tok++; try { speechSynthesis.cancel(); } catch {} if (AU && !AU.paused) AU.pause(); };

function tStart(q, mode, title, from = 0) {
  const eng = useEmel() ? 'emel' : 'cihaz';
  if (eng === 'cihaz' && !canSay) { toast('Bu tarayıcı sesli okumayı desteklemiyor.'); return; }
  const list = q.map(x => ({ ...x, s: x.parts.flatMap(([l, t]) => {
    const c = clean(t); if (!c) return [];
    if (eng === 'cihaz') return sentences(c).map(z => [l, z]);
    if (c.length <= 1400) return [[l, c]];
    const out = []; let cur = '';
    for (const z of sentences(c)) { if (cur && (cur + ' ' + z).length > 1200) { out.push([l, cur]); cur = z; } else cur = cur ? cur + ' ' + z : z; }
    if (cur) out.push([l, cur]);
    return out;
  }) })).filter(x => x.s.length);
  if (!list.length) { toast('Bu sayfada okunacak metin yok.'); return; }
  halt(); clearQueue();
  if (eng === 'emel') unlock();
  Object.assign(T, { q: list, i: Math.max(0, Math.min(from, list.length - 1)), j: 0, on: true, play: true, mode, title, sig: pageSig(), last: -1, eng, cur: '' });
  speak();
  if (eng === 'emel') prefetch(200); // tüm bölümleri sırayla hazırlat; bir kez üretilen ses kalıcıdır
}
function speak() {
  const it = T.q[T.i]; if (!it) return tStop();
  const [l, t] = it.s[T.j];
  const tok = ++T.tok;
  const next = () => {
    if (tok !== T.tok || !T.play) return;
    T.tok++; T.j++;
    if (T.j >= it.s.length) { T.i++; T.j = 0; }
    if (T.i >= T.q.length) return tStop();
    if (T.eng === 'emel') return speak(); // arka planda zamanlayıcı kısılmasın diye beklemeden
    const tk = T.tok;
    setTimeout(() => { if (tk === T.tok && T.play && T.on) speak(); }, T.j ? 60 : 300);
  };
  mark();
  if (T.eng === 'emel') {
    T.wait = true; bar();
    const fail = () => {
      if (tok !== T.tok || !T.play) return;
      T.wait = false; T.cur = '';
      if (vPool(l).length) { T.msg = ''; deviceSay(l, t, next); } // telefonda bu dilde ses varsa onunla oku
      else { T.msg = 'Bu bölümün sesi hazırlanamadı, atlandı'; setTimeout(next, 700); }
      bar();
    };
    clip(l, t).catch(() => clip(l, t)).then(url => { // başarısız olursa bir kez daha dener
      if (tok !== T.tok || !T.play) return;
      T.wait = false; T.msg = ''; T.cur = T.i + '.' + T.j;
      const a = AU || unlock();
      a.onended = next;
      a.onerror = fail;
      a.src = url;
      a.play().catch(() => { if (tok === T.tok) { T.play = false; bar(); } });
      bar(); prefetch();
    }, fail);
    return;
  }
  deviceSay(l, t, next); bar();
}
function deviceSay(l, t, next) {
  if (!canSay) return next();
  const c = sesCfg(), v = voiceFor(l);
  const u = T.u = new SpeechSynthesisUtterance(t);
  if (v) u.voice = v;
  u.lang = v ? String(v.lang).replace('_', '-') : (l === 'en' ? 'en-US' : 'tr-TR');
  u.rate = Math.max(0.5, Math.min(2, c.hiz * (l === 'en' ? 0.9 : 1)));
  u.pitch = Math.max(0.5, Math.min(2, c.ton));
  u.onend = next;
  u.onerror = e => { if (e.error === 'interrupted' || e.error === 'canceled') return; next(); };
  try { if (speechSynthesis.paused) speechSynthesis.resume(); speechSynthesis.speak(u); } catch {}
}
function tPause() {
  T.play = false;
  if (T.eng === 'emel' && AU && T.cur === T.i + '.' + T.j) AU.pause(); // kaldığı yerden devam edebilsin
  else halt();
  bar();
}
function tResume() {
  if (!T.on) return;
  T.play = true;
  if (T.eng === 'emel' && AU && AU.src !== SILENT && T.cur === T.i + '.' + T.j && !AU.ended && AU.currentTime > 0) { AU.play().catch(() => {}); bar(); return; }
  speak();
}
function tJump(d) {
  if (!T.on) return; halt();
  if (d < 0 && T.j > 0) T.j = 0; else { T.i = Math.max(0, Math.min(T.q.length - 1, T.i + d)); T.j = 0; }
  T.play = true; speak();
}
function tAt(r) { const k = T.q.findIndex(x => x.r === r); if (k < 0) return; halt(); T.i = k; T.j = 0; T.play = true; speak(); }
function tStop() { T.on = false; T.play = false; halt(); clearQueue(); mark(); bar(); }
function mark(scroll = true) {
  document.querySelectorAll('.okunan').forEach(e => e.classList.remove('okunan'));
  if (!T.on || T.mode !== 'sayfa') return;
  const it = T.q[T.i], el = it && readEls()[it.r];
  if (!el) return;
  el.classList.add('okunan');
  if (scroll && T.last !== T.i) {
    T.last = T.i;
    const b = el.getBoundingClientRect();
    if (b.top < 70 || b.bottom > innerHeight - 190) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}
const ICO = {
  prev: '<path d="M5 5h2.6v14H5zM20 5v14L9 12z"/>', next: '<path d="M16.4 5H19v14h-2.6zM4 5l11 7-11 7z"/>',
  play: '<path d="M7 4.5l13 7.5-13 7.5z"/>', pause: '<path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z"/>',
  stop: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  ayar: '<path d="M4 7h9M19 7h1M4 17h3M13 17h7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="16" cy="7" r="2.8"/><circle cx="10" cy="17" r="2.8"/>',
  ses: '<path d="M4 9.5h4l5-4.5v14l-5-4.5H4z"/><path d="M16 8.5a4.5 4.5 0 0 1 0 7M18.6 6a8 8 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
};
const ico = (k, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="currentColor" aria-hidden="true">${ICO[k]}</svg>`;
function bar() {
  const p = $('player'); if (!p) return;
  const b = $('dinleBtn'); if (b) b.setAttribute('aria-pressed', String(T.on && T.mode === 'sayfa'));
  document.body.classList.toggle('pl-on', T.on);
  if (!T.on) { if (!T.tt) p.hidden = true; return; }
  clearTimeout(T.tt); T.tt = 0;
  p.hidden = false;
  const n = T.q.length, pc = Math.round((T.i + T.j / (T.q[T.i]?.s.length || 1)) / n * 100);
  const tarz = TARZ[sesCfg().tarz]?.[0] || 'Özel';
  if ('mediaSession' in navigator) {
    try {
      if (navigator.mediaSession.metadata?.title !== T.title) navigator.mediaSession.metadata = new MediaMetadata({ title: T.title, artist: 'Tarayıcım', album: 'Sesli okuma' });
      navigator.mediaSession.playbackState = T.play ? 'playing' : 'paused';
    } catch {}
  }
  p.innerHTML = `<div class="pl-bar"><i style="width:${pc}%"></i></div><div class="pl-in">
    <div class="pl-t"><b>${esc(T.title)}</b><span>${T.wait && T.play ? 'Ses hazırlanıyor…' : T.msg ? esc(T.msg) : `${T.i + 1} / ${n} · ${T.eng === 'emel' ? 'Emel' : 'Telefon sesi'} · ${esc(tarz)}`}</span></div>
    <button data-t="prev" aria-label="Geri">${ico('prev')}</button>
    <button data-t="play" class="pl-main" aria-label="${T.play ? 'Duraklat' : 'Devam et'}">${ico(T.play ? 'pause' : 'play', 26)}</button>
    <button data-t="next" aria-label="İleri">${ico('next')}</button>
    <button data-t="ayar" aria-label="Ses ayarları">${ico('ayar')}</button>
    <button data-t="stop" aria-label="Kapat">${ico('stop')}</button></div>`;
}
function toast(m) {
  const p = $('player'); if (!p || T.on) return;
  p.hidden = false;
  p.innerHTML = `<div class="pl-in"><div class="pl-t"><b>${esc(m)}</b></div></div>`;
  clearTimeout(T.tt); T.tt = setTimeout(() => { T.tt = 0; if (!T.on) p.hidden = true; }, 3000);
}
function dinle() {
  if (T.on && T.mode === 'sayfa' && T.sig === pageSig()) { T.play ? tPause() : tResume(); return; }
  const id = curId();
  if (id === 'bugun') return bulten();
  const nid = id === 'haberler' ? store.get('newsTab', 'gundem') : id;
  const title = isNews(nid) ? (modOf(nid)?.ad || '') + ' haberleri' : (modOf(id)?.ad || PAGES[id]?.ad || 'Sayfa');
  tStart(pageQueue(), 'sayfa', title);
}
const BULTEN_GIRIS = { gundem: 'Gündemde öne çıkan', enerji: 'Enerji dünyasında', sismik: 'Sismik dünyasında', malatya: "Malatya'da bugün" };
function bulten() {
  const h = new Date().getHours();
  const selam = h < 5 ? 'İyi vardiyalar' : h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : h < 22 ? 'İyi akşamlar' : 'İyi vardiyalar';
  const q = [], P = t => { if (t) q.push({ parts: [['tr', t]], r: -1 }); };
  P(`${selam}! Bugün ${trDate(today(), { day: 'numeric', month: 'long', weekday: 'long' })}. Senin için günün özetini hazırladım, hadi başlayalım!`);
  for (const j of newResults()) P(`Önce bir müjde! Başvurduğun ${j.kurum}, ${j.baslik} ilanının sonucu açıklandı. ${j.sonuc.ozet || ''} Ayrıntılar ana ekranda.`);
  const bek = applied().filter(j => !j.sonuc).length;
  if (bek) P(`Sonucunu beklediğin ${bek} başvurun var, her sabah kontrol ediyorum.`);
  const il = S.ozet?.ilanlar || [], acik = il.filter(isOpen), yeni = il.filter(isNew).length;
  if (acik.length) {
    P(`Kamu ilanlarında ${acik.length} açık ilan var${yeni ? `, ${yeni} tanesi yeni` : ''}.`);
    const y = acik.filter(j => j.sonBasvuru).sort((a, b) => a.sonBasvuru < b.sonBasvuru ? -1 : 1)[0];
    if (y) { const d = daysLeft(y.sonBasvuru); P(`Son başvurusu en yakın olan: ${y.kurum}, ${y.baslik}. ${d === 0 ? 'Bugün son gün, unutma!' : d === 1 ? 'Yarın son gün!' : d + ' gün kaldı.'}`); }
  } else P('Şu an başvurusu açık kamu ilanı görünmüyor. Ben her sabah takipteyim.');
  const ar = (S.ozet?.arsalar || []).filter(arsaOpen).filter(a => a.ihaleTarihi).sort((a, b) => a.ihaleTarihi < b.ihaleTarihi ? -1 : 1);
  if (ar.length) {
    const a = ar[0], d = daysLeft(a.ihaleTarihi);
    P(`Malatya'da ${ar.length} açık arsa ihalesi var. En yakını ${a.kurum}: ${a.baslik}. İhalesi ${d === 0 ? 'bugün' : d === 1 ? 'yarın' : d + ' gün sonra'}${a.ihaleSaati ? ', saat ' + a.ihaleSaati : ''}.`);
  }
  for (const m of [...NEWS, ...custom().filter(x => x.tip === 'haber')]) {
    const g = listOf(m.id).find(x => x.tarih === today()); if (!g) continue;
    const v = S.entries.get(g.id)?.veri;
    P(`${BULTEN_GIRIS[m.id] || m.ad + ' haberlerinde'}: ${v?.baslik || g.baslik}.`);
    const hs = Array.isArray(v?.haberler) ? v.haberler : [];
    [...hs.filter(x => x.onemli), ...hs.filter(x => !x.onemli)].slice(0, 2).forEach(x => P(`${x.baslik}. ${x.ozet || ''}`));
  }
  const ders = dailyMods().map(m => [m, listOf(m.id).find(x => x.tarih === today())]).filter(x => x[1]);
  if (ders.length) P(`Bugünün derslerinde seni şunlar bekliyor: ${ders.map(([m, g]) => `${m.ad} için ${g.baslik}`).join('; ')}.`);
  const due = dueWords();
  if (due && due.length) P(`Bir de ${due.length} kelime kartın tekrar bekliyor.`);
  P('Hepsi bu kadar! Harika bir gün geçirmen dileğiyle, kendine iyi bak!');
  tStart(q, 'bulten', 'Günün sesli özeti');
}
function openSheet() { const s = $('sesSheet'); s.hidden = false; renderSheet(); }
function renderSheet() {
  const c = sesCfg(), tr = vPool('tr'), cur = voiceFor('tr'), emel = useEmel();
  $('sesSheet').innerHTML = `<div class="sh-in" role="dialog" aria-label="Okuma sesi ayarları">
    <div class="row" style="justify-content:space-between"><h2 style="margin:0">Okuma sesi</h2><button class="chip" id="sesKapat">Kapat</button></div>
    ${S.ozet?.ses ? `<div class="f"><label>Ses kaynağı</label><div class="chips" style="padding-bottom:0"><button class="chip" data-kaynak="emel" aria-pressed="${emel}">Emel · doğal ses</button><button class="chip" data-kaynak="cihaz" aria-pressed="${!emel}">Telefonun sesi</button></div>
      <p class="meta" style="margin:6px 0 0">${emel ? 'Emel sesi bilgisayarda üretilir ve kaydedilir. Bir kez dinlenen bölüm sonra internetsiz de çalar. Ekran kilitliyken de okumaya devam eder.' : 'Okuma telefonun kendi sesiyle yapılır. Türkçe ses yoksa robotik olur: Ayarlar → Erişilebilirlik (ya da Genel yönetim) → Metin okuma çıkışı → Tercih edilen motor: Google Konuşma Hizmetleri → çark simgesi → Ses verilerini yükle → Türkçe. Sonra buradan beğendiğin sesi seç.'}</p></div>` : ''}
    <div class="f"><label>Tarz</label><div class="chips" style="padding-bottom:0">${Object.entries(TARZ).map(([k, [ad]]) => `<button class="chip" data-tarz="${k}" aria-pressed="${c.tarz === k}">${ad}</button>`).join('')}</div></div>
    ${emel ? '' : `<div class="f"><label for="sesSec">Ses</label>${tr.length ? `<select id="sesSec"><option value="">Otomatik: en uygun kadın sesi</option>${tr.map(v => `<option value="${esc(v.name)}" ${c.ses === v.name ? 'selected' : ''}>${esc(v.name)}${v.localService === false ? ' (internet gerekir)' : ''}</option>`).join('')}</select><p class="meta" style="margin:6px 0 0">Şu an: ${esc(cur?.name || '')}</p>` : '<p class="warn" style="margin:0">Bu cihazda Türkçe ses bulunamadı. Aşağıdaki ipucuyla Türkçe sesi yükleyebilirsin.</p>'}</div>`}
    <div class="f"><label for="sesHiz">Hız <b id="hizV">${c.hiz.toFixed(2)}</b></label><input type="range" id="sesHiz" min="0.7" max="1.5" step="0.05" value="${c.hiz}"></div>
    <div class="f"><label for="sesTon">Ton (yüksek = daha neşeli) <b id="tonV">${c.ton.toFixed(2)}</b></label><input type="range" id="sesTon" min="0.8" max="1.6" step="0.05" value="${c.ton}"></div>
    <button class="btn" id="sesDene">${ico('ses', 20)} Sesi dene</button>
    <p class="meta">${emel ? 'Emel sesi için bilgisayarda internet olmalı. İnternet yoksa daha önce dinlenen bölümler yine çalar, yeni bölümler telefonun sesiyle okunur.' : ''}</p>
    <p class="meta" ${emel ? 'hidden' : ''}>Sesin kalitesi telefonundaki ses motoruna bağlı. Android: Ayarlar › Erişilebilirlik › Metin okuma çıkışı › Google › Ses verilerini yükle › Türkçe. İnternetsiz de çalışır. iPhone: Ayarlar › Erişilebilirlik › Seslendirilen İçerik › Sesler › Türkçe › Yelda (Gelişmiş). Microsoft Edge'de "Emel (Natural)" sesi çıkarsa o en doğal olanı, ama internet ister.</p>
  </div>`;
}
const DENEME = 'Merhaba! Ben senin okuma arkadaşınım. Bugün de birlikte güzel şeyler öğreneceğiz, hadi başlayalım!';
function sesDene() {
  if (T.on && T.play) tPause();
  if (useEmel()) {
    const a = unlock();
    clip('tr', DENEME).then(url => { a.onended = a.onerror = null; a.src = url; a.play().catch(() => {}); }).catch(() => toast('Emel sesi şu an üretilemedi. Bilgisayarın internetini kontrol et.'));
    return;
  }
  if (!canSay) return;
  try {
    speechSynthesis.cancel();
    const c = sesCfg(), v = voiceFor('tr');
    const u = new SpeechSynthesisUtterance(DENEME);
    if (v) u.voice = v;
    u.lang = v ? String(v.lang).replace('_', '-') : 'tr-TR'; u.rate = c.hiz; u.pitch = c.ton;
    speechSynthesis.speak(u);
  } catch {}
}
const norm = s => String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();

/* ================= durum ================= */
const S = {
  ozet: null, user: {}, entries: new Map(), pending: new Set(), day: {}, quiz: {}, ex: {},
  filt: store.get('filt', 'acik'), err: '', pin: false, words: null, card: null,
  searchQ: '', searchRes: null, sig: '', lastSeen: store.get('seenAt', '')
};

/* ================= bulut veri katmanı =================
   İçerikler GitHub Pages'ten (api/*.json, data/...) okunur.
   Kullanıcı işaretleri telefonda saklanır; anahtar girildiyse GitHub deposuna da yazılır
   (sabah taraması başvurularını oradan okur). */
const REPO = store.get('ghRepo', '') || (/\.github\.io$/.test(location.hostname) ? location.hostname.split('.')[0] + '/' + (location.pathname.split('/')[1] || location.hostname) : '');
const ghTok = () => store.get('ghToken', '');
const SHA = {};
const b64e = s => { const u = new TextEncoder().encode(s); let x = ''; for (let i = 0; i < u.length; i += 8192) x += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(x); };
const b64d = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
async function ghReq(file, put, tries = 2) {
  if (!REPO || !ghTok()) throw new Error('anahtar');
  const u = `https://api.github.com/repos/${REPO}/contents/${file}`;
  const h = { Authorization: 'Bearer ' + ghTok(), Accept: 'application/vnd.github+json' };
  if (put === undefined) {
    const r = await fetch(u + '?ref=main&t=' + Date.now(), { headers: h, cache: 'no-store' });
    if (r.status === 404) { SHA[file] = ''; return null; }
    if (!r.ok) throw new Error('gh ' + r.status);
    const j = await r.json(); SHA[file] = j.sha;
    return JSON.parse(b64d(j.content));
  }
  if (SHA[file] === undefined) await ghReq(file);
  const b = { message: 'Telefondan: ' + file + ' [skip ci]', content: b64e(JSON.stringify(put, null, 1) + '\n'), branch: 'main' };
  if (SHA[file]) b.sha = SHA[file];
  const r = await fetch(u, { method: 'PUT', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  if ((r.status === 409 || r.status === 422) && tries > 1) { await ghReq(file); return ghReq(file, put, tries - 1); }
  if (!r.ok) throw new Error('gh ' + r.status);
  SHA[file] = (await r.json()).content.sha;
  return put;
}
let ghChain = Promise.resolve();
const ghPut = (f, o) => (ghChain = ghChain.catch(() => {}).then(() => ghReq(f, o)));
const getJ = async (p, deneme = 2) => {
  try {
    const r = await fetch(p + (p.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const t = await r.text();
    try { return JSON.parse(t); } catch { throw new Error('veri bozuk geldi: ' + t.slice(0, 60).replace(/\s+/g, ' ')); }
  } catch (e) {
    if (deneme > 1) { await new Promise(r => setTimeout(r, 1500)); return getJ(p, deneme - 1); }
    throw e;
  }
};
let araIdx = null;
const elleListe = () => Array.isArray(S.user.elle) ? S.user.elle : [];

async function api(p, opt = {}) {
  const b = opt.body ? JSON.parse(opt.body) : null;
  if (p === '/api/ozet') {
    let o;
    try { o = await getJ('api/ozet.json'); store.set('ozetYedek', o); S.cevrimdisi = false; }
    catch (e) { o = store.get('ozetYedek', null); if (!o) throw e; S.cevrimdisi = true; }
    let u = store.get('kullanici', null);
    if (ghTok()) { try { const g = await ghReq('data/kullanici.json'); if (g) { u = g; store.set('kullanici', g); } S.esit = 'tamam'; } catch (e) { S.esit = e.message === 'gh 401' || e.message === 'gh 403' || e.message === 'gh 404' ? 'anahtar' : 'hata'; } }
    o.kullanici = u || o.kullanici || {};
    return o;
  }
  let m;
  if ((m = p.match(/^\/api\/gunluk\/([^/]+)$/))) { const id = decodeURIComponent(m[1]); const e = await getJ('data/gunluk/' + encodeURIComponent(id) + '.json'); e.id = id; return e; }
  if (p.startsWith('/api/ara')) {
    const q = decodeURIComponent(p.split('q=')[1] || '').trim().toLocaleLowerCase('tr');
    if (q.length < 2) return [];
    araIdx = araIdx || await getJ('api/ara.json');
    const words = q.split(/\s+/);
    return araIdx.filter(c => words.every(w => c.metin.includes(w) || (c.baslik || '').toLocaleLowerCase('tr').includes(w))).slice(0, 50).map(c => {
      const i = c.metin.indexOf(words[0]);
      return { id: c.id, tarih: c.tarih, modul: c.modul, baslik: c.baslik, parca: i >= 0 ? c.metin.slice(Math.max(0, i - 60), i + 120) : '' };
    });
  }
  if (p === '/api/kelimeler') return getJ('api/kelimeler.json');
  if (p === '/api/kullanici') {
    store.set('kullanici', b);
    if (!ghTok()) return { tamam: true, yerel: true };
    await ghPut('data/kullanici.json', b); S.esit = 'tamam';
    return { tamam: true };
  }
  if (p === '/api/ilan-ekle') {
    const url = /^https:\/\/\S{3,500}$/i.test(String(b.url || '').trim()) ? String(b.url).trim() : '';
    const j = { id: 'elle-' + Date.now().toString(36), baslik: String(b.baslik).slice(0, 160), kurum: String(b.kurum).slice(0, 120), alan: ['enerji', 'veteriner', 'sismik', 'isci'].includes(b.alan) ? b.alan : 'isci', tur: '', il: '', sonBasvuru: '', url, ozet: 'Uygulamadan elle eklenen başvuru.', sartlar: '', eklenme: new Date().toISOString(), kaynak: 'elle' };
    S.user.elle = [...elleListe(), j];
    return j;
  }
  if (p === '/api/moduller') {
    if (!ghTok()) throw new Error('anahtar');
    const clean = b.slice(0, 30).map(x => ({ id: x.id, ad: String(x.ad).slice(0, 20), aciklama: String(x.aciklama).slice(0, 1500), web: !!x.web, bicim: x.bicim === 'haber' ? 'haber' : 'ders', aktif: x.aktif !== false, olusturma: x.olusturma || new Date().toISOString() }));
    await ghPut('data/moduller.json', clean);
    return clean;
  }
  throw new Error('yok');
}

/* ================= şimdi tara =================
   Anahtarda "Actions: Read and write" izni varsa GitHub'daki tarama iş akışı telefondan başlatılır
   ve bitene kadar durumu izlenir. */
const WF = () => `https://api.github.com/repos/${REPO}/actions/workflows/gunluk.yml`;
const ghH = () => ({ Authorization: 'Bearer ' + ghTok(), Accept: 'application/vnd.github+json' });
const taraSuruyor = () => ['basladi', 'suruyor'].includes(S.tara?.durum);
let taraT = null;
function taraIzle() {
  if (taraT) return;
  taraT = setInterval(() => { if (!taraSuruyor()) { clearInterval(taraT); taraT = null; return; } taraDurum(); }, 30000);
}
function taraCiz() { const el = $('taraKart'); if (el) el.outerHTML = taraKart(); }
async function taraDurum() {
  if (!REPO || !ghTok()) return;
  try {
    const r = await fetch(WF() + '/runs?per_page=1&t=' + Date.now(), { headers: ghH(), cache: 'no-store' });
    if (!r.ok) { if (r.status === 403 || r.status === 404) S.tara = { ...(S.tara || {}), yetki: false }; return taraCiz(); }
    const run = (await r.json()).workflow_runs?.[0];
    const once = S.tara || {};
    if (once.durum === 'basladi' && (!run || Date.parse(run.created_at) < once.istek - 120000)) {
      // istek gönderildi ama çalışma henüz listede yok
      if (Date.now() - once.istek > 5 * 60000) { S.tara = { durum: 'hata', yetki: true }; toast('Tarama başlamadı. Biraz sonra yeniden dene.'); }
      return taraCiz();
    }
    if (!run) return;
    const surer = run.status !== 'completed';
    S.tara = { durum: surer ? 'suruyor' : run.conclusion === 'success' ? 'bitti' : 'hata', basla: run.run_started_at || run.created_at, sira: run.status === 'queued', yetki: true };
    if (taraSuruyor()) taraIzle();
    else if (once.durum === 'basladi' || once.durum === 'suruyor') { toast(run.conclusion === 'success' ? 'Tarama bitti, haberler ve ilanlar güncellendi.' : 'Tarama bir sorunla bitti.'); load(); }
  } catch { }
  taraCiz();
}
async function taraBaslat() {
  if (taraSuruyor()) return;
  try {
    const r = await fetch(WF() + '/dispatches', { method: 'POST', headers: { ...ghH(), 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: 'main' }) });
    if (r.status === 401 || r.status === 403 || r.status === 404) { S.tara = { yetki: false }; return taraCiz(); }
    if (!r.ok) throw new Error(String(r.status));
    S.tara = { durum: 'basladi', istek: Date.now(), yetki: true };
    taraCiz(); taraIzle();
    toast('Tarama başlatıldı. Yaklaşık 10-15 dakika sonra yeni haberler gelir.');
  } catch { toast('Tarama başlatılamadı. İnternet bağlantını kontrol et.'); }
}
function taraKart() {
  const d = S.ozet?.durum || {}, t = S.tara || {};
  const son = d.sonTarama ? new Date(d.sonTarama).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'henüz yok';
  const dk = t.basla ? Math.max(0, Math.round((Date.now() - Date.parse(t.basla)) / 60000)) : 0;
  let durum = '', dugme = '';
  if (!ghTok() || S.esit === 'anahtar') durum = `<p class="meta" style="margin:8px 0 0">İstediğin an taramak için aşağıdaki Eşitleme bölümüne ${ghTok() ? 'çalışan bir' : ''} GitHub anahtarı gir.</p>`;
  else if (t.yetki === false) durum = '<p class="meta" style="margin:8px 0 0"><b>Anahtarın tarama başlatma izni yok.</b> GitHub\'da anahtarını düzenleyip Repository permissions → <b>Actions: Read and write</b> iznini ekle, ya da anahtarı bu telefondan kaldırıp Eşitleme bölümündeki <b>Anahtar oluştur</b> düğmesiyle yenisini al.</p>';
  else if (t.durum === 'basladi') durum = '<p style="margin:8px 0 0"><b>Tarama isteği gönderildi.</b> Başlaması bekleniyor…</p>';
  else if (t.durum === 'suruyor') durum = `<p style="margin:8px 0 0"><b>${t.sira ? 'Tarama sırada bekliyor' : `Tarama sürüyor · ${dk ? dk + ' dk önce başladı' : 'yeni başladı'}`}.</b> Genelde 10-15 dakika sürer; bitince içerikler kendiliğinden yenilenir.</p>`;
  else if (t.durum === 'hata') durum = '<p class="meta" style="margin:8px 0 0">Son tarama bir sorunla bitti. Yeniden deneyebilirsin.</p>';
  if (ghTok() && S.esit !== 'anahtar' && t.yetki !== false) dugme = `<button class="btn" id="taraBtn" type="button" style="margin-top:10px"${taraSuruyor() ? ' disabled' : ''}>${taraSuruyor() ? 'Taranıyor…' : 'Şimdi tara'}</button>`;
  return `<div class="card" id="taraKart"><p style="margin:0"><b>Son tarama:</b> ${esc(son)}</p>${d.sonOzet ? `<p class="meta" style="margin:4px 0 0">${esc(d.sonOzet)}</p>` : ''}
    <p class="meta" style="margin:6px 0 0">Haberler ve ilanlar günde dört kez (10:00, 14:00, 18:00, 22:00 civarı) kendiliğinden yenilenir; dersler her sabah gelir.</p>${durum}${dugme}</div>`;
}

function elleBirlestir(o) { // telefondan eklenen başvurular ve bulunan sonuçlar listeye katılır
  const ids = new Set((o.ilanlar || []).map(j => j.id));
  for (const j of elleListe()) if (!ids.has(j.id)) o.ilanlar.push({ ...j, ...(o.sonuclar?.[j.id] ? { sonuc: o.sonuclar[j.id] } : {}) });
}

async function load() {
  try {
    const o = await api('/api/ozet');
    const first = !S.ozet;
    if (first) S.user = o.kullanici || {};
    // gün içinde yeniden yazılan haberlerin eski kopyasını unut
    for (const g of o.gunluk || []) { const c = S.entries.get(g.id); if (c && g.saat && c.olusturma && c.olusturma !== g.saat) S.entries.delete(g.id); }
    if (ghTok() && !taraSuruyor()) setTimeout(taraDurum, first ? 1500 : 0);
    elleBirlestir(o);
    const sig = JSON.stringify([o.durum, o.gunluk.length, o.ilanlar.length, o.moduller, S.esit, S.cevrimdisi]);
    S.ozet = o; S.pin = false;
    S.err = S.cevrimdisi ? 'İnternet yok: en son indirilen içerikler gösteriliyor.' : '';
    if (first || sig !== S.sig) { S.sig = sig; S.words = null; if (!busyTyping()) render(); }
    if (first) setTimeout(() => store.set('seenAt', new Date().toISOString()), 5000);
  } catch (e) {
    S.err = 'İçeriklere ulaşılamadı. İnternet bağlantını kontrol et. (Ayrıntı: ' + String(e && (e.message || e.name) || e).slice(0, 120) + ')';
    render();
  }
}
const busyTyping = () => { const a = document.activeElement; return a && /INPUT|TEXTAREA|SELECT/.test(a.tagName); };

let saveT;
function saveUser() {
  clearTimeout(saveT);
  saveT = setTimeout(() => api('/api/kullanici', { method: 'POST', body: JSON.stringify(S.user) })
    .then(x => { const el = $('saved'); if (el) el.textContent = x.yerel ? 'Telefona kaydedildi' : 'Kaydedildi'; })
    .catch(() => { S.esit = 'hata'; const el = $('saved'); if (el) el.textContent = 'Telefona kaydedildi, GitHub\'a yazılamadı'; }), 600);
}
const U = k => (S.user[k] = S.user[k] || {});

function getEntry(id) {
  if (S.entries.has(id)) return S.entries.get(id);
  if (!S.pending.has(id)) {
    S.pending.add(id);
    api('/api/gunluk/' + encodeURIComponent(id)).then(e => { S.entries.set(id, e); render(); }).catch(() => {}).finally(() => S.pending.delete(id));
  }
  return null;
}

/* ================= modüller ================= */
const custom = () => (S.ozet?.moduller || []).filter(m => m.aktif !== false).map((m, i) => ({ ...m, renk: OZEL_RENK[i % OZEL_RENK.length], tip: m.bicim === 'haber' ? 'haber' : 'genel', kick: m.aciklama }));
const allMods = () => [...MODS, ...custom()];
const dailyMods = () => allMods().filter(m => m.tip === 'genel' || m.tip === 'ingilizce');
const isNews = id => NEWS.some(n => n.id === id);
const curId = () => {
  const h = location.hash.slice(1);
  if (h === 'bugun' || PAGES[h] || isNews(h) || allMods().some(m => m.id === h)) return h;
  return 'bugun';
};
const modOf = id => [...allMods(), ...NEWS].find(m => m.id === id);
const listOf = id => (S.ozet?.gunluk || []).filter(g => g.modul === id);
function dayOf(id) {
  if (S.day[id]) return S.day[id];
  const l = listOf(id);
  return l.some(g => g.tarih === today()) ? today() : (l[0]?.tarih || today());
}

function tabs() {
  const c = curId(), cur = isNews(c) ? 'haberler' : c;
  const badge = { ilan: (S.ozet?.ilanlar || []).filter(isNew).length + newResults().length, arsa: (S.ozet?.arsalar || []).filter(isNew).length };
  const items = [HOME, ...allMods(), { id: 'ekle', ad: '+ Ekle', renk: '#11181d' }];
  $('tabs').innerHTML = items.map(m => `<a href="#${esc(m.id)}" style="--k:${esc(m.renk)}" ${m.id === cur ? 'aria-current="page"' : ''}><i></i>${esc(m.ad)}${badge[m.id] ? `<em>${badge[m.id]}</em>` : ''}</a>`).join('');
}
function hero(color, html, wave) {
  document.documentElement.style.setProperty('--c', color);
  $('hero').style.background = color;
  $('hero').innerHTML = `${wave ? WAVE : ''}<div>${html}</div>`;
}

/* ================= ana sayfa ================= */
function renderHome() {
  const h = new Date().getHours();
  const selam = h < 5 ? 'İyi vardiyalar' : h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : h < 22 ? 'İyi akşamlar' : 'İyi vardiyalar';
  const ilanlar = S.ozet?.ilanlar || [];
  const acik = ilanlar.filter(isOpen);
  const yeni = ilanlar.filter(isNew).length;
  const due = dueWords();
  hero(HOME.renk, `<div class="kick">${selam}</div><h1>${esc(trDate(today(), { day: 'numeric', month: 'long', weekday: 'long' }))}</h1><p>Bugünün dersleri, kelimelerin ve kamu ilanları burada. Dersler her sabah 10:00'da gelir; haberler ve ilanlar gün içinde dört kez yenilenir.</p>`, true);
  const cards = dailyMods().map(m => {
    const g = listOf(m.id).find(x => x.tarih === today());
    const e = g ? getEntry(g.id) : null;
    const src = svgSrc(e?.veri?.gorsel?.svg);
    const done = g && S.user.gorev?.[g.id];
    return `<a class="mod" href="#${esc(m.id)}" style="--k:${esc(m.renk)}"><div><span class="meta">${esc(m.ad)}${done ? ' · görev tamam' : ''}</span><b>${esc(g?.baslik || 'Bugünün içeriği 10:00\'da gelecek')}</b><span class="meta">${g ? 'Okumak için dokun' : 'Arşivden önceki günleri okuyabilirsin'}</span></div>${src ? `<img src="${src}" alt="">` : '<span class="ph"></span>'}</a>`;
  }).join('');
  const yak = acik.filter(j => j.sonBasvuru).sort((a, b) => a.sonBasvuru < b.sonBasvuru ? -1 : 1).slice(0, 3);
  const d = S.ozet?.durum || {};
  const son = d.sonTarama ? new Date(d.sonTarama).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'henüz yok';
  const res = newResults();
  $('view').innerHTML = `
    ${S.err ? `<p class="status err">${esc(S.err)}</p>` : ''}
    ${res.map(j => { const u = link(j.sonuc.url); return `<div class="card alarm yanip" role="alert"${R(`Müjde! Başvurduğun ${j.kurum}, ${j.baslik} ilanının sonucu açıklandı. ${j.sonuc.ozet || ''}`)}>
      <span class="meta" style="color:inherit;opacity:.9">Başvurduğun ilanın sonucu açıklandı${j.sonuc.tarih ? ' · ' + esc(trDate(j.sonuc.tarih, { day: 'numeric', month: 'long' })) : ''}</span>
      <h3>${esc(j.kurum)}: ${esc(j.baslik)}</h3>
      ${j.sonuc.ozet ? `<p style="margin:0 0 8px">${esc(j.sonuc.ozet)}</p>` : ''}
      <div class="row">${u ? `<a class="btn" href="${u}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;text-decoration:none">Sonuca git</a>` : ''}<button class="btn ghost" data-sonucgor="${esc(j.id)}">Gördüm, kapat</button></div>
    </div>`; }).join('')}
    <div class="stat">
      <a href="#ilan" class="card" style="text-decoration:none;margin:0"><b>${acik.length}</b><span class="meta">açık ilan${yeni ? ` · ${yeni} yeni` : ''}</span></a>
      <a href="#arsa" class="card" style="text-decoration:none;margin:0"><b>${(S.ozet?.arsalar || []).filter(arsaOpen).length}</b><span class="meta">açık arsa ihalesi</span></a>
      <a href="#kartlar" class="card" style="text-decoration:none;margin:0"><b>${due == null ? '…' : due.length}</b><span class="meta">tekrar bekleyen kelime</span></a>
    </div>
    ${canSay || S.ozet?.ses ? `<button class="card listen" id="bultenBtn"><span class="pl-ic">${ico('play', 24)}</span><span><b>Günün sesli özeti</b><span class="meta">İlanlar, arsalar, haberler ve dersler · yaklaşık 3 dakika</span></span></button>` : ''}
    <h2>Bugün</h2>
    <div class="mods">${cards}</div>
    <h2>Haberlerde bugün</h2>
    <div class="mods">${[...NEWS, ...custom().filter(m => m.tip === 'haber')].map(m => {
      const g = listOf(m.id).find(x => x.tarih === today());
      if (g) getEntry(g.id); // sesli özet için önceden yükle
      return `<a class="mod" href="#${esc(m.id)}" style="--k:${esc(m.renk)};grid-template-columns:1fr;min-height:0"><div><span class="meta">${esc(m.ad)}</span><b>${esc(g?.baslik || 'Bugünün haberleri 10:00\'da gelecek')}</b></div></a>`;
    }).join('')}</div>
    <h2>Yaklaşan son başvurular</h2>
    ${yak.length ? yak.map(j => `<a href="#ilan" class="card" style="display:block;text-decoration:none"><span class="meta">${esc(j.kurum)}</span><h3>${esc(j.baslik)}</h3>${dueHtml(j)}</a>`).join('') : '<p class="meta">Şu an son başvuru tarihi yaklaşan açık ilan yok. İlanlar gün içinde dört kez taranır.</p>'}
    ${(() => { const a = (S.ozet?.arsalar || []).filter(arsaOpen).filter(x => x.ihaleTarihi).sort((x, y) => x.ihaleTarihi < y.ihaleTarihi ? -1 : 1).slice(0, 3); return a.length ? `<h2>Yaklaşan arsa ihaleleri</h2>${a.map(x => `<a href="#arsa" class="card" style="display:block;text-decoration:none"><span class="meta">${esc(x.kurum)} · ${esc(x.ilce || '')}</span><h3>${esc(x.baslik)}</h3>${ihaleHtml(x)}</a>`).join('')}` : ''; })()}
    <h2>Tarama</h2>
    ${taraKart()}
    <h2>Eşitleme</h2>
    ${esitKart()}`;
}
// GitHub'ın anahtar formunu ad, süre ve izinler dolu olarak açan bağlantı
const anahtarUrl = () => 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({ name: 'Tarayicim telefon', description: 'Günlük Tarayıcım uygulaması', expires_in: '365', contents: 'write', actions: 'write' });
function esitKart() {
  const t = ghTok(), s = S.esit;
  if (t && s !== 'anahtar') return `<div class="card"><p style="margin:0 0 8px"><b>${s === 'hata' ? 'GitHub\'a şu an ulaşılamadı.' : 'Başvuru işaretlerin GitHub\'a kaydediliyor.'}</b> Sabah taraması başvurduğun ilanların sonucunu buradan takip eder.</p>
    <div class="meta" style="margin:0 0 8px">Depo: ${esc(REPO || '?')}</div><button class="btn ghost" id="anahtarSil" type="button">Anahtarı bu telefondan kaldır</button></div>`;
  return `<form id="anahtar" class="card">
    <p style="margin:0 0 8px">${s === 'anahtar' ? '<b>Kayıtlı anahtar çalışmıyor.</b> Süresi dolmuş ya da yetkisi eksik olabilir. ' : ''}İşaretlerin şu an yalnızca bu telefonda duruyor. Başvuru sonuçlarının takip edilmesi ve yeni tarayıcı ekleyebilmen için GitHub erişim anahtarını bir kez gir.</p>
    <ol class="meta" style="margin:0 0 10px;padding-left:18px">
      <li>Aşağıdaki <b>Anahtar oluştur</b> düğmesine bas. GitHub açılır; ad, süre (1 yıl) ve izinler hazır gelir. Giriş istenirse GitHub hesabınla gir.</li>
      <li><b>Repository access</b> bölümünde <b>Only select repositories</b> seç ve listeden <b>${esc(REPO ? REPO.split('/')[1] : 'uygulamanın deposu')}</b> deposunu işaretle.</li>
      <li>En alttaki <b>Generate token</b> düğmesine bas, çıkan anahtarı kopyala.</li>
      <li>Bu sayfaya dön, anahtarı aşağıya yapıştır ve Kaydet'e bas. Anahtar yalnızca bu telefonda saklanır.</li></ol>
    <a class="btn ghost" href="${esc(anahtarUrl())}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;text-decoration:none;margin:0 0 12px">Anahtar oluştur</a>
    <details style="margin:0 0 10px"><summary>Düğme formu doldurmazsa</summary><p class="meta" style="margin:8px 0 0">github.com → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token. Repository permissions: <b>Contents: Read and write</b> ve <b>Actions: Read and write</b>. Süreyi en uzun seç.</p></details>
    <div class="f"><label for="ghTok">Erişim anahtarı</label><input id="ghTok" type="password" autocomplete="off" placeholder="github_pat_…" required></div>
    <button class="btn" type="submit">Kaydet</button></form>`;
}

/* ================= ilanlar ================= */
const isNew = j => !!S.lastSeen && (j.eklenme || '') > S.lastSeen;
const isOpen = j => !j.sonBasvuru || daysLeft(j.sonBasvuru) >= 0;
const FILT = [['acik', 'Başvurusu açık'], ['yeni', 'Yeni'], ['basvuru', 'Başvurduklarım'], ['kayit', 'Kaydettiklerim'], ['enerji', 'Enerji sistemleri'], ['veteriner', 'Veteriner'], ['sismik', 'Sismik navigatör'], ['isci', 'İşçi / kura'], ['hepsi', 'Tümü']];
const ALAN = { enerji: 'Enerji sistemleri', veteriner: 'Veteriner hekim', sismik: 'Sismik navigatör', isci: 'Kamu işçi / kura' };
const applied = () => (S.ozet?.ilanlar || []).filter(j => S.user.ilan?.[j.id] === 'basvurdum');
// sonuç görülmedi: hiç kapatılmadıysa ya da kapatıldıktan sonra sonuç güncellendiyse (ör. sözlü sınav listesinden sonra kesin sonuç)
const unseen = j => { if (!j.sonuc) return false; const g = S.user.sonucGor?.[j.id]; return !g || (!!j.sonuc.guncelleme && g < j.sonuc.guncelleme); };
const newResults = () => applied().filter(unseen);
function sonucHtml(j, s) {
  if (j.sonuc) {
    const u = link(j.sonuc.url);
    return `<div class="sonuc${s === 'basvurdum' && unseen(j) ? ' yanip' : ''}"><b>Sonuç açıklandı${j.sonuc.tur ? ' · ' + esc(j.sonuc.tur) : ''}${j.sonuc.tarih ? ' · ' + esc(trDate(j.sonuc.tarih, { day: 'numeric', month: 'long' })) : ''}</b>${j.sonuc.ozet ? `<p style="margin:4px 0 0">${esc(j.sonuc.ozet)}</p>` : ''}${u ? `<a class="go" href="${u}" target="_blank" rel="noopener">Sonuca git →</a>` : ''}</div>`;
  }
  return s === 'basvurdum' ? `<div class="bekle"><b>Sonuç bekleniyor</b>${j.sonucBeklenen ? `<br><span class="meta">${esc(j.sonucBeklenen)}</span>` : ''}<br><span class="meta">Günde dört kez kontrol ediliyor. Açıklanınca ana ekranda uyarı çıkar.</span></div>` : '';
}
function dueHtml(j) {
  if (!j.sonBasvuru) return '<span class="due">Son başvuru tarihi belirtilmemiş</span>';
  const d = daysLeft(j.sonBasvuru), t = trDate(j.sonBasvuru, { day: 'numeric', month: 'long', year: 'numeric' });
  return d < 0 ? `<span class="due gone">Süresi doldu · ${esc(t)}</span>` : `<span class="due ${d <= 5 ? 'soon' : ''}">Son başvuru ${esc(t)} · ${d === 0 ? 'bugün son gün' : d + ' gün kaldı'}</span>`;
}
function renderIlan() {
  const m = modOf('ilan');
  const all = S.ozet?.ilanlar || [];
  const st = S.user.ilan || {};
  const acik = all.filter(isOpen);
  const f = S.filt;
  let list = all.slice();
  if (f === 'acik') list = acik;
  if (f === 'yeni') list = list.filter(isNew);
  if (f === 'kayit') list = list.filter(j => st[j.id]);
  if (f === 'basvuru') list = list.filter(j => st[j.id] === 'basvurdum');
  if (ALAN[f]) list = list.filter(j => j.alan === f && isOpen(j));
  list.sort((a, b) => (isOpen(b) - isOpen(a)) || ((a.sonBasvuru || '9999') < (b.sonBasvuru || '9999') ? -1 : 1));
  const d = S.ozet?.durum || {};
  const son = d.sonTarama ? new Date(d.sonTarama).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'henüz yok';
  hero(m.renk, `<div class="kick">Enerji sistemleri · Veteriner hekim · Sismik navigatör · Kamu işçi ve kura</div>
    <div class="row" style="gap:14px;margin:8px 0 10px"${R(`${acik.length} başvurusu açık kamu ilanı var.`)}><span class="big">${acik.length}</span><span><b>başvurusu açık ilan</b><br>${all.filter(isNew).length || 'Yeni ilan yok'}${all.filter(isNew).length ? ' yeni ilan' : ''}</span></div>
    <p>Son tarama: ${esc(son)}. Tarama günde dört kez (10:00, 14:00, 18:00, 22:00 civarı) yapılır.</p>`);
  $('view').innerHTML = `
    <div class="chips" role="group" aria-label="Filtre">${FILT.map(([k, t]) => `<button class="chip" data-f="${k}" aria-pressed="${k === f}">${t}</button>`).join('')}</div>
    ${list.length ? list.map(j => job(j, st[j.id])).join('') : `<div class="empty">Bu filtrede ilan yok.</div>`}
    <details class="card"><summary style="font-weight:700;min-height:44px;cursor:pointer;display:flex;align-items:center">Listede olmayan bir başvurunu ekle</summary>
      <form id="elle" style="margin-top:6px">
        <div class="f"><label for="ekurum">Kurum</label><input id="ekurum" maxlength="120" required placeholder="Örneğin: TPAO"></div>
        <div class="f"><label for="ebaslik">İlan</label><input id="ebaslik" maxlength="160" required placeholder="Örneğin: 172 daimi işçi alımı"></div>
        <div class="f"><label for="ealan">Alan</label><select id="ealan">${Object.entries(ALAN).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
        <div class="f"><label for="eurl">İlan linki (varsa)</label><input id="eurl" type="url" maxlength="500" placeholder="https://…"></div>
        <button class="btn" type="submit">Ekle ve "Başvurdum" olarak işaretle</button>
        <p class="meta">Sabah taraması bu başvurunun sonucunu da takip eder.</p>
      </form></details>
    <p class="warn">İlanlar internetten otomatik toplanır. Başvurmadan önce şartları ve tarihleri kurumun resmi ilanından mutlaka kontrol et.</p>`;
}
const kalan = d => d === 0 ? 'bugün' : d === 1 ? 'yarın' : d + ' gün kaldı';
const jobText = j => {
  const d = j.sonBasvuru ? daysLeft(j.sonBasvuru) : null;
  return [j.kurum, j.baslik, j.sonuc ? 'Sonuç açıklandı: ' + (j.sonuc.ozet || '') : '', d == null ? '' : d < 0 ? 'Başvuru süresi doldu' : `Son başvuru ${trDate(j.sonBasvuru, { day: 'numeric', month: 'long' })}, ${d === 0 ? 'bugün son gün' : kalan(d)}`, j.ozet].filter(Boolean).join('. ') + '.';
};
function job(j, s) {
  const u = link(j.url);
  return `<article class="card"${R(jobText(j))}>
    <div class="meta">${esc(j.kurum)}</div>
    <h3>${esc(j.baslik)}</h3>
    <div class="tags">${isNew(j) ? '<span class="tag on">Yeni</span>' : ''}${j.sonuc ? '<span class="tag on">Sonuç açıklandı</span>' : ''}${s === 'basvurdum' ? '<span class="tag on">Başvurdum</span>' : s === 'kayit' ? '<span class="tag on">Kaydedildi</span>' : ''}<span class="tag">${esc(ALAN[j.alan] || j.alan || '')}</span>${j.tur ? `<span class="tag">${esc(j.tur)}</span>` : ''}${j.il ? `<span class="tag">${esc(j.il)}</span>` : ''}</div>
    ${dueHtml(j)}
    ${sonucHtml(j, s)}
    ${j.ozet ? `<p style="margin:8px 0 4px">${esc(j.ozet)}</p>` : ''}
    ${j.sartlar ? `<p class="meta" style="margin:4px 0">Şartlar: ${esc(j.sartlar)}</p>` : ''}
    <div class="row" style="margin-top:6px">${u ? `<a class="go" href="${u}" target="_blank" rel="noopener">İlana git →</a>` : ''}
      <button class="chip" data-ilan="${esc(j.id)}" data-s="kayit" aria-pressed="${s === 'kayit'}">Kaydet</button>
      <button class="chip" data-ilan="${esc(j.id)}" data-s="basvurdum" aria-pressed="${s === 'basvurdum'}">Başvurdum</button></div>
  </article>`;
}

/* ================= arsa ve arazi ================= */
const TL = n => typeof n === 'number' && isFinite(n) ? n.toLocaleString('tr-TR', { maximumFractionDigits: 0 }) + ' TL' : '';
const M2 = n => typeof n === 'number' && isFinite(n) ? n.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' m²' : '';
const arsaOpen = a => !a.ihaleTarihi || daysLeft(a.ihaleTarihi) >= 0;
const AFILT = [['acik', 'Açık ihaleler'], ['yeni', 'Yeni'], ['kayit', 'Kaydettiklerim'], ['Belediye', 'Belediye'], ['Milli Emlak', 'Milli Emlak'], ['İcra', 'İcra'], ['hepsi', 'Tümü']];
function ihaleHtml(a) {
  if (!a.ihaleTarihi) return '<span class="due">İhale tarihi belirtilmemiş</span>';
  const d = daysLeft(a.ihaleTarihi), t = trDate(a.ihaleTarihi, { day: 'numeric', month: 'long', year: 'numeric' }) + (a.ihaleSaati ? ' ' + a.ihaleSaati : '');
  return d < 0 ? `<span class="due gone">İhale yapıldı · ${esc(t)}</span>` : `<span class="due ${d <= 3 ? 'soon' : ''}">İhale ${esc(t)} · ${d === 0 ? 'bugün' : d + ' gün kaldı'}</span>`;
}
function renderArsa() {
  const m = modOf('arsa');
  const all = S.ozet?.arsalar || [];
  const st = S.user.arsa || {};
  const f = S.afilt || store.get('afilt', 'acik');
  let list = all.slice();
  if (f === 'acik') list = list.filter(arsaOpen);
  else if (f === 'yeni') list = list.filter(isNew);
  else if (f === 'kayit') list = list.filter(a => st[a.id]);
  else if (f !== 'hepsi') list = list.filter(a => a.tur === f && arsaOpen(a));
  list.sort((a, b) => (arsaOpen(b) - arsaOpen(a)) || ((a.ihaleTarihi || '9999') < (b.ihaleTarihi || '9999') ? -1 : 1));
  const acik = all.filter(arsaOpen);
  const toplam = acik.reduce((s, a) => s + (typeof a.bedel === 'number' ? a.bedel : 0), 0);
  hero(m.renk, `<div class="kick">Malatya · belediye, Milli Emlak ve icra satışları</div>
    <div class="row" style="gap:14px;margin:8px 0 10px"${R(`Malatya'da ${acik.length} açık arsa ve arazi ihalesi var.`)}><span class="big">${acik.length}</span><span><b>açık arsa / arazi ihalesi</b><br>${toplam ? 'Toplam muhammen bedel ' + esc(TL(toplam)) : ''}</span></div>
    <p>Kaynaklar: ilan.gov.tr, Malatya Büyükşehir ve ilçe belediyeleri, icra satış ilanları. Tarama günde dört kez.</p>`);
  $('view').innerHTML = `
    <div class="chips" role="group" aria-label="Filtre">${AFILT.map(([k, t]) => `<button class="chip" data-af="${esc(k)}" aria-pressed="${k === f}">${t}</button>`).join('')}</div>
    ${list.length ? list.map(a => arsaCard(a, st[a.id])).join('') : '<div class="empty">Bu filtrede ilan yok.</div>'}
    <p class="warn">İlanlar internetten otomatik toplanır. Teklif vermeden önce şartnameyi, imar durumunu ve tapu kaydını mutlaka ilgili kurumdan kontrol et.</p>`;
}
function arsaCard(a, s) {
  const u = link(a.url);
  const birim = typeof a.bedel === 'number' && typeof a.alan === 'number' && a.alan > 0 ? TL(Math.round(a.bedel / a.alan)) + ' / m²' : '';
  const facts = [['Alan', M2(a.alan)], ['Muhammen bedel', TL(a.bedel)], ['m² fiyatı', birim], ['Geçici teminat', TL(a.teminat)], ['Ada / parsel', a.adaParsel], ['İmar', a.imar], ['Usul', a.usul], ['Son başvuru', a.sonBasvuru]].filter(([, v]) => v);
  const d = a.ihaleTarihi ? daysLeft(a.ihaleTarihi) : null;
  const txt = [a.kurum, a.baslik, [a.ilce, a.mahalle].filter(Boolean).join(', '),
    d == null ? '' : d < 0 ? 'İhale yapıldı' : `İhale ${trDate(a.ihaleTarihi, { day: 'numeric', month: 'long' })}${a.ihaleSaati ? ', saat ' + a.ihaleSaati : ''}, ${kalan(d)}`,
    a.alan ? 'Alan ' + M2(a.alan) : '', a.bedel ? 'Muhammen bedel ' + TL(a.bedel) : '', a.ozet].filter(Boolean).join('. ') + '.';
  return `<article class="card"${R(txt)}>
    <div class="meta">${esc(a.kurum)}</div>
    <h3>${esc(a.baslik)}</h3>
    <div class="tags">${isNew(a) ? '<span class="tag on">Yeni</span>' : ''}${s ? '<span class="tag on">Kaydedildi</span>' : ''}${a.tur ? `<span class="tag">${esc(a.tur)}</span>` : ''}${a.ilce ? `<span class="tag">${esc(a.ilce)}${a.mahalle ? ' · ' + esc(a.mahalle) : ''}</span>` : ''}</div>
    ${ihaleHtml(a)}
    ${facts.length ? `<dl class="facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
    ${a.ozet ? `<p style="margin:8px 0 4px">${esc(a.ozet)}</p>` : ''}
    <div class="row" style="margin-top:6px">${u ? `<a class="go" href="${u}" target="_blank" rel="noopener">İlana git →</a>` : ''}<button class="chip" data-arsa="${esc(a.id)}" aria-pressed="${!!s}">Kaydet</button></div>
  </article>`;
}

/* ================= haberler ================= */
function renderHaberler(id) {
  const newsMods = NEWS;
  const cur = isNews(id) ? id : store.get('newsTab', 'gundem');
  const m = modOf(cur) || NEWS[0];
  const chips = `<div class="chips" role="group" aria-label="Haber türü">${newsMods.map(n => `<button class="chip" data-news="${esc(n.id)}" aria-pressed="${n.id === m.id}">${esc(n.ad)}</button>`).join('')}</div>`;
  renderDaily(m, chips);
}
function news(v, e) {
  const list = Array.isArray(v.haberler) ? v.haberler : [];
  const groups = [];
  for (const h of list) { const k = h.kategori || ''; let g = groups.find(x => x.k === k); if (!g) groups.push(g = { k, items: [] }); g.items.push(h); }
  const gs = e?.olusturma ? new Date(e.olusturma).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '';
  return `${gs ? `<p class="meta">Son güncelleme: ${esc(gs)}</p>` : ''}${figure(v)}
    ${groups.map(g => `${g.k ? `<h2${R()}>${esc(g.k)}</h2>` : ''}${g.items.map(h => { const u = link(h.url); return `<article class="card"${R(`${h.baslik}. ${h.ozet || ''}`)}>
      ${h.onemli ? '<div class="tags"><span class="tag on">Öne çıkan</span></div>' : ''}
      <h3>${esc(h.baslik)}</h3>
      ${h.ozet ? `<p style="margin:6px 0">${esc(h.ozet)}</p>` : ''}
      <div class="row" style="justify-content:space-between"><span class="meta">${esc(h.kaynak || '')}${h.zaman ? ' · ' + esc(h.zaman) : ''}</span>${u ? `<a class="go" href="${u}" target="_blank" rel="noopener">Habere git →</a>` : ''}</div>
    </article>`; }).join('')}`).join('')}
    ${v.ipucu ? `<div class="note"${R('Neden önemli? ' + v.ipucu)}><b>Neden önemli?</b><br>${esc(v.ipucu)}</div>` : ''}`;
}

/* ================= günlük içerik ================= */
function renderDaily(m, pre = '') {
  const list = listOf(m.id);
  const day = dayOf(m.id);
  const g = list.find(x => x.tarih === day);
  const e = g ? getEntry(g.id) : null;
  const dates = [...new Set([today(), ...list.map(x => x.tarih)])].sort().reverse();
  const i = dates.indexOf(day);
  const v = e?.veri || {};
  hero(m.renk, `<div class="kick">${esc(m.kick || m.ad)}</div><h1${g ? R() : ''}>${esc(v.baslik || g?.baslik || 'Bugünün içeriği hazır değil')}</h1>${v.giris ? `<p${R()}>${esc(v.giris)}</p>` : ''}`);
  const nav = `<div class="daynav"><button data-nav="1" aria-label="Önceki gün" ${i >= dates.length - 1 ? 'disabled' : ''}>‹</button><span>${esc(trDate(day))}${day === today() ? ' · bugün' : ''}</span><button data-nav="-1" aria-label="Sonraki gün" ${i <= 0 ? 'disabled' : ''}>›</button></div>`;
  let body;
  if (!g) body = `<div class="empty">${day === today() ? 'Bugünün içeriği her sabah 10:00\'da hazırlanır. O zamana kadar ‹ ile önceki günleri okuyabilirsin.' : 'Bu gün için içerik yok.'}</div>`;
  else if (!e) body = '<p class="status">Yükleniyor…</p>';
  else body = (m.tip === 'ingilizce' ? english(v, e) : m.tip === 'haber' ? news(v, e) : general(v, e)) + extras(v, e);
  $('view').innerHTML = (S.err ? `<p class="status err">${esc(S.err)}</p>` : '') + pre + nav + body;
}
function figure(v) {
  const src = svgSrc(v.gorsel?.svg);
  return src ? `<figure><img class="gorsel" src="${src}" alt="${esc(v.gorsel.aciklama || v.baslik || '')}"><figcaption>${esc(v.gorsel.aciklama || '')}</figcaption></figure>` : '';
}
function general(v, e) {
  const t = v.tablo && Array.isArray(v.tablo.basliklar) && Array.isArray(v.tablo.satirlar) && v.tablo.satirlar.length ? v.tablo : null;
  return `<section>
    ${figure(v)}
    ${(v.bolumler || []).map(b => `<h3${R()}>${esc(b.baslik)}</h3><ul class="list">${(b.maddeler || []).map(x => `<li${R()}>${esc(x)}</li>`).join('')}</ul>`).join('')}
    ${t ? `<h3${R()}>${esc(t.ad || 'Tablo')}</h3><div class="scroll"><table><thead><tr>${t.basliklar.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.satirlar.map(r => `<tr${R((r || []).map((c, k) => (k && t.basliklar[k] ? t.basliklar[k] + ': ' : '') + c).join(', ') + '.')}>${(r || []).map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
    ${v.vaka ? `<h3>Mini vaka</h3><div class="card"${R(`Mini vaka. ${v.vaka.soru} Yorum: ${v.vaka.cevap}`)}><p style="margin:0 0 10px">${esc(v.vaka.soru)}</p><details><summary style="font-weight:700;min-height:44px;cursor:pointer">Yorumu göster</summary><p style="margin:8px 0 0">${esc(v.vaka.cevap)}</p></details></div>` : ''}
    ${v.ipucu ? `<div class="note"${R('Pratik ipucu. ' + v.ipucu)}><b>Pratik ipucu</b><br>${esc(v.ipucu)}</div>` : ''}
    ${v.gorev ? `<div class="note"${R('Bugünkü görevin: ' + v.gorev)}><b>Bugünkü görevin</b><br>${esc(v.gorev)}<label class="check"><input type="checkbox" data-gorev="${esc(e.id)}" ${S.user.gorev?.[e.id] ? 'checked' : ''}> Yaptım</label></div>` : ''}
  </section>`;
}
function extras(v, e) {
  const fotos = (v.fotograflar || []).filter(f => photo(f.url));
  const qs = Array.isArray(v.sorular) ? v.sorular : [];
  const qa = S.quiz[e.id] || {};
  return `
    ${fotos.length ? `<h3>Görseller</h3><div class="fotos">${fotos.map(f => `<figure class="foto" style="margin:0"><img src="${photo(f.url)}" alt="${esc(f.aciklama || '')}" loading="lazy" onerror="this.closest('figure').remove()"><figcaption>${esc(f.aciklama || '')}${f.kaynak ? ' · ' + esc(f.kaynak) : ''}</figcaption></figure>`).join('')}</div><p class="meta">Fotoğraflar internetten yüklenir; bağlantı yoksa görünmez.</p>` : ''}
    ${qs.length ? `<h2${R()}>Kendini dene</h2><div class="quiz">${qs.map((q, qi) => {
      const sel = qa[qi];
      return `<div class="card"${R(`Soru ${qi + 1}. ${q.soru} ${(q.secenekler || []).map((o, oi) => 'ABCD'[oi] + ' şıkkı: ' + o).join('. ')}.`)}><b>${qi + 1}. ${esc(q.soru)}</b>${(q.secenekler || []).map((o, oi) => {
        const cls = sel == null ? '' : oi === q.dogru ? 'ok' : oi === sel ? 'no' : '';
        return `<button class="opt ${cls}" data-q="${esc(e.id)}|${qi}|${oi}">${esc(o)}</button>`;
      }).join('')}${sel != null && q.aciklama ? `<p class="meta" style="margin:6px 0 0">${sel === q.dogru ? 'Doğru. ' : 'Doğru cevap işaretli. '}${esc(q.aciklama)}</p>` : ''}</div>`;
    }).join('')}</div>` : ''}
    ${(v.kaynaklar || []).length ? `<h3>Kaynaklar</h3><ul class="list src">${v.kaynaklar.map(k => { const u = link(k.url); return `<li>${u ? `<a href="${u}" target="_blank" rel="noopener">${esc(k.ad || k.url)}</a>` : esc(k.ad)}</li>`; }).join('')}</ul>` : ''}
    ${v.uyari ? `<p class="warn"${R()}>${esc(v.uyari)}</p>` : ''}
    <h3>Notlarım</h3>
    <textarea id="not-${esc(e.id)}" data-not="${esc(e.id)}" placeholder="Bu konuyla ilgili kendi notların…">${esc(S.user.not?.[e.id] || '')}</textarea>
    <div class="saved" id="saved"></div>`;
}
function english(v, e) {
  const hide = store.get('hideTr', false);
  const ex = S.ex[e.id] || {};
  return `${figure(v)}
    <h2${R('Günün 5 kelimesi.')}>5 kelime</h2>
    ${(v.kelimeler || []).map(w => `<div class="card word"${R([['en', w.kelime], ['tr', w.anlam], ['en', w.ornek], ['tr', w.ornek_tr]])}><div><b>${esc(w.kelime)}</b> <span class="meta">${esc(w.okunus || '')} · ${esc(w.tur || '')}</span><div style="font-weight:600;margin-top:2px">${esc(w.anlam)}</div><div style="margin-top:6px">${esc(w.ornek)}</div><div class="tr">${esc(w.ornek_tr)}</div></div>${canSay ? `<button class="say" data-say="${esc(w.kelime + '. ' + (w.ornek || ''))}" aria-label="Dinle">▶</button>` : ''}</div>`).join('')}
    <h2${R('Ve 5 cümle.')}>5 cümle</h2>
    <div class="row" style="margin-bottom:10px"><button class="chip" id="trtog" aria-pressed="${hide}">Türkçeleri gizle</button></div>
    <div class="${hide ? 'hideTr' : ''}">${(v.cumleler || []).map(c => `<div class="card word"${R([['en', c.en], ['tr', hide ? '' : c.tr], ['tr', c.not]])}><div><div style="font-weight:600">${esc(c.en)}</div><div class="tr opt">${esc(c.tr)}</div>${c.not ? `<div class="meta" style="margin-top:4px">${esc(c.not)}</div>` : ''}</div>${canSay ? `<button class="say" data-say="${esc(c.en)}" aria-label="Dinle">▶</button>` : ''}</div>`).join('')}</div>
    <h2>Alıştırma</h2>
    <form id="ex" data-id="${esc(e.id)}">${(v.alistirma || []).map((q, i) => {
      const r = ex[i];
      return `<div class="q"><label for="q${i}">${i + 1}. ${esc(q.soru)}</label><input id="q${i}" value="${esc(r?.v || '')}" autocomplete="off" autocapitalize="off" spellcheck="false">${r?.shown ? `<div class="ans ${r.ok === true ? 'ok' : r.ok === false ? 'no' : ''}">${r.ok === true ? 'Doğru' : (q.tip === 'ceviri' ? 'Örnek çeviri: ' : 'Doğru cevap: ') + esc(q.cevap)}</div>` : ''}</div>`;
    }).join('')}
    <div class="row"><button class="btn" type="submit">Kontrol et</button><a class="btn ghost" href="#kartlar" style="display:inline-flex;align-items:center;text-decoration:none">Kelime kartları</a></div></form>`;
}

/* ================= kelime kartları ================= */
function loadWords() {
  if (S.words || S.wordsLoading) return;
  S.wordsLoading = true;
  api('/api/kelimeler').then(w => { S.words = w; }).catch(() => { S.words = []; }).finally(() => { S.wordsLoading = false; render(); });
}
function dueWords() {
  if (!S.words) { loadWords(); return null; }
  const srs = S.user.srs || {};
  const seen = new Set();
  return S.words.filter(w => { const k = w.kelime.toLowerCase(); if (seen.has(k)) return false; seen.add(k); const s = srs[k]; return !s || s.s <= today(); });
}
function renderKartlar() {
  hero(PAGES.kartlar.renk, `<div class="kick">Aralıklı tekrar · Leitner kutuları</div><h1>Kelime kartları</h1><p>Bildiğin kelimeler bir üst kutuya geçer ve daha seyrek sorulur. Bilemediklerin ertesi gün yine gelir.</p>`);
  const due = dueWords();
  if (due == null) { $('view').innerHTML = '<p class="status">Kelimeler yükleniyor…</p>'; return; }
  const srs = S.user.srs || {};
  const total = new Set(S.words.map(w => w.kelime.toLowerCase())).size;
  const box = [1, 2, 3, 4, 5].map(b => Object.values(srs).filter(s => s.k === b).length);
  if (!S.card || !due.some(w => w.kelime === S.card.w.kelime)) S.card = due.length ? { w: due[0], flip: false } : null;
  const c = S.card;
  $('view').innerHTML = `
    <div class="row" style="justify-content:space-between"><b>${due.length} kart tekrar bekliyor</b><span class="meta">${total} kelime</span></div>
    <div class="bar"><i style="width:${total ? Math.round((total - due.length) / total * 100) : 0}%"></i></div>
    ${c ? `<button class="flash" id="flip">
        <b>${esc(c.w.kelime)}</b><span class="meta">${esc(c.w.okunus || '')} · ${esc(c.w.tur || '')}</span>
        ${c.flip ? `<div style="font-size:20px;font-weight:700;margin-top:14px">${esc(c.w.anlam)}</div><div style="margin-top:8px">${esc(c.w.ornek)}</div><div class="tr">${esc(c.w.ornek_tr)}</div>` : '<div class="meta" style="margin-top:14px">Anlamını düşün, sonra dokun</div>'}
      </button>
      <div class="row">${canSay ? `<button class="say" data-say="${esc(c.w.kelime + '. ' + (c.w.ornek || ''))}" aria-label="Dinle">▶</button>` : ''}
      ${c.flip ? '<button class="btn" data-srs="1">Bildim</button><button class="btn ghost" data-srs="0">Bilemedim</button>' : '<button class="btn" id="flip2">Cevabı göster</button>'}</div>`
      : `<div class="empty">Bugünlük tüm kartlar tamam. Yarın yeni kelimelerle devam.</div>`}
    <h3>Kutular</h3>
    <div class="boxes">${box.map((n, i) => `<div><b>${n}</b>Kutu ${i + 1}</div>`).join('')}</div>
    <p class="meta">Kutu 1: her gün · Kutu 2: 2 günde bir · Kutu 3: 4 günde bir · Kutu 4: 8 günde bir · Kutu 5: 16 günde bir</p>`;
}

/* ================= arama ================= */
function renderAra() {
  hero(PAGES.ara.renk, `<div class="kick">Tüm arşivde</div><h1>Ara</h1><p>Geçmiş derslerde, kelimelerde ve notlarda arama yap. Örneğin: kreatinin, göz teması, eligible.</p>`);
  const r = S.searchRes;
  $('view').innerHTML = `<form id="search" class="search row"><input id="q" type="search" value="${esc(S.searchQ)}" placeholder="Aranacak kelime" style="flex:1"><button class="btn" type="submit">Ara</button></form>
    ${r == null ? '' : r.length ? r.map(x => { const m = modOf(x.modul); return `<button class="card" data-open="${esc(x.modul)}|${esc(x.tarih)}" style="display:block;width:100%;text-align:left;border:0;border-left:6px solid ${esc(m?.renk || '#888')}"><span class="meta">${esc(m?.ad || x.modul)} · ${esc(trDate(x.tarih, { day: 'numeric', month: 'long', year: 'numeric' }))}</span><h3>${esc(x.baslik)}</h3>${x.parca ? `<span class="meta">…${esc(x.parca)}…</span>` : ''}</button>`; }).join('') : '<div class="empty">Sonuç bulunamadı.</div>'}`;
}

/* ================= ekle ================= */
function renderEkle() {
  hero(PAGES.ekle.renk, `<div class="kick">Uygulamayı büyüt</div><h1>Yeni bir tarayıcı ekle</h1><p>Ne istediğini yaz, her sabah 10:00'da o konuda da yeni bir paylaşım hazırlansın.</p>`);
  const list = S.ozet?.moduller || [];
  $('view').innerHTML = `
    <form id="yeni" class="card">
      <div class="f"><label for="mad">Sekme adı</label><input id="mad" maxlength="14" placeholder="Örneğin: Denizcilik" required></div>
      <div class="f"><label for="maciklama">Her gün ne paylaşsın?</label><textarea id="maciklama" required placeholder="Örneğin: Her gün denizcilikte kullanılan bir terimi, bir COLREG kuralını ve kısa bir quiz paylaş."></textarea></div>
      <div class="f"><label for="mbicim">Biçim</label><select id="mbicim"><option value="ders">Günlük ders / bilgi (görsel, sorular, kaynaklar)</option><option value="haber">Haber listesi (günün haberleri, linkleriyle)</option></select></div>
      <div class="f"><label for="mweb">İnternette araştırma yapsın mı?</label><select id="mweb"><option value="evet">Evet, güncel kaynaklardan araştırsın</option><option value="hayir">Hayır, genel bilgi yeter</option></select></div>
      <button class="btn" type="submit">Tarayıcıyı ekle</button>
    </form>
    <h2>Eklediğin tarayıcılar</h2>
    ${list.length ? list.map(m => `<div class="card"><h3>${esc(m.ad)}${m.aktif === false ? ' · durduruldu' : ''}</h3><p class="meta" style="margin:0 0 8px">${esc(m.aciklama)}</p><div class="row"><button class="btn ghost" data-tog="${esc(m.id)}">${m.aktif === false ? 'Başlat' : 'Durdur'}</button><button class="btn ghost" data-del="${esc(m.id)}">Sil</button></div></div>`).join('') : '<p class="meta">Henüz eklenmiş tarayıcı yok.</p>'}
    <div class="note"><b>Daha büyük değişiklikler</b><br>İlan aramasına yeni bir meslek eklemek ya da bir bölümün tarzını değiştirmek için Claude uygulamasında Code sekmesinden bu depoyu açıp ne istediğini yazman yeterli.</div>`;
}
async function saveMods(list) {
  try { S.ozet.moduller = await api('/api/moduller', { method: 'POST', body: JSON.stringify(list) }); render(); }
  catch (e) { S.err = e.message === 'anahtar' ? 'Yeni tarayıcı eklemek için önce ana sayfadaki Eşitleme bölümüne GitHub anahtarını gir.' : 'Kaydedilemedi, internet bağlantını kontrol et.'; render(); }
}

/* ================= PIN ================= */
function renderPin() {
  hero(HOME.renk, `<div class="kick">Korumalı</div><h1>Erişim kodu</h1><p>Bu uygulama bir erişim koduyla korunuyor.</p>`);
  $('view').innerHTML = `<form id="pinf" class="card"><div class="f"><label for="pin">Kod</label><input id="pin" type="password" inputmode="numeric" autocomplete="current-password"></div><button class="btn" type="submit">Gir</button></form>`;
}

/* ================= çizim ================= */
function render() {
  document.documentElement.toggleAttribute('data-gece', !!store.get('gece', false));
  $('geceBtn').setAttribute('aria-pressed', String(!!store.get('gece', false)));
  $('tarih').textContent = trDate(today(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (S.pin) { tabs(); return renderPin(); }
  if (!S.ozet) { tabs(); hero(HOME.renk, '<div class="kick">Bağlanıyor</div><h1>Tarayıcım</h1>', true); $('view').innerHTML = `<p class="status ${S.err ? 'err' : ''}">${esc(S.err || 'Yükleniyor…')}</p>`; return; }
  const id = curId();
  tabs();
  if (id === 'bugun') renderHome();
  else if (id === 'ilan') renderIlan();
  else if (id === 'arsa') renderArsa();
  else if (id === 'haberler' || isNews(id)) renderHaberler(id);
  else if (id === 'kartlar') renderKartlar();
  else if (id === 'ara') renderAra();
  else if (id === 'ekle') renderEkle();
  else renderDaily(modOf(id));
  if (T.on && T.mode === 'sayfa' && pageSig() !== T.sig) tStop(); else mark(false);
}

/* ================= olaylar ================= */
document.addEventListener('click', ev => {
  const t = ev.target.closest('button'); if (!t) return;
  const id = curId();
  if (t.id === 'dinleBtn') { dinle(); return; }
  if (t.id === 'anahtarSil') { store.set('ghToken', ''); S.esit = ''; S.tara = null; render(); return; }
  if (t.id === 'taraBtn') { taraBaslat(); return; }
  if (t.id === 'bultenBtn') { bulten(); return; }
  if (t.dataset.t) {
    const a = t.dataset.t;
    if (a === 'play') T.play ? tPause() : tResume();
    else if (a === 'prev') tJump(-1);
    else if (a === 'next') tJump(1);
    else if (a === 'stop') tStop();
    else if (a === 'ayar') openSheet();
    return;
  }
  if (t.dataset.tarz) { const [, hiz, ton] = TARZ[t.dataset.tarz]; setSes({ tarz: t.dataset.tarz, hiz, ton }); renderSheet(); bar(); sesDene(); return; }
  if (t.dataset.kaynak) { setSes({ kaynak: t.dataset.kaynak }); if (T.on) tStop(); renderSheet(); sesDene(); return; }
  if (t.id === 'sesKapat') { $('sesSheet').hidden = true; return; }
  if (t.id === 'sesDene') { sesDene(); return; }
  if (t.id === 'geceBtn') { store.set('gece', !store.get('gece', false)); render(); return; }
  if (t.id === 'araBtn') { location.hash = 'ara'; return; }
  if (t.dataset.f) { S.filt = t.dataset.f; store.set('filt', S.filt); render(); return; }
  if (t.dataset.af) { S.afilt = t.dataset.af; store.set('afilt', S.afilt); render(); return; }
  if (t.dataset.sonucgor) { U('sonucGor')[t.dataset.sonucgor] = new Date().toISOString(); saveUser(); render(); return; }
  if (t.dataset.arsa) { const st = U('arsa'); if (st[t.dataset.arsa]) delete st[t.dataset.arsa]; else st[t.dataset.arsa] = 'kayit'; saveUser(); render(); return; }
  if (t.dataset.news) { store.set('newsTab', t.dataset.news); if (location.hash.slice(1) === t.dataset.news) render(); else location.hash = t.dataset.news; return; }
  if (t.dataset.ilan) { const st = U('ilan'); st[t.dataset.ilan] = st[t.dataset.ilan] === t.dataset.s ? undefined : t.dataset.s; if (!st[t.dataset.ilan]) delete st[t.dataset.ilan]; saveUser(); render(); return; }
  if (t.dataset.nav) {
    const dates = [...new Set([today(), ...listOf(id).map(g => g.tarih)])].sort().reverse();
    const i = dates.indexOf(dayOf(id)) + Number(t.dataset.nav);
    if (dates[i]) { S.day[id] = dates[i]; render(); scrollTo(0, 0); }
    return;
  }
  if (t.dataset.q) { const [eid, qi, oi] = t.dataset.q.split('|'); (S.quiz[eid] = S.quiz[eid] || {})[qi] = Number(oi); render(); return; }
  if (t.id === 'trtog') { store.set('hideTr', !store.get('hideTr', false)); render(); return; }
  if (t.dataset.say && canSay) { say(t.dataset.say); return; }
  if (t.id === 'flip' || t.id === 'flip2') { if (S.card) { S.card.flip = !S.card.flip; render(); } return; }
  if (t.dataset.srs && S.card) {
    const srs = U('srs'); const k = S.card.w.kelime.toLowerCase();
    const box = t.dataset.srs === '1' ? Math.min(5, (srs[k]?.k || 0) + 1) : 1;
    srs[k] = { k: box, s: addDays(today(), t.dataset.srs === '1' ? SRS_GUN[box] : 1) };
    S.card = null; saveUser(); render(); return;
  }
  if (t.dataset.open) { const [mod, tarih] = t.dataset.open.split('|'); S.day[mod] = tarih; location.hash = mod; return; }
  if (t.dataset.del) {
    if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = 'Silmek için tekrar dokun'; return; }
    saveMods((S.ozet.moduller || []).filter(m => m.id !== t.dataset.del)); return;
  }
  if (t.dataset.tog) { saveMods((S.ozet.moduller || []).map(m => m.id === t.dataset.tog ? { ...m, aktif: m.aktif === false } : m)); return; }
});
document.addEventListener('click', ev => {
  if (ev.target.id === 'sesSheet') { ev.target.hidden = true; return; }
  if (!T.on || T.mode !== 'sayfa') return;
  if (ev.target.closest('button,a,input,textarea,select,summary,label,#player,#sesSheet')) return;
  const el = ev.target.closest('[data-r]');
  if (el) tAt(readEls().indexOf(el));
});
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.id === 'sesSec') { setSes({ ses: t.value }); renderSheet(); sesDene(); return; }
  if (t.id === 'sesHiz' || t.id === 'sesTon') { sesDene(); return; }
  if (t.dataset.gorev) { U('gorev')[t.dataset.gorev] = t.checked; if (!t.checked) delete S.user.gorev[t.dataset.gorev]; saveUser(); }
});
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.id === 'sesHiz' || t.id === 'sesTon') {
    const k = t.id === 'sesHiz' ? 'hiz' : 'ton', n = Number(t.value);
    setSes({ [k]: n, tarz: 'ozel' });
    $(k === 'hiz' ? 'hizV' : 'tonV').textContent = n.toFixed(2);
    document.querySelectorAll('[data-tarz]').forEach(b => b.setAttribute('aria-pressed', 'false'));
    return;
  }
  if (t.dataset.not) { U('not')[t.dataset.not] = t.value; const el = $('saved'); if (el) el.textContent = 'Kaydediliyor…'; saveUser(); }
});
document.addEventListener('submit', async ev => {
  ev.preventDefault();
  const f = ev.target;
  if (f.id === 'ex') {
    const e = S.entries.get(f.dataset.id); if (!e) return;
    const r = S.ex[e.id] = {};
    (e.veri.alistirma || []).forEach((q, i) => {
      const v = ($('q' + i)?.value || '').trim();
      r[i] = { v, shown: true, ok: q.tip === 'bosluk' ? norm(v) === norm(q.cevap) : (v ? (norm(v) === norm(q.cevap) ? true : null) : null) };
    });
    render();
  }
  if (f.id === 'search') {
    S.searchQ = $('q').value.trim();
    try { S.searchRes = await api('/api/ara?q=' + encodeURIComponent(S.searchQ)); } catch { S.searchRes = []; }
    render();
  }
  if (f.id === 'yeni') {
    const ad = $('mad').value.trim(), aciklama = $('maciklama').value.trim();
    if (!ad || !aciklama) return;
    const id = 'm-' + Date.now().toString(36);
    await saveMods([...(S.ozet.moduller || []), { id, ad, aciklama, web: $('mweb').value === 'evet', bicim: $('mbicim').value, aktif: true, olusturma: new Date().toISOString() }]);
    location.hash = 'ekle';
  }
  if (f.id === 'elle') {
    const b = { kurum: $('ekurum').value.trim(), baslik: $('ebaslik').value.trim(), alan: $('ealan').value, url: $('eurl').value.trim() };
    if (!b.kurum || !b.baslik) return;
    try {
      const j = await api('/api/ilan-ekle', { method: 'POST', body: JSON.stringify(b) });
      S.ozet.ilanlar = [...(S.ozet.ilanlar || []), j];
      U('ilan')[j.id] = 'basvurdum'; saveUser();
      S.filt = 'basvuru'; store.set('filt', 'basvuru'); render();
    } catch { S.err = 'Eklenemedi, bağlantıyı kontrol et.'; render(); }
  }
  if (f.id === 'anahtar') {
    const v = $('ghTok').value.trim();
    if (!v) return;
    store.set('ghToken', v); S.esit = '';
    try {
      const g = await ghReq('data/kullanici.json');
      const yerel = store.get('kullanici', null) || S.user;
      // telefondaki ve depodaki işaretleri birleştir
      const u = { ...(g || {}), ...yerel, ilan: { ...(g?.ilan || {}), ...(yerel.ilan || {}) }, sonucGor: { ...(g?.sonucGor || {}), ...(yerel.sonucGor || {}) } };
      const ids = new Set((g?.elle || []).map(j => j.id));
      u.elle = [...(g?.elle || []), ...(yerel.elle || []).filter(j => !ids.has(j.id))];
      S.user = u; await api('/api/kullanici', { method: 'POST', body: JSON.stringify(u) });
      S.esit = 'tamam'; toast('Anahtar kaydedildi, işaretlerin eşitlendi.');
    } catch (e) { S.esit = /40[134]/.test(e.message) ? 'anahtar' : 'hata'; }
    S.tara = null; render(); taraDurum();
  }
  if (f.id === 'pinf') { store.set('pin', $('pin').value); S.pin = false; load(); }
});
addEventListener('hashchange', () => { S.err = ''; render(); scrollTo(0, 0); });

/* ================= başlat ================= */
if ('mediaSession' in navigator) { // kilit ekranı ve kulaklık düğmeleri
  const ms = navigator.mediaSession, h = (a, f) => { try { ms.setActionHandler(a, f); } catch {} };
  h('play', () => tResume()); h('pause', () => tPause()); h('stop', () => tStop());
  h('nexttrack', () => tJump(1)); h('previoustrack', () => tJump(-1));
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
render();
load();
setInterval(load, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
}
