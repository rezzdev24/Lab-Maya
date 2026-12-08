'use strict';

/* ============ UTILITAS DASAR ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (n, d = 1) => Number(n).toFixed(d).replace('.', ',');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rgb = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); };
const mix = (a, b, t) => {
  const A = rgb(a), B = rgb(b);
  t = clamp(t, 0, 1);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
const lerp = (a, b, t) => a + (b - a) * t;
const shuffle = a => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

let toastT;
function toast(msg, type) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast-box show ' + (type || '');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 3300);
}

function tween(from, to, ms, fn, done) {
  const t0 = performance.now();
  (function step(n) {
    const p = clamp((n - t0) / ms, 0, 1);
    fn(from + (to - from) * p);
    if (p < 1) requestAnimationFrame(step);
    else if (done) done();
  })(t0);
}

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

/* ============ KONSTANTA KIMIA & TAHAPAN ============ */
const RHO = 0.9; // g/mL massa jenis minyak jelantah
const SPLIT = { 1: 0.8, 2: 0.2 };
const AMB = 28;
const ST = { PREP: 0, ASM: 1, R1: 2, S1: 3, R2: 4, S2: 5, WASH: 6, DRY: 7, QUIZ: 8, END: 9 };
const STEPS = [
  ['K3 & Hitung', '🧪'],
  ['Rakit', '🔧'],
  ['Tahap 1', '🔥'],
  ['Pisah 1', '⚗️'],
  ['Tahap 2', '🔥'],
  ['Pisah 2', '⚗️'],
  ['Cuci pH 7', '💧'],
  ['Vakum', '🌀'],
  ['Game', '🎮'],
  ['Sertifikat', '🏅']
];
const MAXSC = { hitung: 20, rakit: 15, t1: 10, p1: 8, t2: 10, p2: 8, cuci: 12, vakum: 7, kuis: 10 };
const LABELS = {
  hitung: 'Stoikiometri & K3',
  rakit: 'Perakitan Reaktor',
  t1: 'Transesterifikasi 1 (80%)',
  p1: 'Pemisahan Fasa 1',
  t2: 'Transesterifikasi 2 (20%)',
  p2: 'Pemisahan Fasa 2',
  cuci: 'Pencucian Air Hangat',
  vakum: 'Pengeringan Vakum',
  kuis: 'Game Evaluasi'
};

let selectedMode = 'standard';

/* ============ ILUSTRASI SVG PERALATAN LAB ============ */
const GL = '#e0f2fe', GS = '#0284c7';
const ART = {
  hotplate: d => `
    <rect x="0" y="24" width="220" height="51" rx="10" fill="#0f2922" stroke="#10b981" stroke-width="1.5"/>
    <rect x="0" y="24" width="220" height="8" rx="4" fill="#10b981" opacity=".35"/>
    <rect x="8" y="0" width="204" height="28" rx="6" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>
    <rect x="22" y="7" width="176" height="4" rx="2" fill="#cbd5e1"/>
    <g ${d ? 'id="knobHeat"' : ''} style="transform-box:fill-box;transform-origin:center">
      <circle cx="40" cy="54" r="13" fill="#064e3b" stroke="#34d399" stroke-width="1.5"/>
      <rect x="38.5" y="42" width="3" height="10" rx="1.5" fill="#fbbf24"/>
    </g>
    <g ${d ? 'id="knobStir"' : ''} style="transform-box:fill-box;transform-origin:center">
      <circle cx="180" cy="54" r="13" fill="#064e3b" stroke="#34d399" stroke-width="1.5"/>
      <rect x="178.5" y="42" width="3" height="10" rx="1.5" fill="#34d399"/>
    </g>
    <rect x="74" y="39" width="72" height="25" rx="5" fill="#040d0a" stroke="#1e293b"/>
    <text ${d ? 'id="hpSet"' : ''} x="110" y="56" text-anchor="middle" font-size="14" font-family="JetBrains Mono,monospace" font-weight="700" fill="#fbbf24">OFF</text>
    <circle ${d ? 'id="hpLed"' : ''} cx="154" cy="46" r="3.5" fill="#475569"/>
    <text x="40" y="73" text-anchor="middle" font-size="8" font-weight="700" fill="#a7f3d0">HEAT</text>
    <text x="180" y="73" text-anchor="middle" font-size="8" font-weight="700" fill="#a7f3d0">STIR</text>`,
  flask: d => `
    <line x1="85" y1="72" x2="85" y2="2" stroke="${GS}" stroke-width="23"/>
    <line x1="85" y1="72" x2="85" y2="2" stroke="${GL}" stroke-width="19"/>
    <line x1="50" y1="82" x2="32" y2="36" stroke="${GS}" stroke-width="22"/>
    <line x1="50" y1="82" x2="32" y2="36" stroke="${GL}" stroke-width="18"/>
    <line x1="120" y1="82" x2="138" y2="36" stroke="${GS}" stroke-width="22"/>
    <line x1="120" y1="82" x2="138" y2="36" stroke="${GL}" stroke-width="18"/>
    <rect x="72" y="-3" width="26" height="6" rx="3" fill="#38bdf8"/>
    <circle cx="85" cy="120" r="58" fill="${GL}" stroke="${GS}" stroke-width="3"/>
    ${d ? `<g clip-path="url(#flaskClip)">
      <rect id="liq" x="25" y="176" width="120" height="0" fill="#d97706"/>
      <rect id="liqCloud" x="25" y="176" width="120" height="0" fill="#fff" opacity="0"/>
      <rect id="stirBar" x="68" y="168" width="34" height="7" rx="3.5" fill="#fff" stroke="#64748b" stroke-width="1"/>
      <g id="bubbles" opacity="0">
        <circle class="bub" cx="60" cy="170" r="3" fill="#fff" style="animation-delay:0s"/>
        <circle class="bub" cx="80" cy="172" r="2.5" fill="#fff" style="animation-delay:.4s"/>
        <circle class="bub" cx="100" cy="170" r="3.5" fill="#fff" style="animation-delay:.8s"/>
        <circle class="bub" cx="115" cy="173" r="2.5" fill="#fff" style="animation-delay:1.2s"/>
        <circle class="bub" cx="72" cy="174" r="2" fill="#fff" style="animation-delay:.2s"/>
      </g>
    </g>` : ''}
    <path d="M45 105 Q85 90 125 105" fill="none" stroke="#fff" stroke-width="3" opacity=".6"/>
    <text x="85" y="150" text-anchor="middle" font-size="9" fill="#0369a1" font-weight="800">1000 mL</text>
    <rect x="124" y="14" width="30" height="12" rx="3" fill="#d97706" transform="rotate(22 139 20)"/>
    <rect x="15" y="4" width="5" height="40" rx="2" fill="#fff" stroke="#dc2626" stroke-width="1.2" transform="rotate(-20 17 24)"/>
    <rect x="15.6" y="22" width="3.6" height="22" fill="#ef4444" transform="rotate(-20 17 24)"/>`,
  condenser: d => `
    <rect x="16" y="0" width="12" height="212" fill="#f0f9ff" stroke="${GS}" stroke-width="1.5"/>
    <rect x="3" y="32" width="38" height="146" rx="7" fill="${GL}" stroke="${GS}" stroke-width="2"/>
    <rect ${d ? 'id="jacketWater"' : ''} x="5" y="34" width="34" height="142" rx="6" fill="#0ea5e9" opacity="0"/>
    <path d="M18 40 L26 52 L18 64 L26 76 L18 88 L26 100 L18 112 L26 124 L18 136 L26 148 L18 160 L26 172" fill="none" stroke="#0369a1" stroke-width="2.2"/>
    <rect x="38" y="42" width="16" height="9" rx="2" fill="${GL}" stroke="${GS}"/>
    <rect x="38" y="160" width="16" height="9" rx="2" fill="${GL}" stroke="${GS}"/>
    <rect x="12" y="-2" width="20" height="5" rx="2" fill="#38bdf8"/>
    <text x="22" y="28" font-size="7" font-weight="700" text-anchor="middle" fill="#0369a1">OUT</text>
    <text x="22" y="191" font-size="7" font-weight="700" text-anchor="middle" fill="#0369a1">IN</text>`,
  hose: d => `
    <path d="M702 415 C 702 330, 520 300, 384 225" fill="none" stroke="#0284c7" stroke-width="9" stroke-linecap="round"/>
    <path d="M702 415 C 702 330, 520 300, 384 225" fill="none" stroke="#bae6fd" stroke-width="6" stroke-linecap="round"/>
    <path d="M384 104 C 560 50, 770 70, 770 425" fill="none" stroke="#0284c7" stroke-width="9" stroke-linecap="round"/>
    <path d="M384 104 C 560 50, 770 70, 770 425" fill="none" stroke="#bae6fd" stroke-width="6" stroke-linecap="round"/>
    <path ${d ? 'id="hoseF1"' : ''} d="M702 415 C 702 330, 520 300, 384 225" fill="none" stroke="#0284c7" stroke-width="3.5" stroke-linecap="round" opacity="0"/>
    <path ${d ? 'id="hoseF2"' : ''} d="M384 104 C 560 50, 770 70, 770 425" fill="none" stroke="#0284c7" stroke-width="3.5" stroke-linecap="round" opacity="0"/>`,
  pump: d => `
    <path d="M4 28 L156 28 L148 95 L12 95 Z" fill="#e2e8f0" stroke="#64748b" stroke-width="2"/>
    <path d="M6 40 L154 40 L148 95 L12 95 Z" fill="#38bdf8" opacity=".65"/>
    <rect x="30" y="52" width="72" height="38" rx="8" fill="#0f2922" stroke="#10b981" stroke-width="1"/>
    <rect x="58" y="10" width="14" height="44" rx="3" fill="#0f2922"/>
    <rect x="55" y="8" width="20" height="6" rx="2" fill="#10b981"/>
    <circle cx="45" cy="71" r="9" fill="#064e3b"/>
    <text x="78" y="68" font-size="7" font-weight="800" fill="#6ee7b7">COOLING</text>
    <text x="78" y="77" font-size="7" font-weight="800" fill="#6ee7b7">PUMP</text>
    <circle ${d ? 'id="pumpLed"' : ''} cx="92" cy="84" r="3.5" fill="#64748b"/>
    <path d="M100 70 Q145 60 150 10" fill="none" stroke="#1e293b" stroke-width="3"/>
    <text x="80" y="108" font-size="9" text-anchor="middle" fill="#0f766e" font-weight="800">Tangki &amp; Pompa Air</text>`,
  funnel: d => `
    <rect x="36" y="2" width="38" height="20" rx="4" fill="#fde68a" stroke="#d97706"/>
    <path d="M40 22 L40 38 C12 70 6 125 38 185 L49 212 L61 212 L72 185 C104 125 98 70 70 38 L70 22 Z" fill="${GL}" fill-opacity=".55" stroke="${GS}" stroke-width="2.5"/>
    ${d ? `<g clip-path="url(#funnelClip)">
      <rect id="fUp" x="0" y="212" width="110" height="0" fill="#f59e0b"/>
      <rect id="fLo" x="0" y="212" width="110" height="0" fill="#451a03"/>
      <rect id="fMix" x="0" y="212" width="110" height="0" fill="#fff" opacity="0"/>
    </g>` : ''}
    <rect x="50" y="212" width="10" height="38" fill="${GL}" stroke="${GS}"/>
    <g ${d ? 'id="stopcock"' : ''} style="transform-box:fill-box;transform-origin:center">
      <rect x="40" y="223" width="30" height="9" rx="3" fill="#ef4444"/>
      <rect x="50" y="219" width="10" height="17" rx="2" fill="#f8fafc" stroke="#64748b"/>
    </g>
    ${d ? '<line id="stream" x1="55" y1="250" x2="55" y2="250" stroke="#451a03" stroke-width="3" opacity="0"/>' : ''}
    <path d="M8 262 L102 262 L98 318 L12 318 Z" fill="#f0f9ff" fill-opacity=".75" stroke="${GS}" stroke-width="2"/>
    ${d ? `<g clip-path="url(#catchClip)"><rect id="catch" x="0" y="318" width="110" height="0" fill="#451a03" opacity=".9"/></g>` : ''}
    <text x="55" y="312" text-anchor="middle" font-size="8" fill="#0369a1" font-weight="800" style="paint-order:stroke" stroke="#fff" stroke-width="2">Beaker Penampung</text>
    <g stroke="#0284c7" stroke-width=".8"><line x1="50" y1="80" x2="58" y2="80"/><line x1="48" y1="100" x2="58" y2="100"/><line x1="48" y1="120" x2="58" y2="120"/><line x1="48" y1="140" x2="58" y2="140"/></g>`,
  petri: () => `<ellipse cx="50" cy="42" rx="44" ry="11" fill="#e0f2fe" stroke="${GS}" stroke-width="2"/><path d="M6 42 L6 28 Q50 38 94 28 L94 42" fill="#f0f9ff" stroke="${GS}" stroke-width="2"/><ellipse cx="50" cy="28" rx="44" ry="10" fill="#fff" stroke="${GS}" stroke-width="2"/><circle cx="40" cy="30" r="3" fill="#f59e0b"/><circle cx="58" cy="27" r="2" fill="#10b981"/>`,
  erlen: () => `<path d="M38 6 L62 6 L62 40 L90 100 Q92 108 82 108 L18 108 Q8 108 10 100 L38 40 Z" fill="${GL}" stroke="${GS}" stroke-width="2.5"/><rect x="34" y="2" width="32" height="6" rx="3" fill="#38bdf8"/><path d="M20 90 L80 90" stroke="#0284c7"/>`,
  cylinder: () => `<rect x="32" y="8" width="26" height="100" rx="4" fill="${GL}" stroke="${GS}" stroke-width="2.5"/><rect x="22" y="108" width="46" height="8" rx="3" fill="#38bdf8"/><g stroke="#0284c7"><line x1="32" y1="30" x2="42" y2="30"/><line x1="32" y1="50" x2="42" y2="50"/><line x1="32" y1="70" x2="42" y2="70"/><line x1="32" y1="90" x2="42" y2="90"/></g>`
};

const ITEMS = {
  hotplate: { name: 'Hotplate Stirrer', slot: 'hotplate', vb: '0 0 220 75' },
  flask: { name: 'Labu Leher Tiga', slot: 'flask', vb: '0 -4 170 186' },
  condenser: { name: 'Kondensor Refluks', slot: 'condenser', vb: '0 -4 56 216' },
  hose: {
    name: 'Selang Sirkulasi',
    slot: 'hose',
    vb: '0 0 100 60',
    icon: `<path d="M10 40 C10 0,90 0,90 30 C90 60,20 60,20 30" fill="none" stroke="#0284c7" stroke-width="9" stroke-linecap="round"/><path d="M10 40 C10 0,90 0,90 30 C90 60,20 60,20 30" fill="none" stroke="#bae6fd" stroke-width="6" stroke-linecap="round"/>`
  },
  pump: { name: 'Pompa Sirkulasi Air', slot: 'pump', vb: '0 0 160 110' },
  funnel: { name: 'Corong Pisah', slot: 'funnel', vb: '0 0 110 322' },
  petri: { name: 'Cawan Petri', slot: null, vb: '0 0 100 60', why: 'Pengecoh: Cawan petri digunakan untuk biakan mikroorganisme, bukan reaktor kimia.' },
  erlen: { name: 'Labu Erlenmeyer', slot: null, vb: '0 0 100 112', why: 'Pengecoh: Erlenmeyer hanya berleher satu; sintesis biodiesel butuh labu leher tiga (kondensor, termometer, inlet reagen).' },
  cylinder: { name: 'Gelas Ukur', slot: null, vb: '0 0 90 120', why: 'Pengecoh: Gelas ukur hanya alat ukur volume, tidak dipasang pada rangkaian refluks.' }
};

const SLOTS = {
  hotplate: { x: 240, y: 425, w: 220, h: 75, req: [], where: 'paling dasar (di atas meja lab)', lbl: '① Hotplate Stirrer' },
  flask: { x: 265, y: 257, w: 170, h: 182, req: ['hotplate'], where: 'di atas pelat pemanas hotplate', lbl: '② Labu Leher Tiga' },
  condenser: { x: 328, y: 59, w: 56, h: 212, req: ['flask'], where: 'pada leher tengah labu', lbl: '③ Kondensor Refluks' },
  pump: { x: 640, y: 405, w: 160, h: 95, req: [], where: 'di tangki air pendingin (kanan)', lbl: '⑤ Pompa Sirkulasi' },
  hose: { x: 0, y: 0, w: 0, h: 0, req: ['condenser', 'pump'], where: 'menghubungkan pompa ↔ kondensor', lbl: '' },
  funnel: { x: 60, y: 186, w: 110, h: 322, req: [], where: 'di sisi kiri meja (dengan beaker)', lbl: '⑥ Corong Pisah' }
};

