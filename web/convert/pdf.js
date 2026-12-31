// PDF → Markdown. Δουλεύει στη συσκευή, με το pdf.js της Mozilla.
import { fixChars, garbage, join, table, tidy } from './text.js';

const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const pt = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/* ---------- 1. Ανάγνωση σελίδας ---------- */

// Βρίσκει τις οριζόντιες και κάθετες γραμμές της σελίδας (για τους πίνακες).
function rules(ops, OPS) {
  const H = [], V = [], st = []; let m = [1, 0, 0, 1, 0, 0], image = false;
  const seg = (a, b) => {
    const dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]);
    if (dy < 1 && dx > 8) H.push({ y: (a[1] + b[1]) / 2, a: Math.min(a[0], b[0]), b: Math.max(a[0], b[0]) });
    else if (dx < 1 && dy > 5) V.push({ x: (a[0] + b[0]) / 2, a: Math.min(a[1], b[1]), b: Math.max(a[1], b[1]) });
  };
  const stroke = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const fill = new Set([OPS.fill, OPS.eoFill]);
  ops.fnArray.forEach((f, i) => {
    const A = ops.argsArray[i];
    if (f === OPS.save) st.push(m);
    else if (f === OPS.restore) m = st.pop() || m;
    else if (f === OPS.transform) m = mul(m, A);
    else if (f === OPS.paintFormXObjectBegin) { st.push(m); if (A?.[0]) m = mul(m, A[0]); }
    else if (f === OPS.paintFormXObjectEnd) m = st.pop() || m;
    else if (f === OPS.paintImageXObject || f === OPS.paintInlineImageXObject || f === OPS.paintImageMaskXObject) {
      const s = Math.abs(m[0] * m[3] - m[1] * m[2]); if (s > 20000) image = true;
    } else if (f === OPS.constructPath) {
      const [op, data] = A, isS = stroke.has(op), isF = fill.has(op);
      if (!isS && !isF) return;
      const d = data?.[0]; if (!d) return;
      const n = d.length ?? Object.keys(d).length;
      let cur, start, pts = [], curve = false;
      const flush = () => {
        if (isF && !curve && pts.length >= 4) {
          const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
          const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
          if (y1 - y0 < 2.5 && x1 - x0 > 8) seg([x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]);
          else if (x1 - x0 < 2.5 && y1 - y0 > 5) seg([(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1]);
        }
        pts = []; curve = false;
      };
      for (let k = 0; k < n;) {
        const c = d[k++];
        if (c === 0) { flush(); cur = start = pt(m, d[k++], d[k++]); pts.push(cur); }
        else if (c === 1) { const q = pt(m, d[k++], d[k++]); if (isS && cur) seg(cur, q); cur = q; pts.push(q); }
        else if (c === 2) { k += 4; cur = pt(m, d[k++], d[k++]); curve = true; }
        else if (c === 3) { k += 2; cur = pt(m, d[k++], d[k++]); curve = true; }
        else if (c === 4) { if (isS && cur && start) seg(cur, start); cur = start; }
        else break;
      }
      flush();
    }
  });
  return { H, V, image };
}

