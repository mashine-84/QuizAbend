# 🏠 Hauptmenü und 💾 Spielstände

**Wozu:** heute zu Hause mit Freunden, morgen Pub-Quiz mit anderen Leuten – ohne dass sich Bestenliste und gespielte Fragen mischen (statt eines Logins, Dez. 2026).

## Spielstände (`spielstaende.js`)
- 6 Plätze. Je Platz eigene `einstellungen.json`, `verlauf.json`, `bestenliste.json`, `abend.json`, `pubquiz.json` (Liste `DATEIEN`). **Platz 1 = Hauptordner** (alles, was es vor dem Hauptmenü gab, ohne Umzug), Platz 2–6 = `spielstaende/<Nr>/`. Verzeichnis: `spielstaende.json` (`aktiv`, Namen, Kurzinfo für die Liste).
- **Neue Datei, die zum Spielstand gehört:** Pfad immer über `spielstaende.pfad('…')` und bei jedem Zugriff neu fragen (nie als Konstante merken), in `DATEIEN` eintragen, in `standWechseln()` (server.js) neu laden.
- **Für alle gleich:** Ton (`settings.sound` wird beim Wechseln mitgenommen), Hue, Netzwerk, Spotify, Host-PIN, Fragen-Quelle, Meldungen.
- „Neues Spiel“ übernimmt Blöcke, Pakete usw. des vorher geladenen Spielstands, nur der Modus (normal/Pub-Quiz) wird gewählt.

## Laufendes Spiel fortsetzen (`laufend.json`, je Spielstand)
- `laufendMerken(punkt)` in `server.js` schreibt den ganzen `state` und die Spieler an drei Stellen: `frage` (vor jeder Frage → wird wiederholt), `danach` (ausgewertet → weiter wie nach der Auflösung), `pause` (→ nächster Block). `setPhase('end')`, `startGame()` und „nicht fortsetzen“ löschen die Datei. Technik-Test: nie.
- **Neues im `state`** muss JSON-tauglich sein (keine Map/Set/Funktion); Funktionen wie `next` werden weggelassen.
- „Weiterspielen“/„Spiel laden“ → `spielWiederherstellen()` → Phase **`wieder`** (Fernseher: QR-Code und wer schon zurück ist). Weiter nur, wenn die Spielleitung tippt (`wiederWeiter()`) und mindestens einer da ist.
- Handys kommen mit der alten Kennung (`quizId`) von selbst zurück (`zurueckInsSpiel()`), andere über „Wer bist du?“ (`S.fehlt`, `/api/join` mit dem Namen; nur solange der Spieler nicht verbunden ist) – auch später mitten im Spiel. Fehlt im Pub-Quiz der alte Gamemaster, wird es, wer das Menü bedient hat.
- Test: `node code-pruefung/fortsetzen.js`.

## Hauptmenü
- `menue` in `server.js` liegt über der Lobby (`state.phase` bleibt `lobby`), im Zustand als `S.menue` (`seite` am Handy: `haupt`/`laden`/`neu`, `waehlt`, `staende`). Offen nach jedem Start des Servers, also auch nach „Update holen“; aus der Lobby über ⚙️ › „🏠 Zum Hauptmenü“ (`oeffnen`). Aktionen: `/api/menue` (`menueAktion()`).
- **Fernseher: nur ein Startbild** (Logo), kein Menü, weil man es dort nicht bedienen kann. Solange kein Handy verbunden ist, das auswählen darf (`waehlt` = false): „Am Handy starten“ und die Adresse, im eigenen WLAN mit Netz und Passwort; sonst „Gleich geht's los …“.
- **Handys ohne Namen:** Wer die Seite im Menü öffnet, bekommt eine Kennung in `steuer` (kein Spieler; `person(id)` = Spieler oder `steuer`). `canMenue`: ohne PIN, wer zuerst da ist, mit PIN alle Angemeldeten, auch ohne Krone (wer etwas auswählt, bekommt sie) – ein gemerktes Handy also sofort. Alle anderen sehen „Gleich geht's los“ und darunter „🔑 Mit PIN anmelden“. Beim Beitreten (`/api/join` mit `von`) gehen Krone und Anmeldung mit; bis dahin bleibt die Krone reserviert.
- Ein Spielstart über die Schnittstelle schließt das Menü (so laufen die Prüfungen ohne Menü).
- Test: `node code-pruefung/spielstaende.js`.