function benchSVG() {
  let s = `<svg id="bench" viewBox="0 0 900 520" xmlns="http://www.w3.org/2000/svg" font-family="Plus Jakarta Sans, sans-serif">
  <defs>
    <clipPath id="flaskClip"><circle cx="85" cy="120" r="56"/></clipPath>
    <clipPath id="funnelClip"><path d="M40 38 C12 70 6 125 38 185 L49 212 L61 212 L72 185 C104 125 98 70 70 38 Z"/></clipPath>
    <clipPath id="catchClip"><path d="M9 262 L101 262 L97 317 L13 317 Z"/></clipPath>
    <pattern id="ecoTile" width="50" height="50" patternUnits="userSpaceOnUse">
      <path d="M50 0H0V50" fill="none" stroke="#d1fae5" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="900" height="520" fill="#f8fafc"/>
  <rect width="900" height="500" fill="url(#ecoTile)"/>
  <rect y="500" width="900" height="20" fill="#0f2922"/>
  <rect y="500" width="900" height="4" fill="#10b981"/>
  <g transform="translate(20,20)">
    <rect width="185" height="48" rx="12" fill="#0b1f1a" stroke="#10b981" stroke-width="1.5"/>
    <text x="14" y="20" font-size="10" font-weight="700" fill="#6ee7b7" letter-spacing="1">WORKBENCH UNIT 01</text>
    <text x="14" y="38" font-size="13" font-weight="800" fill="#fbbf24">Reaktor Transesterifikasi</text>
  </g>`;

  for (const id of ['hotplate', 'flask', 'pump', 'funnel', 'condenser']) {
    const sl = SLOTS[id];
    s += `<g class="slot" data-slot="${id}" transform="translate(${sl.x},${sl.y})">
      <g class="art">${ART[id](true)}</g>
      <rect class="hit" x="${id === 'flask' ? 10 : -6}" y="${id === 'condenser' ? -4 : id === 'flask' ? -4 : -6}" width="${id === 'flask' ? 150 : id === 'condenser' ? 62 : sl.w + 12}" height="${id === 'condenser' ? sl.h : id === 'flask' ? 186 : sl.h + 10}"/>
      <text class="slotlbl" x="${id === 'condenser' ? -68 : sl.w / 2}" y="${id === 'funnel' ? -12 : id === 'flask' ? 200 : id === 'condenser' ? -8 : sl.h + 16}" ${id === 'condenser' ? '' : 'text-anchor="middle"'}>${sl.lbl}</text>
    </g>`;
  }

  s += `<g class="slot" data-slot="hose">
    <g class="art">${ART.hose(true)}</g>
    <path class="hhit" d="M702 415 C 702 330, 520 300, 384 225" fill="none" stroke="transparent" stroke-width="30" style="pointer-events:stroke"/>
    <path class="hhit" d="M384 104 C 560 50, 770 70, 770 425" fill="none" stroke="transparent" stroke-width="30" style="pointer-events:stroke"/>
    <text class="slotlbl" x="550" y="165">④ Selang Sirkulasi (pompa ↔ kondensor)</text>
  </g>`;

  s += `<path id="vacLine" d="M403 289 C 450 270, 480 250, 505 232" fill="none" stroke="#475569" stroke-width="5" opacity="0"/>
  <g id="vacBox" opacity="0">
    <rect x="500" y="196" width="84" height="58" rx="10" fill="#0f2922" stroke="#10b981" stroke-width="1.5"/>
    <circle cx="542" cy="220" r="15" fill="#fff"/>
    <line id="vacNeedle" x1="542" y1="220" x2="532" y2="211" stroke="#ef4444" stroke-width="2.2"/>
    <text x="542" y="248" font-size="8.5" fill="#6ee7b7" text-anchor="middle" font-weight="800">VACUUM PUMP</text>
  </g>
  <path id="pourS" d="M403 238 L403 289" stroke="#d97706" stroke-width="4" opacity="0" class="pour"/>
  <g id="vapor" opacity="0">
    <circle class="vap" cx="352" cy="50" r="4" fill="#94a3b8"/>
    <circle class="vap" cx="362" cy="52" r="3" fill="#94a3b8" style="animation-delay:.6s"/>
    <circle class="vap" cx="346" cy="54" r="3" fill="#94a3b8" style="animation-delay:1.2s"/>
    <text x="372" y="40" font-size="11" fill="#dc2626" font-weight="800">⚠️ Uap Metanol Lepas!</text>
  </g></svg>`;
  return s;
}

function prepSVG() {
  const v = G ? G.volBatch : 500;
  return `<svg id="prep" viewBox="0 0 900 520" xmlns="http://www.w3.org/2000/svg" font-family="Plus Jakarta Sans, sans-serif">
  <defs>
    <pattern id="ecoTile2" width="50" height="50" patternUnits="userSpaceOnUse">
      <path d="M50 0H0V50" fill="none" stroke="#d1fae5"/>
    </pattern>
  </defs>
  <rect width="900" height="520" fill="#f8fafc"/>
  <rect width="900" height="440" fill="url(#ecoTile2)"/>
  <rect y="440" width="900" height="80" fill="#0f2922"/>
  <rect y="440" width="900" height="5" fill="#10b981"/>
  
  <text x="24" y="38" font-size="20" font-weight="800" fill="#064e3b">Stasiun Preparasi &amp; Stoikiometri Bahan</text>
  <text x="24" y="60" font-size="13" fill="#475569">Hitung massa reagen &amp; katalis, lalu timbang untuk larutan Metoksida A (80%) dan B (20%)</text>

  <!-- Minyak Jelantah -->
  <rect x="65" y="262" width="104" height="178" rx="16" fill="#d97706"/>
  <rect x="75" y="270" width="12" height="150" rx="6" fill="#fff" opacity=".25"/>
  <rect x="100" y="225" width="34" height="42" fill="#d97706"/>
  <rect x="96" y="212" width="42" height="16" rx="4" fill="#0f2922"/>
  <rect x="75" y="320" width="84" height="86" rx="8" fill="#fff"/>
  <text x="117" y="342" text-anchor="middle" font-size="11" font-weight="800" fill="#b45309">MINYAK WCO</text>
  <text x="117" y="357" text-anchor="middle" font-size="11" font-weight="800" fill="#b45309">JELANTAH</text>
  <text x="117" y="378" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a">${v} mL</text>
  <text x="117" y="395" text-anchor="middle" font-size="10.5" fill="#475569">ρ = 0,9 g/mL</text>

  <!-- Metanol -->
  <rect x="210" y="285" width="84" height="155" rx="12" fill="#e0f2fe" stroke="#0284c7" stroke-width="2"/>
  <rect x="218" y="318" width="68" height="116" rx="8" fill="#bae6fd" opacity=".75"/>
  <rect x="236" y="250" width="32" height="38" fill="#e0f2fe" stroke="#0284c7" stroke-width="2"/>
  <rect x="232" y="238" width="40" height="15" rx="4" fill="#dc2626"/>
  <rect x="218" y="336" width="68" height="72" rx="6" fill="#fff" stroke="#dc2626" stroke-width="2"/>
  <text x="252" y="355" text-anchor="middle" font-size="11.5" font-weight="800" fill="#dc2626">METANOL</text>
  <text x="252" y="374" text-anchor="middle" font-size="16">☠️🔥</text>
  <text x="252" y="398" text-anchor="middle" font-size="8" font-weight="700" fill="#334155">CH₃OH · Toksik</text>

  <!-- Katalis KOH -->
  <rect x="345" y="330" width="94" height="110" rx="10" fill="#fff" stroke="#64748b" stroke-width="2"/>
  <rect x="341" y="310" width="102" height="26" rx="6" fill="#059669"/>
  <rect x="355" y="352" width="74" height="60" rx="6" fill="#ecfdf5" stroke="#059669"/>
  <text x="392" y="378" text-anchor="middle" font-size="20" font-weight="800" fill="#047857">KOH</text>
  <text x="392" y="399" text-anchor="middle" font-size="8.5" font-weight="700" fill="#334155">Katalis Basa ⚠️</text>

  <!-- Neraca Digital -->
  <rect x="470" y="416" width="230" height="28" rx="8" fill="#1e293b" stroke="#475569"/>
  <rect x="515" y="422" width="140" height="16" rx="4" fill="#040d0a"/>
  <text id="scaleDisp" x="585" y="434" text-anchor="middle" font-size="13" font-family="JetBrains Mono, monospace" font-weight="700" fill="#34d399">0,00 g</text>
  <ellipse cx="585" cy="409" rx="95" ry="9" fill="#94a3b8"/>
  <rect id="scalePot" x="560" y="366" width="50" height="41" rx="6" fill="#e0f2fe" stroke="#0284c7" opacity="0"/>
  <text x="585" y="472" text-anchor="middle" font-size="12" fill="#6ee7b7" font-weight="700">Neraca Analitik Digital</text>

  <!-- Beaker Metoksida A & B -->
  <g>
    <path d="M745 340 L815 340 L811 440 L749 440 Z" fill="#f0f9ff" stroke="#0284c7" stroke-width="2"/>
    <rect id="benAliq" x="751" y="440" width="58" height="0" fill="#f59e0b" opacity=".85"/>
    <text x="780" y="330" text-anchor="middle" font-size="11.5" font-weight="800" fill="#064e3b">Metoksida A</text>
    <text x="780" y="468" text-anchor="middle" font-size="11" fill="#fbbf24" font-weight="700">80% · Tahap 1</text>
  </g>
  <g>
    <path d="M830 380 L890 380 L887 440 L833 440 Z" fill="#f0f9ff" stroke="#0284c7" stroke-width="2"/>
    <rect id="benBliq" x="835" y="440" width="50" height="0" fill="#f59e0b" opacity=".85"/>
    <text x="860" y="370" text-anchor="middle" font-size="11.5" font-weight="800" fill="#064e3b">Metoksida B</text>
    <text x="860" y="490" text-anchor="middle" font-size="11" fill="#fbbf24" font-weight="700">20% · Tahap 2</text>
  </g>

  <rect x="490" y="274" width="260" height="34" rx="10" fill="#ecfdf5" stroke="#10b981"/>
  <text x="620" y="295" text-anchor="middle" font-size="13" font-weight="800" fill="#065f46" id="prepNote">Selesaikan K3 &amp; Stoikiometri dulu!</text>
  </svg>`;
}

/* ============ MANAJEMEN STATE SIMULASI ============ */
let G, S;
const SIM = { speed: 3 };

function newGame(player, mode) {
  const volBatch = mode === 'challenge' ? 800 : 500;
  const massBatch = volBatch * RHO;
  const meohTotal = 0.15 * massBatch;
  const kohTotal = 0.015 * massBatch;

  G = {
    player,
    mode,
    volBatch,
    massBatch,
    meohTotal,
    kohTotal,
    stage: 0,
    start: Date.now(),
    sc: { hitung: 0, rakit: 0, t1: 0, p1: 0, t2: 0, p2: 0, cuci: 0, vakum: 0, kuis: 0 },
    tries: 0,
    hint: false,
    asmErr: 0,
    loss: 0,
    ops: 0,
    stab: { 1: 0, 2: 0 },
    conv1: 0,
    conv: 0,
    rend: 0,
    vol: 0,
    prep: { k3: false, solved: false, weighed: false, revealed: false },
    placed: {},
    sel: null,
    asmTested: false,
    showLbl: true,
    washes: 0,
    washPen: 0,
    dryPen: 0,
    quiz: null,
    saved: false
  };

  S = {
    vol: 0,
    liqColor: '#d97706',
    cloud: 0,
    T: AMB,
    bias: 0,
    setpoint: 0,
    heater: false,
    stirrer: false,
    pump: false,
    vacuum: false,
    vacShow: false,
    rx: { on: false, started: false, done: false, t: 0, win: 0, n: 1, evt: false, evt2: false, evtAt: 16, evtAt2: 38, c0: '#d97706' },
    F: { Vb: 0, Vl: 0, cap: volBatch * 1.4, settled: 1, mixC: '#d97706', upper: '#fbbf24', lower: '#451a03', open: 0, fast: 8, slow: 2, lost: 0, lowerInit: 0, need: 30 },
    catchLo: 0,
    catchUp: 0,
    catchK: 1,
    settling: false,
    sepT: 0,
    sep: { phase: 'idle', n: 1 },
    dry: { p: 0, done: false, warn: 0 },
    wash: { ph: 'heat', temp: 25, clean: true, idx: 0, pH: null, emul: false, lostBefore: 0 }
  };
}

function total() { return Object.values(G.sc).reduce((a, b) => a + b, 0); }
function updateScore() { $('#scoreBadge').innerHTML = `<span>⚡</span> <span>${total()} PTS</span>`; }

function updateSteps() {
  $('#stepsBar').innerHTML = STEPS.map((s, i) =>
    `<div class="step-pill ${i < G.stage ? 'done' : i === G.stage ? 'now' : ''}">${s[1]} ${s[0]}</div>`
  ).join('');
  const now = $('#stepsBar .now');
  if (now && now.scrollIntoView) now.scrollIntoView({ block: 'nearest', inline: 'center' });
}

