// unlocked — lokaal platform om restruimtes te verhuren.
// Geen externe packages nodig: start met `node server.js` (Node 18+).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DATA_DIR = process.env.UNLOCKED_DATA || path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SEED_FILE = path.join(ROOT, 'data', 'seed.json');
const PUBLIC = path.join(ROOT, 'public');
const UPLOADS = path.join(PUBLIC, 'uploads');

// ---------- opslag (JSON-bestand) ----------
function loadDb() {
  if (!fs.existsSync(DB_FILE)) fs.copyFileSync(SEED_FILE, DB_FILE);
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}
// plek op de kaart: midden van de gemeente of deelgemeente, een paar honderd meter verschoven
// (zoals bij Airbnb toont de kaart nooit het exacte adres, dat krijgt de huurder pas na de boeking)
const GEO = {
  hasselt: [50.9307, 5.3378], kiewit: [50.9566, 5.3462], kuringen: [50.9449, 5.3041], runkst: [50.9182, 5.3236], godsheide: [50.9537, 5.3772],
  'sint-lambrechts-herk': [50.9361, 5.2905], kermt: [50.9530, 5.2470], stevoort: [50.9170, 5.2470], stokrooie: [50.9640, 5.2880], wimmertingen: [50.8930, 5.3880],
  diepenbeek: [50.9093, 5.4152], zonhoven: [50.9897, 5.3661], genk: [50.9650, 5.5000], waterschei: [51.0000, 5.5120], winterslag: [50.9750, 5.4850], 'houthalen-helchteren': [51.0320, 5.3730], houthalen: [51.0320, 5.3730],
  alken: [50.8760, 5.3040], 'herk-de-stad': [50.9400, 5.1660], lummen: [50.9870, 5.1910], heusden: [51.0400, 5.2800], 'heusden-zolder': [51.0300, 5.3130], zolder: [51.0300, 5.3130], bilzen: [50.8700, 5.5180], tongeren: [50.7800, 5.4640], 'sint-truiden': [50.8160, 5.1860], beringen: [51.0490, 5.2260], leopoldsburg: [51.1170, 5.2580], maasmechelen: [50.9650, 5.6940], lommel: [51.2300, 5.3130], peer: [51.1310, 5.4590], bree: [51.1410, 5.5960], maaseik: [51.0980, 5.7880],
  leuven: [50.8798, 4.7005], brussel: [50.8467, 4.3525], antwerpen: [51.2194, 4.4025], gent: [51.0543, 3.7174], brugge: [51.2093, 3.2247], mechelen: [51.0257, 4.4776], aarschot: [50.9850, 4.8370], diest: [50.9840, 5.0510],
};
function geoFor(city, area, seedId = '') {
  const key = s => String(s || '').trim().toLowerCase().replace(/\s+/g, '-');
  const c = GEO[key(area)] || GEO[key(city)]; if (!c) return { lat: null, lng: null };
  let h = 0; for (const ch of seedId + city + area) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const r = 0.004 + (h % 1000) / 1000 * 0.006, a = (h % 360) * Math.PI / 180; // 300 tot 700 meter van het centrum
  return { lat: Math.round((c[0] + r * Math.sin(a)) * 1e5) / 1e5, lng: Math.round((c[1] + r * 1.6 * Math.cos(a)) * 1e5) / 1e5 };
}
let db = loadDb();
// oudere db.json aanvullen met nieuwe instellingen en richtprijzen
function migrate() {
  // beslissing 29 nov 2026: standaard 10% huurder + 10% verhuurder (eenmalig omzetten, daarna vrij instelbaar)
  if (db.settings && !db.settings.feeRev2) { db.settings.guestFeePct = 10; db.settings.hostFeePct = 10; db.settings.feeRev2 = true; }
  if (db.settings && !db.settings.adviceRev2) { delete db.settings.advice; db.settings.adviceRev2 = true; } // nieuwe richtprijzentabel van de groep
  if (db.settings && !db.settings.adviceRev3) { if (db.settings.advice) { delete db.settings.advice.perBooking; delete db.settings.advice.functions; } db.settings.adviceRev3 = true; } // geen toeslagen meer, enkel richtprijstabel
  if (db.settings && !db.settings.feeRev3) { db.settings.vatOnFeesPct = 21; db.settings.feeRev3 = true; } // commissie is exclusief btw
  if (db.settings && !db.settings.planRev8) { delete db.settings.plan; db.settings.planRev2 = db.settings.planRev3 = db.settings.planRev4 = db.settings.planRev5 = db.settings.planRev6 = db.settings.planRev7 = db.settings.planRev8 = true; } // plan rev 85 (lonen 2026)
  if (db.settings && !db.settings.planRev6) { delete db.settings.plan; db.settings.planRev2 = db.settings.planRev3 = db.settings.planRev4 = db.settings.planRev5 = db.settings.planRev6 = true; } // plancijfers herrekend voor 10% + 10%
  const seed = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
  db.settings = { ...DEFAULT_SETTINGS, ...db.settings, feeModel: 'split' };
  for (const k of ['maxDeposit', 'depositReleaseHours']) delete db.settings[k]; // borg vervallen (29/11/2026)
  for (const l of db.listings) delete l.deposit;
  if (!db.settings.photosRev1) { // voorbeeldruimtes met foto's (29/11/2026) vooraan zetten
    const ids = ['l_zaal', 'l_tuin', 'l_kantine', 'l_bureau', 'l_klas', 'l_loods'];
    for (const sid of ids) { const sl = seed.listings.find(x => x.id === sid); if (!sl) continue; const i = db.listings.findIndex(x => x.id === sid); if (i >= 0) db.listings.splice(i, 1); db.listings.unshift(JSON.parse(JSON.stringify(sl))); }
    db.listings = [...ids.map(id => db.listings.find(x => x.id === id)).filter(Boolean), ...db.listings.filter(x => !ids.includes(x.id))];
    db.settings.photosRev1 = true;
  }
  if (!db.settings.photosRev2) { // 30/11/2026: 8 voorbeeldruimtes van particulieren met scherpe foto's (geen zaal, kantine of klaslokaal meer)
    const gone = ['l_zaal', 'l_kantine', 'l_klas'];
    db.listings = db.listings.filter(x => !gone.includes(x.id));
    for (const x of [...db.bookings, ...(db.reviews || [])]) if (x.listingId === 'l_zaal') x.listingId = 'l_keuken';
    db.bookings = db.bookings.filter(x => !gone.includes(x.listingId));
    if (db.reviews) db.reviews = db.reviews.filter(x => !gone.includes(x.listingId));
    const ids = seed.listings.map(x => x.id);
    db.listings = [...ids.map(id => JSON.parse(JSON.stringify(seed.listings.find(x => x.id === id)))), ...db.listings.filter(x => !ids.includes(x.id))];
    db.settings.photosRev1 = db.settings.photosRev2 = true;
  }
  if (!db.settings.locRev1) { // 30/11/2026: de 8 voorbeeldruimtes liggen in en rond Hasselt (pilootstad), met een plek op de kaart
    for (const sl of seed.listings) { const l = db.listings.find(x => x.id === sl.id); if (l) for (const k of ['city', 'area', 'lat', 'lng']) l[k] = sl[k]; }
    db.settings.locRev1 = true;
  }
  if (!db.settings.photosRev3) { // 30/11/2026: kelderbar (live demo) met fotogalerij
    const sl = seed.listings.find(x => x.id === 'l_kelder'), l = db.listings.find(x => x.id === 'l_kelder');
    if (sl && l) for (const k of ['image', 'photos', 'description', 'capacity']) l[k] = JSON.parse(JSON.stringify(sl[k]));
    db.settings.photosRev3 = true;
  }
  for (const b of db.bookings) { if (b.price) delete b.price.deposit; delete b.depositStatus; if (b.depositClaim && !b.damageReport) b.damageReport = { ...b.depositClaim, status: 'in behandeling' }; delete b.depositClaim; }
  for (const k of ['protectionFee', 'protectionFeeLow', 'protectionThreshold']) delete db.settings[k]; // keuze: gesplitst, 10% verhuurder + 6% huurder
  for (const t of db.types) delete t.priceRange; // vervangen door de richtprijzentabel
  if (!db.baseRules) db.baseRules = seed.baseRules;
  if (!db.restrictions) db.restrictions = seed.restrictions;
  for (const o of seed.occasions) if (!db.occasions.some(x => x.id === o.id)) db.occasions.push(o);
  for (const l of db.listings) if (typeof l.lat !== 'number') Object.assign(l, geoFor(l.city, l.area, l.id));
  for (const l of db.listings) { if (!l.restrictions) l.restrictions = []; if (!l.minAge) l.minAge = 18; if (l.quietFrom === undefined) l.quietFrom = null; if (l.acceptsOffers === undefined) l.acceptsOffers = true; if (!l.minOfferPct) l.minOfferPct = 70; if (!SPACE_KINDS.some(k => k.key === l.spaceKind)) l.spaceKind = guessKind(l); }
}
function save() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
const id = (p) => p + '_' + crypto.randomBytes(5).toString('hex');
const round2 = (n) => Math.round(n * 100) / 100;

