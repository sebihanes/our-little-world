# Our Little World: idei de îmbunătățire și roadmap

Analiză făcută din perspectiva unui cuplu care vrea să petreacă sute de ore împreună în joc
(game design, pixel art, gameplay, UX, QA).

## Ce am observat

**Ce funcționează deja bine:** farming, gathering, crafting, construcții, animale, pescuit, niveluri,
ciclu zi/noapte, vreme, o hartă mare cu regiuni.

**Ce lipsește pentru un cuplu:**

1. **Jocul nu e încă „despre doi”.** Aproape tot se poate face singur. Partenerul e doar o altă figurină
   pe hartă, iar singurul gest de afecțiune sunt 4 emote-uri.
2. **Nu există legături asincrone.** Cuplurile au programe diferite. Când unul intră și celălalt nu e
   online, nimic nu-i arată că partenerul a fost acolo sau s-a gândit la el.
3. **Nu există ritualuri.** Nimic nu te cheamă înapoi zilnic și nimic nu marchează timpul petrecut
   împreună: zile, aniversări, sărbători.
4. **Nu există amintiri.** Sute de ore de joc, dar nimic nu se colecționează și nimic nu se poate păstra
   (un album, o poză).
5. **Lumea nu surprinde.** Fiecare noapte arată la fel; nu există evenimente rare pe care să le prinzi
   împreună.
6. **Pe hartă e greu să vă găsiți.** Minimapul ajută, dar pe ecran nu vezi încotro e partenerul.

## Evaluarea ideilor

Notele merg de la 1 la 5. Pentru „Dificultate” și „Firebase”, 1 înseamnă ușor sau ieftin, iar 5 greu sau
scump.

