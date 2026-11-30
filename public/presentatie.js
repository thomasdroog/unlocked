// unlocked: de pitch-presentatie (Civic Verantwoord Ondernemen 2026-2027) als presentatiemodus op de website.
// Open via #/presentatie (of /presentatie/). Pijltjes, spatie of een clicker om te bladeren, F voor volledig scherm.
// Slide 10 is een live demo: de echte site in een kader, klaar om een ruimte te boeken en een bod te doen.
const DECK = [
  { img: 'slides/01.svg', bg: '#cbe5fe', title: 'unlocked' },
  { img: 'slides/02.svg', bg: '#ffffff', title: 'Leegstand in de pers' },
  { img: 'slides/03.svg', bg: '#ffffff', title: 'Studie Geef ons ruimte 2023' },
  { img: 'slides/04.svg', bg: '#f3eadb', title: 'Why: UNLOCKED' },
  { img: 'slides/05.svg', bg: '#cbe5fe', title: 'Vlugschrift zwerfruimte' },
  { img: 'slides/06.svg', bg: '#702721', title: 'Beelden' },
  { img: 'slides/07.svg', bg: '#f3eadb', title: 'What: wie huurt, wie verhuurt' },
  { img: 'slides/08.svg', bg: '#f3eadb', title: 'What: waar en wanneer' },
  { img: 'slides/09.svg', bg: '#cbe5fe', title: "SDG's" },
  { demo: true, title: 'Live demo' },
  { img: 'slides/11.svg', bg: '#f3eadb', title: 'Verdienmodel' },
  { img: 'slides/12.svg', bg: '#cbe5fe', title: 'How: richtprijzen' },
  { img: 'slides/13.svg', bg: '#f3eadb', title: 'Business model' },
  { img: 'slides/14.svg', bg: '#cbe5fe', title: 'Stakeholders' },
  { img: 'slides/15.svg', bg: '#ffffff', title: 'SWOT-analyse' },
  { end: true, title: 'Probeer het zelf' },
];
const DEMO_START = '#/';
let deckIdx = 0, deckKeys = null, deckMsg = null;

