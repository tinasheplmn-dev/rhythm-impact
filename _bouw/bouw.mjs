// Bouwt de site uit één kop, één voet, de losse pagina's in _bouw/paginas/ en de inhoud in _bouw/data/.
// Draaien vanuit de projectmap:  node _bouw/bouw.mjs
//
// _bouw/data/*.json is wat het beheerdashboard (rhythmimpact.nl/beheer) aanpast:
//   instellingen.json  telefoon, e-mail, adres, socials, topbalk
//   paginas.json       titel en omschrijving per pagina (Google)
//   evenementen.json   kalender en countdown
//   lesdata.json       lesdata en vakanties
//   tarieven.json      tarieventabel
//   examens.json       examendata
//   docenten.json      teamkaarten op de contactpagina
//   studiofotos.json   studiogalerij
// Teksten en foto's op de pagina's zelf past het dashboard aan in _bouw/paginas/*.html,
// via de data-b-kenmerken die _bouw/markeer.mjs toevoegt.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { markeer } from './markeer.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(hier, '..');
const DOMEIN = 'https://rhythmimpact.nl';
const lees = (n) => JSON.parse(fs.readFileSync(path.join(hier, 'data', n + '.json'), 'utf8'));

const INST = lees('instellingen');
const paginas = lees('paginas');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const telLink = (t) => { const d = String(t).replace(/\D/g, ''); return 'tel:' + (d.startsWith('0') ? '+31' + d.slice(1) : '+' + d); };

// Oude WordPress-adressen (rhythmimpact.nl/index.php/...) sturen door naar de nieuwe pagina's.
const DOORVERWIJZINGEN = {
  '': '',
  'lesaanbod': 'lesaanbod.html', 'tarieven': 'lesaanbod.html#tarieven', 'tarieven-berlicum': 'lesaanbod.html#tarieven',
  'lesvoorwaarden': 'lesvoorwaarden.html', 'inschrijven': 'lesvoorwaarden.html',
  'workshops': 'workshops.html', 'bandcoaching': 'bandcoaching.html', 'samenwerking': 'samenwerking.html',
  'examens': 'examens.html', 'examens-2': 'examens.html', 'exameneisen': 'examens.html#eisen',
  'theorie-examens': 'examens.html#data', 'praktijk-examens': 'examens.html#data', 'aanmelden-examens': 'examens.html',
  'uitslagen-theorie-examens': 'examens.html', 'uitslagen-theorie-examens-2': 'examens.html',
  'docenten': 'contact.html#team-kop', 'over-ons': 'index.html#verhaal-kop', 'locaties': 'contact.html#loc-kop',
  'contact': 'contact.html', 'aanmelden-proefles': 'proefles.html',
  'seizoen-22-23': 'kalender.html', '100-nl': 'index.html',
  'kidz-on-drumz': 'kalender.html', 'rock-sunday': 'kalender.html', 'soul-sunday': 'kalender.html',
  'final-countdown-slagwerkdag': 'kalender.html', 'braderie-balkum': 'kalender.html',
  'top2000-pubquiz': 'kalender.html#pubquiz',
  '2024/12/28/fotos-top2000-voorspeelmiddag-pubquiz': 'kalender.html#pubquiz',
  '2024/12/28/winnaar-top2000-pubquiz-2024': 'kalender.html#pubquiz',
};

const logo = (hoogte) => `<img class="logo-beeld" src="assets/img/logo-rhythm-impact.webp" width="900" height="410" alt="Rhythm Impact" style="height:${hoogte}px;width:auto">`;
const ic = (id, extra = '') => `<svg class="icoon${extra ? ' ' + extra : ''}" aria-hidden="true"><use href="assets/iconen.svg#${id}"/></svg>`;
const STER = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.6l2.5 5.2 5.7.8-4.1 4 1 5.6L10 14.5l-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/></svg>';

const menuItems = [
  ['lesaanbod', 'lesaanbod.html', 'Lesaanbod'],
  ['workshops', 'workshops.html', 'Workshops'],
  ['bandcoaching', 'bandcoaching.html', 'Bandcoaching'],
  ['samenwerking', 'samenwerking.html', 'Samenwerking'],
  ['kalender', 'kalender.html', 'Kalender'],
  ['contact', 'contact.html', 'Contact'],
];