// ---------- prijsberekening (commissiemodel) ----------
function hoursBetween(start, end) {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  return ((eh * 60 + em) - (sh * 60 + sm)) / 60;
}
// Prijslogica volgens het businessplan (betaalbaar houden):
// - gast betaalt huur + servicekost (minimum €2); geen borg: schade gedekt uit de commissie en de verzekering
// - verhuurder krijgt huur min 10% commissie
// - dagprijs: een boeking rekent nooit meer dan 6 uur huur aan
// - verenigingen met een abonnement (€49/jaar) betalen geen servicekost
const eurTxt = n => '€ ' + Number(n).toFixed(2).replace('.', ',');
const OFFER_HOURS = 24; // een bod of tegenbod vervalt na 24 uur
// schade: geen borg meer (beslissing 29/11/2026); schade wordt gedekt uit de commissie (schadepotje) en de collectieve verzekering
function bookingEnd(b) { return new Date(`${b.date}T${b.end === '23:59' ? '23:59' : b.end}:00`).getTime(); }
function expireOffers() {
  const now = Date.now(); let changed = false;
  for (const b of db.bookings) if (['bod', 'tegenbod'].includes(b.status) && b.offers?.length && now - new Date(b.offers[b.offers.length - 1].at).getTime() > OFFER_HOURS * 3600e3) { b.status = 'verlopen'; changed = true; }
  if (changed) save();
}
// businessplan (instelbaar in Beheer; de pitchpagina rekent hiermee)
const DEFAULT_PLAN = {
  years: [2027, 2028, 2029], spaces: [300, 1200, 3500], bookings: [2500, 12000, 36000], avgRent: [65, 70, 75],
  // kosten per categorie met deelposten (businessplan 29 nov 2026); variable = schaalt mee met het aantal boekingen
  costs: [
    { key: 'opstart', name: 'Opstartkosten', items: [
      { name: 'Notaris', values: [1200, 0, 0] },
      { name: 'Financieel plan en inschrijving KBO', values: [400, 0, 0] },
      { name: 'Merkregistratie Benelux', values: [250, 0, 0] },
    ] },
    { key: 'boekhouding', name: 'Boekhouding en administratie', items: [
      { name: 'Boekhouder', values: [2000, 3000, 4500] },
      { name: 'Neerlegging jaarrekening NBB', values: [100, 100, 100] },
      { name: 'Jurist en fiscalist', values: [250, 1000, 2000] },
      { name: 'Sociaal secretariaat en preventiedienst', values: [0, 0, 1400] },
      { name: 'Bankkosten', values: [0, 300, 500] },
    ] },
    // personeel en sociale bijdragen worden berekend uit 'staff' hieronder (instelbaar in Beheer)
    { key: 'personeel', name: 'Personeel (lonen)', items: [] },
    { key: 'sociaal', name: 'Sociale bijdragen en werkgeverslasten', items: [
      { name: 'Vermindering eerste en tweede aanwerving', values: [0, 0, -12000] },
    ] },
    { key: 'verzekering', name: 'Verzekeringen', items: [
      { name: 'Collectieve polis hosts en gasten', values: [2000, 8000, 20000] },
      { name: 'BA uitbating', values: [500, 500, 1000] },
      { name: 'Cyberverzekering', values: [500, 500, 500] },
      { name: 'Arbeidsongevallen', values: [0, 0, 800] },
    ] },
    { key: 'it', name: 'IT en platform', items: [
      { name: 'Domeinnamen', values: [15, 50, 100] },
      { name: 'Hosting en database', values: [120, 900, 2400] },
      { name: 'Zakelijke e-mail', values: [24, 350, 500] },
      { name: 'Mails en sms naar gebruikers', values: [0, 400, 1000] },
      { name: 'Beveiliging en back-ups', values: [36, 340, 1100] },
      { name: 'Software-abonnementen', values: [105, 560, 1200] },
      { name: 'Betaalprovider (per boeking)', values: [3210, 16380, 52110], variable: true },
      { name: 'Verificatie hosts (itsme)', values: [300, 700, 1800], variable: true },
      { name: 'AI-chatbot', values: [600, 2400, 6000], variable: true },
    ] },
    { key: 'fraude', name: 'Fraude en terugboekingen', items: [
      { name: 'Fraude en terugboekingen (per boeking)', values: [490, 2520, 8100], variable: true },
    ] },
    { key: 'schadepot', name: 'Schadepot (1% van de huur)', items: [
      { name: 'Schadepot: vergoeding schade tot € 250 per boeking (1% van het boekingsvolume)', values: [1625, 8400, 27000], variable: true },
    ] },
    { key: 'marketing', name: 'Marketing', items: [
      { name: 'Online advertenties', values: [1000, 12000, 35000] },
      { name: 'Drukwerk', values: [400, 1500, 5000] },
      { name: 'Lokale acties en events', values: [400, 5000, 12000] },
      { name: 'Foto\'s en content', values: [200, 2500, 6000] },
      { name: 'Doorverwijsbonus', values: [0, 4000, 12000] },
    ] },
    { key: 'kantoor', name: 'Kantoor, verplaatsingen en materiaal', items: [
      { name: 'Verplaatsingen', values: [0, 1200, 2500] },
      { name: 'Coworking of vergaderruimte', values: [0, 500, 1500] },
      { name: 'Klein materiaal', values: [0, 300, 1000] },
    ] },
    { key: 'onvoorzien', name: 'Onvoorzien', items: [
      { name: 'Onvoorzien (prijsstijgingen, juridisch advies bij een geschil, gebaar naar een klant, kapot materiaal, kleine boetes)', values: [500, 3000, 8000] },
    ] },
  ],
  taxLow: 20, taxHigh: 25, taxThreshold: 100000,
  // personeel per jaar: aantal personen en nettoloon per maand; statuut bepaalt hoe bruto en loonkost berekend worden
  staff: {
    rows: [
      { name: 'Oprichters', status: 'bestuurder', count: [2, 2, 2], net: [0, 2100, 2100] },
      { name: 'Medewerkers', status: 'bediende', count: [0, 0, 2], net: [0, 0, 2100] },
    ],
    factors: {
      bediende: { netToGross: 1.131, months: 13.92, employerPct: 23.35 }, // € 2.100 netto = € 2.375 bruto (werkbonus); RSZ ≈ 25% op 13 maanden
      bestuurder: { netToGross: 1.3464, months: 12, socialPct: 20.57, minSocial: 0 }, // tarieven 2026: ≈ € 6.980 sociale bijdragen per persoon
    },
  },
};
// richtprijzen (tabel van de groep, instelbaar in Beheer): prijs per uur volgens oppervlakte en soort ruimte
// sizes = bovengrenzen in m² (laatste rij is "groter dan"), prices[soort][rij]
const SPACE_KINDS = [
  { key: 'buiten', label: 'Buitenruimte' },
  { key: 'onverwarmd', label: 'Binnenruimte (onverwarmd)' },
  { key: 'verwarmd', label: 'Binnenruimte verwarmd' },
  { key: 'bemeubeld', label: 'Binnenruimte verwarmd + bemeubeld' },
];
const DEFAULT_ADVICE = {
  sizes: [30, 60, 90, 120, 150, 300],
  prices: {
    buiten: [5, 8, 10, 12, 15, 20, 25],
    onverwarmd: [6, 10, 13, 16, 20, 25, 35],
    verwarmd: [8, 12, 16, 20, 25, 32, 45],
    bemeubeld: [10, 15, 20, 25, 30, 40, 55],
  },
};
// standaard soort ruimte als de verhuurder (nog) niets koos
function guessKind(l) {
  if (['tuin'].includes(l.type)) return 'buiten';
  if (['living', 'bureau'].includes(l.type)) return 'bemeubeld';
  if ((l.amenities || []).includes('verwarming') || ['kelder', 'keuken', 'zaal'].includes(l.type)) return 'verwarmd';
  return 'onverwarmd';
}
const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
function cleanStaff(b, old) {
  if (!b) return old;
  const pos3 = (a, o) => [0, 1, 2].map(i => Math.max(0, num(a?.[i], o?.[i] || 0)));
  const rows = (Array.isArray(b.rows) ? b.rows : old.rows).slice(0, 10).map(r => ({
    name: String(r.name || 'Personeel').trim().slice(0, 40) || 'Personeel', status: ['bediende', 'bestuurder'].includes(r.status) ? r.status : 'bediende',
    count: pos3(r.count, []).map(Math.round), net: pos3(r.net, []),
  }));
  const f = b.factors || {}, of = old.factors;
  return { rows, factors: {
    bediende: { netToGross: num(f.bediende?.netToGross, of.bediende.netToGross), months: num(f.bediende?.months, of.bediende.months), employerPct: num(f.bediende?.employerPct, of.bediende.employerPct) },
    bestuurder: { netToGross: num(f.bestuurder?.netToGross, of.bestuurder.netToGross), months: num(f.bestuurder?.months, of.bestuurder.months), socialPct: num(f.bestuurder?.socialPct, of.bestuurder.socialPct), minSocial: num(f.bestuurder?.minSocial, of.bestuurder.minSocial) },
  } };
}
function cleanPlan(b, old) {
  const arr3 = (a, o) => [0, 1, 2].map(i => Math.max(0, Math.round(num(a?.[i], o[i]))));
  return {
    years: arr3(b.years, old.years), spaces: arr3(b.spaces, old.spaces), bookings: arr3(b.bookings, old.bookings), avgRent: arr3(b.avgRent, old.avgRent),
    costs: old.costs.map(c => { const n = (b.costs || []).find(x => x.key === c.key); return { ...c, items: c.items.map((it, j) => ({ ...it, values: [0, 1, 2].map(i => Math.round(num(n?.items?.[j]?.values?.[i], it.values[i]))) })) }; }),
    taxLow: num(b.taxLow, old.taxLow), taxHigh: num(b.taxHigh, old.taxHigh), taxThreshold: num(b.taxThreshold, old.taxThreshold),
    staff: cleanStaff(b.staff, old.staff || DEFAULT_PLAN.staff),
  };
}
function cleanAdvice(b, old) {
  const out = JSON.parse(JSON.stringify(old));
  if (Array.isArray(b.sizes) && b.sizes.length === out.sizes.length) {
    const sz = b.sizes.map(x => Math.max(1, Math.round(num(x, 1))));
    if (sz.every((x, i) => i === 0 || x > sz[i - 1])) out.sizes = sz; // grenzen moeten oplopen
  }
  for (const k of SPACE_KINDS.map(x => x.key)) if (Array.isArray(b.prices?.[k])) out.prices[k] = out.prices[k].map((v, i) => Math.max(0, num(b.prices[k][i], v)));
  return out;
}
const DEFAULT_SETTINGS = { feeModel: 'split', guestFeePct: 10, guestFeeMin: 2, hostFeePct: 10, hostOnlyFeePct: 15, vatOnFeesPct: 21,
  damageReportHours: 48, damageCoverMax: 250, plan: DEFAULT_PLAN, advice: DEFAULT_ADVICE, maxBilledHours: 6, clubPrice: 49, currency: 'EUR' };
