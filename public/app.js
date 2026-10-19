// UI: reads the form, calls the pure rules module, renders. State in localStorage and the URL hash.
import { decide, selfTest, EU, SOURCES, KINDS, AS_OF, LINK_BASE, UK_RATE, isEU, countryName } from './rules.js';
import { TEXT } from './i18n.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const STORE = 'hmsk-vat-helper-v1';
const DEFAULTS = { seller: 'DE', client: 'FR', b2b: true, kind: 'consulting', small: false, under10k: false };
const SELLERS = [...Object.keys(EU), 'GB'];
const CLIENTS = [...Object.keys(EU), 'GB', 'XX'];

let lang = pickLang();
let state = loadState();
let last = null;

function pickLang() {
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'de' || q === 'en') return q;
  try { const s = localStorage.getItem(STORE + '-lang'); if (s === 'de' || s === 'en') return s; } catch {}
  return (navigator.language || '').toLowerCase().startsWith('de') ? 'de' : 'en';
}
const t = () => TEXT[lang];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = n => (lang === 'de' ? String(n).replace('.', ',') : String(n)) + ' %';

// ---------- state <-> hash / storage ----------
function sanitize(raw) {
  const o = { ...DEFAULTS };
  if (!raw || typeof raw !== 'object') return o;
  if (SELLERS.includes(raw.seller)) o.seller = raw.seller;
  if (CLIENTS.includes(raw.client)) o.client = raw.client;
  if (KINDS.includes(raw.kind)) o.kind = raw.kind;
  for (const k of ['b2b', 'small', 'under10k']) if (raw[k] !== undefined) o[k] = raw[k] === true || raw[k] === '1' || raw[k] === 1;
  return o;
}
function toHash(o) {
  const p = new URLSearchParams({ seller: o.seller, client: o.client, kind: o.kind });
  for (const k of ['b2b', 'small', 'under10k']) p.set(k, o[k] ? '1' : '0');
  return p.toString();
}
function loadState() {
  const h = location.hash.slice(1);
  if (h.includes('=')) return sanitize(Object.fromEntries(new URLSearchParams(h)));
  try { const s = localStorage.getItem(STORE); if (s) return sanitize(JSON.parse(s)); } catch {}
  return sanitize(null);
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch {}
  history.replaceState(null, '', location.pathname + location.search + '#' + toHash(state));
}

// ---------- static texts ----------
function applyTexts() {
  const T = t();
  document.documentElement.lang = lang;
  document.title = T.title;
  for (const el of $$('[data-t]')) {
    const v = T[el.dataset.t];
    if (typeof v === 'string') el.textContent = v;
  }
  $('#langBtn').setAttribute('aria-label', T.langSwitchLabel);
  const de = lang === 'de';
  $('#lnkHome').href = $('#lnkHome2').href = LINK_BASE + (de ? '/de/tools/vat-helper/' : '/tools/vat-helper/');
  $('#lnkImprint').href = LINK_BASE + (de ? '/impressum/' : '/imprint/');
  $('#lnkPrivacy').href = LINK_BASE + (de ? '/datenschutz/' : '/privacy/');
  $('#lnkInvoice').href = LINK_BASE + '/apps/invoice/?utm_source=vat-helper&utm_medium=app&utm_campaign=vat-helper-invoice';

  const byName = codes => codes.map(c => [c, countryName(c, lang)]).sort((a, b) => a[1].localeCompare(b[1], lang));
  const opts = list => list.map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join('');
  const others = byName(Object.keys(EU).filter(c => c !== 'DE'));
  $('#seller').innerHTML = `<optgroup label="${esc(T.grpMain)}">${opts([['DE', countryName('DE', lang)], ['GB', countryName('GB', lang)]])}</optgroup>`
    + `<optgroup label="${esc(T.grpEu)}">${opts(others)}</optgroup>`;
  $('#client').innerHTML = `<optgroup label="${esc(T.grpMain)}">${opts([['DE', countryName('DE', lang)], ['GB', countryName('GB', lang)]])}</optgroup>`
    + `<optgroup label="${esc(T.grpEu)}">${opts(others)}</optgroup>`
    + `<option value="XX">${esc(T.outside)}</option>`;

  $('#asOf').textContent = T.asOf(AS_OF);
  $('#assumptions').innerHTML = T.assumptions.map(a => `<li>${esc(a)}</li>`).join('');
  $('#sources').innerHTML = T.src.map(([label, key]) => `<li><a href="${esc(SOURCES[key])}" rel="noopener" target="_blank">${esc(label)}</a></li>`).join('');
  $('#ratesTbl').innerHTML = byName(Object.keys(EU)).map(([c, n]) => `<tr><td>${esc(n)}</td><td class="n">${pct(EU[c][0])}</td></tr>`).join('')
    + `<tr><td>${esc(T.ratesUK)}</td><td class="n">${pct(UK_RATE)}</td></tr>`;

  const st = selfTest();
  $('#selfTest').innerHTML = st.failed.length
    ? `<b class="bad">${esc(T.selfTestFail)}</b> ${st.failed.map(esc).join('; ')}`
    : esc(T.selfTest(st.passed, st.total));
  $('#selfTest').classList.toggle('bad', st.failed.length > 0);
}

