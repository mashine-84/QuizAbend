# Pub-Quiz-Modus
> Technische Notizen für Claude (Anleitung für Menschen: `LIESMICH.md`). Regeln und Wegweiser stehen in `CLAUDE.md`.

## Steuerung durch den Gamemaster
- Pub-Quiz-Modus: Host steuert „Frage auflösen“/„Nächste Frage“ (`locked`); sein Handy bekommt über `hostSolution()` Lösung, `info`, ab `locked` die Antwortliste (`antworten`, `antwortText()`) und die nächste Frage (`naechste`, nach der Auflösung im Weiter-Knopf); Spieler und Fernseher bekommen `info` im Pub-Quiz nicht (Test `node code-pruefung/pub-info.js`).
- **Gamemaster am Tablet** (quer, ab 900 px breit: `istTablet()`, `renderModTablet()`; links Frage/Lösung/Übrigens/Als Nächstes, unten links Sonderaktionen (⚠️/⭐ für die nächste Frage, ⚑ Melden; `#gmakt`), rechts Teams mit Antwortzeit (`zeiten`), Antwort, Punkten der Frage (`gain`), Aufstieg, Team-Lampe (`lampen`) und Zahlen zur Frage; Hochkant und Handy: `renderModerator()` wie bisher).
- **Risiko-/Spezialfrage von Hand** für die nächste Frage (`/api/host` `extra`, `extraSetzen()`/`extrasInfo()`, Knöpfe `extrasKnoepfe()` auf Handy und Tablet): ersetzt die geplante bzw. zufällige, kommt danach nicht noch einmal, Zurücknehmen stellt den Plan wieder her; nur wenn das Extra in den Einstellungen an ist, Risiko nur bei Auswahl/Land; Test `node code-pruefung/gm-extras.js`.

## Teams
Im Pub-Quiz spielen **Teams**: Texte über `S.pub` (Fernseher/Handy), Namen bis 20 Zeichen (`maxName()`), alle Antwortzeiten ×3 (`PUB_ZEIT`; Wer bin ich ×2, Top-Liste ×1; `zeitMs(q)` – für Timer und Tempo nie `q.timeMs` direkt nehmen), eigene Team-Liste in der Bestenliste (`bestenliste.info(teams)`, `eintragen(…, teams)`).

## 📵 Handys weg
- **📵 Handys weg** (nur Pub-Quiz, `settings.pub.handys`, Standard an, im View `S.handysWeg`): `showIdent()` schiebt die Phase `handys` (ohne Zeitlimit – der Gamemaster startet mit „▶️ Los geht's“; `renderHandys()` am Fernseher) nur beim Spielstart vor den Opener, nie im Technik-Test; Licht und Spotify blenden dabei in 6 s herunter (Stream startet mit den Farben aus dem Schnappschuss, `snapRgb()` in `hue.js`; `HANDYS_FADE_MS` in `spotify.js`).
- Vibration/Toast nur bei sichtbarer Seite (sonst beim nächsten Hinsehen).
- In der Pause unten „Handys frei“ (Fernseher `hwFuss()`, Handy `hwPill()`), in der letzten Minute rot; Team-Handys vibrieren und bekommen einen Toast (`handysMelden()`, einmal je Anlass).
- „Pause beenden“ vor der letzten Minute bzw. ohne Zeitlimit → erst `HANDYS_ROT_MS` (10 s) Rest-Pause; Test `node code-pruefung/handys-weg.js`.

## Fragenplan
Fragenplan (`pubPlan`, `/api/plan`; übersteht einen Neustart: `pubquiz.json` über `pubMerken()` bei jedem `broadcast()`, Test `node code-pruefung/pub-merken.js`, der auch prüft, dass `settings.pub` gespeichert bleibt): gilt als verbraucht, sobald eine Frage daraus gespielt wurde (`seit` gegen den Verlauf), Test `node code-pruefung/fragenplan.js`.
- Ein Plan gilt für **eine** Runde (`verbraucht`, unabhängig von der Uhr – die geht am Pi ohne Internet nach). Passt eine Frage nicht mehr zu den Einstellungen (Top-Liste aus, Spotify nicht da), ersetzt `planEnsure()` nur sie; die übrigen Änderungen bleiben. 🎲 zieht keine zusätzliche Top-Liste, ⭐ geht nicht auf eine Top-Liste.
