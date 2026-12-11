// Geeft elke bewerkbare tekst en foto in _bouw/paginas/*.html een vast kenmerk data-b="…".
// Het beheerdashboard gebruikt dat kenmerk om precies dat ene stuk tekst of die ene foto aan te passen.
// Bestaande kenmerken blijven staan; alleen nieuwe elementen krijgen een nieuw nummer.
// Wil je een stuk bewust niet bewerkbaar maken: zet data-vast op het element of een ouder ervan.
import fs from 'node:fs';
import path from 'node:path';

const LEEG = new Set(['img', 'br', 'hr', 'input', 'meta', 'link', 'source', 'wbr', 'col', 'area', 'embed', 'track']);
const TEKSTBLOK = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'p', 'li', 'figcaption', 'dt', 'dd', 'th', 'td', 'blockquote', 'summary', 'cite']);
const INLINE = new Set(['span', 'b', 'strong', 'em', 'i', 'a', 'br', 'small', 'svg', 'use', 'path', 'abbr', 'mark', 'sup', 'sub', 'time', 'u', 's', 'q']);
const LOSINLINE = new Set(['span', 'b', 'strong', 'a', 'small', 'em', 'cite']);
const OVERSLAAN = new Set(['script', 'style', 'form', 'svg', 'template', 'noscript', 'select', 'textarea', 'button']);

// Zeer eenvoudige HTML-parser voor onze eigen, nette bronbestanden.
export function ontleed(html) {
  const wortel = { tag: '#wortel', attrs: '', kinderen: [] };
  const stapel = [wortel];
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+)/g;
  let m;
  while ((m = re.exec(html))) {
    const top = stapel[stapel.length - 1];
    if (m[0].startsWith('<!--')) continue;
    if (m[4] !== undefined) { top.kinderen.push({ tekst: m[4] }); continue; }
    const tag = m[2].toLowerCase();
    if (m[1]) { // sluittag
      for (let i = stapel.length - 1; i > 0; i--) {
        if (stapel[i].tag === tag) { stapel[i].eind = m.index + m[0].length; stapel[i].sluitStart = m.index; stapel.length = i; break; }
      }
      continue;
    }
    const knoop = { tag, attrs: m[3], start: m.index, openEind: m.index + m[0].length, kinderen: [] };
    top.kinderen.push(knoop);
    if (tag === 'script' || tag === 'style') {
      const sluit = html.indexOf(`</${tag}`, re.lastIndex);
      knoop.sluitStart = sluit; knoop.eind = html.indexOf('>', sluit) + 1; re.lastIndex = knoop.eind; continue;
    }
    if (LEEG.has(tag) || /\/\s*$/.test(m[3])) { knoop.eind = knoop.openEind; continue; }
    stapel.push(knoop);
  }
  return wortel;
}

const heeftTekst = (k) => k.kinderen.some((c) => (c.tekst !== undefined
  ? c.tekst.replace(/\{\{[^}]+\}\}/g, '').replace(/&[a-z#0-9]+;/gi, 'x').trim().length > 0
  : c.tag !== 'svg' && heeftTekst(c)));
const alleenInline = (k) => k.kinderen.every((c) => c.tekst !== undefined || (INLINE.has(c.tag) && alleenInline(c)));
const attr = (k, n) => (k.attrs.match(new RegExp(`\\s${n}="([^"]*)"`)) || [])[1];

export function markeerHtml(html) {
  const boom = ontleed(html);
  const bestaand = [...html.matchAll(/\sdata-b="b(\d+)"/g)].map((m) => +m[1]);
  let volgende = bestaand.length ? Math.max(...bestaand) + 1 : 1;
  const invoegen = []; // posities waar ' data-b="…"' bij moet

  const bezoek = (k, inMain) => {
    if (k.tekst !== undefined) return;
    if (k.tag !== '#wortel') {
      if (OVERSLAAN.has(k.tag) || /\sdata-vast\b/.test(k.attrs) || /\sdata-beheer=/.test(k.attrs)) return;
      if (k.tag === 'main') inMain = true;
    }
    if (inMain && k.tag === 'img') { if (!attr(k, 'data-b')) invoegen.push(k); return; }
    if (inMain && (TEKSTBLOK.has(k.tag) || LOSINLINE.has(k.tag)) && alleenInline(k) && heeftTekst(k)) {
      if (!attr(k, 'data-b')) invoegen.push(k);
      return;
    }
    for (const c of k.kinderen) bezoek(c, inMain);
  };
  bezoek(boom, false);
  if (!invoegen.length) return { html, nieuw: 0 };
  // van achter naar voren invoegen, zodat posities kloppen; nummers in leesvolgorde
  const ids = new Map(invoegen.map((k) => [k, volgende++]));
  let uit = html;
  for (const k of [...invoegen].sort((a, b) => b.start - a.start)) {
    const tagEind = k.openEind - (/\/\s*>$/.test(html.slice(k.start, k.openEind)) ? 2 : 1);
    uit = uit.slice(0, tagEind) + ` data-b="b${ids.get(k)}"` + uit.slice(tagEind);
  }
  return { html: uit, nieuw: invoegen.length };
}

export function markeer(map) {
  for (const f of fs.readdirSync(map).filter((f) => f.endsWith('.html'))) {
    const p = path.join(map, f);
    const { html, nieuw } = markeerHtml(fs.readFileSync(p, 'utf8'));
    if (nieuw) { fs.writeFileSync(p, html); console.log(`gemarkeerd: ${f} (+${nieuw})`); }
  }
}
