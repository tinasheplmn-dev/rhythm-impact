/* Beheer Rhythm Impact
   Eén bestand, geen frameworks. Praat met de beheer-API (Cloudflare Worker), die wijzigingen
   in GitHub zet; GitHub bouwt en publiceert de site daarna vanzelf. */
(function () {
  'use strict';

  const lokaal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const API = (lokaal && new URLSearchParams(location.search).get('api')) || window.BEHEER_API;
  const S = { sessie: null, naam: '', email: '', vuil: false, balk: null, bronnen: {}, statusTimer: null, wachtOpLive: false, opGepubliceerd: null };

  /* ================= hulpjes ================= */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'value') el.value = v;
      else if (k === 'html') el.innerHTML = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : String(kid));
    return el;
  }
  const PADEN = {
    home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z', pen: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
    kalender: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4', klok: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
    euro: 'M18 6.5A7 7 0 1 0 18 17.5M4 10h10M4 14h10', diploma: 'M12 3l10 5-10 5L2 8zM6 10.5V16c3 2.5 9 2.5 12 0v-5.5',
    mensen: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 0 1 0 7.5M18 15c2.5.5 4 2.5 4 6',
    foto: 'M3 7h4l2-3h6l2 3h4v13H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    telefoon: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
    zoek: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5', historie: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2',
    sleutel: 'M15 3a6 6 0 1 1-5.3 8.8L3 18.5V21h3v-2h2v-2h2l1.2-1.2A6 6 0 0 1 15 3zM16.5 7.5v.01',
    vraag: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01',
    plus: 'M12 5v14M5 12h14', weg: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3', op: 'M12 19V5M5 12l7-7 7 7',
    neer: 'M12 5v14M5 12l7 7 7-7', check: 'M5 12l5 5L20 7', uit: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
    extern: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', menu: 'M4 7h16M4 12h16M4 17h16', sluit: 'M6 6l12 12M18 6L6 18',
    open: 'M9 6l6 6-6 6', dicht: 'M6 9l6 6 6-6', computer: 'M3 5h18v11H3zM8 20h8M12 16v4', mobiel: 'M7 3h10v18H7zM11 18h2',
    kopie: 'M8 8h12v12H8zM4 16V4h12', terug: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3', ververs: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  };
  const ic = (naam) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = `<path d="${PADEN[naam]}"/>`; return s; };
  const ontsnap = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;').replace(/\{\{|\}\}/g, (m) => m[0] + ' ' + m[1]);
  const ontsnapAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const decodeer = (() => { const t = document.createElement('textarea'); return (s) => { t.innerHTML = s; return t.value; }; })();
  const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item';
  const stempel = () => Date.now().toString(36);
  const vandaagIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const datumMooi = (iso, opties) => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('nl-NL', opties || { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '';
  function wanneer(iso) {
    const d = new Date(iso), nu = new Date();
    const tijd = d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
    const dag = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const verschil = Math.round((dag(nu) - dag(d)) / 864e5);
    if (verschil === 0) return 'vandaag ' + tijd;
    if (verschil === 1) return 'gisteren ' + tijd;
    return d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', ...(d.getFullYear() !== nu.getFullYear() ? { year: 'numeric' } : {}) }) + ' ' + tijd;
  }
  const beeldUrl = (pad) => (S.voorbeelden && S.voorbeelden.get(pad)) || '../' + pad;

  async function api(pad, data) {
    let r;
    try {
      r = await fetch(API + pad, {
        method: data ? 'POST' : 'GET',
        headers: { ...(S.sessie ? { Authorization: 'Bearer ' + S.sessie } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}) },
        body: data ? JSON.stringify(data) : undefined,
      });
    } catch (e) {
      const f = new Error('Geen verbinding met de beheerserver. Controleer je internet en probeer het opnieuw.'); f.status = 0; throw f;
    }
    const j = await r.json().catch(() => ({ fout: 'Onverwacht antwoord van de beheerserver.' }));
    if (!r.ok) {
      const f = new Error(j.fout || 'Er ging iets mis.'); f.status = r.status;
      if (r.status === 401 && S.sessie && !/^\/api\/(inloggen|herstel|uitnodiging)/.test(pad)) { uitloggen(f.message); }
      throw f;
    }
    return j;
  }

  /* ================= meldingen, dialogen, lade ================= */
  function toast(tekst, soort) {
    let vak = document.querySelector('.toasts');
    if (!vak) { vak = h('div', { class: 'toasts', role: 'status' }); document.body.append(vak); }
    const t = h('div', { class: 'toast ' + (soort || '') }, soort === 'goed' ? ic('check') : null, h('span', {}, tekst));
    vak.append(t);
    setTimeout(() => t.remove(), soort === 'fout' ? 9000 : 5500);
  }
  function bevestig({ titel, tekst, ja = 'Ja', nee = 'Annuleren', gevaar }) {
    return new Promise((klaar) => {
      const sluit = (w) => { achter.remove(); document.removeEventListener('keydown', esc); klaar(w); };
      const esc = (e) => { if (e.key === 'Escape') sluit(false); };
      const jaKnop = h('button', { class: 'knop' + (gevaar ? ' gevaar' : ''), type: 'button', onclick: () => sluit(true) }, ja);
      const achter = h('div', { class: 'dialoog-achter', onclick: (e) => { if (e.target === achter) sluit(false); } },
        h('div', { class: 'dialoog', role: 'dialog', 'aria-modal': 'true', 'aria-label': titel },
          h('h2', {}, titel), tekst ? h('p', {}, tekst) : null,
          h('div', { class: 'knoppen' }, nee ? h('button', { class: 'knop lijn', type: 'button', onclick: () => sluit(false) }, nee) : null, jaKnop)));
      document.body.append(achter); document.addEventListener('keydown', esc); jaKnop.focus();
    });
  }
  function openLade(titel) {
    const body = h('div', { class: 'lade-body' }, h('p', { class: 'laden' }, 'Even laden…'));
    const voet = h('div', { class: 'lade-voet' });
    const esc = (e) => { if (e.key === 'Escape') sluit(); };
    const sluit = () => { achter.remove(); document.removeEventListener('keydown', esc); };
    const achter = h('div', { class: 'lade-achter', onclick: (e) => { if (e.target === achter) sluit(); } },
      h('div', { class: 'lade', role: 'dialog', 'aria-modal': 'true', 'aria-label': titel },
        h('div', { class: 'lade-kop' }, h('h2', {}, titel), h('button', { class: 'icoonknop', type: 'button', 'aria-label': 'Sluiten', onclick: sluit }, ic('sluit'))),
        body, voet));
    document.body.append(achter); document.addEventListener('keydown', esc);
    return { body, voet, sluit };
  }
  async function bezig(knop, taak) {
    const oud = knop.textContent; knop.disabled = true; knop.textContent = 'Bezig…';
    try { return await taak(); } finally { knop.disabled = false; knop.textContent = oud; }
  }

  /* ================= velden ================= */
  // Koppelt een invoerveld aan obj[sleutel]; elke wijziging borrelt op als 'input' naar de sectie.
  function veld(label, obj, sleutel, o = {}) {
    const lang = o.rijen || o.type === 'tekstvak';
    const invoer = lang ? h('textarea', { rows: o.rijen || 3, placeholder: o.placeholder, maxlength: o.hardMax })
      : h('input', { type: o.type || 'text', placeholder: o.placeholder, inputmode: o.inputmode, autocomplete: o.autocomplete || 'off', maxlength: o.hardMax });
    invoer.value = obj[sleutel] == null ? '' : obj[sleutel];
    const teller = o.max ? h('span', { class: 'teller' }) : null;
    const zetTeller = () => { if (!teller) return; const n = invoer.value.length; teller.textContent = `${n} / ${o.max}`; teller.classList.toggle('te-lang', n > o.max); };
    invoer.addEventListener('input', () => { obj[sleutel] = o.getal ? invoer.value.trim() : invoer.value; zetTeller(); if (o.opWijzig) o.opWijzig(); });
    zetTeller();
    return h('label', { class: 'veld' }, h('span', {}, label, o.verplicht ? ' *' : null, teller), invoer, o.hint ? h('small', {}, o.hint) : null);
  }

  /* ================= foto's ================= */
  function kiesBestand() {
    return new Promise((klaar) => {
      const inp = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/heic,image/*', class: 'verborgen' });
      inp.addEventListener('change', () => { klaar(inp.files[0] || null); inp.remove(); });
      document.body.append(inp); inp.click();
    });
  }
  async function laadBeeld(bestand) {
    if (bestand.size > 30e6) throw new Error('Deze foto is groter dan 30 MB. Kies een kleinere.');
    const img = new Image(); img.src = URL.createObjectURL(bestand);
    try { await img.decode(); } catch { throw new Error('Deze foto kan de browser niet openen. Kies een JPG- of PNG-bestand.'); }
    return img;
  }
  function uitsnede(img, verhouding, positie) {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    if (!verhouding) return { sx: 0, sy: 0, sw: iw, sh: ih };
    if (iw / ih > verhouding) { const sw = ih * verhouding; return { sx: (iw - sw) * positie, sy: 0, sw, sh: ih }; }
    const sh = iw / verhouding; return { sx: 0, sy: (ih - sh) * positie, sw: iw, sh };
  }
  const naarBlob = (c, type, q) => new Promise((k) => c.toBlob(k, type, q));
  const naarBase64 = (blob) => new Promise((k) => { const r = new FileReader(); r.onload = () => k(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  // Maakt van één foto de benodigde formaten, als webp (of jpg als de browser geen webp kan maken).
  async function maakFormaten(img, { verhouding, breedtes, positie = 0.5 }) {
    const u = uitsnede(img, verhouding, positie);
    const uit = [];
    for (const w of breedtes) {
      const hgt = Math.round(w * u.sh / u.sw);
      const c = document.createElement('canvas'); c.width = w; c.height = hgt;
      const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, u.sx, u.sy, u.sw, u.sh, 0, 0, w, hgt);
      let blob = await naarBlob(c, 'image/webp', 0.82), ext = 'webp';
      if (!blob || blob.type !== 'image/webp') { blob = await naarBlob(c, 'image/jpeg', 0.85); ext = 'jpg'; }
      uit.push({ breedte: w, hoogte: hgt, blob, ext, base64: await naarBase64(blob), url: URL.createObjectURL(blob) });
    }
    return uit;
  }
  // Laat een foto kiezen en, als hij bijgesneden moet worden, de uitsnede kiezen.
  async function kiesFoto({ verhouding, minBreedte }) {
    const bestand = await kiesBestand();
    if (!bestand) return null;
    const img = await laadBeeld(bestand);
    const klein = minBreedte && img.naturalWidth < minBreedte * 0.7;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const schuift = verhouding && Math.abs(iw / ih - verhouding) > 0.02;
    if (!schuift && !klein) return { img, positie: 0.5 };
    return new Promise((klaar) => {
      let positie = 0.5;
      const doek = h('canvas');
      const teken = () => {
        const u = uitsnede(img, verhouding, positie);
        const w = 900, hg = Math.round(w * u.sh / u.sw);
        doek.width = w; doek.height = hg;
        doek.getContext('2d').drawImage(img, u.sx, u.sy, u.sw, u.sh, 0, 0, w, hg);
      };
      const liggend = verhouding && iw / ih > verhouding;
      const schuif = h('input', { type: 'range', min: 0, max: 100, value: 50, 'aria-label': 'Uitsnede verschuiven' });
      schuif.addEventListener('input', () => { positie = schuif.value / 100; teken(); });
      const sluit = (w) => { achter.remove(); klaar(w); };
      const achter = h('div', { class: 'dialoog-achter' }, h('div', { class: 'dialoog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Foto bijsnijden' },
        h('h2', {}, schuift ? 'Kies de uitsnede' : 'Foto controleren'),
        schuift ? h('p', {}, `De foto wordt passend gemaakt. Schuif om te kiezen welk deel je ziet (${liggend ? 'links of rechts' : 'boven of onder'}).`) : null,
        klein ? h('div', { class: 'melding let' }, 'Let op: deze foto is vrij klein en kan op grote schermen wat onscherp worden. Heb je een grotere versie, kies die dan.') : null,
        h('div', { class: 'bijsnijden' }, doek),
        schuift ? h('label', { class: 'veld' }, h('span', {}, liggend ? 'Links ↔ rechts' : 'Boven ↕ onder'), schuif) : null,
        h('div', { class: 'knoppen' }, h('button', { class: 'knop lijn', type: 'button', onclick: () => sluit(null) }, 'Annuleren'), h('button', { class: 'knop', type: 'button', onclick: () => sluit({ img, positie }) }, 'Deze gebruiken'))));
      teken(); document.body.append(achter);
    });
  }
  // Fotoveld voor databestanden: toont de huidige foto en vervangt hem. bijNieuw(formaten) zet de paden in het record.
  function fotoVeld(label, url, { verhouding, breedtes, staand, hint, bijNieuw, magLeeg, bijLeeg }) {
    const beeld = url ? h('img', { src: url, alt: '' }) : h('div', { class: 'geen' }, 'Geen foto');
    const vak = h('div', { class: 'foto-veld' + (staand ? ' staand' : '') }, beeld,
      h('div', { class: 'knoppen' },
        h('button', { class: 'knop zacht klein', type: 'button', onclick: async () => {
          try {
            const keuze = await kiesFoto({ verhouding, minBreedte: Math.max(...breedtes) });
            if (!keuze) return;
            const formaten = await maakFormaten(keuze.img, { verhouding, breedtes, positie: keuze.positie });
            bijNieuw(formaten);
            const nieuw = h('img', { src: formaten[0].url, alt: '' });
            vak.firstChild.replaceWith(nieuw);
            vak.dispatchEvent(new Event('input', { bubbles: true }));
          } catch (e) { toast(e.message, 'fout'); }
        } }, ic('foto'), url ? 'Andere foto kiezen' : 'Foto kiezen'),
        magLeeg && url ? h('button', { class: 'knop gevaar klein', type: 'button', onclick: () => { bijLeeg(); vak.firstChild.replaceWith(h('div', { class: 'geen' }, 'Geen foto')); vak.dispatchEvent(new Event('input', { bubbles: true })); } }, 'Foto weghalen') : null,
        hint ? h('small', { class: 'hint' }, hint) : null));
    return h('div', { class: 'veld' }, h('span', {}, label), vak);
  }
  // Zet nieuwe fotoformaten klaar voor de volgende keer opslaan; geeft het basispad terug.
  function zetKlaar(ctx, basis, formaten, metBreedte = true) {
    S.voorbeelden = S.voorbeelden || new Map();
    for (const f of formaten) {
      const pad = `${basis}${metBreedte ? '-' + f.breedte : ''}.${f.ext}`;
      ctx.uploads.set(pad, f.base64); S.voorbeelden.set(pad, f.url);
    }
    return basis;
  }

  /* ================= opslaan-balk ================= */
  function zetOpslaanbalk(acties) {
    S.vuil = !!acties;
    const hoofd = document.querySelector('.inhoud');
    if (S.balk) { S.balk.remove(); S.balk = null; }
    if (!acties || !hoofd) return;
    const opslaan = h('button', { class: 'knop', type: 'button' }, ic('check'), 'Opslaan en publiceren');
    opslaan.addEventListener('click', () => bezig(opslaan, async () => {
      try { await acties.opslaan(); } catch (e) { toast(e.message, 'fout'); }
    }));
    S.balk = h('div', { class: 'opslaanbalk', role: 'region', 'aria-label': 'Opslaan' },
      h('p', {}, 'Je hebt wijzigingen die nog niet op de website staan.'),
      h('button', { class: 'knop lijn', type: 'button', onclick: acties.annuleren }, 'Ongedaan maken'), opslaan);
    hoofd.append(S.balk);
  }
  addEventListener('beforeunload', (e) => { if (S.vuil) { e.preventDefault(); e.returnValue = ''; } });

  /* ================= publicatiestatus ================= */
  const STATUSTEKST = { live: 'Website is bijgewerkt', bezig: 'Bezig met publiceren…', wacht: 'Bezig met publiceren…', mislukt: 'Publiceren mislukt' };
  async function volgStatus() {
    clearTimeout(S.statusTimer);
    let st;
    try { st = await api('/api/status'); } catch { S.statusTimer = setTimeout(volgStatus, 20000); return; }
    const pil = document.querySelector('[data-status]');
    if (pil) {
      pil.className = 'status ' + (st.status === 'wacht' ? 'bezig' : st.status);
      pil.textContent = STATUSTEKST[st.status];
      pil.title = st.sinds ? 'Laatst bijgewerkt: ' + wanneer(st.sinds) : '';
    }
    if (st.status === 'bezig' || st.status === 'wacht') { S.statusTimer = setTimeout(volgStatus, 6000); return; }
    if (S.wachtOpLive) {
      S.wachtOpLive = false;
      if (st.status === 'live') { toast('Je wijziging staat nu live op de website.', 'goed'); if (S.opGepubliceerd) S.opGepubliceerd(); }
      else toast('Publiceren is mislukt. Je wijziging is wel bewaard. Laat het je websitebouwer weten.', 'fout');
    }
  }
  function gepubliceerd() {
    toast('Opgeslagen. Over ongeveer een minuut staat het live.', 'goed');
    S.wachtOpLive = true;
    const pil = document.querySelector('[data-status]');
    if (pil) { pil.className = 'status bezig'; pil.textContent = STATUSTEKST.bezig; }
    clearTimeout(S.statusTimer);
    S.statusTimer = setTimeout(volgStatus, 5000);
  }
  async function slaOp(omschrijving, bestanden, basis) {
    const r = await api('/api/opslaan', { omschrijving, bestanden, basis });
    gepubliceerd();
    return r;
  }

  /* ================= inloggen ================= */
  function inlogScherm(inhoud) {
    document.title = 'Beheer | Rhythm Impact';
    const app = document.getElementById('app');
    app.replaceChildren(h('div', { class: 'inlog' }, h('div', {},
      h('img', { src: '../assets/img/logo-rhythm-impact.webp', alt: 'Rhythm Impact', style: 'height:64px;width:auto;display:block;margin:0 auto 1.5rem' }),
      h('div', { class: 'inlog-kaart' }, inhoud))));
    const eerste = app.querySelector('input'); if (eerste) eerste.focus();
  }
  function formulier(velden, knoptekst, verstuur) {
    const meld = h('div');
    const knop = h('button', { class: 'knop', type: 'submit' }, knoptekst);
    const f = h('form', { novalidate: true }, meld, velden, knop);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      meld.replaceChildren();
      bezig(knop, async () => { try { await verstuur(new FormData(f)); } catch (err) { meld.replaceChildren(h('div', { class: 'melding fout', role: 'alert' }, err.message)); } });
    });
    return f;
  }
  const invoer = (label, naam, type, extra = {}) => h('label', { class: 'veld' }, h('span', {}, label), h('input', { name: naam, type, required: true, ...extra }), extra.hint ? h('small', {}, extra.hint) : null);
  function bewaarSessie(r) {
    S.sessie = r.sessie; S.naam = r.naam; S.email = r.email;
    localStorage.setItem('ri-beheer', JSON.stringify({ sessie: r.sessie }));
  }
  function schermInloggen(melding) {
    inlogScherm([
      h('h1', {}, 'Beheer'), h('p', {}, 'Log in om de website van Rhythm Impact aan te passen.'),
      melding ? h('div', { class: 'melding info' }, melding) : null,
      formulier([invoer('E-mailadres', 'email', 'email', { autocomplete: 'username' }), invoer('Wachtwoord', 'wachtwoord', 'password', { autocomplete: 'current-password' })], 'Inloggen', async (fd) => {
        bewaarSessie(await api('/api/inloggen', { email: fd.get('email'), wachtwoord: fd.get('wachtwoord') }));
        location.hash = '#/overzicht'; startApp();
      }),
      h('details', { class: 'inlog-hulp' }, h('summary', {}, 'Wachtwoord vergeten?'),
        h('p', {}, 'Vraag een andere beheerder om je bij Beheerders een nieuwe inloglink te sturen. Lukt dat niet, neem dan contact op met je websitebouwer.')),
    ]);
  }
  async function schermUitnodiging(code) {
    let u;
    try { u = await api('/api/uitnodiging?code=' + encodeURIComponent(code)); } catch (e) { history.replaceState(null, '', location.pathname); return schermInloggen(e.message); }
    inlogScherm([
      h('h1', {}, `Welkom, ${u.naam.split(' ')[0]}`), h('p', {}, `Kies een wachtwoord voor ${u.email}. Daarmee log je voortaan in.`),
      formulier([
        h('input', { type: 'email', name: 'email', value: u.email, autocomplete: 'username', hidden: true }),
        invoer('Nieuw wachtwoord', 'wachtwoord', 'password', { autocomplete: 'new-password', minlength: 10, hint: 'Minstens 10 tekens. Een zin van een paar woorden werkt goed.' }),
        invoer('Herhaal het wachtwoord', 'herhaal', 'password', { autocomplete: 'new-password' }),
      ], 'Wachtwoord opslaan en inloggen', async (fd) => {
        if (fd.get('wachtwoord') !== fd.get('herhaal')) throw new Error('De twee wachtwoorden zijn niet gelijk.');
        bewaarSessie(await api('/api/uitnodiging', { code, wachtwoord: fd.get('wachtwoord') }));
        history.replaceState(null, '', location.pathname + '#/overzicht'); startApp();
      }),
    ]);
  }
  function schermHerstel() {
    inlogScherm([
      h('h1', {}, 'Account instellen'), h('p', {}, 'Met de herstelcode van je websitebouwer maak je een beheeraccount aan of zet je een nieuw wachtwoord.'),
      formulier([
        invoer('Herstelcode', 'code', 'text', { autocomplete: 'off' }), invoer('Je naam', 'naam', 'text', { autocomplete: 'name' }),
        invoer('E-mailadres', 'email', 'email', { autocomplete: 'username' }),
        invoer('Wachtwoord', 'wachtwoord', 'password', { autocomplete: 'new-password', hint: 'Minstens 10 tekens.' }),
      ], 'Account opslaan en inloggen', async (fd) => {
        bewaarSessie(await api('/api/herstel', Object.fromEntries(fd)));
        history.replaceState(null, '', location.pathname + '#/overzicht'); startApp();
      }),
    ]);
  }
  function uitloggen(melding) {
    localStorage.removeItem('ri-beheer'); S.sessie = null; S.vuil = false; clearTimeout(S.statusTimer);
    schermInloggen(melding);
  }

  /* ================= schil en navigatie ================= */
  const NAV = [
    ['Website', [['overzicht', 'Overzicht', 'home'], ['teksten', "Teksten en foto's", 'pen']]],
    ['Vaste onderdelen', [['kalender', 'Kalender', 'kalender'], ['lesdata', 'Lesdata en vakanties', 'klok'], ['tarieven', 'Tarieven', 'euro'], ['examens', 'Examendata', 'diploma'], ['docenten', 'Docenten', 'mensen'], ['studio', "Studiofoto's", 'foto'], ['contact', 'Contactgegevens', 'telefoon'], ['google', 'Vindbaarheid in Google', 'zoek']]],
    ['Account', [['geschiedenis', 'Geschiedenis', 'historie'], ['beheerders', 'Beheerders', 'sleutel'], ['hulp', 'Hulp', 'vraag']]],
  ];
  function startApp() {
    const zij = h('aside', { class: 'zijbalk' },
      h('a', { class: 'zijbalk-logo', href: '#/overzicht' }, h('img', { src: '../assets/img/logo-rhythm-impact.webp', alt: 'Rhythm Impact' }), h('span', {}, 'Beheer')),
      NAV.map(([groep, items]) => [h('h2', {}, groep), h('nav', { 'aria-label': groep }, items.map(([id, t, i]) => h('a', { href: '#/' + id, 'data-nav': id }, ic(i), t)))]),
      h('div', { class: 'zijbalk-voet' }, 'Ingelogd als', h('b', {}, S.naam),
        h('button', { type: 'button', onclick: async () => { if (S.vuil && !(await bevestig({ titel: 'Toch uitloggen?', tekst: 'Je wijzigingen zijn nog niet opgeslagen.', ja: 'Uitloggen', gevaar: true }))) return; S.vuil = false; uitloggen('Je bent uitgelogd.'); } }, ic('uit'), 'Uitloggen')));
    const menuknop = h('button', { class: 'icoonknop menuknop', type: 'button', 'aria-label': 'Menu', onclick: () => zij.classList.toggle('open') }, ic('menu'));
    zij.addEventListener('click', (e) => { if (e.target.closest('a')) zij.classList.remove('open'); });
    const hoofd = h('div', { class: 'hoofd' },
      h('header', { class: 'bovenbalk' }, menuknop, h('span', { class: 'ruimte' }),
        h('span', { class: 'status', 'data-status': true }, 'Status ophalen…'),
        h('a', { class: 'knop lijn klein', href: '../', target: '_blank', rel: 'noopener' }, ic('extern'), 'Website')),
      h('main', { class: 'inhoud', id: 'inhoud', tabindex: '-1' }));
    document.getElementById('app').replaceChildren(h('div', { class: 'schil' }, zij, hoofd));
    S.huidig = null;
    route();
    volgStatus();
  }
  let terugzetten = false;
  async function route() {
    if (!S.sessie || !document.querySelector('.schil')) return;
    if (terugzetten) { terugzetten = false; return; }
    const doel = location.hash || '#/overzicht';
    if (S.vuil && S.huidig && doel !== S.huidig) {
      terugzetten = true; location.hash = S.huidig;
      if (!(await bevestig({ titel: 'Wijzigingen niet opgeslagen', tekst: 'Je hebt wijzigingen die nog niet zijn opgeslagen. Wil je ze weggooien?', ja: 'Weggooien', nee: 'Terug', gevaar: true }))) return;
      S.vuil = false; location.hash = doel; return;
    }
    S.huidig = doel;
    const [sectie, ...rest] = doel.replace(/^#\/?/, '').split('/');
    const def = SECTIES[sectie] ? sectie : 'overzicht';
    document.querySelectorAll('[data-nav]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.nav === def));
    const main = document.querySelector('.inhoud');
    main.className = 'inhoud' + (def === 'teksten' ? ' breed' : '');
    main.replaceChildren();
    S.balk = null; S.vuil = false; S.opGepubliceerd = null;
    const titel = NAV.flatMap((g) => g[1]).find((x) => x[0] === def)[1];
    document.title = `${titel} | Beheer Rhythm Impact`;
    try { await SECTIES[def](main, rest); } catch (e) { if (e.status !== 401) main.append(h('div', { class: 'melding fout' }, e.message, ' ', h('a', { href: '#', onclick: (ev) => { ev.preventDefault(); S.huidig = null; route(); } }, 'Opnieuw proberen'))); }
    main.focus({ preventScroll: true }); scrollTo(0, 0);
  }
  addEventListener('hashchange', () => {
    const hs = location.hash;
    if (hs.startsWith('#uitnodiging=')) return schermUitnodiging(hs.slice(13));
    if (hs === '#herstel') return schermHerstel();
    route();
  });
  const paginaKop = (titel, uitleg, ...extra) => h('div', { class: 'paginatitel' }, h('h1', {}, titel), uitleg ? h('p', {}, uitleg) : null, extra);

  /* ================= generieke sectie voor een databestand ================= */
  async function dataSectie(main, { bestand, titel, uitleg, bouw, valideer, omschrijving, voorOpslaan }) {
    main.append(paginaKop(titel, uitleg));
    const vak = h('div'); main.append(vak, h('p', { class: 'laden' }, 'Gegevens ophalen…'));
    const pad = `_bouw/data/${bestand}.json`;
    let { sha, tekst } = await api('/api/bestand?pad=' + encodeURIComponent(pad));
    main.querySelector('.laden').remove();
    let origineel = tekst;
    const ctx = { werk: JSON.parse(tekst), uploads: new Map(), open: new WeakSet(), teken, controleer };
    const serieel = () => JSON.stringify(ctx.werk, null, 2) + '\n';
    function controleer() {
      const vuil = serieel() !== origineel || ctx.uploads.size > 0;
      if (vuil !== S.vuil || (vuil && !S.balk)) zetOpslaanbalk(vuil ? { opslaan, annuleren } : null);
    }
    function teken() { vak.replaceChildren(bouw(ctx.werk, ctx)); controleer(); }
    async function opslaan() {
      if (voorOpslaan) voorOpslaan(ctx.werk);
      const fout = valideer && valideer(ctx.werk);
      if (fout) { teken(); throw new Error(fout); }
      const nieuw = serieel();
      const r = await slaOp(omschrijving ? omschrijving(JSON.parse(origineel), ctx.werk) : `${titel} aangepast`,
        [{ pad, tekst: nieuw }, ...[...ctx.uploads].map(([p, b]) => ({ pad: p, base64: b }))], { [pad]: sha });
      sha = r.shas[pad]; origineel = nieuw; ctx.uploads.clear();
      zetOpslaanbalk(null); teken();
    }
    function annuleren() { ctx.werk = JSON.parse(origineel); ctx.uploads.clear(); ctx.open = new WeakSet(); zetOpslaanbalk(null); teken(); }
    vak.addEventListener('input', controleer);
    vak.addEventListener('change', controleer);
    teken();
  }

  // Lijst van uitklapbare kaarten met toevoegen, verplaatsen en verwijderen.
  function kaartLijst(ctx, items, { kop, velden, nieuw, nieuwTekst, leegTekst, verplaatsen = true, verwijderTekst, weergave }) {
    const lijst = h('div', { class: 'lijst' });
    const volgorde = weergave ? weergave(items) : items;
    if (!volgorde.length) lijst.append(h('p', { class: 'leeg' }, leegTekst || 'Nog niets toegevoegd.'));
    for (const item of volgorde) {
      if (item && item.__scheiding) { lijst.append(item.el); continue; }
      const i = items.indexOf(item);
      const open = ctx.open.has(item);
      const kopVak = h('div', { class: 'item-titel' });
      const zetKop = () => { const k = kop(item); kopVak.replaceChildren(...[h('b', {}, k.titel || '(nog zonder naam)', k.label ? h('span', { class: 'label' + (k.labelKlasse ? ' ' + k.labelKlasse : '') }, k.label) : null), k.sub ? h('span', {}, k.sub) : null].filter(Boolean)); };
      zetKop();
      const k0 = kop(item);
      const acties = h('div', { class: 'item-acties' },
        verplaatsen ? h('button', { class: 'icoonknop', type: 'button', 'aria-label': 'Omhoog', disabled: i === 0, onclick: (e) => { e.stopPropagation(); items.splice(i - 1, 0, items.splice(i, 1)[0]); ctx.teken(); } }, ic('op')) : null,
        verplaatsen ? h('button', { class: 'icoonknop', type: 'button', 'aria-label': 'Omlaag', disabled: i === items.length - 1, onclick: (e) => { e.stopPropagation(); items.splice(i + 1, 0, items.splice(i, 1)[0]); ctx.teken(); } }, ic('neer')) : null,
        verwijderTekst ? h('button', { class: 'icoonknop', type: 'button', 'aria-label': 'Verwijderen', onclick: async (e) => {
          e.stopPropagation();
          if (await bevestig({ titel: verwijderTekst, tekst: `“${kop(item).titel || 'Dit item'}” verdwijnt van de website zodra je opslaat.`, ja: 'Verwijderen', gevaar: true })) { items.splice(items.indexOf(item), 1); ctx.teken(); }
        } }, ic('weg')) : null,
        h('span', { class: 'icoonknop', 'aria-hidden': 'true' }, ic(open ? 'dicht' : 'open')));
      const el = h('div', { class: 'item' + (open ? ' open' : '') + (k0.klasse ? ' ' + k0.klasse : '') },
        h('div', { class: 'item-kop', role: 'button', tabindex: 0, 'aria-expanded': String(open), onclick: () => { open ? ctx.open.delete(item) : ctx.open.add(item); ctx.teken(); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } } },
          k0.beeld !== undefined ? (k0.beeld ? h('img', { src: k0.beeld, alt: '' }) : h('span', { class: 'icoonknop' }, ic('foto'))) : null, kopVak, acties),
        open ? h('div', { class: 'item-body' }, velden(item, zetKop)) : null);
      lijst.append(el);
    }
    return h('div', {},
      nieuw ? h('div', { class: 'lijst-kop' }, h('span'), h('button', { class: 'knop', type: 'button', onclick: () => { const n = nieuw(); items.unshift(n); ctx.open.add(n); ctx.teken(); } }, ic('plus'), nieuwTekst)) : null,
      lijst);
  }

  // Eenvoudige tabel met rijen (tarieven, lesdata).
  function rijenTabel(ctx, rijen, kolommen, { nieuw, nieuwTekst }) {
    const tbody = h('tbody');
    rijen.forEach((r, i) => {
      tbody.append(h('tr', {},
        kolommen.map((k) => {
          const inp = h('input', { type: 'text', placeholder: k.placeholder, inputmode: k.inputmode, 'aria-label': k.label, value: r[k.sleutel] || '' });
          inp.addEventListener('input', () => { r[k.sleutel] = k.euro ? inp.value.replace(/[€\s]/g, '') : inp.value; });
          return h('td', { 'data-kop': k.label, class: k.klasse }, k.euro ? h('div', { class: 'euro' }, inp) : inp);
        }),
        h('td', { class: 'acties' },
          h('button', { class: 'icoonknop', type: 'button', 'aria-label': 'Omhoog', disabled: i === 0, onclick: () => { rijen.splice(i - 1, 0, rijen.splice(i, 1)[0]); ctx.teken(); } }, ic('op')),
          h('button', { class: 'icoonknop', type: 'button', 'aria-label': 'Omlaag', disabled: i === rijen.length - 1, onclick: () => { rijen.splice(i + 1, 0, rijen.splice(i, 1)[0]); ctx.teken(); } }, ic('neer')),
          h('button', { class: 'icoonknop', type: 'button', 'aria-label': 'Regel verwijderen', onclick: () => { rijen.splice(i, 1); ctx.teken(); } }, ic('weg')))));
    });
    return h('div', { class: 'kaart' },
      h('table', { class: 'tabel' }, h('thead', {}, h('tr', {}, kolommen.map((k) => h('th', { class: k.klasse }, k.label)), h('th'))), tbody),
      h('button', { class: 'knop zacht klein', type: 'button', style: 'margin-top:.75rem', onclick: () => { rijen.push(nieuw()); ctx.teken(); } }, ic('plus'), nieuwTekst));
  }

  /* ================= secties ================= */
  const PAGINAS = [['index.html', 'Home'], ['lesaanbod.html', 'Lesaanbod'], ['workshops.html', 'Workshops'], ['bandcoaching.html', 'Bandcoaching'], ['samenwerking.html', 'Samenwerking'], ['kalender.html', 'Kalender'], ['proefles.html', 'Proefles'], ['contact.html', 'Contact'], ['examens.html', 'Examens'], ['lesvoorwaarden.html', 'Lesvoorwaarden'], ['privacy.html', 'Privacy']];
  const paginaNaam = (b) => (PAGINAS.find((p) => p[0] === b) || [b, b])[1];
  const BEHEER = { kalender: ['kalender', 'Kalender'], lesdata: ['lesdata', 'Lesdata en vakanties'], tarieven: ['tarieven', 'Tarieven'], examens: ['examens', 'Examendata'], docenten: ['docenten', 'Docenten'], studiofotos: ['studio', "Studiofoto's"], instellingen: ['contact', 'Contactgegevens'] };

  const SECTIES = {
    async overzicht(main) {
      const voornaam = S.naam.split(' ')[0];
      main.append(
        h('div', { class: 'welkom' }, h('div', {}, h('h1', {}, `Hoi ${voornaam}`), h('p', { style: 'color:var(--dim);margin-top:.4rem' }, 'Wat wil je vandaag aanpassen?'))),
        h('div', { class: 'tegels' },
          [['#/teksten', 'pen', "Teksten en foto's", 'Klik op de website op een tekst of foto en pas hem aan.'],
            ['#/kalender/nieuw', 'kalender', 'Evenement toevoegen', 'Zet een optreden, workshop of pubquiz op de kalender.'],
            ['#/lesdata', 'klok', 'Lesdata en vakanties', 'Start van het seizoen, vakanties en vrije dagen.'],
            ['#/tarieven', 'euro', 'Tarieven', 'Prijzen per maand in de tarieventabel.'],
            ['#/examens', 'diploma', 'Examendata', 'Theorie- en praktijkexamens.'],
            ['#/docenten', 'mensen', 'Docenten', 'Namen, foto’s en telefoonnummers van het team.'],
          ].map(([href, i, t, u]) => h('a', { class: 'tegel', href }, ic(i), h('b', {}, t), h('span', {}, u)))));
      const recent = h('div', { class: 'kaart' }, h('h2', {}, 'Laatste wijzigingen'), h('p', { class: 'laden' }, 'Ophalen…'));
      main.append(recent, h('div', { class: 'kaart' }, h('h2', {}, 'Goed om te weten'),
        h('p', {}, 'Een wijziging staat binnen ongeveer een minuut live. Iets niet goed gegaan? Bij ', h('a', { href: '#/geschiedenis' }, 'Geschiedenis'), ' zet je een wijziging met één klik terug. Nieuwe pagina’s, secties of een andere opmaak regelt je websitebouwer.')));
      try {
        const { wijzigingen } = await api('/api/geschiedenis');
        const lijst = wijzigingen.slice(0, 5);
        recent.lastChild.replaceWith(h('ul', { class: 'historie' }, lijst.map((w) => h('li', {}, h('span', { class: 'wanneer' }, wanneer(w.datum)), h('span', { class: 'wat' }, w.titel, h('span', {}, w.door ? 'door ' + w.door : 'door de websitebouwer'))))),
          h('a', { href: '#/geschiedenis' }, 'Alle wijzigingen bekijken'));
      } catch (e) { recent.lastChild.replaceWith(h('p', { class: 'hint' }, e.message)); }
    },

    async teksten(main, [gekozen]) {
      let pagina = PAGINAS.some((p) => p[0] === gekozen) ? gekozen : 'index.html';
      let telefoon = false;
      const iframe = h('iframe', { title: 'Voorbeeld van de website' });
      const voorbeeld = h('div', { class: 'voorbeeld' }, iframe);
      const keuze = h('div', { class: 'paginakeuze', role: 'group', 'aria-label': 'Kies een pagina' });
      const weergave = h('div', { class: 'weergave', role: 'group', 'aria-label': 'Weergave' });
      const laad = () => {
        keuze.replaceChildren(...PAGINAS.map(([b, n]) => h('button', { type: 'button', 'aria-pressed': String(b === pagina), onclick: () => { history.replaceState(null, '', '#/teksten/' + b); S.huidig = location.hash; pagina = b; laad(); } }, n)));
        weergave.replaceChildren(
          h('button', { type: 'button', 'aria-pressed': String(!telefoon), onclick: () => { telefoon = false; voorbeeld.classList.remove('telefoon'); laadWeergave(); } }, ic('computer'), 'Computer'),
          h('button', { type: 'button', 'aria-pressed': String(telefoon), onclick: () => { telefoon = true; voorbeeld.classList.add('telefoon'); laadWeergave(); } }, ic('mobiel'), 'Telefoon'));
        iframe.src = '../' + pagina + '?beheer=' + stempel();
      };
      const laadWeergave = () => { weergave.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === (telefoon ? 1 : 0)))); };
      iframe.addEventListener('load', () => koppelVoorbeeld(iframe, () => pagina));
      S.opGepubliceerd = () => { const y = iframe.contentWindow && iframe.contentWindow.scrollY; iframe.addEventListener('load', () => iframe.contentWindow.scrollTo(0, y || 0), { once: true }); iframe.src = '../' + pagina + '?beheer=' + stempel(); };
      main.append(
        paginaKop("Teksten en foto's", 'Kies een pagina en klik op de tekst of foto die je wilt aanpassen. Wat je kunt aanpassen, krijgt een roze stippellijn als je eroverheen gaat.'),
        keuze,
        h('div', { class: 'editor-balk' }, h('p', {}, 'Oranje stippellijn: dat pas je aan via het menu links (bijvoorbeeld de kalender of de tarieven).'), weergave),
        voorbeeld);
      laad();
    },

    async kalender(main, [actie]) {
      const vandaag = vandaagIso();
      await dataSectie(main, {
        bestand: 'evenementen', titel: 'Kalender',
        uitleg: 'Evenementen verschijnen op de kalenderpagina en in de aftelklok bovenaan de site. Afgelopen evenementen gaan vanzelf naar onderen.',
        bouw: (lijst, ctx) => kaartLijst(ctx, lijst, {
          nieuwTekst: 'Nieuw evenement', verwijderTekst: 'Evenement verwijderen?', verplaatsen: false, leegTekst: 'Er staan nog geen evenementen op de kalender.',
          nieuw: () => ({ id: '', titel: '', datum: '', begin: '', eind: '', plek: '', tekst: '', poster: '', knopTekst: '', knopLink: '' }),
          weergave: (items) => {
            const nieuwe = items.filter((e) => !e.datum), komend = items.filter((e) => e.datum && e.datum >= vandaag).sort((a, b) => (a.datum + a.begin).localeCompare(b.datum + b.begin));
            const geweest = items.filter((e) => e.datum && e.datum < vandaag).sort((a, b) => b.datum.localeCompare(a.datum));
            return [...nieuwe, ...komend, ...(geweest.length ? [{ __scheiding: true, el: h('h2', { style: 'margin:1.5rem 0 .25rem' }, 'Geweest') }] : []), ...geweest];
          },
          kop: (e) => ({ titel: e.titel, sub: [datumMooi(e.datum, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), e.begin ? e.begin.replace(':', '.') + ' uur' : '', e.plek].filter(Boolean).join(' · '), beeld: e.poster ? beeldUrl(e.poster) : '', klasse: e.datum && e.datum < vandaag ? 'geweest' : '', label: !e.id ? 'Nieuw' : e.datum && e.datum < vandaag ? 'Geweest' : '', labelKlasse: !e.id ? 'nieuw' : '' }),
          velden: (e, zetKop) => [
            veld('Naam van het evenement', e, 'titel', { verplicht: true, placeholder: 'Bijvoorbeeld: Rock Sunday', opWijzig: zetKop }),
            h('div', { class: 'rij' }, veld('Datum', e, 'datum', { type: 'date', verplicht: true, opWijzig: zetKop }), veld('Begintijd', e, 'begin', { type: 'time', opWijzig: zetKop }), veld('Eindtijd', e, 'eind', { type: 'time', hint: 'Mag leeg blijven.' })),
            veld('Waar?', e, 'plek', { verplicht: true, placeholder: 'Bijvoorbeeld: Café FF Ted, Berlicum', opWijzig: zetKop }),
            veld('Korte omschrijving', e, 'tekst', { rijen: 3, max: 220, hint: 'Eén of twee zinnen: wat kun je verwachten?' }),
            fotoVeld('Flyer of foto', e.poster ? beeldUrl(e.poster) : '', { staand: true, breedtes: [724], hint: 'Een staande flyer werkt het best. Zonder foto tonen we een grote datum.', magLeeg: true,
              bijLeeg: () => { e.poster = ''; delete e.posterBreed; delete e.posterHoog; zetKop(); },
              bijNieuw: (f) => { const basis = `assets/img/upload/poster-${slug(e.titel || 'evenement')}-${stempel()}`; zetKlaar(ctx, basis, f, false); e.poster = `${basis}.${f[0].ext}`; e.posterBreed = f[0].breedte; e.posterHoog = f[0].hoogte; zetKop(); } }),
            h('details', { open: !!e.knopTekst || undefined }, h('summary', { style: 'cursor:pointer;font-weight:600;margin-bottom:.8rem' }, 'Knop toevoegen (optioneel)'),
              h('p', { class: 'hint', style: 'margin-bottom:.8rem' }, 'Bijvoorbeeld een knop naar een aanmeldformulier of kaartverkoop.'),
              h('div', { class: 'rij' }, veld('Tekst op de knop', e, 'knopTekst', { placeholder: 'Bijvoorbeeld: Meld je aan' }), veld('Link', e, 'knopLink', { placeholder: 'https://…' }))),
          ],
        }),
        voorOpslaan: (lijst) => {
          const ids = new Set(lijst.map((e) => e.id).filter(Boolean));
          for (const e of lijst) {
            for (const k of ['titel', 'plek', 'tekst', 'knopTekst', 'knopLink']) e[k] = String(e[k] || '').trim();
            if (e.knopLink && /^www\./i.test(e.knopLink)) e.knopLink = 'https://' + e.knopLink;
            if (!e.id && e.titel && e.datum) { let id = slug(e.titel) + '-' + e.datum.slice(0, 7); while (ids.has(id)) id += '-2'; e.id = id; ids.add(id); }
          }
          lijst.sort((a, b) => (a.datum + a.begin).localeCompare(b.datum + b.begin));
        },
        valideer: (lijst) => {
          for (const e of lijst) {
            if (!e.titel || !e.datum || !e.plek) return `Vul bij “${e.titel || 'het nieuwe evenement'}” de naam, de datum en de plek in.`;
            if (e.knopTekst && !e.knopLink) return `Vul bij “${e.titel}” ook de link van de knop in, of maak de knoptekst leeg.`;
            if (e.knopLink && !/^(https?:\/\/|mailto:|tel:|[a-z0-9-]+\.html)/i.test(e.knopLink)) return `De link bij “${e.titel}” klopt niet. Begin met https://`;
          }
          return null;
        },
        omschrijving: (oud, nieuw) => {
          const oudeIds = new Set(oud.map((e) => e.id));
          const erbij = nieuw.filter((e) => !oudeIds.has(e.id));
          if (erbij.length === 1) return `Evenement toegevoegd: ${erbij[0].titel}`;
          if (nieuw.length < oud.length) return 'Evenement verwijderd van de kalender';
          return 'Kalender aangepast';
        },
      });
      if (actie === 'nieuw') { const knop = [...main.querySelectorAll('.lijst-kop .knop')][0]; if (knop) knop.click(); history.replaceState(null, '', '#/kalender'); S.huidig = '#/kalender'; }
    },

    async lesdata(main) {
      await dataSectie(main, {
        bestand: 'lesdata', titel: 'Lesdata en vakanties',
        uitleg: 'Dit lijstje staat op de kalenderpagina. Schrijf de datum zoals hij op de site moet staan, bijvoorbeeld “19 t/m 25 okt”.',
        bouw: (rijen, ctx) => rijenTabel(ctx, rijen, [
          { sleutel: 'wanneer', label: 'Wanneer', placeholder: '19 t/m 25 okt', klasse: 'smal' },
          { sleutel: 'wat', label: 'Wat', placeholder: 'Herfstvakantie' },
        ], { nieuw: () => ({ wanneer: '', wat: '' }), nieuwTekst: 'Regel toevoegen' }),
        voorOpslaan: (rijen) => { for (let i = rijen.length - 1; i >= 0; i--) if (!rijen[i].wanneer.trim() && !rijen[i].wat.trim()) rijen.splice(i, 1); },
        valideer: (rijen) => rijen.some((r) => !r.wanneer.trim() || !r.wat.trim()) ? 'Vul bij elke regel zowel “wanneer” als “wat” in.' : null,
        omschrijving: () => 'Lesdata en vakanties aangepast',
      });
    },

    async tarieven(main) {
      await dataSectie(main, {
        bestand: 'tarieven', titel: 'Tarieven',
        uitleg: 'De tarieventabel op de pagina Lesaanbod. Prijzen zijn per maand. Gebruik een komma voor centen, bijvoorbeeld 27,50.',
        bouw: (T, ctx) => h('div', {},
          rijenTabel(ctx, T.rijen, [
            { sleutel: 'les', label: 'Les', placeholder: 'Drumles' },
            { sleutel: 'toelichting', label: 'Toelichting', placeholder: '1x per week' },
            { sleutel: 'duur', label: 'Lesduur', placeholder: '30 min', klasse: 'smal' },
            { sleutel: 'jong', label: T.kopJong.replace('&lt;', '<'), euro: true, inputmode: 'decimal', klasse: 'smal' },
            { sleutel: 'oud', label: T.kopOud.replace('&gt;', '>'), euro: true, inputmode: 'decimal', klasse: 'smal' },
          ], { nieuw: () => ({ les: '', toelichting: '', duur: '30 min', jong: '', oud: '' }), nieuwTekst: 'Lessoort toevoegen' }),
          h('div', { class: 'melding info' }, 'De prijzen van losse lessen en examens staan in de tekst van de pagina. Die pas je aan via ', h('a', { href: '#/teksten/lesaanbod.html' }, "Teksten en foto's"), '.'),
          h('details', { class: 'kaart' }, h('summary', { style: 'cursor:pointer;font-weight:600' }, 'Kopjes van de tabel'),
            h('div', { class: 'rij', style: 'margin-top:1rem' }, veld('Eerste kolom', T, 'kopLes'), veld('Prijskolom 1', T, 'kopJong'), veld('Prijskolom 2', T, 'kopOud'), veld('Achter de prijs', T, 'perMaand')))),
        voorOpslaan: (T) => { T.rijen = T.rijen.filter((r) => r.les.trim() || r.jong || r.oud); for (const r of T.rijen) { r.jong = r.jong.replace('.', ','); r.oud = r.oud.replace('.', ','); } },
        valideer: (T) => {
          for (const r of T.rijen) {
            if (!r.les.trim()) return 'Elke regel heeft een naam van de les nodig.';
            for (const p of [r.jong, r.oud]) if (!/^\d{1,4}(,\d{1,2})?(,-)?$/.test(p)) return `Controleer de prijzen bij “${r.les}”: alleen cijfers, eventueel met komma (bijvoorbeeld 68 of 27,50).`;
          }
          return null;
        },
        omschrijving: () => 'Tarieven aangepast',
      });
    },

    async examens(main) {
      const vandaag = vandaagIso();
      await dataSectie(main, {
        bestand: 'examens', titel: 'Examendata',
        uitleg: 'De data op de pagina Examens. Op de site worden ze vanzelf op volgorde gezet; voorbije data worden grijs en de eerstvolgende krijgt een label.',
        bouw: (E, ctx) => h('div', { class: 'datumlijst' }, [['theorie', 'Theorie-examens'], ['praktijk', 'Praktijkexamens']].map(([k, t]) => h('div', { class: 'kaart' }, h('h2', {}, t),
          E[k].map((d, i) => {
            const inp = h('input', { type: 'date', value: d, 'aria-label': `${t}, datum ${i + 1}` });
            inp.addEventListener('input', () => { E[k][i] = inp.value; });
            return h('div', { class: 'datumrij' + (d && d < vandaag ? ' geweest' : '') }, inp, h('button', { class: 'icoonknop', type: 'button', 'aria-label': 'Datum verwijderen', onclick: () => { E[k].splice(i, 1); ctx.teken(); } }, ic('weg')));
          }),
          h('button', { class: 'knop zacht klein', type: 'button', onclick: () => { E[k].push(''); ctx.teken(); } }, ic('plus'), 'Datum toevoegen')))),
        voorOpslaan: (E) => { for (const k of ['theorie', 'praktijk']) E[k] = E[k].filter(Boolean).sort(); },
        omschrijving: () => 'Examendata aangepast',
      });
    },

    async docenten(main) {
      await dataSectie(main, {
        bestand: 'docenten', titel: 'Docenten',
        uitleg: 'Het team op de contactpagina. De volgorde hier is ook de volgorde op de site.',
        bouw: (lijst, ctx) => kaartLijst(ctx, lijst, {
          nieuwTekst: 'Docent toevoegen', verwijderTekst: 'Docent verwijderen?',
          nieuw: () => ({ naam: '', rol: '', label: '', foto: '', telefoon: '', email: '' }),
          kop: (d) => ({ titel: d.naam, sub: d.rol, beeld: d.foto ? beeldUrl(`${d.foto}-320.${d.fotoExt || 'webp'}`) : '' }),
          velden: (d, zetKop) => [
            veld('Naam', d, 'naam', { verplicht: true, opWijzig: zetKop }),
            veld('Wat geeft hij of zij?', d, 'rol', { verplicht: true, placeholder: 'Bijvoorbeeld: Drums en slagwerk', opWijzig: zetKop }),
            veld('Extra label (optioneel)', d, 'label', { placeholder: 'Bijvoorbeeld: Medeoprichter', hint: 'Verschijnt als klein label op de foto.' }),
            h('div', { class: 'rij' }, veld('Telefoon', d, 'telefoon', { type: 'tel', placeholder: '06-12345678' }), veld('E-mail (optioneel)', d, 'email', { type: 'email' })),
            fotoVeld('Foto', d.foto ? beeldUrl(`${d.foto}-640.${d.fotoExt || 'webp'}`) : '', { verhouding: 1, breedtes: [640, 320], hint: 'Wordt vierkant gemaakt. Een portret met wat ruimte rond het hoofd werkt het best.',
              bijNieuw: (f) => { d.foto = zetKlaar(ctx, `assets/img/upload/team-${slug(d.naam || 'docent')}-${stempel()}`, f); if (f[0].ext === 'webp') delete d.fotoExt; else d.fotoExt = f[0].ext; zetKop(); } }),
          ],
        }),
        voorOpslaan: (lijst) => { for (const d of lijst) for (const k of ['naam', 'rol', 'label', 'telefoon', 'email']) d[k] = String(d[k] || '').trim(); },
        valideer: (lijst) => {
          for (const d of lijst) {
            if (!d.naam || !d.rol) return 'Vul bij elke docent een naam en wat hij of zij geeft in.';
            if (!d.foto) return `Kies nog een foto voor ${d.naam}.`;
            if (d.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) return `Het e-mailadres van ${d.naam} klopt niet.`;
          }
          return null;
        },
        omschrijving: (oud, nieuw) => nieuw.length > oud.length ? `Docent toegevoegd: ${nieuw.find((d) => !oud.some((o) => o.naam === d.naam))?.naam || ''}` : nieuw.length < oud.length ? 'Docent verwijderd' : 'Docenten aangepast',
      });
    },

    async studio(main) {
      await dataSectie(main, {
        bestand: 'studiofotos', titel: "Studiofoto's",
        uitleg: "De fotogalerij van de studio's op de homepage en de contactpagina. De eerste twee foto's worden groot getoond.",
        bouw: (lijst, ctx) => kaartLijst(ctx, lijst, {
          nieuwTekst: 'Foto toevoegen', verwijderTekst: 'Foto verwijderen?',
          nieuw: () => ({ foto: '', titel: '', alt: '', breed: 1400, hoog: 1050 }),
          kop: (f) => ({ titel: f.titel, sub: f.alt, beeld: f.foto ? beeldUrl(`${f.foto}-800.${f.fotoExt || 'webp'}`) : '' }),
          velden: (f, zetKop) => [
            fotoVeld('Foto', f.foto ? beeldUrl(`${f.foto}-800.${f.fotoExt || 'webp'}`) : '', { breedtes: [800, 1400], hint: 'Liggende foto’s werken het best.',
              bijNieuw: (fs) => { f.foto = zetKlaar(ctx, `assets/img/upload/studio-${stempel()}`, fs); f.breed = fs[1].breedte; f.hoog = fs[1].hoogte; if (fs[0].ext === 'webp') delete f.fotoExt; else f.fotoExt = fs[0].ext; zetKop(); } }),
            veld('Onderschrift', f, 'titel', { verplicht: true, placeholder: 'Bijvoorbeeld: Studio 2', opWijzig: zetKop }),
            veld('Wat is er te zien?', f, 'alt', { rijen: 2, hint: 'Een korte beschrijving voor Google en voor mensen die slecht zien.', opWijzig: zetKop }),
          ],
        }),
        valideer: (lijst) => lijst.some((f) => !f.foto || !String(f.titel).trim()) ? 'Elke foto heeft een foto en een onderschrift nodig.' : null,
        omschrijving: () => "Studiofoto's aangepast",
      });
    },

    async contact(main) {
      await dataSectie(main, {
        bestand: 'instellingen', titel: 'Contactgegevens',
        uitleg: 'Deze gegevens staan bovenaan en onderaan elke pagina, en op plekken in de teksten waar het telefoonnummer of e-mailadres staat.',
        bouw: (I) => h('div', {},
          h('div', { class: 'kaart' }, h('h2', {}, 'Bereikbaarheid'),
            h('div', { class: 'rij' }, veld('Telefoonnummer', I, 'telefoon', { type: 'tel', verplicht: true }), veld('E-mailadres', I, 'email', { type: 'email', verplicht: true })),
            h('div', { class: 'rij' }, veld('Adres', I, 'adres', { verplicht: true }), veld('Postcode', I, 'postcode', { verplicht: true }), veld('Plaats', I, 'plaats', { verplicht: true }))),
          h('div', { class: 'kaart' }, h('h2', {}, 'Korte teksten'),
            veld('Tekst in de balk bovenaan', I, 'topbalk', { max: 50 }),
            veld('Tekst onder het logo in de voet', I, 'footertekst', { rijen: 2, max: 120 })),
          h('div', { class: 'kaart' }, h('h2', {}, 'Social media'), h('p', { class: 'hint', style: 'margin:-.5rem 0 1rem' }, 'Laat een veld leeg om het icoon weg te laten.'),
            veld('Facebook', I, 'facebook', { type: 'url', placeholder: 'https://www.facebook.com/…' }), veld('Instagram', I, 'instagram', { type: 'url', placeholder: 'https://www.instagram.com/…' }), veld('YouTube', I, 'youtube', { type: 'url', placeholder: 'https://www.youtube.com/…' }))),
        voorOpslaan: (I) => { for (const k of Object.keys(I)) I[k] = String(I[k]).trim(); },
        valideer: (I) => {
          if (!I.telefoon || !I.email || !I.adres || !I.postcode || !I.plaats) return 'Vul telefoon, e-mail en adres in.';
          if (I.telefoon.replace(/\D/g, '').length < 10) return 'Controleer het telefoonnummer.';
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(I.email)) return 'Controleer het e-mailadres.';
          for (const k of ['facebook', 'instagram', 'youtube']) if (I[k] && !/^https:\/\//.test(I[k])) return `De link naar ${k} moet beginnen met https://`;
          return null;
        },
        omschrijving: () => 'Contactgegevens aangepast',
      });
    },

    async google(main) {
      await dataSectie(main, {
        bestand: 'paginas', titel: 'Vindbaarheid in Google',
        uitleg: 'Per pagina de titel en korte omschrijving die Google in de zoekresultaten toont. Je hoeft hier zelden iets te veranderen.',
        bouw: (lijst, ctx) => kaartLijst(ctx, lijst, {
          verplaatsen: false,
          kop: (p) => ({ titel: paginaNaam(p.bestand), sub: p.titel }),
          velden: (p, zetKop) => [
            veld('Titel in Google', p, 'titel', { max: 65, verplicht: true, hint: 'Ongeveer 50 tot 60 tekens. Begin met waar de pagina over gaat.', opWijzig: zetKop }),
            veld('Omschrijving in Google', p, 'omschrijving', { rijen: 3, max: 160, verplicht: true, hint: 'Ongeveer 120 tot 155 tekens. Schrijf het als een korte uitnodiging.' }),
          ],
        }),
        valideer: (lijst) => lijst.some((p) => !p.titel.trim() || !p.omschrijving.trim()) ? 'Elke pagina heeft een titel en omschrijving nodig.' : null,
        omschrijving: () => 'Titels en omschrijvingen voor Google aangepast',
      });
    },

    async geschiedenis(main) {
      main.append(paginaKop('Geschiedenis', 'Alle wijzigingen aan de website, de nieuwste bovenaan. Iets niet goed gegaan? Draai een wijziging terug; de vorige versie staat dan binnen een minuut weer live.'));
      const kaart = h('div', { class: 'kaart' }, h('p', { class: 'laden' }, 'Ophalen…')); main.append(kaart);
      const teken = async () => {
        const { wijzigingen } = await api('/api/geschiedenis');
        kaart.replaceChildren(h('ul', { class: 'historie' }, wijzigingen.map((w) => h('li', {},
          h('span', { class: 'wanneer' }, wanneer(w.datum)),
          h('span', { class: 'wat' }, w.titel, h('span', {}, w.door ? 'door ' + w.door : 'door de websitebouwer')),
          w.door && !w.terug ? h('button', { class: 'knop lijn klein', type: 'button', onclick: async (e) => {
            if (!(await bevestig({ titel: 'Deze wijziging terugdraaien?', tekst: `Dit maakt ongedaan: ${w.titel}. Latere wijzigingen op andere plekken blijven gewoon staan.`, ja: 'Terugdraaien' }))) return;
            await bezig(e.target.closest('button'), async () => { try { await api('/api/terugdraaien', { sha: w.sha }); gepubliceerd(); await teken(); } catch (err) { toast(err.message, 'fout'); } });
          } }, ic('terug'), 'Terugdraaien') : null))));
      };
      await teken();
    },

    async beheerders(main) {
      main.append(paginaKop('Beheerders', 'Wie kan de website aanpassen. Nieuwe beheerders krijgen een persoonlijke link waarmee ze zelf een wachtwoord kiezen.'));
      const lijstKaart = h('div', { class: 'kaart' }, h('h2', {}, 'Huidige beheerders'), h('p', { class: 'laden' }, 'Ophalen…'));
      const linkVak = h('div');
      const toonLink = (naam, code, bestaand) => {
        const link = location.origin + location.pathname + '#uitnodiging=' + code;
        const inp = h('input', { type: 'text', readonly: true, value: link, 'aria-label': 'Persoonlijke link' });
        linkVak.replaceChildren(h('div', { class: 'melding info' },
          h('b', {}, bestaand ? `Nieuwe inloglink voor ${naam}` : `Link voor ${naam}`),
          h('p', { style: 'margin-top:.3rem' }, 'Stuur deze link zelf via WhatsApp of mail. Hij werkt 7 dagen en één keer.' + (bestaand ? ' Het oude wachtwoord blijft werken tot de nieuwe link is gebruikt.' : '')),
          h('div', { class: 'linkvak' }, inp, h('button', { class: 'knop klein', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(link); toast('Link gekopieerd.', 'goed'); } catch { inp.select(); } } }, ic('kopie'), 'Kopieer'))));
        linkVak.scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
      const tekenLijst = async () => {
        const { beheerders } = await api('/api/beheerders');
        lijstKaart.replaceChildren(h('h2', {}, 'Huidige beheerders'), h('ul', { class: 'historie' }, beheerders.map((b) => h('li', {},
          h('span', { class: 'wat' }, b.naam, b.email === S.email ? h('span', { class: 'label nieuw' }, 'jij') : null, h('span', {}, b.email)),
          b.email !== S.email ? [
            h('button', { class: 'knop lijn klein', type: 'button', onclick: async (e) => { await bezig(e.target.closest('button'), async () => { try { const r = await api('/api/uitnodigen', { naam: b.naam, email: b.email }); toonLink(b.naam, r.code, true); } catch (err) { toast(err.message, 'fout'); } }); } }, 'Nieuwe inloglink'),
            h('button', { class: 'icoonknop', type: 'button', 'aria-label': `${b.naam} verwijderen`, onclick: async () => { if (!(await bevestig({ titel: `${b.naam} verwijderen?`, tekst: 'Deze persoon kan daarna niet meer inloggen in het beheer.', ja: 'Verwijderen', gevaar: true }))) return; try { await api('/api/verwijderen', { email: b.email }); toast(`${b.naam} is verwijderd.`, 'goed'); tekenLijst(); } catch (err) { toast(err.message, 'fout'); } } }, ic('weg')),
          ] : null))));
      };
      main.append(lijstKaart,
        h('div', { class: 'kaart' }, h('h2', {}, 'Iemand toevoegen'), linkVak,
          formulier([h('div', { class: 'rij' }, invoer('Naam', 'naam', 'text'), invoer('E-mailadres', 'email', 'email'))], 'Maak een persoonlijke link', async (fd) => {
            const r = await api('/api/uitnodigen', { naam: fd.get('naam'), email: fd.get('email') });
            toonLink(fd.get('naam'), r.code, r.bestaand); tekenLijst();
          })),
        h('div', { class: 'kaart' }, h('h2', {}, 'Je eigen wachtwoord wijzigen'),
          formulier([h('input', { type: 'email', name: 'email', value: S.email, autocomplete: 'username', hidden: true }), invoer('Huidig wachtwoord', 'huidig', 'password', { autocomplete: 'current-password' }), invoer('Nieuw wachtwoord', 'nieuw', 'password', { autocomplete: 'new-password', hint: 'Minstens 10 tekens.' })], 'Wachtwoord wijzigen', async (fd) => {
            await api('/api/wachtwoord', { huidig: fd.get('huidig'), nieuw: fd.get('nieuw') });
            toast('Je wachtwoord is gewijzigd.', 'goed'); main.querySelectorAll('input[type=password]').forEach((i) => { i.value = ''; });
          })));
      await tekenLijst();
    },

    async hulp(main) {
      const vraag = (v, ...a) => h('details', {}, h('summary', {}, v), h('div', {}, a.map((t) => h('p', {}, t))));
      main.append(paginaKop('Hulp', 'Antwoorden op de meest gestelde vragen.'), h('div', { class: 'vragen' },
        vraag('Hoe pas ik een tekst of foto aan?', "Ga naar Teksten en foto's, kies de pagina en klik op de tekst of foto. Rechts opent een venster waarin je hem aanpast. Klik op Opslaan en publiceren."),
        vraag('Hoe lang duurt het voordat mijn wijziging zichtbaar is?', 'Meestal binnen een minuut. Rechtsboven zie je de status: “Bezig met publiceren…” wordt “Website is bijgewerkt”. Zie je de oude versie nog? Ververs de pagina in je browser.'),
        vraag('Ik heb iets fout gedaan. Hoe zet ik het terug?', 'Ga naar Geschiedenis en klik bij de wijziging op Terugdraaien. De vorige versie staat dan binnen een minuut weer live.'),
        vraag('Hoe zet ik een evenement op de kalender?', 'Ga naar Kalender en klik op Nieuw evenement. Vul de naam, datum en plek in, voeg eventueel een flyer toe en klik op Opslaan en publiceren. Het evenement verschijnt op de kalender en in de aftelklok.'),
        vraag('Wat voor foto’s kan ik gebruiken?', 'Gewone foto’s van je telefoon of camera (JPG of PNG). Het beheer maakt ze zelf kleiner en passend, zodat de site snel blijft. Gebruik alleen foto’s die je zelf hebt gemaakt of mag gebruiken, en vraag toestemming aan mensen die herkenbaar in beeld zijn (bij kinderen: aan de ouders).'),
        vraag('Wat kan ik niet zelf?', 'Nieuwe pagina’s of secties, het menu, de opmaak en kleuren, formulieren en koppelingen. Daarvoor neem je contact op met je websitebouwer.'),
        vraag('Ik ben mijn wachtwoord vergeten.', 'Vraag een andere beheerder om je bij Beheerders een nieuwe inloglink te sturen. Lukt dat niet, neem dan contact op met je websitebouwer.'),
        vraag('Kunnen twee mensen tegelijk iets aanpassen?', 'Ja. Passen jullie op hetzelfde moment hetzelfde onderdeel aan, dan krijgt de tweede een melding om de pagina te verversen. Zo raakt er niets kwijt.')));
    },
  };

  /* ================= visuele editor in het voorbeeld ================= */
  const VOORBEELDSTIJL = `
    [data-b] { cursor: pointer !important; }
    [data-b]:hover { outline: 2px dashed #f589d0 !important; outline-offset: 3px; }
    img[data-b]:hover { outline: 4px solid #f589d0 !important; outline-offset: -4px; }
    [data-beheer] { cursor: pointer !important; }
    [data-beheer]:hover { outline: 2px dashed #f2a65a !important; outline-offset: 4px; }
    html.js [data-rev], html.js [data-stagger] > *, html.js [data-hero] [data-hero-item] { opacity: 1 !important; translate: none !important; transition: none !important; }
    .actiebalk { display: none !important; }`;
  function koppelVoorbeeld(iframe, huidigePagina) {
    let doc;
    try { doc = iframe.contentDocument; } catch { return; }
    if (!doc || !doc.head) return;
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: VOORBEELDSTIJL }));
    doc.querySelectorAll('[data-rev],[data-stagger]').forEach((e) => e.classList.add('in', 'af'));
    doc.addEventListener('submit', (e) => e.preventDefault(), true);
    doc.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      const zoek = (el) => el && el.closest && el.closest('[data-b],[data-beheer]');
      const doel = zoek(e.target) || doc.elementsFromPoint(e.clientX, e.clientY).map(zoek).find(Boolean);
      if (!doel) { toast('Dit onderdeel pas je niet zelf aan. Vraag het je websitebouwer.'); return; }
      if (doel.dataset.beheer) {
        const [sectie, naam] = BEHEER[doel.dataset.beheer] || [];
        if (sectie) bevestig({ titel: naam, tekst: `Dit onderdeel pas je aan via ${naam} in het menu.`, ja: `Naar ${naam}`, nee: 'Blijf hier' }).then((ja) => { if (ja) location.hash = '#/' + sectie; });
        return;
      }
      bewerkOnderdeel(huidigePagina(), doel).catch((err) => toast(err.message, 'fout'));
    }, true);
  }

  async function laadBron(pagina, vers) {
    if (!vers && S.bronnen[pagina]) return S.bronnen[pagina];
    const r = await api('/api/bestand?pad=' + encodeURIComponent('_bouw/paginas/' + pagina));
    S.bronnen[pagina] = { sha: r.sha, tekst: r.tekst };
    return S.bronnen[pagina];
  }
  // Zoekt het element met data-b="id" in de bron en geeft de posities terug.
  function vindBlok(html, id) {
    const re = new RegExp(`<([a-zA-Z][\\w-]*)\\b(?:[^>"']|"[^"]*"|'[^']*')*?\\sdata-b="${id}"(?:[^>"']|"[^"]*"|'[^']*')*>`);
    const m = re.exec(html);
    if (!m) return null;
    const tag = m[1].toLowerCase(), start = m.index, openEind = start + m[0].length;
    if (tag === 'img' || /\/>$/.test(m[0])) return { tag, start, openEind, sluitStart: openEind, eind: openEind, open: m[0], binnen: '' };
    const tr = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi'); tr.lastIndex = openEind;
    let diepte = 1, t;
    while ((t = tr.exec(html))) {
      if (t[1]) { if (--diepte === 0) return { tag, start, openEind, sluitStart: t.index, eind: t.index + t[0].length, open: m[0], binnen: html.slice(openEind, t.index) }; } else if (!/\/>$/.test(t[0])) diepte++;
    }
    return null;
  }
  const leesAttr = (tag, naam) => { const m = tag.match(new RegExp(`\\s${naam}="([^"]*)"`)); return m ? decodeer(m[1]) : null; };
  const zetAttr = (tag, naam, waarde) => {
    const re = new RegExp(`(\\s${naam}=")[^"]*(")`);
    if (re.test(tag)) return tag.replace(re, (_, a, b) => a + ontsnapAttr(waarde) + b);
    return tag.replace(/\s*\/?>$/, (eind) => ` ${naam}="${ontsnapAttr(waarde)}"${eind}`);
  };
  const LINKVORM = /^(https?:\/\/\S+|mailto:\S+|tel:[+\d\s-]+|#[\w-]+|[a-z0-9-]+\.html(#[\w-]+)?)$/i;

  async function bewerkOnderdeel(pagina, el) {
    const id = el.dataset.b;
    const isFoto = el.tagName === 'IMG';
    const lade = openLade(isFoto ? 'Foto aanpassen' : 'Tekst aanpassen');
    let bron;
    try { bron = await laadBron(pagina, true); } catch (e) { lade.body.replaceChildren(h('div', { class: 'melding fout' }, e.message)); return; }
    const blok = vindBlok(bron.tekst, id);
    if (!blok) { lade.body.replaceChildren(h('div', { class: 'melding fout' }, 'Dit onderdeel is net veranderd. Ververs de pagina en probeer het opnieuw.')); return; }
    const opslaanKnop = h('button', { class: 'knop', type: 'button' }, ic('check'), 'Opslaan en publiceren');
    lade.voet.replaceChildren(h('button', { class: 'knop lijn', type: 'button', onclick: lade.sluit }, 'Annuleren'), opslaanKnop);
    const melding = h('div');

    if (isFoto) {
      const src = leesAttr(blok.open, 'src'), srcset = leesAttr(blok.open, 'srcset');
      const breed = +leesAttr(blok.open, 'width') || el.naturalWidth, hoog = +leesAttr(blok.open, 'height') || el.naturalHeight;
      const bronnen = srcset ? [...srcset.matchAll(/(\S+)\s+(\d+)w/g)].map((m) => ({ url: m[1], w: +m[2] })) : [{ url: src, w: breed }];
      const alt = { tekst: leesAttr(blok.open, 'alt') || '' };
      let gekozen = null;
      const voorproef = h('div', { class: 'voorproef' }, h('img', { src: el.currentSrc || el.src, alt: '' }));
      const kiesKnop = h('button', { class: 'knop zacht', type: 'button', onclick: async () => {
        try {
          const k = await kiesFoto({ verhouding: breed / hoog, minBreedte: Math.max(...bronnen.map((b) => b.w)) });
          if (!k) return;
          gekozen = await maakFormaten(k.img, { verhouding: breed / hoog, breedtes: bronnen.map((b) => b.w), positie: k.positie });
          voorproef.replaceChildren(h('img', { src: gekozen[gekozen.length - 1].url, alt: '' }));
          kiesKnop.lastChild.textContent = 'Toch een andere foto';
        } catch (e) { toast(e.message, 'fout'); }
      } }, ic('foto'), h('span', {}, 'Nieuwe foto kiezen'));
      lade.body.replaceChildren(melding, voorproef, h('div', { class: 'veld' }, kiesKnop, h('small', {}, 'De foto wordt automatisch passend gemaakt en verkleind.')),
        veld('Wat is er te zien?', alt, 'tekst', { rijen: 2, hint: 'Een korte beschrijving voor Google en voor mensen die slecht zien.' }));
      opslaanKnop.addEventListener('click', () => bezig(opslaanKnop, async () => {
        try {
          let open = zetAttr(blok.open, 'alt', alt.tekst.trim());
          const uploads = [];
          if (gekozen) {
            const basis = `assets/img/upload/${pagina.replace('.html', '')}-${id}-${stempel()}`;
            const paden = gekozen.map((f) => `${basis}-${f.breedte}.${f.ext}`);
            gekozen.forEach((f, i) => uploads.push({ pad: paden[i], base64: f.base64 }));
            const huidigeI = Math.max(0, bronnen.findIndex((b) => b.url === src));
            open = zetAttr(open, 'src', paden[huidigeI] || paden[paden.length - 1]);
            if (srcset) open = zetAttr(open, 'srcset', gekozen.map((f, i) => `${paden[i]} ${f.breedte}w`).join(', '));
          }
          if (open === blok.open) { lade.sluit(); return; }
          const nieuw = bron.tekst.slice(0, blok.start) + open + bron.tekst.slice(blok.openEind);
          const pad = '_bouw/paginas/' + pagina;
          const r = await slaOp(`Foto aangepast op ${paginaNaam(pagina)}`, [{ pad, tekst: nieuw }, ...uploads], { [pad]: bron.sha });
          S.bronnen[pagina] = { sha: r.shas[pad], tekst: nieuw };
          el.alt = alt.tekst.trim();
          if (gekozen) { el.removeAttribute('srcset'); el.src = gekozen[gekozen.length - 1].url; }
          lade.sluit();
        } catch (e) { melding.replaceChildren(h('div', { class: 'melding fout', role: 'alert' }, e.message)); }
      }));
      return;
    }

    // tekst: alleen de tekstdelen zijn aan te passen; opmaak en iconen blijven staan
    const delen = blok.binnen.split(/(<[^>]*>|\{\{[^}]*\}\})/);
    const velden = [];
    delen.forEach((d, i) => {
      if (i % 2 === 1) return;
      const tekst = decodeer(d);
      if (!tekst.trim()) return;
      const voor = tekst.match(/^\s*/)[0], na = tekst.match(/\s*$/)[0];
      velden.push({ i, voor, na, waarde: tekst.trim().replace(/\s+/g, ' '), oud: tekst.trim().replace(/\s+/g, ' ') });
    });
    const links = [];
    if (blok.tag === 'a') { const href = leesAttr(blok.open, 'href'); if (href != null && !href.includes('{{')) links.push({ eigen: true, href, oud: href, naam: velden.map((v) => v.waarde).join(' ') }); }
    delen.forEach((d, i) => {
      if (i % 2 === 0 || !/^<a\b/i.test(d)) return;
      const href = leesAttr(d, 'href');
      if (href == null || href.includes('{{')) return;
      let naam = ''; for (let j = i + 1; j < delen.length && !/^<\/a>/i.test(delen[j]); j++) if (j % 2 === 0) naam += decodeer(delen[j]);
      links.push({ i, href, oud: href, naam: naam.trim() });
    });
    if (!velden.length) { lade.body.replaceChildren(h('div', { class: 'melding info' }, 'Hier staat geen tekst die je kunt aanpassen.')); lade.voet.replaceChildren(h('button', { class: 'knop', type: 'button', onclick: lade.sluit }, 'Sluiten')); return; }
    const meer = velden.length > 1;
    lade.body.replaceChildren(...[melding,
      meer ? h('p', { class: 'hint', style: 'margin-bottom:1rem' }, 'Deze tekst bestaat uit een paar delen met elk een eigen opmaak, bijvoorbeeld een gekleurd woord. Pas elk deel apart aan.') : null,
      velden.map((v, n) => veld(meer ? `Deel ${n + 1}` : 'Tekst', v, 'waarde', v.oud.length > 60 ? { rijen: Math.min(10, Math.ceil(v.oud.length / 55) + 1) } : {})),
      links.map((l) => veld(l.eigen ? 'Waar gaat deze knop of link naartoe?' : `Link van “${l.naam || 'link'}”`, l, 'href', { hint: 'Een webadres (https://…), een pagina van de site (bijvoorbeeld proefles.html), mailto: of tel:.' }))].flat().filter(Boolean));
    setTimeout(() => { const eerste = lade.body.querySelector('input,textarea'); if (eerste) { eerste.focus(); } }, 50);

    opslaanKnop.addEventListener('click', () => bezig(opslaanKnop, async () => {
      try {
        for (const v of velden) if (!v.waarde.trim()) throw new Error('Laat geen tekst leeg. Wil je iets weghalen, vraag het je websitebouwer.');
        for (const l of links) {
          l.href = l.href.trim(); if (/^www\./i.test(l.href)) l.href = 'https://' + l.href;
          if (!LINKVORM.test(l.href)) throw new Error(`De link “${l.href}” klopt niet. Begin met https:// of gebruik een pagina zoals proefles.html.`);
        }
        const nieuwDelen = delen.slice();
        for (const v of velden) nieuwDelen[v.i] = ontsnap(v.voor + v.waarde.trim() + v.na);
        let open = blok.open;
        for (const l of links) { if (l.eigen) open = zetAttr(open, 'href', l.href); else nieuwDelen[l.i] = zetAttr(nieuwDelen[l.i], 'href', l.href); }
        const plat = velden.map((v) => v.waarde.trim()).join(' ').replace(/\s+/g, ' ');
        if (leesAttr(open, 'aria-label') != null && blok.tag !== 'a') open = zetAttr(open, 'aria-label', plat);
        const binnen = nieuwDelen.join('');
        if (binnen === blok.binnen && open === blok.open) { lade.sluit(); return; }
        const nieuw = bron.tekst.slice(0, blok.start) + open + binnen + bron.tekst.slice(blok.sluitStart);
        const pad = '_bouw/paginas/' + pagina;
        const kort = plat.length > 50 ? plat.slice(0, 48) + '…' : plat;
        const r = await slaOp(`Tekst aangepast op ${paginaNaam(pagina)}: “${kort}”`, [{ pad, tekst: nieuw }], { [pad]: bron.sha });
        S.bronnen[pagina] = { sha: r.shas[pad], tekst: nieuw };
        // meteen tonen in het voorbeeld
        const doc = el.ownerDocument, w = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.trim() && !n.parentElement.closest('svg') ? 1 : 3) });
        const knopen = []; while (w.nextNode()) knopen.push(w.currentNode);
        if (knopen.length === velden.length) knopen.forEach((n, k) => { const vv = n.nodeValue; n.nodeValue = vv.match(/^\s*/)[0] + velden[k].waarde.trim() + vv.match(/\s*$/)[0]; });
        lade.sluit();
      } catch (e) { melding.replaceChildren(h('div', { class: 'melding fout', role: 'alert' }, e.message)); }
    }));
  }

  /* ================= start ================= */
  async function start() {
    const hs = location.hash;
    if (!API || /WORKERS-SUBDOMEIN/.test(API)) { inlogScherm([h('h1', {}, 'Beheer'), h('div', { class: 'melding let' }, 'Het beheer is nog niet helemaal ingesteld. Neem contact op met je websitebouwer.')]); return; }
    if (hs.startsWith('#uitnodiging=')) return schermUitnodiging(hs.slice(13));
    if (hs === '#herstel') return schermHerstel();
    let bewaard = null;
    try { bewaard = JSON.parse(localStorage.getItem('ri-beheer') || 'null'); } catch { /* leeg */ }
    if (!bewaard || !bewaard.sessie) return schermInloggen();
    S.sessie = bewaard.sessie;
    try {
      const ik = await api('/api/ik');
      S.naam = ik.naam; S.email = ik.email;
    } catch (e) {
      if (e.status === 401) return;
      inlogScherm([h('h1', {}, 'Beheer'), h('div', { class: 'melding fout' }, e.message), h('button', { class: 'knop', type: 'button', onclick: start }, 'Opnieuw proberen')]);
      return;
    }
    startApp();
  }
  start();
})();