/* ============ NAVIGASI TAHAPAN ============ */
function go(st) {
  G.stage = st;
  updateSteps();
  updateScore();
  const bench = st >= ST.ASM && st <= ST.QUIZ;
  $('#prepWrap').classList.toggle('hidden', bench);
  $('#benchSvgWrap').classList.toggle('hidden', !bench);
  $('#hud').classList.toggle('hidden', st <= ST.ASM || st > ST.DRY);
  $('#speedBox').classList.toggle('hidden', st < ST.R1 || st > ST.DRY);
  $('#hudVac').classList.toggle('hidden', st !== ST.DRY);

  if (st === ST.R1 || st === ST.R2) {
    S.rx = {
      on: false, started: false, done: false, t: 0, win: 0,
      n: st === ST.R1 ? 1 : 2,
      evt: false, evt2: false,
      evtAt: 12 + Math.random() * 18,
      evtAt2: 34 + Math.random() * 14,
      c0: S.liqColor
    };
    S.bias = 0;
  }
  if (st === ST.S1 || st === ST.S2) {
    S.sep = { phase: 'idle', n: st === ST.S1 ? 1 : 2 };
    S.heater = false; S.setpoint = 0; S.stirrer = false;
  }
  if (st === ST.WASH) {
    S.wash = { ph: 'heat', temp: 25, clean: true, idx: 0, pH: null, emul: false, lostBefore: 0 };
    S.pump = false;
  }
  if (st === ST.DRY) {
    S.vacShow = true;
    S.dry = { p: 0, done: false, warn: 0 };
  }
  if (st === ST.QUIZ || st === ST.END) {
    $('#screenGame').classList.toggle('hidden', st === ST.END);
  }
  if (st === ST.END) {
    $('#screenEnd').classList.remove('hidden');
    showEnd();
    return;
  }
  renderPanel();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderPanel() {
  const f = [panelPrep, panelAsm, () => panelRx(1), () => panelSep(1), () => panelRx(2), () => panelSep(2), panelWash, panelDry, panelQuiz][G.stage];
  f && f();
}
const P = h => { $('#panel').innerHTML = h; };
const stepList = (arr, cur) => `<ol class="mission-steps">${arr.map((t, i) => `<li class="${i < cur ? 'done' : i === cur ? 'now' : ''}">${t}</li>`).join('')}</ol>`;
const hint = (t, type) => {
  const styles = {
    good: 'bg-emerald-50 border-emerald-500 text-emerald-900',
    warn: 'bg-amber-50 border-amber-500 text-amber-950',
    bad: 'bg-red-50 border-red-500 text-red-900',
    info: 'bg-sky-50 border-sky-500 text-sky-900'
  };
  return `<div class="border-l-4 rounded-xl p-3 text-xs leading-relaxed my-2.5 ${styles[type || 'info']}">${t}</div>`;
};

/* ============ STAGE 0: K3 & STOIKIOMETRI ============ */
const APD = [
  ['🥼 Jas Laboratorium', 1],
  ['🥽 Kacamata Pengaman (Goggles)', 1],
  ['🧤 Sarung Tangan Nitril', 1],
  ['😷 Masker & Ventilasi Asam', 1],
  ['🩴 Sandal Terbuka', 0],
  ['💇 Rambut Panjang Terurai', 0],
  ['🥤 Minuman di Meja Lab', 0]
];
let apdSel = new Set();

function panelPrep() {
  const pr = G.prep;
  if (!pr.k3) {
    P(`
      <div class="flex items-center justify-between mb-2">
        <span class="text-xs font-mono font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-lg">MISI 01 · PROTOKOL K3</span>
        <span class="text-xs text-slate-500 font-semibold">Batch ${G.volBatch} mL</span>
      </div>
      <h2 class="text-lg font-extrabold text-eco-900 mb-1">Keselamatan Kerja (APD)</h2>
      <p class="text-xs text-slate-600 mb-3">Metanol bersifat <b>toksik &amp; mudah terbakar</b>, sedangkan katalis KOH bersifat <b>korosif kuat</b>. Pilih perlengkapan APD &amp; perilaku yang <b>WAJIB</b> dipatuhi:</p>
      <div class="flex flex-wrap gap-2 my-3">
        ${APD.map((a, i) => `<button class="px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${apdSel.has(i) ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-400'}" data-act="apd" data-i="${i}">${a[0]}</button>`).join('')}
      </div>
      <div class="mt-4"><button class="btn-eco w-full" data-act="apdCheck">✅ Verifikasi Perlengkapan K3</button></div>
      <div id="apdMsg"></div>
    `);
    return;
  }

  if (!pr.solved) {
    const m = G.massBatch, me = G.meohTotal, ko = G.kohTotal;
    P(`
      <div class="flex items-center justify-between mb-2">
        <span class="text-xs font-mono font-bold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-lg">MISI 01 · STOIKIOMETRI</span>
        <span class="text-xs font-mono text-slate-500">Percobaan: ${G.tries}</span>
      </div>
      <h2 class="text-lg font-extrabold text-eco-900 mb-1">Kalkulasi Reagen 2 Tahap</h2>
      <p class="text-xs text-slate-600 mb-2">Minyak jelantah: <b>${G.volBatch} mL</b> (ρ = <b>${fmt(RHO)} g/mL</b>). Hitung kebutuhan total dan pembagian <b>80% Tahap 1</b> serta <b>20% Tahap 2</b>:</p>
      <div class="bg-eco-950 text-emerald-300 font-mono text-xs p-3 rounded-xl border border-emerald-500/30 mb-3">
        <div>• Massa Minyak (m) = ρ × V</div>
        <div>• Metanol Total = 15% × m &nbsp;|&nbsp; KOH Total = 1,5% × m</div>
      </div>
      <div class="grid grid-cols-2 gap-2.5 text-xs">
        <label class="col-span-2 flex flex-col gap-1 font-bold text-slate-700">
          Massa Minyak Jelantah (g)
          <input type="text" inputmode="decimal" id="c_m" data-ans="${m}" placeholder="0,0" class="stoich-input">
        </label>
        <label class="flex flex-col gap-1 font-bold text-slate-700">
          Metanol Total (g)
          <input type="text" inputmode="decimal" id="c_me" data-ans="${me}" placeholder="0,0" class="stoich-input">
        </label>
        <label class="flex flex-col gap-1 font-bold text-slate-700">
          Katalis KOH Total (g)
          <input type="text" inputmode="decimal" id="c_ko" data-ans="${ko}" placeholder="0,00" class="stoich-input">
        </label>
        <label class="flex flex-col gap-1 font-bold text-emerald-800">
          Tahap 1 (80%) Metanol (g)
          <input type="text" inputmode="decimal" id="c_me1" data-ans="${me * 0.8}" placeholder="0,0" class="stoich-input">
        </label>
        <label class="flex flex-col gap-1 font-bold text-emerald-800">
          Tahap 1 (80%) KOH (g)
          <input type="text" inputmode="decimal" id="c_ko1" data-ans="${ko * 0.8}" placeholder="0,00" class="stoich-input">
        </label>
        <label class="flex flex-col gap-1 font-bold text-amber-800">
          Tahap 2 (20%) Metanol (g)
          <input type="text" inputmode="decimal" id="c_me2" data-ans="${me * 0.2}" placeholder="0,0" class="stoich-input">
        </label>
        <label class="flex flex-col gap-1 font-bold text-amber-800">
          Tahap 2 (20%) KOH (g)
          <input type="text" inputmode="decimal" id="c_ko2" data-ans="${ko * 0.2}" placeholder="0,00" class="stoich-input">
        </label>
      </div>
      <div class="flex flex-wrap gap-2 mt-4">
        <button class="btn-eco flex-1" data-act="calcCheck">🧮 Periksa Hitungan</button>
        <button class="btn-outline btn-sm" data-act="calcHint">💡 Bantuan (−3 pts)</button>
        ${G.tries >= 3 ? '<button class="btn-gold btn-sm" data-act="calcReveal">👀 Solusi</button>' : ''}
      </div>
      <div id="calcMsg">${G.hint ? hint(`Panduan: m = ${fmt(RHO)} × ${G.volBatch} = <b>${fmt(m)} g</b>. Metanol = 0,15 × ${fmt(m)} = <b>${fmt(me)} g</b>; KOH = 0,015 × ${fmt(m)} = <b>${fmt(ko, 2)} g</b>. Kalikan 0,8 untuk Tahap 1 dan 0,2 untuk Tahap 2.`, 'info') : ''}</div>
    `);
    return;
  }

  P(`
    <span class="text-xs font-mono font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-lg">MISI 01 · PENIMBANGAN</span>
    <h2 class="text-lg font-extrabold text-eco-900 mt-2 mb-1">Preparasi Larutan Metoksida</h2>
    ${hint(`Kalkulasi valid! Skor stoikiometri: <b>${G.sc.hitung}/${MAXSC.hitung} poin</b>.`, 'good')}
    <div class="bg-slate-900 text-amber-300 font-mono text-xs p-3 rounded-xl space-y-1 my-3">
      <div>Total: ${fmt(G.meohTotal)} g CH₃OH + ${fmt(G.kohTotal, 2)} g KOH</div>
      <div class="text-emerald-300">Beaker A (80%): ${fmt(G.meohTotal * 0.8)} g MeOH + ${fmt(G.kohTotal * 0.8, 2)} g KOH</div>
      <div class="text-sky-300">Beaker B (20%): ${fmt(G.meohTotal * 0.2)} g MeOH + ${fmt(G.kohTotal * 0.2, 2)} g KOH</div>
    </div>
    <p class="text-xs text-slate-600 mb-4">Timbang reagen di neraca analitik digital dan larutkan KOH ke dalam metanol hingga membentuk larutan kalium metoksida.</p>
    <div>
      ${pr.weighed
        ? '<button class="btn-gold w-full py-3" data-act="toAsm">Lanjut ke Misi 2: Perakitan Reaktor →</button>'
        : '<button class="btn-eco w-full py-3" data-act="weigh" id="btnWeigh">⚖️ Timbang &amp; Racik Metoksida</button>'}
    </div>
  `);
}

const ACT = {};
ACT.apd = b => {
  const i = +b.dataset.i;
  apdSel.has(i) ? apdSel.delete(i) : apdSel.add(i);
  panelPrep();
};
ACT.apdCheck = () => {
  const bad = [];
  APD.forEach((a, i) => { if (!!a[1] !== apdSel.has(i)) bad.push(a[0]); });
  if (bad.length) {
    $('#apdMsg').innerHTML = hint('Protokol K3 belum tepat. Evaluasi kembali item: <b>' + esc(bad.join(', ')) + '</b>', 'bad');
    return;
  }
  G.prep.k3 = true;
  toast('Protokol K3 terverifikasi! Akses lab dibuka 👍', 'good');
  panelPrep();
};
const num = v => parseFloat(String(v).replace(',', '.'));
ACT.calcCheck = () => {
  let ok = 0, n = 0;
  G.tries++;
  $$('#panel input[data-ans]').forEach(i => {
    n++;
    const good = Math.abs(num(i.value) - parseFloat(i.dataset.ans)) <= 0.08;
    i.classList.toggle('ok', good);
    i.classList.toggle('no', !good);
    if (good) ok++;
  });
  if (ok === n) {
    G.sc.hitung = Math.max(4, MAXSC.hitung - 4 * (G.tries - 1) - (G.hint ? 3 : 0) - (G.prep.revealed ? 6 : 0));
    G.prep.solved = true;
    updateScore();
    toast('Perhitungan stoikiometri tepat! ✔', 'good');
    panelPrep();
  } else {
    $('#calcMsg').innerHTML = hint(`${ok} dari ${n} parameter sesuai. Periksa konversi persen ke desimal (15% = 0,15; 1,5% = 0,015).`, 'warn');
    if (G.tries >= 3 && !$('[data-act=calcReveal]')) {
      panelPrep();
    }
  }
};
ACT.calcHint = () => {
  G.hint = true;
  const keep = $$('#panel input').map(i => [i.id, i.value]);
  panelPrep();
  keep.forEach(([id, v]) => { const e = document.getElementById(id); if (e) e.value = v; });
};
ACT.calcReveal = () => {
  G.prep.revealed = true;
  $$('#panel input[data-ans]').forEach(i => { i.value = fmt(parseFloat(i.dataset.ans), 2); });
  toast('Nilai referensi ditampilkan. Klik "Periksa Hitungan".');
};
ACT.weigh = () => {
  const b = $('#btnWeigh'); b.disabled = true;
  const d = $('#scaleDisp'), pot = $('#scalePot'), note = $('#prepNote');
  const seq = [['Menimbang Metanol (CH₃OH)…', G.meohTotal], ['Menimbang Katalis KOH…', G.kohTotal]];
  let k = 0;
  pot.setAttribute('opacity', 1);
  (function nxt() {
    if (k >= 2) {
      note.textContent = 'Metoksida siap: Beaker A (80%) & B (20%) ✔';
      tween(0, 1, 1100, p => {
        $('#benAliq').setAttribute('height', 70 * p);
        $('#benAliq').setAttribute('y', 440 - 70 * p);
        $('#benBliq').setAttribute('height', 24 * p);
        $('#benBliq').setAttribute('y', 440 - 24 * p);
      }, () => { G.prep.weighed = true; panelPrep(); });
      return;
    }
    note.textContent = seq[k][0];
    tween(0, seq[k][1], 1100, v => { d.textContent = fmt(v, 2) + ' g'; }, () => { k++; setTimeout(nxt, 300); });
  })();
};
ACT.toAsm = () => go(ST.ASM);

/* ============ STAGE 1: PERAKITAN REAKTOR ============ */
function panelAsm() {
  const names = Object.keys(SLOTS);
  const placedN = names.filter(k => G.placed[k]).length;
  if (!G.trayOrder) G.trayOrder = shuffle(Object.keys(ITEMS));

  const tray = G.trayOrder.map(id => {
    const it = ITEMS[id];
    const used = it.slot && G.placed[it.slot];
    return `<div class="p-2 rounded-xl border-2 text-center text-[11px] font-bold cursor-grab select-none transition ${used ? 'hidden' : ''} ${G.sel === id ? 'border-amber-500 bg-amber-50 shadow-md scale-[1.02]' : 'border-slate-200 bg-white hover:border-emerald-400'}" draggable="true" data-act="tool" data-id="${id}">
      <svg viewBox="${it.vb}" class="w-full h-14 mx-auto mb-1">${it.icon || ART[id](false)}</svg>
      <span class="leading-tight block text-slate-800">${it.name}</span>
    </div>`;
  }).join('');

  P(`
    <div class="flex items-center justify-between mb-2">
      <span class="text-xs font-mono font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-lg">MISI 02 · PERAKITAN</span>
      <span class="text-xs font-mono font-bold text-slate-600">${placedN}/6 Terpasang · Salah: <b class="text-red-600">${G.asmErr}</b></span>
    </div>
    <h2 class="text-lg font-extrabold text-eco-900 mb-1">Rakit Sistem Reaktor Refluks</h2>
    <p class="text-xs text-slate-600 mb-2">Pilih komponen dari rak alat, lalu <b>seret</b> ke meja kerja (atau <b>ketuk alat → ketuk slot target</b>). Waspadai <b>3 alat pengecoh</b>!</p>
    
    <div class="prog-track mb-3"><div class="prog-fill-eco" style="width:${(placedN / 6) * 100}%"></div></div>
    
    <div class="grid grid-cols-3 gap-2 my-3">${tray}</div>
    
    <label class="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer my-1">
      <input type="checkbox" id="chkLbl" class="accent-emerald-600 w-4 h-4" ${G.showLbl ? 'checked' : ''}>
      Tampilkan indikator label posisi pada meja
    </label>
    
    ${hint('Prinsip perakitan: susun dari bawah ke atas (Hotplate → Labu Leher Tiga → Kondensor). Aliran air pendingin masuk dari lubang <b>bawah</b> kondensor agar jaket terisi penuh.', 'info')}
    <div id="asmMsg"></div>
    ${placedN === 6 ? `
      <div class="mt-3">
        ${G.asmTested
          ? '<button class="btn-gold w-full py-3" data-act="asmNext">Lanjut ke Misi 3: Reaksi Tahap 1 →</button>'
          : '<button class="btn-eco w-full py-3" data-act="asmTest">💧 Uji Sirkulasi Pendingin Kondensor</button>'}
      </div>` : ''}
  `);
  $('#benchSvgWrap').firstElementChild.classList.toggle('nolabels', !G.showLbl);
}

ACT.tool = b => {
  G.sel = G.sel === b.dataset.id ? null : b.dataset.id;
  panelAsm();
};

function tryPlace(slotId, itemId) {
  const msg = $('#asmMsg');
  const sl = SLOTS[slotId], el = $(`.slot[data-slot="${slotId}"]`);
  const bad = t => {
    G.asmErr++;
    msg.innerHTML = hint(t, 'bad');
    toast(t, 'bad');
    el.classList.add('shake');
    setTimeout(() => el.classList.remove('shake'), 400);
  };
  if (!itemId) { toast('Pilih komponen dari rak alat terlebih dahulu!'); return; }
  const it = ITEMS[itemId];
  if (!it.slot) { bad(it.why); return; }
  if (it.slot !== slotId) { bad(`${it.name} kurang tepat di sini — pasang ${SLOTS[it.slot].where}.`); return; }
  const miss = sl.req.filter(r => !G.placed[r]);
  if (miss.length) { bad('Pasang fondasi terlebih dahulu: ' + miss.map(m => ITEMS[m].name).join(' & ') + '.'); return; }

  G.placed[slotId] = true;
  G.sel = null;
  el.classList.add('placed');
  toast(it.name + ' terpasang presisi ✔', 'good');
  G.sc.rakit = Math.max(3, MAXSC.rakit - 2 * G.asmErr);
  updateScore();
  panelAsm();
}

ACT.asmTest = () => {
  S.pump = true;
  toast('Sirkulasi aktif: air dingin mengalir dari bawah ke atas kondensor ✔', 'good');
  setTimeout(() => { G.asmTested = true; S.pump = false; panelAsm(); }, 2800);
  $('#panel .btn-eco').disabled = true;
};
ACT.asmNext = () => { $('#bench').classList.add('locked'); go(ST.R1); };

/* ============ STAGE 2 & 4: REAKSI TRANSESTERIFIKASI ============ */
function panelRx(n) {
  const R = S.rx, fr = SPLIT[n], me = G.meohTotal * fr, ko = G.kohTotal * fr, key = n === 1 ? 't1' : 't2';
  const flags = [S.vol > 0, S.pump, S.stirrer, S.heater && S.T >= 58 && S.setpoint >= 58, R.started, R.done];
  const cur = flags.indexOf(false) < 0 ? 6 : flags.indexOf(false);
  const steps = [
    n === 1 ? `Masukkan ${G.volBatch} mL minyak jelantah ke labu reaktor` : 'Masukkan kembali fasa ester (biodiesel) hasil tahap 1',
    'Aktifkan pompa sirkulasi air pendingin kondensor',
    'Nyalakan pengaduk magnetik (magnetic stirrer)',
    'Setel suhu hotplate ke 60 °C & tunggu suhu tercapai',
    `Tuang larutan metoksida ${n === 1 ? 'Beaker A (80%)' : 'Beaker B (20%)'} → mulai timer`,
    'Jaga suhu stabil di rentang 58–62 °C selama 60 menit'
  ];

  P(`
    <div class="flex items-center justify-between mb-2">
      <span class="text-xs font-mono font-bold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-lg">MISI 0${n === 1 ? 3 : 5} · TRANSESTERIFIKASI ${n}</span>
      <span class="text-xs font-bold text-emerald-700">${fr * 100}% Metoksida</span>
    </div>
    <h2 class="text-lg font-extrabold text-eco-900 mb-1">Reaksi Katalitik Tahap ${n}</h2>
    ${n === 2 ? hint('Gliserol tahap 1 telah dipisahkan. Penambahan sisa 20% metoksida menggeser kesetimbangan reaksi ke kanan untuk memaksimalkan rendemen &gt; 98%.', 'info') : ''}
    ${stepList(steps, cur)}

    <div class="flex flex-wrap gap-2 my-3">
      ${!flags[0] ? `<button class="btn-gold w-full" data-act="${n === 1 ? 'pourOil' : 'pourBio'}">${n === 1 ? `🛢️ Tuang Minyak Jelantah (${G.volBatch} mL)` : '↩️ Masukkan Fasa Biodiesel ke Labu'}</button>` : ''}
      <button class="btn-outline flex-1 text-xs ${S.pump ? 'active-on' : ''}" data-act="togPump" ${R.done ? 'disabled' : ''}>💧 Pompa: ${S.pump ? 'ON' : 'OFF'}</button>
      <button class="btn-outline flex-1 text-xs ${S.stirrer ? 'active-on' : ''}" data-act="togStir" ${R.done ? 'disabled' : ''}>🌀 Stirrer: ${S.stirrer ? 'ON' : 'OFF'}</button>
    </div>

    ${dialHTML(R.done)}

    <div class="my-3">
      <button class="btn-gold w-full" id="addBtn" data-act="addMeth" disabled>
        🧪 Tuang Metoksida (${fmt(me)} g MeOH + ${fmt(ko, 2)} g KOH)
      </button>
    </div>

    <div class="prog-track mt-3 mb-1"><div id="rxBar" class="prog-fill-gold"></div></div>
    <div class="text-xs text-slate-600 font-medium" id="rxTxt">Menunggu reaksi dimulai...</div>

    ${R.done ? `
      ${hint(`Reaksi Tahap ${n} tuntas! Kestabilan termal: <b>${Math.round(G.stab[n] * 100)}%</b> → Skor: <b>${G.sc[key]}/${MAXSC[key]}</b>. ${n === 1 ? 'Konversi mencapai ~' + fmt(G.conv1) + '%; lanjutkan pemisahan gliserol.' : 'Konversi total esterifikasi mencapai ~' + fmt(G.conv) + '%.'}`, 'good')}
      <button class="btn-eco w-full py-3 mt-2" data-act="toSep">Matikan Pemanas &amp; Pindah ke Corong Pisah →</button>
    ` : hint('Pertahankan suhu reaksi <b>58–62 °C</b>. Waspadai fluktuasi tegangan listrik/suhu ruangan! Suhu &gt; 64,7 °C menyebabkan metanol mendidih &amp; menguap.', 'warn')}
  `);
}

function dialHTML(dis) {
  return `
    <div class="bg-slate-100 p-2.5 rounded-2xl border border-slate-200 flex items-center justify-between gap-1.5 flex-wrap my-2">
      <span class="text-xs font-extrabold text-slate-700">🌡️ Heater:</span>
      <div class="flex items-center gap-1">
        ${[-5, -1].map(d => `<button class="px-2 py-1 rounded-lg bg-white border border-slate-300 text-xs font-mono font-bold hover:bg-slate-50 cursor-pointer" data-act="sp" data-d="${d}" ${dis ? 'disabled' : ''}>${d}</button>`).join('')}
        <span class="font-mono font-extrabold text-sm bg-eco-950 text-amber-400 px-3 py-1 rounded-lg min-w-[68px] text-center" id="setTxt">${S.heater ? Math.round(S.setpoint) + ' °C' : 'OFF'}</span>
        ${[1, 5].map(d => `<button class="px-2 py-1 rounded-lg bg-white border border-slate-300 text-xs font-mono font-bold hover:bg-slate-50 cursor-pointer" data-act="sp" data-d="${d}" ${dis ? 'disabled' : ''}>+${d}</button>`).join('')}
      </div>
      <div class="flex gap-1">
        <button class="btn-eco btn-sm" data-act="sp60" ${dis ? 'disabled' : ''}>60°C</button>
        <button class="btn-danger btn-sm" data-act="spOff" ${dis ? 'disabled' : ''}>Off</button>
      </div>
    </div>`;
}

ACT.togPump = () => { S.pump = !S.pump; renderPanel(); };
ACT.togStir = () => { S.stirrer = !S.stirrer; renderPanel(); };
ACT.sp = b => { S.setpoint = clamp((S.heater ? S.setpoint : AMB) + (+b.dataset.d), 30, 150); S.heater = true; renderPanel(); };
ACT.sp60 = () => { S.setpoint = 60; S.heater = true; renderPanel(); };
ACT.spOff = () => { S.setpoint = 0; S.heater = false; renderPanel(); };

ACT.pourOil = () => {
  pourFX();
  tween(0, G.volBatch, 1200, v => { S.vol = v; }, () => {
    S.liqColor = '#d97706';
    S.rx.c0 = S.liqColor;
    renderPanel();
  });
  $('#panel .btn-gold').disabled = true;
};

ACT.pourBio = () => {
  const F = S.F, v = F.Vb;
  tween(0, 1, 1200, p => { S.vol = v * p; F.Vb = v * (1 - p); }, () => {
    F.Vb = 0;
    S.liqColor = '#f59e0b';
    S.cloud = 0.25;
    S.rx.c0 = S.liqColor;
    renderPanel();
  });
  $('#panel .btn-gold').disabled = true;
};

function pourFX() {
  const p = $('#pourS');
  if (!p) return;
  p.setAttribute('opacity', 1);
  setTimeout(() => p.setAttribute('opacity', 0), 1200);
}

ACT.addMeth = () => {
  const n = S.rx.n;
  pourFX();
  const R = S.rx;
  R.started = true; R.on = true; R.t = 0; R.win = 0; R.c0 = S.liqColor;
  const addVol = (G.volBatch / 500) * (n === 1 ? 70 : 18);
  tween(S.vol, S.vol + addVol, 900, v => { S.vol = v; });
  toast('Reaksi dimulai ⏱ — jaga suhu 58–62 °C selama 60 menit!', 'good');
  renderPanel();
};

ACT.toSep = () => {
  S.heater = false; S.setpoint = 0; S.stirrer = false;
  go(S.rx.n === 1 ? ST.S1 : ST.S2);
};

function finishRx() {
  const R = S.rx, n = R.n, stab = clamp(R.win / 60, 0, 1);
  G.stab[n] = stab; R.on = false; R.done = true;
  G.sc[n === 1 ? 't1' : 't2'] = Math.round(MAXSC.t1 * Math.min(1, stab / 0.88));
  if (n === 1) G.conv1 = 85 + 5 * Math.min(1, stab / 0.88);
  else G.conv = Math.min(99.5, G.conv1 + (100 - G.conv1) * (0.58 + 0.42 * Math.min(1, stab / 0.88)));
  updateScore();
  toast(`Reaksi Tahap ${n} (60 menit) selesai! ✔`, 'good');
  renderPanel();
}

/* ============ STAGE 3 & 5: PEMISAHAN FASA GRAVITASI ============ */
function panelSep(n) {
  const sp = S.sep, ph = sp.phase;
  const cur = { idle: 0, moved: 1, settling: 1, ready: 2, done: 3 }[ph];
  const steps = [
    'Tuang campuran hasil reaksi ke dalam corong pisah',
    'Diamkan (settling) hingga terbentuk 2 lapisan fasa berbeda massa jenis',
    'Buka kran pembuangan untuk mengeluarkan gliserol (lapisan bawah)',
    'Verifikasi batas fasa biodiesel'
  ];

  P(`
    <span class="text-xs font-mono font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-lg">MISI 0${n === 1 ? 4 : 6} · PEMISAHAN FASA ${n}</span>
    <h2 class="text-lg font-extrabold text-eco-900 mt-2 mb-1">Dekantasi Gravitasi Corong Pisah</h2>
    ${stepList(steps, cur)}

    <div class="my-3">
      ${ph === 'idle' ? '<button class="btn-eco w-full py-3" data-act="transfer">⚗️ Tuang ke Corong Pisah</button>' : ''}
      ${ph === 'moved' ? '<button class="btn-gold w-full py-3" data-act="settle">⏳ Diamkan 30 Menit (Settling)</button>' : ''}
    </div>

    ${ph === 'settling' ? `
      <div class="prog-track my-2"><div id="setBar" class="prog-fill-eco"></div></div>
      <div id="setTxt2" class="text-xs font-mono text-slate-600">Proses pengendapan gravitasi...</div>
    ` : ''}

    ${ph === 'ready' ? `
      ${hint('<b>Kontrol Katup:</b> Gunakan aliran <b>Deras</b> di awal, beralih ke <b>Tetes/Pelan</b> menjelang batas fasa, dan segera <b>Tutup</b> saat gliserol cokelat tua habis!', 'warn')}
      <div class="grid grid-cols-3 gap-2 my-3">
        <button class="btn-danger text-xs py-2.5" data-act="kran" data-v="0">⛔ Tutup</button>
        <button class="btn-gold text-xs py-2.5" data-act="kran" data-v="1">💧 Pelan</button>
        <button class="btn-eco text-xs py-2.5" data-act="kran" data-v="2">🚰 Deras</button>
      </div>
      <div class="bg-slate-100 p-2.5 rounded-xl text-xs flex justify-between items-center font-mono mb-3">
        <span>Volume tertampung di beaker:</span>
        <b id="catchTxt" class="text-sm text-eco-900">0,0 mL</b>
      </div>
      <button class="btn-outline w-full py-2.5" data-act="sepDone">✔ Selesai Memisahkan Fasa</button>
    ` : ''}

    ${ph === 'done' ? `
      ${hint(sp.res, 'good')}
      <button class="btn-gold w-full py-3 mt-2" data-act="sepNext">${n === 1 ? 'Lanjut ke Misi 5: Transesterifikasi Tahap 2 →' : 'Lanjut ke Misi 7: Pencucian Air Hangat →'}</button>
    ` : ''}
  `);
}

ACT.transfer = () => {
  const n = S.sep.n, F = S.F;
  const scale = G.volBatch / 500;
  const vb = (n === 1 ? 480 : 486) * scale;
  const vl = (n === 1 ? 60 : 13) * scale;
  F.Vb = 0; F.Vl = 0; F.settled = 0;
  F.mixC = '#d97706'; F.upper = '#fbbf24'; F.lower = '#451a03';
  F.lost = 0; F.open = 0; F.need = 30; F.lowerInit = vl;
  F.fast = Math.max(6, vl / 6.5); F.slow = F.fast / 4;
  const v0 = S.vol; S.catchLo = 0; S.catchUp = 0;

  tween(0, 1, 1500, p => { S.vol = v0 * (1 - p); F.Vb = vb * p; F.Vl = vl * p; }, () => {
    S.vol = 0; S.cloud = 0; S.sep.phase = 'moved'; renderPanel();
  });
  $('#panel .btn-eco').disabled = true;
};

ACT.settle = () => { S.sep.phase = 'settling'; S.settling = true; S.sepT = 0; renderPanel(); };
ACT.kran = b => { S.F.open = +b.dataset.v; };

ACT.sepDone = () => {
  const F = S.F, n = S.sep.n; S.F.open = 0;
  if (F.Vl > 4 * (G.volBatch / 500)) {
    toast('Lapisan gliserol masih tersisa! Buka katup secara perlahan 🔄', 'bad');
    return;
  }
  const lost = F.lost, rem = F.Vl, key = n === 1 ? 'p1' : 'p2';
  let pts = MAXSC[key] - Math.min(5, lost / 2.5) - Math.min(3, rem / 1.5);
  G.sc[key] = Math.max(0, Math.round(pts));
  G.loss += lost / (F.Vb + lost);
  G.ops++;
  updateScore();
  S.sep.res = `Pemisahan fasa ${n} selesai! Biodiesel ikut terbuang: <b>${fmt(lost)} mL</b>, sisa gliserol: <b>${fmt(rem)} mL</b> → Skor: <b>${G.sc[key]}/${MAXSC[key]}</b>.`;
  S.sep.phase = 'done';
  S.catchK = 1;
  tween(1, 0, 900, v => { S.catchK = v; }, () => { S.catchLo = 0; S.catchUp = 0; S.catchK = 1; });
  renderPanel();
};
ACT.sepNext = () => go(S.sep.n === 1 ? ST.R2 : ST.WASH);

/* ============ STAGE 6: PENCUCIAN AIR HANGAT (WASHING) ============ */
const PHSEQ = [10.6, 8.7, 7.0];

function panelWash() {
  const W = S.wash, F = S.F, ph = W.ph;
  const cur = { heat: 0, pour: 0, mix: 1, settle: 2, drain: 3, test: 4, done: 5 }[ph];
  const washVol = Math.round(0.3 * G.volBatch);
  const steps = [
    `Panaskan akuades hingga <b>50 °C</b> lalu tuang (${washVol} mL)`,
    'Goyangkan corong secara <b>perlahan</b> (hindari pengocokan kuat → emulsi sabun!)',
    'Diamkan hingga air cucian & biodiesel memisah sempurna',
    'Keluarkan fasa air cucian di lapisan bawah',
    'Uji pH air cucian dengan indikator universal hingga mencapai <b>pH 7,0</b>'
  ];

  P(`
    <div class="flex items-center justify-between mb-2">
      <span class="text-xs font-mono font-bold text-sky-800 bg-sky-100 px-2.5 py-1 rounded-lg">MISI 07 · PEMURNIAN</span>
      <span class="text-xs font-bold text-slate-600">Siklus Cuci ke-${G.washes + 1}</span>
    </div>
    <h2 class="text-lg font-extrabold text-eco-900 mb-1">Pencucian Air Hangat (Washing)</h2>
    ${stepList(steps, cur >= 5 ? 5 : cur)}

    ${ph === 'heat' || ph === 'pour' ? `
      <div class="bg-slate-100 p-3 rounded-2xl border border-slate-200 my-3">
        <div class="flex justify-between items-center mb-1.5">
          <span class="text-xs font-bold text-slate-700">🌡️ Atur Suhu Air Pencuci (Target 50 °C):</span>
          <span class="font-mono font-extrabold text-sm bg-eco-950 text-emerald-300 px-2.5 py-0.5 rounded-lg" id="wTempV">${W.temp} °C</span>
        </div>
        <input type="range" id="wTemp" min="20" max="90" value="${W.temp}" class="w-full accent-emerald-600 cursor-pointer">
      </div>
      <button class="btn-eco w-full py-2.5" data-act="wPour">💧 Tuang ${washVol} mL Air Hangat</button>
    ` : ''}

    ${ph === 'mix' ? `
      <div class="grid grid-cols-2 gap-2.5 my-3">
        <button class="btn-eco py-3 text-xs" data-act="wGentle">🔄 Goyangkan Perlahan</button>
        <button class="btn-danger py-3 text-xs" data-act="wShake">💥 Kocok Kuat</button>
      </div>
    ` : ''}

    ${ph === 'settle' ? (F.settled >= 1 ? '' : `
      <button class="btn-gold w-full py-2.5 my-2" data-act="settle2" ${S.settling ? 'disabled' : ''}>⏳ Diamkan Pemisahan Air</button>
      <div class="prog-track my-2"><div id="setBar" class="prog-fill-eco"></div></div>
      ${W.emul ? hint('⚠️ Terjadi emulsi sabun (saponifikasi)! Pengendapan melambat 3× lipat dan menurunkan rendemen.', 'bad') : ''}
    `) : ''}

    ${ph === 'drain' ? `
      <div class="grid grid-cols-3 gap-2 my-3">
        <button class="btn-danger text-xs py-2.5" data-act="kran" data-v="0">⛔ Tutup</button>
        <button class="btn-gold text-xs py-2.5" data-act="kran" data-v="1">💧 Pelan</button>
        <button class="btn-eco text-xs py-2.5" data-act="kran" data-v="2">🚰 Deras</button>
      </div>
      <div class="bg-slate-100 p-2.5 rounded-xl text-xs flex justify-between font-mono mb-3">
        <span>Air cucian tertampung:</span>
        <b id="catchTxt">0,0 mL</b>
      </div>
      <button class="btn-outline w-full py-2.5" data-act="wDrained">✔ Selesai Membuang Air Cucian</button>
    ` : ''}

    ${ph === 'test' || ph === 'done' ? `
      <div class="flex items-center gap-3 my-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
        <svg viewBox="0 0 120 50" class="w-32 shrink-0">
          <rect x="4" y="6" width="112" height="38" rx="8" fill="${phColor(W.pH ?? 7)}" stroke="#475569" stroke-width="1.5"/>
          <text x="60" y="30" text-anchor="middle" font-size="14" font-weight="800" fill="#fff" style="paint-order:stroke" stroke="#0007" stroke-width="2">pH ${W.pH === null ? '?' : fmt(W.pH)}</text>
        </svg>
        <div class="flex-1">
          ${W.pH === null ? '<button class="btn-eco w-full text-xs" data-act="wTest">🧪 Celup Kertas Indikator pH</button>' : '<p class="text-xs font-bold text-slate-700">Hasil Uji Kertas Lakmus/Universal</p>'}
        </div>
      </div>
      ${W.pH !== null && W.pH > 7.1 ? `
        ${hint('Air cucian masih bersifat basa (mengandung residu katalis KOH & sabun). Lakukan siklus pencucian ulang!', 'warn')}
        <button class="btn-gold w-full py-2.5" data-act="wAgain">🔁 Lakukan Pencucian Berikutnya</button>
      ` : ''}
      ${W.pH !== null && W.pH <= 7.1 ? `
        ${hint(`pH air cucian telah netral (7,0)! Total ${G.washes} siklus cuci → Skor pencucian: <b>${G.sc.cuci}/${MAXSC.cuci}</b>.`, 'good')}
        <button class="btn-eco w-full py-3 mt-2" data-act="toDry">Lanjut ke Misi 8: Pengeringan Vakum →</button>
      ` : ''}
    ` : ''}
  `);

  const t = $('#wTemp');
  if (t) t.oninput = () => { W.temp = +t.value; $('#wTempV').textContent = W.temp + ' °C'; };
}

function phColor(p) {
  const h = p <= 7 ? ((p - 1) / 6) * 120 : 120 + ((p - 7) / 6) * 160;
  return `hsl(${clamp(h, 0, 290)}, 72%, 44%)`;
}

ACT.wPour = () => {
  const W = S.wash, F = S.F;
  const washVol = Math.round(0.3 * G.volBatch);
  if (Math.abs(W.temp - 50) > 3) {
    G.washPen += 1;
    toast(`Suhu air ${W.temp} °C! Gunakan air hangat 50 ± 3 °C. (−1 poin)`, 'bad');
    updateWashScore();
    return;
  }
  F.lower = '#bae6fd'; F.upper = '#fbbf24'; F.settled = 1; F.mixC = '#fde68a';
  F.lowerInit = washVol; F.fast = Math.max(6, washVol / 6.5); F.slow = F.fast / 4;
  F.lost = 0; F.need = 30; S.catchLo = 0; S.catchUp = 0;
  tween(0, washVol, 1000, v => { F.Vl = v; }, () => { W.ph = 'mix'; renderPanel(); });
  $('#panel .btn-eco').disabled = true;
};

ACT.wGentle = () => {
  const W = S.wash, F = S.F;
  swirlFX();
  setTimeout(() => {
    F.settled = 0; F.mixC = '#fde68a'; F.need = 30; W.emul = false; W.ph = 'settle'; renderPanel();
  }, 1300);
  $('#panel .btn-eco').disabled = true;
};

ACT.wShake = () => {
  const W = S.wash, F = S.F;
  swirlFX();
  G.washPen += 2; G.loss += 0.005;
  updateWashScore();
  setTimeout(() => {
    F.settled = 0; F.mixC = '#fef3c7'; F.need = 90; W.emul = true; W.clean = false; W.ph = 'settle';
    toast('Pengocokan kuat memicu emulsi sabun! (−2 poin)', 'bad');
    renderPanel();
  }, 1300);
};

function swirlFX() {
  const f = $('.slot[data-slot="funnel"] .art');
  if (f) { f.classList.add('swirl'); setTimeout(() => f.classList.remove('swirl'), 1300); }
}

ACT.settle2 = () => { S.settling = true; S.sepT = 0; $('#panel .btn-gold').disabled = true; };

ACT.wDrained = () => {
  const W = S.wash, F = S.F; F.open = 0;
  if (F.Vl > 12 * (G.volBatch / 500)) {
    toast('Lapisan air cucian masih banyak di dalam corong! 🔄', 'bad');
    return;
  }
  if (F.Vl > 6 || F.lost > 2) W.clean = false;
  if (F.lost > 0) G.loss += F.lost / (F.Vb + F.lost);
  G.ops++; G.washes++; W.ph = 'test'; W.pH = null; W.dirty = !W.clean;
  F.Vl = 0; S.catchLo = 0; S.catchUp = 0;
  renderPanel();
};

ACT.wTest = () => {
  const W = S.wash;
  const base = PHSEQ[Math.min(W.idx, PHSEQ.length - 1)];
  W.pH = W.dirty ? Math.max(base + 0.8, 7.8) : base;
  W.idx++;
  if (W.pH <= 7.1) updateWashScore();
  renderPanel();
};

ACT.wAgain = () => {
  const W = S.wash;
  W.ph = 'heat'; W.temp = 25; W.clean = true; W.emul = false; W.pH = null; S.F.settled = 1;
  renderPanel();
};

function updateWashScore() {
  G.sc.cuci = Math.max(2, MAXSC.cuci - G.washPen - Math.max(0, G.washes - 3));
  updateScore();
}
ACT.toDry = () => { updateWashScore(); go(ST.DRY); };

/* ============ STAGE 7: PENGERINGAN VAKUM (VACUUM DRYING) ============ */
function panelDry() {
  const D = S.dry, flags = [S.vol > 0, S.vacuum, S.heater && S.setpoint >= 50, D.done];
  const cur = flags.indexOf(false) < 0 ? 4 : flags.indexOf(false);
  const steps = [
    'Pindahkan biodiesel basah (keruh mengandung mikro-air) ke labu',
    'Nyalakan pompa vakum untuk menurunkan tekanan sistem',
    'Atur pemanas hotplate pada kisaran 50–100 °C',
    'Dehidrasi vakum selama 30 menit hingga biodiesel jernih keemasan'
  ];

  P(`
    <span class="text-xs font-mono font-bold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-lg">MISI 08 · DEHIDRASI VAKUM</span>
    <h2 class="text-lg font-extrabold text-eco-900 mt-2 mb-1">Pengeringan Vakum (Vacuum Drying)</h2>
    ${stepList(steps, cur)}

    <div class="flex flex-wrap gap-2 my-3">
      ${!flags[0] ? '<button class="btn-gold w-full" data-act="dryPour">↩️ Masukkan Biodiesel Basah ke Labu</button>' : ''}
      <button class="btn-outline flex-1 text-xs ${S.vacuum ? 'active-on' : ''}" data-act="togVac" ${D.done ? 'disabled' : ''}>🌀 Pompa Vakum: ${S.vacuum ? 'ON' : 'OFF'}</button>
      <button class="btn-outline flex-1 text-xs ${S.stirrer ? 'active-on' : ''}" data-act="togStir2" ${D.done ? 'disabled' : ''}>Stirrer: ${S.stirrer ? 'ON' : 'OFF'}</button>
    </div>

    ${dialHTML(D.done)}

    <div class="prog-track mt-3 mb-1"><div id="dryBar" class="prog-fill-gold"></div></div>
    <div id="dryTxt" class="text-xs text-slate-600 font-medium">Menunggu sistem vakum &amp; pemanas aktif...</div>

    ${hint('Tekanan vakum menurunkan titik didih air sehingga uap air terevakuasi cepat tanpa merusak rantai ester. Hindari suhu &gt; 105 °C agar tidak terjadi oksidasi/bumping (−3 poin).', 'warn')}

    ${D.done ? `
      ${hint(`Biodiesel murni telah <b>jernih keemasan</b> dan memenuhi standar kadar air! Skor pengeringan: <b>${G.sc.vakum}/${MAXSC.vakum}</b>.`, 'good')}
      <button class="btn-eco w-full py-3 mt-2" data-act="toQuiz">Lanjut ke Misi 9: Game Evaluasi 🎮 →</button>
    ` : ''}
  `);
}

ACT.dryPour = () => {
  const F = S.F, v = F.Vb;
  tween(0, 1, 1100, p => { S.vol = v * p; F.Vb = v * (1 - p); }, () => {
    F.Vb = 0; S.liqColor = '#fde047'; S.cloud = 0.72; S.stirrer = false; renderPanel();
  });
  $('#panel .btn-gold').disabled = true;
};
ACT.togVac = () => { S.vacuum = !S.vacuum; renderPanel(); };
ACT.togStir2 = () => { S.stirrer = !S.stirrer; renderPanel(); };

function finishDry() {
  const D = S.dry; D.done = true; S.cloud = 0; S.liqColor = '#fbbf24'; G.ops++;
  if (S.setpoint > 105) G.dryPen = 3;
  G.sc.vakum = Math.max(2, MAXSC.vakum - G.dryPen);
  G.vol = S.vol;
  updateScore();
  toast('Dehidrasi tuntas! Biodiesel jernih keemasan ✨', 'good');
  renderPanel();
}
ACT.toQuiz = () => { S.vacShow = false; S.vacuum = false; S.heater = false; S.setpoint = 0; go(ST.QUIZ); };

/* ============ STAGE 8: GAME EVALUASI — "REACTOR RUSH" ============ */
/* 3 ronde: Kilat Konsep (pilihan ganda + timer) → Susun SOP (urutkan langkah) → Fakta atau Hoaks.
   Ada nyawa, combo, bonus kecepatan & power-up. Skor resmi (maks 10) = jawaban benar / total item. */
const QZ_MC = [
  {
    q: 'Apa peran utama Kalium Hidroksida (KOH) dalam reaksi transesterifikasi pembuatan biodiesel?',
    o: ['Katalis basa homogen yang mempercepat laju pembentukan metil ester', 'Reaktan utama penyumbang gugus alkil', 'Zat pengemulsi untuk mengikat air', 'Pelarut polar pada tahap pencucian akhir'],
    a: 0,
    e: 'KOH berfungsi sebagai katalis basa yang menurunkan energi aktivasi reaksi antara trigliserida (minyak) dan metanol.'
  },
  {
    q: 'Mengapa metode transesterifikasi dua tahap (80% + 20% metoksida) mampu menghasilkan rendemen > 98%?',
    o: ['Karena metanol akan meledak jika dicampur sekaligus 100%', 'Reaksi bersifat reversibel; pembuangan gliserol setelah tahap 1 menggeser kesetimbangan ke arah produk biodiesel', 'Untuk menghemat penggunaan air pendingin kondensor', 'Agar titik nyala biodiesel turun di bawah suhu ruang'],
    a: 1,
    e: 'Sesuai asas Le Chatelier, membuang produk samping (gliserol) di antara tahap 1 dan 2 menggeser kesetimbangan ke kanan sehingga sisa trigliserida bereaksi tuntas.'
  },
  {
    q: 'Apa fungsi aliran air dingin yang disirkulasikan melewati jaket kondensor refluks?',
    o: ['Mengencerkan konsentrasi katalis KOH di dalam labu', 'Mengembunkan uap metanol (titik didih 64,7 °C) agar kembali cair ke labu reaksi', 'Mendinginkan pelat pemanas hotplate', 'Membilas sisa gliserol di dinding labu'],
    a: 1,
    e: 'Metanol mudah menguap pada suhu reaksi 60 °C. Kondensor refluks mencegah hilangnya metanol dan menjaga keselamatan kerja dari uap toksik.'
  },
  {
    q: 'Jika minyak jelantah memiliki angka asam bebas (FFA) rendah (< 3 mg KOH/g), perlakuan awal yang tepat adalah...',
    o: ['Wajib melalui esterifikasi asam sulfat (H₂SO₄) selama 2 jam', 'Langsung diproses ke transesterifikasi basa tanpa esterifikasi', 'Harus ditambahkan air 50% sebelum dipanaskan', 'Tidak dapat dikonversi menjadi biodiesel'],
    a: 1,
    e: 'FFA rendah meminimalkan risiko penyabunan (saponifikasi), sehingga minyak langsung masuk ke transesterifikasi basa.'
  },
  {
    q: 'Mengapa pencucian biodiesel memakai air hangat (±50 °C) dan digoyangkan perlahan, bukan dikocok kuat?',
    o: ['Pengocokan kuat membentuk emulsi sabun yang sulit dipisahkan dari biodiesel', 'Air hangat akan menguapkan biodiesel bila digoyangkan', 'Goyangan perlahan menambah kadar gliserol', 'Agar pH air cucian naik di atas 10'],
    a: 0,
    e: 'Sisa katalis dan sabun bertindak sebagai emulsifier. Goyangan lembut menjaga kedua fasa tetap terpisah sehingga air cucian mudah dibuang.'
  },
  {
    q: 'Pencucian biodiesel dianggap tuntas ketika...',
    o: ['Air cucian berwarna keruh pekat', 'pH air cucian mendekati netral (pH 7)', 'Volume air cucian sama dengan volume biodiesel', 'Suhu air cucian turun ke 25 °C'],
    a: 1,
    e: 'Air cucian yang masih basa menandakan sisa KOH dan sabun belum terbuang. pH ≈ 7 menunjukkan biodiesel sudah bersih.'
  }
];

/* Urutan benar langkah SOP (indeks array = urutan yang benar) */
const QZ_SOP = [
  '🧮 Hitung & racik metoksida (pakai APD K3)',
  '🔥 Reaksi Tahap 1: minyak + 80% metoksida pada 60 °C',
  '⚗️ Pisahkan gliserol di corong pisah',
  '🔁 Reaksi Tahap 2: biodiesel + 20% metoksida',
  '💧 Cuci air hangat 50 °C hingga pH 7',
  '🌀 Keringkan dengan pompa vakum'
];

const QZ_TF = [
  { s: 'Metoksida dibagi dua: 80% dipakai pada tahap 1 dan 20% pada tahap 2.', a: true, e: 'Benar. Pembagian 80% : 20% adalah inti metode dua tahap pada simulasi ini.' },
  { s: 'Gliserol berada di lapisan ATAS corong pisah karena lebih ringan dari biodiesel.', a: false, e: 'Hoaks! Gliserol lebih rapat (±1,26 g/mL) sehingga mengendap di lapisan bawah dan dibuang lewat kran.' },
  { s: 'Suhu reaksi dijaga ±60 °C, sedikit di bawah titik didih metanol (64,7 °C).', a: true, e: 'Fakta. Suhu 58–62 °C mempercepat reaksi tanpa membuat metanol mendidih berlebihan.' },
  { s: 'Mengocok kuat saat pencucian mempercepat pemurnian tanpa risiko apa pun.', a: false, e: 'Hoaks! Kocokan kuat memicu emulsi sabun sehingga biodiesel sulit dipisahkan dan rendemen turun.' },
  { s: 'Pengeringan vakum membuang sisa air dan metanol sehingga biodiesel menjadi jernih.', a: true, e: 'Fakta. Tekanan rendah menurunkan titik didih sehingga air dan sisa metanol cepat menguap.' },
  { s: 'Kondensor refluks boleh dimatikan saat reaksi karena metanol tidak menguap pada 60 °C.', a: false, e: 'Hoaks! Metanol mudah menguap pada 60 °C. Tanpa kondensor, reaktan hilang dan uap toksik menyebar.' }
];

const QZ_TOTAL = QZ_MC.length + QZ_SOP.length + QZ_TF.length;
const QZ_ROUND = {
  1: { ico: '⚡', name: 'Kilat Konsep', time: 20, n: QZ_MC.length, desc: 'Jawab pilihan ganda secepat mungkin. Makin cepat, makin besar bonus XP!' },
  2: { ico: '🔧', name: 'Susun SOP', time: 0, n: QZ_SOP.length, desc: 'Ketuk langkah praktikum sesuai urutan yang benar, dari awal sampai akhir.' },
  3: { ico: '🕵️', name: 'Fakta atau Hoaks', time: 10, n: QZ_TF.length, desc: 'Tentukan apakah pernyataan itu FAKTA atau HOAKS sebelum waktu habis.' }
};

let qzTimer = null;
function qzStopTimer() { if (qzTimer) { clearInterval(qzTimer); qzTimer = null; } }

function quizNew(best, tries) {
  return {
    v: 2, round: 1, i: 0, phase: 'intro',
    lives: 3, xp: 0, ok: 0, streak: 0, maxStreak: 0,
    qs: shuffle(QZ_MC.map((_, i) => i)),
    tf: shuffle(QZ_TF.map((_, i) => i)),
    order: [], hide: [], ans: null,
    pu: { fifty: 1, time: 1 },
    tl: 0, tmax: 0,
    sopOrder: [], sopDone: [], sopMiss: false,
    last: null, best: best || 0, tries: tries || 0
  };
}

function qzSetup() {
  const Q = G.quiz;
  Q.ans = null; Q.hide = []; Q.last = null;
  if (Q.round === 1) {
    Q.order = shuffle(QZ_MC[Q.qs[Q.i]].o.map((_, i) => i));
    Q.tmax = Q.tl = QZ_ROUND[1].time;
  } else if (Q.round === 3) {
    Q.tmax = Q.tl = QZ_ROUND[3].time;
  } else {
    let o;
    do { o = shuffle(QZ_SOP.map((_, i) => i)); } while (o.every((v, i) => v === i));
    Q.sopOrder = o; Q.sopDone = []; Q.sopMiss = false;
  }
}

function qzFinish() {
  const Q = G.quiz;
  const sc = Math.round((Q.ok / QZ_TOTAL) * MAXSC.kuis);
  Q.best = Math.max(Q.best, sc);
  G.sc.kuis = Q.best;
  updateScore();
}

function qzStartTimer() {
  qzStopTimer();
  const Q = G.quiz;
  qzTimer = setInterval(() => {
    if (!G || G.stage !== ST.QUIZ || Q.phase !== 'play') { qzStopTimer(); return; }
    Q.tl = Math.max(0, Q.tl - 0.1);
    const bar = $('#qzBar'), tx = $('#qzTime');
    if (bar) {
      bar.style.width = (Q.tl / Q.tmax * 100) + '%';
      bar.style.background = Q.tl <= 5 ? 'linear-gradient(90deg,#ef4444,#f97316)' : '';
    }
    if (tx) { tx.textContent = Math.ceil(Q.tl) + ' dtk'; tx.className = 'font-mono font-bold text-xs ' + (Q.tl <= 5 ? 'text-red-600' : 'text-slate-600'); }
    if (Q.tl <= 0) { qzStopTimer(); Q.ans = -1; qzJudge(false); }
  }, 100);
}

function qzJudge(good) {
  const Q = G.quiz;
  qzStopTimer();
  if (good) {
    const bonus = Math.round((Q.tl / Q.tmax) * 50);
    const mult = 1 + Math.min(Q.streak, 5) * 0.2;
    const pts = Math.round((100 + bonus) * mult);
    Q.xp += pts; Q.ok++; Q.streak++;
    Q.maxStreak = Math.max(Q.maxStreak, Q.streak);
    Q.last = { good: true, pts, bonus, mult };
    toast('+' + pts + ' XP' + (Q.streak >= 3 ? ' · 🔥 Combo x' + Q.streak : ''), 'good');
  } else {
    Q.lives--; Q.streak = 0;
    Q.last = { good: false, pts: 0 };
    toast(Q.ans === -1 ? '⏰ Waktu habis! −1 nyawa' : '💔 Salah! −1 nyawa', 'bad');
  }
  Q.phase = 'fb';
  panelQuiz();
}

const qzHud = Q => `
  <div class="flex items-center justify-between gap-2 mb-3 px-3 py-2 rounded-2xl bg-eco-900 text-white">
    <div class="text-base tracking-wider" title="Nyawa">${'❤️'.repeat(Q.lives)}${'🖤'.repeat(3 - Q.lives)}</div>
    <div class="font-mono text-xs font-bold text-amber-300">⭐ ${Q.xp} XP</div>
    <div class="font-mono text-xs font-bold ${Q.streak >= 2 ? 'text-orange-300' : 'text-slate-400'}">🔥 x${Q.streak}${Q.streak >= 2 ? ' COMBO' : ''}</div>
  </div>`;

const qzBadge = Q => `
  <div class="flex items-center justify-between mb-2 gap-2">
    <span class="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-lg">MISI 09 · RONDE ${Q.round}/3 ${QZ_ROUND[Q.round].ico} ${QZ_ROUND[Q.round].name.toUpperCase()}</span>
    <span class="text-xs font-mono font-bold text-slate-500">${Math.min(Q.i + 1, QZ_ROUND[Q.round].n)} / ${QZ_ROUND[Q.round].n}</span>
  </div>`;

const qzTimerBar = Q => `
  <div class="flex items-center gap-2 my-2">
    <div class="prog-track flex-1"><div id="qzBar" class="prog-fill-gold" style="width:${Q.tl / Q.tmax * 100}%;${Q.tl <= 5 ? 'background:linear-gradient(90deg,#ef4444,#f97316)' : ''}"></div></div>
    <span id="qzTime" class="font-mono font-bold text-xs text-slate-600">${Math.ceil(Q.tl)} dtk</span>
  </div>`;

const qzPowerups = (Q, withFifty) => `
  <div class="flex gap-2 mt-2">
    ${withFifty ? `<button class="btn-outline btn-sm flex-1" data-act="qzFifty" ${Q.pu.fifty <= 0 || Q.hide.length ? 'disabled' : ''}>✂️ 50:50 (${Q.pu.fifty})</button>` : ''}
    <button class="btn-outline btn-sm flex-1" data-act="qzTime" ${Q.pu.time <= 0 ? 'disabled' : ''}>⏱ +8 detik (${Q.pu.time})</button>
  </div>`;

function qzFeedback(Q, correctMsg, wrongMsg, explain) {
  const L = Q.last || {};
  const head = L.good
    ? `✅ <b>${correctMsg}</b> <span class="font-mono">+${L.pts} XP</span>${L.bonus ? ` <span class="text-[11px]">(bonus cepat +${L.bonus}${L.mult > 1 ? `, combo ×${fmt(L.mult)}` : ''})</span>` : ''} `
    : `${Q.ans === -1 ? '⏰' : '❌'} <b>${Q.ans === -1 ? 'Waktu habis.' : wrongMsg}</b> `;
  const lastQ = Q.lives <= 0;
  return `
    ${hint(head + explain, L.good ? 'good' : 'bad')}
    <button class="btn-eco w-full py-2.5 mt-2" data-act="qzNext">${lastQ ? '💀 Lihat Hasil' : 'Lanjut →'}</button>`;
}

function panelQuiz() {
  qzStopTimer();
  if (!G.quiz || G.quiz.v !== 2) G.quiz = quizNew();
  const Q = G.quiz;
  const R = QZ_ROUND[Q.round] || QZ_ROUND[3];

  /* ---- INTRO RONDE ---- */
  if (Q.phase === 'intro') {
    P(`
      <span class="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-lg">MISI 09 · GAME EVALUASI</span>
      <h2 class="text-xl font-extrabold text-eco-900 mt-2 mb-1">🎮 Reactor Rush${Q.tries ? ` <span class="text-xs font-mono text-slate-500">(percobaan ${Q.tries + 1})</span>` : ''}</h2>
      ${qzHud(Q)}
      <div class="p-4 rounded-2xl border-2 border-amber-300 bg-amber-50 text-center">
        <div class="text-4xl mb-1">${R.ico}</div>
        <div class="text-xs font-mono font-bold text-amber-700">RONDE ${Q.round} DARI 3</div>
        <h3 class="text-lg font-extrabold text-eco-900">${R.name}</h3>
        <p class="text-xs text-slate-700 mt-1 leading-relaxed">${R.desc}</p>
      </div>
      <ul class="text-xs text-slate-600 space-y-1 my-3 list-disc pl-5">
        <li>Kamu punya <b>3 nyawa</b>. Jawaban salah atau waktu habis = −1 nyawa.</li>
        <li><b>Combo</b> beruntun melipatgandakan XP, <b>bonus kecepatan</b> hingga +50.</li>
        <li>Power-up sekali pakai: <b>✂️ 50:50</b> &amp; <b>⏱ +8 detik</b>.</li>
      </ul>
      <button class="btn-gold w-full py-3" data-act="qzStart">▶ Mulai Ronde ${Q.round}</button>
    `);
    return;
  }

  /* ---- GAME OVER ---- */
  if (Q.phase === 'over') {
    P(`
      <span class="text-[11px] font-mono font-bold text-red-700 bg-red-100 px-2.5 py-1 rounded-lg">MISI 09 · GAME OVER</span>
      <div class="text-center my-3">
        <div class="text-5xl">💥</div>
        <h2 class="text-xl font-extrabold text-eco-900 mt-1">Reaktor Overload!</h2>
        <p class="text-xs text-slate-600 mt-1">Nyawamu habis di Ronde ${Q.round} (${QZ_ROUND[Q.round].name}).</p>
      </div>
      ${qzHud(Q)}
      ${hint(`Benar <b>${Q.ok} dari ${QZ_TOTAL}</b> item · Combo terbaik <b>x${Q.maxStreak}</b> · Skor evaluasi terbaikmu: <b>${G.sc.kuis}/${MAXSC.kuis} poin</b>.`, 'warn')}
      <div class="grid grid-cols-1 gap-2 mt-3">
        <button class="btn-gold w-full py-3" data-act="qzRetry">🔁 Main Lagi (skor terbaik dipakai)</button>
        <button class="btn-outline w-full py-2.5" data-act="toEnd">🏅 Lanjut ke Sertifikat</button>
      </div>
    `);
    return;
  }

  /* ---- MENANG / SELESAI ---- */
  if (Q.phase === 'win') {
    const rank = Q.ok >= 16 ? ['🏆', 'Master Reaktor'] : Q.ok >= 12 ? ['🥇', 'Insinyur Biofuel'] : Q.ok >= 8 ? ['🥈', 'Teknisi Handal'] : ['🥉', 'Calon Teknisi'];
    P(`
      <span class="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-lg">MISI 09 · LEVEL CLEAR!</span>
      <div class="text-center my-3">
        <div class="text-5xl">${rank[0]}</div>
        <h2 class="text-xl font-extrabold text-eco-900 mt-1">${rank[1]}</h2>
        <div class="text-2xl tracking-widest mt-1">${'⭐'.repeat(Q.lives)}${'☆'.repeat(3 - Q.lives)}</div>
      </div>
      ${qzHud(Q)}
      <div class="grid grid-cols-3 gap-2 text-center my-3">
        <div class="p-2 rounded-xl bg-emerald-50 border border-emerald-200"><div class="font-mono font-extrabold text-emerald-700">${Q.ok}/${QZ_TOTAL}</div><div class="text-[10px] text-slate-600">Benar</div></div>
        <div class="p-2 rounded-xl bg-amber-50 border border-amber-200"><div class="font-mono font-extrabold text-amber-700">x${Q.maxStreak}</div><div class="text-[10px] text-slate-600">Combo Maks</div></div>
        <div class="p-2 rounded-xl bg-sky-50 border border-sky-200"><div class="font-mono font-extrabold text-sky-700">${G.sc.kuis}/${MAXSC.kuis}</div><div class="text-[10px] text-slate-600">Skor Evaluasi</div></div>
      </div>
      <p class="text-xs text-slate-600 mb-3">Seluruh rangkaian praktikum dan game evaluasi telah selesai. Terbitkan Sertifikat &amp; Laporan Praktikummu!</p>
      <div class="grid grid-cols-1 gap-2">
        <button class="btn-gold w-full py-3" data-act="toEnd">🏅 Terbitkan Sertifikat &amp; Laporan Hasil</button>
        ${Q.ok < QZ_TOTAL ? '<button class="btn-outline w-full py-2.5" data-act="qzRetry">🔁 Main Lagi untuk Skor Lebih Tinggi</button>' : ''}
      </div>
    `);
    return;
  }

  /* ---- RONDE 1: KILAT KONSEP ---- */
  if (Q.round === 1) {
    const it = QZ_MC[Q.qs[Q.i]];
    const fb = Q.phase === 'fb';
    P(`
      ${qzBadge(Q)}
      ${qzHud(Q)}
      ${fb ? '' : qzTimerBar(Q)}
      <h2 class="text-base font-extrabold text-eco-900 leading-snug my-2">${it.q}</h2>
      <div class="space-y-2 my-3">
        ${Q.order.map(i => {
          if (!fb && Q.hide.includes(i)) return `<div class="w-full p-3 rounded-xl border-2 border-dashed border-slate-200 text-xs text-slate-300 text-center">— dihapus 50:50 —</div>`;
          let cls = 'border-slate-200 bg-white hover:border-emerald-500 hover:-translate-y-0.5 text-slate-800';
          if (fb) {
            if (i === it.a) cls = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold';
            else if (i === Q.ans) cls = 'border-red-500 bg-red-50 text-red-900';
            else cls = 'border-slate-200 bg-slate-50 text-slate-400';
          }
          return `<button class="w-full text-left p-3 rounded-xl border-2 text-xs leading-relaxed transition cursor-pointer ${cls}" data-act="qzAns" data-i="${i}" ${fb ? 'disabled' : ''}>${it.o[i]}</button>`;
        }).join('')}
      </div>
      ${fb ? qzFeedback(Q, 'Tepat!', 'Kurang tepat.', it.e) : qzPowerups(Q, true)}
    `);
    if (!fb) qzStartTimer();
    return;
  }

  /* ---- RONDE 2: SUSUN SOP ---- */
  if (Q.round === 2) {
    const fb = Q.phase === 'fb';
    P(`
      ${qzBadge({ ...Q, i: Q.sopDone.length })}
      ${qzHud(Q)}
      <p class="text-xs text-slate-600 mb-2">Ketuk langkah yang harus dilakukan <b>${fb ? 'berikutnya' : 'paling pertama'}</b>${Q.sopDone.length && !fb ? ` — sekarang langkah ke-<b>${Q.sopDone.length + 1}</b>` : ''}.</p>
      <ol class="mission-steps">
        ${Q.sopDone.map(i => `<li class="done">${QZ_SOP[i]}</li>`).join('')}
      </ol>
      ${fb ? '' : `<div class="space-y-2 my-3">
        ${Q.sopOrder.filter(i => !Q.sopDone.includes(i)).map(i => `<button class="w-full text-left p-3 rounded-xl border-2 border-slate-200 bg-white hover:border-amber-400 hover:-translate-y-0.5 text-xs font-semibold text-slate-800 transition cursor-pointer" data-act="qzSop" data-i="${i}">${QZ_SOP[i]}</button>`).join('')}
      </div>`}
      ${fb ? `${hint('✅ <b>Urutan SOP lengkap!</b> Langkah tanpa salah tap memberi poin penuh. Sebentar lagi ronde terakhir.', 'good')}
        <button class="btn-eco w-full py-2.5 mt-2" data-act="qzNext">Lanjut ke Ronde 3 →</button>` : ''}
    `);
    return;
  }

  /* ---- RONDE 3: FAKTA ATAU HOAKS ---- */
  const it = QZ_TF[Q.tf[Q.i]];
  const fb = Q.phase === 'fb';
  P(`
    ${qzBadge(Q)}
    ${qzHud(Q)}
    ${fb ? '' : qzTimerBar(Q)}
    <div class="my-3 p-4 rounded-2xl border-2 ${fb ? (it.a ? 'border-emerald-500 bg-emerald-50' : 'border-red-400 bg-red-50') : 'border-slate-200 bg-slate-50'} text-sm font-bold text-eco-900 leading-snug text-center">
      “${it.s}”
    </div>
    ${fb ? qzFeedback(Q, it.a ? 'Itu FAKTA!' : 'Itu HOAKS!', it.a ? 'Ternyata itu FAKTA.' : 'Ternyata itu HOAKS.', it.e) : `
      <div class="grid grid-cols-2 gap-3">
        <button class="btn-eco py-4 text-base" data-act="qzTF" data-v="1">✅ FAKTA</button>
        <button class="btn-danger py-4 text-base justify-center" data-act="qzTF" data-v="0">🚫 HOAKS</button>
      </div>
      ${qzPowerups(Q, false)}`}
  `);
  if (!fb) qzStartTimer();
}

ACT.qzStart = () => { const Q = G.quiz; qzSetup(); Q.phase = 'play'; panelQuiz(); };

ACT.qzAns = b => {
  const Q = G.quiz;
  if (Q.phase !== 'play') return;
  Q.ans = +b.dataset.i;
  qzJudge(Q.ans === QZ_MC[Q.qs[Q.i]].a);
};

ACT.qzTF = b => {
  const Q = G.quiz;
  if (Q.phase !== 'play') return;
  const say = b.dataset.v === '1';
  Q.ans = say ? 1 : 0;
  qzJudge(say === QZ_TF[Q.tf[Q.i]].a);
};

ACT.qzSop = b => {
  const Q = G.quiz;
  if (Q.phase !== 'play') return;
  const i = +b.dataset.i;
  if (i === Q.sopDone.length) {
    Q.sopDone.push(i);
    if (!Q.sopMiss) {
      const pts = Math.round(100 * (1 + Math.min(Q.streak, 5) * 0.2));
      Q.xp += pts; Q.ok++; Q.streak++;
      Q.maxStreak = Math.max(Q.maxStreak, Q.streak);
      toast('+' + pts + ' XP' + (Q.streak >= 3 ? ' · 🔥 Combo x' + Q.streak : ''), 'good');
    } else {
      toast('Langkah benar (tanpa poin karena sempat salah)', '');
    }
    Q.sopMiss = false;
    if (Q.sopDone.length >= QZ_SOP.length) Q.phase = 'fb';
  } else {
    Q.lives--; Q.streak = 0; Q.sopMiss = true;
    toast('💔 Urutan salah! −1 nyawa', 'bad');
    if (Q.lives <= 0) { Q.phase = 'over'; qzFinish(); }
  }
  panelQuiz();
};

ACT.qzFifty = () => {
  const Q = G.quiz;
  if (Q.phase !== 'play' || Q.round !== 1 || Q.pu.fifty <= 0 || Q.hide.length) return;
  const wrong = shuffle(Q.order.filter(i => i !== QZ_MC[Q.qs[Q.i]].a));
  Q.hide = wrong.slice(0, 2);
  Q.pu.fifty--;
  panelQuiz();
};

ACT.qzTime = () => {
  const Q = G.quiz;
  if (Q.phase !== 'play' || Q.pu.time <= 0) return;
  Q.tl += 8; Q.tmax = Math.max(Q.tmax, Q.tl);
  Q.pu.time--;
  toast('⏱ +8 detik!', 'good');
  panelQuiz();
};

ACT.qzNext = () => {
  const Q = G.quiz;
  if (Q.lives <= 0) { Q.phase = 'over'; qzFinish(); panelQuiz(); return; }
  Q.i++;
  if (Q.round === 2 || Q.i >= QZ_ROUND[Q.round].n) {
    Q.round++; Q.i = 0;
    if (Q.round > 3) { Q.phase = 'win'; qzFinish(); }
    else Q.phase = 'intro';
  } else {
    qzSetup(); Q.phase = 'play';
  }
  panelQuiz();
};

ACT.qzRetry = () => { const Q = G.quiz; G.quiz = quizNew(Q.best, Q.tries + 1); panelQuiz(); };
ACT.toEnd = () => { qzStopTimer(); go(ST.END); };

/* ============ SIMULASI FISIKA TERMAL & ANIMASI REAL-TIME ============ */
let lastWarn = 0;
function physics(dtMin, dt, now) {
  const R = S.rx;
  const loaded = S.vol > 0;
  let target = AMB, k = 0.03;
  if (S.heater) {
    if (loaded) { target = S.setpoint + S.bias; k = 0.45; }
    else { target = AMB + (S.setpoint - AMB) * 0.2; k = 0.2; }
  }
  S.T += (target - S.T) * (1 - Math.exp(-k * dtMin));
  if (!R.on) S.bias *= Math.exp(-0.5 * dtMin);

  if (R.on) {
    R.t += dtMin;
    const noiseScale = G.mode === 'challenge' ? 1.0 : 0.65;
    S.bias = clamp(S.bias + (Math.random() - 0.5) * noiseScale * Math.sqrt(dtMin) - S.bias * 0.02 * dtMin, -4.5, 4.5);

    if (!R.evt && R.t >= R.evtAt) {
      R.evt = true;
      const d = (Math.random() < 0.5 ? -1 : 1) * (G.mode === 'challenge' ? 3.8 : 3.2);
      S.bias += d;
      toast(d > 0 ? '⚡ Lonjakan daya listrik! Suhu naik — turunkan setpoint!' : '🌬️ Suhu ruang turun! Naikkan setpoint heater!', 'bad');
    }
    if (G.mode === 'challenge' && !R.evt2 && R.t >= R.evtAt2) {
      R.evt2 = true;
      const d2 = (Math.random() < 0.5 ? -1 : 1) * 3.5;
      S.bias += d2;
      toast(d2 > 0 ? '🔥 Fluktuasi termal kedua! Koreksi suhu segera!' : '❄️ Pendinginan mendadak! Jaga suhu 58–62 °C!', 'bad');
    }

    if (S.T >= 58 && S.T <= 62 && S.pump && S.stirrer) R.win += dtMin;

    if (!S.pump && S.T > 55 && now - lastWarn > 6000) {
      lastWarn = now;
      toast('⚠️ Pompa kondensor mati! Uap metanol toksik lolos — nyalakan pompa!', 'bad');
    }
    if (S.T > 64.7 && now - lastWarn > 6000) {
      lastWarn = now;
      toast('🔥 Suhu melampaui 64,7 °C (titik didih metanol)! Turunkan setpoint!', 'bad');
    }

    const p = clamp(R.t / 60, 0, 1);
    S.liqColor = mix(R.c0, '#fbbf24', p);
    S.cloud = lerp(0.5, 0.28, p);
    if (R.t >= 60) { R.t = 60; finishRx(); }
  }

  if (S.settling) {
    const F = S.F;
    F.settled = Math.min(1, F.settled + dtMin / F.need);
    S.sepT += dtMin;
    if (F.settled >= 1) {
      S.settling = false;
      if (G.stage === ST.WASH) S.wash.ph = 'drain';
      else S.sep.phase = 'ready';
      renderPanel();
    }
  }

  const F = S.F;
  if (F.open && F.settled >= 1 && ((G.stage === ST.WASH && S.wash.ph === 'drain') || ((G.stage === ST.S1 || G.stage === ST.S2) && S.sep.phase === 'ready'))) {
    let d = (F.open === 1 ? F.slow : F.fast) * dt;
    if (F.Vl > 0) {
      const x = Math.min(d, F.Vl);
      F.Vl -= x; S.catchLo += x; d -= x;
    }
    if (d > 0 && F.Vl <= 0.0001 && F.Vb > 0) {
      const x = Math.min(d, F.Vb);
      F.Vb -= x; F.lost += x; S.catchUp += x;
    }
  }

  if (G.stage === ST.DRY && S.vol > 0 && !S.dry.done) {
    const D = S.dry;
    if (S.vacuum && S.T >= 50 && S.setpoint >= 50) {
      D.p = Math.min(1, D.p + dtMin / 30);
      S.cloud = 0.72 * (1 - D.p);
      S.liqColor = mix('#fde047', '#f59e0b', D.p);
      if (D.p >= 1) finishDry();
    } else if (S.heater && S.T >= 60 && !S.vacuum && now - D.warn > 8000) {
      D.warn = now;
      toast('Aktifkan pompa vakum agar uap air dapat terevakuasi 🌀');
    }
  }
}

const g = id => document.getElementById(id);
const mmss = m => {
  const mi = Math.floor(m), s = Math.floor((m - mi) * 60);
  return mi + ':' + String(s).padStart(2, '0');
};

function render() {
  if (!g('bench') || G.stage < ST.ASM) return;
  const F = S.F, Tn = S.T + (S.heater ? Math.sin(performance.now() / 900) * 0.08 : 0);
  const maxFlaskCap = G.volBatch * 1.8;

  const liq = g('liq');
  if (liq) {
    const h = clamp(S.vol / maxFlaskCap, 0, 0.9) * 112;
    [liq, g('liqCloud')].forEach(e => { e.setAttribute('y', 176 - h); e.setAttribute('height', h); });
    liq.setAttribute('fill', S.liqColor);
    g('liqCloud').setAttribute('opacity', S.cloud * 0.55);
    g('stirBar').classList.toggle('stir', S.stirrer);
    g('bubbles').setAttribute('opacity', S.heater && S.vol > 0 ? clamp((Tn - 48) / 10, 0, 1) : 0);
  }

  const hs = g('hpSet');
  if (hs) {
    hs.textContent = S.heater ? Math.round(S.setpoint) + '°C' : 'OFF';
    g('hpLed').setAttribute('fill', S.heater ? '#ef4444' : '#475569');
    g('knobHeat').style.transform = `rotate(${-130 + (S.heater ? S.setpoint : 0) * 1.3}deg)`;
    g('knobStir').style.transform = `rotate(${S.stirrer ? 60 : -60}deg)`;
  }

  const pl = g('pumpLed');
  if (pl) {
    pl.setAttribute('fill', S.pump ? '#34d399' : '#64748b');
    ['hoseF1', 'hoseF2'].forEach(i => {
      const e = g(i);
      e.setAttribute('opacity', S.pump ? 1 : 0);
      e.classList.toggle('flow', S.pump);
    });
    g('jacketWater').setAttribute('opacity', S.pump ? 0.5 : 0);
  }

  g('vapor').setAttribute('opacity', (!S.pump && S.T > 56 && S.vol > 0 && g('hoseF1') && S.rx.on) ? 1 : 0);
  ['vacLine', 'vacBox'].forEach(i => g(i).setAttribute('opacity', S.vacShow ? (S.vacuum || i === 'vacLine' ? 1 : 0.45) : 0));
  g('vacLine').setAttribute('stroke', S.vacuum ? '#10b981' : '#64748b');

  const fu = g('fUp');
  if (fu) {
    const H = 172, y1 = 212, lo = (F.Vl / F.cap) * H, up = (F.Vb / F.cap) * H, s = F.settled;
    g('fLo').setAttribute('y', y1 - lo); g('fLo').setAttribute('height', lo); g('fLo').setAttribute('fill', mix(F.mixC, F.lower, s));
    fu.setAttribute('y', y1 - lo - up); fu.setAttribute('height', up); fu.setAttribute('fill', mix(F.mixC, F.upper, s));
    const fm = g('fMix'); fm.setAttribute('y', y1 - lo - up); fm.setAttribute('height', lo + up); fm.setAttribute('opacity', (1 - s) * 0.3);
    g('stopcock').style.transform = `rotate(${F.open === 0 ? 0 : F.open === 1 ? 45 : 90}deg)`;

    const cT = (S.catchLo + S.catchUp) * (S.catchK == null ? 1 : S.catchK);
    const ch = clamp(cT / (G.volBatch * 0.5), 0, 1) * 54;
    const cf = cT > 0 ? mix(F.lower, F.upper, S.catchUp / Math.max(S.catchLo + S.catchUp, 1e-6)) : F.lower;
    g('catch').setAttribute('y', 317 - ch); g('catch').setAttribute('height', ch); g('catch').setAttribute('fill', cf);

    const st = g('stream'), flowing = F.open && F.settled >= 1 && (F.Vl > 0 || F.Vb > 0);
    st.setAttribute('opacity', flowing ? 1 : 0); st.setAttribute('y2', 317 - ch); st.setAttribute('stroke', F.Vl > 0 ? F.lower : F.upper);
    const ct = g('catchTxt'); if (ct) ct.textContent = fmt(S.catchLo + S.catchUp) + ' mL';
  }

  const vn = g('vacNeedle');
  if (vn) {
    const a = S.vacuum ? -30 + Math.sin(performance.now() / 300) * 3 : -135;
    const r = (a * Math.PI) / 180;
    vn.setAttribute('x2', 542 + 13 * Math.cos(r));
    vn.setAttribute('y2', 220 + 13 * Math.sin(r));
  }

  /* Update Telemetry HUD */
  const R = S.rx, ht = g('hudT'), inW = Tn >= 58 && Tn <= 62;
  let tCol = 'text-emerald-300';
  if (R.on || (R.started && !R.done)) {
    tCol = inW ? 'text-emerald-400' : (Tn > 64.7 || Tn < 55) ? 'text-red-400' : 'text-amber-300';
  }
  ht.innerHTML = `Suhu <b class="${tCol}">${fmt(Tn)} °C</b>`;

  const set = (id, t) => { const e = g(id); if (e) e.innerHTML = t; };
  set('hudPump', `Pompa <b class="${S.pump ? 'text-emerald-400' : 'text-slate-400'}">${S.pump ? 'ON' : 'OFF'}</b>`);
  set('hudStir', `Stirrer <b class="${S.stirrer ? 'text-emerald-400' : 'text-slate-400'}">${S.stirrer ? 'ON' : 'OFF'}</b>`);
  set('hudVac', `Vakum <b class="${S.vacuum ? 'text-emerald-400' : 'text-slate-400'}">${S.vacuum ? 'ON' : 'OFF'}</b>`);

  let tt = '⏱ <b class="text-slate-400">—</b>';
  if (R.on || (R.started && !R.done)) tt = `⏱ Reaksi <b class="text-amber-300">${mmss(R.t)} / 60:00</b>`;
  else if (S.settling) tt = `⏱ Endap <b class="text-emerald-300">${Math.round(F.settled * F.need)} / ${F.need} mnt</b>`;
  else if (G.stage === ST.DRY && S.dry.p > 0 && !S.dry.done) tt = `⏱ Vakum <b class="text-amber-300">${Math.round(S.dry.p * 30)} / 30 mnt</b>`;
  set('hudTime', tt);

  /* Update Panel Progress */
  const rb = g('rxBar');
  if (rb) {
    rb.style.width = (R.t / 60) * 100 + '%';
    const tx = g('rxTxt');
    if (tx) tx.innerHTML = R.started
      ? `Waktu reaksi <b>${mmss(R.t)}</b> / 60:00 · Stabilitas suhu: <b class="text-emerald-700">${Math.round((R.win / Math.max(R.t, 0.01)) * 100)}%</b>`
      : 'Menunggu reaksi dimulai...';
  }
  const ab = g('addBtn');
  if (ab) ab.disabled = !(S.vol > 0 && S.pump && S.stirrer && S.heater && S.T >= 58 && S.setpoint >= 58 && !R.started);
  const sx = g('setTxt'); if (sx) sx.textContent = S.heater ? Math.round(S.setpoint) + ' °C' : 'OFF';
  const sb = g('setBar'); if (sb) sb.style.width = F.settled * 100 + '%';
  const s2 = g('setTxt2'); if (s2) s2.textContent = 'Mengendap... ' + Math.round(F.settled * F.need) + ' / ' + F.need + ' menit';
  const db = g('dryBar');
  if (db) {
    db.style.width = S.dry.p * 100 + '%';
    const dt = g('dryTxt');
    if (dt) dt.textContent = S.dry.done
      ? 'Dehidrasi tuntas & jernih ✔'
      : (S.dry.p > 0 ? `Mengering... ${Math.round(S.dry.p * 30)} / 30 menit (Kejernihan ${Math.round(S.dry.p * 100)}%)` : 'Menunggu pompa vakum ON & suhu ≥ 50 °C.');
  }

  let sig = '';
  if (G.stage === ST.R1 || G.stage === ST.R2) sig = [S.vol > 0, S.pump, S.stirrer, S.heater && S.T >= 58 && S.setpoint >= 58].join();
  if (G.stage === ST.DRY) sig = [S.vol > 0, S.vacuum, S.heater && S.setpoint >= 50].join();
  if (sig !== G.sig) {
    const first = G.sig === undefined || G.sigStage !== G.stage;
    G.sig = sig; G.sigStage = G.stage;
    if (!first && sig) renderPanel();
  }
}

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  if (G && !$('#screenGame').classList.contains('hidden')) {
    physics(dt * SIM.speed, dt, now);
    render();
  }
  requestAnimationFrame(frame);
}