function pagePresentation(arg) {
  deckIdx = Math.min(DECK.length - 1, Math.max(0, (parseInt(arg, 10) || 1) - 1));
  const site = location.href.split('#')[0].split('?')[0];
  $app.innerHTML = `<div class="deck" id="deck">
    <div class="stage" id="stage">
      ${DECK.map((s, i) => `<section class="slide" data-i="${i}"${s.bg ? ` style="background:${s.bg}"` : ''} aria-label="Slide ${i + 1}: ${esc(s.title)}">${s.img ? `<div class="vslide" data-src="${s.img}" role="img" aria-label="${esc(s.title)}"></div>`
        : s.demo ? `<div class="demo-slide"><div class="demo-bar">
            <div class="demo-title"><img src="logo.svg" alt="unlocked"><span>LIVE DEMO</span></div>
            <ol class="demo-steps"><li>Zoek een ruimte voor je matchavond</li><li>Doe een bod, zoals op Vinted</li><li>Chat: de verhuurder aanvaardt of weigert</li></ol>
            <div class="demo-tools"><button class="btn small secondary" id="demoReset" title="Wist de demo-boekingen en begint opnieuw">↺ Opnieuw</button><a class="btn small secondary" href="${site}?demo=1${DEMO_START}" target="_blank" rel="noopener" title="Open de demo in een nieuw tabblad">↗</a></div></div>
            <iframe id="demoFrame" title="Live demo van unlocked" data-src="${site}?demo=1${DEMO_START}"></iframe></div>`
        : `<div class="end-slide"><div><img src="logo.svg" alt="unlocked" class="end-logo"><h2>Probeer het zelf</h2>
            <p>Zoek een ruimte, doe een bod of zet je eigen restruimte online.</p><p class="end-url">thomasdroog.github.io/unlocked</p>
            <p class="end-names">Aline Lemage · Phebe Snoeckx · Sterre Lenaerts · Alexander Dvalishvili · Thomas Droog</p></div>
            <img src="slides/qr.svg" alt="QR-code naar thomasdroog.github.io/unlocked" class="end-qr"></div>`}</section>`).join('')}
    </div>
    <div class="deck-bar">
      <button id="dPrev" aria-label="Vorige slide">‹</button><span id="dNum"></span><button id="dNext" aria-label="Volgende slide">›</button>
      <button id="dFull" title="Volledig scherm (F)">⛶</button><a href="#/" title="Presentatie sluiten">✕</a>
    </div>
  </div>`;
  const deck = $app.querySelector('#deck');
  const show = i => {
    deckIdx = Math.min(DECK.length - 1, Math.max(0, i));
    deck.querySelectorAll('.slide').forEach(s => s.classList.toggle('active', +s.dataset.i === deckIdx));
    // volgende slides alvast laden, zodat er niets wacht tijdens het presenteren
    [0, 1, 2, -1].forEach(d => loadVector(deck.querySelector(`.slide[data-i="${deckIdx + d}"] .vslide`)));
    deck.querySelector('#dNum').textContent = `${deckIdx + 1} / ${DECK.length}`;
    if (DECK[deckIdx].demo) startDemo(false);
    history.replaceState(null, '', `#/presentatie/${deckIdx + 1}`);
  };
  const go = d => { if (document.activeElement && document.activeElement.tagName === 'IFRAME') document.activeElement.blur(); show(deckIdx + d); };
  const full = () => document.fullscreenElement ? document.exitFullscreen() : deck.requestFullscreen?.().catch(() => {});
  deck.querySelector('#dPrev').onclick = () => go(-1);
  deck.querySelector('#dNext').onclick = () => go(1);
  deck.querySelector('#dFull').onclick = full;
  deck.querySelectorAll('.vslide').forEach(v => v.onclick = e => go(e.offsetX < v.clientWidth / 3 ? -1 : 1));
  deck.querySelector('#demoReset').onclick = () => startDemo(true);
  if (deckKeys) document.removeEventListener('keydown', deckKeys);
  deckKeys = e => {
    if (!document.body.classList.contains('presenting')) return document.removeEventListener('keydown', deckKeys);
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); go(1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); go(-1); }
    else if (k === 'Home') show(0); else if (k === 'End') show(DECK.length - 1);
    else if (k === 'f' || k === 'F') full();
  };
  document.addEventListener('keydown', deckKeys);
  if (deckMsg) window.removeEventListener('message', deckMsg);
  deckMsg = e => { if (e.origin === location.origin && e.data?.unlockedDeck) go(e.data.unlockedDeck === 'next' ? 1 : -1); };
  window.addEventListener('message', deckMsg);
  show(deckIdx);
}
// slides als echte vectoren in de pagina (niet als <img>): zo blijft alles haarscherp, ook in Safari en op een beamer
const vectorCache = {};
async function loadVector(el) {
  if (!el || el.dataset.done) return; el.dataset.done = '1';
  const src = el.dataset.src; const pre = 'v' + src.replace(/\W/g, '') + '-';
  try {
    let txt = vectorCache[src] || (vectorCache[src] = await (await fetch(src)).text());
    // elke slide eigen id's, anders botsen de lettertekens van verschillende slides
    txt = txt.replace(/<\?xml[^>]*>/, '').replace(/ id="/g, ` id="${pre}`).replace(/href="#/g, `href="#${pre}`).replace(/url\(#/g, `url(#${pre}`);
    el.innerHTML = txt;
    const svg = el.querySelector('svg'); svg.removeAttribute('width'); svg.removeAttribute('height'); svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  } catch (e) { el.innerHTML = `<img src="${src}" alt="">`; }
}
// de demo start als "Thomas" (demo-account), zonder vorige demo-boekingen
async function startDemo(force) {
  const fr = document.getElementById('demoFrame'); if (!fr || (fr.src && !force)) return;
  try { const u = await api('/demo/reset', { method: 'POST' }); localStorage.setItem('unlocked_user', JSON.stringify(u)); } catch (e) { toast(e.message, true); }
  fr.src = 'about:blank';
  setTimeout(() => { fr.src = fr.dataset.src; }, 30);
}
