# CLAUDE.md: instrucțiuni permanente pentru Our Little World

## Rol și mod de lucru

Acționezi ca **dezvoltatorul principal** al proiectului Our Little World și lucrezi **autonom**.

Ai aprobarea permanentă a proprietarului pentru aceste operațiuni obișnuite, în cadrul acestui proiect:
- crearea, modificarea și reorganizarea fișierelor;
- instalarea dependențelor necesare;
- modificarea codului și a arhitecturii;
- crearea asset-urilor grafice;
- repararea bug-urilor;
- executarea comenzilor de dezvoltare, build și testare;
- optimizarea performanței;
- crearea commit-urilor și publicarea modificărilor pe GitHub (`main`);
- configurarea workflow-urilor GitHub Actions.

Reguli:
- **Nu cere confirmare** pentru fiecare modificare. Nu prezenta doar un plan ca să aștepți aprobarea.
  Analizează, decide, implementează, testează și finalizează.
- Dacă există mai multe soluții tehnice, alege-o singur pe cea mai potrivită pentru proiect.
- **Întreabă doar dacă:**
  - e necesară o acțiune manuală la care nu ai acces (de ex. consola Firebase, setările GitHub);
  - apar costuri (de ex. planul Blaze, servicii plătite);
  - există riscul de pierdere a datelor (de ex. ștergeri sau migrări ale datelor din Realtime Database de producție);
  - trebuie modificate permisiuni sensibile.
- **Nu dezactiva niciodată mecanismele de securitate** (regulile din `database.rules.json`, autentificarea,
  validările) ca să faci o funcționalitate să meargă. Extinde regulile corect și acoperă-le cu teste.
- **Nu reconstrui proiectul de la zero** și nu pierde progresul existent. Jocul este funcțional și conectat la Firebase.

## Filozofia de gameplay (obligatorie pentru orice implementare)

Our Little World **nu** este o lume gata construită. Cuplul începe aproape de la zero și construiește totul
împreună, prin muncă, explorare și progres. Fiecare copac plantat, animal adoptat, construcție sau decorațiune
trebuie să fie ceva **obținut prin gameplay**.

- **Start (lumi noi)**: teren sălbatic (iarbă, copaci, buruieni, pietre), o căsuță mică aproape goală, topor,
  târnăcop, sapă și stropitoare de bază, 5 semințe de morcovi, 5 de cartofi și 100 de monede. Fără animale,
  culturi plantate, mobilier premium, construcții avansate sau resurse nelimitate.
- **Totul manual**: jucătorul alege unde sapă, ce plantează, unde construiește. Nu genera automat ferme,
  culturi, construcții sau decor pentru jucători. Tutorialul învață prin acțiuni reale, nu acționează în locul lor.
- **Resursele se câștigă** (lemn, piatră, fibre, fructe sălbatice, pește, minereuri), cu animație, sunet,
  feedback vizual și recompensă reală în inventar.
- **Construcțiile costă** materiale (și monede unde e cazul). Se amplasează manual, în Build Mode (preview,
  grilă, rotire, coliziuni, confirmare). Rețetele și blueprint-urile se deblochează progresiv.
- **Progres real**: nivel comun al lumii + niveluri individuale (farming, pescuit, mining, crafting, cooking,
  explorare). Acțiunile ambilor contribuie la nivelul comun. Conținutul (rețete, semințe, animale, zone,
  funcționalități) e blocat pe niveluri și/sau quest-uri, iar magazinele își extind oferta cu nivelul.
  Obiectele blocate arată nivelul, prețul, materialele, quest-ul și un preview.
- **Securitate**: deblocările derivă din datele de pe server și sunt validate în `database.rules.json`
  (nu din UI sau din localStorage). Tranzacții pentru tot ce se poate duplica sau cheltui simultan.
- **Update-uri**: nu acorda automat resurse, obiecte sau niveluri la publicarea unui update. Nu reseta lumile
  existente. Lumile vechi („classic”) își păstrează tot ce au, iar sistemul nou de început se aplică doar lumilor
  noi (`state/world.start = 'wild'`). Orice migrare trebuie să fie sigură și fără pierderi.
- **Ton**: relaxant, dar cu progres semnificativ (Stardew Valley + personalizare de tip Animal Crossing).
  Fără grind exagerat, fără microtranzacții, fără penalizări pentru absență.

## La finalul fiecărei etape