/* ---------- datums ---------- */
const BOUWMOMENT = new Date();
const amsOffset = (datum) => {
  const naam = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Amsterdam', timeZoneName: 'shortOffset' })
    .formatToParts(new Date(datum + 'T12:00:00Z')).find((p) => p.type === 'timeZoneName').value; // GMT+1
  const m = naam.match(/GMT([+-])(\d+)/);
  return m ? `${m[1]}${m[2].padStart(2, '0')}:00` : '+01:00';
};
const hoofdletter = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const datumLang = (d) => hoofdletter(new Date(d + 'T12:00:00Z').toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }));
const datumKort = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(/\./g, '');
const uur = (t) => t.replace(':', '.');

/* ---------- kalender: één bron voor header-countdown en kalenderpagina ---------- */
const EVENEMENTEN = lees('evenementen')
  .filter((e) => e.titel && /^\d{4}-\d{2}-\d{2}$/.test(e.datum))
  .map((e) => ({
    ...e,
    start: `${e.datum}T${e.begin || '00:00'}:00${amsOffset(e.datum)}`,
    einde: e.eind ? `${e.datum}T${e.eind}:00${amsOffset(e.datum)}` : null,
    datumTekst: datumLang(e.datum),
    tijd: e.begin ? (e.eind ? `${uur(e.begin)}-${uur(e.eind)} uur` : `${uur(e.begin)} uur`) : null,
    knop: e.knopTekst && e.knopLink ? { tekst: e.knopTekst, href: e.knopLink } : null,
  }))
  .sort((a, b) => a.start.localeCompare(b.start));
const LESDATA = lees('lesdata');
const volgend = () => EVENEMENTEN.find((e) => new Date(e.start) > BOUWMOMENT) || EVENEMENTEN[EVENEMENTEN.length - 1];
const zonderJaar = (s) => s.replace(/ 20\d\d$/, '');

function aftelBlok(klasse = '') {
  const e = volgend();
  if (!e) return '';
  const dagen = Math.max(0, Math.ceil((new Date(e.start) - BOUWMOMENT) / 864e5));
  const lijst = JSON.stringify(EVENEMENTEN.map((x) => ({ id: x.id, titel: x.titel, start: x.start, datum: zonderJaar(x.datumTekst), tijd: x.tijd, plek: x.plek, href: x.knop ? x.knop.href : 'kalender.html#ev-' + x.id, knopTekst: x.knop ? x.knop.tekst : 'Bekijk de kalender' }))).replace(/</g, '\\u003c');
  return `<aside class="aftel ${klasse}" data-aftel data-beheer="kalender" aria-label="Eerstvolgende evenement">
        <script type="application/json" data-aftel-lijst>${lijst}</script>
        <span class="aftel-label"><span class="aftel-stip" aria-hidden="true"></span>Eerstvolgende evenement</span>
        <b class="aftel-titel" data-aftel-titel>${esc(e.titel)}</b>
        <span class="aftel-wanneer" data-aftel-wanneer>${esc(zonderJaar(e.datumTekst))}${e.begin ? ', ' + uur(e.begin) + ' uur' : ''}</span>
        <div class="aftel-teller" role="timer" aria-live="off">
          <span><b data-aftel-d>${dagen}</b><small>dagen</small></span>
          <span data-aftel-tijd><b data-aftel-u>--</b><small>uur</small></span>
          <span data-aftel-tijd><b data-aftel-m>--</b><small>min</small></span>
          <span data-aftel-tijd><b data-aftel-s>--</b><small>sec</small></span>
        </div>
        <a class="knop knop-klein aftel-knop" data-aftel-knop href="${esc(e.knop ? e.knop.href : 'kalender.html#ev-' + e.id)}">${esc(e.knop ? e.knop.tekst : 'Bekijk de kalender')} ${ic('i-pijl')}</a>
      </aside>`;
}

