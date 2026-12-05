# Our Little World

O lume cozy, în pixel art, pentru doi. Fiecare intră de pe dispozitivul lui, vă vedeți și vă plimbați
împreună în timp real, iar lumea rămâne salvată între sesiuni.

**Stack:** React + TypeScript + Vite · Phaser 3 · Firebase Realtime Database · Firebase Anonymous Auth ·
GitHub Pages + GitHub Actions.

## Ce face acum

- Ecran principal cu **Create World** / **Join World** și lista lumilor tale („Continue”).
- **Link privat de invitație** (token secret). O lume are **exact doi jucători**: după ce intră partenerul,
  linkul nu mai funcționează pentru nimeni altcineva. Asta e impus de regulile Firebase, nu doar de UI.
- **Editor de personaj**: nume, ten, culoarea și stilul părului, ținută, accesoriu, cu previzualizare animată.
  Aspectul se poate schimba oricând din joc („Look”).
- **Multiplayer real**: poziție, direcție și animație sincronizate (~10 actualizări/s, interpolate lin).
- **Prezență**: indicator online/offline pentru partener, cu „last seen”. La închiderea tab-ului sau la
  pierderea conexiunii, serverul marchează jucătorul offline (`onDisconnect`).
- **Reconectare automată**: banner „Reconnecting…”; la revenire se retrimite ultima poziție.
- **Persistență**: fiecare reintră unde a rămas. Fiecare poate juca și singur.
- **Lume mare de explorat** (160×136 tile-uri în aer liber + interioare), cu bannere la intrarea în fiecare zonă:
  Our Cottage (casa noastră, cu interior), Our Farm (ferma: hambar, culturi, sperietoare), The Rose Garden
  (grădina romantică: fântână, arcadă de trandafiri, strat-inimă), Picnic Meadow (poiana de picnic), Whispering
  Woods (pădurea fermecată: copac străvechi, cerc de ciuperci luminoase), Mirror Lake (lacul cu ponton de
  pescuit), Silver Falls (cascada), Sunset Beach (plaja cu far și foc de tabără), Maple Village (satul cu
  brutărie, florărie, magazin, cafenea și piață), Moonstone Cave (peștera cu cristale, interior separat) și
  **Heart Island**, insula secretă.
- **Insula secretă**: la capătul pontonului de pe plajă sunt două pietre-inimă. Când stați amândoi pe ele în
  același timp, apare un pod de lumină. Deblocarea se salvează în `state/island` și rămâne pentru amândoi.
- **Ciclu zi-noapte sincronizat** (o zi = 24 de minute reale), cu răsărit și apus colorate. **Vremea** (senin,
  înnorat, ploaie, furtună cu fulgere) e calculată din ceasul serverului Firebase, deci e identică pe ambele
  dispozitive fără nicio scriere în baza de date.
- **Iluminare dinamică**: felinare, ferestre, foc, cristale, licurici și o lumină caldă în jurul jucătorului
  noaptea; umbre naturale sub copaci și clădiri.
- **Lume vie**: apă și iarbă animate (iarba se dă la o parte când treci prin ea), cascadă, fluturi ziua, licurici
  noaptea, stoluri de păsări cu umbre, pescăruși pe plajă, frunze și petale purtate de vânt, spori în pădure,
  pești care sar în lac, sclipiri pe apă (aurii la apus), fum din coșuri, umbrele norilor.
- **Personaje animate fluid**: 6 cadre de mers pe fiecare direcție și respirație când stau pe loc.
- **Cameră lină** cu „look-ahead”, zoom întreg (pixeli clari), **tranziții cu fade** pe ușile casei și peșterii,
  coroanele copacilor devin transparente când treci prin spatele lor.
- **Minimapă** (M sau click pentru hartă mare cu nume de zone), **ceas și vreme** în HUD, iar cardul
  partenerului arată unde se află („is at Mirror Lake”).
- **Fermă, inventar și economie** (vezi mai jos): săpat, plantat, udat, 26 de culturi, recoltare, vânzare,
  magazine, portofel comun, cufere comune, unelte cu upgrade, energie, tăiat lemne, minerit și crafting.
- **Controale**: WASD / săgeți, Shift = alergare; **1–9** = hotbar (1–4 unelte, 5–9 semințe/obiecte, sau
  rotița mouse-ului); **Space** sau click pe un tile din apropiere = folosește unealta; **E** = interacțiune
  (magazin, cufăr, lada de livrare, pat, recoltare); **I** = rucsac și crafting; **Z X C V** = emote-uri.
  Pe telefon: joystick virtual, butonul mare ⛏ (folosește), butonul ✋ (interacțiune), hotbar atingibil.

