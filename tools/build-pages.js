// Bouwt een statische versie van unlocked voor GitHub Pages (map _site/).
// De server (server.js) draait dan in de browser: de API wordt onderschept en
// de gegevens worden in localStorage van de bezoeker bewaard.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, '_site');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(path.join(ROOT, 'public'), OUT, { recursive: true, filter: src => !src.includes(`${path.sep}uploads`) });

let srv = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
const cut = (from, to) => { const a = srv.indexOf(from), b = srv.indexOf(to, a); if (a < 0 || b < 0) throw new Error('Niet gevonden in server.js: ' + from); srv = srv.slice(0, a) + srv.slice(b); };
const swap = (from, to) => { if (!srv.includes(from)) throw new Error('Niet gevonden in server.js: ' + from); srv = srv.replace(from, to); };
srv = srv.slice(0, srv.indexOf('http.createServer('));
srv = srv.replace(/^const (http|fs|path|crypto) = require\(.*\);\n/gm, '');
cut('function send(res', 'const MIME');
cut('const MIME', 'function currentUser');
swap("fs.mkdirSync(UPLOADS, { recursive: true });", "return send(res, 201, { url: await shrinkImage(b.dataUrl) });");

const seed = fs.readFileSync(path.join(ROOT, 'data', 'seed.json'), 'utf8');
const shim = `// automatisch gemaakt door tools/build-pages.js, niet met de hand aanpassen
(function () {
const SEED_STR = ${JSON.stringify(JSON.stringify(JSON.parse(seed)))};
const KEY = 'unlocked_db';
const store = { get() { try { return localStorage.getItem(KEY); } catch (e) { return mem; } }, set(v) { mem = v; try { localStorage.setItem(KEY, v); } catch (e) { console.warn('Opslag in de browser lukt niet:', e.message); } } };
let mem = null, pending = null;
const __dirname = '.';
const process = { env: {} };
const path = { join: (...a) => a.join('/') };
const fs = {
  existsSync: p => !String(p).endsWith('db.json') || store.get() !== null,
  readFileSync: p => String(p).endsWith('seed.json') ? SEED_STR : store.get(),
  copyFileSync: () => store.set(SEED_STR),
  writeFileSync: (p, d) => { pending = d; },
  renameSync: () => store.set(pending),
};
const webCrypto = window.crypto;
const crypto = { randomBytes: n => ({ toString: () => Array.from(webCrypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('') }) };
async function shrinkImage(dataUrl) {
  try {
    const img = await createImageBitmap(await (await fetch(dataUrl)).blob());
    const k = Math.min(1, 1000 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.75);
  } catch (e) { return dataUrl; }
}
function send(res, status, data) { res.status = status; res.data = data; }
function body(req) { return Promise.resolve(req.body || {}); }
${srv}
const realFetch = window.fetch.bind(window);
window.fetch = async (input, opts = {}) => {
  if (typeof input !== 'string' || !input.startsWith('/api/')) return realFetch(input, opts);
  const headers = {}; for (const [k, v] of Object.entries(opts.headers || {})) headers[k.toLowerCase()] = v;
  const req = { method: opts.method || 'GET', headers, body: opts.body ? JSON.parse(opts.body) : {} };
  const res = { status: 500, data: { error: 'Geen antwoord.' } };
  try { await api(req, res, new URL(input, 'http://localhost')); }
  catch (e) { console.error(e); send(res, 500, { error: 'Er ging iets mis: ' + e.message }); }
  return new Response(JSON.stringify(res.data), { status: res.status, headers: { 'Content-Type': 'application/json' } });
};
})();
`;
fs.writeFileSync(path.join(OUT, 'local-api.js'), shim);

let html = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
html = html.replace('<script src="pitch.js"></script>', '<script src="local-api.js"></script>\n  <script src="pitch.js"></script>');
html = html.replace('lokaal prototype', 'online demo, je gegevens blijven in deze browser');
// nieuwe versie = nieuwe bestandsnamen voor de browser, zodat niemand een oude versie uit de cache te zien krijgt
const ver = (process.env.GITHUB_SHA || String(Date.now())).slice(0, 8);
html = html.replace(/(src|href)="(styles\.css|local-api\.js|pitch\.js|presentatie\.js|app\.js)"/g, `$1="$2?v=${ver}"`);
// ook logo's, slides en schema's krijgen het versienummer, anders toont de browser oude afbeeldingen
const bust = t => t.replace(/((?:slides\/[\w-]+|logo|verdienmodel|favicon)\.svg)(?![?\w])/g, `$1?v=${ver}`);
html = bust(html);
for (const f of ['presentatie.js', 'pitch.js', 'app.js', 'slides/11.svg']) { const fp = path.join(OUT, f); fs.writeFileSync(fp, bust(fs.readFileSync(fp, 'utf8'))); }
fs.writeFileSync(path.join(OUT, 'index.html'), html);
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
console.log('Statische site gebouwd in _site/');