function hasClub(user) { return !!(user && user.clubUntil && user.clubUntil >= new Date().toISOString().slice(0, 10)); }
function quote(listing, hours, guests, user, rate) {
  const s = db.settings;
  const billedHours = s.maxBilledHours > 0 ? Math.min(hours, s.maxBilledHours) : hours;
  const pricePerHour = rate || listing.pricePerHour;
  const base = round2(pricePerHour * billedHours);
  const cleaning = listing.cleaningFee || 0;
  const subtotal = round2(base + cleaning);
  const club = hasClub(user);
  let guestFee, hostFee;
  if (s.feeModel === 'host_only') {
    guestFee = 0;
    hostFee = round2(subtotal * s.hostOnlyFeePct / 100);
  } else {
    guestFee = club ? 0 : round2(Math.max(subtotal * s.guestFeePct / 100, s.guestFeeMin || 0));
    hostFee = round2(subtotal * s.hostFeePct / 100);
  }
  const vatOnFees = round2(guestFee * (s.vatOnFeesPct || 0) / 100);
  const hostVat = round2(hostFee * (s.vatOnFeesPct || 0) / 100); // commissie is exclusief btw, ook aan verhuurderskant
  const protection = 0; // geen aparte bijdrage: schade wordt gedekt uit de commissie
  const guestTotal = round2(subtotal + guestFee + vatOnFees + protection);
  const hostPayout = round2(subtotal - hostFee - hostVat);
  const platformRevenue = round2(guestFee + hostFee + protection);
  return { hours, billedHours, pricePerHour, askingPricePerHour: listing.pricePerHour, guests, base, cleaning, subtotal, guestFee, club, vatOnFees, protection,
    guestTotal, hostFee, hostVat, hostPayout, platformRevenue, feeModel: s.feeModel };
}
migrate();