### Ferma și economia

- **Ciclul de bază**: sapă solul fermei cu sapa → plantează semințe → udă (stropitoarea se umple la lac sau
  râu) → recoltează cu E sau Space când planta strălucește → vinde la **lada de livrare** de lângă poarta
  fermei sau în magazine. Banii intră în **portofelul comun** al cuplului.
- **26 de culturi**: 12 legume (napi, ridichi, morcovi, salată, cartofi, sfeclă, roșii, ardei, vinete, porumb,
  conopidă, dovleci), 7 fructe (căpșuni, afine, merișoare, struguri, pepene galben, ananas, pepene verde),
  6 flori (lalele, margarete, maci, lavandă, floarea-soarelui, trandafiri) și grâu. Fiecare are sprite propriu
  în 5 etape (sămânță, răsad, tânără, matură, gata), preț de semințe, timp de creștere, preț de vânzare și
  recoltă proprie. Unele (roșii, ardei, vinete, porumb, căpșuni, afine, merișoare, struguri) **rodesc din nou**.
- **Creștere offline**: fiecare plot ține timestamp-uri (`p` plantat, `g` creștere acumulată, `u` ultima
  actualizare, `w` udat până la). Creșterea se calculează din ceasul serverului, deci continuă când amândoi
  sunteți offline. Pământul ud crește la viteză maximă, cel uscat la jumătate. Ploaia udă tot, aspersoarele udă
  cele 8 ploturi din jur, iar îngrășământul dă +30%.
- **Economie relaxată**: cuplul începe cu **500 de monede**, unelte de bază și semințe (10 napi, 5 morcovi,
  5 lalele, 3 căpșuni). Culturile durează între 3 și 24 de minute reale, iar prima recoltă își scoate banii.
- **Magazine**: Maple General Store (legume, fructe, grâu; vânzare; upgrade-uri de unelte) și Petal & Stem
  (flori). Intră la ușa lor din sat și apasă E.
- **Inventar individual** (max 999 pe stivă), **cufere comune** (cufărul fermei și cel din casă), **hotbar**
  care se umple singur cu semințe și obiecte noi.
- **Energie** (100, se reface încet; patul din casă o reface complet, iar mâncarea și unele fructe o refac
  parțial). Fiecare lovitură de unealtă consumă puțină energie.
- **Unelte cu 4 niveluri** (Basic → Copper → Iron → Gold): sapa și stropitoarea lucrează pe o zonă tot mai
  mare (1, 3, 3×3, 3×5 tile-uri), toporul și târnăcopul au nevoie de mai puține lovituri și dau mai mult.
- **Resurse**: copacii din pădure și din sălbăticie dau lemn și lasă un ciot (cresc la loc în 60 de minute),
  pietrele dau piatră și uneori cupru, iar în Moonstone Cave sunt vene de cupru, fier (cere târnăcop de cupru)
  și aur (cere târnăcop de fier), plus cristale.
- **Crafting** (I → Crafting): îngrășământ, aspersor, salată, gem, plăcintă, buchet și colier.
- **Feedback**: animații de unealtă, particule (pământ, apă, așchii, frunze, sclipiri), copaci care cad, iconițe
  plutitoare, notificări și sunete sintetizate (fără fișiere audio; buton de mute).
- **Fără duplicări**: orice acțiune care se poate ciocni cu a partenerului (recoltare, cumpărare, cufere,
  resurse, plantare) e o **tranzacție Firebase**. Doar unul câștigă, iar dacă al doilea pas eșuează se face
  rambursare (de exemplu, sămânța se întoarce în rucsac dacă partenerul a plantat o clipă mai devreme).

Toată grafica este pixel art originală, procedurală, generată în cod (`src/game/art`): nu există fișiere externe
de asset-uri și nicio licență terță. Terenul e „copt” în bucăți de 512×512 px: cele vizibile la pornire,
restul în fundal, câteva milisecunde pe cadru, ca să nu sacadeze pe telefon. Pe telefoane, numărul de
particule e redus automat.

---

## 1. Configurarea Firebase (o singură dată, ~5 minute)

