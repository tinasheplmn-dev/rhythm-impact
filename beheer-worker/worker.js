// Rhythm Impact beheer-API (Cloudflare Worker)
// - Beheerders loggen in met e-mail en wachtwoord (opgeslagen als PBKDF2-hash in KV).
// - Wijzigingen worden als commit in de GitHub-repo gezet; GitHub Actions bouwt en publiceert de site.
// - Alleen een vaste lijst bestanden mag worden aangepast (zie magSchrijven).
//
// Bindings en geheimen (zie wrangler.toml en README):
//   KV            KV-namespace voor beheerders, uitnodigingen en inlogpogingen
//   GITHUB_TOKEN  fine-grained token, alleen voor deze repo: Contents lezen/schrijven, Actions lezen
//   SESSIE_SLEUTEL willekeurige lange tekst om inlogsessies te ondertekenen
//   HERSTELCODE   code waarmee de eerste beheerder wordt aangemaakt of een wachtwoord wordt hersteld
//   GITHUB_REPO   bijv. tinasheplmn-dev/rhythm-impact
//   ORIGINS       komma-gescheiden lijst van toegestane websites (CORS)

const TAK = 'main';
const SESSIEDUUR = 14 * 24 * 3600; // seconden
const MAX_POGINGEN = 8;
const DATABESTANDEN = ['instellingen', 'paginas', 'evenementen', 'lesdata', 'tarieven', 'examens', 'docenten', 'studiofotos'];

/* ---------------- hulpjes ---------------- */
const enc = new TextEncoder();
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const vanB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const willekeurig = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));
const gelijk = (a, b) => { if (a.length !== b.length) return false; let v = 0; for (let i = 0; i < a.length; i++) v |= a.charCodeAt(i) ^ b.charCodeAt(i); return v === 0; };
const normEmail = (e) => String(e || '').trim().toLowerCase();
const utf8NaarB64 = (s) => { const b = enc.encode(s); let r = ''; for (let i = 0; i < b.length; i += 0x8000) r += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(r); };
const b64NaarUtf8 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

// Keert de wijziging voor -> na om in de huidige tekst nu, op regelniveau.
// Het veranderde stuk (met één regel context aan beide kanten) moet precies één keer in nu voorkomen.
export function keerOm(voor, na, nu) {
  const V = voor.split('\n'), N = na.split('\n'), H = nu.split('\n');
  let a = 0; while (a < V.length && a < N.length && V[a] === N[a]) a++;
  let b = 0; while (b < V.length - a && b < N.length - a && V[V.length - 1 - b] === N[N.length - 1 - b]) b++;
  const voorMidden = V.slice(a, V.length - b), naMidden = N.slice(a, N.length - b);
  const ctxVoor = a > 0 ? [N[a - 1]] : [], ctxNa = b > 0 ? [N[N.length - b]] : [];
  const zoek = [...ctxVoor, ...naMidden, ...ctxNa];
  if (!zoek.length) return null;
  // zonder context aan een kant moet het stuk aan het begin of eind van het bestand staan
  const plekken = [];
  for (let i = 0; i + zoek.length <= H.length; i++) {
    if ((a === 0 && i !== 0) || (b === 0 && i + zoek.length !== H.length)) continue;
    if (zoek.every((r, k) => H[i + k] === r)) plekken.push(i);
  }
  if (plekken.length !== 1) return null;
  const i = plekken[0];
  return [...H.slice(0, i), ...ctxVoor, ...voorMidden, ...ctxNa, ...H.slice(i + zoek.length)].join('\n');
}

class Fout extends Error { constructor(status, bericht) { super(bericht); this.status = status; } }