function overlaps(listingId, date, start, end, ignoreId) {
  return db.bookings.some(b => b.listingId === listingId && b.date === date && b.id !== ignoreId &&
    ['aangevraagd', 'bevestigd', 'bod', 'tegenbod'].includes(b.status) && start < b.end && b.start < end);
}
const DEMO_USER = { name: 'Thomas', email: 'thomas@demo.unlocked.be' };
function decorateBooking(b) {
  const l = db.listings.find(x => x.id === b.listingId) || {};
  return { ...b, listing: { id: l.id, title: l.title, city: l.city, type: l.type, image: l.image, pricePerHour: l.pricePerHour },
    guest: (db.users.find(u => u.id === b.guestId) || {}).name, host: (db.users.find(u => u.id === b.hostId) || {}).name,
    reviewed: db.reviews.some(r => r.bookingId === b.id) };
}
function ratingOf(listingId) {
  const r = db.reviews.filter(x => x.listingId === listingId);
  if (!r.length) return { avg: null, count: 0 };
  return { avg: round2(r.reduce((a, x) => a + x.stars, 0) / r.length), count: r.length };
}
function publicListing(l) {
  const host = db.users.find(u => u.id === l.hostId);
  return { ...l, host: host ? { id: host.id, name: host.name, since: host.since } : null, rating: ratingOf(l.id) };
}

