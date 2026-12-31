// HTML (από το mammoth) → Markdown.
import { table, tidy } from './text.js';

const wrap = (s, m) => s.trim() ? s.replace(/^(\s*)([\s\S]*?)(\s*)$/, `$1${m}$2${m}$3`) : s;

function inline(n) {
  let o = '';
  for (const c of n.childNodes) {
    if (c.nodeType === 3) { o += c.nodeValue.replace(/\s+/g, ' '); continue; }
    if (c.nodeType !== 1) continue;
    const t = c.tagName, s = inline(c);
    if (t === 'STRONG' || t === 'B') o += wrap(s, '**');
    else if (t === 'EM' || t === 'I') o += wrap(s, '*');
    else if (t === 'BR') o += '\n';
    else if (t === 'SUP') o += /^\s*\[?\d+\]?\s*$/.test(s) ? `[${s.replace(/[[\]\s]/g, '')}]` : s;
    else if (t === 'A') { const h = c.getAttribute('href') || ''; o += /^(https?|mailto):/i.test(h) && s.trim() ? `[${s.trim()}](${h})` : /^#(foot|end)note-ref/.test(h) ? '' : s; }
    else if (t === 'IMG') continue;
    else o += s;
  }
  return o;
}

const BLOCK = /^(P|H[1-6]|UL|OL|TABLE|DIV|SECTION|BLOCKQUOTE)$/;

function list(el, pad) {
  const out = []; let n = +(el.getAttribute('start') || 1);
  for (const li of el.children) {
    const mark = el.tagName === 'OL' ? `${n++}. ` : '- ', sub = [], box = document.createElement('div');
    for (const c of [...li.childNodes]) (/^(UL|OL)$/.test(c.tagName) ? sub : { push: x => { box.append(x.cloneNode(true)); if (x.tagName === 'P') box.append(' '); } }).push(c);
    const s = inline(box).trim().replace(/\n/g, ' ');
    if (s) out.push(pad + mark + s);
    for (const c of sub) out.push(list(c, s ? pad + ' '.repeat(mark.length) : pad));
  }
  return out.filter(Boolean).join('\n');
}

const cellText = c => [...c.childNodes].map(x => x.nodeType === 1 && /^(UL|OL)$/.test(x.tagName) ? list(x, '') : x.tagName === 'TABLE' ? [...x.rows].map(r => [...r.cells].map(cellText).join(' · ')).join('\n') : x.nodeType === 1 ? inline(x) : x.nodeValue).filter(s => s?.trim()).join('\n');

function grid(t) {
  const rows = [], hold = [];
  for (const r of t.rows) {
    const row = []; let k = 0;
    const skip = () => { while (hold[k] > 0) { hold[k]--; row[k++] = ''; } };
    for (const c of r.cells) {
      skip(); const cs = c.colSpan || 1, rs = c.rowSpan || 1;
      for (let i = 0; i < cs; i++) { row[k] = i ? '' : cellText(c); if (rs > 1) hold[k] = rs - 1; k++; }
    }
    skip(); rows.push(row);
  }
  return table(rows);
}

export function blocks(root) {
  const out = []; let loose = '';
  const flush = () => { if (loose.trim()) out.push(loose.trim()); loose = ''; };
  for (const c of root.childNodes) {
    if (!BLOCK.test(c.tagName || '')) { if (c.nodeType === 3) loose += c.nodeValue; else if (c.nodeType === 1) { const d = document.createElement('div'); d.append(c.cloneNode(true)); loose += inline(d); } continue; }
    flush();
    const t = c.tagName;
    if (/^H/.test(t)) { const s = inline(c).replace(/\*\*/g, '').replace(/\s+/g, ' ').trim(); if (s) out.push('#'.repeat(+t[1]) + ' ' + s); }
    else if (t === 'P') { const s = inline(c).trim().replace(/\n/g, '  \n'); if (s) out.push(s); }
    else if (t === 'UL' || t === 'OL') out.push(list(c, ''));
    else if (t === 'TABLE') out.push(grid(c));
    else out.push(...blocks(c));
  }
  flush();
  return out.filter(Boolean);
}

export const htmlToMd = html => tidy(blocks(new DOMParser().parseFromString(html, 'text/html').body).join('\n\n'));
