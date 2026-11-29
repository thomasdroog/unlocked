// unlocked: pagina "Verdienmodel & businessplan" voor de pitch.
// Cijfers komen uit het businessplan unlocked 2027–2029 (zuinige versie).
const PLAN_DOC = 'https://claude.ai/artifact/8n9nekqKoow6hKbJK2H1XF';
const SCHEMA_SVG = true; // schema-afbeelding public/verdienmodel.svg (zonder borg)
const r10 = n => Math.round(n / 10) * 10;
// rekent het hele plan uit met de instellingen uit Beheer (commissie, groei, kosten)
// loonkost per jaar uit het personeel (aantal, nettoloon per maand, statuut)
const STATUS_LABEL_STAFF = { bediende: 'Bediende (werknemer)', bestuurder: 'Zelfstandig bestuurder' };
const pv = (p, s) => String(+(p * (1 + (s.vatOnFeesPct || 0) / 100)).toFixed(2)).replace('.', ',');
function staffRow(r, F, i) {
  const n = r.count[i] || 0, net = r.net[i] || 0;
  if (!n) return { gross: 0, loon: 0, sociaal: 0 };
  const r10 = x => Math.round(x / 10) * 10; // per persoon afgerond op € 10, zoals in het businessplan
  if (r.status === 'bestuurder') {
    const f = F.bestuurder; const gross = net * f.netToGross; const pp = r10(gross * f.months);
    return { gross, loon: n * pp, sociaal: n * r10(net ? pp * f.socialPct / 100 : f.minSocial) };
  }
  const f = F.bediende; const gross = net * f.netToGross; const pp = r10(gross * f.months);
  return { gross, loon: n * pp, sociaal: n * r10(pp * f.employerPct / 100) };
}
function computeStaff(P) {
  const st = P.staff; if (!st) return null;
  return st.rows.map(r => ({ ...r, y: [0, 1, 2].map(i => staffRow(r, st.factors, i)) }));
}
function computePlan(s, factor = 1) {
  const P = s.plan; const pct = (Number(s.guestFeePct) || 0) + (Number(s.hostFeePct) || 0);
  const yrs = [0, 1, 2];
  const bookings = yrs.map(i => Math.round(P.bookings[i] * factor));
  const volume = yrs.map(i => bookings[i] * P.avgRent[i]);
  const omzet = yrs.map(i => Math.round(volume[i] * pct / 100));
  // kosten per categorie = som van de deelposten; posten per boeking schalen mee met het aantal boekingen
  const staff = computeStaff(P);
  const staffItems = { personeel: staff ? staff.map(r => ({ name: `${r.name} (${STATUS_LABEL_STAFF[r.status].toLowerCase()})`, values: r.y.map(x => x.loon), staff: true })) : [],
    sociaal: staff ? staff.map(r => ({ name: `${r.name}: ${r.status === 'bestuurder' ? 'sociale bijdragen zelfstandige' : 'RSZ werkgever'}`, values: r.y.map(x => x.sociaal), staff: true })) : [] };
  const costs = P.costs.map(c => { const items = [...(staffItems[c.key] || []), ...(c.items || [{ name: c.name, values: c.values, variable: c.variable }])].map(it => ({ ...it, values: it.values.map(v => Math.round(v * (it.variable ? factor : 1))) }));
    return { ...c, items, values: yrs.map(i => items.reduce((a, it) => a + it.values[i], 0)) }; });
  const kosten = yrs.map(i => costs.reduce((a, c) => a + c.values[i], 0));
  const voor = yrs.map(i => omzet[i] - kosten[i]);
  const r5 = x => Math.ceil(x / 5) * 5; // zoals in het businessplan
  let carry = 0; const tax = yrs.map(i => { const t = voor[i] + carry; if (t <= 0) { carry = t; return 0; } carry = 0; return r5(P.taxLow / 100 * Math.min(t, P.taxThreshold) + P.taxHigh / 100 * Math.max(0, t - P.taxThreshold)); });
  const na = yrs.map(i => voor[i] - tax[i]);
  const cum = na.map((_, i) => na.slice(0, i + 1).reduce((a, b) => a + b, 0));
  return { P, pct, bookings, volume, omzet, costs, kosten, voor, tax, na, cum, staff };
}
const k = n => (n < 0 ? '−' : '') + '€ ' + Math.abs(n).toLocaleString('nl-BE');
const ks = n => (n > 0 ? '+' : '') + k(n);