function kalenderLijst() {
  const gesorteerd = [...EVENEMENTEN.filter((e) => new Date(e.start) >= BOUWMOMENT), ...EVENEMENTEN.filter((e) => new Date(e.start) < BOUWMOMENT)];
  if (!gesorteerd.length) return '        <p>Er staan op dit moment geen evenementen gepland. Houd deze pagina in de gaten.</p>';
  return gesorteerd.map((e) => {
    const d = new Date(e.start);
    const geweest = d < BOUWMOMENT;
    const dag = d.toLocaleDateString('nl-NL', { day: 'numeric', timeZone: 'Europe/Amsterdam' });
    const maand = d.toLocaleDateString('nl-NL', { month: 'short', timeZone: 'Europe/Amsterdam' }).replace('.', '');
    const poster = e.poster
      ? `<figure class="evenement-poster"><img src="${esc(e.poster)}" width="${e.posterBreed || 724}" height="${e.posterHoog || 1024}" loading="lazy" alt="Flyer van ${esc(e.titel)}"></figure>`
      : `<figure class="evenement-poster geen-poster" aria-hidden="true"><span>${dag}<small>${maand}</small></span></figure>`;
    return `        <article class="evenement${geweest ? ' geweest' : ''}" id="ev-${esc(e.id)}" data-start="${e.start}">
          ${poster}
          <div class="evenement-tekst">
            <div class="evenement-datum" aria-hidden="true"><b>${dag}</b><span>${maand}</span></div>
            <span class="evenement-status" data-status>${geweest ? 'Geweest' : 'Komt eraan'}</span>
            <h3>${esc(e.titel)}</h3>
            <ul class="evenement-info">
              <li>${ic('i-kalender')}${esc(e.datumTekst)}</li>
              <li>${ic('i-klok')}${e.tijd || 'Tijd volgt'}</li>
              <li>${ic('i-speld')}${esc(e.plek)}</li>
            </ul>
            ${e.tekst ? `<p>${esc(e.tekst)}</p>` : ''}
${e.knop && !geweest ? `            <a class="knop" href="${esc(e.knop.href)}">${esc(e.knop.tekst)} ${ic('i-pijl')}</a>\n` : ''}          </div>
        </article>`;
  }).join('\n');
}
function evenementenJsonld() {
  const komend = EVENEMENTEN.filter((e) => new Date(e.start) >= BOUWMOMENT);
  return JSON.stringify(komend.map((e) => ({
    '@context': 'https://schema.org', '@type': 'Event', name: e.titel, startDate: e.start, ...(e.einde ? { endDate: e.einde } : {}),
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: e.plek, address: { '@type': 'PostalAddress', addressCountry: 'NL' } },
    ...(e.poster ? { image: `${DOMEIN}/${e.poster}` } : {}), ...(e.tekst ? { description: e.tekst } : {}),
    organizer: { '@type': 'EducationalOrganization', name: 'Rhythm Impact', url: DOMEIN },
  })), null, 2);
}
const lesdataLijst = () => LESDATA.map((r) => `        <li><span>${esc(r.wanneer)}</span><b>${esc(r.wat)}</b></li>`).join('\n');

/* ---------- tarieven ---------- */
function tariefTabel() {
  const T = lees('tarieven');
  const prijs = (p) => `&euro; ${esc(p)}<small>${esc(T.perMaand)}</small>`;
  return `<table class="tarieftabel" data-beheer="tarieven">
          <thead>
            <tr><th scope="col">${esc(T.kopLes)}</th><th scope="col">Lesduur</th><th scope="col" class="num">${esc(T.kopJong)}</th><th scope="col" class="num">${esc(T.kopOud)}</th></tr>
          </thead>
          <tbody>
${T.rijen.map((r) => `            <tr><th scope="row">${esc(r.les)}${r.toelichting ? `<small>${esc(r.toelichting)}</small>` : ''}</th><td>${esc(r.duur)}</td><td class="num prijs">${prijs(r.jong)}</td><td class="num prijs">${prijs(r.oud)}</td></tr>`).join('\n')}
          </tbody>
        </table>`;
}

/* ---------- examens ---------- */
function examenData() {
  const E = lees('examens');
  const lijst = (data, wat) => [...data].sort().map((d) => `            <li data-datum="${d}"><span>${datumKort(d)}</span><b>${wat}</b></li>`).join('\n');
  return `<div class="examendata" data-beheer="examens">
        <div data-rev>
          <h3 class="h3-maat">${ic('i-noot')} Theorie</h3>
          <ol class="lesdata">
${lijst(E.theorie, 'Theorie-examen')}
          </ol>
        </div>
        <div data-rev>
          <h3 class="h3-maat">${ic('i-trom')} Praktijk</h3>
          <ol class="lesdata">
${lijst(E.praktijk, 'Praktijkexamen')}
          </ol>
        </div>
      </div>`;
}

