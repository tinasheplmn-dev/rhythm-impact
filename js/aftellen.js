/* Rhythm Impact: countdown naar het eerstvolgende evenement.
   De lijst staat als JSON in de pagina (gegenereerd uit _bouw/bouw.mjs).
   Fail-open: zonder JavaScript staan titel, datum en aantal dagen er al. */
(function () {
  'use strict';
  var nu = function () { return Date.now(); };
  var twee = function (n) { return (n < 10 ? '0' : '') + n; };

  /* kalenderpagina: geweest of komt eraan, telkens opnieuw bepaald */
  document.querySelectorAll('.evenement[data-start]').forEach(function (el) {
    var geweest = new Date(el.getAttribute('data-start')).getTime() < nu();
    el.classList.toggle('geweest', geweest);
    var st = el.querySelector('[data-status]');
    if (st) st.textContent = geweest ? 'Geweest' : 'Komt eraan';
    if (geweest) { var k = el.querySelector('.knop'); if (k) k.remove(); }
  });
  /* afgelopen evenementen achteraan */
  document.querySelectorAll('.evenementen').forEach(function (lijst) {
    lijst.querySelectorAll('.evenement.geweest').forEach(function (el) { lijst.appendChild(el); });
  });

  document.querySelectorAll('[data-aftel]').forEach(function (blok) {
    var bron = blok.querySelector('[data-aftel-lijst]');
    if (!bron) return;
    var lijst;
    try { lijst = JSON.parse(bron.textContent); } catch (e) { return; }
    var e = lijst.filter(function (x) { return new Date(x.start).getTime() > nu(); })[0];
    if (!e) { blok.hidden = true; return; }

    var zet = function (sel, waarde) { var el = blok.querySelector(sel); if (el) el.textContent = waarde; };
    zet('[data-aftel-titel]', e.titel);
    zet('[data-aftel-wanneer]', e.datum + (e.tijd ? ', ' + e.tijd.replace(/-.*$/, '').replace(/ uur$/, '') + ' uur' : ''));
    var knop = blok.querySelector('[data-aftel-knop]');
    if (knop) {
      knop.setAttribute('href', e.href);
      var ic = knop.querySelector('svg');
      knop.textContent = e.knopTekst + ' ';
      if (ic) knop.appendChild(ic);
    }
    var metTijd = !!e.tijd;
    blok.querySelectorAll('[data-aftel-tijd]').forEach(function (s) { s.hidden = !metTijd; });

    var doel = new Date(e.start).getTime();
    var d = blok.querySelector('[data-aftel-d]'), u = blok.querySelector('[data-aftel-u]'),
        m = blok.querySelector('[data-aftel-m]'), s = blok.querySelector('[data-aftel-s]');
    var tik = function () {
      var rest = Math.max(0, doel - nu());
      var sec = Math.floor(rest / 1000);
      if (metTijd) {
        d.textContent = Math.floor(sec / 86400);
        u.textContent = twee(Math.floor(sec % 86400 / 3600));
        m.textContent = twee(Math.floor(sec % 3600 / 60));
        s.textContent = twee(sec % 60);
      } else {
        d.textContent = Math.ceil(rest / 864e5);
      }
    };
    tik();
    setInterval(tik, 1000);
  });
})();