export async function readPage(page, OPS) {
  const [x0, y0, x1, y1] = page.view;
  const ops = await page.getOperatorList();
  const tc = await page.getTextContent();
  const font = {};
  for (const f of Object.keys(tc.styles)) {
    let o; try { o = page.commonObjs.get(f); } catch { /* δεν φορτώθηκε */ }
    const n = o?.name || '';
    font[f] = { b: /bold|black|heavy|demi|-bd|,bold/i.test(n), sym: /wingding|dingbat|webding/i.test(n) };
  }
  const items = [];
  for (const t of tc.items) {
    if (!t.str || !t.str.trim()) continue;
    const [a, b, c, d, e, f] = t.transform, h = Math.hypot(c, d) || t.height;
    if (items.slice(-12).some(q => q.s === t.str && Math.abs(q.x - e + x0) < h * .2 && Math.abs(q.y - f + y0) < h * .2)) continue;
    if (h > 40 && !/[\p{L}\d]/u.test(t.str)) continue; // διακοσμητικά άγκιστρα
    const { b: bold, sym } = font[t.fontName] || {};
    items.push({ s: sym ? t.str.replace(/\S/g, '•') : t.str, x: e - x0, y: f - y0, w: t.width, h, rot: Math.abs(b) > Math.abs(a) * .1, b: bold });
  }
  const r = rules(ops, OPS);
  for (const l of r.H) { l.y -= y0; l.a -= x0; l.b -= x0; }
  for (const l of r.V) { l.x -= x0; l.a -= y0; l.b -= y0; }
  return { w: x1 - x0, h: y1 - y0, items, ...r };
}

/* ---------- 2. Πίνακες με γραμμές ---------- */

const uniq = (v, t) => { const o = []; for (const x of v.sort((a, b) => a - b)) if (!o.length || x - o.at(-1) > t) o.push(x); return o; };

function ruledTables(p) {
  const T = 3, H = p.H.map(l => ({ ...l, k: 'h' })), V = p.V.map(l => ({ ...l, k: 'v' }));
  if (H.length < 3 || V.length < 3 || H.length * V.length > 4e6) return [];
  const all = [...H, ...V], par = all.map((_, i) => i);
  const find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  H.forEach((h, i) => V.forEach((v, j) => {
    if (v.x > h.a - T && v.x < h.b + T && h.y > v.a - T && h.y < v.b + T) par[find(i)] = find(H.length + j);
  }));
  const g = {}; all.forEach((l, i) => (g[find(i)] ||= []).push(l));
  const out = [];
  for (const L of Object.values(g)) {
    const xs = uniq(L.filter(l => l.k === 'v').map(l => l.x), T), ys = uniq(L.filter(l => l.k === 'h').map(l => l.y), T).reverse();
    if (xs.length < 3 || ys.length < 3) continue;
    const box = { x: xs[0], x2: xs.at(-1), y: ys.at(-1), y2: ys[0] };
    const inn = p.items.filter(i => !i.rot && i.x > box.x - T && i.x < box.x2 && i.y + i.h * .3 > box.y && i.y + i.h * .3 < box.y2);
    const rows = Array.from({ length: ys.length - 1 }, () => Array.from({ length: xs.length - 1 }, () => []));
    for (const i of inn) {
      const cx = i.x + Math.min(i.w / 2, 4), cy = i.y + i.h * .3;
      let c = xs.findLastIndex(x => x <= cx + 1), r = ys.findLastIndex(y => y >= cy);
      c = Math.min(Math.max(c, 0), xs.length - 2); r = Math.min(Math.max(r, 0), ys.length - 2);
      // συγχωνευμένα κελιά: όπου λείπει η διαχωριστική γραμμή, το κείμενο πάει στο πρώτο κελί
      const my = (ys[r] + ys[r + 1]) / 2; while (c > 0 && !L.some(l => l.k === 'v' && Math.abs(l.x - xs[c]) <= T && l.a < my && l.b > my)) c--;
      const mx = (xs[c] + xs[c + 1]) / 2; while (r > 0 && !L.some(l => l.k === 'h' && Math.abs(l.y - ys[r]) <= T && l.a < mx && l.b > mx)) r--;
      rows[r][c].push(i);
    }
    const full = rows.flat().filter(c => c.length).length;
    if (full < 4 || full < rows.flat().length * .3) continue;
    out.push({ ...box, used: new Set(inn), md: table(rows.map(r => r.map(c => toLines(c).map(l => l.s).reduce(join, '')))) });
  }
  return out;
}

/* ---------- 3. Γραμμές, στήλες, παράγραφοι ---------- */