/* ============ SERTIFIKAT, LAPORAN & SPREADSHEET ============ */
const COLS = [
  'Waktu', 'Nama', 'Kelas', 'Sekolah', 'Mode', 'Skor Total (100)', 'Predikat',
  'Rendemen (%)', 'Stoikiometri (20)', 'Rakit (15)', 'Tahap 1 (10)', 'Pisah 1 (8)',
  'Tahap 2 (10)', 'Pisah 2 (8)', 'Cuci (12)', 'Vakum (7)', 'Kuis (10)',
  'Percobaan Hitung', 'Salah Rakit', 'Kali Cuci', 'Durasi (menit)', 'No. Sertifikat'
];

function predikat(t) {
  return t >= 90 ? 'Ahli Riset Biofuel Utama' : t >= 75 ? 'Teknisi Sintesis Terampil' : t >= 60 ? 'Asisten Laboratorium Muda' : 'Peserta Praktikum Lab';
}

function showEnd() {
  G.rend = Math.round(Math.min(99.5, G.conv) * (1 - G.loss - 0.001 * G.ops) * 10) / 10;
  G.dur = Math.max(1, Math.round((Date.now() - G.start) / 60000));
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  if (!G.certNo) G.certNo = 'BFS-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + String(Math.floor(1000 + Math.random() * 9000));
  const tot = total(), s = G.sc, p = G.player;

  G.row = [
    d.toLocaleString('id-ID'), p.name, p.kelas, p.sekolah,
    G.mode === 'challenge' ? 'Tantangan (800mL)' : 'Standar (500mL)',
    tot, predikat(tot), G.rend,
    s.hitung, s.rakit, s.t1, s.p1, s.t2, s.p2, s.cuci, s.vakum, s.kuis,
    G.tries, G.asmErr, G.washes, G.dur, G.certNo
  ];

  if (!G.saved) {
    const all = store.get('biodieselRows', []);
    all.push(G.row);
    store.set('biodieselRows', all);
    G.saved = true;
    sendSheet(G.row, true);
  }

  $('#certPrint').innerHTML = certSVG();
  $('#endInfo').innerHTML = `
    <h2 class="text-xl font-extrabold text-eco-900 mb-3">📊 Analisis Performa Produksi</h2>
    <div class="grid grid-cols-3 gap-2.5 text-center my-3">
      <div class="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
        <span class="block text-2xl font-extrabold text-emerald-700 font-mono">${tot}</span>
        <span class="text-[11px] font-bold text-slate-600">Skor /100</span>
      </div>
      <div class="p-3 rounded-2xl bg-amber-50 border border-amber-200">
        <span class="block text-2xl font-extrabold text-amber-600 font-mono">${fmt(G.rend)}%</span>
        <span class="text-[11px] font-bold text-slate-600">Rendemen</span>
      </div>
      <div class="p-3 rounded-2xl bg-sky-50 border border-sky-200">
        <span class="block text-2xl font-extrabold text-sky-700 font-mono">${G.washes}×</span>
        <span class="text-[11px] font-bold text-slate-600">Siklus Cuci</span>
      </div>
    </div>

    ${G.rend >= 98
      ? hint('🎯 <b>Target SNI Tercapai!</b> Rendemen biodiesel melampaui 98% dengan kualitas kejernihan optimal.', 'good')
      : hint('Rendemen belum mencapai target 98%. Tips: jaga suhu 58–62 °C, tutup katup tepat di batas fasa, dan hindari pengocokan kuat.', 'warn')}

    <div class="overflow-hidden rounded-xl border border-slate-200 my-3">
      <table class="w-full text-xs">
        <thead class="bg-eco-950 text-emerald-300">
          <tr><th class="py-2 px-3 text-left">Tahapan Praktikum</th><th class="py-2 px-3 text-right">Perolehan</th></tr>
        </thead>
        <tbody class="divide-y divide-slate-200">
          ${Object.keys(MAXSC).map(k => `<tr><td class="py-1.5 px-3 text-slate-700">${LABELS[k]}</td><td class="py-1.5 px-3 text-right font-mono font-bold">${s[k]} / ${MAXSC[k]}</td></tr>`).join('')}
          <tr class="bg-amber-50 font-extrabold text-eco-950"><td class="py-2 px-3">TOTAL AKHIR</td><td class="py-2 px-3 text-right font-mono">${tot} / 100</td></tr>
        </tbody>
      </table>
    </div>

    <div class="pt-2 border-t border-slate-200">
      <p class="text-xs font-bold text-slate-700 mb-2">Ekspor &amp; Rekap Data Spreadsheet:</p>
      <div class="grid grid-cols-2 gap-2">
        <button class="btn-outline btn-sm" data-act="csv">⬇️ Unduh CSV</button>
        <button class="btn-outline btn-sm" data-act="tsv">📋 Salin (Sheets)</button>
        <button class="btn-outline btn-sm" data-act="sendNow">☁️ Kirim ke Sheets</button>
        <button class="btn-outline btn-sm" data-act="rekap">📑 Lihat Rekap</button>
      </div>
      <button class="btn-gold w-full py-3 mt-3" data-act="again">🔁 Mulai Simulasi Baru</button>
    </div>
  `;
}