// ---------- http helpers ----------
function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}
function body(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 8e6) { reject(new Error('Te groot')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}); } catch (e) { reject(e); } });
  });
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };
function serveStatic(req, res, pathname) {
  let p = path.normalize(path.join(PUBLIC, decodeURIComponent(pathname)));
  if (!p.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  if (pathname === '/' || !fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(PUBLIC, 'index.html');
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}
function currentUser(req) {
  const uid = req.headers['x-user-id'];
  return db.users.find(u => u.id === uid) || null;
}

// ---------- API ----------
async function api(req, res, url) {
  const m = req.method; const p = url.pathname; const q = url.searchParams;
  const me = currentUser(req);
  expireOffers();
  let mt;

  if (p === '/api/meta' && m === 'GET')
    return send(res, 200, { types: db.types, occasions: db.occasions, amenities: db.amenities, settings: db.settings, spaceKinds: SPACE_KINDS, baseRules: db.baseRules, restrictions: db.restrictions });

  // gebruikers (demo-login zonder wachtwoord)
  if (p === '/api/users' && m === 'GET') return send(res, 200, db.users.map(({ id, name, email }) => ({ id, name, email })));
  if (p === '/api/login' && m === 'POST') {
    const b = await body(req);
    const name = String(b.name || '').trim(); const email = String(b.email || '').trim().toLowerCase();
    if (!name || !email.includes('@')) return send(res, 400, { error: 'Vul een naam en geldig e-mailadres in.' });
    let u = db.users.find(x => x.email === email);
    if (!u) { u = { id: id('u'), name, email, since: new Date().getFullYear() }; db.users.push(u); save(); }
    return send(res, 200, { ...u, club: hasClub(u) });
  }
  if (p === '/api/me' && m === 'GET') return me ? send(res, 200, { ...me, club: hasClub(me) }) : send(res, 401, { error: 'Niet ingelogd.' });
  // verenigingsabonnement (demo: geen echte betaling)
  if (p === '/api/me/club' && m === 'POST') {
    if (!me) return send(res, 401, { error: 'Log eerst in.' });
    const d = new Date(); d.setFullYear(d.getFullYear() + 1);
    me.clubUntil = d.toISOString().slice(0, 10); save();
    return send(res, 200, { ...me, club: true });
  }

  // ruimtes
  if (p === '/api/listings' && m === 'GET') {
    let list = db.listings.filter(l => l.active !== false);
    const text = (q.get('q') || '').toLowerCase();
    if (text) list = list.filter(l => (l.title + ' ' + l.city + ' ' + (l.area || '') + ' ' + l.description).toLowerCase().includes(text));
    if (q.get('type')) list = list.filter(l => l.type === q.get('type'));
    if (q.get('occasion')) list = list.filter(l => (l.occasions || []).includes(q.get('occasion')));
    if (q.get('guests')) list = list.filter(l => l.capacity >= Number(q.get('guests')));
    if (q.get('maxPrice')) list = list.filter(l => l.pricePerHour <= Number(q.get('maxPrice')));
    if (q.get('host')) list = db.listings.filter(l => l.hostId === q.get('host'));
    const date = q.get('date');
    if (date && q.get('start') && q.get('end')) list = list.filter(l => !overlaps(l.id, date, q.get('start'), q.get('end')));
    const sort = q.get('sort');
    if (sort === 'prijs') list.sort((a, b) => a.pricePerHour - b.pricePerHour);
    if (sort === 'capaciteit') list.sort((a, b) => b.capacity - a.capacity);
    if (sort === 'oppervlakte') list.sort((a, b) => (b.sizeM2 || 0) - (a.sizeM2 || 0));
    if (sort === 'score') list.sort((a, b) => (ratingOf(b.id).avg || 0) - (ratingOf(a.id).avg || 0));
    return send(res, 200, list.map(publicListing));
  }
  if (p === '/api/listings' && m === 'POST') {
    if (!me) return send(res, 401, { error: 'Log eerst in.' });
    const b = await body(req);
    const err = validateListing(b); if (err) return send(res, 400, { error: err });
    const l = { id: id('l'), hostId: me.id, createdAt: new Date().toISOString(), active: true, ...cleanListing(b) };
    Object.assign(l, geoFor(l.city, l.area, l.id));
    db.listings.push(l); save();
    return send(res, 201, publicListing(l));
  }
  if ((mt = p.match(/^\/api\/listings\/([\w-]+)$/))) {
    const l = db.listings.find(x => x.id === mt[1]);
    if (!l) return send(res, 404, { error: 'Ruimte niet gevonden.' });
    if (m === 'GET') {
      const bookings = db.bookings.filter(b => b.listingId === l.id && ['aangevraagd', 'bevestigd'].includes(b.status))
        .map(b => ({ date: b.date, start: b.start, end: b.end }));
      const reviews = db.reviews.filter(r => r.listingId === l.id).map(r => ({ ...r, author: (db.users.find(u => u.id === r.userId) || {}).name }));
      return send(res, 200, { ...publicListing(l), busy: bookings, reviews });
    }
    if (m === 'PUT') {
      if (!me || me.id !== l.hostId) return send(res, 403, { error: 'Alleen de verhuurder kan dit aanpassen.' });
      const b = await body(req);
      if (b.active !== undefined && Object.keys(b).length === 1) { l.active = !!b.active; save(); return send(res, 200, publicListing(l)); }
      const err = validateListing(b); if (err) return send(res, 400, { error: err });
      const moved = l.city !== String(b.city || '').trim() || (l.area || '') !== String(b.area || '').trim();
      Object.assign(l, cleanListing(b));
      if (moved || typeof l.lat !== 'number') Object.assign(l, geoFor(l.city, l.area, l.id));
      save();
      return send(res, 200, publicListing(l));
    }
  }

  // prijsofferte
  if (p === '/api/quote' && m === 'POST') {
    const b = await body(req);
    const l = db.listings.find(x => x.id === b.listingId);
    if (!l) return send(res, 404, { error: 'Ruimte niet gevonden.' });
    const h = hoursBetween(b.start, b.end);
    if (!(h > 0)) return send(res, 400, { error: 'Eindtijd moet na de starttijd liggen.' });
    const offer = Number(b.offerPricePerHour) || 0;
    return send(res, 200, quote(l, h, Number(b.guests) || 1, me, offer > 0 && offer < l.pricePerHour ? round2(offer) : 0));
  }

  // boekingen
  if (p === '/api/bookings' && m === 'POST') {
    if (!me) return send(res, 401, { error: 'Log eerst in om te boeken.' });
    const b = await body(req);
    const l = db.listings.find(x => x.id === b.listingId);
    if (!l) return send(res, 404, { error: 'Ruimte niet gevonden.' });
    if (l.hostId === me.id) return send(res, 400, { error: 'Je kan je eigen ruimte niet boeken.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) return send(res, 400, { error: 'Kies een datum.' });
    if (b.date < new Date().toISOString().slice(0, 10)) return send(res, 400, { error: 'Die datum ligt in het verleden.' });
    const h = hoursBetween(b.start || '', b.end || '');
    if (!(h > 0)) return send(res, 400, { error: 'Eindtijd moet na de starttijd liggen.' });
    if (h < (l.minHours || 1)) return send(res, 400, { error: `Minimum ${l.minHours} uur voor deze ruimte.` });
    if (b.start < (l.openFrom || '00:00') || b.end > (l.openUntil || '23:59')) return send(res, 400, { error: `Deze ruimte is beschikbaar van ${l.openFrom} tot ${l.openUntil === '23:59' ? '24:00' : l.openUntil}.` });
    const guests = Number(b.guests) || 1;
    if (guests > l.capacity) return send(res, 400, { error: `Maximaal ${l.capacity} personen.` });
    if (!b.agree) return send(res, 400, { error: 'Ga akkoord met de basisregels en de huisregels om te boeken.' });
    const occasion = String(b.occasion || '');
    if (!occasion) return send(res, 400, { error: 'Kies waarvoor je de ruimte wil gebruiken.' });
    if (occasion !== 'anders' && !(l.occasions || []).includes(occasion)) return send(res, 400, { error: 'De verhuurder laat deze gelegenheid niet toe in deze ruimte.' });
    if (occasion === 'anders' && !String(b.purpose || '').trim()) return send(res, 400, { error: 'Beschrijf kort waarvoor je de ruimte wil gebruiken.' });
    // afbieden (zoals Vinted): lager bod dan de vraagprijs
    let offer = Number(b.offerPricePerHour) || 0;
    if (offer && offer >= l.pricePerHour) offer = 0;
    if (offer) {
      if (l.acceptsOffers === false) return send(res, 400, { error: 'Deze verhuurder aanvaardt geen biedingen.' });
      const min = Math.ceil(l.pricePerHour * (l.minOfferPct || 70) / 100 * 2) / 2;
      if (offer < min) return send(res, 400, { error: `Je bod moet minstens ${min.toFixed(2).replace('.', ',')} euro per uur zijn.` });
      offer = round2(offer);
    }
    if (overlaps(l.id, b.date, b.start, b.end)) return send(res, 409, { error: 'Deze ruimte is dan al geboekt. Kies een ander tijdslot.' });
    const booking = { id: id('b'), listingId: l.id, guestId: me.id, hostId: l.hostId, date: b.date, start: b.start, end: b.end,
      guests, occasion, purpose: String(b.purpose || '').slice(0, 500), agreedToRules: true, status: offer ? 'bod' : l.instantBook ? 'bevestigd' : 'aangevraagd',
      offers: offer ? [{ by: 'huurder', pricePerHour: offer, message: String(b.offerMessage || '').trim().slice(0, 400), at: new Date().toISOString() }] : [],
      price: quote(l, h, guests, me, offer), createdAt: new Date().toISOString() };
    db.bookings.push(booking); save();
    return send(res, 201, booking);
  }
  if (p === '/api/bookings' && m === 'GET') {
    if (!me) return send(res, 401, { error: 'Log eerst in.' });
    const decorate = decorateBooking;
    return send(res, 200, {
      asGuest: db.bookings.filter(b => b.guestId === me.id).map(decorate).reverse(),
      asHost: db.bookings.filter(b => b.hostId === me.id).map(decorate).reverse(),
    });
  }
  // één boeking met het hele gesprek (zoals de chat op Vinted)
  if ((mt = p.match(/^\/api\/bookings\/([\w-]+)$/)) && m === 'GET') {
    if (!me) return send(res, 401, { error: 'Log eerst in.' });
    const bk = db.bookings.find(x => x.id === mt[1]);
    if (!bk || (bk.guestId !== me.id && bk.hostId !== me.id)) return send(res, 404, { error: 'Gesprek niet gevonden.' });
    return send(res, 200, decorateBooking(bk));
  }
  // chatbericht tussen huurder en verhuurder
  if ((mt = p.match(/^\/api\/bookings\/([\w-]+)\/bericht$/)) && m === 'POST') {
    if (!me) return send(res, 401, { error: 'Log eerst in.' });
    const bk = db.bookings.find(x => x.id === mt[1]);
    if (!bk || (bk.guestId !== me.id && bk.hostId !== me.id)) return send(res, 404, { error: 'Gesprek niet gevonden.' });
    const text = String((await body(req)).text || '').trim().slice(0, 1000);
    if (!text) return send(res, 400, { error: 'Schrijf eerst een bericht.' });
    (bk.messages = bk.messages || []).push({ by: me.id === bk.guestId ? 'huurder' : 'verhuurder', text, at: new Date().toISOString() });
    save(); return send(res, 201, decorateBooking(bk));
  }
  // live demo in de presentatie: wist enkel de boekingen van het demo-account en logt het in
  if (p === '/api/demo/reset' && m === 'POST') {
    let u = db.users.find(x => x.email === DEMO_USER.email);
    if (!u) { u = { id: id('u'), ...DEMO_USER, since: new Date().getFullYear() }; db.users.push(u); }
    db.bookings = db.bookings.filter(b => b.guestId !== u.id);
    db.reviews = db.reviews.filter(r => r.userId !== u.id);
    save(); return send(res, 200, { ...u, club: hasClub(u) });
  }
  if ((mt = p.match(/^\/api\/bookings\/([\w-]+)\/(bevestig|weiger|annuleer|tegenbod|aanvaard|bod)$/)) && m === 'POST') {
    const bk = db.bookings.find(x => x.id === mt[1]);
    if (!bk) return send(res, 404, { error: 'Boeking niet gevonden.' });
    const action = mt[2]; const isHost = me && me.id === bk.hostId; const isGuest = me && me.id === bk.guestId;
    const l = db.listings.find(x => x.id === bk.listingId);
    const reprice = rate => { const guest = db.users.find(u => u.id === bk.guestId); bk.price = quote(l, hoursBetween(bk.start, bk.end), bk.guests, guest, rate < l.pricePerHour ? rate : 0); };
    if (action === 'annuleer') {
      if (!isHost && !isGuest) return send(res, 403, { error: 'Geen toegang.' });
      if (!['aangevraagd', 'bevestigd', 'bod', 'tegenbod'].includes(bk.status)) return send(res, 400, { error: 'Kan niet meer geannuleerd worden.' });
      bk.status = 'geannuleerd'; bk.cancelledBy = isGuest ? 'huurder' : 'verhuurder';
    } else if (bk.status === 'aangevraagd') {
      if (!isHost || !['bevestig', 'weiger'].includes(action)) return send(res, 403, { error: 'Alleen de verhuurder kan dit.' });
      bk.status = action === 'bevestig' ? 'bevestigd' : 'geweigerd';
    } else if (bk.status === 'bod') {
      // verhuurder beslist over het bod van de huurder
      if (!isHost) return send(res, 403, { error: 'Alleen de verhuurder kan op een bod reageren.' });
      if (action === 'bevestig') { bk.status = 'bevestigd'; reprice(bk.offers[bk.offers.length - 1].pricePerHour); }
      else if (action === 'weiger') bk.status = 'geweigerd';
      else if (action === 'tegenbod') {
        const b = await body(req); const lastBid = bk.offers[bk.offers.length - 1].pricePerHour; const price = round2(Number(b.pricePerHour) || 0);
        const maxCounter = [...bk.offers].reverse().find(o => o.by === 'verhuurder')?.pricePerHour ?? l.pricePerHour;
        if (!(price > lastBid && price <= maxCounter)) return send(res, 400, { error: `Je tegenbod moet hoger dan ${eurTxt(lastBid)} en hoogstens ${eurTxt(maxCounter)} per uur zijn.` });
        bk.offers.push({ by: 'verhuurder', pricePerHour: price, message: String(b.message || '').trim().slice(0, 400), at: new Date().toISOString() }); bk.status = 'tegenbod'; reprice(price);
      } else return send(res, 400, { error: 'Onbekende actie.' });
    } else if (bk.status === 'tegenbod') {
      // huurder beslist over het tegenbod van de verhuurder
      if (!isGuest || !['aanvaard', 'weiger', 'bod'].includes(action)) return send(res, 403, { error: 'Alleen de huurder kan op een tegenbod reageren.' });
      if (action === 'bod') {
        // huurder doet een nieuw bod: hoger dan zijn vorige bod, lager dan het tegenbod
        const b = await body(req); const counter = bk.offers[bk.offers.length - 1].pricePerHour;
        const prevBid = [...bk.offers].reverse().find(o => o.by === 'huurder')?.pricePerHour ?? 0; const price = round2(Number(b.pricePerHour) || 0);
        if (!(price > prevBid && price < counter)) return send(res, 400, { error: `Je nieuwe bod moet hoger dan ${eurTxt(prevBid)} en lager dan ${eurTxt(counter)} per uur zijn.` });
        bk.offers.push({ by: 'huurder', pricePerHour: price, message: String(b.message || '').trim().slice(0, 400), at: new Date().toISOString() }); bk.status = 'bod'; reprice(price);
      } else bk.status = action === 'aanvaard' ? 'bevestigd' : 'geweigerd';
    } else return send(res, 400, { error: 'Deze boeking is al behandeld.' });
    bk.decidedAt = new Date().toISOString();
    save(); return send(res, 200, bk);
  }

  // schade melden: geen borg, unlocked betaalt uit het schadepotje (commissie) of via de collectieve verzekering
  if ((mt = p.match(/^\/api\/bookings\/([\w-]+)\/schade$/)) && m === 'POST') {
    const bk = db.bookings.find(x => x.id === mt[1]);
    if (!bk) return send(res, 404, { error: 'Boeking niet gevonden.' });
    if (!me || me.id !== bk.hostId) return send(res, 403, { error: 'Alleen de verhuurder kan schade melden.' });
    if (bk.status !== 'bevestigd') return send(res, 400, { error: 'Schade melden kan enkel bij een bevestigde boeking.' });
    if (bk.damageReport) return send(res, 400, { error: 'Voor deze boeking is al schade gemeld.' });
    if (Date.now() < new Date(bk.date + 'T00:00:00').getTime()) return send(res, 400, { error: 'Schade melden kan pas vanaf de dag van de boeking.' });
    if (Date.now() > bookingEnd(bk) + (db.settings.damageReportHours || 48) * 3600e3) return send(res, 400, { error: `Schade melden kan tot ${db.settings.damageReportHours || 48} uur na de boeking.` });
    const b = await body(req); const amount = round2(Number(b.amount) || 0); const reason = String(b.reason || '').trim().slice(0, 500);
    const photos = (Array.isArray(b.photos) ? b.photos : []).filter(x => typeof x === 'string' && (x.startsWith('/uploads/') || x.startsWith('data:image/'))).slice(0, 6);
    if (!(amount > 0)) return send(res, 400, { error: 'Geef een geschatte kost op.' });
    if (!reason) return send(res, 400, { error: 'Beschrijf kort de schade of wat er niet proper was.' });
    bk.damageReport = { amount, reason, photos, status: 'in behandeling', at: new Date().toISOString() };
    save(); return send(res, 200, bk);
  }

  // reviews
  if (p === '/api/reviews' && m === 'POST') {
    if (!me) return send(res, 401, { error: 'Log eerst in.' });
    const b = await body(req);
    const bk = db.bookings.find(x => x.id === b.bookingId && x.guestId === me.id);
    if (!bk || bk.status !== 'bevestigd') return send(res, 400, { error: 'Je kan enkel een bevestigde boeking beoordelen.' });
    if (db.reviews.some(r => r.bookingId === bk.id)) return send(res, 400, { error: 'Al beoordeeld.' });
    const stars = Math.max(1, Math.min(5, Number(b.stars) || 5));
    const r = { id: id('r'), bookingId: bk.id, listingId: bk.listingId, userId: me.id, stars, text: String(b.text || '').slice(0, 1000), date: new Date().toISOString().slice(0, 10) };
    db.reviews.push(r); save(); return send(res, 201, r);
  }

  // foto upload (base64 data-URL)
  if (p === '/api/upload' && m === 'POST') {
    if (!me) return send(res, 401, { error: 'Log eerst in.' });
    const b = await body(req);
    const mm = String(b.dataUrl || '').match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/);
    if (!mm) return send(res, 400, { error: 'Enkel PNG, JPG of WEBP.' });
    fs.mkdirSync(UPLOADS, { recursive: true });
    const name = id('img') + '.' + (mm[1] === 'jpeg' ? 'jpg' : mm[1]);
    fs.writeFileSync(path.join(UPLOADS, name), Buffer.from(mm[2], 'base64'));
    return send(res, 201, { url: '/uploads/' + name });
  }

  // beheer: commissie-instellingen + omzet
  if (p === '/api/admin/settings' && m === 'PUT') {
    const b = await body(req);
    const s = db.settings;
    for (const k of ['guestFeePct', 'guestFeeMin', 'hostFeePct', 'vatOnFeesPct', 'damageReportHours', 'damageCoverMax', 'maxBilledHours', 'clubPrice']) if (b[k] !== undefined) s[k] = Math.max(0, Number(b[k]) || 0);
    if (b.plan) s.plan = cleanPlan(b.plan, s.plan);
    if (b.advice) s.advice = cleanAdvice(b.advice, s.advice);
    if (b.resetPlan) s.plan = JSON.parse(JSON.stringify(DEFAULT_PLAN));
    if (b.resetAdvice) s.advice = JSON.parse(JSON.stringify(DEFAULT_ADVICE));
    save(); return send(res, 200, s);
  }
  if (p === '/api/admin/stats' && m === 'GET') {
    const conf = db.bookings.filter(b => b.status === 'bevestigd');
    const sum = k => round2(conf.reduce((a, b) => a + (b.price[k] || 0), 0));
    return send(res, 200, {
      listings: db.listings.length, users: db.users.length, bookings: db.bookings.length, confirmed: conf.length,
      gmv: sum('guestTotal'), hostPayouts: sum('hostPayout'), guestFees: sum('guestFee'), hostFees: sum('hostFee'),
      protection: sum('protection'), platformRevenue: sum('platformRevenue'),
      recent: db.bookings.slice(-10).reverse().map(b => ({ id: b.id, date: b.date, status: b.status, title: (db.listings.find(l => l.id === b.listingId) || {}).title, total: b.price.guestTotal, revenue: b.price.platformRevenue })),
    });
  }
  if (p === '/api/admin/reset' && m === 'POST') {
    const keep = db.settings; fs.copyFileSync(SEED_FILE, DB_FILE); db = loadDb(); db.settings = keep; migrate(); save(); return send(res, 200, { ok: true }); // instellingen (commissie, plan, richtprijzen) blijven behouden
  }

  return send(res, 404, { error: 'Onbekend endpoint.' });
}

function validateListing(b) {
  if (!String(b.title || '').trim()) return 'Geef je ruimte een titel.';
  if (!String(b.city || '').trim()) return 'Vul de gemeente in.';
  if (!db.types.some(t => t.id === b.type)) return 'Kies een type ruimte.';
  if (!(Number(b.pricePerHour) > 0)) return 'Vul een prijs per uur in.';
  if (!(Number(b.capacity) > 0)) return 'Vul het maximum aantal personen in.';
  if (!(b.occasions || []).length) return 'Kies minstens één gelegenheid die je toelaat.';
  return null;
}
function cleanListing(b) {
  const str = (v, n) => String(v || '').trim().slice(0, n);
  return {
    title: str(b.title, 90), type: b.type, spaceKind: SPACE_KINDS.some(k => k.key === b.spaceKind) ? b.spaceKind : guessKind(b), city: str(b.city, 60), area: str(b.area, 60), description: str(b.description, 3000),
    rules: str(b.rules, 1500), pricePerHour: round2(Number(b.pricePerHour)), cleaningFee: round2(Math.max(0, Number(b.cleaningFee) || 0)),
    capacity: Math.round(Number(b.capacity)), sizeM2: Math.round(Number(b.sizeM2) || 0) || null,
    minHours: Math.max(1, Math.round(Number(b.minHours) || 1)), openFrom: b.openFrom || '08:00', openUntil: b.openUntil || '23:00',
    instantBook: !!b.instantBook, acceptsOffers: b.acceptsOffers !== false && b.acceptsOffers !== '',
    minOfferPct: [50, 60, 70, 80, 90].includes(Number(b.minOfferPct)) ? Number(b.minOfferPct) : 70, amenities: (b.amenities || []).filter(a => db.amenities.some(x => x.id === a)),
    occasions: (b.occasions || []).filter(o => db.occasions.some(x => x.id === o)),
    restrictions: (b.restrictions || []).filter(r => db.restrictions.some(x => x.id === r)),
    minAge: [16, 18, 21, 25].includes(Number(b.minAge)) ? Number(b.minAge) : 18,
    quietFrom: /^\d{2}:\d{2}$/.test(b.quietFrom || '') ? b.quietFrom : null, image: str(b.image, 300) || null,
  };
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    serveStatic(req, res, url.pathname);
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Er ging iets mis: ' + e.message });
  }
}).listen(PORT, () => console.log(`unlocked draait op http://localhost:${PORT}`));