// Ενώνει τα κομμάτια που βρίσκονται στην ίδια γραμμή.
function toLines(items) {
  const G = [], L = [];
  for (const i of items) {
    const s = fixChars(i.s); if (!s.trim()) continue;
    const q = { ...i, s };
    let g = null;
    for (let k = G.length - 1; k >= 0 && !g; k--) { const z = G[k]; 
      const up = i.h < z.h * .75 ? i.y - z.y : z.h < i.h * .75 ? z.y - i.y : -1, big = Math.max(i.h, z.h);
      if (Math.abs(i.y - z.y) <= Math.min(i.h, z.h) * .42 || (up >= 0 && up < big * .6 && big < Math.min(i.h, z.h) * 2.5)) g = z; }
    if (g) { g.i.push(q); if (i.h > g.h) { g.h = i.h; g.y = i.y; } } else G.push({ y: i.y, h: i.h, i: [q] });
  }
  for (const g of G) {
    let l = null;
    for (const i of g.i.sort((a, b) => a.x - b.x)) {
      const gap = l ? i.x - l.x2 : 0, h = l ? Math.max(l.h, i.h) : 0;
      const mark = l && l.n <= 4 && /^\s*(\S|\(?[\p{L}\d]{1,3}[.)])\s*$/u.test(l.r.map(r => r.s).join(''));
      if (l && gap < h * (mark ? 3.2 : 1.6)) {
        if (mark) l.tx ??= i.x;
        // σημείο στίξης ζωγραφισμένο «μέσα» σε προηγούμενο κομμάτι (εφεδρική γραμματοσειρά)
        const z = l.r.findLast(r => r.x <= i.x + 1 && r.x2 > i.x + i.w * .5 && r.s.trim().length > 3);
        if (z && /^\s*[^\p{L}\d\s]{1,4}\s*$/u.test(i.s)) {
          const at = (i.x - z.x) / (z.x2 - z.x) * z.s.length; let best = -1;
          for (let k = 0; k <= z.s.length; k++) if ((k === z.s.length || z.s[k] === ' ') && (best < 0 || Math.abs(k - at) < Math.abs(best - at))) best = k;
          (z.ins ||= []).push([best, i.s.trim()]);
        } else if (i.h < l.h * .75 && i.y > l.y + l.h * .1 && /^\s*\d{1,3}\s*$/.test(i.s)) l.r.push({ s: `[${i.s.trim()}]${/\s$/.test(i.s) ? ' ' : ''}`, b: false });
        else {
          const sp = gap > h * .14 && !/\s$/.test(l.r.at(-1).s) && (/^[.…_]{3,}/.test(i.s) || !/^[\s.,;·:)»!?]/.test(i.s));
          if (i.h > l.h) { l.h = i.h; l.y = i.y; }
          l.r.push({ s: (sp ? ' ' : '') + i.s, b: i.b, x: i.x, x2: i.x + i.w });
        }
        l.x2 = Math.max(l.x2, i.x + i.w); l.n += i.s.length;
      } else L.push(l = { r: [{ s: i.h < g.h * .75 && /^\s*\d{1,2}\s*$/.test(i.s) && g.i.at(-1) !== i ? `[${i.s.trim()}] ` : i.s, b: i.b, x: i.x, x2: i.x + i.w }], x: i.x, x2: i.x + i.w, y: i.y, h: i.h, n: i.s.length });
    }
  }
  for (const l of L) finish(l);
  return L.filter(l => l.s);
}
function finish(l) {
  const r = [];
  for (const q of l.r) for (const [k, c] of (q.ins || []).sort((a, b) => b[0] - a[0])) q.s = q.s.slice(0, k) + c + q.s.slice(k);
  for (const q of l.r) { const z = r.at(-1); if (z && (!!z.b === !!q.b || !/[\p{L}\d]/u.test(q.s))) z.s += q.s; else r.push({ ...q }); }
  l.r = r; l.p = r.map(q => q.s).join('').replace(/\s+/g, ' ').trim();
  l.bold = !!l.p && r.some(q => q.b) && r.every(q => q.b || !/[\p{L}\d]/u.test(q.s));
  l.s = r.map(q => q.b && /[\p{L}\d]/u.test(q.s) ? q.s.replace(/^(\s*)(.*?)(\s*)$/s, '$1**$2**$3') : q.s).join('').replace(/\s+/g, ' ').trim();
}

