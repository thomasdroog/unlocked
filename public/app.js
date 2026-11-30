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
  const hf = sub * (split ? s.hostFeePct : s.hostOnlyFeePct) / 100; const hvat = hf * (s.vatOnFeesPct || 0) / 100;
  const prot = 0; // geen borg of aparte bijdrage: schade wordt gedekt uit de commissie
  return { sub, gf, vat, hf, hvat, prot, guestTotal: sub + gf + vat + prot, hostPayout: sub - hf - hvat, platform: gf + hf + prot };
}
// prijsadvies: enkel de richtprijs uit de tabel (geen toeslagen; de verhuurder kiest zelf)
function priceAdvice(kind, sizeM2, amenities = []) {
  const A = state.meta.settings.advice;
  const size = Number(sizeM2) || 0;
  const row = size ? sizeRow(A, size) : 1;
  const hourly = A.prices[kind]?.[row] ?? 0;
  const lines = [`${kindOf(kind).label}, ${size ? `${size} m² (rij ${sizeLabel(A, row)})` : `${sizeLabel(A, row)} (vul de oppervlakte in voor een preciezer advies)`}: <b>± ${eur(hourly)}</b> per uur`];
  return { hourly, lines };
}
// de richtprijzentabel zelf, voor de pitchpagina en "Hoe werkt het"
function adviceTable() {
  const A = state.meta.settings.advice; const K = state.meta.spaceKinds;
  return `<div class="tablewrap"><table class="list money advtable"><tr><th>Oppervlakte</th>${K.map(k => `<th>${esc(k.label)}</th>`).join('')}</tr>
    ${[...A.sizes, null].map((_, i) => `<tr><td>${sizeLabel(A, i)}</td>${K.map(k => `<td>± ${eur(A.prices[k.key][i]).replace(',00', '')}</td>`).join('')}</tr>`).join('')}</table></div>`;
}
// voorbeelden van een boeking, berekend uit de tabel
const PRICE_EXAMPLES = [['tuin', 'buiten', 75, 3], ['living', 'bemeubeld', 45, 4], ['werkplaats', 'onverwarmd', 75, 4], ['zaal', 'verwarmd', 110, 5]];
const restrictionOf = id => (state.meta.restrictions || []).find(x => x.id === id) || { label: id, icon: '⛔' };
const baseRulesHtml = () => `<ul class="rules">${(state.meta.baseRules || []).map(r => `<li><span class="ri">${r.icon}</span><div><b>${esc(r.title)}</b><div class="meta">${esc(r.text)}</div></div></li>`).join('')}</ul>`;
const AMENITY_ICON = { tv: '📺', wifi: '📶', wc: '🚻', keuken: '🍳', koelkast: '🧊', parking: '🅿️', stoelen: '🪑', bbq: '🔥', muziek: '🎵', verwarming: '🌡️', rolstoel: '♿', gereedschap: '🧰', overdekt: '⛱️', tap: '🍺' };
const PALETTE = { living: '#f3d9c6', tuin: '#cfe8c9', werkplaats: '#e5dccb', zaal: '#f6d2dd', kelder: '#d6d3ea', zolder: '#f1e6c2', garage: '#d7e1e6', keuken: '#f7dfc0', bureau: '#d3e6ef' };
function thumb(l, cls = 'thumb') {
  if (l.image) return `<div class="${cls}" style="background-image:url('${esc(l.image)}')"></div>`;
  const c = PALETTE[l.type] || '#e8e8e8';
  return `<div class="${cls} ph" style="background:linear-gradient(140deg,${c},#ffffff)">${typeOf(l.type).icon}</div>`;
}
// fotogalerij op de detailpagina: grote foto + rij kleine foto's, klik op de grote foto voor volledig scherm
function gallery(l) {
  const pics = [l.image, ...(l.photos || [])].filter(Boolean);
  if (pics.length < 2) return thumb(l, 'hero-img');
  return `<div class="gallery" data-pics='${esc(JSON.stringify(pics))}'>
    <button type="button" class="hero-img gal-main" style="background-image:url('${esc(pics[0])}')" aria-label="Bekijk foto's op volledig scherm"><span class="gal-count">📷 1 / ${pics.length}</span></button>
    <div class="gal-thumbs">${pics.map((p, i) => `<button type="button" class="gal-thumb${i ? '' : ' on'}" data-i="${i}" style="background-image:url('${esc(p)}')" aria-label="Foto ${i + 1}"></button>`).join('')}</div></div>`;
}
function initGallery(root) {
  const g = root.querySelector('.gallery'); if (!g) return;
  const pics = JSON.parse(g.dataset.pics); let cur = 0;
  const main = g.querySelector('.gal-main');
  const show = i => { cur = (i + pics.length) % pics.length; main.style.backgroundImage = `url('${pics[cur]}')`; main.querySelector('.gal-count').textContent = `📷 ${cur + 1} / ${pics.length}`; g.querySelectorAll('.gal-thumb').forEach((t, j) => t.classList.toggle('on', j === cur)); };
  g.querySelectorAll('.gal-thumb').forEach(t => t.onclick = () => show(+t.dataset.i));
  main.onclick = () => {
    const box = document.createElement('div'); box.className = 'lightbox';
    box.innerHTML = `<img alt=""><button type="button" class="lb-prev" aria-label="Vorige">‹</button><button type="button" class="lb-next" aria-label="Volgende">›</button><button type="button" class="lb-close" aria-label="Sluiten">✕</button><span class="lb-count"></span>`;
    const img = box.querySelector('img');
    const go = i => { show(i); img.src = pics[cur]; box.querySelector('.lb-count').textContent = `${cur + 1} / ${pics.length}`; };
    const close = () => { box.remove(); document.removeEventListener('keydown', key, true); };
    const key = e => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') go(cur + 1); else if (e.key === 'ArrowLeft') go(cur - 1); else return; e.preventDefault(); e.stopPropagation(); };
    box.querySelector('.lb-prev').onclick = e => { e.stopPropagation(); go(cur - 1); };
    box.querySelector('.lb-next').onclick = e => { e.stopPropagation(); go(cur + 1); };
    box.querySelector('.lb-close').onclick = close; box.onclick = e => { if (e.target === box) close(); };
    document.addEventListener('keydown', key, true); document.body.appendChild(box); go(cur);
  };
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
  const sel = (name, opts, cur) => `<select name="${name}" id="f_${name}">${opts.map(([v, t]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  $app.innerHTML = `
  <section class="home-head">
    <h1>Een plek voor je plan, bij iemand in de buurt.</h1>
    <p class="lead">Huur per uur een living, tuin, werkplaats of kelderbar van mensen uit de buurt.</p>
    <form class="pillsearch" id="searchForm">
      <label class="ps-where"><b>Waar</b><input name="q" placeholder="Gemeente of trefwoord" value="${esc(filters.q)}"></label>
      <label><b>Wanneer</b><input type="date" name="date" min="${today()}" value="${esc(filters.date)}"></label>
      <label class="ps-hours"><b>Uren</b><span><select name="start" aria-label="Van">${timeOptions(filters.start)}</select><i>–</i><select name="end" aria-label="Tot">${timeOptions(filters.end)}</select></span></label>
      <label class="ps-who"><b>Wie</b><input type="number" name="guests" min="1" placeholder="Personen" value="${esc(filters.guests)}"></label>
      <button class="ps-btn" aria-label="Zoeken"><svg viewBox="0 0 32 32" width="18" height="18" aria-hidden="true"><path d="M13 3a10 10 0 0 1 7.9 16.1l7.5 7.5-1.8 1.8-7.5-7.5A10 10 0 1 1 13 3zm0 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z" fill="currentColor"/></svg><span>Zoeken</span></button>
    </form>
  </section>
  <nav class="cats" id="occasions" aria-label="Waarvoor">
    <button class="cat ${!filters.occasion ? 'active' : ''}" data-o=""><span>🏠</span>Alles</button>
    ${m.occasions.map(o => `<button class="cat ${filters.occasion === o.id ? 'active' : ''}" data-o="${o.id}"><span>${o.icon}</span>${esc(o.label)}</button>`).join('')}
  </nav>
  <div class="split" id="split">
    <div class="split-list">
      <div class="toolbar">
        <div id="count" class="count"></div>
        <div class="pills">
          ${sel('type', [['', 'Alle types'], ...m.types.map(t => [t.id, t.label])], filters.type)}
          ${sel('maxPrice', [['', 'Elke prijs'], ...[10, 15, 20, 25, 35, 50].map(p => [p, `Tot € ${p} / uur`])], filters.maxPrice)}
          ${sel('sort', [['', 'Nieuwste'], ['prijs', 'Laagste prijs'], ['score', 'Beste score'], ['oppervlakte', 'Grootste oppervlakte']], filters.sort)}
        </div>
      </div>
      <div class="grid" id="results"></div>
    </div>
    <div class="split-map"><div id="map" class="map" aria-label="Kaart met de ruimtes"></div></div>
    <button class="maptoggle" id="mapToggle" type="button">Kaart tonen 🗺️</button>
  </div>`;
  $app.querySelector('#searchForm').onsubmit = e => { e.preventDefault(); Object.assign(filters, Object.fromEntries(new FormData(e.target))); loadResults(); };
  $app.querySelectorAll('#occasions .cat').forEach(c => c.onclick = () => { filters.occasion = c.dataset.o; $app.querySelectorAll('#occasions .cat').forEach(x => x.classList.toggle('active', x === c)); loadResults(); });
  for (const k of ['type', 'maxPrice', 'sort']) $app.querySelector('#f_' + k).onchange = e => { filters[k] = e.target.value; loadResults(); };
  const split = $app.querySelector('#split'), tog = $app.querySelector('#mapToggle');
  tog.onclick = () => { const on = split.classList.toggle('show-map'); tog.textContent = on ? 'Lijst tonen ☰' : 'Kaart tonen 🗺️'; if (homeMap) setTimeout(() => { homeMap.invalidateSize(); fitHomeMap(); }, 50); };
  initHomeMap();
  loadResults();
}
// ---------- kaart (Leaflet + OpenStreetMap, geen sleutel nodig) ----------
const HASSELT = [50.9307, 5.3378];
let homeMap = null, homeMarkers = {}, homeList = [];
function baseTiles(map) {
  map.attributionControl.setPrefix(false);
  L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
    maxZoom: 19, subdomains: 'abcd', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>'
  }).addTo(map);
}
function initHomeMap() {
  homeMap = null; homeMarkers = {};
  const el = document.getElementById('map'); if (!el) return;
  if (!window.L) { el.innerHTML = '<div class="map-off">De kaart kon niet laden.</div>'; return; }
  homeMap = L.map(el, { zoomControl: false, scrollWheelZoom: true, attributionControl: true }).setView(HASSELT, 12);
  L.control.zoom({ position: 'topright' }).addTo(homeMap);
  baseTiles(homeMap);
}
const pricePin = (l, on) => L.divIcon({ className: 'pin-wrap', html: `<span class="pin${on ? ' on' : ''}">${eur(l.pricePerHour).replace(',00', '')}</span>`, iconSize: null, iconAnchor: [28, 16] });
function miniCard(l) {
  return `<a class="mini" href="#/ruimte/${l.id}">${thumb(l, 'mini-img')}<div class="mini-body"><div class="row"><b>${esc(l.area && l.area !== 'Centrum' ? l.area + ', ' + l.city : l.city)}</b>${l.rating.avg ? `<span>★ ${l.rating.avg.toFixed(1)}</span>` : ''}</div><div class="meta">${esc(l.title)}</div><div><b>${eur(l.pricePerHour)}</b> / uur</div></div></a>`;
}
function fitHomeMap() {
  const pts = homeList.filter(l => typeof l.lat === 'number').map(l => [l.lat, l.lng]);
  if (!homeMap) return;
  // zolang de kaart nog niet helemaal in beeld is (bovenaan de pagina), de pins in het zichtbare deel houden
  const r = homeMap.getContainer().getBoundingClientRect(), hidden = Math.max(0, Math.min(r.height - 200, r.bottom - innerHeight));
  if (pts.length > 1) homeMap.fitBounds(pts, { paddingTopLeft: [50, 50], paddingBottomRight: [50, 50 + hidden], maxZoom: 14 });
  else homeMap.setView(pts[0] || HASSELT, pts.length ? 14 : 12);
}
function drawHomeMap(list) {
  homeList = list; if (!homeMap) return;
  Object.values(homeMarkers).forEach(mk => mk.remove()); homeMarkers = {};
  for (const l of list) {
    if (typeof l.lat !== 'number') continue;
    const mk = L.marker([l.lat, l.lng], { icon: pricePin(l), riseOnHover: true, keyboard: true, title: l.title }).addTo(homeMap);
    mk.bindPopup(miniCard(l), { className: 'mini-pop', closeButton: true, minWidth: 260, maxWidth: 260, offset: [0, -10] });
    mk.on('popupopen', () => mk.setIcon(pricePin(l, true))).on('popupclose', () => mk.setIcon(pricePin(l)));
    homeMarkers[l.id] = mk;
  }
  fitHomeMap();
}
async function loadResults() {
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  const list = await api('/listings?' + qs);
  const res = document.getElementById('results'); if (!res) return;
  const near = list.filter(l => /hasselt|kuringen|kiewit|runkst|godsheide|herk|diepenbeek|zonhoven/i.test(l.city + l.area)).length === list.length && list.length;
  document.getElementById('count').textContent = `${list.length} ruimte${list.length === 1 ? '' : 's'}${near ? ' in en rond Hasselt' : ''}` + (filters.date && filters.start && filters.end ? ` · vrij op ${fmtDate(filters.date)}, ${filters.start}–${filters.end === '23:59' ? '24:00' : filters.end}` : '');
  res.innerHTML = list.length ? list.map(cardHtml).join('') : `<div class="empty" style="grid-column:1/-1">Geen ruimtes gevonden. Probeer andere filters, of <a href="#/plaatsen">verhuur zelf je ruimte</a>.</div>`;
  drawHomeMap(list);
  res.querySelectorAll('.card').forEach(c => {
    const mk = homeMarkers[c.dataset.id], l = list.find(x => x.id === c.dataset.id); if (!mk) return;
    c.onmouseenter = () => { mk.setIcon(pricePin(l, true)); mk.setZIndexOffset(1000); };
    c.onmouseleave = () => { if (!mk.isPopupOpen()) mk.setIcon(pricePin(l)); mk.setZIndexOffset(0); };
  });
}
function cardHtml(l) {
  const place = l.area && l.area !== 'Centrum' ? `${l.area}, ${l.city}` : l.city;
  return `<a class="card" href="#/ruimte/${l.id}" data-id="${l.id}">
    <div class="card-img">${thumb(l)}${l.instantBook ? '<span class="badge">⚡ Direct boeken</span>' : ''}</div>
    <div class="card-body">
      <div class="row"><b class="card-place">${esc(place)}</b>${l.rating.avg ? `<span class="stars">★ ${l.rating.avg.toFixed(1)}</span>` : '<span class="new">Nieuw</span>'}</div>
      <div class="card-title">${esc(l.title)}</div>
      <div class="meta">${typeOf(l.type).icon} ${esc(typeOf(l.type).label)}${l.sizeM2 ? ` · ${l.sizeM2} m²` : ''} · tot ${l.capacity} pers.</div>
      <div class="price"><b>${eur(l.pricePerHour)}</b> per uur</div>
    </div></a>`;
}
// kleine kaart op de detailpagina: enkel de buurt, niet het exacte adres
function listingMap(l) {
  const el = document.getElementById('lmap'); if (!el || !window.L || typeof l.lat !== 'number') return;
  const map = L.map(el, { scrollWheelZoom: false, zoomControl: true }).setView([l.lat, l.lng], 14);
  baseTiles(map);
  L.circle([l.lat, l.lng], { radius: 450, color: '#E2531B', weight: 2, fillColor: '#E2531B', fillOpacity: .15 }).addTo(map);
  L.marker([l.lat, l.lng], { icon: L.divIcon({ className: 'pin-wrap', html: `<span class="pin home">${typeOf(l.type).icon}</span>`, iconSize: null, iconAnchor: [20, 20] }), interactive: false }).addTo(map);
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
      ${gallery(l)}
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
      ${typeof l.lat === 'number' ? `<div class="section"><h3>Waar je zal zijn</h3><p class="meta" style="margin-top:0">${esc(l.area && l.area !== 'Centrum' ? l.area + ', ' + l.city : (l.area ? l.city + ' centrum' : l.city))} · het exacte adres krijg je na je boeking.</p><div id="lmap" class="lmap"></div></div>` : ''}
      <div class="section"><h3>Annulering & bescherming</h3>
        <p class="note">Gratis annuleren tot 48 uur voor de start. Geen borg nodig: unlocked vergoedt schade uit het schadepot (1% van de huur, uit de commissie) tot ${eur(s.damageCoverMax || 250).replace(',00', '')} per boeking, daarboven via een collectieve verzekering.</p></div>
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
  initGallery($app);
  listingMap(l);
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
        location.hash = bk.status === 'bod' ? '#/chat/' + bk.id : '#/boekingen';
      } catch (err) { toast(err.message, true); }
    });
  };
}
function breakdownHtml(q, view) {
  const h = q.hours % 1 ? q.hours.toFixed(1).replace('.', ',') : q.hours;
  if (view === 'host') return `<table class="breakdown">
    <tr><td>Huurprijs (${h} u)${q.cleaning ? ' + schoonmaak' : ''}</td><td>${eur(q.subtotal)}</td></tr>
    <tr><td>Platformcommissie verhuurder</td><td>− ${eur(q.hostFee)}</td></tr>
    ${q.hostVat ? `<tr><td>Btw op commissie</td><td>− ${eur(q.hostVat)}</td></tr>` : ''}
    <tr class="total"><td>Jouw uitbetaling</td><td>${eur(q.hostPayout)}</td></tr></table>`;
  return `<table class="breakdown">
    <tr><td>Huur ${h} uur${q.pricePerHour && q.askingPricePerHour && q.pricePerHour < q.askingPricePerHour ? ` <span class="meta">aan ${eur(q.pricePerHour)}/u (bod)</span>` : ''}${q.billedHours && q.billedHours < q.hours ? ` <span class="meta">(dagprijs: ${q.billedHours} uur aangerekend)</span>` : ''}</td><td>${eur(q.base)}</td></tr>
    ${q.cleaning ? `<tr><td>Schoonmaakkost</td><td>${eur(q.cleaning)}</td></tr>` : ''}
    ${q.guestFee ? `<tr><td>Servicekosten unlocked</td><td>${eur(q.guestFee)}</td></tr>` : q.club ? `<tr><td>Servicekosten <span class="meta">(verenigingsabonnement)</span></td><td>gratis</td></tr>` : ''}
    ${q.vatOnFees ? `<tr><td>Btw op servicekosten</td><td>${eur(q.vatOnFees)}</td></tr>` : ''}
    <tr class="total"><td>Totaal</td><td>${eur(q.guestTotal)}</td></tr>
  </table>`;
}

// ---------- pagina: ruimte plaatsen / bewerken ----------
async function pageListingForm(editId) {
  if (!state.user) { $app.innerHTML = `<div class="panel"><h1>Verhuur je ruimte</h1><p>Heb je een living, tuin, kelder of werkplaats die vaak leeg staat? Zet ze op unlocked en verdien bij.</p><button class="btn" id="li">Log in om te starten</button></div>`; $app.querySelector('#li').onclick = () => showLogin(route); return; }
  const l = editId ? await api('/listings/' + editId) : { type: 'living', minHours: 2, openFrom: '09:00', openUntil: '23:00', amenities: [], occasions: [] };
  const m = state.meta; const s = m.settings;
  const kind0 = l.spaceKind || guessKind(l.type, l.amenities);
  const KIND_ICON = { buiten: '🌤️', onverwarmd: '🧱', verwarmd: '🔥', bemeubeld: '🛋️' };
  const stepper = (name, val, min, lbl, sub) => `<div class="stepper-row"><div><b>${lbl}</b>${sub ? `<div class="meta">${sub}</div>` : ''}</div><div class="stepper"><button type="button" data-step="${name}" data-d="-1" aria-label="minder">−</button><input type="number" name="${name}" min="${min}" value="${esc(val)}" required><button type="button" data-step="${name}" data-d="1" aria-label="meer">+</button></div></div>`;
  const STEPS = [
    ['Soort ruimte', `<h2>Wat voor ruimte verhuur je?</h2>
      <div class="tiles">${m.types.map(t => `<label class="tile"><input type="radio" name="type" value="${t.id}" ${l.type === t.id ? 'checked' : ''}><span class="ti">${t.icon}</span><span>${esc(t.label)}</span></label>`).join('')}</div>
      <h3 class="wiz-sub">Hoe is je ruimte ingericht?</h3>
      <div class="tiles wide">${m.spaceKinds.map(k => `<label class="tile"><input type="radio" name="spaceKind" value="${k.key}" ${kind0 === k.key ? 'checked' : ''}><span class="ti">${KIND_ICON[k.key] || '📍'}</span><span>${esc(k.label)}</span></label>`).join('')}</div>`],
    ['Ligging', `<h2>Waar ligt je ruimte?</h2><p class="wiz-lead">Huurders zien enkel de gemeente en de wijk. Het exacte adres krijgen ze pas na een bevestigde boeking.</p>
      <label class="field big"><span>Gemeente</span><input name="city" required value="${esc(l.city)}" placeholder="bv. Hasselt"></label>
      <label class="field big"><span>Wijk of deelgemeente (optioneel)</span><input name="area" value="${esc(l.area)}" placeholder="bv. Kiewit"></label>`],
    ['De basis', `<h2>Vertel iets over de basis</h2>
      ${stepper('capacity', l.capacity || 10, 1, 'Personen', 'Hoeveel mensen mogen er maximaal zijn?')}
      ${stepper('sizeM2', l.sizeM2 || 40, 1, 'Oppervlakte in m²', 'Bepaalt mee de richtprijs')}
      ${stepper('minHours', l.minHours || 2, 1, 'Minimum aantal uren', 'Kortste boeking die je aanvaardt')}
      <div class="two" style="margin-top:18px"><label class="field big"><span>Beschikbaar vanaf</span><select name="openFrom">${timeOptions(l.openFrom)}</select></label><label class="field big"><span>Beschikbaar tot</span><select name="openUntil">${timeOptions(l.openUntil)}</select></label></div>
      <h3 class="wiz-sub">Hoe wil je boekingen ontvangen?</h3>
      <div class="tiles wide two-col"><label class="tile left"><input type="radio" name="instantBook" value="" ${!l.instantBook ? 'checked' : ''}><span class="ti">✋</span><span><b>Op aanvraag</b><br><small>Jij bevestigt elke boeking</small></span></label>
      <label class="tile left"><input type="radio" name="instantBook" value="1" ${l.instantBook ? 'checked' : ''}><span class="ti">⚡</span><span><b>Direct boeken</b><br><small>Huurders boeken meteen</small></span></label></div>`],
    ['Voorzieningen', `<h2>Wat biedt je ruimte?</h2><p class="wiz-lead">Kies alles wat huurders mogen gebruiken.</p>
      <div class="tiles">${m.amenities.map(a => `<label class="tile"><input type="checkbox" name="amenities" value="${a.id}" ${l.amenities?.includes(a.id) ? 'checked' : ''}><span class="ti">${AMENITY_ICON[a.id] || '✔️'}</span><span>${esc(a.label)}</span></label>`).join('')}</div>`],
    ['Huisregels', `<h2>Waarvoor mag je ruimte gebruikt worden?</h2><p class="wiz-lead">Huurders kunnen enkel boeken voor wat je hier aanduidt, of voor "iets anders" met uitleg, en dan beslis jij.</p>
      <div class="tiles">${m.occasions.map(o => `<label class="tile"><input type="checkbox" name="occasions" value="${o.id}" ${l.occasions?.includes(o.id) ? 'checked' : ''}><span class="ti">${o.icon}</span><span>${esc(o.label)}</span></label>`).join('')}</div>
      <h3 class="wiz-sub">Wat mag niet?</h3>
      <div class="chips-select">${(m.restrictions || []).map(r => `<label class="pill"><input type="checkbox" name="restrictions" value="${r.id}" ${l.restrictions?.includes(r.id) ? 'checked' : ''}><span>${r.icon} ${esc(r.label)}</span></label>`).join('')}</div>
      <div class="two" style="margin-top:16px"><label class="field big"><span>Minimumleeftijd huurder</span><select name="minAge">${[16, 18, 21, 25].map(a => `<option value="${a}" ${(l.minAge || 18) === a ? 'selected' : ''}>${a} jaar</option>`).join('')}</select></label>
      <label class="field big"><span>Stil vanaf</span><select name="quietFrom"><option value="">Geen stille uren</option>${['20:00', '21:00', '22:00', '23:00', '00:00', '01:00'].map(t => `<option ${l.quietFrom === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
      <label class="field big"><span>Extra huisregels (optioneel)</span><textarea name="rules" placeholder="bv. Schoenen uit, afval sorteren in de blauwe zak">${esc(l.rules)}</textarea></label>
      <p class="note">De basisregels van unlocked gelden altijd: de ruimte achterlaten zoals je ze vond, de uren en het aantal personen respecteren, de buren respecteren en schade melden.</p>`],
    ['Foto en titel', `<h2>Maak je ruimte aantrekkelijk</h2>
      <label class="dropzone" id="drop"><input type="file" accept="image/png,image/jpeg,image/webp" id="photo"><input type="hidden" name="image" value="${esc(l.image || '')}">
        <div id="photoPrev">${l.image ? `<img src="${esc(l.image)}" alt="">` : `<span class="ti">📷</span><b>Voeg een foto toe</b><span class="meta">Een heldere foto bij daglicht werkt het best</span>`}</div></label>
      <label class="field big"><span>Titel</span><input name="title" maxlength="90" required value="${esc(l.title)}" placeholder="bv. Gezellige kelderbar met groot scherm"></label>
      <label class="field big"><span>Beschrijving</span><textarea name="description" placeholder="Wat maakt je ruimte fijn? Wat is er aanwezig?">${esc(l.description)}</textarea></label>`],
    ['Prijs', `<h2>Stel je prijs in</h2><p class="wiz-lead">Je kiest zelf je prijs. Huurders kunnen een bod doen, en jij beslist of je het aanvaardt.</p>
      <div class="price-big"><span>€</span><input type="number" step="0.5" min="1" name="pricePerHour" required value="${esc(l.pricePerHour)}" placeholder="0"><span class="per">per uur</span></div>
      <div id="hint" class="price-hint"></div>
      <div id="advice" class="advice-card"></div>
      <div id="earn" class="earn-card"></div>
      <div class="two" style="margin-top:18px"><label class="field big"><span>Vaste kost per boeking (optioneel)</span><input type="number" step="0.5" min="0" name="cleaningFee" value="${esc(l.cleaningFee || 0)}"></label></div>
      <p class="note">Geen borg nodig. Is er schade, dan meld je dat bij je boekingen en vergoedt unlocked je uit het schadepotje of via de verzekering.</p>`],
    ['Overzicht', `<h2>${editId ? 'Klaar om op te slaan' : 'Klaar om te publiceren'}</h2><p class="wiz-lead">Zo zien huurders je ruimte.</p><div id="preview"></div>`],
  ];
  let step = 0;
  $app.innerHTML = `
  <form id="lf" class="wiz" novalidate>
    <input type="hidden" name="acceptsOffers" value="${l.acceptsOffers === false ? '' : '1'}"><input type="hidden" name="minOfferPct" value="${l.minOfferPct || 70}">
    <div class="wiz-top"><span class="meta">${editId ? 'Ruimte bewerken' : 'Verhuur je ruimte'}</span><div class="wiz-dots">${STEPS.map(([t], i) => `<button type="button" class="wiz-dot" data-go="${i}" title="${t}">${t}</button>`).join('')}</div></div>
    ${STEPS.map(([, html], i) => `<section class="wiz-step" data-i="${i}">${html}</section>`).join('')}
    <div class="wiz-bar"><div class="wiz-progress"><i id="wizFill"></i></div>
      <div class="wiz-actions"><button type="button" class="linkbtn" id="wizBack">Terug</button>
      <div>${editId ? `<button type="submit" class="btn secondary" id="wizSave">Opslaan</button> ` : ''}<button type="button" class="btn accent" id="wizNext">Volgende</button></div></div></div>
  </form>`;
  const f = $app.querySelector('#lf');
  const show = i => {
    step = Math.max(0, Math.min(STEPS.length - 1, i));
    f.querySelectorAll('.wiz-step').forEach(x => x.classList.toggle('active', Number(x.dataset.i) === step));
    f.querySelectorAll('.wiz-dot').forEach((x, j) => { x.classList.toggle('on', j === step); x.classList.toggle('done', j < step); });
    f.querySelector('#wizFill').style.width = `${(step + 1) / STEPS.length * 100}%`;
    f.querySelector('#wizBack').style.visibility = step ? 'visible' : 'hidden';
    const last = step === STEPS.length - 1; const nx = f.querySelector('#wizNext');
    nx.textContent = last ? (editId ? 'Wijzigingen opslaan' : 'Ruimte publiceren') : 'Volgende';
    if (last) renderPreview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const valid = i => { for (const el of f.querySelectorAll(`.wiz-step[data-i="${i}"] [required]`)) if (!el.checkValidity()) { show(i); el.reportValidity(); return false; } return true; };
  f.querySelector('#wizNext').onclick = () => { if (step === STEPS.length - 1) return f.requestSubmit(); if (valid(step)) show(step + 1); };
  f.querySelector('#wizBack').onclick = () => show(step - 1);
  f.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const to = Number(b.dataset.go); if (to > step && !editId) { for (let i = step; i < to; i++) if (!valid(i)) return; } show(to); });
  f.querySelectorAll('[data-step]').forEach(b => b.onclick = () => { const inp = f.elements[b.dataset.step]; const d = Number(b.dataset.d) * (b.dataset.step === 'sizeM2' ? 5 : 1); inp.value = Math.max(Number(inp.min) || 0, (Number(inp.value) || 0) + d); f.dispatchEvent(new Event('input')); });
  const renderPreview = () => {
    const d = Object.fromEntries(new FormData(f)); const t = typeOf(d.type);
    f.querySelector('#preview').innerHTML = `<div class="preview-card">${d.image ? `<div class="pv-img" style="background-image:url('${esc(d.image)}')"></div>` : `<div class="pv-img ph">${t.icon}</div>`}
      <div class="pv-body"><b>${esc(d.title || 'Zonder titel')}</b><div class="meta">${t.icon} ${esc(t.label)} · ${esc(d.city || '')}${d.area ? ', ' + esc(d.area) : ''}</div>
      <div class="meta">${esc(d.capacity)} personen · ${esc(d.sizeM2)} m² · ${esc(kindOf(d.spaceKind).label.toLowerCase())}</div>
      <div style="margin-top:6px"><b>${eur(Number(d.pricePerHour) || 0)}</b> per uur${d.instantBook ? ' · direct boeken' : ' · op aanvraag'}</div></div></div>`;
  };
  const earn = () => {
    const adv = priceAdvice(f.spaceKind.value, f.sizeM2.value, new FormData(f).getAll('amenities'));
    f.querySelector('#advice').innerHTML = `<div class="row"><div><div class="meta">💡 Richtprijs van unlocked</div><b class="adv-price">± ${eur(adv.hourly)} per uur</b></div><button type="button" class="btn small secondary" id="useAdvice">Neem over</button></div>
      <details><summary>Hoe komt dit bedrag tot stand?</summary><ul>${adv.lines.map(x => `<li>${x}</li>`).join('')}</ul>
      <div class="meta">Geen toeslagen voor voorzieningen of gebruik: je bepaalt zelf je prijs.</div></details>`;
    f.querySelector('#useAdvice').onclick = () => { f.pricePerHour.value = adv.hourly; earn(); };
    const p = Number(f.pricePerHour.value) || 0, c = Number(f.cleaningFee.value) || 0;
    const x = calcFees(s, p * 3, c);
    f.querySelector('#hint').innerHTML = p > adv.hourly * 1.3
      ? `<span style="color:var(--danger)">Ruim boven de richtprijs. Dat mag, maar te dure ruimtes worden minder geboekt.</span>`
      : p && p > adv.hourly ? `Iets boven de richtprijs, prima als je ruimte extra's heeft.` : p ? '✓ In lijn met de richtprijs' : '';
    f.querySelector('#earn').innerHTML = p ? `<div class="row"><span>Huurder betaalt voor 3 uur</span><b>${eur(x.guestTotal)}</b></div><div class="row"><span>Jij verdient</span><b class="adv-price">${eur(x.hostPayout)}</b></div><div class="meta">Na ${s.hostFeePct}% commissie${s.vatOnFeesPct ? ` + btw` : ''}. Plaatsen is gratis.</div>` : '';
  };
  f.oninput = earn; earn(); show(0);
  f.addEventListener('change', e => { if (e.target.name === 'type') { f.querySelector(`input[name=spaceKind][value="${guessKind(e.target.value, new FormData(f).getAll('amenities'))}"]`).checked = true; earn(); } });
  f.querySelector('#photo').onchange = e => {
    const file = e.target.files[0]; if (!file) return;
    if (file.size > 5e6) return toast('Foto is te groot (max 5 MB).', true);
    const r = new FileReader();
    r.onload = async () => { try { const { url } = await api('/upload', { method: 'POST', body: { dataUrl: r.result } }); f.image.value = url; f.querySelector('#photoPrev').innerHTML = `<img src="${url}" alt="">`; } catch (err) { toast(err.message, true); } };
    r.readAsDataURL(file);
  };
  f.onsubmit = async e => {
    e.preventDefault();
    for (let i = 0; i < STEPS.length; i++) if (!valid(i)) return;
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
        ${b.damageReport ? `<div class="meta">🛠️ Schade gemeld (${eur(b.damageReport.amount)}): “${esc(b.damageReport.reason)}”${b.damageReport.photos?.length ? `, ${b.damageReport.photos.map((u, i) => `<a href="${esc(u)}" target="_blank">foto ${i + 1}</a>`).join(' ')}` : ''}. ${esc(b.damageReport.status)}, unlocked betaalt uit het schadepotje of via de verzekering.</div>` : ''}
        <div class="meta">${bookingTab === 'host' ? `Jij ontvangt <b>${eur(b.price.hostPayout)}</b> (huur ${eur(b.price.subtotal)} − commissie ${eur(b.price.hostFee)})` : `Totaal <b>${eur(b.price.guestTotal)}</b>`}</div>
      </div>
      <div class="actions">
        <a class="btn small secondary" href="#/chat/${b.id}">💬 Gesprek${b.messages?.length ? ` (${b.messages.length})` : ''}</a>
        ${bookingTab === 'host' && b.status === 'aangevraagd' ? `<button class="btn small" data-act="bevestig" data-id="${b.id}">Bevestigen</button><button class="btn small danger" data-act="weiger" data-id="${b.id}">Weigeren</button>` : ''}
        ${bookingTab === 'host' && b.status === 'bod' ? `<button class="btn small" data-act="bevestig" data-id="${b.id}">Bod aanvaarden</button><button class="btn small secondary" data-nego="tegenbod" data-id="${b.id}">Tegenbod</button><button class="btn small danger" data-act="weiger" data-id="${b.id}">Weigeren</button>` : ''}
        ${bookingTab === 'guest' && b.status === 'tegenbod' ? `<button class="btn small" data-act="aanvaard" data-id="${b.id}">Tegenbod aanvaarden</button>${lastOf(b, 'verhuurder') - (lastOf(b, 'huurder') || 0) > 0.5 ? `<button class="btn small secondary" data-nego="bod" data-id="${b.id}">Nieuw bod</button>` : ''}<button class="btn small danger" data-act="weiger" data-id="${b.id}">Weigeren</button>` : ''}
        ${['aangevraagd', 'bevestigd', 'bod', 'tegenbod'].includes(b.status) && !isPast(b) ? `<button class="btn small secondary" data-act="annuleer" data-id="${b.id}">Annuleren</button>` : ''}
        ${bookingTab === 'host' && b.status === 'bevestigd' && !b.damageReport && b.date <= today() && Date.now() < new Date(`${b.date}T${b.end === '23:59' ? '23:59' : b.end}:00`).getTime() + (state.meta.settings.damageReportHours || 48) * 3600e3 ? `<button class="btn small danger" data-claim="${b.id}">Schade melden</button>` : ''}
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
    const m = document.getElementById('modal');
    m.innerHTML = `<div class="modal-box"><h2>Schade melden</h2><p class="note">Werd de ruimte beschadigd of niet proper achtergelaten? Meld het binnen ${state.meta.settings.damageReportHours || 48} uur na de boeking, met foto's. unlocked bekijkt de melding en vergoedt je uit het schadepot (1% van de huur, uit de commissie) tot ${eur(state.meta.settings.damageCoverMax || 250).replace(',00', '')} per boeking. Daarboven betaalt de collectieve verzekering. De huurder betaalt geen borg.</p>
      <form id="clf"><label class="field"><span>Foto's (optioneel)</span><input type="file" accept="image/png,image/jpeg,image/webp" multiple id="clPhotos"></label><div id="clPrev" class="meta"></div>
      <label class="field"><span>Geschatte kost (€)</span><input type="number" name="amount" step="1" min="1" required></label>
      <label class="field"><span>Wat is er gebeurd?</span><textarea name="reason" required placeholder="bv. glas gebroken, afval blijven liggen"></textarea></label>
      <button class="btn block danger">Melding versturen</button></form></div>`;
    m.classList.remove('hidden'); m.onclick = ev => { if (ev.target === m) m.classList.add('hidden'); };
    const photos = [];
    m.querySelector('#clPhotos').onchange = ev => { for (const file of [...ev.target.files].slice(0, 6)) { if (file.size > 5e6) { toast('Foto is te groot (max 5 MB).', true); continue; } const r = new FileReader(); r.onload = async () => { try { const { url } = await api('/upload', { method: 'POST', body: { dataUrl: r.result } }); photos.push(url); m.querySelector('#clPrev').textContent = `${photos.length} foto('s) toegevoegd`; } catch (err) { toast(err.message, true); } }; r.readAsDataURL(file); } };
    m.querySelector('#clf').onsubmit = async e => { e.preventDefault(); try { await api(`/bookings/${b.dataset.claim}/schade`, { method: 'POST', body: { ...Object.fromEntries(new FormData(e.target)), photos } }); m.classList.add('hidden'); toast('Schade gemeld.'); pageBookings(); } catch (err) { toast(err.message, true); } };
  });
  $app.querySelectorAll('[data-nego]').forEach(btn => btn.onclick = () => openNego(list.find(x => x.id === btn.dataset.id), btn.dataset.nego === 'tegenbod', pageBookings));
}
// venster om een tegenbod (verhuurder) of nieuw bod (huurder) te doen
function openNego(b, host, done, showHistory = true) {
    const asking = b.price.askingPricePerHour || b.price.pricePerHour; const last = b.offers[b.offers.length - 1].pricePerHour;
    const min = host ? last + 0.5 : (lastOf(b, 'huurder') || 0) + 0.5;
    const max = host ? (lastOf(b, 'verhuurder') ?? asking) : last - 0.5;
    const value = Math.round((min + max) / 2 * 2) / 2;
    const m = document.getElementById('modal');
    m.innerHTML = `<div class="modal-box"><h2>${host ? 'Tegenbod doen' : 'Nieuw bod doen'}</h2>
      <p class="note">${host ? `${esc(b.guest)} bood ${eur(last)} per uur, je vraagprijs is ${eur(asking)}.` : `De verhuurder vraagt nu ${eur(last)} per uur. Je vorige bod was ${eur(lastOf(b, 'huurder'))}.`} Kies een bedrag tussen ${eur(min)} en ${eur(max)}.</p>
      ${showHistory ? negoChat(b, host ? 'verhuurder' : 'huurder') : ''}
      <form id="cf"><label class="field"><span>${host ? 'Jouw tegenbod' : 'Jouw nieuwe bod'} per uur (€)</span><input type="number" name="pricePerHour" step="0.5" min="${min}" max="${max}" value="${value}" required></label>
      <div class="meta" id="cfTot"></div>
      <label class="field"><span>Berichtje (optioneel)</span><textarea name="message" style="min-height:60px" placeholder="${host ? 'bv. Voor 14 euro mag je de keuken ook gebruiken.' : 'bv. Kunnen we afspreken op 13 euro? Dan ruimen we ook alles op.'}"></textarea></label>
      <button class="btn block">${host ? 'Tegenbod versturen' : 'Bod versturen'}</button></form></div>`;
    m.classList.remove('hidden'); m.onclick = ev => { if (ev.target === m) m.classList.add('hidden'); };
    const cf = m.querySelector('#cf'); const hrs = b.price.hours || 1;
    const tot = () => { const r = Number(cf.pricePerHour.value) || 0; m.querySelector('#cfTot').innerHTML = r ? `Huur voor ${b.price.billedHours || hrs} uur: <b>${eur(r * (b.price.billedHours || hrs))}</b>` : ''; };
    cf.oninput = tot; tot();
    cf.onsubmit = async e => { e.preventDefault(); try { await api(`/bookings/${b.id}/${host ? 'tegenbod' : 'bod'}`, { method: 'POST', body: { pricePerHour: cf.pricePerHour.value, message: cf.message.value } }); m.classList.add('hidden'); toast(host ? 'Tegenbod verstuurd.' : 'Nieuw bod verstuurd.'); done(); } catch (err) { toast(err.message, true); } };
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
      <p><b>Gekozen model: gesplitst.</b> De huurder betaalt ${s.guestFeePct}% commissie bovenop de huur (op de factuur heet dat "servicekosten"), de verhuurder betaalt ${s.hostFeePct}% commissie. Samen ${s.guestFeePct + s.hostFeePct}% per boeking, exclusief ${s.vatOnFeesPct}% btw (de huurder ziet dus ${+(s.guestFeePct * (1 + s.vatOnFeesPct / 100)).toFixed(2)}% servicekost). <a href="#/verdienmodel">Bekijk het verdienmodel en businessplan</a>.</p>
      <input type="hidden" name="feeModel" value="split">
      <div class="three" style="margin-top:12px">
        <label class="field"><span>Commissie huurder (%)</span><input type="number" step="0.1" min="0" name="guestFeePct" value="${s.guestFeePct}"></label>
        <label class="field"><span>Commissie verhuurder (%)</span><input type="number" step="0.1" min="0" name="hostFeePct" value="${s.hostFeePct}"></label>
        <label class="field"><span>Minimum commissie huurder (€ per boeking)</span><input type="number" step="0.5" min="0" name="guestFeeMin" value="${s.guestFeeMin}"></label>
        <label class="field"><span>Schadepot vergoedt max. (€ per boeking)</span><input type="number" step="10" min="0" name="damageCoverMax" value="${s.damageCoverMax || 250}"></label>
        <label class="field"><span>Schade melden tot (uur na de boeking)</span><input type="number" step="1" min="1" name="damageReportHours" value="${s.damageReportHours || 48}"></label>
        <label class="field"><span>Dagprijs: max. aangerekende uren</span><input type="number" step="1" min="0" name="maxBilledHours" value="${s.maxBilledHours}"></label>
        <label class="field"><span>Verenigingsabonnement (€ per jaar)</span><input type="number" step="1" min="0" name="clubPrice" value="${s.clubPrice}"></label>
        <label class="field"><span>Btw op commissie (%)</span><input type="number" step="1" min="0" name="vatOnFeesPct" value="${s.vatOnFeesPct}"></label>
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
      <p class="meta" style="margin-top:8px">Enkel richtprijzen per uur, geen toeslagen. De verhuurder bepaalt zelf zijn prijs.</p>
      <div class="row"><button class="btn">Richtprijzen opslaan</button><button type="button" class="btn small secondary" id="resetAdvice">Terug naar de tabel van de groep</button></div>
    </form></div>
  <div class="panel"><h2>Businessplan: groei en kosten</h2>
    <p class="note">Pas de cijfers aan en de pagina <a href="#/verdienmodel">Verdienmodel & businessplan</a> rekent alles opnieuw uit, met de commissie van hierboven.</p>
    <form id="pf"><table class="list money planedit"><tr><th></th>${s.plan.years.map(y => `<th>${y}</th>`).join('')}</tr>
      ${[['spaces', 'Actieve ruimtes'], ['bookings', 'Boekingen'], ['avgRent', 'Gemiddelde huur per boeking (€)']].map(([kk, lbl]) => `<tr><td>${lbl}</td>${s.plan[kk].map((v, i) => `<td><input type="number" min="0" data-p="${kk}" data-i="${i}" value="${v}"></td>`).join('')}</tr>`).join('')}
    </table>
    <h3 style="margin-top:20px">Personeel</h3>
    <p class="note">Per jaar het aantal personen en het nettoloon per maand. Het bruto loon en de loonkost voor de BV worden automatisch berekend en komen in de kosten hieronder. Nettoloon 0 = onbezoldigd (bv. in bijberoep).</p>
    <div class="tablewrap"><table class="list staffedit"><tr><th>Wie</th><th>Statuut</th>${s.plan.years.map(y => `<th>${y}<br><small>aantal · netto/maand</small></th>`).join('')}<th></th></tr>
      ${s.plan.staff.rows.map((r, j) => `<tr><td><input data-sr="${j}" data-sf="name" value="${esc(r.name)}"></td>
        <td><select data-sr="${j}" data-sf="status">${Object.entries(STATUS_LABEL_STAFF).map(([k2, v]) => `<option value="${k2}" ${r.status === k2 ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
        ${[0, 1, 2].map(i => `<td class="nowrap"><input type="number" min="0" step="1" class="cnt" data-sr="${j}" data-sf="count" data-i="${i}" value="${r.count[i]}"> × € <input type="number" min="0" step="50" data-sr="${j}" data-sf="net" data-i="${i}" value="${r.net[i]}"><div class="meta" data-staffcalc="${j}-${i}"></div></td>`).join('')}
        <td><button type="button" class="linkbtn" data-delrow="${j}" title="Rij verwijderen">✕</button></td></tr>`).join('')}
    </table></div>
    <button type="button" class="btn small secondary" id="addStaff">+ Rij toevoegen</button>
    <details class="factors"><summary>Rekenregels loonkost</summary><div class="three" style="margin-top:10px">
      <label class="field"><span>Bediende: bruto = netto ×</span><input type="number" step="0.01" data-fac="bediende.netToGross" value="${s.plan.staff.factors.bediende.netToGross}"></label>
      <label class="field"><span>Bediende: maanden loon per jaar (incl. vakantiegeld, 13de maand)</span><input type="number" step="0.01" data-fac="bediende.months" value="${s.plan.staff.factors.bediende.months}"></label>
      <label class="field"><span>Bediende: RSZ werkgever (%)</span><input type="number" step="0.1" data-fac="bediende.employerPct" value="${s.plan.staff.factors.bediende.employerPct}"></label>
      <label class="field"><span>Bestuurder: bruto bezoldiging = netto ×</span><input type="number" step="0.01" data-fac="bestuurder.netToGross" value="${s.plan.staff.factors.bestuurder.netToGross}"></label>
      <label class="field"><span>Bestuurder: maanden per jaar</span><input type="number" step="0.01" data-fac="bestuurder.months" value="${s.plan.staff.factors.bestuurder.months}"></label>
      <label class="field"><span>Bestuurder: sociale bijdragen (% van bruto)</span><input type="number" step="0.1" data-fac="bestuurder.socialPct" value="${s.plan.staff.factors.bestuurder.socialPct}"></label>
      <label class="field"><span>Onbezoldigde bestuurder: sociale bijdrage per persoon per jaar (€)</span><input type="number" step="10" data-fac="bestuurder.minSocial" value="${s.plan.staff.factors.bestuurder.minSocial}"></label>
    </div></details>
    <table class="list money planedit"><tr><th colspan="4">Kosten (€ per jaar, exclusief btw)</th></tr>
      ${s.plan.costs.map((c, n) => `<tr class="cat"><td>${n + 1}. ${esc(c.name)}</td>${[0, 1, 2].map(i => `<td data-total="${c.key}" data-i="${i}"></td>`).join('')}</tr>
        <tbody data-staffitems="${c.key}"></tbody>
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
    af.querySelectorAll('[data-kind]').forEach(x => { a.prices[x.dataset.kind][x.dataset.i] = Number(x.value); }); return a; };
  const readPlan = () => { const p = JSON.parse(JSON.stringify(state.meta.settings.plan));
    pf.querySelectorAll('[data-p]').forEach(x => { p[x.dataset.p][x.dataset.i] = Number(x.value) || 0; });
    pf.querySelectorAll('[data-c]').forEach(x => { p.costs.find(c => c.key === x.dataset.c).items[x.dataset.j].values[x.dataset.i] = Number(x.value) || 0; });
    pf.querySelectorAll('[data-sr]').forEach(x => { const r = p.staff.rows[x.dataset.sr]; if (x.dataset.i !== undefined) r[x.dataset.sf][x.dataset.i] = Number(x.value) || 0; else r[x.dataset.sf] = x.value; });
    pf.querySelectorAll('[data-fac]').forEach(x => { const [a, b] = x.dataset.fac.split('.'); p.staff.factors[a][b] = Number(x.value) || 0; }); return p; };
  const planSim = () => { const d = Object.fromEntries(new FormData(f)); const c = computePlan({ ...state.meta.settings, guestFeePct: d.guestFeePct, hostFeePct: d.hostFeePct, plan: readPlan() });
    const e0 = v => eur(v).replace(',00', '');
    pf.querySelectorAll('[data-total]').forEach(td => { td.textContent = e0(c.costs.find(x => x.key === td.dataset.total).values[td.dataset.i]); });
    pf.querySelectorAll('[data-sum]').forEach(td => { td.textContent = e0(c.kosten[td.dataset.sum]); });
    pf.querySelectorAll('[data-staffitems]').forEach(tb => { tb.innerHTML = c.costs.find(x => x.key === tb.dataset.staffitems).items.filter(it => it.staff).map(it => `<tr class="sub auto"><td>${esc(it.name)} <span class="meta">(uit personeel)</span></td>${it.values.map(v => `<td>${e0(v)}</td>`).join('')}</tr>`).join(''); });
    (c.staff || []).forEach((r, j) => r.y.forEach((x, i) => { const el = pf.querySelector(`[data-staffcalc="${j}-${i}"]`); if (el) el.textContent = r.count[i] ? (r.net[i] ? `≈ ${e0(Math.round(x.gross))} bruto · kost ${e0(x.loon + x.sociaal)}/jaar` : `onbezoldigd · ${e0(x.sociaal)}/jaar soc. bijdragen`) : ''; }));
    pf.querySelector('#planSim').innerHTML = `Met ${c.pct}% commissie: ${c.P.years.map((y, i) => `<b>${y}</b> omzet ${eur(c.omzet[i])}, resultaat na belastingen <b>${eur(c.na[i])}</b>`).join(' · ')}`; };
  pf.oninput = planSim; f.addEventListener('input', planSim); planSim();
  const saveSettings = async (body, msg) => { try { state.meta.settings = await api('/admin/settings', { method: 'PUT', body }); state.meta = await api('/meta'); toast(msg); pageAdmin(); } catch (err) { toast(err.message, true); } };
  af.onsubmit = e => { e.preventDefault(); saveSettings({ advice: readAdvice() }, 'Richtprijzen opgeslagen.'); };
  pf.onsubmit = e => { e.preventDefault(); saveSettings({ plan: readPlan() }, 'Plancijfers opgeslagen.'); };
  pf.addEventListener('change', planSim);
  pf.querySelector('#addStaff').onclick = () => { const p = readPlan(); p.staff.rows.push({ name: 'Nieuwe medewerker', status: 'bediende', count: [0, 0, 1], net: [0, 0, 2100] }); saveSettings({ plan: p }, 'Rij toegevoegd.'); };
  pf.querySelectorAll('[data-delrow]').forEach(b => b.onclick = () => { const p = readPlan(); p.staff.rows.splice(Number(b.dataset.delrow), 1); saveSettings({ plan: p }, 'Rij verwijderd.'); });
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
  <div class="steps"><div class="step"><div class="n">1</div><h3>Plaats je ruimte</h3><p>Gratis. Kies zelf je prijs per uur, schoonmaakkost en beschikbare uren.</p></div>
  <div class="step"><div class="n">2</div><h3>Jij beslist</h3><p>Bevestig of weiger aanvragen, of zet direct boeken aan.</p></div>
  <div class="step"><div class="n">3</div><h3>Verdien bij</h3><p>Je krijgt de huurprijs min een kleine commissie uitbetaald.</p></div></div>
  <div class="panel" style="margin-top:28px"><h2>Basisregels</h2><p>Bij elke boeking gaat de huurder akkoord met deze regels. Daarnaast kiest elke verhuurder zelf wat er wel en niet mag in de ruimte, zoals geen vrijgezellenfeesten of een minimumleeftijd.</p>${baseRulesHtml()}</div>
  <div class="panel" style="margin-top:20px"><h2>Wat kost het?</h2><p>${fees} Een ruimte plaatsen is gratis.</p>
  <h3>Richtprijzen per uur</h3>${adviceTable()}
  <p class="note">Een richtprijs: de verhuurder kiest zelf of hij iets meer of minder vraagt.</p>
  <table class="list" style="margin:10px 0"><tr><th>Voorbeeld</th><th>Huur</th><th>Huurder betaalt</th><th>Verhuurder krijgt</th></tr>
  ${PRICE_EXAMPLES.map(([t, k, m2, h]) => { const p = adviceFor(k, m2); const x = calcFees(s, h * p); return `<tr><td>${typeOf(t).icon} ${esc(typeOf(t).label)}, ${m2} m²</td><td>${h} uur × ${eur(p)}</td><td>${eur(x.guestTotal)}</td><td>${eur(x.hostPayout)}</td></tr>`; }).join('')}</table>
  <p class="note">Een hele dag kost nooit meer dan ${s.maxBilledHours} uur huur. Verenigingen met een <a href="#/vereniging">abonnement van ${eur(s.clubPrice).replace(',00', '')} per jaar</a> betalen geen servicekosten.</p>
  <p class="note">Geen borg: huurders betalen enkel huur en servicekost. Is er schade of werd de ruimte niet proper achtergelaten, dan meldt de verhuurder dat binnen ${s.damageReportHours || 48} uur. unlocked vergoedt uit het schadepot (1% van de huur, uit de commissie) tot ${eur(s.damageCoverMax || 250).replace(',00', '')} per boeking, daarboven via de collectieve verzekering.</p></div>`;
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

// ---------- pagina: gesprek (zoals de chat op Vinted) ----------
let chatTimer = null;
async function pageChat(id) {
  if (!state.user) return showLogin(route);
  let b; try { b = await api('/bookings/' + id); } catch (e) { $app.innerHTML = `<div class="empty">${esc(e.message)} <a href="#/boekingen">Naar mijn boekingen</a></div>`; return; }
  const host = state.user.id === b.hostId; const me = host ? 'verhuurder' : 'huurder';
  const other = host ? (b.guest || 'Huurder') : (b.host || 'Verhuurder');
  $app.innerHTML = `<div class="chat">
    <div class="chat-head"><a href="#/boekingen" class="chat-back" aria-label="Terug naar mijn boekingen">←</a><span class="avatar">${initials(other)}</span>
      <div class="chat-who"><b>${esc(other)}</b><div class="meta">${host ? 'Huurder' : 'Verhuurder'} · reageert meestal binnen het uur</div></div>
      <button class="btn small secondary" id="swapRole" title="Demo: bekijk hetzelfde gesprek vanuit de andere kant">⇄ Bekijk als ${host ? 'huurder' : 'verhuurder'}</button></div>
    <a class="chat-item" href="#/ruimte/${b.listing.id}">${thumb(b.listing)}<div><b>${esc(b.listing.title)}</b>
      <div class="meta">${fmtDate(b.date)} · ${b.start}–${b.end === '23:59' ? '24:00' : b.end} · ${b.guests} pers.</div><div id="chatPrice"></div></div></a>
    <div class="chat-log" id="chatLog"></div>
    <div class="chat-actions" id="chatActs"></div>
    <form class="chat-input" id="chatForm"><input name="text" placeholder="Schrijf een bericht aan ${esc(other.split(' ')[0])}…" autocomplete="off" maxlength="1000"><button class="btn">Verstuur</button></form>
  </div>`;
  let sig = '';
  const draw = bk => {
    b = bk; sig = JSON.stringify([bk.status, bk.offers, bk.messages]);
    const asking = bk.price.askingPricePerHour || bk.listing.pricePerHour || bk.price.pricePerHour;
    const cur = bk.offers?.length ? bk.offers[bk.offers.length - 1].pricePerHour : asking;
    $app.querySelector('#chatPrice').innerHTML = `${cur < asking ? `<s class="meta">${eur(asking)}</s> ` : ''}<b>${eur(cur)}</b> / uur <span class="status ${bk.status}">${STATUS_LABEL[bk.status] || bk.status}</span>`;
    const t = iso => new Date(iso).toLocaleString('nl-BE', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    const hrs = bk.price.billedHours || bk.price.hours || 1;
    const items = [
      ...(bk.offers?.length ? [] : [{ at: bk.createdAt, kind: 'req' }]),
      ...(bk.offers || []).map((o, i) => ({ ...o, kind: 'offer', i })),
      ...(bk.messages || []).map(m => ({ ...m, kind: 'msg' })),
    ].sort((x, y) => new Date(x.at) - new Date(y.at));
    const who = by => by === me ? 'Jij' : esc((by === 'huurder' ? bk.guest : bk.host) || by);
    const log = items.map(it => {
      if (it.kind === 'req') return `<div class="chat-event">${who('huurder')} vroeg deze ruimte aan · ${t(it.at)}</div>`;
      if (it.kind === 'msg') return `<div class="cb ${it.by === me ? 'mine' : ''}"><div class="cb-text">${esc(it.text)}</div><div class="cb-time">${t(it.at)}</div></div>`;
      const title = it.i === 0 ? 'Bod' : it.by === 'huurder' ? 'Nieuw bod' : 'Tegenbod';
      return `<div class="cb offer ${it.by === me ? 'mine' : ''}"><div class="cb-who">${who(it.by)} · ${title}</div>
        <div class="cb-price">${eur(it.pricePerHour)}<span>/u</span> <s>${eur(asking)}</s></div>
        <div class="cb-sub">${eur(it.pricePerHour * hrs)} huur voor ${hrs} uur</div>
        ${it.message ? `<div class="cb-text">${esc(it.message)}</div>` : ''}<div class="cb-time">${t(it.at)}</div></div>`;
    }).join('');
    const end = { bevestigd: `🤝 ${bk.offers?.length ? `Akkoord op ${eur(cur)} per uur. ` : ''}De boeking is bevestigd.`, geweigerd: bk.offers?.length ? '✋ Geen akkoord, het bod werd geweigerd.' : '✋ De aanvraag werd geweigerd.', geannuleerd: `De boeking werd geannuleerd door de ${bk.cancelledBy || 'huurder'}.`, verlopen: '⏱️ Het bod is verlopen na 24 uur zonder antwoord.' }[bk.status];
    $app.querySelector('#chatLog').innerHTML = log + (end ? `<div class="chat-event ${bk.status}">${end}${bk.decidedAt ? ` · ${t(bk.decidedAt)}` : ''}</div>` : '');
    const L = $app.querySelector('#chatLog'); L.scrollTop = L.scrollHeight;
    const btn = (act, txt, cls = '') => `<button class="btn ${cls}" data-cact="${act}">${txt}</button>`;
    let acts = '';
    if (host && bk.status === 'bod') acts = `<div class="meta">${esc(bk.guest)} biedt ${eur(cur)} per uur in plaats van ${eur(asking)}. Wat doe je?</div><div class="chat-btns">${btn('bevestig', 'Aanvaarden')}${btn('tegenbod', 'Tegenbod doen', 'secondary')}${btn('weiger', 'Weigeren', 'danger')}</div>`;
    else if (host && bk.status === 'aangevraagd') acts = `<div class="chat-btns">${btn('bevestig', 'Aanvraag bevestigen')}${btn('weiger', 'Weigeren', 'danger')}</div>`;
    else if (!host && bk.status === 'tegenbod') acts = `<div class="meta">${esc(bk.host)} stelt ${eur(cur)} per uur voor.</div><div class="chat-btns">${btn('aanvaard', 'Aanvaarden')}${cur - (lastOf(bk, 'huurder') || 0) > 0.5 ? btn('bod', 'Nieuw bod doen', 'secondary') : ''}${btn('weiger', 'Weigeren', 'danger')}</div>`;
    else if (['bod', 'tegenbod', 'aangevraagd'].includes(bk.status)) acts = `<div class="meta">⏳ Wachten op antwoord van ${esc(other.split(' ')[0])}. ${bk.status === 'aangevraagd' ? '' : 'Een bod vervalt na 24 uur.'}</div>`;
    else if (bk.status === 'bevestigd') acts = `<div class="meta">✅ Geboekt. ${host ? `Jij ontvangt <b>${eur(bk.price.hostPayout)}</b>.` : `Totaal <b>${eur(bk.price.guestTotal)}</b>, inclusief servicekosten.`}</div>`;
    const A = $app.querySelector('#chatActs'); A.innerHTML = acts;
    A.querySelectorAll('[data-cact]').forEach(x => x.onclick = async () => {
      const act = x.dataset.cact;
      if (act === 'tegenbod' || act === 'bod') return openNego(b, act === 'tegenbod', refresh, false);
      try { draw(await api(`/bookings/${b.id}/${act}`, { method: 'POST' }).then(() => api('/bookings/' + b.id))); toast(act === 'weiger' ? 'Geweigerd.' : 'Aanvaard! 🤝'); } catch (e) { toast(e.message, true); }
    });
  };
  const refresh = async () => { if (!location.hash.startsWith('#/chat/' + id)) return; try { const bk = await api('/bookings/' + id); if (JSON.stringify([bk.status, bk.offers, bk.messages]) !== sig) draw(bk); } catch (e) {} };
  draw(b);
  clearInterval(chatTimer); chatTimer = setInterval(refresh, 2500);
  const f = $app.querySelector('#chatForm');
  f.onsubmit = async e => { e.preventDefault(); const text = f.text.value.trim(); if (!text) return; try { draw(await api(`/bookings/${b.id}/bericht`, { method: 'POST', body: { text } })); f.text.value = ''; } catch (err) { toast(err.message, true); } };
  $app.querySelector('#swapRole').onclick = async () => {
    const users = await api('/users'); const u = users.find(x => x.id === (host ? b.guestId : b.hostId));
    if (!u) return;
    try { setUser(await api('/login', { method: 'POST', body: { name: u.name, email: u.email } })); toast(`Je bekijkt het gesprek nu als ${u.name.split(' ')[0]}.`); pageChat(id); } catch (e) { toast(e.message, true); }
  };
}

// ---------- router ----------
async function route() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [, page, arg] = h.split('/');
  clearInterval(chatTimer);
  document.body.classList.toggle('presenting', page === 'presentatie');
  if (page === 'presentatie') return pagePresentation(arg);
  window.scrollTo(0, 0);
  document.querySelectorAll('.mainnav a').forEach(a => a.style.color = a.getAttribute('href') === '#/' + (page || '') ? 'var(--brand)' : '');
  try {
    if (!page) return await pageHome();
    if (page === 'ruimte') return await pageListing(arg);
    if (page === 'plaatsen') return await pageListingForm();
    if (page === 'bewerk') return await pageListingForm(arg);
    if (page === 'mijn-ruimtes') return await pageMyListings();
    if (page === 'boekingen') return await pageBookings();
    if (page === 'chat') return await pageChat(arg);
    if (page === 'beheer') return await pageAdmin();
    if (page === 'hoe-werkt-het') return pageHow();
    if (page === 'vereniging') return pageClub();
    if (page === 'verdienmodel') return pagePitch();
    $app.innerHTML = '<div class="empty">Pagina niet gevonden. <a href="#/">Naar de startpagina</a></div>';
  } catch (e) { $app.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}
// live demo in de presentatie (ingesloten met ?demo=1): start op de zoekpagina, datum en uren staan al klaar voor een matchavond
const DEMO = new URLSearchParams(location.search).has('demo');
if (DEMO) {
  const d = new Date(); d.setDate(d.getDate() + ((3 - d.getDay() + 7) % 7 || 7)); // volgende woensdag, Champions League
  Object.assign(filters, { date: d.toISOString().slice(0, 10), start: '20:30', end: '23:30', occasion: 'sport' });
  document.documentElement.classList.add('demo');
}
// in een presentatie: clicker-toetsen (PageDown/PageUp) gaan naar de slides, ook als de demo de focus heeft
if (window.parent !== window) window.addEventListener('keydown', e => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); window.parent.postMessage({ unlockedDeck: e.key === 'PageDown' ? 'next' : 'prev' }, location.origin); }
});
// online (GitHub Pages): toont de browser nog een oude versie uit de cache, laad dan meteen de nieuwste
(function checkFresh() {
  const me = document.querySelector('script[src^="app.js?v="]'); if (!me || new URLSearchParams(location.search).has('t')) return;
  const v = me.getAttribute('src').split('v=')[1];
  fetch('index.html', { cache: 'no-store' }).then(r => r.text()).then(t => {
    const live = (t.match(/app\.js\?v=([\w]+)/) || [])[1];
    if (live && live !== v) { const q = new URLSearchParams(location.search); q.set('t', Date.now()); location.replace(location.pathname + '?' + q + location.hash); }
  }).catch(() => {});
})();
(async function init() {
  state.meta = await api('/meta');
  if (state.user) { const users = await api('/users'); if (!users.some(u => u.id === state.user.id)) { state.user = null; localStorage.removeItem('unlocked_user'); } else { try { state.user = await api('/me'); localStorage.setItem('unlocked_user', JSON.stringify(state.user)); } catch {} } }
  renderUserbox();
  window.addEventListener('hashchange', route);
  route();
})();