const xml = s => String(s).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));

function certSVG() {
  const p = G.player, tot = total(), nm = p.name;
  const fs = Math.max(30, Math.min(54, 800 / (nm.length * 0.52)));
  const tgl = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  const medal = tot >= 90 ? '#f59e0b' : tot >= 75 ? '#10b981' : '#64748b';

  return `<svg viewBox="0 0 1123 794" xmlns="http://www.w3.org/2000/svg" font-family="Plus Jakarta Sans, sans-serif">
    <rect width="1123" height="794" fill="#0b1f1a"/>
    <rect x="24" y="24" width="1075" height="746" rx="20" fill="#fffdf7" stroke="#f59e0b" stroke-width="6"/>
    <rect x="40" y="40" width="1043" height="714" rx="14" fill="none" stroke="#10b981" stroke-width="2" stroke-dasharray="8 4"/>
    
    <!-- Header Badge -->
    <rect x="371" y="72" width="380" height="36" rx="18" fill="#0b1f1a"/>
    <text x="561" y="95" text-anchor="middle" font-size="14" font-weight="800" fill="#fbbf24" letter-spacing="3">⚗ BIOFUEL STUDIO · ECO-ENERGY LAB</text>
    
    <text x="561" y="175" text-anchor="middle" font-size="54" font-weight="800" fill="#0b1f1a" letter-spacing="-1">SERTIFIKAT KOMPETENSI</text>
    <text x="561" y="215" text-anchor="middle" font-size="20" font-weight="600" fill="#059669">Simulasi Produksi Biodiesel 2 Tahap (Transesterifikasi Katalitik)</text>
    
    <text x="561" y="275" text-anchor="middle" font-size="18" fill="#64748b">Diberikan sebagai penghargaan kepada:</text>
    <text x="561" y="348" text-anchor="middle" font-size="${fs}" font-weight="800" fill="#0f172a">${xml(nm)}</text>
    <line x1="240" y1="368" x2="883" y2="368" stroke="#f59e0b" stroke-width="3"/>
    <text x="561" y="402" text-anchor="middle" font-size="18" font-weight="700" fill="#334155">${xml([p.kelas, p.sekolah].filter(Boolean).join(' · ') || 'Teknisi Laboratorium Energi Terbarukan')}</text>
    
    <text x="561" y="452" text-anchor="middle" font-size="17" fill="#475569">Telah menyelesaikan seluruh protokol praktikum sintesis biodiesel skala laboratorium:</text>
    <text x="561" y="478" text-anchor="middle" font-size="17" fill="#475569">K3 &amp; Stoikiometri, Perakitan Reaktor Refluks, Reaksi 2 Tahap, Pemisahan Gliserol, Pencucian pH 7, &amp; Pengeringan Vakum.</text>

    <!-- KPI Cards -->
    <g text-anchor="middle">
      <rect x="180" y="515" width="235" height="90" rx="16" fill="#ecfdf5" stroke="#10b981" stroke-width="2"/>
      <text x="297" y="562" font-size="38" font-weight="800" fill="#065f46">${tot}<tspan font-size="18" fill="#64748b">/100</tspan></text>
      <text x="297" y="588" font-size="13" font-weight="700" fill="#059669">SKOR AKHIR</text>

      <rect x="444" y="515" width="235" height="90" rx="16" fill="#fffbeb" stroke="#f59e0b" stroke-width="2"/>
      <text x="561" y="562" font-size="38" font-weight="800" fill="#b45309">${fmt(G.rend)}%</text>
      <text x="561" y="588" font-size="13" font-weight="700" fill="#d97706">RENDEMEN BIODIESEL</text>

      <rect x="708" y="515" width="235" height="90" rx="16" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
      <text x="825" y="556" font-size="15" font-weight="800" fill="#0f172a">${xml(predikat(tot))}</text>
      <text x="825" y="588" font-size="13" font-weight="700" fill="#64748b">PREDIKAT KOMPETENSI</text>
    </g>

    <!-- Footer Signatures & Seal -->
    <g font-size="15" fill="#1e293b">
      <text x="180" y="675" font-weight="700">${tgl}</text>
      <line x1="180" y1="684" x2="400" y2="684" stroke="#94a3b8" stroke-width="1.5"/>
      <text x="180" y="704" font-size="12" fill="#64748b">Tanggal Penyelesaian</text>

      <text x="943" y="675" text-anchor="end" font-weight="700">Instruktur Lab PIPAS</text>
      <line x1="723" y1="684" x2="943" y2="684" stroke="#94a3b8" stroke-width="1.5"/>
      <text x="943" y="704" text-anchor="end" font-size="12" fill="#64748b">Validasi Akademik</text>
    </g>

    <circle cx="561" cy="675" r="38" fill="${medal}"/>
    <circle cx="561" cy="675" r="30" fill="none" stroke="#fff" stroke-width="2"/>
    <text x="561" y="685" text-anchor="middle" font-size="28" fill="#fff">★</text>
    <text x="561" y="742" text-anchor="middle" font-size="11.5" fill="#64748b" font-family="JetBrains Mono, monospace">ID Sertifikat: ${G.certNo}</text>
  </svg>`;
}