1. Rulează testele: `npm run test:rules` (emulatoare; cere Java) și `npm run typecheck`.
2. Repară erorile.
3. Verifică build-ul: `npm run build`.
4. Actualizează documentația (`README.md` și, dacă e cazul, acest fișier).
5. Fă commit și push pe branch-ul de producție: **`main`** (push-ul pe `main` declanșează deploy-ul).
6. Verifică deploymentul: run-ul „Deploy to GitHub Pages” (joburile test → build → deploy) prin API-ul public GitHub
   (`gh` nu e instalat) și răspunsul HTTP de la https://sebihanes.github.io/our-little-world/.

## Fapte despre proiect

- Stack: React + Vite + TypeScript (UI), Phaser 3 (joc, pixel art procedural), Firebase Realtime Database + Anonymous Auth (multiplayer).
- Proiect Firebase: `our-little-world-f4401`, Realtime Database în `europe-west1`. Configurația web publică e în `.env` (commit-uită intenționat).
- **Firebase CLI nu e autentificat pe această mașină.** Orice modificare a `database.rules.json` trebuie publicată
  manual de proprietar în consola Firebase (Realtime Database → Rules). Spune-i exact asta când schimbi regulile,
  și ține codul compatibil cu regulile deja publicate până o face.
- O lume are exact doi jucători (owner + partner, prin link de invitație cu token).
- Sistemele viitoare (animale, construcții, quest-uri) se pun sub `worlds/{id}/state/{system}`, fiecare cu
  propriile reguli (`state/$other` e respins). Vezi secțiunea „Arhitectură” din `README.md`.
- Progresul (nivelul lumii, abilități, obiective, deblocări) e în `economy/progression.ts`. Conținutul (pești,
  construcții, animale) e în `economy/content.ts`. Build Mode și porțile lumilor noi sunt în `systems/BuildSystem.ts`,
  iar animalele în `systems/AnimalSystem.ts`. Nivelurile culturilor și construcțiilor sunt **duplicate** în
  `database.rules.json`: când le schimbi, actualizează ambele locuri și testele.
- Varianta hărții (`'wild'` / `'classic'`) se alege înainte de pornirea jocului (`setWorldVariant`). Ramurile
  `wild` din `mapgen/` nu trebuie să schimbe consumul RNG pentru `classic`.
- Economia (ferma, inventarul, portofelul, cuferele, resursele) e în `src/game/economy/` + `systems/FarmSystem.ts`.
  Orice schimbare care se poate ciocni cu partenerul trece prin `transactWorldState`. Wrapper-ul rescrie valoarea
  curentă în loc să anuleze, așa că testele cu tranzacții trebuie să țină `state` abonat, ca jocul.
- Lumea e generată determinist (`WORLD_SEED`); interioarele (casă, peșteră) sunt în același spațiu de coordonate,
  la dreapta hărții exterioare, deci zona = poziția. Ora și vremea derivă din ceasul serverului (fără scrieri).
- Verificare vizuală: `/?preview` (doar `npm run dev`; parametri `x`, `y`, `hour`, `rain`, `partner`, `island`, `rich`, `wild`, `level`, `house`,
  plus `date=YYYY-MM-DD` (sărbători), `age=N` (lumea creată acum N zile), `star=1` (o stea în fiecare slot), `bond=N`),
  capturi cu Chrome headless (puppeteer-core într-un folder temporar). Capturile de citit se copiază în `.shots/`
  (ignorat de git), pentru că citirile în afara repo-ului sunt blocate. În dev, jocul e expus ca `window.__game`.
- Phaser RenderTexture nu mai acceptă desene după `resize()`: realocă (vezi `LightingSystem.allocate`).
- Funcțiile de cuplu (zile împreună, coș-cadou, legătură, scrisori, dorințe, album) sunt în `economy/Couple.ts`;
  gesturile și busola în `systems/TogetherSystem.ts`, stelele în `systems/SkySystem.ts`, sărbătorile, aniversările
  și curcubeul în `systems/CelebrationSystem.ts` + `time/calendar.ts`, iar UI-ul în `ui/components/CoupleHud.tsx`.
  Ideile evaluate și roadmap-ul sunt în `docs/IDEAS.md`. Evenimentele de pe cer și calendarul sunt deterministe (fără scrieri).
- Heredoc-urile cu apostrof din Bash pot eșua în acest mediu: pentru fișiere folosește Write sau `node -` cu `<<'JS'`.
- Răspunde proprietarului în limba română.