1. Intră pe <https://console.firebase.google.com> → **Add project** (Google Analytics nu e necesar).
2. **Build → Authentication → Get started → Sign-in method → Anonymous → Enable → Save.**
3. **Build → Realtime Database → Create database.** Alege o regiune (ex. `europe-west1`) și pornește în
   **locked mode**.
4. Publică regulile de securitate. Ai două variante:
   - **Din consolă:** Realtime Database → tab-ul **Rules** → înlocuiește tot conținutul cu
     [`database.rules.json`](database.rules.json) → **Publish**.
   - **Din CLI:** `npx firebase-tools login`, apoi `npx firebase-tools deploy --only database`
     (proiectul implicit e setat în `.firebaserc`).
5. **Project settings (⚙) → General → Your apps → `</>` (Web)** → dă-i un nume → **Register app**.
   Copiază valorile din `firebaseConfig`.
6. Pentru proiectul actual (`our-little-world-f4401`), valorile sunt deja în `.env` (inclus în repository), iar
   `npm run dev` și build-ul le folosesc automat. Pentru alt proiect, editează `.env` sau copiază
   `.env.example` în `.env.local` și completează:

   ```env
   VITE_FIREBASE_API_KEY=AIza...
   VITE_FIREBASE_AUTH_DOMAIN=proiectul-tau.firebaseapp.com
   VITE_FIREBASE_DATABASE_URL=https://proiectul-tau-default-rtdb.europe-west1.firebasedatabase.app
   VITE_FIREBASE_PROJECT_ID=proiectul-tau
   VITE_FIREBASE_APP_ID=1:123...:web:abc...
   ```

   `VITE_FIREBASE_DATABASE_URL` se vede și sus, în pagina Realtime Database → Data.

> Configurația web Firebase nu este o parolă: ajunge oricum în browser. Securitatea vine din
> `database.rules.json`, care permite accesul doar membrilor fiecărei lumi.

## 2. Rulare locală

Necesită **Node.js 20+**.

```bash
npm install
npm run dev
```