function svgToPng(cb) {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = 2246; c.height = 1588;
    const x = c.getContext('2d');
    x.fillStyle = '#0b1f1a'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    c.toBlob(cb, 'image/png');
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(certSVG());
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

const safeName = () => (G && G.player ? G.player.name : 'peserta').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().replace(/ +/g, '_') || 'peserta';
const rows = () => store.get('biodieselRows', []);
const csvEsc = v => { v = String(v == null ? '' : v); return /[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
function toCSV(r) { return '\uFEFF' + [COLS, ...r].map(x => x.map(csvEsc).join(',')).join('\r\n'); }
function toTSV(r) { return [COLS, ...r].map(x => x.map(v => String(v).replace(/[\t\n]/g, ' ')).join('\t')).join('\n'); }

function sendSheet(row, silent) {
  const url = store.get('sheetUrl', '');
  if (!url) {
    if (!silent) toast('Atur URL Google Apps Script di menu Rekap terlebih dahulu.', 'bad');
    return;
  }
  const o = {};
  COLS.forEach((c, i) => o[c] = row[i]);
  fetch(url, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(o)
  })
    .then(() => toast('Data berhasil dikirim ke Google Sheets ☁️', 'good'))
    .catch(() => toast('Gagal mengirim ke Google Sheets. Periksa koneksi/URL.', 'bad'));
}

const APPS = `function doPost(e){
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('Hasil') || ss.insertSheet('Hasil');
  var d = JSON.parse(e.postData.contents);
  var keys = Object.keys(d);
  if (sh.getLastRow() === 0) sh.appendRow(keys);
  sh.appendRow(keys.map(function(k){ return d[k]; }));
  return ContentService.createTextOutput('OK');
}`;

function openModal(h) { $('#modalBox').innerHTML = h; $('#modal').classList.remove('hidden'); }
function closeModal() { $('#modal').classList.add('hidden'); }

function rekapModal() {
  const r = rows();
  openModal(`
    <div class="flex items-center justify-between mb-3">
      <h2 class="text-lg font-extrabold text-eco-900">📊 Rekapitulasi Data Peserta</h2>
      <button class="btn-outline btn-sm" data-act="close">✕ Tutup</button>
    </div>
    <p class="text-xs text-slate-600 mb-3">Tersimpan otomatis di penyimpanan lokal browser (${r.length} entri praktikum):</p>
    <div class="flex flex-wrap gap-2 mb-3">
      <button class="btn-eco btn-sm" data-act="csv">⬇️ Unduh CSV</button>
      <button class="btn-outline btn-sm" data-act="tsv">📋 Salin (Google Sheets)</button>
      <a class="btn-outline btn-sm no-underline" href="https://sheets.new" target="_blank" rel="noopener">➕ Buka Sheets Baru</a>
      <button class="btn-outline btn-sm" data-act="guide">⚙️ Integrasi Webhook</button>
      <button class="btn-danger btn-sm" data-act="clearRows">🗑 Kosongkan Data</button>
    </div>
    <div class="max-h-[52vh] overflow-auto rounded-xl border border-slate-200">
      <table class="rekap-tbl">
        <thead><tr>${COLS.map(c => `<th>${c}</th>`).join('')}</tr></thead>
        <tbody>
          ${r.length
            ? r.map(x => '<tr>' + x.map(v => `<td>${esc(v)}</td>`).join('') + '</tr>').join('')
            : `<tr><td colspan="${COLS.length}" class="py-6 text-slate-500">Belum ada data praktikum tercatat.</td></tr>`}
        </tbody>
      </table>
    </div>
  `);
}

function guideModal() {
  openModal(`
    <div class="flex items-center justify-between mb-3">
      <h2 class="text-lg font-extrabold text-eco-900">⚙️ Konfigurasi Google Apps Script</h2>
      <button class="btn-outline btn-sm" data-act="rekap">← Kembali</button>
    </div>
    <ol class="text-xs text-slate-700 space-y-1.5 list-decimal pl-5 mb-3">
      <li>Buka <b>Google Sheets</b> → menu <b>Ekstensi → Apps Script</b>.</li>
      <li>Salin dan tempel skrip di bawah ini, lalu klik <b>Simpan</b>.</li>
      <li>Pilih <b>Deploy → Deployment Baru → Aplikasi Web</b> (Jalankan sebagai: <i>Saya</i>; Akses: <i>Siapa saja</i>).</li>
      <li>Tempel <b>URL Web App (/exec)</b> pada kolom di bawah ini.</li>
    </ol>
    <pre class="bg-eco-950 text-emerald-300 p-3 rounded-xl text-xs font-mono overflow-x-auto mb-2" id="appsCode">${esc(APPS)}</pre>
    <button class="btn-outline btn-sm mb-3" data-act="copyApps">📋 Salin Skrip</button>
    <label class="block text-xs font-bold text-slate-700 mb-1">URL Web App (/exec)</label>
    <input type="url" id="sheetUrl" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(store.get('sheetUrl', ''))}" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono mb-3">
    <div class="flex gap-2">
      <button class="btn-eco btn-sm" data-act="saveUrl">💾 Simpan URL</button>
      <button class="btn-outline btn-sm" data-act="testUrl">🧪 Uji Koneksi</button>
    </div>
  `);
}

ACT.csv = () => { const r = rows(); if (!r.length) { toast('Belum ada data.'); return; } download(new Blob([toCSV(r)], { type: 'text/csv;charset=utf-8' }), 'rekap_biofuel_studio.csv'); };
ACT.tsv = () => {
  const t = toTSV(rows());
  const ta = document.createElement('textarea');
  ta.value = t;
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    toast('Tersalin! Tempel (Ctrl+V) langsung di Google Sheets / Excel.', 'good');
  } catch (e) {
    toast('Gagal menyalin otomatis.', 'bad');
  }
  ta.remove();
};
ACT.rekap = rekapModal; ACT.close = closeModal; ACT.guide = guideModal;
ACT.clearRows = () => {
  openModal(`
    <h3 class="text-base font-extrabold text-red-700 mb-2">Konfirmasi Penghapusan Data</h3>
    <p class="text-xs text-slate-600 mb-4">Apakah Anda yakin ingin menghapus seluruh riwayat skor peserta di browser ini?</p>
    <div class="flex justify-end gap-2">
      <button class="btn-outline btn-sm" data-act="rekap">Batal</button>
      <button class="btn-danger btn-sm" data-act="confirmClear">Ya, Hapus Semua</button>
    </div>
  `);
};
ACT.confirmClear = () => { store.set('biodieselRows', []); rekapModal(); toast('Data rekap dikosongkan.'); };
ACT.copyApps = () => {
  const ta = document.createElement('textarea');
  ta.value = APPS;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
  toast('Kode Apps Script disalin ✔', 'good');
};
ACT.saveUrl = () => { store.set('sheetUrl', $('#sheetUrl').value.trim()); toast('URL Webhook tersimpan ✔', 'good'); };
ACT.testUrl = () => {
  store.set('sheetUrl', $('#sheetUrl').value.trim());
  const t = COLS.map((c, i) => i === 1 ? 'TES KONEKSI' : i === 0 ? new Date().toLocaleString('id-ID') : '');
  sendSheet(t, false);
};
ACT.sendNow = () => sendSheet(G.row, false);
ACT.again = () => location.reload();

/* ============ INISIALISASI APLIKASI ============ */
function startGame() {
  const name = $('#inName').value.trim();
  if (!name) {
    toast('Masukkan nama lengkap teknisi terlebih dahulu 🙂', 'bad');
    $('#inName').focus();
    return;
  }
  newGame({
    name,
    kelas: $('#inClass').value.trim(),
    sekolah: $('#inSchool').value.trim()
  }, selectedMode);

  $('#prepWrap').innerHTML = prepSVG();
  $('#benchSvgWrap').innerHTML = benchSVG();
  $('#screenStart').classList.add('hidden');
  $('#screenGame').classList.remove('hidden');

  const svg = $('#bench');
  svg.addEventListener('click', e => {
    const s = e.target.closest('.slot');
    if (!s || G.stage !== ST.ASM) return;
    tryPlace(s.dataset.slot, G.sel);
  });
  svg.addEventListener('dragover', e => {
    const s = e.target.closest('.slot');
    $$('.slot.over').forEach(x => x !== s && x.classList.remove('over'));
    if (s) { e.preventDefault(); s.classList.add('over'); }
  });
  svg.addEventListener('dragleave', e => {
    if (!e.relatedTarget || !svg.contains(e.relatedTarget)) $$('.slot.over').forEach(x => x.classList.remove('over'));
  });
  svg.addEventListener('drop', e => {
    e.preventDefault();
    const s = e.target.closest('.slot');
    $$('.slot.over').forEach(x => x.classList.remove('over'));
    if (s && G.stage === ST.ASM) tryPlace(s.dataset.slot, e.dataTransfer.getData('text/plain'));
  });

  go(ST.PREP);
}

function howModal() {
  openModal(`
    <div class="flex items-center justify-between mb-3">
      <h2 class="text-lg font-extrabold text-eco-900">📖 Standar Operasional Prosedur (SOP)</h2>
      <button class="btn-outline btn-sm" data-act="close">✕</button>
    </div>
    <ol class="text-xs text-slate-700 space-y-2 list-decimal pl-5 leading-relaxed">
      <li><b>K3 &amp; Stoikiometri:</b> Pilih APD wajib, hitung kebutuhan metanol (15% massa minyak) &amp; katalis KOH (1,5% massa minyak), lalu bagi menjadi 80% (Tahap 1) dan 20% (Tahap 2).</li>
      <li><b>Perakitan Reaktor:</b> Pasang 6 peralatan utama pada meja lab dan hindari 3 alat pengecoh.</li>
      <li><b>Transesterifikasi Tahap 1:</b> Aktifkan pompa kondensor &amp; stirrer, panaskan minyak hingga 60 °C, tuang metoksida A (80%), dan pertahankan suhu <b>58–62 °C</b> selama 60 menit.</li>
      <li><b>Pemisahan Fasa 1:</b> Pindahkan ke corong pisah, diamkan, lalu buang lapisan bawah (gliserol) dengan presisi.</li>
      <li><b>Transesterifikasi Tahap 2:</b> Reaksikan kembali fasa biodiesel dengan sisa 20% metoksida B untuk memaksimalkan rendemen (&gt; 98%), lalu pisahkan gliserol tahap 2.</li>
      <li><b>Pencucian &amp; Vakum:</b> Cuci dengan air hangat <b>50 °C</b> (goyangkan perlahan) hingga mencapai <b>pH 7,0</b>, kemudian keringkan di bawah tekanan vakum hingga jernih keemasan.</li>
    </ol>
  `);
}

document.addEventListener('DOMContentLoaded', () => {
  // Mode Selector Cards
  $$('#modeSelector .mode-card').forEach(card => {
    card.addEventListener('click', () => {
      selectedMode = card.dataset.mode;
      $$('#modeSelector .mode-card').forEach(c => {
        const active = c.dataset.mode === selectedMode;
        c.className = `mode-card text-left p-3 rounded-xl border-2 transition cursor-pointer ${active ? 'border-emerald-500 bg-emerald-50/80' : 'border-slate-200 bg-slate-50 hover:border-amber-400'}`;
        c.querySelector('span:last-child').className = `w-2.5 h-2.5 rounded-full ${active ? 'bg-emerald-500' : 'bg-slate-300'}`;
      });
    });
  });

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (b && !b.disabled && ACT[b.dataset.act]) { ACT[b.dataset.act](b, e); return; }
    const sp = e.target.closest('[data-sp]');
    if (sp) {
      SIM.speed = +sp.dataset.sp;
      $$('#speedBox button').forEach(x => {
        const isOn = x === sp;
        x.className = `px-2 py-0.5 rounded text-[11px] font-mono font-bold cursor-pointer ${isOn ? 'on bg-emerald-500 text-eco-950' : 'text-slate-300 hover:bg-white/10'}`;
      });
    }
  });

  document.addEventListener('dragstart', e => {
    const t = e.target.closest && e.target.closest('[data-act="tool"]');
    if (t) { G.sel = t.dataset.id; e.dataTransfer.setData('text/plain', t.dataset.id); }
  });

  document.addEventListener('change', e => {
    if (e.target.id === 'chkLbl') {
      G.showLbl = e.target.checked;
      $('#bench').classList.toggle('nolabels', !G.showLbl);
    }
  });

  $('#btnStart').onclick = startGame;
  $('#btnHow').onclick = howModal;
  $('#btnRekap').onclick = rekapModal;
  $('#inName').addEventListener('keydown', e => { if (e.key === 'Enter') startGame(); });
  $('#btnPng').onclick = () => svgToPng(b => download(b, 'Sertifikat_BioFuel_Studio_' + safeName() + '.png'));
  $('#btnPrint').onclick = () => window.print();
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

  $('#stepsBar').innerHTML = STEPS.map(s => `<div class="step-pill">${s[1]} ${s[0]}</div>`).join('');
  G = null;
  requestAnimationFrame(frame);
});