async function hashWachtwoord(wachtwoord, zout) {
  const sleutel = await crypto.subtle.importKey('raw', enc.encode(wachtwoord), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(zout), iterations: 100000 }, sleutel, 256);
  return hex(bits);
}
async function hmac(env, tekst) {
  const k = await crypto.subtle.importKey('raw', enc.encode(env.SESSIE_SLEUTEL), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', k, enc.encode(tekst)));
}
async function maakSessie(env, email) {
  const kern = b64url(enc.encode(JSON.stringify({ e: email, x: Math.floor(Date.now() / 1000) + SESSIEDUUR })));
  return kern + '.' + (await hmac(env, kern));
}
async function leesSessie(env, req) {
  const m = (req.headers.get('Authorization') || '').match(/^Bearer ([\w-]+)\.([\w-]+)$/);
  if (!m) throw new Fout(401, 'Je bent niet (meer) ingelogd.');
  if (!gelijk(await hmac(env, m[1]), m[2])) throw new Fout(401, 'Je bent niet (meer) ingelogd.');
  const s = JSON.parse(new TextDecoder().decode(vanB64url(m[1])));
  if (s.x < Date.now() / 1000) throw new Fout(401, 'Je sessie is verlopen. Log opnieuw in.');
  const g = await env.KV.get('gebruiker:' + s.e, 'json');
  if (!g) throw new Fout(401, 'Dit account bestaat niet meer.');
  return g;
}
function controleerWachtwoord(w) {
  if (typeof w !== 'string' || w.length < 10) throw new Fout(400, 'Kies een wachtwoord van minstens 10 tekens.');
  if (w.length > 200) throw new Fout(400, 'Dat wachtwoord is te lang.');
}
async function zetGebruiker(env, { naam, email, wachtwoord }, bestaand) {
  const zout = willekeurig(16);
  const g = { naam: String(naam || bestaand?.naam || '').trim().slice(0, 60), email, zout, hash: await hashWachtwoord(wachtwoord, zout), sinds: bestaand?.sinds || new Date().toISOString() };
  if (!g.naam) throw new Fout(400, 'Vul je naam in.');
  await env.KV.put('gebruiker:' + email, JSON.stringify(g));
  return g;
}

// eenvoudige rem op raden: per IP maximaal MAX_POGINGEN mislukte pogingen per kwartier
async function remCheck(env, req) {
  const ip = req.headers.get('CF-Connecting-IP') || 'onbekend';
  const n = +(await env.KV.get('poging:' + ip)) || 0;
  if (n >= MAX_POGINGEN) throw new Fout(429, 'Te veel pogingen. Probeer het over een kwartier opnieuw.');
  return async () => env.KV.put('poging:' + ip, String(n + 1), { expirationTtl: 900 });
}

/* ---------------- GitHub ---------------- */
async function gh(env, pad, opties = {}) {
  const r = await fetch((env.GITHUB_API || 'https://api.github.com') + '/repos/' + env.GITHUB_REPO + pad, {
    method: opties.method || 'GET',
    headers: { Authorization: 'Bearer ' + env.GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'rhythm-impact-beheer', 'X-GitHub-Api-Version': '2022-11-28', ...(opties.body ? { 'Content-Type': 'application/json' } : {}) },
    body: opties.body ? JSON.stringify(opties.body) : undefined,
  });
  if (opties.mag && opties.mag.includes(r.status)) return { status: r.status };
  if (!r.ok) {
    const t = await r.text();
    console.log('GitHub-fout', r.status, pad, t.slice(0, 300));
    if (r.status === 401 || r.status === 403) throw new Fout(502, 'De koppeling met de opslag werkt niet (meer). Je wijziging is niet opgeslagen. Laat het je websitebouwer weten.');
    throw new Fout(502, 'De opslag gaf een fout (' + r.status + '). Probeer het zo nog eens.');
  }
  return r.json();
}
const kop = async (env) => (await gh(env, `/git/ref/heads/${TAK}`)).object.sha;
async function boom(env, commitSha) {
  const c = await gh(env, `/git/commits/${commitSha}`);
  const t = await gh(env, `/git/trees/${c.tree.sha}?recursive=1`);
  return { boomSha: c.tree.sha, bestanden: new Map(t.tree.filter((x) => x.type === 'blob').map((x) => [x.path, x.sha])) };
}

function magSchrijven(pad) {
  let m;
  if ((m = pad.match(/^_bouw\/data\/([a-z]+)\.json$/)) && DATABESTANDEN.includes(m[1])) return 'data';
  if (/^_bouw\/paginas\/[a-z0-9-]+\.html$/.test(pad)) return 'pagina';
  if (/^assets\/img\/upload\/[a-z0-9-]+\.(webp|jpg|png)$/.test(pad)) return 'beeld';
  return null;
}
const tel = (s, re) => (s.match(re) || []).length;

// Zet een set bestanden in één commit. basis = { pad: blobSha } zoals de beheerder ze las (voor botsingen).
async function commit(env, gebruiker, omschrijving, bestanden, basis = {}) {
  if (!Array.isArray(bestanden) || !bestanden.length || bestanden.length > 30) throw new Fout(400, 'Er valt niets op te slaan.');
  for (let poging = 0; poging < 2; poging++) {
    const ouder = await kop(env);
    const { boomSha, bestanden: huidig } = await boom(env, ouder);
    const items = [];
    const shas = {};
    for (const b of bestanden) {
      const soort = magSchrijven(String(b.pad || ''));
      if (!soort) throw new Fout(403, 'Dit bestand mag je niet aanpassen: ' + b.pad);
      if (basis[b.pad] && huidig.get(b.pad) !== basis[b.pad]) throw new Fout(409, 'Iemand anders heeft dit net ook aangepast. Ververs de pagina en probeer het opnieuw.');
      let blob;
      if (soort === 'beeld') {
        if (typeof b.base64 !== 'string' || b.base64.length > 4_000_000) throw new Fout(400, 'Deze foto is te groot.');
        blob = await gh(env, '/git/blobs', { method: 'POST', body: { content: b.base64, encoding: 'base64' } });
      } else {
        if (typeof b.tekst !== 'string' || b.tekst.length > 400_000) throw new Fout(400, 'Deze inhoud is te groot.');
        if (soort === 'data') { try { JSON.parse(b.tekst); } catch { throw new Fout(400, 'De gegevens zijn niet goed opgebouwd.'); } }
        if (soort === 'pagina') {
          if (!huidig.has(b.pad)) throw new Fout(403, 'Nieuwe pagina\'s maakt je websitebouwer.');
          const oud = b64NaarUtf8((await gh(env, `/git/blobs/${huidig.get(b.pad)}`)).content);
          // geen nieuwe scripts, iframes of event-handlers via het dashboard
          for (const re of [/<script\b/gi, /<iframe\b/gi, /\son[a-z]+\s*=/gi, /javascript:/gi]) {
            if (tel(b.tekst, re) > tel(oud, re)) throw new Fout(400, 'Deze wijziging bevat code die niet is toegestaan.');
          }
        }
        blob = await gh(env, '/git/blobs', { method: 'POST', body: { content: utf8NaarB64(b.tekst), encoding: 'base64' } });
      }
      items.push({ path: b.pad, mode: '100644', type: 'blob', sha: blob.sha });
      shas[b.pad] = blob.sha;
    }
    const nieuweBoom = await gh(env, '/git/trees', { method: 'POST', body: { base_tree: boomSha, tree: items } });
    const nu = new Date().toISOString();
    const c = await gh(env, '/git/commits', { method: 'POST', body: {
      message: `${String(omschrijving || 'Aanpassing via beheer').slice(0, 120)}\n\nBeheer: ${gebruiker.naam}`,
      tree: nieuweBoom.sha, parents: [ouder],
      author: { name: `${gebruiker.naam} (beheer)`, email: 'beheer@rhythmimpact.nl', date: nu },
    } });
    const r = await gh(env, `/git/refs/heads/${TAK}`, { method: 'PATCH', body: { sha: c.sha, force: false }, mag: [422] });
    if (r.status !== 422) return { commit: c.sha, shas };
  }
  throw new Fout(409, 'Er werd tegelijk iets anders opgeslagen. Probeer het nog een keer.');
}

/* ---------------- routes ---------------- */
const routes = {
  'POST /api/inloggen': async (env, req, d) => {
    const mislukt = await remCheck(env, req);
    const email = normEmail(d.email);
    const g = await env.KV.get('gebruiker:' + email, 'json');
    if (!g || !gelijk(await hashWachtwoord(String(d.wachtwoord || ''), g.zout), g.hash)) {
      await mislukt();
      throw new Fout(401, 'Dat e-mailadres of wachtwoord klopt niet.');
    }
    return { sessie: await maakSessie(env, email), naam: g.naam, email };
  },

  // eerste beheerder aanmaken, of een wachtwoord herstellen met de herstelcode
  'POST /api/herstel': async (env, req, d) => {
    const mislukt = await remCheck(env, req);
    if (!env.HERSTELCODE || !gelijk(String(d.code || ''), env.HERSTELCODE)) { await mislukt(); throw new Fout(401, 'Deze herstelcode klopt niet.'); }
    const email = normEmail(d.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Fout(400, 'Vul een geldig e-mailadres in.');
    controleerWachtwoord(d.wachtwoord);
    const g = await zetGebruiker(env, { naam: d.naam, email, wachtwoord: d.wachtwoord }, await env.KV.get('gebruiker:' + email, 'json'));
    return { sessie: await maakSessie(env, email), naam: g.naam, email };
  },

  'POST /api/uitnodiging': async (env, req, d) => {
    const mislukt = await remCheck(env, req);
    const u = await env.KV.get('uitnodiging:' + String(d.code || ''), 'json');
    if (!u) { await mislukt(); throw new Fout(401, 'Deze link is verlopen of al gebruikt. Vraag een nieuwe aan.'); }
    controleerWachtwoord(d.wachtwoord);
    const g = await zetGebruiker(env, { naam: u.naam, email: u.email, wachtwoord: d.wachtwoord }, await env.KV.get('gebruiker:' + u.email, 'json'));
    await env.KV.delete('uitnodiging:' + d.code);
    return { sessie: await maakSessie(env, u.email), naam: g.naam, email: u.email };
  },
  'GET /api/uitnodiging': async (env, req) => {
    const u = await env.KV.get('uitnodiging:' + new URL(req.url).searchParams.get('code'), 'json');
    if (!u) throw new Fout(404, 'Deze link is verlopen of al gebruikt. Vraag een nieuwe aan.');
    return { naam: u.naam, email: u.email };
  },

  'GET /api/ik': async (env, req, d, g) => ({ naam: g.naam, email: g.email }),

  'POST /api/wachtwoord': async (env, req, d, g) => {
    if (!gelijk(await hashWachtwoord(String(d.huidig || ''), g.zout), g.hash)) throw new Fout(400, 'Je huidige wachtwoord klopt niet.');
    controleerWachtwoord(d.nieuw);
    await zetGebruiker(env, { naam: g.naam, email: g.email, wachtwoord: d.nieuw }, g);
    return { ok: true };
  },

  'GET /api/beheerders': async (env) => {
    const lijst = await env.KV.list({ prefix: 'gebruiker:' });
    const mensen = await Promise.all(lijst.keys.map(async (k) => { const g = await env.KV.get(k.name, 'json'); return g && { naam: g.naam, email: g.email, sinds: g.sinds }; }));
    return { beheerders: mensen.filter(Boolean).sort((a, b) => a.naam.localeCompare(b.naam)) };
  },
  'POST /api/uitnodigen': async (env, req, d) => {
    const email = normEmail(d.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Fout(400, 'Vul een geldig e-mailadres in.');
    const bestaand = await env.KV.get('gebruiker:' + email, 'json');
    const naam = String(d.naam || bestaand?.naam || '').trim().slice(0, 60);
    if (!naam) throw new Fout(400, 'Vul een naam in.');
    const code = willekeurig(24);
    await env.KV.put('uitnodiging:' + code, JSON.stringify({ naam, email }), { expirationTtl: 7 * 24 * 3600 });
    return { code, bestaand: !!bestaand };
  },
  'POST /api/verwijderen': async (env, req, d, g) => {
    const email = normEmail(d.email);
    if (email === g.email) throw new Fout(400, 'Je kunt jezelf niet verwijderen.');
    await env.KV.delete('gebruiker:' + email);
    return { ok: true };
  },

  'GET /api/bestand': async (env, req) => {
    const pad = new URL(req.url).searchParams.get('pad') || '';
    if (!magSchrijven(pad) || magSchrijven(pad) === 'beeld') throw new Fout(403, 'Dit bestand kun je hier niet openen.');
    const { bestanden } = await boom(env, await kop(env));
    const sha = bestanden.get(pad);
    if (!sha) throw new Fout(404, 'Bestand niet gevonden.');
    return { pad, sha, tekst: b64NaarUtf8((await gh(env, `/git/blobs/${sha}`)).content) };
  },

  'POST /api/opslaan': async (env, req, d, g) => commit(env, g, d.omschrijving, d.bestanden, d.basis || {}),

  'GET /api/status': async (env) => {
    const sha = await kop(env);
    const runs = await gh(env, `/actions/runs?branch=${TAK}&per_page=5`);
    const run = (runs.workflow_runs || []).find((r) => r.head_sha === sha);
    let status = 'wacht';
    if (run) status = run.status !== 'completed' ? 'bezig' : run.conclusion === 'success' ? 'live' : 'mislukt';
    return { status, sinds: run ? run.updated_at : null, commit: sha };
  },

  'GET /api/geschiedenis': async (env) => {
    const lijst = await gh(env, `/commits?sha=${TAK}&per_page=40`);
    return { wijzigingen: lijst.map((c) => {
      const [titel, ...rest] = c.commit.message.split('\n');
      const door = (rest.join('\n').match(/^Beheer: (.+)$/m) || [])[1] || null;
      return { sha: c.sha, titel, door, datum: c.commit.author.date, terug: /^(Teruggedraaid|Terugdraaien)/.test(titel) };
    }) };
  },

  // Draait één wijziging terug: alleen de regels die die wijziging veranderde, gaan terug.
  // Is er later op precies die plek iets anders veranderd, dan weigeren we liever dan iets kwijt te maken.
  'POST /api/terugdraaien': async (env, req, d, g) => {
    if (!/^[0-9a-f]{40}$/.test(String(d.sha || ''))) throw new Fout(400, 'Onbekende wijziging.');
    const c = await gh(env, `/commits/${d.sha}`);
    if (!c.parents || c.parents.length !== 1) throw new Fout(400, 'Deze wijziging kan niet automatisch worden teruggedraaid.');
    const paden = (c.files || []).map((f) => f.filename).filter((p) => ['data', 'pagina'].includes(magSchrijven(p)));
    if (!paden.length) throw new Fout(400, 'Deze wijziging bevat niets wat je hier kunt terugdraaien. Vraag het je websitebouwer.');
    const [{ bestanden: voorBoom }, { bestanden: naBoom }, { bestanden: nuBoom }] = await Promise.all([boom(env, c.parents[0].sha), boom(env, d.sha), boom(env, await kop(env))]);
    const tekstVan = async (sha) => (sha ? b64NaarUtf8((await gh(env, `/git/blobs/${sha}`)).content) : null);
    const bestanden = [], basis = {};
    for (const p of paden) {
      if (!voorBoom.has(p) || !naBoom.has(p) || !nuBoom.has(p)) continue;
      const [voor, na, nu] = await Promise.all([tekstVan(voorBoom.get(p)), tekstVan(naBoom.get(p)), tekstVan(nuBoom.get(p))]);
      const terug = nu === na ? voor : keerOm(voor, na, nu);
      if (terug == null) throw new Fout(409, 'Deze wijziging kan niet meer automatisch worden teruggedraaid, omdat daarna op dezelfde plek iets anders is veranderd. Pas het met de hand aan of vraag het je websitebouwer.');
      if (terug !== nu) { bestanden.push({ pad: p, tekst: terug }); basis[p] = nuBoom.get(p); }
    }
    if (!bestanden.length) throw new Fout(400, 'Deze wijziging is al teruggedraaid.');
    const titel = c.commit.message.split('\n')[0];
    return commit(env, g, `Teruggedraaid: ${titel}`.slice(0, 120), bestanden, basis);
  },
};

const OPEN = new Set(['POST /api/inloggen', 'POST /api/herstel', 'POST /api/uitnodiging', 'GET /api/uitnodiging']);

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const toegestaan = String(env.ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const cors = toegestaan.includes(origin) ? {
      'Access-Control-Allow-Origin': origin, 'Vary': 'Origin',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '86400',
    } : {};
    const antwoord = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (origin && !cors['Access-Control-Allow-Origin']) return antwoord(403, { fout: 'Niet toegestaan.' });

    const sleutel = `${req.method} ${new URL(req.url).pathname}`;
    const route = routes[sleutel];
    if (!route) return antwoord(404, { fout: 'Onbekende vraag.' });
    try {
      let d = {};
      if (req.method === 'POST') {
        if (+(req.headers.get('Content-Length') || 0) > 12_000_000) throw new Fout(413, 'Dit is te groot om in één keer op te slaan.');
        try { d = await req.json(); } catch { throw new Fout(400, 'Onleesbare aanvraag.'); }
      }
      const g = OPEN.has(sleutel) ? null : await leesSessie(env, req);
      return antwoord(200, await route(env, req, d, g));
    } catch (e) {
      if (e instanceof Fout) return antwoord(e.status, { fout: e.message });
      console.log('Onverwachte fout', e && e.stack);
      return antwoord(500, { fout: 'Er ging iets mis. Probeer het zo nog eens.' });
    }
  },
};
