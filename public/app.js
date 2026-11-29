// unlocked front-end (geen framework, hash-routing)
const $app = document.getElementById('app');
const state = { meta: null, user: JSON.parse(localStorage.getItem('unlocked_user') || localStorage.getItem('plekje_user') || 'null') };
const filters = { q: '', type: '', occasion: '', guests: '', date: '', start: '', end: '', maxPrice: '', sort: '' };

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = n => new Intl.NumberFormat('nl-BE', { style: 'currency', currency: 'EUR' }).format(n || 0);
const fmtDate = d => new Date(d + 'T12:00:00').toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
const today = () => new Date().toISOString().slice(0, 10);
const initials = n => (n || '?').split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase();
const typeOf = id => state.meta.types.find(t => t.id === id) || { label: id, icon: '📍' };
const label = (list, id) => (state.meta[list].find(x => x.id === id) || {}).label || id;
const kindOf = k => (state.meta.spaceKinds || []).find(x => x.key === k) || { key: k, label: k };
const guessKind = (type, amenities = []) => type === 'tuin' ? 'buiten' : ['living', 'bureau'].includes(type) ? 'bemeubeld' : (amenities.includes('verwarming') || ['kelder', 'keuken', 'zaal'].includes(type)) ? 'verwarmd' : 'onverwarmd';
// richtprijs per uur uit de tabel (oppervlakte × soort ruimte)
const sizeRow = (A, size) => { const i = A.sizes.findIndex(x => size <= x); return i < 0 ? A.sizes.length : i; };
const sizeLabel = (A, i) => i === 0 ? `0–${A.sizes[0]} m²` : i < A.sizes.length ? `${A.sizes[i - 1]}–${A.sizes[i]} m²` : `${A.sizes[A.sizes.length - 1]} m² +`;
const adviceFor = (kind, size) => { const A = state.meta.settings.advice; return A.prices[kind]?.[sizeRow(A, Number(size) || 0)] ?? 0; };
// zelfde regels als quote() in server.js, voor voorbeelden en simulaties
function calcFees(s, base, cleaning = 0, club = false) {
  const sub = base + cleaning; const split = s.feeModel === 'split';
  const gf = split && !club ? Math.max(sub * s.guestFeePct / 100, Number(s.guestFeeMin) || 0) : 0;
  const vat = gf * (s.vatOnFeesPct || 0) / 100;
  const hf = sub * (split ? s.hostFeePct : s.hostOnlyFeePct) / 100;
  const prot = 0; // geen schadefonds meer, wel een optionele borg
  return { sub, gf, vat, hf, prot, guestTotal: sub + gf + vat + prot, hostPayout: sub - hf, platform: gf + hf + prot };
}
// prijsadvies: richtprijs uit de tabel + extra's per boeking
function priceAdvice(kind, sizeM2, amenities = []) {
  const A = state.meta.settings.advice;
  const size = Number(sizeM2) || 0;
  const row = size ? sizeRow(A, size) : 1;
  const hourly = A.prices[kind]?.[row] ?? 0;
  const lines = [`${kindOf(kind).label}, ${size ? `${size} m² (rij ${sizeLabel(A, row)})` : `${sizeLabel(A, row)} (vul de oppervlakte in voor een preciezer advies)`}: <b>± ${eur(hourly)}</b> per uur`];
  let perBooking = 0;
  for (const a of amenities) if (A.perBooking[a]) { perBooking += A.perBooking[a]; lines.push(`${label('amenities', a)}: +${eur(A.perBooking[a])} per boeking`); }
  return { hourly, perBooking, lines, functions: A.functions };
}
// de richtprijzentabel zelf, voor de pitchpagina en "Hoe werkt het"
function adviceTable() {
  const A = state.meta.settings.advice; const K = state.meta.spaceKinds;
  return `<div class="tablewrap"><table class="list money advtable"><tr><th>Oppervlakte</th>${K.map(k => `<th>${esc(k.label)}</th>`).join('')}</tr>
    ${[...A.sizes, null].map((_, i) => `<tr><td>${sizeLabel(A, i)}</td>${K.map(k => `<td>± ${eur(A.prices[k.key][i]).replace(',00', '')}</td>`).join('')}</tr>`).join('')}</table></div>`;
}
// voorbeelden van een boeking, berekend uit de tabel
const PRICE_EXAMPLES = [['tuin', 'buiten', 75, 3], ['living', 'bemeubeld', 45, 4], ['werkplaats', 'onverwarmd', 75, 4], ['zaal', 'verwarmd', 110, 5]];
const pctTxt = p => (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '%';
const depositText = (d, s) => `Borg van ${eur(d)}: wordt bij de boeking vastgehouden op je kaart (niet afgeschreven) en ${s.depositReleaseHours || 48} uur na afloop vrijgegeven, tenzij de verhuurder schade of een vuile ruimte meldt.`;
const restrictionOf = id => (state.meta.restrictions || []).find(x => x.id === id) || { label: id, icon: '⛔' };
const baseRulesHtml = () => `<ul class="rules">${(state.meta.baseRules || []).map(r => `<li><span class="ri">${r.icon}</span><div><b>${esc(r.title)}</b><div class="meta">${esc(r.text)}</div></div></li>`).join('')}</ul>`;
const PALETTE = { living: '#f3d9c6', tuin: '#cfe8c9', werkplaats: '#e5dccb', zaal: '#f6d2dd', kelder: '#d6d3ea', zolder: '#f1e6c2', garage: '#d7e1e6', keuken: '#f7dfc0', bureau: '#d3e6ef' };
function thumb(l, cls = 'thumb') {
  if (l.image) return `<div class="${cls}" style="background-image:url('${esc(l.image)}')"></div>`;
  const c = PALETTE[l.type] || '#e8e8e8';
  return `<div class="${cls} ph" style="background:linear-gradient(140deg,${c},#ffffff)">${typeOf(l.type).icon}</div>`;
}
function timeOptions(sel) { let o = '<option value="">--:--</option>'; for (let h = 6; h <= 23; h++) for (const m of ['00', '30']) { const v = `${String(h).padStart(2, '0')}:${m}`; o += `<option ${sel === v ? 'selected' : ''}>${v}</option>`; } o += `<option value="23:59" ${sel === '23:59' ? 'selected' : ''}>24:00</option>`; return o; }

async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(state.user ? { 'X-User-Id': state.user.id } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Er ging iets mis.');
  return data;
}
function toast(msg, err) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = 'toast' + (err ? ' err' : '');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), 3200);
}
function setUser(u) { state.user = u; localStorage.setItem('unlocked_user', JSON.stringify(u)); renderUserbox(); }

// ---------- login ----------
function requireLogin(then) {
  if (state.user) return then();
  showLogin(then);
}
async function showLogin(then, switching = false) {
  const users = await api('/users');
  const m = document.getElementById('modal');
  m.innerHTML = `<div class="modal-box">
    <h2>${switching ? 'Wissel van account' : 'Inloggen of registreren'}</h2>
    <p class="note">Prototype: geen wachtwoord nodig. Een nieuw e-mailadres maakt meteen een account aan.</p>
    <form id="loginForm">
      <label class="field"><span>Naam</span><input name="name" required></label>
      <label class="field"><span>E-mail</span><input name="email" type="email" required></label>
      <button class="btn block">Doorgaan</button>
    </form>
    <p class="note" style="margin-top:16px">${switching ? 'Kies een ander demo-account:' : 'Of probeer een demo-account:'}</p>
    <div class="chips">${users.filter(u => !state.user || u.id !== state.user.id).map(u => `<button class="chip" data-email="${esc(u.email)}" data-name="${esc(u.name)}">${esc(u.name)}</button>`).join('')}</div>
    <button class="btn secondary small" id="closeModal">Annuleren</button></div>`;
  m.classList.remove('hidden');
  const finish = async (name, email) => {
    try { setUser(await api('/login', { method: 'POST', body: { name, email } })); m.classList.add('hidden'); toast(`Welkom, ${state.user.name.split(' ')[0]}!`); then && then(); }
    catch (e) { toast(e.message, true); }
  };
  m.querySelector('#loginForm').onsubmit = e => { e.preventDefault(); const f = new FormData(e.target); finish(f.get('name'), f.get('email')); };
  m.querySelectorAll('[data-email]').forEach(b => b.onclick = () => finish(b.dataset.name, b.dataset.email));
  m.querySelector('#closeModal').onclick = () => m.classList.add('hidden');
  m.onclick = e => { if (e.target === m) m.classList.add('hidden'); };
}
function renderUserbox() {
  const box = document.getElementById('userbox');
  if (!state.user) { box.innerHTML = `<button class="btn secondary small" id="loginBtn">Inloggen</button>`; box.querySelector('#loginBtn').onclick = () => showLogin(route); return; }
  box.innerHTML = `<div class="menu"><button class="userbtn" id="userBtn"><span class="avatar">${initials(state.user.name)}</span>${esc(state.user.name.split(' ')[0])}</button>
    <div class="menu-pop hidden" id="userMenu">
      <a href="#/boekingen">Mijn boekingen</a><a href="#/mijn-ruimtes">Mijn ruimtes</a><a href="#/plaatsen">Nieuwe ruimte plaatsen</a><a href="#/vereniging">Verenigingsabonnement${state.user.club ? ' ✓' : ''}</a>
      <button id="switchUser">Wissel van account</button><button id="logout">Uitloggen</button></div></div>`;
  const pop = box.querySelector('#userMenu');
  box.querySelector('#userBtn').onclick = e => { e.stopPropagation(); pop.classList.toggle('hidden'); };
  document.addEventListener('click', () => pop.classList.add('hidden'));
  box.querySelector('#switchUser').onclick = () => showLogin(() => { renderUserbox(); route(); }, true);
  box.querySelector('#logout').onclick = () => { localStorage.removeItem('unlocked_user'); state.user = null; renderUserbox(); location.hash = '#/'; };
}

