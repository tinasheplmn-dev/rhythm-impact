/* Rhythm Impact: inschrijven Top2000 PUBquiz.
   Het formulier op de site schrijft rechtstreeks in het bestaande Google-formulier van Rhythm Impact
   (zelfde vragen, zelfde antwoorden), via een verborgen iframe. Zonder JavaScript staat er een link
   naar het Google-formulier zelf. */
(function () {
  'use strict';
  var form = document.querySelector('[data-pubquiz]');
  if (!form) return;
  var ACTIE = 'https://docs.google.com/forms/d/e/1FAIpQLSdZaDA0I3foOilCQ79fgr4o3rPz1VWpM_N9tK6naTkTdX1WKQ/formResponse';
  var ENTRY = {
    naam: 'entry.863250153',
    rol: 'entry.447380919',
    docent: 'entry.934501379',
    voorspelen: 'entry.158550547',
    leeftijd: 'entry.875307875',
    teamOnder16: 'entry.8278711', spelersOnder16: 'entry.840992943',
    teamBoven16: 'entry.2061103912', spelersBoven16: 'entry.393876257',
    teamDeelnemer: 'entry.880679424', spelersDeelnemer: 'entry.118711384'
  };
  var ROL_DRUMMER = 'Ja (inschrijven als drummer)';
  var ONDER16 = 'Jonger dan 16';

  form.hidden = false;
  var fallback = document.querySelector('[data-pubquiz-fallback]');
  if (fallback) fallback.hidden = true;

  var drummerBlok = form.querySelector('[data-drummer]');
  var spelers = form.querySelector('#pq-spelers');
  var spelersHint = form.querySelector('[data-spelers-hint]');
  var bingoNoot = form.querySelector('[data-bingo]');
  var waarde = function (naam) { var el = form.querySelector('[name="' + naam + '"]:checked') || form.querySelector('[name="' + naam + '"]'); return el ? el.value.trim() : ''; };

  var bijwerken = function () {
    var drummer = waarde('rol') === ROL_DRUMMER;
    drummerBlok.hidden = !drummer;
    drummerBlok.querySelectorAll('input, select').forEach(function (el) { el.required = drummer && el.hasAttribute('data-verplicht'); });
    var onder = drummer && waarde('leeftijd') === ONDER16;
    var max = onder ? 6 : 8;
    spelers.max = max;
    spelersHint.textContent = 'Minimaal 4 en maximaal ' + max + ' spelers.';
    bingoNoot.hidden = !onder;
  };
  form.addEventListener('change', bijwerken);
  bijwerken();

  var fout = function (veld, tekst) {
    var v = veld.closest('.veld');
    var m = v && v.querySelector('.veld-fout');
    if (m) { m.textContent = tekst; m.hidden = !tekst; }
    veld.setAttribute('aria-invalid', tekst ? 'true' : 'false');
  };

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var ok = true;
    form.querySelectorAll('input[required], select[required]').forEach(function (el) {
      var leeg = el.type === 'radio' ? !form.querySelector('[name="' + el.name + '"]:checked') : !el.value.trim();
      var tekst = leeg ? 'Dit veld is verplicht.' : '';
      if (!leeg && el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value)) tekst = 'Vul een geldig e-mailadres in.';
      if (!leeg && el.id === 'pq-spelers') {
        var n = parseInt(el.value, 10);
        if (!(n >= 4 && n <= parseInt(el.max, 10))) tekst = 'Kies tussen 4 en ' + el.max + ' spelers.';
      }
      if (el.type !== 'radio') fout(el, tekst);
      if (tekst) ok = false;
    });
    if (!ok) { var eerste = form.querySelector('[aria-invalid="true"]'); if (eerste) eerste.focus(); return; }

    var drummer = waarde('rol') === ROL_DRUMMER;
    var onder = drummer && waarde('leeftijd') === ONDER16;
    var velden = {};
    velden[ENTRY.naam] = waarde('naam');
    velden.emailAddress = waarde('email');
    velden[ENTRY.rol] = waarde('rol');
    var team = waarde('team'), aantal = waarde('spelers');
    if (drummer) {
      velden[ENTRY.docent] = waarde('docent');
      velden[ENTRY.voorspelen] = waarde('voorspelen');
      velden[ENTRY.leeftijd] = waarde('leeftijd');
      velden[onder ? ENTRY.teamOnder16 : ENTRY.teamBoven16] = team;
      velden[onder ? ENTRY.spelersOnder16 : ENTRY.spelersBoven16] = aantal;
      velden.pageHistory = onder ? '0,1,2' : '0,1,3';
    } else {
      velden[ENTRY.teamDeelnemer] = team;
      velden[ENTRY.spelersDeelnemer] = aantal;
      velden.pageHistory = '0,4';
    }

    var naam = 'pq-doel-' + Date.now();
    var iframe = document.createElement('iframe');
    iframe.name = naam; iframe.hidden = true; iframe.title = 'Verzenden';
    document.body.appendChild(iframe);
    var verborgen = document.createElement('form');
    verborgen.method = 'POST'; verborgen.action = ACTIE; verborgen.target = naam; verborgen.hidden = true;
    Object.keys(velden).forEach(function (k) {
      var i = document.createElement('input'); i.type = 'hidden'; i.name = k; i.value = velden[k]; verborgen.appendChild(i);
    });
    document.body.appendChild(verborgen);

    var knop = form.querySelector('button[type="submit"]');
    knop.disabled = true;
    var klaar = false;
    iframe.addEventListener('load', function () {
      if (klaar) return; klaar = true;
      form.hidden = true;
      var bevestiging = document.querySelector('[data-pubquiz-klaar]');
      bevestiging.querySelector('[data-klaar-team]').textContent = team;
      bevestiging.hidden = false;
      bevestiging.focus();
    });
    verborgen.submit();
  });
})();