// ---------- form <-> state ----------
function fillForm() {
  $('#seller').value = state.seller;
  $('#client').value = state.client;
  $('#small').checked = state.small;
  $('#under10k').checked = state.under10k;
  for (const el of $$('input[name=b2b]')) el.checked = el.value === (state.b2b ? '1' : '0');
  for (const el of $$('input[name=kind]')) el.checked = el.value === state.kind;
}
function readForm() {
  state = sanitize({
    seller: $('#seller').value, client: $('#client').value, kind: ($('input[name=kind]:checked') || {}).value,
    b2b: ($('input[name=b2b]:checked') || { value: '1' }).value === '1', small: $('#small').checked, under10k: $('#under10k').checked,
  });
}

// ---------- render ----------
function render() {
  const T = t(), f = $('#form'), s = state;
  const showSmall = s.seller === 'DE' || s.seller === 'GB';
  const showMicro = isEU(s.seller) && isEU(s.client) && s.seller !== s.client && !s.b2b && (s.kind === 'digital' || s.kind === 'goods');
  f.dataset.small = showSmall ? '1' : '0';
  f.dataset.micro = showMicro ? '1' : '0';
  $('#smallLbl').textContent = s.seller === 'GB' ? T.smallGB : T.smallDE;
  const input = { ...s, small: showSmall && s.small, under10k: showMicro && s.under10k };
  $('#cmdArgs').textContent = `--seller ${s.seller} --client ${s.client === 'XX' ? 'non-eu' : s.client} --${s.b2b ? 'b2b' : 'b2c'} --${s.kind}`;

  const r = last = decide(input);
  const v = $('#verdict');
  v.textContent = T.verdict[r.verdict](r.rate ? pct(r.rate) : '');
  v.dataset.v = r.verdict;
  $('#kvRate').textContent = r.rate === null ? '?' : pct(r.rate) + (r.rateCountry && r.verdict === 'charge' ? ` · ${countryName(r.rateCountry, lang)}` : '');
  $('#kvRc').textContent = r.verdict === 'check' ? '?' : r.reverseCharge ? T.yes : T.no;
  const idTxt = { vies: T.idVies, hmrc: T.idHmrc, proof: T.idProof };
  const idHref = { vies: SOURCES.vies, hmrc: SOURCES.hmrcCheck };
  $('#kvId').innerHTML = r.vatIdCheck
    ? (idHref[r.vatIdCheck] ? `<a href="${idHref[r.vatIdCheck]}" target="_blank" rel="noopener">${esc(idTxt[r.vatIdCheck])} ↗</a>` : esc(idTxt[r.vatIdCheck]))
    : esc(r.verdict === 'check' ? '?' : T.idNone);
  const idNotes = [];
  if (r.bothIds) idNotes.push(esc(T.bothIds));
  if (r.vatIdCheck === 'vies' && s.seller === 'DE') idNotes.push(`${esc(T.idViesDE)} <a href="${SOURCES.evatr}" target="_blank" rel="noopener">eVatR ↗</a>`);
  $('#idNote').hidden = !idNotes.length;
  $('#idNote').innerHTML = idNotes.join(' ');

  $('#noteBlock').hidden = !r.note;
  if (r.note) { $('#noteDe').textContent = r.note.de; $('#noteEn').textContent = r.note.en; }
  $('#askBlock').hidden = !r.ask.length;
  $('#ask').innerHTML = r.ask.map(a => `<li>${esc(a[lang])}</li>`).join('');
  $('#why').innerHTML = r.why.map(a => `<li>${esc(a[lang])}</li>`).join('');
  $('#todoBlock').hidden = !r.todo.length;
  $('#todo').innerHTML = r.todo.map(a => `<li>${esc(a[lang])}</li>`).join('');
  const labels = Object.fromEntries(T.src.map(([l, k]) => [k, l]));
  $('#refs').innerHTML = r.refs.map(k => `<li><a href="${esc(SOURCES[k])}" target="_blank" rel="noopener">${esc(labels[k] || k)}</a></li>`).join('');
  $('#copyMsg').textContent = '';
  save();
}

// ---------- copy ----------
async function copy(text, msg) {
  try {
    await navigator.clipboard.writeText(text);
    return flash(msg || t().copied);
  } catch {}
  // Fallback for browsers or frames without the async clipboard API
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  ta.remove();
  flash(ok ? msg || t().copied : t().copyFail);
}
function flash(m) {
  const el = $('#copyMsg');
  el.textContent = m;
  clearTimeout(flash.tm);
  flash.tm = setTimeout(() => { el.textContent = ''; }, 2500);
}

// ---------- events ----------
$('#form').addEventListener('input', () => { readForm(); render(); });
$('#form').addEventListener('change', () => { readForm(); render(); });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-copy]');
  if (!b || !last || !last.note) return;
  const k = b.dataset.copy;
  copy(k === 'both' ? `${last.note.de}\n${last.note.en}` : last.note[k]);
});
$('#langBtn').addEventListener('click', () => {
  lang = lang === 'de' ? 'en' : 'de';
  try { localStorage.setItem(STORE + '-lang', lang); } catch {}
  applyTexts(); fillForm(); render();
});
$('#shareBtn').addEventListener('click', () => copy(location.href, t().shareDone));
$('#resetBtn').addEventListener('click', () => { state = sanitize(null); fillForm(); render(); });

applyTexts();
fillForm();
render();
