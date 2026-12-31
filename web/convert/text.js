// Κοινά βοηθητικά κειμένου για όλους τους μετατροπείς.
const ACC = { Α: 'Ά', Ε: 'Έ', Η: 'Ή', Ι: 'Ί', Ο: 'Ό', Υ: 'Ύ', Ω: 'Ώ' };
const LOOK = { A: 'Α', B: 'Β', E: 'Ε', Z: 'Ζ', H: 'Η', I: 'Ι', K: 'Κ', M: 'Μ', N: 'Ν', O: 'Ο', P: 'Ρ', T: 'Τ', Y: 'Υ', X: 'Χ', o: 'ο', v: 'ν' };
const GR = '\\u0370-\\u03ff\\u1f00-\\u1fff';

// Διορθώνει σύμβολα που μοιάζουν με γράμματα και σβήνει αόρατους χαρακτήρες.
export function fixChars(s) {
  s = s.replace(/[\ufb00-\ufb06]/g, c => c.normalize('NFKC'))
    .replace(/[\uf0b7\uf0a7\uf076\uf0d8\uf0fc\uf0a8]/g, '•')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060\ufeff\ue000-\uf8ff]/g, '')
    .replace(/[\u00a0\u2000-\u200a\u202f\u3000]/g, ' ')
    .normalize('NFC');
  if (!new RegExp(`[${GR}]`).test(s)) return s;
  return s
    .replace(new RegExp(`\\u2206(?=[${GR}])|(?<=[${GR}])\\u2206`, 'g'), 'Δ')
    .replace(new RegExp(`\\u00b5(?=[${GR}.])|(?<=[${GR}])\\u00b5`, 'g'), 'μ')
    .replace(/(?<![\p{L}])[\u0384\u00b4'’]([ΑΕΗΙΟΥΩ])(?=\p{L})/gu, (m, c) => ACC[c])
    .replace(/(?<=[Α-Ω])ζ(?=[Α-Ω])|(?<![\p{L}])ζ(?=[Α-Ω.]\s?[Α-Ω])/gu, 'Ζ')
    .replace(new RegExp(`[A-Za-z${GR}]+`, 'g'), w =>
      new RegExp(`[${GR}]`).test(w) && /[A-Za-z]/.test(w) && [...w].every(c => !/[A-Za-z]/.test(c) || LOOK[c])
        ? w.replace(/[A-Za-z]/g, c => LOOK[c]) : w);
}

// Ποσοστό χαρακτήρων που δείχνει χαλασμένη γραμματοσειρά (το κείμενο δεν διαβάζεται).
export function garbage(s) {
  s = s.replace(/\s/g, '');
  return s ? (s.match(/[\u0180-\u0217\u021c-\u02af\ue000-\uf8ff\ufffd\u0000-\u001f\u0080-\u009f]/g) || []).length / s.length : 0;
}

// Ενώνει δύο κομμάτια κειμένου, λύνοντας τον συλλαβισμό στο τέλος της γραμμής.
export function join(a, b) {
  a = a.trimEnd(); b = b.trimStart();
  if (!a || !b) return a + b;
  const m = a.match(/(\p{L})[-\u2010](\*{0,2})$/u), n = b.match(/^(\*{0,2})\p{Ll}/u);
  if (m && n) {
    a = a.slice(0, a.length - 1 - m[2].length);
    return m[2] && n[1] ? a + b.slice(n[1].length) : a + m[2] + b;
  }
  return a + ' ' + b;
}

export const cell = s => s.replace(/\s*\n+\s*/g, '<br>').replace(/\s+/g, ' ').trim().replace(/\\?\|/g, '\\|');

export function table(rows) {
  rows = rows.filter(r => r.some(c => c.trim()));
  if (!rows.length) return '';
  const n = Math.max(...rows.map(r => r.length));
  const line = r => '| ' + Array.from({ length: n }, (_, i) => cell(r[i] || '')).join(' | ') + ' |';
  return [line(rows[0]), '|' + ' --- |'.repeat(n), ...rows.slice(1).map(line)].join('\n');
}

// Τελικό καθάρισμα. Δεν πειράζει τις εσοχές ούτε τα κενά «........» των ασκήσεων.
export function tidy(md) {
  return md.replace(/\r\n?/g, '\n').split('\n').map(l => {
    l = l.replace(/[ \t]+$/, '').replace(/\*\*(\s*)\*\*/g, '$1');
    const toc = l.match(/^(?!\s*\|)(\s*)(.*?\p{L}.*?)\s*[.…·_]{4,}\s*(\d{1,4})$/u);
    if (toc) return `${toc[1]}- ${toc[2].replace(/^[-•]\s*/, '')} (${toc[3]})`;
    return l.replace(/\.{16,}/g, '............').replace(/_{16,}/g, '____________');
  }).join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

// Συχνά λάθη του OCR: ελληνικές λέξεις γραμμένες με λατινικά γράμματα.
const MIX = { Kal: 'και', Kat: 'και', kal: 'και', va: 'να', yia: 'για', Ta: 'Τα', ta: 'τα', To: 'Το', to: 'το', O: 'Ο', o: 'ο', H: 'Η', TO: 'ΤΟ', TA: 'ΤΑ', KAI: 'ΚΑΙ', NA: 'ΝΑ', Tou: 'του', TOU: 'του', TOV: 'τον', tov: 'τον', Tov: 'τον' };
export function ocrWords(words) {
  const s = words.join(''), g = (s.match(/[\u0370-\u03ff\u1f00-\u1fff]/g) || []).length, l = (s.match(/[A-Za-z]/g) || []).length;
  if (g < l * 2) return words;
  return words.map((w, i) => { const m = w.match(/^([«("]*)([A-Za-z]+)([\s\S]*)$/), r = m && MIX[m[2]]; if (!r) return w; const up = i === 0 || /[.;!:]$/.test(words[i - 1]); return m[1] + (up ? r[0].toUpperCase() + r.slice(1) : r) + m[3]; });
}
