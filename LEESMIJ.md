# unlocked: ruimtes per uur verhuren

Lokaal prototype van een platform waar mensen hun living, tuin, werkplaats, kelder of zolder per uur verhuren aan verenigingen, vriendengroepen en organisatoren.

## Starten

**Op de Mac van Thomas:** klik op het unlocked-icoon in het Dock. De app start de server met de nieuwste versie en opent de site. Data staat in `~/Library/Application Support/unlocked`.

**Op een andere computer:**

**Snelste manier:** pak de zip uit en dubbelklik op `start-windows.bat` (Windows) of `start-mac.command` (Mac). De website opent dan vanzelf in je browser. Laat het zwarte venster open zolang je de site gebruikt.

Of manueel:

1. Installeer **Node.js 18 of nieuwer** (https://nodejs.org, kies "LTS").
2. Open een terminal in deze map en voer uit:

   ```
   node server.js
   ```
   (of `npm start`). Er hoeven geen packages geïnstalleerd te worden.
3. Open **http://localhost:3000** in je browser.

Andere poort? `PORT=8080 node server.js` (Windows PowerShell: `$env:PORT=8080; node server.js`).

## Wat zit erin

- **Zoeken**: op gemeente of trefwoord, datum en uren (enkel vrije ruimtes), aantal personen, type ruimte, gelegenheid (sport kijken, vereniging, BBQ, ...), max. prijs; sorteren.
- **Kaart** (zoals bij Airbnb): naast de resultaten een kaart van Hasselt en omgeving met een prijs-pin per ruimte (Leaflet + OpenStreetMap/CARTO, geen sleutel nodig). Op de ruimtepagina toont de kaart enkel de buurt; het exacte adres krijgt de huurder pas na de boeking. De 8 voorbeeldruimtes liggen in Kiewit, Kuringen, Runkst, Godsheide, Sint-Lambrechts-Herk, Hasselt-centrum, Diepenbeek en Zonhoven. Nieuwe ruimtes krijgen automatisch een plek op basis van gemeente en wijk.
- **Ruimtepagina**: beschrijving, voorzieningen, huisregels, beoordelingen, bezette tijdsloten en een live prijsopbouw.
- **Boeken per uur**: direct boeken of op aanvraag (verhuurder bevestigt/weigert), annuleren, dubbele boekingen worden geweigerd, minimumduur en openingsuren worden gecontroleerd.
- **Ruimte plaatsen/bewerken**: in stappen zoals bij Airbnb, met foto-upload, richtprijs, prijs per uur, schoonmaakkost en een voorbeeld van wat je verdient.
- **Mijn boekingen**: als huurder en als verhuurder, met uitbetaling per boeking; beoordelingen achterlaten.
- **Verdienmodel & businessplan** (`#/verdienmodel`, link onderaan): pitchpagina met het verdienmodel, een rekenvoorbeeld per boeking en de kerncijfers van het businessplan 2027–2029.
- **Beheer** (`#/beheer`, link onderaan): commissiemodel instellen, omzet van het platform, recente boekingen, demo-data herstellen.

Inloggen is een demo-login zonder wachtwoord (naam + e-mail). Er zijn vier demo-accounts: An, Koen, Sara en Tom.

## Regels

- **Basisregels van unlocked** (gelden bij elke boeking, staan op elke ruimtepagina en bij "Hoe werkt het"): de ruimte achterlaten zoals je ze vond, de geboekte uren en het aantal personen respecteren, de buren respecteren, schade meteen melden, en de ruimte enkel gebruiken waarvoor je boekte. Ze staan in `data/seed.json` onder `baseRules`.
- **Verhuurder kiest zelf** per ruimte: welke gelegenheden mogen (bv. spelavond, sport kijken), wat niet mag (bv. geen vrijgezellenfeesten, geen groepen onder 18 zonder begeleiding, niet roken, geen alcohol), de minimumleeftijd van de huurder, vanaf wanneer het stil moet zijn, en extra huisregels.
- **Bij het boeken** kiest de huurder waarvoor de ruimte dient (enkel uit wat de verhuurder toelaat, of "iets anders" met uitleg) en vinkt aan dat hij akkoord gaat met de regels. Zonder dat lukt de boeking niet.

## Prijsadvies en afbieden

- **Richtprijzen** (tabel van de groep, instelbaar in Beheer): prijs per uur volgens oppervlakte (0–30, 30–60, 60–90, 90–120, 120–150, 150–300, 300+ m²) en soort ruimte (buiten, binnen onverwarmd, binnen verwarmd, binnen verwarmd + bemeubeld). Bv. een living van 45 m² (verwarmd + bemeubeld) ± € 15 per uur, een tuin van 75 m² ± € 10. Er zijn geen toeslagen voor voorzieningen of gebruik: voorzieningen staan enkel als info bij de ruimte. De verhuurder kiest zelf of hij iets meer of minder vraagt; "Neem over" vult de richtprijs in.
- **Afbieden zoals bij Vinted**: de verhuurder kiest of bieden mag en het laagste bod (standaard 70% van de prijs). De huurder doet een bod, de verhuurder aanvaardt, weigert of doet een tegenbod. De huurder aanvaardt het tegenbod, weigert het of doet een nieuw bod, en zo verder tot er een akkoord is. Elk bod kan een berichtje bevatten; het hele prijsgesprek staat als chat bij de boeking. Een bod vervalt na 24 uur. De commissie wordt berekend op de afgesproken prijs.

## Beheer: alles zelf instellen

In **Beheer** (#/beheer) stel je in:
- de **commissie** aan beide kanten (servicekost huurder en commissie verhuurder), met een simulatie;
- de **richtprijzen**: prijs per uur per soort ruimte en oppervlakte ("Terug naar businessplan" zet ze terug);
- het **businessplan**: aantal ruimtes, boekingen, gemiddelde huur en alle kosten per jaar. De pagina Verdienmodel rekent omzet, resultaat, belastingen en scenario's meteen opnieuw uit.

Deze instellingen blijven bewaard als je "Demo-data herstellen" klikt.

## Demo voor de pitch (5 minuten)

1. Open unlocked en klik bovenaan op **Ruimte verhuren**. Log in met je eigen naam en een e-mailadres (bv. thomas@demo.be).
2. Doorloop de stappen zoals bij Airbnb: soort ruimte (bv. tuin, buitenruimte), gemeente, personen en oppervlakte, voorzieningen, wat mag en niet mag, foto en titel. Bij **Prijs** zie je de richtprijs; klik "Neem over" of kies zelf een prijs (bv. € 14). Bieden staat altijd aan. Klik op "Ruimte publiceren".
3. Klik rechtsboven op je naam > **Wissel van account** en kies een demo-account (bv. Koen Janssens).
4. Open je nieuwe ruimte via Zoeken, kies datum en uren, vink **Ik wil een bod doen** aan, bied bv. € 10 en schrijf een berichtje. Klik "Bod uitbrengen".
5. Wissel terug naar je eigen account > Mijn boekingen > **Als verhuurder**. Je ziet het bod als chat. Klik **Tegenbod**, bv. € 12,50 met een berichtje.
6. Wissel naar Koen > Mijn boekingen. Koen kan het tegenbod aanvaarden of een **nieuw bod** doen (bv. € 11,50).
7. Wissel terug en klik **Bod aanvaarden**. De chat toont "Akkoord" en je ziet wat jij ontvangt en wat unlocked verdient.
8. Sluit af op **Verdienmodel** onderaan de site.

## Presentatie op de website

De pitch-presentatie (16 slides) staat op de site: **https://thomasdroog.github.io/unlocked/presentatie/** (of `#/presentatie` lokaal).

- Bladeren met de pijltjes, spatie, PageDown/PageUp of een clicker. **F** = volledig scherm. Klik op een slide: rechts = verder, links = terug.
- Slide 10 is een **live demo**: de echte site in de slide, op de zoekpagina, ingelogd als demo-huurder "Thomas". Datum (volgende woensdag) en uren (20:30–23:30) staan al klaar; vul zelf de plaats, het aantal personen of het type in en kies een ruimte, bv. de Kelderbar voor matchavonden.
  1. Vink "akkoord" en "Ik wil een bod doen" aan, typ bv. 20 euro per uur en een berichtje, en klik **Bod uitbrengen**.
  2. Het gesprek opent zoals op Vinted: je bod als kaartje, en je kan chatten.
  3. Klik **⇄ Bekijk als verhuurder**: Koen ziet het bod en kan **aanvaarden**, **weigeren** of een **tegenbod** doen, en terugschrijven.
  4. Wissel terug naar de huurder om het tegenbod te aanvaarden.
- **↺ Opnieuw** wist enkel de boekingen van het demo-account, zodat je de demo opnieuw kan geven.
- De slides zijn vectorversies (svg) van de PowerPoint, met het Montserrat-lettertype en de originele foto's (`public/slides/`). Een nieuwe versie: PowerPoint naar pdf, elke slide als svg in die map (`pdftocairo -svg`).

## Prijzen en commissie (volgens het businessplan)

De prijslogica volgt het businessplan en is erop gericht dat huren betaalbaar blijft. Alles is instelbaar in Beheer.

| Instelling | Standaard |
|---|---|
| Model | Gesplitst (vast gekozen): huurder + verhuurder betalen |
| Servicekost huurder | 10% van de huur, minimum € 2 (beslissing 29 nov 2026) |
| Commissie verhuurder | 10% |
| Borg | geen. Schade of een vuile ruimte meldt de verhuurder binnen 48 uur met foto's; unlocked vergoedt uit het schadepot (1% van de huur, uit de commissie) tot € 250 per boeking, daarboven via de collectieve verzekering. |
| Dagprijs | een boeking rekent nooit meer dan 6 uur huur aan |
| Verenigingsabonnement | € 49 per jaar, dan geen servicekost (demo, zonder betaling) |
| Btw op commissie | 21%: commissie is exclusief btw, de huurder ziet 12,1% servicekost en bij de verhuurder gaat 12,1% af |

Voorbeelden met de richtprijzen en 10% + 10% commissie:

| Voorbeeld | Huur | Huurder betaalt | Verhuurder krijgt | unlocked |
|---|---|---|---|---|
| Tuin, 75 m², buiten | 3 uur × € 10 | € 33,00 | € 27,00 | € 6,00 |
| Living, 45 m², verwarmd + bemeubeld | 4 uur × € 15 | € 66,00 | € 54,00 | € 12,00 |
| Werkplaats, 75 m², onverwarmd | 4 uur × € 13 | € 57,20 | € 46,80 | € 10,40 |
| Zaaltje, 110 m², verwarmd | 5 uur × € 20 | € 110,00 | € 90,00 | € 20,00 |

De prijs wordt bij het boeken vastgelegd, dus wijzigingen gelden enkel voor nieuwe boekingen. Had je de site al eerder gestart? Klik dan in Beheer op "Demo-data herstellen" om de voorbeeldruimtes met de nieuwe prijzen te laden.

## Huisstijl

Logo en kleuren komen uit het aangeleverde unlocked-logo. Het logo staat als SVG in `public/logo.svg` (header en footer) en `public/favicon.svg` (tabblad-icoon, het sleutelgat).

| Kleur | Hex | Gebruik |
|---|---|---|
| Creme | `#F3EADB` | achtergrond, menubalk |
| Donkerrood | `#8E2A22` | logo, knoppen, links, titels |
| Oranje | `#E2531B` | sleutelgat, accenten, "direct boeken" |

De kleuren staan bovenaan in `public/styles.css` als variabelen, dus aanpassen gebeurt op één plek.

## Opslag

Alle data staat in `data/db.json` (wordt bij de eerste start aangemaakt uit `data/seed.json`). Verwijder `db.json` of gebruik "Demo-data herstellen" om opnieuw te beginnen. Geüploade foto's komen in `public/uploads/`.

## Nog niet in dit prototype

Echte betalingen (bv. Stripe/Mollie met uitbetaling aan verhuurders), echte accounts met wachtwoord, e-mailmeldingen, berichten tussen huurder en verhuurder, en een echte pre-autorisatie van de borg via de betaalprovider.
