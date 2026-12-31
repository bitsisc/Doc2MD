import { TEXT } from './i18n.js';
import { LANGUAGES, SVG_FLAGS } from './flags.js';
import { convert, ACCEPT } from './convert/index.js';
import { host } from './host.js';

const $ = id => document.getElementById(id);
let lang = 'el', job = null, fileName = '';
const t = k => TEXT[lang][k];

/* Γλώσσα */
function setLang(code, keep) {
  if (!TEXT[code]) return;
  lang = code; document.documentElement.lang = code;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  for (const e of document.querySelectorAll('[data-a]')) e.setAttribute('aria-label', t(e.dataset.a));
  const l = LANGUAGES.find(l => l.code === code);
  $('current-flag').innerHTML = SVG_FLAGS[l.country]; $('current-lang-name').textContent = l.name;
  for (const b of $('lang-grid').children) b.classList.toggle('active', b.dataset.code === code);
  $('error').hidden = true;
  if (keep) host.setLang(code);
}
for (const l of LANGUAGES) {
  const b = document.createElement('button');
  b.className = 'lang-tile'; b.dataset.code = l.code; b.title = l.name; b.setAttribute('aria-label', l.name); b.innerHTML = SVG_FLAGS[l.country];
  b.onclick = () => { setLang(l.code, true); $('lang-modal').close(); };
  $('lang-grid').append(b);
}
$('lang-btn').onclick = () => $('lang-modal').showModal();
$('close-lang-btn').onclick = () => $('lang-modal').close();
$('kidmedia-link').onclick = e => { if (host.native) { e.preventDefault(); host.open(e.currentTarget.href); } };

/* Μετατροπή */
const ERR = { doc: 'errDoc', format: 'errFormat', password: 'errPassword', empty: 'errEmpty' };
async function run(file) {
  if (!file || job) return;
  job = new AbortController(); $('error').hidden = true;
  $('bar').removeAttribute('value'); $('page-text').textContent = '\u00a0';
  $('loading-modal').showModal();
  try {
    const md = await convert(file, {
      signal: job.signal,
      onProgress(n, m) { if (m > 1) { $('bar').max = m; $('bar').value = n; $('page-text').textContent = t('page').replace('{n}', n).replace('{m}', m); } },
    });
    fileName = file.name.replace(/\.[^.]+$/, '') || 'document';
    $('file-name').textContent = file.name; $('markdown-output').value = md;
    $('loading-modal').close(); $('preview-modal').showModal();
    $('markdown-output').scrollTop = 0; $('markdown-output').setSelectionRange(0, 0);
  } catch (e) {
    $('loading-modal').close();
    if (e.code !== 'aborted') { console.error(e.cause || e); $('error').textContent = t(ERR[e.code] || 'errBroken'); $('error').hidden = false; }
  } finally { job = null; }
}
const stop = () => job?.abort();
$('stop-btn').onclick = stop;
$('loading-modal').addEventListener('cancel', e => { e.preventDefault(); stop(); });

const input = $('file-input'), zone = $('drop-zone');
input.accept = ACCEPT;
input.onchange = () => { const f = input.files[0]; input.value = ''; run(f); };
zone.onclick = e => { if (e.target !== input) input.click(); };
let depth = 0;
const over = on => zone.classList.toggle('dragover', on);
addEventListener('dragenter', e => { e.preventDefault(); depth++; over(true); });
addEventListener('dragover', e => e.preventDefault());
addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; over(false); } });
addEventListener('drop', e => { e.preventDefault(); depth = 0; over(false); if (!document.querySelector('dialog[open]')) run(e.dataTransfer.files[0]); });

/* Αποτέλεσμα */
$('close-preview-x').onclick = $('close-preview-btn').onclick = () => $('preview-modal').close();
$('copy-btn').onclick = async () => {
  const a = $('markdown-output');
  try { await navigator.clipboard.writeText(a.value); } catch { a.select(); document.execCommand('copy'); }
  $('copy-text').textContent = t('copied'); clearTimeout($('copy-btn').tm);
  $('copy-btn').tm = setTimeout(() => { $('copy-text').textContent = t('copyBtn'); }, 1800);
};
$('save-md-btn').onclick = async () => {
  $('save-md-btn').disabled = true;
  try { await host.save(fileName + '.md', $('markdown-output').value); } catch (e) { alert(e.message); } finally { $('save-md-btn').disabled = false; }
};

setLang(lang); host.getLang().then(c => c && setLang(c));
