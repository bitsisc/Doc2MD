// ODT → Markdown. Διαβάζει απευθείας το content.xml.
import { table, tidy } from './text.js';

const q = (n, ...t) => t.includes(n.localName), at = (n, a) => { for (const x of n.attributes || []) if (x.localName === a) return x.value; return null; };
const kids = n => [...n.childNodes].filter(c => c.nodeType === 1);

export function convertOdt(unzipSync, data) {
  const files = unzipSync(data, { filter: f => f.name === 'content.xml' || f.name === 'styles.xml' });
  if (!files['content.xml']) throw new Error('content.xml');
  const xml = f => new DOMParser().parseFromString(new TextDecoder().decode(files[f]), 'application/xml');
  const doc = xml('content.xml'), docs = files['styles.xml'] ? [xml('styles.xml'), doc] : [doc];
  const st = {}, ls = {};
  for (const d of docs) {
    for (const s of d.getElementsByTagNameNS('*', 'style')) {
      const p = s.getElementsByTagNameNS('*', 'text-properties')[0];
      st[at(s, 'name')] = { up: at(s, 'parent-style-name'), list: at(s, 'list-style-name'), b: p && at(p, 'font-weight'), i: p && at(p, 'font-style'), show: at(s, 'display-name') };
    }
    for (const s of d.getElementsByTagNameNS('*', 'list-style')) ls[at(s, 'name')] = kids(s).map(l => q(l, 'list-level-style-number') && at(l, 'num-format') !== '');
  }
  const has = (n, k) => { for (let i = 0; n && st[n] && i < 9; i++, n = st[n].up) if (st[n][k]) return st[n][k]; };
  const isB = n => /bold|[6-9]00/.test(has(n, 'b') || ''), isI = n => /italic|oblique/.test(has(n, 'i') || '');
  const wrap = (s, m) => s.trim() ? s.replace(/^(\s*)([\s\S]*?)(\s*)$/, `$1${m}$2${m}$3`) : s;
  const notes = [];

  const text = n => {
    let o = '';
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { o += c.nodeValue.replace(/\s+/g, ' '); continue; }
      if (c.nodeType !== 1) continue;
      if (q(c, 's')) o += ' '.repeat(+(at(c, 'c') || 1));
      else if (q(c, 'tab')) o += ' ';
      else if (q(c, 'line-break')) o += '\n';
      else if (q(c, 'a')) { const s = text(c), h = at(c, 'href') || ''; o += /^(https?|mailto):/i.test(h) && s.trim() ? `[${s.trim()}](${h})` : s; }
      else if (q(c, 'span')) { let s = text(c); const z = at(c, 'style-name'); if (isI(z)) s = wrap(s, '*'); if (isB(z)) s = wrap(s, '**'); o += s; }
      else if (q(c, 'note')) { const b = kids(c).find(x => q(x, 'note-body')), i = kids(c).find(x => q(x, 'note-citation'))?.textContent || ''; o += `[${i}]`; if (b) notes.push(`[${i}] ` + kids(b).map(text).join(' ').trim()); }
      else if (q(c, 'annotation', 'annotation-end', 'tracked-changes', 'frame', 'sequence-decls')) { if (q(c, 'frame')) { const b = c.getElementsByTagNameNS('*', 'text-box')[0]; if (b) o += ' ' + kids(b).map(text).join(' '); } }
      else o += text(c);
    }
    return o;
  };
  const list = (n, pad, lv, style) => {
    style = at(n, 'style-name') || style; const num = ls[style]?.[lv], out = [];
    let k = 1;
    for (const li of kids(n)) {
      if (!q(li, 'list-item', 'list-header')) continue;
      const own = kids(li).filter(c => q(c, 'p', 'h')).map(c => text(c).trim()).filter(Boolean).join(' ').replace(/\n/g, ' ');
      k = +(at(li, 'start-value') || k); const mark = num ? `${k}. ` : '- ';
      if (own) { out.push(pad + mark + own); k++; }
      for (const c of kids(li)) if (q(c, 'list')) out.push(list(c, own ? pad + ' '.repeat(mark.length) : pad, lv + 1, style));
    }
    return out.filter(Boolean).join('\n');
  };
  const grid = n => {
    const rows = [];
    const walk = m => { for (const r of kids(m)) if (q(r, 'table-row')) {
      const row = [];
      for (const c of kids(r)) if (q(c, 'table-cell', 'covered-table-cell')) {
        const s = q(c, 'table-cell') ? blocks(c).join('\n') : '', n = Math.min(+(at(c, 'number-columns-repeated') || 1), s ? 50 : 20);
        for (let i = 0; i < n; i++) row.push(s);
      }
      rows.push(row);
    } else if (q(r, 'table-header-rows', 'table-rows', 'table-row-group')) walk(r); };
    walk(n);
    return table(rows);
  };
  const blocks = n => {
    const out = [];
    for (const c of kids(n)) {
      if (q(c, 'h')) { const s = text(c).replace(/\*\*/g, '').replace(/\s+/g, ' ').trim(); if (s) out.push('#'.repeat(Math.min(6, +(at(c, 'outline-level') || 1))) + ' ' + s); }
      else if (q(c, 'p')) {
        const z = at(c, 'style-name'), s = text(c).trim(); if (!s) continue;
        let t = z; for (let i = 0; t && i < 9 && !/^(Title|Subtitle)$/.test(t); i++) t = st[t]?.up;
        out.push(t === 'Title' ? '# ' + s.replace(/\*\*/g, '') : t === 'Subtitle' ? '## ' + s.replace(/\*\*/g, '') : (isB(z) && !s.includes('**') ? wrap(s, '**') : s).replace(/\n/g, '  \n'));
      } else if (q(c, 'list')) out.push(list(c, '', 0));
      else if (q(c, 'table')) out.push(grid(c));
      else if (q(c, 'section', 'text-box', 'frame', 'index-body', 'table-of-content', 'index-title')) out.push(...blocks(c));
    }
    return out.filter(Boolean);
  };
  const body = doc.getElementsByTagNameNS('*', 'text')[0];
  // συνεχόμενα στοιχεία λίστας που το LibreOffice γράφει ως ξεχωριστές λίστες
  const b = blocks(body), li = s => /^\s*(-|\d+\.) /.test(s), out = [];
  for (const s of b) { if (out.length && li(s) && li(out.at(-1))) out[out.length - 1] += '\n' + s; else out.push(s); }
  return tidy([...out, ...notes].join('\n\n'));
}
