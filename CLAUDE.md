# Șeptică și Tabinet — site de jocuri de cărți

Site static (un singur `index.html` generat) cu două jocuri românești de cărți: Șeptică și Tabinet.
Joc cu boți local sau online cu prietenii, prin mese cu cod de 4 litere. Interfața e în română.

## Structură

| Fișier | Rol |
|---|---|
| `shell.html` | Scheletul paginii: ecrane (home, lobby, game), panouri (reguli, setări, rezultat, închis), configurația Firebase |
| `_css.txt`, `extra.css` | Stiluri (baza + adăugiri). Tokenuri în `:root`: masă albastră, in crem, roșu, muștar |
| `_svg.txt` | Simbolurile culorilor (pică, inimă, romb, treflă) |
| `engine.js` | Regulile de Șeptică + bot (`Engine`) |
| `tabinet.js` | Regulile de Tabinet + bot (`Tab`) |
| `toci.js` | Regulile de Toci + bot (`Toci`); test: `node test_toci.js` |
| `ui.js` | Interfața, rețeaua, mesele, cronometre, mesaje, deconectare |
| `build.py` | Asamblează totul în `site/index.html` |
| `site/` | Ce se urcă pe internet: `index.html`, `sw.js`, `manifest.webmanifest`, pictograme, `CITESTE.txt` |
| `test_engine.js`, `test_tab.js` | Simulări de reguli (Node) |
| `e2e*.py` | Teste în browser (Playwright, Chrome), pe modul de probă `?demo=1` |

Comenzi: `python3 build.py` (pe Windows: `py -3 build.py`) · `node test_engine.js` · `node test_tab.js` · `node test_toci.js` · `python3 e2e.py` (și e2e2…e2e5).
`site/index.html` e generat: se modifică sursele, apoi se rulează `build.py`.

## Regulile casei (cerute de utilizator)

Șeptică:
- 2, 3, 4 sau 6 jucători; în 5 nu se joacă. 4 cărți în mână, se trage pe rând până la 4.
- Taie cartea de aceeași valoare cu prima din levată sau un 7. Cine a deschis poate continua cu o carte care taie.
- În 3 și în 6 se scot doi optari (30 de cărți), iar ceilalți doi taie ca șeptarii.
- În 4: 2 contra 2. În 6: 3 contra 3 (locuri alternate). În 3: fiecare pentru el.
- Punctaj: fiecare 10 și As = 1 punct, 8 în total; ultima levată nu aduce puncte; se poate termina egal.
- Tragerea din pachet se face cu apăsare pe pachet (opțional automat, din Setări).
- Mod „Chaos”: toate cărțile se împart de la început (16 / 10 / 8 / 5 cărți), fără pachet.

Tabinet:
- 2, 3 sau 4 jucători (în 4: 2 contra 2). 52 de cărți, 4 pe masă, câte 6 în mână; în 3, ultima împărțire e de câte 4.
- Valori: 2–10, valet 12, damă 13, rege 14, as 1 sau 11. Luatul nu e obligatoriu; se pot lua mai multe grupe.
- Puncte: A, K, Q, J, 10 = 1; 10 de romb = 2; 2 de treflă = 1; cele mai multe cărți = 3 (la egalitate nimeni); tablă = 1.
- Ultima carte a turei nu face tablă. Cărțile rămase merg la ultimul care a luat (alegere a asistentului, neconfirmată de utilizator).

Toci (adăugat 2026-12-03):
- 2–6 jucători, fiecare pentru el. 52 de cărți fără jokeri, pachetul în mijloc; fiecare trage câte o carte pe rând.
- Zona principală: un singur șir A→K (orice culoare); după K se strânge și reîncepe cu As. Are întâietate: dacă o carte merge acolo, trebuie pusă acolo.
- Cartea trasă se poate pune pe mini-pachetul altui jucător doar dacă e cu unu mai mare decât cartea lui de sus. Altfel merge pe pachetul tău și trece rândul.
- După ce se golește pachetul din mijloc, fiecare își întoarce pachetul propriu și trage din el (de jos în sus), după aceleași reguli; când se termină, îl întoarce din nou (confirmat de utilizator).
- Câștigă primul care rămâne fără nicio carte (în simulări, 100% din partide se termină așa).
- Alegeri ale asistentului, neconfirmate de utilizator: după o carte pusă în zona principală sau pe altul tragi din nou;
  pe alții se pune doar cartea abia trasă (cea de pe pachetul tău merge doar în zona principală — altfel doi jucători își pasau aceeași carte la nesfârșit);
  plasă de siguranță: dacă nimic nu ajunge în zona principală timp de 2× numărul de cărți rămase, câștigă cel cu cele mai puține cărți.
