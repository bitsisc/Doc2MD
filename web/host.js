// Σύνδεση με το περιβάλλον: το πρόγραμμα των Windows ή ένας απλός browser.
const native = new URLSearchParams(location.search).has('native');
const call = async (name, body) => {
  const r = await fetch('api/' + name, { method: 'POST', body: JSON.stringify(body || {}) });
  const d = await r.json(); if (d.error) throw new Error(d.error); return d;
};
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* δεν επιτρέπεται */ } } };

export const host = native ? {
  native,
  save: (name, text) => call('save', { name, text }),
  open: url => call('open', { url }),
  getLang: () => call('lang').then(d => d.lang, () => null),
  setLang: lang => call('lang', { lang }).catch(() => {}),
} : {
  native,
  async save(name, text) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  },
  getLang: async () => store.get('doc2md-lang'),
  setLang: l => store.set('doc2md-lang', l),
};