// Αρχίγραμμα: κολλάει το μεγάλο πρώτο γράμμα στη λέξη του.
function dropCaps(L, B) {
  for (const c of L.filter(l => l.h >= B * 2.2 && /^[«"“]?\p{Lu}['’]?$/u.test(l.p))) {
    const near = L.filter(l => l !== c && l.h < B * 1.4 && l.x > c.x + 2 && l.x < c.x2 + B * 2 && l.y > c.y - B * .5 && l.y < c.y + c.h);
    near.sort((a, b) => b.y - a.y);
    const top = near.find(l => /^[\p{Ll}’']/u.test(l.p)) || near[0];
    if (!top || !/^\*{0,2}[\p{L}’']/u.test(top.s)) continue;
    top.s = top.s.replace(/^(\*{0,2})/, '$1' + c.p); top.p = c.p + top.p; top.cap = true;
    for (const l of near) if (l.y <= top.y) l.x = c.x;
    L.splice(L.indexOf(c), 1);
  }
}

// Σειρά ανάγνωσης: χωρίζει τη σελίδα σε ζώνες και στήλες.
function gutters(L, min) {
  const s = [...L].sort((a, b) => a.x - b.x), g = []; let e = s[0].x2;
  for (const l of s) { if (l.x - e >= min) g.push((l.x + e) / 2); e = Math.max(e, l.x2); }
  return g;
}
const split = (L, g) => { const o = Array.from({ length: g.length + 1 }, () => []); for (const l of L) o[g.filter(x => x < l.x).length].push(l); return o; };
const hgt = l => l.y2 ?? l.y + l.h * .75;

function plainTable(cols, B) {
  const all = cols.flat(); if (all.some(l => l.md) || cols.length < 2) return null;
  const ys = []; for (const l of [...all].sort((a, b) => b.y - a.y)) { const r = ys.find(r => Math.abs(r.y - l.y) < l.h * .4); r ? r.L.push(l) : ys.push({ y: l.y, L: [l] }); }
  if (ys.length < 3 || ys.filter(r => r.L.length >= 2).length < ys.length * .75) return null;
  const x0 = Math.min(...all.map(l => l.x));
  // στενή πρώτη στήλη με μία τιμή σε κάθε γραμμή (π.χ. χρονολογία και γεγονός)
  const key = cols.length === 2 && ys.length > 3 && cols[0].every(l => l.p.length <= 18) && ys.filter(r => r.L.length === 2).length >= ys.length * .85;
  for (let i = 0; i < cols.length - 1; i++) {
    const w = Math.min(...cols[i + 1].map(l => l.x)) - Math.min(...cols[i].map(l => l.x));
    if (!key && cols[i].reduce((s, l) => s + (l.x2 - l.x), 0) / cols[i].length > w * .62) return null;
  }
  const rows = ys.map(r => cols.map(c => c.filter(l => r.L.includes(l)).map(l => l.s).join(' ')));
  const full = rows.flat().filter(Boolean);
  if (!key && (full.some(c => c.length > 90 || /\p{L}-$/u.test(c)) || full.reduce((n, c) => n + c.length, 0) / full.length > 24)) return null;
  return { md: table(rows), x: x0, x2: Math.max(...all.map(l => l.x2)), y: Math.min(...all.map(l => l.y)), y2: Math.max(...all.map(hgt)), h: B };
}

function regions(L, B, depth = 0) {
  if (L.length < 2 || depth > 8) return L.length ? [L] : [];
  const s = [...L].sort((a, b) => hgt(b) - hgt(a)), bands = []; let low = Infinity;
  for (const l of s) { if (hgt(l) < low - .5 || !bands.length) bands.push([]); bands.at(-1).push(l); low = Math.min(low, l.y - (l.md ? 0 : l.h * .2)); }
  const out = []; let flow = [];
  const flush = () => { if (flow.length) out.push(flow); flow = []; };
  for (let i = 0; i < bands.length;) {
    let j = i, acc = [], best = -1, bg;
    for (; j < bands.length; j++) {
      acc = acc.concat(bands[j]); if (acc.length < 2) continue;
      const g = gutters(acc, B * 1.1); if (!g.length) { if (best >= 0 || acc.length > 1) break; continue; }
      best = j; bg = g;
    }
    // τίτλος στο κάτω μέρος, μόνο στη μία στήλη: ανήκει σε ό,τι ακολουθεί
    while (best > i && best < bands.length - 1 && bands[best].every(l => !l.md && l.h > B * 1.17)) { best--; bg = gutters(bands.slice(i, best + 1).flat(), B * 1.1); if (!bg.length) best = -1; }
    if (best >= 0) {
      const reg = bands.slice(i, best + 1).flat(), cols = split(reg, bg), t = plainTable(cols, B);
      const small = cols.every(c => c.length < 2);
      flush();
      if (t) out.push([t]);
      else if (small) out.push(...cols.map(c => c));
      else for (const c of cols) out.push(...(c.length < reg.length ? regions(c, B, depth + 1) : [c]));
      i = best + 1;
    } else { flow.push(...bands[i]); i++; }
  }
  flush();
  return out;
}

const BUL = /^(\*{0,2})[•●▪■◦○‣∙➢➤✓✔❖]\s*|^(\*{0,2})[-–—]\s+(?=\S)/u, NUM = /^\*{0,2}(\d{1,3}|[α-ωa-z]|[ivx]{1,4})[.)]\*{0,2}\s+\S/;

function blocks(L, B) {
  L = [...L].sort((a, b) => Math.abs(a.y - b.y) < 2 ? a.x - b.x : b.y - a.y);
  const left = Math.min(...L.map(l => l.x)), right = Math.max(...L.map(l => l.x2)), wid = right - left, out = [];
  for (const l of L) {
    if (l.md) { out.push({ k: 'table', s: l.md }); continue; }
    const b = out.at(-1), q = b?.last, bul = BUL.test(l.s), num = NUM.test(l.s);
    const dy = q ? q.y - l.y : 0;
    const short = q && q.x2 < right - Math.max(wid * .2, q.h * 2) && /[.!;:?»”"…]\*{0,2}$/.test(q.s);
    const indent = q && !b.bul && !b.num && l.x - Math.min(b.x, q.x) > l.h * .8 && b.n > 1 && L.length > 2;
    const cont = q && Math.abs(q.h - l.h) < Math.max(1.1, l.h * .08) && dy > 0 && dy < l.h * 1.8 && !bul && !num && !l.cap && !short && !indent
      && !(q.bold !== l.bold && q.x2 < right - Math.max(wid * .12, l.h * 2))
      && !((b.bul || b.num) && (l.x < b.x - 1 || (b.tx && l.x > b.tx + l.h * .9)));
    if (cont) { b.s = join(b.s, l.s); b.p = join(b.p, l.p); b.last = l; b.n++; b.bold &&= l.bold; b.x = Math.min(b.x, l.x); }
    else out.push({ k: 'text', s: l.s, p: l.p, x: l.x, h: l.h, last: l, n: 1, bold: l.bold, bul, num, tx: l.tx ?? (bul || num ? l.x + (l.x2 - l.x) * (l.p.indexOf(' ') + 1) / l.p.length : undefined) });
  }
  return out;
}

/* ---------- 4. Όλο το έγγραφο ---------- */

export function assemble(pages) {
  const H = {};
  for (const p of pages) for (const i of p.items || []) { const h = Math.round(i.h * 2) / 2; H[h] = (H[h] || 0) + i.s.trim().length; }
  const B = +(Object.entries(H).sort((a, b) => b[1] - a[1])[0]?.[0] || 11);

  // γραμμές και πίνακες ανά σελίδα
  for (const p of pages) {
    p.T = ruledTables(p);
    const used = new Set(p.T.flatMap(t => [...t.used]));
    const free = p.items.filter(i => !i.rot && !used.has(i)), cap = i => i.h >= B * 2.2 && /^[«"“]?\p{Lu}['’]?$/u.test(fixChars(i.s).trim());
    p.L = [...toLines(free.filter(i => !cap(i))), ...free.filter(cap).flatMap(i => toLines([i]))];
    p.R = toLines(p.items.filter(i => i.rot)).map(l => l.s);
  }
  // επαναλαμβανόμενες κεφαλίδες, υποσέλιδα, αριθμοί σελίδων
  const edge = (p, l) => l.y > p.h * .91 || l.y < p.h * .085, key = l => l.p.replace(/\d+/g, '#'), rep = {}, seen = new Set();
  for (const p of pages) for (const k of new Set((p.L || []).filter(l => edge(p, l)).map(key))) rep[k] = (rep[k] || 0) + 1;
  if (pages.length > 1) for (const p of pages) if (p.L) p.L = p.L.filter(l => {
    if (!edge(p, l)) return true;
    if (/^[-–—|\s]*(\p{L}+\.?\s*)?\d{1,4}(\s*(\/|από|of|von|de|di|z)\s*\d{1,4})?[-–—|\s]*$/u.test(l.p) && (rep[key(l)] >= 2 || /^\D?\d+\D?$/.test(l.p))) return false;
    if (l.p.length <= 2 && l.h > B * 1.4) return false;
    if (rep[key(l)] < 3) return true;
    if (seen.has(key(l))) return false;
    seen.add(key(l)); return true;
  });
  // επίπεδα τίτλων από τα μεγέθη των γραμμάτων
  const S = {};
  pages.forEach((p, n) => { if (p.L) { dropCaps(p.L, B); for (const l of p.L) if (l.h > B * 1.17 && /\p{L}/u.test(l.p)) (S[Math.round(l.h)] ||= new Set()).add(n); } });
  let sizes = Object.keys(S).map(Number).sort((a, b) => b - a);
  const common = sizes.filter(s => pages.length < 20 || S[s].size >= Math.max(3, pages.length * .03));
  if (common.length) sizes = common;
  const lev = []; for (const s of sizes) if (!lev.length || s < lev.at(-1) * .92) lev.push(s);
  const level = h => { const i = lev.findIndex(s => h >= s * .92); return Math.min(4, (i < 0 ? lev.length : i) + 1); };

  const doc = [];
  for (const p of pages) {
    const L = [...p.L, ...p.T.map(t => ({ md: t.md, x: t.x, x2: t.x2, y: t.y, y2: t.y2, h: B }))];
    if (L.length) for (const r of regions(L, B)) for (const b of blocks(r, B)) {
      const plain = b.k === 'text' && !b.bul;
      if (plain && b.h > B * 1.17 && b.p.length < 200 && /\p{L}.*\p{L}.*\p{L}/u.test(b.p) && !/^[«"“]/.test(b.p)) b.k = 'head', b.lv = level(b.h);
      // παράγραφος που συνεχίζεται σε άλλη στήλη ή σελίδα
      if (plain && b.k === 'text' && /^\p{Ll}/u.test(b.p)) {
        for (let k = doc.length - 1, n = 0; k >= 0 && n < 7; k--, n++) {
          const a = doc[k];
          if (a.k !== 'text' || Math.abs(a.h - b.h) > .6) continue;
          if (!/[.!;:?»”"…)\]]\*{0,2}$/.test(a.s)) { a.s = join(a.s, b.s); a.p = join(a.p, b.p); b.k = 'none'; }
          break;
        }
      }
      if (b.k !== 'none') { b.pg = p; doc.push(b); }
    }
    for (const s of p.R) doc.push({ k: 'text', s, p: s, h: B });
  }

  // γράψιμο
  const xs = {}, md = []; let prev;
  for (const b of doc) {
    let s;
    if (b.k === 'table') s = b.s;
    else if (b.k === 'head') {
      if (prev?.k === 'head' && prev.lv === b.lv && prev.h === b.h && !/[.;!?]$/.test(prev.p) && prev.p.length + b.p.length < 160 && (/^\p{Ll}/u.test(b.p) || (b.pg === prev.pg && b.p === b.p.toUpperCase() && prev.p === prev.p.toUpperCase()))) { md[md.length - 1] = join(md.at(-1), b.p); continue; }
      s = '#'.repeat(b.lv) + ' ' + b.p;
    } else if (b.bul) {
      if (!prev?.bul) xs.v = [];
      while (xs.v.length && xs.v.at(-1) > b.x + 3) xs.v.pop();
      if (!xs.v.length || b.x > xs.v.at(-1) + 3) xs.v.push(b.x);
      s = '  '.repeat(xs.v.length - 1) + '- ' + (b.bold ? `**${b.p.replace(BUL, '')}**` : b.s.replace(BUL, '$1$2'));
    } else s = b.bold && b.p.length < 400 ? `**${b.p}**` : b.s;
    const tight = prev && b.k === 'text' && prev.k === 'text' && ((b.bul && prev.bul) || (b.num && prev.num && Math.abs(b.x - prev.x) < 4 && b.h === prev.h && !b.bold === !prev.bold));
    md.push((md.length ? (tight ? '\n' : '\n\n') : '') + s); prev = b;
  }
  return tidy(md.join(''));
}

export async function convertPdf(pdfjs, data, { onProgress = () => {}, signal, ocr, password, assets = '' } = {}) {
  const tasks = [], open = maxImageSize => {
    const t = pdfjs.getDocument({
      data: data.slice(), password, maxImageSize, verbosity: 0, fontExtraProperties: true,
      cMapUrl: assets + 'cmaps/', cMapPacked: true, standardFontDataUrl: assets + 'standard_fonts/', wasmUrl: assets + 'wasm/', iccUrl: assets + 'iccs/',
    });
    tasks.push(t); return t.promise;
  };
  const stop = () => tasks.forEach(t => t.destroy()); signal?.addEventListener('abort', stop);
  try {
    // Το κείμενο διαβάζεται χωρίς τις εικόνες (πολύ πιο γρήγορα). Με εικόνες ανοίγει μόνο ό,τι θέλει OCR.
    const doc = await open(1), pages = []; let full;
    for (let n = 1; n <= doc.numPages; n++) {
      signal?.throwIfAborted(); onProgress(n, doc.numPages, false);
      const page = await doc.getPage(n), p = await readPage(page, pdfjs.OPS);
      const raw = p.items.map(i => i.s).join(''), bad = garbage(raw) > .08;
      if (bad) p.items = [];
      if (ocr && (bad || raw.trim().length < 20)) {
        full ||= await open(-1);
        const q = await full.getPage(n);
        if (bad || rules(await q.getOperatorList(), pdfjs.OPS).image) {
          onProgress(n, doc.numPages, true); const items = await ocr(q, signal); if (items.length) p.items = items;
        }
        q.cleanup();
      }
      page.cleanup(); pages.push(p);
    }
    signal?.throwIfAborted();
    return assemble(pages);
  } catch (e) { signal?.throwIfAborted(); throw e; } finally { signal?.removeEventListener('abort', stop); stop(); }
}