// ---------- pagina: home / zoeken ----------
async function pageHome() {
  const m = state.meta;
  $app.innerHTML = `
  <section class="hero">
    <h1>Een plek voor je plan, bij iemand in de buurt.</h1>
    <p>Huur een living, tuin, werkplaats of kelderbar per uur. Voor je vereniging, een workshop, een verjaardag of om met vrienden de match te kijken. Verhuurders verdienen iets bij met ruimte die anders leeg staat.</p>
    <form class="searchbar" id="searchForm">
      <label>Waar of wat<input name="q" placeholder="bv. Gent, beamer, tuin" value="${esc(filters.q)}"></label>
      <label>Datum<input type="date" name="date" min="${today()}" value="${esc(filters.date)}"></label>
      <label>Van – tot<span style="display:flex;gap:4px"><select name="start">${timeOptions(filters.start)}</select><select name="end">${timeOptions(filters.end)}</select></span></label>
      <label>Personen<input type="number" name="guests" min="1" placeholder="aantal" value="${esc(filters.guests)}"></label>
      <label>Type<select name="type"><option value="">Alle</option>${m.types.map(t => `<option value="${t.id}" ${filters.type === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}</select></label>
      <button class="btn accent">Zoeken</button>
    </form>
  </section>
  <div class="chips" id="occasions">
    <button class="chip ${!filters.occasion ? 'active' : ''}" data-o="">Alles</button>
    ${m.occasions.map(o => `<button class="chip ${filters.occasion === o.id ? 'active' : ''}" data-o="${o.id}">${o.icon} ${o.label}</button>`).join('')}
  </div>
  <div class="toolbar"><div id="count" class="meta"></div>
    <div>Max prijs/u <select id="maxPrice"><option value="">geen</option>${[10, 15, 20, 25, 35, 50].map(p => `<option ${String(p) === filters.maxPrice ? 'selected' : ''}>${p}</option>`).join('')}</select>
    Sorteer <select id="sort"><option value="">Nieuwste</option><option value="prijs" ${filters.sort === 'prijs' ? 'selected' : ''}>Laagste prijs</option><option value="score" ${filters.sort === 'score' ? 'selected' : ''}>Beste score</option><option value="capaciteit" ${filters.sort === 'capaciteit' ? 'selected' : ''}>Meeste plaats</option></select></div></div>
  <div class="grid" id="results"></div>`;
  $app.querySelector('#searchForm').onsubmit = e => { e.preventDefault(); Object.assign(filters, Object.fromEntries(new FormData(e.target))); loadResults(); };
  $app.querySelectorAll('#occasions .chip').forEach(c => c.onclick = () => { filters.occasion = c.dataset.o; $app.querySelectorAll('#occasions .chip').forEach(x => x.classList.toggle('active', x === c)); loadResults(); });
  $app.querySelector('#sort').onchange = e => { filters.sort = e.target.value; loadResults(); };
  $app.querySelector('#maxPrice').onchange = e => { filters.maxPrice = e.target.value; loadResults(); };
  loadResults();
}
async function loadResults() {
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  const list = await api('/listings?' + qs);
  const res = document.getElementById('results'); if (!res) return;
  document.getElementById('count').textContent = `${list.length} ruimte${list.length === 1 ? '' : 's'} gevonden` + (filters.date && filters.start && filters.end ? ` · vrij op ${fmtDate(filters.date)} van ${filters.start} tot ${filters.end}` : '');
  res.innerHTML = list.length ? list.map(cardHtml).join('') : `<div class="empty" style="grid-column:1/-1">Geen ruimtes gevonden. Probeer andere filters, of <a href="#/plaatsen">verhuur zelf je ruimte</a>.</div>`;
}
function cardHtml(l) {
  return `<a class="card" href="#/ruimte/${l.id}">
    <div style="position:relative">${thumb(l)}<span class="badge">${typeOf(l.type).icon} ${esc(typeOf(l.type).label)}</span>${l.instantBook ? '<span class="badge instant">⚡ Direct boeken</span>' : ''}</div>
    <div class="card-body">
      <div class="row"><div class="meta">${esc(l.city)}${l.area ? ' · ' + esc(l.area) : ''}</div>${l.rating.avg ? `<span class="stars">★ ${l.rating.avg.toFixed(1)}</span>` : '<span class="meta">Nieuw</span>'}</div>
      <p class="card-title">${esc(l.title)}</p>
      <div class="row"><span class="meta">tot ${l.capacity} pers.</span><span class="price"><b>${eur(l.pricePerHour)}</b> / uur</span></div>
    </div></a>`;
}

// ---------- pagina: detail + boeken ----------
async function pageListing(id) {
  let l; try { l = await api('/listings/' + id); } catch (e) { $app.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  const s = state.meta.settings;
  const own = state.user && state.user.id === l.hostId;
  $app.innerHTML = `
  <a href="#/" class="meta">← Terug naar zoeken</a>
  <h1 style="margin-top:10px">${esc(l.title)}</h1>
  <div class="meta">${l.rating.avg ? `<span class="stars">★ ${l.rating.avg.toFixed(1)}</span> · ${l.rating.count} beoordeling${l.rating.count === 1 ? '' : 'en'} · ` : ''}${esc(l.city)}${l.area ? ', ' + esc(l.area) : ''}</div>
  <div class="detail" style="margin-top:16px">
    <div>
      ${thumb(l, 'hero-img')}
      <div class="hostbox"><span class="avatar">${initials(l.host?.name)}</span><div><b>Verhuurd door ${esc(l.host?.name)}</b><div class="meta">Lid sinds ${l.host?.since || ''}</div></div></div>
      <div class="facts">
        <div>${typeOf(l.type).icon} ${esc(typeOf(l.type).label)}</div><div>👥 tot ${l.capacity} personen</div>
        ${l.sizeM2 ? `<div>📐 ${l.sizeM2} m²</div>` : ''}<div>🕘 ${esc(l.openFrom)} – ${l.openUntil === '23:59' ? '24:00' : esc(l.openUntil)}</div><div>⏱️ min. ${l.minHours} uur</div>
        ${l.instantBook ? '<div>⚡ Direct boeken</div>' : '<div>✉️ Op aanvraag</div>'}
      </div>
      <div class="section"><h3>Over deze ruimte</h3><p style="white-space:pre-line">${esc(l.description)}</p></div>
      <div class="section"><h3>✅ Wat mag hier</h3><div class="chips">${(l.occasions || []).map(o => `<span class="chip">${state.meta.occasions.find(x => x.id === o)?.icon || ''} ${esc(label('occasions', o))}</span>`).join('') || '<span class="meta">Niet opgegeven</span>'}</div></div>
      ${(l.restrictions || []).length ? `<div class="section"><h3>⛔ Wat mag niet</h3><div class="chips">${l.restrictions.map(r => `<span class="chip no">${restrictionOf(r).icon} ${esc(restrictionOf(r).label)}</span>`).join('')}</div></div>` : ''}
      <div class="section"><h3>Voorzieningen</h3><ul class="amen">${(l.amenities || []).map(a => `<li>${esc(label('amenities', a))}</li>`).join('') || '<li>Niet opgegeven</li>'}</ul></div>
      <div class="section"><h3>Huisregels van de verhuurder</h3>
        <ul class="amen plain"><li>🪪 Huurder minstens ${l.minAge || 18} jaar</li>${l.quietFrom ? `<li>🤫 Stil vanaf ${esc(l.quietFrom)}</li>` : ''}</ul>
        ${l.rules ? `<p style="white-space:pre-line">${esc(l.rules)}</p>` : ''}</div>
      <div class="section"><h3>Basisregels van unlocked</h3><p class="note" style="margin-top:0">Deze regels gelden bij elke boeking.</p>${baseRulesHtml()}</div>
      <div class="section"><h3>Annulering, borg & bescherming</h3>
        <p class="note">Gratis annuleren tot 48 uur voor de start. ${l.deposit ? depositText(l.deposit, s) : 'Geen borg voor deze ruimte.'}</p></div>
      <div class="section"><h3>Beoordelingen</h3>${l.reviews.length ? l.reviews.map(r => `<div class="review"><div class="row"><b>${esc(r.author)}</b><span class="stars">${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</span></div><div class="meta">${fmtDate(r.date)}</div><p style="margin:.4em 0 0">${esc(r.text)}</p></div>`).join('') : '<p class="meta">Nog geen beoordelingen.</p>'}</div>
    </div>
    <aside class="bookbox">
      <div class="row"><span><b style="font-size:1.4rem">${eur(l.pricePerHour)}</b> / uur</span>${l.cleaningFee ? `<span class="meta">+ ${eur(l.cleaningFee)} schoonmaak</span>` : ''}</div>
      ${l.spaceKind ? `<p class="note" style="margin:4px 0 0">${(() => { const a = priceAdvice(l.spaceKind, l.sizeM2, []); return `${l.pricePerHour < a.hourly * 0.8 ? '✓ Onder' : l.pricePerHour <= a.hourly * 1.2 ? '✓ In lijn met' : 'Hoger dan'} de richtprijs van unlocked voor deze ruimte: ± ${eur(a.hourly)} per uur.`; })()} Een hele dag kost nooit meer dan ${state.meta.settings.maxBilledHours} uur huur.</p>` : ''}
      ${!own && l.acceptsOffers !== false ? `<p class="note" style="margin:4px 0 0">💬 Te duur? Je kan een bod doen vanaf ${eur(Math.ceil(l.pricePerHour * (l.minOfferPct || 70) / 50) / 2)} per uur.</p>` : ''}
      ${own ? `<p class="note">Dit is je eigen ruimte.</p><a class="btn block secondary" href="#/bewerk/${l.id}">Ruimte bewerken</a>` : `
      <form id="bookForm" style="margin-top:14px">
        <label class="field"><span>Datum</span><input type="date" name="date" min="${today()}" value="${esc(filters.date)}" required></label>
        <div class="two"><label class="field"><span>Van</span><select name="start" required>${timeOptions(filters.start || '19:00')}</select></label>
        <label class="field"><span>Tot</span><select name="end" required>${timeOptions(filters.end || '23:00')}</select></label></div>
        <label class="field"><span>Aantal personen</span><input type="number" name="guests" min="1" max="${l.capacity}" value="${Math.min(l.capacity, Number(filters.guests) || 6)}" required></label>
        <label class="field"><span>Waarvoor?</span><select name="occasion" required><option value="">Kies een gelegenheid</option>${(l.occasions || []).map(o => `<option value="${o}" ${filters.occasion === o ? 'selected' : ''}>${state.meta.occasions.find(x => x.id === o)?.icon || ''} ${esc(label('occasions', o))}</option>`).join('')}<option value="anders">Iets anders (beschrijf hieronder)</option></select></label>
        <label class="field"><span>Toelichting voor de verhuurder</span><textarea name="purpose" placeholder="bv. Champions League kijken met 8 vrienden" style="min-height:60px"></textarea></label>
        <label class="agree"><input type="checkbox" name="agree" value="1" required> <span>Ik ben minstens ${l.minAge || 18} jaar en ga akkoord met de <a href="#" id="showRules">basisregels</a> en de huisregels. Ik laat de ruimte achter zoals ik ze vond.</span></label>
        ${l.acceptsOffers !== false ? `<label class="agree"><input type="checkbox" id="doOffer"> <span>Ik wil een bod doen</span></label>
        <label class="field hidden" id="offerField"><span>Jouw bod per uur (€), vraagprijs ${eur(l.pricePerHour)}</span><input type="number" step="0.5" min="${Math.ceil(l.pricePerHour * (l.minOfferPct || 70) / 50) / 2}" max="${l.pricePerHour - 0.5}" name="offerPricePerHour" placeholder="bv. ${Math.round(l.pricePerHour * 0.85 * 2) / 2}"></label>
        <label class="field hidden" id="offerMsgField"><span>Berichtje bij je bod (optioneel)</span><textarea name="offerMessage" placeholder="bv. We zijn een jeugdbeweging en komen elke maand terug." style="min-height:50px"></textarea></label>` : ''}
        <div id="busy"></div>
        <div id="quote"></div>
        <button class="btn accent block" id="bookBtn">${l.instantBook ? 'Nu boeken' : 'Boeking aanvragen'}</button>
        <p class="note" style="text-align:center">${l.instantBook ? 'Je boeking is meteen bevestigd.' : 'De verhuurder bevestigt je aanvraag. Je betaalt pas na bevestiging.'}</p>
      </form>`}
    </aside>
  </div>`;
  if (own) return;
  const f = $app.querySelector('#bookForm');
  const offerBox = f.querySelector('#doOffer');
  if (offerBox) offerBox.onchange = () => {
    f.querySelector('#offerField').classList.toggle('hidden', !offerBox.checked); f.querySelector('#offerMsgField').classList.toggle('hidden', !offerBox.checked);
    if (!offerBox.checked) f.offerPricePerHour.value = '';
    f.querySelector('#bookBtn').textContent = offerBox.checked ? 'Bod uitbrengen' : (l.instantBook ? 'Nu boeken' : 'Boeking aanvragen');
    f.querySelector('#bookBtn').nextElementSibling.textContent = offerBox.checked ? `De verhuurder kan je bod aanvaarden, weigeren of een tegenbod doen. Een bod vervalt na 24 uur.` : (l.instantBook ? 'Je boeking is meteen bevestigd.' : 'De verhuurder bevestigt je aanvraag. Je betaalt pas na bevestiging.');
  };
  const refresh = async () => {
    const d = Object.fromEntries(new FormData(f));
    const busy = l.busy.filter(b => b.date === d.date);
    $app.querySelector('#busy').innerHTML = busy.length ? `<div class="busy">Al bezet op deze dag: ${busy.map(b => `${b.start}–${b.end === '23:59' ? '24:00' : b.end}`).join(', ')}</div>` : '';
    if (!d.start || !d.end) return;
    try {
      const q = await api('/quote', { method: 'POST', body: { listingId: l.id, start: d.start, end: d.end, guests: d.guests, offerPricePerHour: d.offerPricePerHour } });
      $app.querySelector('#quote').innerHTML = breakdownHtml(q, 'guest');
    } catch (e) { $app.querySelector('#quote').innerHTML = `<p class="note" style="color:var(--danger)">${esc(e.message)}</p>`; }
  };
  f.oninput = refresh; refresh();
  f.querySelector('#showRules').onclick = e => { e.preventDefault(); const m = document.getElementById('modal'); m.innerHTML = `<div class="modal-box" style="max-width:560px"><h2>Basisregels van unlocked</h2>${baseRulesHtml()}<button class="btn block" id="okRules">Begrepen</button></div>`; m.classList.remove('hidden'); m.querySelector('#okRules').onclick = () => m.classList.add('hidden'); m.onclick = ev => { if (ev.target === m) m.classList.add('hidden'); }; };
  f.onsubmit = e => {
    e.preventDefault();
    requireLogin(async () => {
      try {
        const bk = await api('/bookings', { method: 'POST', body: { ...Object.fromEntries(new FormData(f)), listingId: l.id } });
        toast(bk.status === 'bevestigd' ? 'Geboekt! 🎉' : bk.status === 'bod' ? 'Je bod is verstuurd naar de verhuurder.' : 'Aanvraag verstuurd naar de verhuurder.');
        location.hash = '#/boekingen';
      } catch (err) { toast(err.message, true); }
    });
  };
}
function breakdownHtml(q, view) {
  const h = q.hours % 1 ? q.hours.toFixed(1).replace('.', ',') : q.hours;
  if (view === 'host') return `<table class="breakdown">
    <tr><td>Huurprijs (${h} u)${q.cleaning ? ' + schoonmaak' : ''}</td><td>${eur(q.subtotal)}</td></tr>
    <tr><td>Platformcommissie verhuurder</td><td>− ${eur(q.hostFee)}</td></tr>
    <tr class="total"><td>Jouw uitbetaling</td><td>${eur(q.hostPayout)}</td></tr></table>`;
  return `<table class="breakdown">
    <tr><td>Huur ${h} uur${q.pricePerHour && q.askingPricePerHour && q.pricePerHour < q.askingPricePerHour ? ` <span class="meta">aan ${eur(q.pricePerHour)}/u (bod)</span>` : ''}${q.billedHours && q.billedHours < q.hours ? ` <span class="meta">(dagprijs: ${q.billedHours} uur aangerekend)</span>` : ''}</td><td>${eur(q.base)}</td></tr>
    ${q.cleaning ? `<tr><td>Schoonmaakkost</td><td>${eur(q.cleaning)}</td></tr>` : ''}
    ${q.guestFee ? `<tr><td>Servicekosten unlocked</td><td>${eur(q.guestFee)}</td></tr>` : q.club ? `<tr><td>Servicekosten <span class="meta">(verenigingsabonnement)</span></td><td>gratis</td></tr>` : ''}
    ${q.vatOnFees ? `<tr><td>Btw op servicekosten</td><td>${eur(q.vatOnFees)}</td></tr>` : ''}
    <tr class="total"><td>Totaal</td><td>${eur(q.guestTotal)}</td></tr>
    ${q.deposit ? `<tr class="muted"><td>Borg (vastgehouden, niet aangerekend)</td><td>${eur(q.deposit)}</td></tr>` : ''}
  </table>`;
}

// ---------- pagina: ruimte plaatsen / bewerken ----------
async function pageListingForm(editId) {
  if (!state.user) { $app.innerHTML = `<div class="panel"><h1>Verhuur je ruimte</h1><p>Heb je een living, tuin, kelder of werkplaats die vaak leeg staat? Zet ze op unlocked en verdien bij.</p><button class="btn" id="li">Log in om te starten</button></div>`; $app.querySelector('#li').onclick = () => showLogin(route); return; }
  const l = editId ? await api('/listings/' + editId) : { type: 'living', minHours: 2, openFrom: '09:00', openUntil: '23:00', amenities: [], occasions: [] };
  const m = state.meta; const s = m.settings;
  $app.innerHTML = `
  <h1>${editId ? 'Ruimte bewerken' : 'Verhuur je ruimte'}</h1>
  <form id="lf">
    <div class="panel"><h3>De basis</h3>
      <label class="field"><span>Titel</span><input name="title" maxlength="90" required value="${esc(l.title)}" placeholder="bv. Gezellige kelderbar met groot scherm"></label>
      <div class="three">
        <label class="field"><span>Type ruimte</span><select name="type">${m.types.map(t => `<option value="${t.id}" ${l.type === t.id ? 'selected' : ''}>${t.icon} ${t.label}</option>`).join('')}</select></label>
        <label class="field"><span>Soort ruimte (voor de richtprijs)</span><select name="spaceKind">${m.spaceKinds.map(k => `<option value="${k.key}" ${(l.spaceKind || guessKind(l.type, l.amenities)) === k.key ? 'selected' : ''}>${esc(k.label)}</option>`).join('')}</select></label>
        <label class="field"><span>Gemeente</span><input name="city" required value="${esc(l.city)}" placeholder="bv. Gent"></label>
        <label class="field"><span>Wijk / deelgemeente</span><input name="area" value="${esc(l.area)}"></label>
      </div>
      <label class="field"><span>Beschrijving</span><textarea name="description" placeholder="Wat maakt je ruimte fijn? Wat is er aanwezig?">${esc(l.description)}</textarea></label>
      <label class="field"><span>Foto (optioneel)</span><input type="file" accept="image/png,image/jpeg,image/webp" id="photo"><input type="hidden" name="image" value="${esc(l.image || '')}"></label>
      <div id="photoPrev">${l.image ? `<img src="${esc(l.image)}" style="max-width:240px;border-radius:10px">` : ''}</div>
    </div>
    <div class="panel"><h3>Capaciteit & beschikbaarheid</h3>
      <div class="three">
        <label class="field"><span>Max. personen</span><input type="number" name="capacity" min="1" required value="${esc(l.capacity)}"></label>
        <label class="field"><span>Oppervlakte (m²)</span><input type="number" name="sizeM2" min="0" value="${esc(l.sizeM2)}"></label>
        <label class="field"><span>Minimum aantal uren</span><input type="number" name="minHours" min="1" value="${esc(l.minHours)}"></label>
        <label class="field"><span>Beschikbaar vanaf</span><select name="openFrom">${timeOptions(l.openFrom)}</select></label>
        <label class="field"><span>Beschikbaar tot</span><select name="openUntil">${timeOptions(l.openUntil)}</select></label>
        <label class="field"><span>Boekingswijze</span><select name="instantBook"><option value="">Op aanvraag (jij bevestigt)</option><option value="1" ${l.instantBook ? 'selected' : ''}>Direct boeken</option></select></label>
      </div>
    </div>
    <div class="panel"><h3>Prijs</h3>
      <div class="three">
        <label class="field"><span>Prijs per uur (€)</span><input type="number" step="0.5" min="1" name="pricePerHour" required value="${esc(l.pricePerHour)}"></label>
        <label class="field"><span>Vaste kost per boeking (€, bv. schoonmaak, beamer)</span><input type="number" step="0.5" min="0" name="cleaningFee" value="${esc(l.cleaningFee || 0)}"></label>
        <label class="field"><span>Borg (optioneel)</span><select name="deposit">${[0, 25, 50, 75, 100].filter(x => x <= (s.maxDeposit || 100)).map(x => `<option value="${x}" ${(l.deposit || 0) === x ? 'selected' : ''}>${x ? eur(x).replace(',00', '') : 'Geen borg'}</option>`).join('')}</select></label>
      </div>
      <div id="advice" class="advice"></div>
      <p class="note">Borgadvies: geen borg voor een tuin, € 25–50 voor een living, € 50–100 voor een werkplaats met gereedschap of een feestruimte. De borg wordt vastgehouden en 48 uur na de boeking vrijgegeven. Schade boven de borg dekt de collectieve verzekering van unlocked.</p>
      <div id="hint" class="note"></div>
      <div id="earn" class="busy" style="background:var(--brand-soft)"></div>
      <div class="three" style="margin-top:12px">
        <label class="field"><span>Mogen huurders een bod doen?</span><select name="acceptsOffers"><option value="1" ${l.acceptsOffers !== false ? 'selected' : ''}>Ja, zoals bij Vinted</option><option value="" ${l.acceptsOffers === false ? 'selected' : ''}>Nee, vaste prijs</option></select></label>
        <label class="field"><span>Laagste bod dat je wil zien</span><select name="minOfferPct">${[50, 60, 70, 80, 90].map(x => `<option value="${x}" ${(l.minOfferPct || 70) === x ? 'selected' : ''}>${x}% van je prijs</option>`).join('')}</select></label>
      </div>
      <p class="note">Bij een bod kies jij: aanvaarden, weigeren of een tegenbod doen. Een bod vervalt na 24 uur. De commissie wordt berekend op de prijs die jullie afspreken.</p>
    </div>
    <div class="panel"><h3>✅ Wat mag hier?</h3><p class="note" style="margin-top:0">Kies de gelegenheden die je toelaat. Huurders kunnen enkel boeken voor deze gelegenheden (of "iets anders" met uitleg, wat jij dan beoordeelt).</p><div class="checkgrid">${m.occasions.map(o => `<label><input type="checkbox" name="occasions" value="${o.id}" ${l.occasions?.includes(o.id) ? 'checked' : ''}> ${o.icon} ${o.label}</label>`).join('')}</div></div>
    <div class="panel"><h3>⛔ Wat mag niet?</h3><div class="checkgrid">${(m.restrictions || []).map(r => `<label><input type="checkbox" name="restrictions" value="${r.id}" ${l.restrictions?.includes(r.id) ? 'checked' : ''}> ${r.icon} ${r.label}</label>`).join('')}</div>
      <div class="three" style="margin-top:12px">
        <label class="field"><span>Minimumleeftijd huurder</span><select name="minAge">${[16, 18, 21, 25].map(a => `<option value="${a}" ${(l.minAge || 18) === a ? 'selected' : ''}>${a} jaar</option>`).join('')}</select></label>
        <label class="field"><span>Stil vanaf</span><select name="quietFrom"><option value="">Geen stille uren</option>${['20:00', '21:00', '22:00', '23:00', '00:00', '01:00'].map(t => `<option ${l.quietFrom === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      </div></div>
    <div class="panel"><h3>Voorzieningen</h3><div class="checkgrid">${m.amenities.map(a => `<label><input type="checkbox" name="amenities" value="${a.id}" ${l.amenities?.includes(a.id) ? 'checked' : ''}> ${a.label}</label>`).join('')}</div></div>
    <div class="panel"><h3>Extra huisregels</h3><p class="note" style="margin-top:0">De basisregels van unlocked gelden altijd: de ruimte achterlaten zoals je ze vond, de uren en het aantal personen respecteren, de buren respecteren en schade melden. Hier zet je wat specifiek is voor jouw ruimte.</p><label class="field"><textarea name="rules" placeholder="bv. Schoenen uit, afval sorteren in de blauwe zak">${esc(l.rules)}</textarea></label></div>
    <button class="btn accent">${editId ? 'Wijzigingen opslaan' : 'Ruimte publiceren'}</button>
  </form>`;
  const f = $app.querySelector('#lf');
  const earn = () => {
    const adv = priceAdvice(f.spaceKind.value, f.sizeM2.value, new FormData(f).getAll('amenities'));
    f.querySelector('#advice').innerHTML = `<div class="row"><b>💡 Prijsadvies: ${eur(adv.hourly)} per uur${adv.perBooking ? ` + ${eur(adv.perBooking)} per boeking` : ''}</b><button type="button" class="btn small secondary" id="useAdvice">Neem over</button></div>
      <ul>${adv.lines.map(x => `<li>${x}</li>`).join('')}</ul>
      <div class="meta">Dit is een richtprijs: je kiest zelf of je iets meer of minder vraagt. Per gebruik: vergadering, vereniging, workshop, sport kijken of spelavond ${eur(adv.hourly)} · feest ${pctTxt(adv.functions.feest)} (${eur(adv.hourly * (1 + adv.functions.feest / 100))}) · fotoshoot of commercieel ${pctTxt(adv.functions.fotoshoot)} (${eur(adv.hourly * (1 + adv.functions.fotoshoot / 100))}) · vaste wekelijkse boeking ${pctTxt(adv.functions.wekelijks)} (${eur(adv.hourly * (1 + adv.functions.wekelijks / 100))}).</div>`;
    f.querySelector('#useAdvice').onclick = () => { f.pricePerHour.value = adv.hourly; f.cleaningFee.value = adv.perBooking; earn(); };
    const p = Number(f.pricePerHour.value) || 0, c = Number(f.cleaningFee.value) || 0;
    const pct = s.feeModel === 'host_only' ? s.hostOnlyFeePct : s.hostFeePct;
    const x = calcFees(s, p * 3, c);
    const ceiling = adv.hourly * 1.3;
    f.querySelector('#hint').innerHTML = p > ceiling
      ? `<span style="color:var(--danger)">⚠️ Dat is ruim boven de richtprijs (± ${eur(adv.hourly)} per uur). Dat mag, maar te dure ruimtes worden minder geboekt. Huurders kunnen wel nog een bod doen.</span>`
      : p && p > adv.hourly ? `Iets boven de richtprijs (± ${eur(adv.hourly)} per uur). Prima als je ruimte extra's heeft.` : '';
    f.querySelector('#earn').innerHTML = p ? `Voorbeeld: een boeking van 3 uur kost de huurder <b>${eur(x.guestTotal)}</b> in totaal en levert jou <b>${eur(x.hostPayout)}</b> op (na ${pct}% commissie).` : 'Vul een prijs in om te zien wat je verdient.';
  };
  f.oninput = earn; earn();
  f.type.addEventListener('change', () => { f.spaceKind.value = guessKind(f.type.value, new FormData(f).getAll('amenities')); earn(); });
  f.querySelector('#photo').onchange = e => {
    const file = e.target.files[0]; if (!file) return;
    if (file.size > 5e6) return toast('Foto is te groot (max 5 MB).', true);
    const r = new FileReader();
    r.onload = async () => { try { const { url } = await api('/upload', { method: 'POST', body: { dataUrl: r.result } }); f.image.value = url; f.querySelector('#photoPrev').innerHTML = `<img src="${url}" style="max-width:240px;border-radius:10px">`; } catch (err) { toast(err.message, true); } };
    r.readAsDataURL(file);
  };
  f.onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(f); const b = Object.fromEntries(fd);
    b.occasions = fd.getAll('occasions'); b.restrictions = fd.getAll('restrictions'); b.amenities = fd.getAll('amenities'); b.instantBook = !!b.instantBook; b.acceptsOffers = !!b.acceptsOffers;
    try {
      const saved = await api(editId ? '/listings/' + editId : '/listings', { method: editId ? 'PUT' : 'POST', body: b });
      toast(editId ? 'Opgeslagen.' : 'Je ruimte staat online! 🎉'); location.hash = '#/ruimte/' + saved.id;
    } catch (err) { toast(err.message, true); }
  };
}

// ---------- pagina: mijn ruimtes ----------
async function pageMyListings() {
  if (!state.user) return showLogin(route);
  const list = await api('/listings?host=' + state.user.id);
  $app.innerHTML = `<div class="row"><h1>Mijn ruimtes</h1><a class="btn" href="#/plaatsen">+ Nieuwe ruimte</a></div>
    ${list.length ? list.map(l => `<div class="booking">${thumb(l)}<div><b><a href="#/ruimte/${l.id}">${esc(l.title)}</a></b><div class="meta">${esc(l.city)} · ${eur(l.pricePerHour)}/u · tot ${l.capacity} pers. · ${l.active ? 'online' : '<b>offline</b>'}</div></div>
      <div class="actions"><a class="btn small secondary" href="#/bewerk/${l.id}">Bewerken</a><button class="btn small secondary" data-toggle="${l.id}" data-active="${l.active ? 1 : 0}">${l.active ? 'Offline halen' : 'Online zetten'}</button></div></div>`).join('')
    : '<div class="empty">Je hebt nog geen ruimtes. <a href="#/plaatsen">Plaats je eerste ruimte</a>.</div>'}`;
  $app.querySelectorAll('[data-toggle]').forEach(b => b.onclick = async () => { await api('/listings/' + b.dataset.toggle, { method: 'PUT', body: { active: b.dataset.active !== '1' } }); pageMyListings(); });
}

// ---------- pagina: boekingen ----------
let bookingTab = 'guest';
async function pageBookings() {
  if (!state.user) return showLogin(route);
  const { asGuest, asHost } = await api('/bookings');
  const pending = asHost.filter(b => ['aangevraagd', 'bod'].includes(b.status)).length + asGuest.filter(b => b.status === 'tegenbod').length;
  const list = bookingTab === 'guest' ? asGuest : asHost;
  const isPast = b => b.date < today();
  $app.innerHTML = `<h1>Mijn boekingen</h1>
    <div class="tabs"><button class="tab ${bookingTab === 'guest' ? 'active' : ''}" data-tab="guest">Als huurder (${asGuest.length})</button>
    <button class="tab ${bookingTab === 'host' ? 'active' : ''}" data-tab="host">Als verhuurder (${asHost.length})${pending ? ` · <b>${pending} nieuw</b>` : ''}</button></div>
    ${bookingTab === 'host' && asHost.length ? `<p class="meta">Totaal uitbetaald/te ontvangen voor bevestigde boekingen: <b>${eur(asHost.filter(b => b.status === 'bevestigd').reduce((a, b) => a + b.price.hostPayout, 0))}</b></p>` : ''}
    ${list.length ? list.map(b => `<div class="booking">${thumb({ ...b.listing })}
      <div><b><a href="#/ruimte/${b.listing.id}">${esc(b.listing.title)}</a></b> <span class="status ${b.status}">${STATUS_LABEL[b.status] || b.status}</span>
        <div class="meta">${fmtDate(b.date)} · ${b.start}–${b.end === '23:59' ? '24:00' : b.end} · ${b.guests} pers.${bookingTab === 'host' ? ` · huurder: ${esc(b.guest)}` : ''}</div>
        ${b.occasion ? `<div class="meta">${b.occasion === 'anders' ? 'Andere gelegenheid' : `${state.meta.occasions.find(x => x.id === b.occasion)?.icon || ''} ${esc(label('occasions', b.occasion))}`}</div>` : ''}
        ${b.purpose ? `<div class="meta">“${esc(b.purpose)}”</div>` : ''}
        ${b.offers?.length ? negoChat(b, bookingTab === 'host' ? 'verhuurder' : 'huurder') : ''}
        ${b.price.deposit && b.depositStatus ? `<div class="meta">🔒 Borg ${eur(b.price.deposit)}: ${b.depositStatus}${b.depositClaim ? ` (${eur(b.depositClaim.amount)}: “${esc(b.depositClaim.reason)}”${b.depositClaim.photos?.length ? `, ${b.depositClaim.photos.map((u, i) => `<a href="${esc(u)}" target="_blank">foto ${i + 1}</a>`).join(' ')}` : ''}, unlocked beslist)` : ''}</div>` : ''}
        <div class="meta">${bookingTab === 'host' ? `Jij ontvangt <b>${eur(b.price.hostPayout)}</b> (huur ${eur(b.price.subtotal)} − commissie ${eur(b.price.hostFee)})` : `Totaal <b>${eur(b.price.guestTotal)}</b>`}</div>
      </div>
      <div class="actions">
        ${bookingTab === 'host' && b.status === 'aangevraagd' ? `<button class="btn small" data-act="bevestig" data-id="${b.id}">Bevestigen</button><button class="btn small danger" data-act="weiger" data-id="${b.id}">Weigeren</button>` : ''}
        ${bookingTab === 'host' && b.status === 'bod' ? `<button class="btn small" data-act="bevestig" data-id="${b.id}">Bod aanvaarden</button><button class="btn small secondary" data-nego="tegenbod" data-id="${b.id}">Tegenbod</button><button class="btn small danger" data-act="weiger" data-id="${b.id}">Weigeren</button>` : ''}
        ${bookingTab === 'guest' && b.status === 'tegenbod' ? `<button class="btn small" data-act="aanvaard" data-id="${b.id}">Tegenbod aanvaarden</button>${lastOf(b, 'verhuurder') - (lastOf(b, 'huurder') || 0) > 0.5 ? `<button class="btn small secondary" data-nego="bod" data-id="${b.id}">Nieuw bod</button>` : ''}<button class="btn small danger" data-act="weiger" data-id="${b.id}">Weigeren</button>` : ''}
        ${['aangevraagd', 'bevestigd', 'bod', 'tegenbod'].includes(b.status) && !isPast(b) ? `<button class="btn small secondary" data-act="annuleer" data-id="${b.id}">Annuleren</button>` : ''}
        ${bookingTab === 'host' && b.depositStatus === 'vastgehouden' && b.date <= today() ? `<button class="btn small danger" data-claim="${b.id}" data-max="${b.price.deposit}">Schade melden</button>` : ''}
        ${bookingTab === 'guest' && b.status === 'bevestigd' && !b.reviewed ? `<button class="btn small secondary" data-review="${b.id}">Beoordelen</button>` : ''}
      </div></div>`).join('')
    : `<div class="empty">${bookingTab === 'guest' ? 'Nog geen boekingen. <a href="#/">Zoek een ruimte</a>.' : 'Nog geen aanvragen voor je ruimtes.'}</div>`}`;
  $app.querySelectorAll('[data-tab]').forEach(t => t.onclick = () => { bookingTab = t.dataset.tab; pageBookings(); });
  $app.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
    if (b.dataset.act === 'annuleer' && !confirm('Boeking annuleren?')) return;
    try { await api(`/bookings/${b.dataset.id}/${b.dataset.act}`, { method: 'POST' }); toast('Bijgewerkt.'); pageBookings(); } catch (e) { toast(e.message, true); }
  });
  $app.querySelectorAll('[data-review]').forEach(b => b.onclick = () => showReview(b.dataset.review));
  $app.querySelectorAll('[data-claim]').forEach(b => b.onclick = () => {
    const m = document.getElementById('modal'); const max = Number(b.dataset.max);
    m.innerHTML = `<div class="modal-box"><h2>Schade melden</h2><p class="note">Werd de ruimte beschadigd of niet proper achtergelaten? Je kan tot ${eur(max)} van de borg inhouden. unlocked bekijkt de melding en beslist. Schade boven de borg gaat naar de collectieve verzekering.</p>
      <form id="clf"><label class="field"><span>Foto's (optioneel)</span><input type="file" accept="image/png,image/jpeg,image/webp" multiple id="clPhotos"></label><div id="clPrev" class="meta"></div>
      <label class="field"><span>Bedrag (€)</span><input type="number" name="amount" step="1" min="1" max="${max}" required></label>
      <label class="field"><span>Wat is er gebeurd?</span><textarea name="reason" required placeholder="bv. glas gebroken, afval blijven liggen"></textarea></label>
      <button class="btn block danger">Melding versturen</button></form></div>`;
    m.classList.remove('hidden'); m.onclick = ev => { if (ev.target === m) m.classList.add('hidden'); };
    const photos = [];
    m.querySelector('#clPhotos').onchange = ev => { for (const file of [...ev.target.files].slice(0, 6)) { if (file.size > 5e6) { toast('Foto is te groot (max 5 MB).', true); continue; } const r = new FileReader(); r.onload = async () => { try { const { url } = await api('/upload', { method: 'POST', body: { dataUrl: r.result } }); photos.push(url); m.querySelector('#clPrev').textContent = `${photos.length} foto('s) toegevoegd`; } catch (err) { toast(err.message, true); } }; r.readAsDataURL(file); } };
    m.querySelector('#clf').onsubmit = async e => { e.preventDefault(); try { await api(`/bookings/${b.dataset.claim}/schade`, { method: 'POST', body: { ...Object.fromEntries(new FormData(e.target)), photos } }); m.classList.add('hidden'); toast('Schade gemeld.'); pageBookings(); } catch (err) { toast(err.message, true); } };
  });
  $app.querySelectorAll('[data-nego]').forEach(btn => btn.onclick = () => {
    const b = list.find(x => x.id === btn.dataset.id); const host = btn.dataset.nego === 'tegenbod';
    const asking = b.price.askingPricePerHour || b.price.pricePerHour; const last = b.offers[b.offers.length - 1].pricePerHour;
    const min = host ? last + 0.5 : (lastOf(b, 'huurder') || 0) + 0.5;
    const max = host ? (lastOf(b, 'verhuurder') ?? asking) : last - 0.5;
    const value = Math.round((min + max) / 2 * 2) / 2;
    const m = document.getElementById('modal');
    m.innerHTML = `<div class="modal-box"><h2>${host ? 'Tegenbod doen' : 'Nieuw bod doen'}</h2>
      <p class="note">${host ? `${esc(b.guest)} bood ${eur(last)} per uur, je vraagprijs is ${eur(asking)}.` : `De verhuurder vraagt nu ${eur(last)} per uur. Je vorige bod was ${eur(lastOf(b, 'huurder'))}.`} Kies een bedrag tussen ${eur(min)} en ${eur(max)}.</p>
      ${negoChat(b, host ? 'verhuurder' : 'huurder')}
      <form id="cf"><label class="field"><span>${host ? 'Jouw tegenbod' : 'Jouw nieuwe bod'} per uur (€)</span><input type="number" name="pricePerHour" step="0.5" min="${min}" max="${max}" value="${value}" required></label>
      <div class="meta" id="cfTot"></div>
      <label class="field"><span>Berichtje (optioneel)</span><textarea name="message" style="min-height:60px" placeholder="${host ? 'bv. Voor 14 euro mag je de keuken ook gebruiken.' : 'bv. Kunnen we afspreken op 13 euro? Dan ruimen we ook alles op.'}"></textarea></label>
      <button class="btn block">${host ? 'Tegenbod versturen' : 'Bod versturen'}</button></form></div>`;
    m.classList.remove('hidden'); m.onclick = ev => { if (ev.target === m) m.classList.add('hidden'); };
    const cf = m.querySelector('#cf'); const hrs = b.price.hours || 1;
    const tot = () => { const r = Number(cf.pricePerHour.value) || 0; m.querySelector('#cfTot').innerHTML = r ? `Huur voor ${b.price.billedHours || hrs} uur: <b>${eur(r * (b.price.billedHours || hrs))}</b>` : ''; };
    cf.oninput = tot; tot();
    cf.onsubmit = async e => { e.preventDefault(); try { await api(`/bookings/${b.id}/${btn.dataset.nego}`, { method: 'POST', body: { pricePerHour: cf.pricePerHour.value, message: cf.message.value } }); m.classList.add('hidden'); toast(host ? 'Tegenbod verstuurd.' : 'Nieuw bod verstuurd.'); pageBookings(); } catch (err) { toast(err.message, true); } };
  });
}
const lastOf = (b, by) => [...(b.offers || [])].reverse().find(o => o.by === by)?.pricePerHour;
function negoChat(b, me) {
  const asking = b.price.askingPricePerHour || b.price.pricePerHour;
  const t = iso => new Date(iso).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const lastIdx = b.offers.length - 1;
  return `<div class="nego"><div class="nego-head">Prijsgesprek · vraagprijs ${eur(asking)}/u</div>
    ${b.offers.map((o, i) => `<div class="bubble ${o.by === me ? 'mine' : ''}"><div class="who">${o.by === me ? 'Jij' : o.by === 'huurder' ? esc(b.guest || 'Huurder') : 'Verhuurder'} · ${t(o.at)}</div>
      <div><b>${i === 0 ? 'Bod' : o.by === 'huurder' ? 'Nieuw bod' : 'Tegenbod'}: ${eur(o.pricePerHour)}/u</b></div>${o.message ? `<div>${esc(o.message)}</div>` : ''}</div>`).join('')}
    ${b.status === 'bevestigd' ? `<div class="bubble deal">🤝 Akkoord op ${eur(b.offers[lastIdx].pricePerHour)}/u</div>` : b.status === 'geweigerd' ? `<div class="bubble deal no">Geen akkoord</div>` : ''}
  </div>`;
}
const STATUS_LABEL = { bod: 'bod', tegenbod: 'tegenbod', verlopen: 'bod verlopen' };
function showReview(bookingId) {
  const m = document.getElementById('modal');
  m.innerHTML = `<div class="modal-box"><h2>Hoe was het?</h2><form id="rf">
    <label class="field"><span>Score</span><select name="stars">${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</option>`).join('')}</select></label>
    <label class="field"><span>Je ervaring</span><textarea name="text" required></textarea></label>
    <div class="row"><button type="button" class="btn secondary" id="cx">Annuleren</button><button class="btn">Versturen</button></div></form></div>`;
  m.classList.remove('hidden');
  m.querySelector('#cx').onclick = () => m.classList.add('hidden');
  m.querySelector('#rf').onsubmit = async e => {
    e.preventDefault();
    try { await api('/reviews', { method: 'POST', body: { bookingId, ...Object.fromEntries(new FormData(e.target)) } }); m.classList.add('hidden'); toast('Bedankt voor je beoordeling!'); pageBookings(); }
    catch (err) { toast(err.message, true); }
  };
}

// ---------- pagina: beheer (commissie-instellingen) ----------
async function pageAdmin() {
  const [st, meta] = await Promise.all([api('/admin/stats'), api('/meta')]);
  state.meta = meta; const s = meta.settings;
  $app.innerHTML = `<h1>Beheer</h1>
  <div class="stats">
    <div class="stat"><div class="v">${eur(st.platformRevenue)}</div><div class="l">Omzet platform (bevestigd)</div></div>
    <div class="stat"><div class="v">${eur(st.gmv)}</div><div class="l">Totaal betaald door huurders</div></div>
    <div class="stat"><div class="v">${eur(st.hostPayouts)}</div><div class="l">Uitbetaald aan verhuurders</div></div>
    <div class="stat"><div class="v">${st.confirmed} / ${st.bookings}</div><div class="l">Bevestigde / alle boekingen</div></div>
    <div class="stat"><div class="v">${st.listings}</div><div class="l">Ruimtes</div></div>
    <div class="stat"><div class="v">${st.users}</div><div class="l">Gebruikers</div></div>
  </div>
  <div class="panel"><h2>Commissiemodel</h2>
    <p class="note">Wijzigingen gelden voor nieuwe boekingen. Bestaande boekingen houden de prijs van het moment van boeken.</p>
    <form id="sf">
      <p><b>Gekozen model: gesplitst.</b> De huurder betaalt ${s.guestFeePct}% servicekost bovenop de huur, de verhuurder betaalt ${s.hostFeePct}% commissie. Samen ${s.guestFeePct + s.hostFeePct}% per boeking. <a href="#/verdienmodel">Bekijk het verdienmodel en businessplan</a>.</p>
      <input type="hidden" name="feeModel" value="split">
      <div class="three" style="margin-top:12px">
        <label class="field"><span>Servicekost huurder (%)</span><input type="number" step="0.1" min="0" name="guestFeePct" value="${s.guestFeePct}"></label>
        <label class="field"><span>Commissie verhuurder (%)</span><input type="number" step="0.1" min="0" name="hostFeePct" value="${s.hostFeePct}"></label>
        <label class="field"><span>Minimum servicekost huurder (€)</span><input type="number" step="0.5" min="0" name="guestFeeMin" value="${s.guestFeeMin}"></label>
        <label class="field"><span>Maximale borg (€)</span><input type="number" step="5" min="0" name="maxDeposit" value="${s.maxDeposit}"></label>
        <label class="field"><span>Borg vrijgeven na (uur)</span><input type="number" step="1" min="1" name="depositReleaseHours" value="${s.depositReleaseHours}"></label>
        <label class="field"><span>Dagprijs: max. aangerekende uren</span><input type="number" step="1" min="0" name="maxBilledHours" value="${s.maxBilledHours}"></label>
        <label class="field"><span>Verenigingsabonnement (€ per jaar)</span><input type="number" step="1" min="0" name="clubPrice" value="${s.clubPrice}"></label>
        <label class="field"><span>Btw op servicekost huurder (%)</span><input type="number" step="1" min="0" name="vatOnFeesPct" value="${s.vatOnFeesPct}"></label>
      </div>
      <div id="sim" class="busy" style="background:var(--brand-soft)"></div>
      <button class="btn">Opslaan</button>
    </form></div>
  <div class="panel"><h2>Richtprijzen</h2>
    <p class="note">De richtprijs per uur die verhuurders zien bij het plaatsen van een ruimte, volgens oppervlakte en soort ruimte. Verhuurders kiezen zelf of ze iets meer of minder vragen. Je kan ook de grenzen van de oppervlakte aanpassen.</p>
    <form id="af">
      <div class="tablewrap"><table class="list advedit"><tr><th>Oppervlakte tot (m²)</th>${state.meta.spaceKinds.map(k => `<th>${esc(k.label)}</th>`).join('')}</tr>
      ${[...s.advice.sizes, null].map((sz, i) => `<tr><td>${sz === null ? `groter dan ${s.advice.sizes[i - 1]} m²` : `<input type="number" min="1" data-size="${i}" value="${sz}">`}</td>${state.meta.spaceKinds.map(k => `<td>€ <input type="number" step="0.5" min="0" data-kind="${k.key}" data-i="${i}" value="${s.advice.prices[k.key][i]}"></td>`).join('')}</tr>`).join('')}
      </table></div>
      <div class="three" style="margin-top:12px">
        ${Object.entries(s.advice.perBooking).map(([a, v]) => `<label class="field"><span>${esc(label('amenities', a))} (+€ per boeking)</span><input type="number" step="0.5" data-k="perBooking" data-a="${a}" value="${v}"></label>`).join('')}
        <label class="field"><span>Feest (%)</span><input type="number" step="1" data-k="functions" data-a="feest" value="${s.advice.functions.feest}"></label>
        <label class="field"><span>Fotoshoot / commercieel (%)</span><input type="number" step="1" data-k="functions" data-a="fotoshoot" value="${s.advice.functions.fotoshoot}"></label>
        <label class="field"><span>Vaste wekelijkse boeking (%)</span><input type="number" step="1" data-k="functions" data-a="wekelijks" value="${s.advice.functions.wekelijks}"></label>
      </div>
      <div class="row"><button class="btn">Richtprijzen opslaan</button><button type="button" class="btn small secondary" id="resetAdvice">Terug naar de tabel van de groep</button></div>
    </form></div>
  <div class="panel"><h2>Businessplan: groei en kosten</h2>
    <p class="note">Pas de cijfers aan en de pagina <a href="#/verdienmodel">Verdienmodel & businessplan</a> rekent alles opnieuw uit, met de commissie van hierboven.</p>
    <form id="pf"><table class="list money planedit"><tr><th></th>${s.plan.years.map(y => `<th>${y}</th>`).join('')}</tr>
      ${[['spaces', 'Actieve ruimtes'], ['bookings', 'Boekingen'], ['avgRent', 'Gemiddelde huur per boeking (€)']].map(([kk, lbl]) => `<tr><td>${lbl}</td>${s.plan[kk].map((v, i) => `<td><input type="number" min="0" data-p="${kk}" data-i="${i}" value="${v}"></td>`).join('')}</tr>`).join('')}
      <tr><th colspan="4">Kosten (€ per jaar, exclusief btw)</th></tr>
      ${s.plan.costs.map((c, n) => `<tr class="cat"><td>${n + 1}. ${esc(c.name)}</td>${[0, 1, 2].map(i => `<td data-total="${c.key}" data-i="${i}"></td>`).join('')}</tr>
        ${c.items.map((it, j) => `<tr class="sub"><td>${esc(it.name)}</td>${it.values.map((v, i) => `<td><input type="number" step="10" data-c="${c.key}" data-j="${j}" data-i="${i}" value="${v}"></td>`).join('')}</tr>`).join('')}`).join('')}
      <tr class="total"><td>Totaal kosten</td>${[0, 1, 2].map(i => `<td data-sum="${i}"></td>`).join('')}</tr>
    </table>
    <div id="planSim" class="busy" style="background:var(--brand-soft)"></div>
    <div class="row"><button class="btn">Plancijfers opslaan</button><button type="button" class="btn small secondary" id="resetPlan">Terug naar businessplan</button></div>
    </form></div>
  <div class="panel"><h2>Recente boekingen</h2>
    <table class="list"><tr><th>Datum</th><th>Ruimte</th><th>Status</th><th>Huurder betaalt</th><th>Platform</th></tr>
    ${st.recent.map(r => `<tr><td>${r.date}</td><td>${esc(r.title)}</td><td><span class="status ${r.status}">${r.status}</span></td><td>${eur(r.total)}</td><td>${eur(r.revenue)}</td></tr>`).join('')}</table></div>
  <div class="panel"><h2>Demo-data</h2><p class="note">Zet alle ruimtes, gebruikers en boekingen terug naar de voorbeelddata.</p><button class="btn danger" id="reset">Demo-data herstellen</button></div>`;
  const f = $app.querySelector('#sf');
  const sim = () => {
    const d = Object.fromEntries(new FormData(f));
    const line = sub => { const x = calcFees(d, sub); return `<li>Huur ${eur(sub)}: huurder betaalt <b>${eur(x.guestTotal)}</b>, verhuurder krijgt <b>${eur(x.hostPayout)}</b>, platform houdt <b>${eur(x.platform)}</b> over (${(x.platform / sub * 100).toFixed(1)}%).</li>`; };
    f.querySelector('#sim').innerHTML = `Simulatie (voorbeelden uit het businessplan):<ul style="margin:.3em 0 0">${[36, 64, 72, 125].map(line).join('')}</ul>`;
  };
  f.oninput = sim; sim();
  const af = $app.querySelector('#af'), pf = $app.querySelector('#pf');
  const readAdvice = () => { const a = JSON.parse(JSON.stringify(state.meta.settings.advice));
    af.querySelectorAll('[data-size]').forEach(x => { a.sizes[x.dataset.size] = Number(x.value); });
    af.querySelectorAll('[data-kind]').forEach(x => { a.prices[x.dataset.kind][x.dataset.i] = Number(x.value); });
    af.querySelectorAll('[data-k]').forEach(x => { a[x.dataset.k][x.dataset.a] = Number(x.value); }); return a; };
  const readPlan = () => { const p = JSON.parse(JSON.stringify(state.meta.settings.plan));
    pf.querySelectorAll('[data-p]').forEach(x => { p[x.dataset.p][x.dataset.i] = Number(x.value) || 0; });
    pf.querySelectorAll('[data-c]').forEach(x => { p.costs.find(c => c.key === x.dataset.c).items[x.dataset.j].values[x.dataset.i] = Number(x.value) || 0; }); return p; };
  const planSim = () => { const d = Object.fromEntries(new FormData(f)); const c = computePlan({ ...state.meta.settings, guestFeePct: d.guestFeePct, hostFeePct: d.hostFeePct, plan: readPlan() });
    const sumOf = (cc, i) => cc.items.reduce((a, it) => a + it.values[i], 0); const P2 = readPlan();
    pf.querySelectorAll('[data-total]').forEach(td => { td.textContent = eur(sumOf(P2.costs.find(x => x.key === td.dataset.total), td.dataset.i)).replace(',00', ''); });
    pf.querySelectorAll('[data-sum]').forEach(td => { td.textContent = eur(P2.costs.reduce((a, cc) => a + sumOf(cc, td.dataset.sum), 0)).replace(',00', ''); });
    pf.querySelector('#planSim').innerHTML = `Met ${c.pct}% commissie: ${c.P.years.map((y, i) => `<b>${y}</b> omzet ${eur(c.omzet[i])}, resultaat na belastingen <b>${eur(c.na[i])}</b>`).join(' · ')}`; };
  pf.oninput = planSim; f.addEventListener('input', planSim); planSim();
  const saveSettings = async (body, msg) => { try { state.meta.settings = await api('/admin/settings', { method: 'PUT', body }); state.meta = await api('/meta'); toast(msg); pageAdmin(); } catch (err) { toast(err.message, true); } };
  af.onsubmit = e => { e.preventDefault(); saveSettings({ advice: readAdvice() }, 'Richtprijzen opgeslagen.'); };
  pf.onsubmit = e => { e.preventDefault(); saveSettings({ plan: readPlan() }, 'Plancijfers opgeslagen.'); };
  $app.querySelector('#resetAdvice').onclick = () => saveSettings({ resetAdvice: true }, 'Richtprijzen hersteld.');
  $app.querySelector('#resetPlan').onclick = () => saveSettings({ resetPlan: true }, 'Plancijfers hersteld.');
  f.onsubmit = async e => { e.preventDefault(); try { state.meta.settings = await api('/admin/settings', { method: 'PUT', body: Object.fromEntries(new FormData(f)) }); toast('Instellingen opgeslagen.'); } catch (err) { toast(err.message, true); } };
  $app.querySelector('#reset').onclick = async () => { if (!confirm('Alle data terugzetten naar de demo?')) return; await api('/admin/reset', { method: 'POST' }); localStorage.removeItem('unlocked_user'); state.user = null; renderUserbox(); toast('Demo-data hersteld.'); pageAdmin(); };
}

// ---------- pagina: hoe werkt het ----------
function pageHow() {
  const s = state.meta.settings;
  const fees = s.feeModel === 'split'
    ? `Huurders betalen <b>${s.guestFeePct}% servicekosten</b> (minimum ${eur(s.guestFeeMin)}) bovenop de huurprijs, verhuurders betalen <b>${s.hostFeePct}% commissie</b>.`
    : `Huurders betalen geen extra servicekosten. Verhuurders betalen <b>${s.hostOnlyFeePct}% commissie</b>.`;
  $app.innerHTML = `<h1>Hoe werkt unlocked?</h1>
  <p style="max-width:720px">Veel mensen hebben ruimte die vaak leeg staat: een tuin, een living, een atelier of een kelder. Tegelijk zoeken verenigingen, vriendengroepen en organisatoren een betaalbare plek. unlocked brengt ze samen.</p>
  <h2 style="margin-top:28px">Voor huurders</h2>
  <div class="steps"><div class="step"><div class="n">1</div><h3>Zoek</h3><p>Filter op gemeente, datum, uren, aantal personen en gelegenheid.</p></div>
  <div class="step"><div class="n">2</div><h3>Boek per uur</h3><p>Je ziet vooraf de volledige prijs. Sommige ruimtes boek je direct, andere op aanvraag.</p></div>
  <div class="step"><div class="n">3</div><h3>Geniet & beoordeel</h3><p>Na afloop laat je een beoordeling achter zodat anderen weten wat ze kunnen verwachten.</p></div></div>
  <h2 style="margin-top:28px">Voor verhuurders</h2>
  <div class="steps"><div class="step"><div class="n">1</div><h3>Plaats je ruimte</h3><p>Gratis. Kies zelf je prijs per uur, schoonmaakkost, borg en beschikbare uren.</p></div>
  <div class="step"><div class="n">2</div><h3>Jij beslist</h3><p>Bevestig of weiger aanvragen, of zet direct boeken aan.</p></div>
  <div class="step"><div class="n">3</div><h3>Verdien bij</h3><p>Je krijgt de huurprijs min een kleine commissie uitbetaald.</p></div></div>
  <div class="panel" style="margin-top:28px"><h2>Basisregels</h2><p>Bij elke boeking gaat de huurder akkoord met deze regels. Daarnaast kiest elke verhuurder zelf wat er wel en niet mag in de ruimte, zoals geen vrijgezellenfeesten of een minimumleeftijd.</p>${baseRulesHtml()}</div>
  <div class="panel" style="margin-top:20px"><h2>Wat kost het?</h2><p>${fees} Een ruimte plaatsen is gratis.</p>
  <h3>Richtprijzen per uur</h3>${adviceTable()}
  <p class="note">Een richtprijs: de verhuurder kiest zelf of hij iets meer of minder vraagt.</p>
  <table class="list" style="margin:10px 0"><tr><th>Voorbeeld</th><th>Huur</th><th>Huurder betaalt</th><th>Verhuurder krijgt</th></tr>
  ${PRICE_EXAMPLES.map(([t, k, m2, h]) => { const p = adviceFor(k, m2); const x = calcFees(s, h * p); return `<tr><td>${typeOf(t).icon} ${esc(typeOf(t).label)}, ${m2} m²</td><td>${h} uur × ${eur(p)}</td><td>${eur(x.guestTotal)}</td><td>${eur(x.hostPayout)}</td></tr>`; }).join('')}</table>
  <p class="note">Een hele dag kost nooit meer dan ${s.maxBilledHours} uur huur. Verenigingen met een <a href="#/vereniging">abonnement van ${eur(s.clubPrice).replace(',00', '')} per jaar</a> betalen geen servicekosten.</p>
  <p class="note">Verhuurders kunnen een borg vragen van maximaal ${eur(s.maxDeposit || 150).replace(',00', '')}. Die wordt vastgehouden en ${s.depositReleaseHours || 48} uur na de boeking vrijgegeven, tenzij er schade is of de ruimte niet proper werd achtergelaten.</p></div>`;
}

// ---------- pagina: verenigingsabonnement ----------
function pageClub() {
  const s = state.meta.settings; const u = state.user;
  $app.innerHTML = `<div class="panel" style="max-width:720px"><h1>Verenigingsabonnement</h1>
  <p>Voor jeugdbewegingen, sportclubs, koren en andere verenigingen die geregeld een ruimte huren. Voor <b>${eur(s.clubPrice)} per jaar</b> betaal je bij elke boeking <b>geen servicekosten</b>. Bij ${s.guestFeePct}% servicekost heb je het abonnement terugverdiend na ongeveer ${eur(Math.ceil(s.clubPrice / (s.guestFeePct / 100) / 50) * 50).replace(',00', '')} aan huur.</p>
  ${!u ? '<button class="btn" id="li">Log in om het abonnement te nemen</button>' : u.club ? `<p class="busy" style="background:var(--brand-soft)">✓ Je abonnement is actief tot ${fmtDate(u.clubUntil)}.</p>` : `<button class="btn accent" id="take">Abonnement nemen (${eur(s.clubPrice)} per jaar)</button><p class="note">Demo: er wordt niets aangerekend.</p>`}
  </div>`;
  $app.querySelector('#li')?.addEventListener('click', () => showLogin(route));
  $app.querySelector('#take')?.addEventListener('click', async () => { try { setUser(await api('/me/club', { method: 'POST' })); toast('Abonnement actief. Je betaalt geen servicekosten meer.'); pageClub(); } catch (e) { toast(e.message, true); } });
}

// ---------- router ----------
async function route() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [, page, arg] = h.split('/');
  window.scrollTo(0, 0);
  document.querySelectorAll('.mainnav a').forEach(a => a.style.color = a.getAttribute('href') === '#/' + (page || '') ? 'var(--brand)' : '');
  try {
    if (!page) return await pageHome();
    if (page === 'ruimte') return await pageListing(arg);
    if (page === 'plaatsen') return await pageListingForm();
    if (page === 'bewerk') return await pageListingForm(arg);
    if (page === 'mijn-ruimtes') return await pageMyListings();
    if (page === 'boekingen') return await pageBookings();
    if (page === 'beheer') return await pageAdmin();
    if (page === 'hoe-werkt-het') return pageHow();
    if (page === 'vereniging') return pageClub();
    if (page === 'verdienmodel') return pagePitch();
    $app.innerHTML = '<div class="empty">Pagina niet gevonden. <a href="#/">Naar de startpagina</a></div>';
  } catch (e) { $app.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}
(async function init() {
  state.meta = await api('/meta');
  if (state.user) { const users = await api('/users'); if (!users.some(u => u.id === state.user.id)) { state.user = null; localStorage.removeItem('unlocked_user'); } else { try { state.user = await api('/me'); localStorage.setItem('unlocked_user', JSON.stringify(state.user)); } catch {} } }
  renderUserbox();
  window.addEventListener('hashchange', route);
  route();
})();