/* ---------- docenten ---------- */
function docentenRaster() {
  const D = lees('docenten');
  return `<div class="teamraster" data-rev data-stagger data-beheer="docenten">
${D.map((d, i) => {
  const voornaam = d.naam.split(' ')[0];
  const acties = [
    d.telefoon ? `<a class="team-actie" href="${telLink(d.telefoon)}">${ic('i-telefoon')}<span>${esc(d.telefoon)}</span></a>` : '',
    d.email ? `<a class="team-actie" href="mailto:${esc(d.email)}" aria-label="Mail ${esc(voornaam)}">${ic('i-mail')}<span>Mail</span></a>` : '',
  ].join('');
  return `        <article class="teamkaart" style="--i:${i}">
          <div class="team-foto">
            <img src="${esc(d.foto)}-640.${d.fotoExt || 'webp'}" srcset="${esc(d.foto)}-320.${d.fotoExt || 'webp'} 320w, ${esc(d.foto)}-640.${d.fotoExt || 'webp'} 640w" sizes="(max-width: 640px) 76vw, (max-width: 1020px) 42vw, 22vw" width="640" height="640" loading="lazy" alt="${esc(d.naam)}, ${esc(d.rol.toLowerCase())}">
            <span class="team-spot" aria-hidden="true"></span>
            ${d.label ? `<span class="team-badge">${esc(d.label)}</span>` : ''}
          </div>
          <div class="naamplaat">
            <span class="klink" aria-hidden="true"></span><span class="klink" aria-hidden="true"></span>
            <h3>${esc(d.naam)}</h3>
            <p>${esc(d.rol)}</p>
          </div>
          ${acties ? `<div class="team-acties">${acties}</div>` : ''}
        </article>`;
}).join('\n')}
      </div>`;
}

/* ---------- studiogalerij ---------- */
function studioGalerij() {
  const S = lees('studiofotos');
  return `<div class="studiogalerij" data-rev data-stagger data-beheer="studiofotos">
${S.map((f, i) => `        <figure class="studiofoto${i < 2 ? ' groot' : ''}"><img src="${esc(f.foto)}-800.${f.fotoExt || 'webp'}" srcset="${esc(f.foto)}-800.${f.fotoExt || 'webp'} 800w, ${esc(f.foto)}-1400.${f.fotoExt || 'webp'} 1400w" sizes="${i < 2 ? '(max-width: 860px) 92vw, 46vw' : '(max-width: 860px) 92vw, 23vw'}" width="${f.breed}" height="${f.hoog}" loading="lazy" alt="${esc(f.alt)}"><figcaption>${esc(f.titel)}</figcaption></figure>`).join('\n')}
      </div>`;
}

/* ---------- kop en voet ---------- */
function kop(p) {
  const huidig = (k) => (p.menu === k ? ' aria-current="page"' : '');
  return `  <a class="sla-over" href="#inhoud">Naar de inhoud</a>
  <div class="topbalk">
    <div class="wrap">
      <p class="topbalk-tekst">${esc(INST.topbalk)}</p>
      <a class="topbalk-sterren" href="index.html#usp-kop" aria-label="Vijf sterren: uitgeroepen tot Drumschool van het Jaar">
        <span class="sterren">${STER.repeat(5)}</span><span>Drumschool van het Jaar</span>
      </a>
      <div class="topbalk-links">
        <a href="${telLink(INST.telefoon)}">${ic('i-telefoon')}${esc(INST.telefoon)}</a>
        <a href="mailto:${esc(INST.email)}">${ic('i-mail')}${esc(INST.email)}</a>
      </div>
    </div>
  </div>

  <header class="kop" data-balk>
    <div class="kop-binnen">
      <a class="logo" href="index.html" aria-label="Rhythm Impact, naar de homepage">
        ${logo(58)}
      </a>
      <nav class="hoofdnav" aria-label="Hoofdmenu">
${menuItems.map(([k, h, t]) => `        <a href="${h}"${huidig(k)}>${t}</a>`).join('\n')}
        <a class="knop knop-klein" href="proefles.html"${huidig('proefles')}>Boek een proefles</a>
      </nav>
      <button class="menuknop" type="button" aria-expanded="false" aria-controls="mobiel-menu" aria-label="Menu openen" data-menuknop>
        ${ic('i-menu', 'open')}${ic('i-sluit', 'sluit')}
      </button>
    </div>
  </header>

  <div class="mobiel-menu" id="mobiel-menu" data-menu>
    <a href="index.html"${huidig('home')}><i>01</i>Home</a>
${menuItems.map(([k, h, t], i) => `    <a href="${h}"${huidig(k)}><i>0${i + 2}</i>${t}</a>`).join('\n')}
    <a class="knop knop-groot" href="proefles.html">Boek een proefles ${ic('i-pijl')}</a>
    <div class="menu-voet">
      <a href="${telLink(INST.telefoon)}">${ic('i-telefoon')}${esc(INST.telefoon)}</a>
      <a href="mailto:${esc(INST.email)}">${ic('i-mail')}${esc(INST.email)}</a>
    </div>
  </div>
`;
}