| #  | Idee | Distracție | Originalitate | Rejucabilitate | Impact vizual | Dificultate | Firebase |
|----|------|:-:|:-:|:-:|:-:|:-:|:-:|
| 1  | **Scrisori de dragoste cu cadouri atașate** (cutia poștală) | 5 | 4 | 5 | 3 | 3 | 1 |
| 2  | **Zile împreună + coș-cadou zilnic la ușă** | 4 | 3 | 5 | 3 | 2 | 1 |
| 3  | **Gesturi de cuplu: îmbrățișare, pupic, dans**, cu efect comun când sunteți aproape | 5 | 4 | 4 | 5 | 2 | 1 |
| 4  | **Nivel de legătură (Bond)**: crește când stați împreună și deblochează gesturi și efecte | 5 | 4 | 5 | 4 | 3 | 1 |
| 5  | **Busola partenerului + „Cheamă-mă”** | 4 | 3 | 4 | 3 | 2 | 1 |
| 6  | **Stele căzătoare și dorințe** (aceleași pentru amândoi, deterministe) | 5 | 5 | 5 | 5 | 3 | 1 |
| 7  | **Calendar de sărbători reale** (zăpadă în decembrie, beculețe, Revelion, Valentine's, Halloween) | 5 | 4 | 4 | 5 | 3 | 1 |
| 8  | **Mod foto „Polaroid”** cu dată și nume, descărcabil | 4 | 4 | 4 | 4 | 2 | 1 |
| 9  | **Aniversări ale lumii** (1 săptămână, 1 lună, 100 de zile...) cu artificii | 4 | 4 | 3 | 5 | 2 | 1 |
| 10 | **Albumul amintirilor** (colecție comună de descoperiri, cu recompense) | 4 | 3 | 5 | 3 | 3 | 1 |
| 11 | Curcubeu după ploaie | 3 | 2 | 3 | 5 | 1 | 1 |
| 12 | Pisică/cățel care te urmează | 5 | 2 | 4 | 4 | 4 | 2 |
| 13 | Ținutul de mână în mers (urmărire sincronizată) | 5 | 4 | 3 | 4 | 5 | 3 |
| 14 | Mesaj în sticlă pe plajă, zilnic | 4 | 3 | 4 | 3 | 2 | 1 |
| 15 | Fântâna dorințelor (arunci o monedă și primești o binecuvântare) | 3 | 3 | 3 | 3 | 2 | 1 |
| 16 | Lampioane înălțate pe cer, vizibile pentru amândoi | 4 | 4 | 2 | 5 | 3 | 2 |
| 17 | Cronica „Povestea noastră” (timeline automat al momentelor) | 4 | 4 | 3 | 2 | 3 | 2 |
| 18 | Provocări săptămânale de cuplu | 4 | 2 | 5 | 2 | 3 | 1 |
| 19 | Gătit în doi (rețete care cer două persoane) | 4 | 4 | 3 | 3 | 4 | 2 |
| 20 | Picnic pe pătură (vă așezați, cer înstelat) | 4 | 3 | 2 | 4 | 3 | 1 |
| 21 | Instrumente muzicale și jam session | 4 | 4 | 3 | 3 | 4 | 2 |
| 22 | Om de zăpadă construit iarna | 4 | 3 | 2 | 4 | 3 | 1 |
| 23 | Concurs de flori / grădină premiată în sat | 3 | 3 | 3 | 3 | 3 | 1 |
| 24 | Cosmetice (pălării, coronițe) câștigate prin joc | 4 | 2 | 4 | 4 | 4 | 1 |
| 25 | Muzică ambientală procedurală care urmează ora zilei | 4 | 3 | 5 | 1 | 3 | 1 |
| 26 | Constelații descoperite noaptea | 3 | 4 | 3 | 4 | 3 | 1 |
| 27 | Fotografii păstrate în cloud | 3 | 2 | 3 | 3 | 3 | 5 |
| 28 | Licurici prinși în borcan (decorațiune) | 4 | 3 | 3 | 4 | 3 | 1 |
| 29 | Comori ascunse săpate cu sapa, zilnic | 4 | 3 | 4 | 3 | 3 | 1 |
| 30 | Ploaie de stele (eveniment rar, o dată pe săptămână) | 5 | 4 | 4 | 5 | 2 | 1 |
| 31 | Urme de pași în zăpadă / pe nisip | 3 | 3 | 2 | 4 | 3 | 1 |
| 32 | Zmee înălțate pe pajiște când bate vântul | 3 | 3 | 2 | 4 | 3 | 1 |

## Cele 10 alese

Am ales ideile cu cel mai mare raport între bucurie și cost, care se potrivesc arhitecturii existente
(`GameSystem`, `transactWorldState`, panouri React, reguli testate). Niciuna nu introduce costuri: datele
noi au zeci de octeți, iar efectele vizuale sunt calculate local.

1. **Scrisori de dragoste cu cadouri** (#1)
2. **Zile împreună + coș-cadou zilnic** (#2)
3. **Gesturi de cuplu** (#3)
4. **Nivelul legăturii (Bond)** (#4)
5. **Busola partenerului + Cheamă-mă** (#5)
6. **Stele căzătoare și dorințe**, inclusiv ploaia de stele săptămânală (#6, #30)
7. **Sărbători reale + curcubeu** (#7, #11)
8. **Mod foto Polaroid** (#8)
9. **Aniversările lumii cu artificii** (#9)
10. **Albumul amintirilor** (#10)

## Roadmap intern

| Etapă | Conținut | Date noi în Firebase |
|---|---|---|
| 1 | Fundația „Couple”: zile împreună, cadoul zilnic, nivelul legăturii | `state/days`, `state/bond` |
| 2 | Gesturi de cuplu, aura „împreună”, busola, chemarea | tipuri noi de emote |
| 3 | Scrisori cu cadouri | `state/letters` |
| 4 | Cerul: stele căzătoare, dorințe, ploaia de stele | `state/wishes` |
| 5 | Sărbători, zăpadă, beculețe, curcubeu, aniversări, artificii | — |
| 6 | Albumul amintirilor | `state/album`, `state/albumClaims` |
| 7 | Mod foto Polaroid | — |
| 8 | Teste pentru reguli, build, documentație, publicare | — |

### Principii respectate

- **Fără costuri:** totul rămâne pe planul gratuit Spark. Evenimentele de pe cer sunt deterministe din
  ceasul serverului, deci nu se scrie nimic ca amândoi să le vedeți.
- **Fără resetări:** lumile existente își păstrează tot. Funcțiile noi pornesc de la zero, peste ce există.
- **Securitate:** fiecare cale nouă are reguli stricte (cine scrie, ce formă au datele, ce nu se mai poate
  schimba) și teste pe emulatoare.
- **Compatibilitate:** până la publicarea regulilor noi, funcțiile care scriu date nu reușesc să salveze,
  dar jocul nu se strică; efectele locale merg oricum.
