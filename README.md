# Rhythm Impact, website

Statische website (6 pagina's) voor Rhythm Impact, drum- en slagwerkschool in Berlicum en Sint-Michielsgestel. Visueel herbouwd in oktober 2026 volgens de website-bouwen-skill; de inhoud van de vorige versie (teksten, tarieven, lestijden, verenigingen, formulieren, contactgegevens) is behouden. De vorige versie staat in `_bouw/vorige-versie/`.

## Concept: het moment van de slag

De site draait om de fractie waarin de stok het vel raakt: de impact uit de naam, en wat de school belooft (vanaf de eerste les meteen spelen).

- **Hero**: beeldvullende foto van een drummer op het raakmoment, in paars podiumlicht. Daaroverheen een ingetogen schokgolf die op de beat (96 BPM) vanuit het raakpunt van de stok door het beeld gaat, met op elke vierde tel de spikes uit het woordmerk. Geen klik- of tikbediening, geen geluid, geen hint. Lichter op mobiel, uit bij verminderde beweging, pauzeert buiten beeld (`js/hero-slag.js`). De oude tik-code, de count-in en de WebAudio-drums zijn verwijderd.
- **Eén idee per sectie**: USP's als vastgeplakte setlists, disciplines als flightcases met metalen hoeken en maatsoort, routes op een notenbalk, het verhaal met de oprichter, filmstroken met eigen beeld die tegen elkaar in schuiven op scroll (het scroll-effect van de site), twee studio's als beeldtegels, donkere slotband.
- **Motion**: secties zweven op met stagger (fail-open, vier vangnetten), hero-opening waarin de kop erin slaat, zwevend naamkaartje bij de oprichter, hover-lift. Verminderde beweging krijgt zachte fades.
- **Mobiel**: hero als beeldband met de tekst eronder, rijen van drie als carrousel, vaste actiebalk (Boek een proefles + Contact) zodra de paginakop uit beeld is, lange verenigingenlijst ingeklapt.

## Keuzes

| | Keuze | Waarom |
|---|---|---|
| Basis | #0b0812 podiumzwart, #140d1f fluweel, #1d1430 kaarten | Klantwens: donker. Fluweel geeft ritme zonder lichte secties. |
| Merk | #c211b8 impact-paars voor knoppen en lijnen | Bestaande merkkleur, op verzoek behouden. Knoptekst staat in Khand 700 op 19,5 px of groter, zodat wit op paars (5,2:1) aan de lat voor grote tekst voldoet. |
| Kleine paarse tekst | #f27be8 | #c211b8 haalt als kleine tekst op donker geen 7:1; deze tint wel (8:1). |
| Tweede kleur | #dcb56f koper | Het bekken. Alleen voor onderscheidingen, maatsoort en lestijden. |
| Tekst | #f4f0f7 en #cfc5da | Beide ruim boven 7:1 op elke donkere ondergrond. |
| Koppen en knoppen | Khand | Uit de bestaande huisstijl, smal en krachtig. |
| Tekst | Switzer | Uit de bestaande huisstijl, rustig op donker. |
| Labels | Martian Mono | Vervangt JetBrains Mono, dat in te veel sites zit. |
| Vorm | Kaarten bijna scherp (2 px), knoppen en labels schuin (-9 graden) | Volgt de hoek van het woordmerk. |

Het SVG-woordmerk (RHYTHM / IMPACT met inslag-spikes) en de favicon zijn ongewijzigd. Alle fonts en iconen staan lokaal (`assets/fonts`, `assets/iconen.svg`).

## Beeld

Alle stock komt van Unsplash; per bestand staan fotograaf, id en bewerking in `_bouw/stock/bronnen.md`. De hero is "drummer on stage" van **Aliane Schwartzhaupt** (gespiegeld, turquoise licht naar paars verschoven). Verder: Josh Sorenson, Kwami Fattah Al Sissi, Alex Cooper, Vitalii Khodzinskyi, Diane Picchiottino, kevin Baquerizo, WolffStudios W!, Marcelo Leal, Matthijs Smit, israel palacio, Laura Rivera, John Matychuk en Abib.

Eigen foto's van Rhythm Impact zijn gebruikt waar ze scherp en groot genoeg zijn: Tonn van de Veerdonk (verhaal), de studio's in Berlicum en De Meander, en een filmstrook met voorspeelmiddag, optreden, drumles, workshoptrommels en lesstudio's. De drie oude lesaanbodfoto's zijn vervangen. Nergens stock bij reviews.

## Draaien en uitrollen

**Live:** https://rhythmimpact.nl via GitHub Pages, repo `tinasheplmn-dev/rhythm-impact` (branch `main`).
**De repo is de bron.** Rhythm Impact past via het beheer zelf dingen aan; die wijzigingen staan alleen in de repo.
Werk dus nooit vanuit een oude lokale kopie: haal eerst de laatste versie op.

```bash
git clone https://github.com/tinasheplmn-dev/rhythm-impact.git   # of: git pull
node _bouw/bouw.mjs       # bouwt de pagina's (ook nodig voor lokaal bekijken)
node server.js            # http://localhost:8057
```

Elke push naar `main` (ook een opslag in het beheer) start `.github/workflows/pages.yml`: die draait
`node _bouw/bouw.mjs` en zet het resultaat op GitHub Pages. Elke nacht om 03.15 UTC draait hij ook,
zodat aftelklok, kalender en Google-gegevens actueel blijven. Gebouwde bestanden (`*.html` in de root,
`sitemap.xml`, `index.php/`) staan niet in de repo.

Opbouw:
- `_bouw/bouw.mjs`: kop, menu, voet, meta en de onderdelen die uit data komen.
- `_bouw/paginas/*.html`: de inhoud per pagina. Bewerkbare teksten en foto's hebben `data-b="bN"`;
  `_bouw/markeer.mjs` geeft nieuwe elementen bij het bouwen vanzelf een nummer. Wil je iets juist niet
  bewerkbaar maken: zet `data-vast` op het element. Bouw altijd lokaal vóór je commit, zodat de nummers
  in de bron staan.
- `_bouw/data/*.json`: kalender, lesdata, tarieven, examendata, docenten, studiofoto's, contactgegevens en
  paginatitels. `{{telefoon}}`, `{{tel-link}}`, `{{tel-intl}}` en `{{email}}` in de pagina's komen uit
  `instellingen.json`.
- Foto's uit het beheer komen in `assets/img/upload/`.

## Beheer (rhythmimpact.nl/beheer)

Simpel dashboard voor Rhythm Impact: teksten en foto's aanpassen door erop te klikken in een voorbeeld van de
site, plus vaste schermen voor kalender, lesdata, tarieven, examendata, docenten, studiofoto's,
contactgegevens en Google-titels. Geschiedenis met terugdraaien per wijziging (alleen de regels van die
wijziging; botst het met een latere wijziging op dezelfde plek, dan weigert hij). Nieuwe secties, pagina's,
menu en opmaak blijven werk voor de websitebouwer.

- `beheer/`: het dashboard (statisch, geen frameworks). `beheer/config.js` bevat het adres van de API.
- `beheer-worker/`: Cloudflare Worker (gratis abonnement). Inloggen met e-mail en wachtwoord
  (PBKDF2 in KV), sessies van 14 dagen, max. 8 mislukte pogingen per kwartier per IP. Schrijft wijzigingen
  als één commit per opslag via de GitHub-API, alleen naar `_bouw/data/*.json`, bestaande
  `_bouw/paginas/*.html` (geen nieuwe scripts, iframes of event-handlers) en `assets/img/upload/`.
- Eerste account of wachtwoord kwijt: `rhythmimpact.nl/beheer/#herstel` met de herstelcode (geheim
  `HERSTELCODE` in de Worker). Verdere beheerders via Beheerders → persoonlijke link (7 dagen geldig).
- Uitrollen Worker: `cd beheer-worker && npx wrangler deploy`. Geheimen: `GITHUB_TOKEN` (fine-grained,
  alleen deze repo, Contents lezen/schrijven + Actions lezen), `SESSIE_SLEUTEL`, `HERSTELCODE`.
  Verloopt het GitHub-token, dan meldt het beheer dat opslaan niet lukt: maak een nieuw token en zet het
  opnieuw met `npx wrangler secret put GITHUB_TOKEN`.
- Kosten: niets (Cloudflare Workers en KV gratis laag, GitHub Actions gratis voor een openbare repo).

## Formulieren

Via mailto, zonder server: proefles en samenwerking naar info@rhythmimpact.nl, workshops naar patrick@rhythmimpact.nl. Het formulier controleert de verplichte velden en opent het mailprogramma met een net opgemaakt bericht.

## Reviews

Er zijn geen echte reviews aangeleverd. De verzonnen voorbeeldquotes uit de vorige versie zijn verwijderd en de sectie staat bewust niet op de site: een lege reviewsectie oogt onaf. De sectie is wel gebouwd (uitgelichte review groot plus raster, op mobiel een carrousel) en staat klaar in `_bouw/reviews-voorbeeld.html` (lokaal te bekijken op http://localhost:8057/_bouw/reviews-voorbeeld.html). De CSS staat al in `css/style.css`. Zodra er echte reviews zijn: volg de stappen bovenin dat bestand (sectie naar `_bouw/paginas/index.html`, kaarten vullen met echte tekst en naam, link naar het Google-profiel met het echte aantal, `node _bouw/bouw.mjs`).

## Open punten (vóór livegang bevestigen)

1. **Reviews**: 5 tot 10 echte reviews van leerlingen of ouders aanleveren, plus de link naar het Google-bedrijfsprofiel en de score.
2. **Tarieven** (lesaanbod) zijn overgenomen van de vorige site: bevestigen dat ze voor het huidige seizoen kloppen, inclusief losse lessen en examentarieven.
3. **Lestijden** ma-vr 8.30-21.00 en za 8.30-13.00 bevestigen (ook gebruikt in de structured data).
4. **"Zo'n 600 leerlingen"** en **"ruim 75 jaar ervaring"** staan op de huidige over-ons-pagina; bevestigen dat ze nog actueel zijn.
5. **Leeftijd jeugd**: de vorige versie noemde "vanaf ±6 jaar"; dat stond niet in de bron en is weggelaten. Wil je een minimumleeftijd noemen, geef hem door.
6. **Proefles**: de oude paginatitel noemde de proefles gratis; dat is niet bevestigd en weggehaald. Is de proefles gratis, dan is dat een sterk punt voor de hero en de proeflespagina.
7. **Eigen beeld**: een korte fotoshoot in de studio's (leerlingen achter het stel, docenten in actie, liefst bij gedimd of gekleurd licht) kan de stockfoto's bij de disciplines en de paginakoppen vervangen. Zelfde bestandsnamen terugzetten is genoeg.
8. **Teamfoto's** van de andere docenten zijn te klein (300 tot 700 px) voor een teamsectie; grotere versies aanleveren als er een teampagina moet komen.
9. **Domein**: canonical, sitemap en Open Graph verwijzen naar https://rhythmimpact.nl. Pas `DOMEIN` in `_bouw/bouw.mjs` aan als de site ergens anders komt.

## Controle

- Keuring (`keuring.mjs`): 0 fouten, 0 waarschuwingen.
- Contrast (`contrast.js`) op alle 6 pagina's op 1440 en 375 breed: 0 meldingen.
- Metingen (`meten.js`): geen horizontale scroll, bullets en subkoppen op één regel, tikdoelen in orde. Bewust laten staan: (a) "onzichtbare inhoud" op mobiel is het dichte uitschuifmenu; (b) leesbreedte op de home meet de tekst in een USP-kaart (38 tekens in een raster van drie); (c) op de proeflespagina telt de paginakop op mobiel niet als "sectie met padding", omdat de foto daar zonder bovenmarge tegen de header staat.

## Wijzigingen 30 november 2026
- **Kleuren** afgestemd op de belichting van de nieuwe headerfoto: pruim/wijnrood als basis (`--nacht #120610`), magenta-roze accent (`--merk #c4179f`), warm amber-goud van het bekken (`--koper #f2a65a`), plus zachte paarse en amber lichtgloed op de achtergrond. Oude CSS staat in `_bouw/style-voor-kleur.css`.
- **Header**: aangeleverde foto "Golden Cymbal in Purple Stage Light" (gespiegeld, zodat de donkere rug van de drummer onder de tekst valt en het gouden bekken vrij staat). Schokgolf start op het bekken (`data-slag="0.571 0.46"`).
- **Logo**: het echte Rhythm Impact-logo, vrijgemaakt uit `_bouw/bron-beeld/logo-spandoek-zwart-rhythm-impact.jpg` (wit, transparant): `assets/img/logo-rhythm-impact.webp/png`. Favicon en touch-icon daaruit gemaakt.
- **Locatie Sint-Michielsgestel (De Meander) verwijderd**: alleen nog de studio in Berlicum, ook in het proeflesformulier, de footer, de topbalk en de meta's.
- **Bandcoaching** is een eigen pagina in het hoofdmenu (`bandcoaching.html`) met de mengtafel-sectie; tekst volgens rhythmimpact.nl/bandcoaching, aanmelden via info@rhythmimpact.nl. Workshops gaat nu alleen over workshops. Headerfoto: aangeleverde "Vivid Warm-Hued Live Drum Performance".
- **Team** op de contactpagina (8 mensen van rhythmimpact.nl/docenten) met telefoon en mail. Open punt: scherpere foto's van Patrick en Marc.

## Wijzigingen 3 december 2026
- **Studio's in Berlicum**: fotogalerij met de zes bewerkte studiofoto's (hoofdingang, melodisch slagwerk, vier drumstudio's) op home en contact.
- **Kalender** (`kalender.html`, in het menu): evenementen en lesdata van seizoen 26/27 uit rhythmimpact.nl (seizoenspagina en flyers). Alles staat op één plek in `_bouw/bouw.mjs` (`EVENEMENTEN` en `LESDATA`); pas daar aan en draai `node _bouw/bouw.mjs`.
- **Countdown** in de header van home en kalender naar het eerstvolgende evenement (nu de Top2000 PUBquiz). Schuift vanzelf door naar het volgende evenement zodra er een voorbij is (`js/aftellen.js`).
- **Inschrijven Top2000 PUBquiz** op de kalenderpagina (`#pubquiz`). Het formulier schrijft rechtstreeks in het bestaande Google-formulier (zelfde vragen en antwoordopties, incl. drummer/deelnemer, docent, voorspelen, onder/boven 16). Zonder JavaScript verschijnt een link naar het Google-formulier. `js/pubquiz.js`.
- **Workshops** gaat alleen nog over workshops; Patrick staat met foto bij het contactblok.
- **Bandcoaching** met coach **Bas van Hal**: foto's en tekst van basvanhal.nl/bandcoaching (met toestemming van de opdrachtgever).

### Open punten
- **Pubquizformulier testen**: doe één echte testinschrijving en controleer of hij in de antwoorden van het Google-formulier staat (inclusief e-mailadres). Verwijder hem daarna in Google Forms.
- Seizoenspagina van de oude site noemt carnavalsvakantie "8/2 t/m 14/1"; op de site staat 8 t/m 14 februari. Bevestigen.
- Soul Sunday 7 maart 2027: aanvangstijd nog onbekend (countdown toont dan alleen dagen).
- Kalenderblok op de homepage van de oude site staat nog op seizoen 25/26 (13/12 pubquiz); de nieuwe site volgt seizoen 26/27 en de flyer (19/12).