function omzetKostenChart(c) {
  const rows = c.P.years.map((y, i) => ({ y, omzet: c.omzet[i], kosten: c.kosten[i] }));
  const top = Math.max(...c.omzet, ...c.kosten, 1); const step = top > 400000 ? 200000 : top > 200000 ? 100000 : top > 80000 ? 50000 : 20000;
  const W = 640, H = 260, pad = { l: 64, r: 12, t: 20, b: 30 }, max = Math.ceil(top * 1.12 / step) * step;
  const x0 = i => pad.l + i * ((W - pad.l - pad.r) / 3), gw = (W - pad.l - pad.r) / 3, bw = 46;
  const y = v => H - pad.b - v / max * (H - pad.t - pad.b);
  const grid = Array.from({ length: Math.round(max / step) }, (_, i) => i * step).map(v => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end" class="ax">${v ? '€ ' + v / 1000 + 'k' : '0'}</text>`).join('');
  const bar = (x, v, c, lbl) => { const h = H - pad.b - y(v); return `<g class="bar"><title>${lbl}: ${k(v)}</title><path d="M${x} ${H - pad.b}V${y(v) + 4}q0 -4 4 -4h${bw - 8}q4 0 4 4V${H - pad.b}Z" fill="${c}"/><text x="${x + bw / 2}" y="${y(v) - 6}" text-anchor="middle" class="vl">${k(v).replace(/\.\d{3}$/, 'k').replace('€ ', '€')}</text></g>`; };
  const bars = rows.map((r, i) => { const cx = x0(i) + gw / 2; return bar(cx - bw - 1, r.omzet, 'var(--brand)', `Omzet ${r.y}`) + bar(cx + 1, r.kosten, 'var(--accent)', `Kosten ${r.y}`) + `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="ax">${r.y}</text>`; }).join('');
  return `<div class="legend"><span><i style="background:var(--brand)"></i>Omzet</span><span><i style="background:var(--accent)"></i>Kosten</span></div>
  <svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Omzet en kosten per jaar">${grid}${bars}</svg>`;
}

function pagePitch() {
  const s = state.meta.settings;
  const c = computePlan(s); const lo = computePlan(s, 0.6), hi = computePlan(s, 1.3); const L = 2;
  const nl = n => n.toLocaleString('nl-BE');
  const yrs = c.P.years.map(y => `<th>${y}</th>`).join('');
  const mk = c.costs.find(x => x.key === 'marketing')?.values || [0, 0, 0];
  const staff = i => ['personeel', 'sociaal'].reduce((a, key) => a + (c.costs.find(x => x.key === key)?.values[i] || 0), 0);
  const PLAN = {
    kern: [['Actieve ruimtes (eind jaar)', c.P.spaces.map(nl)], ['Boekingen', c.bookings.map(nl)], ['Gemiddelde huur per boeking', c.P.avgRent.map(v => '€ ' + nl(v))]],
    resultaat: [['Boekingsvolume (huur)', c.volume], [`Omzet: commissie (${c.pct}%)`, c.omzet, 'total'], ['Totale kosten', c.kosten], ['Resultaat voor belastingen', c.voor], ['Vennootschapsbelasting', c.tax], ['Resultaat na belastingen', c.na, 'total'], ['Cumulatief resultaat', c.cum]],
    kosten: c.costs.map(x => [x.name, x.values]),
    scenarios: [['Voorzichtig (40% minder boekingen)', nl(lo.bookings[L]), lo.omzet[L], lo.voor[L]], ['Basis', nl(c.bookings[L]), c.omzet[L], c.voor[L]], ['Sterk (30% meer boekingen)', nl(hi.bookings[L]), hi.omzet[L], hi.voor[L]]],
  };
  const tbl = (rows, fmt) => rows.map(([l, v, cls]) => `<tr class="${cls || ''}"><td>${l}</td>${v.map(x => `<td>${fmt(x)}</td>`).join('')}</tr>`).join('');
  $app.innerHTML = `
  <section class="hero pitch-hero">
    <h1>Het verdienmodel van unlocked</h1>
    <p>We verdienen enkel als er geboekt wordt: <b>${c.pct}% commissie per boeking</b> (exclusief btw), gesplitst tussen huurder en verhuurder. Een ruimte plaatsen is gratis, en de prijzen blijven betaalbaar.</p>
    <div class="pitch-tiles">
      <div><b>${s.hostFeePct}%</b><span>commissie verhuurder${s.vatOnFeesPct ? ` (+ btw = ${pv(s.hostFeePct, s)}%)` : ''}</span></div>
      <div><b>${s.guestFeePct}%</b><span>servicekost huurder, min. ${eur(s.guestFeeMin)}${s.vatOnFeesPct ? ` (+ btw = ${pv(s.guestFeePct, s)}%)` : ''}</span></div>
      <div><b>Geen borg</b><span>schade gedekt uit de commissie: schadepotje + verzekering</span></div>
    </div>
  </section>

  <div class="panel"><h2>Zo werkt het verdienmodel</h2>
    ${SCHEMA_SVG && s.guestFeePct === 10 && s.hostFeePct === 10 && s.guestFeeMin === 2 ? `<a href="verdienmodel.svg" target="_blank" rel="noopener"><img src="verdienmodel.svg" alt="Schema van het verdienmodel: de huurder betaalt huur plus ${s.guestFeePct}% servicekost, unlocked houdt ${s.guestFeePct}% + ${s.hostFeePct}% = ${c.pct}%, de verhuurder krijgt de huur min ${s.hostFeePct}%" style="width:100%;height:auto;border-radius:12px;display:block"></a>` : (() => { const x = calcFees(s, 64); return `<div class="flow3"><div><b>Huurder</b><span>betaalt huur € 64 + ${s.guestFeePct}% servicekost = <b>${eur(x.guestTotal)}</b></span></div><div><b>unlocked</b><span>houdt ${s.guestFeePct}% + ${s.hostFeePct}% = <b>${eur(x.platform)}</b></span></div><div><b>Verhuurder</b><span>krijgt huur min ${s.hostFeePct}% = <b>${eur(x.hostPayout)}</b></span></div></div>`; })()}
  </div>


  <div class="panel"><h2>Waarom gesplitst?</h2>
    <ul class="why">
      <li><b>Lage drempel voor huurders.</b> ${s.guestFeePct}% servicekost (minimum ${eur(s.guestFeeMin)}) blijft klein: bij een tuin van € 36 is dat ${eur(Math.max(36 * s.guestFeePct / 100, s.guestFeeMin))}.</li>
      <li><b>Eerlijk voor verhuurders.</b> ${s.hostFeePct}% is lager dan wat een zaalverhuurder of café aan marge rekent, en plaatsen is gratis.</li>
      <li><b>Bewezen model.</b> Airbnb splitst al jaren op dezelfde manier tussen gast en host.</li>
      <li><b>Betaalbaar houden.</b> Richtprijzen per oppervlakte en soort ruimte, dagprijs (max. 6 uur huur) en gratis servicekost voor verenigingen met een abonnement.</li>
    </ul>
  </div>

  <div class="panel"><h2>Richtprijzen</h2>
    <p>Richtprijs per uur volgens oppervlakte en soort ruimte. De verhuurder kiest zelf of hij iets meer of minder vraagt, en huurders kunnen een bod doen.</p>
    ${adviceTable()}
    <h3 style="margin-top:18px">Wat een boeking oplevert</h3>
    <table class="list money"><tr><th>Voorbeeld</th><th>Huur</th><th>Huurder betaalt</th><th>Verhuurder krijgt</th><th>unlocked</th></tr>
    ${PRICE_EXAMPLES.map(([t, k, m2, h]) => { const p = adviceFor(k, m2); const x = calcFees(s, h * p); return `<tr><td>${typeOf(t).icon} ${esc(typeOf(t).label)}, ${m2} m², ${esc(kindOf(k).label.toLowerCase().replace(/[()]/g, ''))}</td><td>${h} uur × ${eur(p)}</td><td>${eur(x.guestTotal)}</td><td>${eur(x.hostPayout)}</td><td>${eur(x.gf + x.hf)}</td></tr>`; }).join('')}</table>
  </div>


  <div class="panel"><h2>Marketing</h2>
    <p>Marketing trekt zowel verhuurders als huurders aan en wordt betaald uit de opbrengst van de commissie. Eerst werven we verhuurders, want een leeg platform overtuigt niemand. Zodra een stad genoeg ruimtes heeft, gaat het budget naar huurders.</p>
    <div class="two">
      <div class="stat"><div class="v" style="font-size:1.1rem">Verhuurders aantrekken</div><div class="l">Lokale Facebookgroepen, buurtwerkingen, Landelijke Gilden en Ferm. De eerste 3 maanden 0% commissie voor de eerste 100 verhuurders per stad, en hulp bij foto's, prijs en huisregels.</div></div>
      <div class="stat"><div class="v" style="font-size:1.1rem">Huurders aantrekken</div><div class="l">Verenigingen rechtstreeks aanspreken (jeugdbewegingen, sportclubs, studentenverenigingen), Instagram en TikTok rond momenten zoals Champions League-avonden en verjaardagen, € 10 tegoed bij doorverwijzing, en vindbaar op "zaal huren" of "tuin huren feestje".</div></div>
    </div>
    <table class="list money" style="margin-top:14px"><tr><th></th>${yrs}</tr>
      <tr><td>Marketingbudget</td>${mk.map(v => `<td>${k(v)}</td>`).join('')}</tr>
      <tr><td>Als deel van de omzet</td>${mk.map((v, i) => `<td>${c.omzet[i] ? Math.round(v / c.omzet[i] * 100) : 0}%</td>`).join('')}</tr>
      <tr><td>Per boeking</td>${mk.map((v, i) => `<td>${eur(c.bookings[i] ? v / c.bookings[i] : 0)}</td>`).join('')}</tr>
    </table>
    <p class="note">In 2028 een campagne rond het EK voetbal: "Kijk het EK bij iemand thuis".</p>
  </div>

  <h1 style="margin-top:36px">Businessplan 2027–2029</h1>
  <p style="max-width:760px">unlocked verdient enkel aan de commissie op boekingen. We starten als BV met ongeveer € 6.000 en zonder vaste lasten, en ${c.na.every(v => v >= 0) ? '<b>vanaf het eerste jaar winstgevend</b>' : `<b>${c.cum[L] >= 0 ? 'na drie jaar winstgevend' : 'na drie jaar nog niet winstgevend'}</b>`}. In ${c.P.years[L]} is de omzet ${k(c.omzet[L])} en het resultaat na belastingen ${ks(c.na[L])}. We groeien stad per stad.</p>

  <div class="stats">
    <div class="stat"><div class="v">${nl(c.bookings[L])}</div><div class="l">boekingen in ${c.P.years[L]}</div></div>
    <div class="stat"><div class="v">${k(c.omzet[L])}</div><div class="l">omzet in ${c.P.years[L]}</div></div>
    <div class="stat"><div class="v">${ks(c.na[L])}</div><div class="l">resultaat na belastingen in ${c.P.years[L]}</div></div>
    <div class="stat"><div class="v">€ 6.000</div><div class="l">startkapitaal (minimale start als BV)</div></div>
  </div>

  <div class="panel"><h2>Groei in drie jaar</h2>
    <table class="list"><tr><th></th>${yrs}</tr>${tbl(PLAN.kern, x => x)}</table>
  </div>

  <div class="panel"><h2>Omzet en kosten</h2>${omzetKostenChart(c)}</div>

  <div class="panel"><h2>Resultatenrekening</h2>
    <table class="list money"><tr><th></th>${yrs}</tr>${tbl(PLAN.resultaat, k)}</table>
    <p class="note">Enkel commissie-inkomsten, zonder abonnementen of uitgelichte ruimtes. Bedragen exclusief btw. De grootste hefboom is het aantal boekingen: € 10 hogere gemiddelde huur levert in ${c.P.years[L]} ${k(Math.round(c.bookings[L] * 10 * c.pct / 100))} extra op, 1 procentpunt meer commissie ${k(Math.round(c.volume[L] / 100))}.</p>
  </div>

  <div class="panel"><h2>Kosten per categorie</h2>
    <table class="list money costtable"><tr><th></th>${yrs}</tr>
    ${c.costs.map((x, n) => `<tr class="cat"><td>${n + 1}. ${esc(x.name)}</td>${x.values.map(v => `<td>${k(v)}</td>`).join('')}</tr>
      ${x.items.length > 1 ? x.items.map(it => `<tr class="sub"><td>${esc(it.name)}</td>${it.values.map(v => `<td>${k(v)}</td>`).join('')}</tr>`).join('') : ''}`).join('')}
    <tr class="total"><td>Totaal kosten</td>${c.kosten.map(v => `<td>${k(v)}</td>`).join('')}</tr>
    <tr class="cat"><td>${c.costs.length + 1}. Vennootschapsbelasting</td>${c.tax.map(v => `<td>${k(v)}</td>`).join('')}</tr></table>
    <p class="note">Bedragen exclusief btw. Betaalprovider, fraude, itsme-verificatie, AI-chatbot en het schadepot schalen mee met het aantal boekingen. Onvoorzien dekt prijsstijgingen, juridisch advies bij een geschil, een gebaar naar een klant, kapot materiaal en kleine boetes. Vennootschapsbelasting: ${c.P.taxLow}% op de eerste ${k(c.P.taxThreshold)} winst, ${c.P.taxHigh}% daarboven.</p>
    <p class="note">Laag gehouden omdat we de website zelf bouwen, de oprichters het eerste jaar onbezoldigd werken in bijberoep, een AI-chatbot de meeste vragen opvangt en marketing vooral via verenigingen en mond-tot-mond loopt.</p>
  </div>

  <div class="panel"><h2>Personeel</h2>
    <table class="list"><tr><th>Jaar</th><th>Wie</th><th>Kost</th></tr>
      ${c.P.years.map((y, i) => `<tr><td>${y}</td><td>${(c.staff || []).filter(r => r.count[i]).map(r => `${r.count[i]} × ${esc(r.name.toLowerCase())} (${STATUS_LABEL_STAFF[r.status].toLowerCase()}), ${r.net[i] ? `${eur(r.net[i]).replace(',00', '')} netto per maand (≈ ${eur(Math.round(r.y[i].gross)).replace(',00', '')} bruto)` : 'onbezoldigd'}`).join('<br>') || 'Niemand in dienst'}</td><td>${k(staff(i))}</td></tr>`).join('')}
    </table>
    <p class="note">Kost = lonen plus sociale bijdragen (zelfstandige bestuurders) of RSZ werkgever (bedienden), min de RSZ-vermindering voor de eerste en tweede aanwerving (−€ 8.000 en −€ 4.000). Aantal personen en nettoloon zijn instelbaar in Beheer.</p>
  </div>

  <div class="panel"><h2>Scenario's voor 2029</h2>
    <table class="list money"><tr><th>Scenario</th><th>Boekingen</th><th>Omzet</th><th>Resultaat voor belastingen</th></tr>
    ${PLAN.scenarios.map(([n, b, o, r]) => `<tr><td>${n}</td><td>${b}</td><td>${k(o)}</td><td>${ks(Math.round(r / 100) * 100)}</td></tr>`).join('')}</table>
    <p class="note">In het voorzichtige scenario wachten we met de medewerker en blijft de vergoeding van de oprichters op het niveau van 2028. Zo blijft het verlies beperkt.</p>
  </div>

  <div class="panel"><h2>Starten zonder verlies</h2>
    <p>Als BV met ongeveer <b>€ 6.000 startkapitaal</b> en ${k(c.kosten[0])} kosten in het eerste jaar. Bij ${eur(c.P.avgRent[0])} gemiddelde huur verdient unlocked ${eur(c.P.avgRent[0] * c.pct / 100)} per boeking, dus na ongeveer <b>${nl(Math.ceil(c.kosten[0] / (c.P.avgRent[0] * c.pct / 100) / 50) * 50)} boekingen</b> zijn de kosten van het eerste jaar terugverdiend. Betalingen lopen via Stripe of Mollie Connect, zodat het geld van gasten nooit op onze rekening staat.</p>
    <p class="note">${c.na.every(v => v >= 0) ? `Elk jaar sluit positief af, samen ${k(c.cum[L])} winst na belastingen over drie jaar. Er is dus geen extra lening nodig zolang de boekingen het plan volgen.` : `Over drie jaar samen ${ks(c.cum[L])} na belastingen. Een tekort moet gedekt worden met extra kapitaal of een lening.`}</p>
  </div>

  <div class="panel"><h2>Van pilot naar heel België</h2>
    <div class="steps">
      <div class="step"><div class="n">1</div><h3>2027: Hasselt</h3><p>Pilot in één stad. Eerst 100 hosts persoonlijk werven, dan pas gasten. Huren gebeurt dichtbij huis, dus een stad met genoeg aanbod overtuigt meer dan een leeg platform in heel Vlaanderen.</p></div>
      <div class="step"><div class="n">2</div><h3>2028: Vlaanderen</h3><p>Gent, Leuven, Antwerpen, Brugge, Mechelen. Campagne rond het EK: "Kijk het EK bij iemand thuis".</p></div>
      <div class="step"><div class="n">3</div><h3>2029: Brussel en Wallonië</h3><p>Franstalige versie en een lokale partner voor het zuiden.</p></div>
    </div>
  </div>
  <p class="note" style="text-align:center">Alle cijfers zijn aannames uit het <a href="${PLAN_DOC}" target="_blank" rel="noopener">volledige businessplan</a>.</p>`;
}