Deschide adresa afișată (implicit <http://localhost:5173>).

### Varianta fără proiect Firebase (emulatoare)

Utilă pentru dezvoltare. Necesită și **Java 11+**.

```bash
npm run emulators      # terminal 1: Auth + Realtime Database locale, cu regulile din proiect
npm run dev:emulator   # terminal 2: jocul, conectat la emulatoare
```

Datele din emulatoare se șterg la oprire.

### Testele regulilor de securitate

```bash
npm run test:rules
```

Pornește emulatoarele, creează trei clienți anonimi reali (proprietar, partener, străin) și verifică:
creare lume, invitație cu token greșit sau corect, limita de doi jucători, cine poate citi și scrie ce,
validarea datelor, sincronizarea în timp real și prezența cu `onDisconnect`.

## 3. Testare pe două dispozitive

**Pe același calculator:** deschide jocul într-o fereastră normală și într-una **Incognito** (sau în alt
browser). Fiecare fereastră e un jucător anonim diferit. Creează lumea în prima, apasă **Invite → Copy link**
și deschide linkul în a doua.

**Calculator + telefon, în aceeași rețea Wi-Fi:**

1. `npm run dev`. Vite afișează și o adresă `Network: http://192.168.x.x:5173`.
2. Pe calculator, deschide jocul **pe adresa de rețea** (nu pe `localhost`), ca linkul de invitație să
   conțină o adresă accesibilă de pe telefon.
3. Creează lumea, apasă **Invite** și trimite-ți linkul pe telefon (sau scanează-l, sau trimite-l pe chat).
4. Deschide linkul pe telefon, alege-ți personajul și intră. Ar trebui să vă vedeți reciproc mișcându-vă.

Dacă Windows întreabă de firewall pentru Node.js, permite accesul în rețeaua privată. Cu emulatoare
(`npm run dev:emulator`) funcționează la fel: emulatoarele ascultă în rețeaua locală.

**Cel mai simplu test real:** după publicarea pe GitHub Pages (pasul 4), fiecare deschide linkul de pe
telefonul sau laptopul lui, de oriunde.

## 4. Publicare pe GitHub Pages

1. Creează un repository pe GitHub și urcă proiectul (`git push` pe `main`).
2. Configurația Firebase pentru producție se află în [`.env`](.env), care e inclus în
   repository. Valorile sunt publice prin natura lor; accesul e controlat de reguli. Nu e nevoie de GitHub
   Secrets. Dacă folosești alt proiect Firebase, schimbă valorile din acest fișier.
3. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
4. Fă un push pe `main` (sau rulează manual workflow-ul din tab-ul **Actions**).
   [`deploy.yml`](.github/workflows/deploy.yml) rulează întâi testele regulilor și ale sincronizării pe emulatoare
   (`npm run test:rules`); doar dacă trec, compilează jocul cu calea corectă (`/<nume-repo>/`) și îl publică.
5. Jocul apare la `https://<utilizator>.github.io/<nume-repo>/`.
6. În Firebase: **Authentication → Settings → Authorized domains → Add domain** → `<utilizator>.github.io`.

Linkurile de invitație folosesc `?world=...&invite=...`, deci nu e nevoie de rutare pe server. După intrare,
tokenul dispare din bara de adrese; rămâne doar `?world=...`, ca refresh-ul să te readucă direct în lume.

## Identitate și limitări de știut

- Contul este **anonim și legat de browser**. Revenind pe același dispozitiv și browser, ești recunoscut
  automat. Dacă ștergi datele site-ului, folosești alt browser sau Incognito, ești un jucător nou și nu mai
  ai acces la lume (ea e deja „plină”). O etapă viitoare firească: legarea contului anonim de Google/e-mail
  (Firebase `linkWithCredential`), fără pierderea datelor.
- Hosting-ul este static (GitHub Pages). Toată logica de securitate stă în regulile Realtime Database.

---

## Arhitectură

```
src/
├── App.tsx                  # fluxul de ecrane: home → join/create → personaj → joc
├── firebase/                # inițializare, auth anonim, căi în baza de date
├── services/
│   ├── worldService.ts      # creare/intrare în lume, invitații, lista lumilor
│   ├── playerService.ts     # profilul jucătorului
│   └── WorldSession.ts      # sesiunea live: sync poziție, prezență, emote, reconectare
├── shared/                  # tipuri și paletele de aspect (comune UI + joc)
├── game/                    # Phaser; NU importă Firebase
│   ├── network.ts           # interfața GameNetwork (singurul contact cu exteriorul)
│   ├── scenes/              # BootScene (texturi + terenul din jurul spawn-ului), WorldScene
│   ├── entities/            # Character, LocalPlayer, RemotePlayer (interpolare)
│   ├── world/               # hartă deterministă (seed fix): mapgen/ (overworld, interioare), regiuni,
│   │                        #   catalog de obiecte (coliziuni, lumini, umbre), spawn.ts (poziții valide)
│   ├── time/worldClock.ts   # ora și vremea, derivate din ceasul serverului
│   ├── systems/             # Zone (uși, bannere), AnimatedTiles, Ambient, Lighting, Weather, Island, Farm
│   ├── economy/             # catalog.ts (culturi, obiecte, prețuri, rețete), growth.ts, Economy.ts (tranzacții)
│   ├── audio/sfx.ts         # efecte sonore sintetizate (Web Audio)
│   ├── art/                 # pixel art procedural: personaje, natură, clădiri, interioare, teren, efecte
│   └── input/               # tastatură + joystick virtual
└── ui/                      # ecrane și HUD (React)
```

**Modelul de date** (aceleași căi ca în `database.rules.json`):

```
worlds/{worldId}/
  meta        { name, createdAt, createdBy }
  invite      { token }                         # citibil doar de membri
  slots/owner   { uid, joinedAt }
  slots/partner { uid, token, joinedAt }        # poate fi revendicat o singură dată, cu tokenul corect
  players/{uid} { name, appearance, x, y, dir, moving, updatedAt, emote }
  presence/{uid} { connections/{id}: true, lastSeen }
  state/island  { unlocked, by, updatedAt }     # Heart Island deblocată
  state/wallet  { coins, since }                # portofelul comun (start 500, doar întregi ≥ 0)
  state/farm/plots/{tx_ty} { t, c, p, g, u, w, f, s, h }   # pământ săpat, cultură, timestamp-uri
  state/inventories/{uid} { started, items/{id}: n, tools/{hoe|can|axe|pick}: 1–4, energy {v, at}, water }
  state/chests/{home|farm}/{id}: n             # cufere comune
  state/nodes/{t|r|o}_{tx}_{ty} { until }       # copaci/pietre/minereuri epuizate până la
  state/{system}/...                            # sistemele viitoare (animale, construcții, quest-uri)
users/{uid}/worlds/{worldId} { name, joinedAt } # „Your worlds”
```

**Reguli pentru economie** (`database.rules.json`, testate în `scripts/test-rules.mjs`):
- `inventories/{uid}` poate fi scris doar de proprietarul lui. Contoarele sunt întregi între 1 și 999, cu
  id-uri valide. Uneltele urcă exact câte un nivel, maxim 4. Energia e ≤ 100, apa ≤ 100.
- `wallet`: nu poate fi șters. Pornește obligatoriu de la 500. Monedele sunt întregi ≥ 0 și cresc cu cel mult
  50.000 pe scriere (vânzările mari se împart în pași).
- Ploturile au chei de coordonate, culturile au id-uri valide, iar timestamp-urile nu pot fi în viitor (fără
  culturi instant).
- Cuferele sunt doar `home` și `farm`. Resursele au chei valide și nu pot fi blocate mai mult de 2 ore.
- Orice altă secțiune din `state/` e respinsă: un sistem nou își adaugă propriile reguli.

Tranzacțiile trec prin `GameNetwork.transactWorldState`. Când nu e nimic de schimbat, valoarea curentă e
rescrisă în loc ca tranzacția să fie anulată, așa că serverul are mereu ultimul cuvânt, chiar dacă cache-ul
local e gol sau vechi.

### Cum adaugi animale, construcții sau quest-uri

Fiecare funcționalitate devine un `GameSystem` (`src/game/systems/GameSystem.ts`) înregistrat în `WorldScene`:

```ts
this.systems.add(new FarmingSystem());
```

Un sistem primește `{ scene, map, network, local, remotes, lights, env }` (`env` = ora, vremea, zona și regiunea
curentă, zona vizibilă), își creează sprite-urile și input-ul și își sincronizează propria bucată de date sub
`worlds/{worldId}/state/{systemId}` cu `network.subscribeWorldState(id, cb)` / `network.setWorldState(id, value)`.
`IslandSystem` e exemplul complet. Pași concreți pentru farming:

1. Folosește `subscribeWorldState('animals', ...)` / `setWorldState(...)` / `transactWorldState(...)`.
2. Adaugă **obligatoriu** reguli sub `worlds/$worldId/state/animals` (cu `.write` pentru membri și validări),
   altfel scrierile sunt respinse. Acoperă-le cu teste în `scripts/test-rules.mjs`.
3. Desenează sprite-urile în `src/game/art/` și înregistrează texturile în `textures.ts`.
4. Pentru obiecte și prețuri noi, extinde `economy/catalog.ts`. `FarmSystem` și `Economy` sunt exemplul complet.

**Zone și sincronizare:** interioarele (casa, peștera) stau în același spațiu de coordonate, în dreapta hărții
exterioare, așa că zona unui jucător rezultă din poziția lui. Înregistrarea sincronizată a jucătorului nu are
câmpuri noi, iar regulile publicate nu trebuie schimbate. Pozițiile salvate pe harta veche sunt validate la
intrare (`world/spawn.ts`): dacă nu sunt pe un loc accesibil, jucătorul apare acasă.

**Previzualizare grafică (doar în dezvoltare):** `npm run dev`, apoi `http://localhost:5173/?preview`, fără
Firebase. Parametri: `x`, `y` (tile), `hour` (0–24), `rain` (0–1), `partner=1`, `island=1`, `rich=1` (rucsac
plin de materiale și semințe), `hud=0`. Economia rulează local, în memorie. Exemplu:
`/?preview&hour=21&x=137&y=72` arată satul seara. Ruta nu există în build-ul de producție.

Obiectele statice noi (bancuri de lucru, țarcuri, clădiri) se adaugă în `world/objectCatalog.ts` (dimensiune,
coliziune, lumină) plus o funcție de desen în `art/objectArt.ts`.

## Scripturi

| Comandă                | Ce face                                                          |
| ---------------------- | ---------------------------------------------------------------- |
| `npm run dev`          | server de dezvoltare (accesibil și din rețeaua locală)           |
| `npm run build`        | verificare TypeScript + build de producție în `dist/`            |
| `npm run preview`      | servește build-ul local                                          |
| `npm run emulators`    | pornește emulatoarele Firebase (Auth + Database)                 |
| `npm run dev:emulator` | jocul conectat la emulatoare                                     |
| `npm run test:rules`   | testele end-to-end ale regulilor și sincronizării, pe emulatoare |