function voet() {
  const social = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['youtube', 'YouTube']]
    .filter(([k]) => INST[k]).map(([k, n]) => `          <a href="${esc(INST[k])}" target="_blank" rel="noopener" aria-label="Rhythm Impact op ${n}">${ic('i-' + k)}</a>`).join('\n');
  return `  <footer class="voet" data-beheer="instellingen">
    <div class="voet-raster">
      <div class="voet-merk">
        <a class="logo" href="index.html" aria-label="Rhythm Impact, naar de homepage">
          ${logo(72)}
        </a>
        <p>${esc(INST.footertekst)}</p>
        <div class="socials">
${social}
        </div>
      </div>
      <div>
        <h2>Menu</h2>
        <ul>
          <li><a href="lesaanbod.html">Lesaanbod</a></li>
          <li><a href="workshops.html">Workshops</a></li>
          <li><a href="bandcoaching.html">Bandcoaching</a></li>
          <li><a href="samenwerking.html">Samenwerking</a></li>
          <li><a href="kalender.html">Kalender</a></li>
          <li><a href="proefles.html">Proefles boeken</a></li>
          <li><a href="contact.html">Contact</a></li>
        </ul>
      </div>
      <div>
        <h2>Lessen</h2>
        <ul>
          <li><a href="lesaanbod.html#drums">Drums</a></li>
          <li><a href="lesaanbod.html#percussie">Percussie</a></li>
          <li><a href="lesaanbod.html#klassiek">Klassiek slagwerk</a></li>
          <li><a href="lesaanbod.html#tarieven">Tarieven</a></li>
          <li><a href="examens.html">Examens</a></li>
        </ul>
      </div>
      <div>
        <h2>Studio's</h2>
        <ul>
          <li>${esc(INST.adres)}, ${esc(INST.postcode)} ${esc(INST.plaats)}</li>
          <li><a href="${telLink(INST.telefoon)}">${esc(INST.telefoon)}</a></li>
          <li><a href="mailto:${esc(INST.email)}">${esc(INST.email)}</a></li>
        </ul>
      </div>
    </div>
    <div class="voet-onder">
      <span>&copy; <span data-jaar>${BOUWMOMENT.getFullYear()}</span> Rhythm Impact</span>
      <span class="voet-juridisch"><a href="lesvoorwaarden.html">Lesvoorwaarden</a><a href="privacy.html">Privacy</a></span>
    </div>
  </footer>

  <div class="actiebalk" data-mobielcta>
    <a class="knop" href="proefles.html">Boek een proefles</a>
    <a class="knop knop-lijn" href="contact.html">Contact</a>
  </div>
`;
}

function hoofd(p, jsonld, preload) {
  const url = p.bestand === 'index.html' ? `${DOMEIN}/` : `${DOMEIN}/${p.bestand}`;
  return `<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(p.titel)}</title>
  <meta name="description" content="${esc(p.omschrijving)}">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="nl_NL">
  <meta property="og:site_name" content="Rhythm Impact">
  <meta property="og:title" content="${esc(p.titel)}">
  <meta property="og:description" content="${esc(p.omschrijving)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${DOMEIN}/assets/img/og-rhythm-impact.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#120610">
  <link rel="icon" type="image/png" href="assets/favicon-64.png">
  <link rel="apple-touch-icon" href="assets/apple-touch-icon.png">
  <link rel="preload" href="assets/fonts/khand-700.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="assets/fonts/switzer-400.woff2" as="font" type="font/woff2" crossorigin>
  ${preload}
  <link rel="stylesheet" href="css/style.css?v=10">
${jsonld ? `  <script type="application/ld+json">\n${jsonld}\n  </script>\n` : ''}</head>
<body>
`;
}

