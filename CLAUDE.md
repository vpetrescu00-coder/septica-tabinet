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
| `ui.js` | Interfața, rețeaua, mesele, cronometre, mesaje, deconectare |
| `build.py` | Asamblează totul în `site/index.html` |
| `site/` | Ce se urcă pe internet: `index.html`, `sw.js`, `manifest.webmanifest`, pictograme, `CITESTE.txt` |
| `test_engine.js`, `test_tab.js` | Simulări de reguli (Node) |
| `e2e*.py` | Teste în browser (Playwright, Chrome), pe modul de probă `?demo=1` |

Comenzi: `python3 build.py` · `node test_engine.js` · `node test_tab.js` · `python3 e2e.py` (și e2e2…e2e5).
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

- Netlify: `classy-sable-aa22d2.netlify.app` (varianta curentă) și `effervescent-daffodil-5099aa.netlify.app` (variantă veche).
  Probleme: insigna „Powered by Netlify” acoperă butoanele de jos; update-ul peste același site nu e clar în interfața nouă.
- Plan: mutare pe GitHub Pages (repository public, fișierele din `site/` în rădăcină, Settings → Pages → ramura `main`).

## De făcut

1. Mutarea pe GitHub Pages (utilizatorul are cont GitHub).
2. Curățarea automată a meselor vechi din Firebase (cere o regulă nouă de citire/ștergere).
3. Opțional: animație la Tabinet când cineva ia cărți; pachet Android prin PWABuilder.
4. Netestat pe Firebase real: prezența/deconectarea, sunetul și vibrația pe telefon.