- Starea: `piles` = teancul la vedere al fiecăruia, `own` = pachetul propriu întors (după golirea pachetului din mijloc).

Comune:
- Boți (normali / ușori), adăugați de gazdă până la locurile maxime (6 la Șeptică, 4 la Tabinet).
- Online: timp limită 30 s pe mutare, apoi joacă un bot mutarea aceea.
- Deconectare: 15 s de revenire; în 2 jocul se închide, altfel locul îl ia un bot (jucătorul își reia locul dacă revine).
- Echipe evidențiate: crem = echipa ta, roșu = adversarii. Mesaje rapide, sunet/vibrație la rând, confirmare la „Ieși”.
- Meci: Șeptică până la 2/3/5 partide; Tabinet până la 51/101 puncte. „Amestecă echipele” la final.
- Respinse de utilizator: buton „ultima levată”, semne între coechipieri, puncte pentru ultima levată.

## Online

- Firebase Realtime Database, proiect `septica-ee0da` (plan Spark). Configurația e în `shell.html` (`FIREBASE_CONFIG`) și e publică prin natura ei.
- O masă = `rooms/<COD>` cu `{ v, json, p }`: `json` e starea mesei serializată, `p/<idJucător>` e prezența (ștearsă de server la deconectare).
- Toate mutările sunt tranzacții pe nodul mesei, cu `mv` (numărul mutării) ca gardă de idempotență. Orice client poate declanșa mutările boților, strânsul levatei și timpul limită.
- Regulile bazei de date sunt în `site/CITESTE.txt`. Mesele vechi nu se șterg automat.
- Limită cunoscută: cărțile tuturor stau în baza de date, deci un trișor tehnic le poate citi. Acceptat pentru joc între prieteni.
- `ui.js` are trei „rețele” cu aceeași interfață: `memoryNet` (joc cu boți), `demoNet` (`?demo=1`, localStorage, pentru teste), `firebaseNet`.

## Găzduire

- **GitHub Pages (principal):** https://vpetrescu00-coder.github.io/septica-tabinet/ — repo public `vpetrescu00-coder/septica-tabinet`.
  Pages servește ramura `gh-pages`, care conține doar fișierele din `site/`. Workflow-ul `.github/workflows/pages.yml`
  copiază automat `site/` pe `gh-pages` la fiecare push pe `main` care schimbă ceva în `site/`.
- Netlify (vechi, nu se mai actualizează): `classy-sable-aa22d2.netlify.app`, `effervescent-daffodil-5099aa.netlify.app`.

## Actualizări — le face asistentul (cerut de utilizator)

Utilizatorul a cerut ca asistentul să facă de acum toate actualizările, cap-coadă:
1. Modifică sursele, rulează `python build.py`, apoi testele relevante (`node test_engine.js`, `node test_tab.js`, `e2e*.py` dacă e cazul).
2. Commit pe `main` cu autorul `vpetrescu00-coder <339201876+vpetrescu00-coder@users.noreply.github.com>` (deja în config-ul local al repo-ului; nu folosi emailul personal).
3. Push pe `origin main`. Git din linia de comandă nu are credențiale; push-ul se face din **GitHub Desktop** (unde utilizatorul e logat):
   butonul „Push origin”. Dacă `gh auth status` arată că e logat, se poate și `git push`.
4. Verifică după 1–2 minute că site-ul are versiunea nouă și spune-i utilizatorului linkul.
- Nu actualiza în timpul unei partide; dacă se schimbă formatul stării mesei (`json`), anunță utilizatorul că toți trebuie să dea reload.

## De făcut

1. ~~Mutarea pe GitHub Pages~~ — făcut.
2. Curățarea automată a meselor vechi din Firebase (cere o regulă nouă de citire/ștergere).
3. Opțional: animație la Tabinet când cineva ia cărți; pachet Android prin PWABuilder.
4. Netestat pe Firebase real: prezența/deconectarea, sunetul și vibrația pe telefon.