// De eerste afbeelding met fetchpriority="high" wordt vooraf geladen, zodat een nieuwe headerfoto meteen goed laadt.
function preloadVoor(html) {
  const tag = (html.match(/<img\b[^>]*\bfetchpriority="high"[^>]*>/) || [])[0];
  if (!tag) return '';
  const a = (n) => (tag.match(new RegExp(`\\b${n}="([^"]*)"`)) || [, ''])[1];
  return `<link rel="preload" as="image" href="${a('src')}"${a('srcset') ? ` imagesrcset="${a('srcset')}"` : ''}${a('sizes') ? ` imagesizes="${a('sizes')}"` : ''} fetchpriority="high">`;
}

// telefoon en e-mail uit de instellingen mogen ook in de teksten staan
const vulInstellingen = (s) => s.replace(/\{\{telefoon\}\}/g, esc(INST.telefoon)).replace(/\{\{tel-link\}\}/g, telLink(INST.telefoon)).replace(/\{\{tel-intl\}\}/g, telLink(INST.telefoon).slice(4)).replace(/\{\{email\}\}/g, esc(INST.email));

markeer(path.join(hier, 'paginas'));

for (const p of paginas) {
  const bron = fs.readFileSync(path.join(hier, 'paginas', p.bestand), 'utf8');
  const ldBron = bron.match(/<!--JSONLD([\s\S]*?)JSONLD-->/);
  const ld = ldBron ? vulInstellingen(ldBron[1].replace('{{evenementen-jsonld}}', evenementenJsonld)).trim() : '';
  const inhoud = vulInstellingen(bron.replace(/<!--JSONLD[\s\S]*?JSONLD-->\s*/, '')
    .replace(/\{\{aftellen(?::([\w-]+))?\}\}/g, (_, kl) => aftelBlok(kl || ''))
    .replace(/\{\{studiogalerij\}\}/g, studioGalerij)
    .replace(/\{\{kalenderlijst\}\}/g, kalenderLijst)
    .replace(/\{\{lesdata\}\}/g, lesdataLijst)
    .replace(/\{\{tarieftabel\}\}/g, tariefTabel)
    .replace(/\{\{examendata\}\}/g, examenData)
    .replace(/\{\{docenten\}\}/g, docentenRaster)
    .replace(/\{\{ic:([\w-]+)(?::([\w-]+))?\}\}/g, (_, id, kl) => ic(id, kl || '')));
  if (ld) JSON.parse(ld);
  const scripts = ['js/main.js', ...(p.scripts || [])].map((s) => `  <script src="${s}" defer></script>`).join('\n');
  const pagina = hoofd(p, ld ? ld.split('\n').map((r) => '  ' + r).join('\n') : '', preloadVoor(inhoud)) + kop(p) + '\n' + inhoud.trim() + '\n\n' + voet() + '\n' + scripts + '\n</body>\n</html>\n';
  fs.writeFileSync(path.join(root, p.bestand), pagina);
  console.log('geschreven:', p.bestand);
}

// sitemap
const vandaag = BOUWMOMENT.toISOString().slice(0, 10);
fs.writeFileSync(path.join(root, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paginas.map((p) => `  <url><loc>${p.bestand === 'index.html' ? DOMEIN + '/' : DOMEIN + '/' + p.bestand}</loc><lastmod>${vandaag}</lastmod></url>`).join('\n')}
</urlset>
`);
console.log('geschreven: sitemap.xml');

// doorverwijzingen voor oude adressen
const oudMap = path.join(root, 'index.php');
fs.rmSync(oudMap, { recursive: true, force: true });
for (const [oud, nieuw] of Object.entries(DOORVERWIJZINGEN)) {
  const map = path.join(oudMap, oud);
  const doel = `${DOMEIN}/${nieuw}`;
  const relatief = '../'.repeat(oud ? oud.split('/').length + 1 : 1) + (nieuw || './');
  fs.mkdirSync(map, { recursive: true });
  fs.writeFileSync(path.join(map, 'index.html'), `<!DOCTYPE html>
<html lang="nl"><head><meta charset="UTF-8"><title>Rhythm Impact</title>
<meta name="robots" content="noindex"><link rel="canonical" href="${doel}">
<meta http-equiv="refresh" content="0; url=${relatief}">
<script>location.replace(${JSON.stringify(relatief)})</script></head>
<body><p>Deze pagina is verhuisd: <a href="${relatief}">${doel}</a></p></body></html>
`);
}
console.log('geschreven:', Object.keys(DOORVERWIJZINGEN).length, 'doorverwijzingen in index.php/');
