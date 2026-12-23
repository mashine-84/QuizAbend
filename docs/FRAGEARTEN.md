# Fragearten: Felder, Server, Anzeige
> Technische Notizen für Claude (Anleitung für Menschen: `LIESMICH.md`). Regeln und Wegweiser stehen in `CLAUDE.md`.

Alle Felder zum Schreiben von Fragen stehen im Fragen-Repo (`FORMAT.md`). Hier steht, wie das Spiel sie umsetzt.

- **Bildausschnitt** (`ausschnitt` → `q.crop`, `aufdecken` → `q.reveal`): Aufdecken nur nach Schnelligkeit (`aufdeckenAktiv()`); nach Schwierigkeit bleibt der Ausschnitt stehen und die Auflösung zoomt in `AUFLOESUNG_ZOOM_S` (3 s). `bildAusschnitt()` in `tv.html` zoomt nur per `transform` (Übergänge inline mit `!important` gegen den Lite-Modus); Auflösung zeigt immer das ganze Bild. Test `node code-pruefung/ausschnitt.js`.

- **Antwortbilder** (`antwortbilder` → `q.answerImages`, `antwortbildnachweise` → `q.answerCredits`): je Antwort ein Foto, am Fernseher als Kacheln (`.ans.bild`, `object-fit: cover`, höchstens 30vw breit, bei 2 Bildern 44vw; deutlich breitere/höhere Bilder wie Logos ganz mit `contain` – `bildPassen()`, Bild bis dahin unsichtbar (`.bereit`), vorgeladene gleich nach dem Zeichnen; nur `.foto` schneidet zu (nicht die Kachel), Avatare oben links, ✓ oben rechts im Foto; 2–4 Bilder, 2 für „Welches ist echt?“); Namen gehen erst bei `reveal` raus (vorher `''`, auch ans Handy), die Bilddateien nur an den Fernseher (`viewFor`); Mischen über eine Permutation in `prepareQuestion()`. Test `node code-pruefung/antwortbilder.js`.

- **Reihenfolge** (`reihenfolge` → `kind` `order`, `q.order`/`q.values`, gemischt `q.items` + `q.solution` (Platz → Index), Antwort `order`, `oben`/`unten` → `q.top`/`q.bottom`): Auflösung Platz für Platz (`stepCount`, `ORDER_STEP_MS`), am Fernseher `orderTV()` – Zeilen rutschen nur per `transform` (Übergang inline mit `!important`); am Handy dieselbe Bedienung wie Zuordnen (`renderOrder()`). Test `node code-pruefung/reihenfolge.js`.

- **Wer oder was bin ich?** (`werbinich`/`loesung`/`vorschlaege` → `kind` `wer`, `q.hints`, `q.pool` = Vorschläge + Lösungen der anderen Wer-Fragen im Paket, alphabetisch): `werHinweis()` rechnet den sichtbaren Hinweis aus der Fragezeit (`WER_HINWEIS_MS` je Hinweis, auch beim Anhalten richtig), ein 250-ms-Ticker sendet bei jedem neuen Hinweis; Zukünftige Hinweise und die Lösung verlassen den Server erst zur rechten Zeit. Antwort `wahl` (Index in `q.pool`) + `hinweis`; Punkte `werPunkte()` (1000…200 bzw. 3/2/1), falsch 0. Fernseher `werTV()`, Handy `renderWer()`/`werLive()` (frischt nur den Kopf auf, das Suchfeld bleibt). Test `node code-pruefung/werbinich.js`.

- **Was passiert gleich?** (`aufloesung` → `q.videoEnde`, Sekunden 1–30, nur mit `video`): vor der Frage stoppt das Video `videoEnde` Sekunden vor Schluss (`renderVideo()` in `tv.html` pausiert selbst und meldet `ended`), nach `votes` läuft das Ende als zweite `media`-Phase (`state.nachspiel`, `revealMitNachspiel()`, `mediaFertig()`), danach `reveal`. Label „Was passiert gleich?“ (🎬), Anleitungs-Merkmal `nachspiel`. Test `node code-pruefung/aufloesungsvideo.js`.

- **Karten** (Geografie-Fragen, `kind` `pin`/`land`; Pin mit `naechster` = „Wer kommt am nächsten ran?“ ohne Kreis, `pinNaechste()` im Server, Test `node code-pruefung/naechster.js`): `public/karte.js` (Fernseher + Handy), Daten `public/karten/*.json`, erzeugt mit `node karten/erzeugen.js` – nichts davon braucht Internet.

## 📋 Top-Liste
- **Top-Liste** (`kind` `liste`, Felder `liste`/`top`/`vorschlaege`, Einstellung `liste.on`): nicht im normalen Mix, `listeEinsetzen()` setzt eine an die vorletzte Stelle; alle tippen gleichzeitig (Entwürfe `/api/liste` → `state.entwuerfe`; Gebote am Fernseher erst ab `votes` (`LISTE_GEBOTE_MS`), vorher nur wer abgegeben hat, abschicken `/api/answer`, Vorschläge alphabetisch ohne Rang über `/api/liste/vorschlaege`, Positionen dort ≠ `q.items`; das Handy sortiert die Treffer nach Güte – Name genau/Anfang/späteres Wort vor Zweitnamen, `trefferRang()`, auch bei Wer bin ich),
- `listeAuswerten()`/`scoreListe()` (höchstes Gebot, alles richtig = Gebot × `LISTE_PUNKTE`, sonst alle anderen die Hälfte), Aufdecken als Schritte (`stepCount`, Richtige zuerst), feste Zeit `LISTE_TIME_MS` (kein ×3);
- Test `node code-pruefung/topliste.js`.

## Bild neben den Antworten (Breite)
`bildBreite()` in `tv.html` gibt der Bildspalte nur so viel Platz, wie das Bild bei der vorhandenen Höhe braucht (Hochformat schmal, mindestens 20 %); den Rest bekommen Antworten, Schätzliste oder Säulen. Nie mehr als die Hälfte, auch bei breiten Bildern (Reihenfolge, Richtig/falsch: 42 %). Einmal je Frage gesetzt, damit bei der Auflösung nichts springt. **Zuordnen mit Bild daneben gibt es nicht** (kein Platz für Bild, Paare und Antworten): Der Server und `pruefen.js` melden einen Fehler; als Merkbild oder mit Video geht es.

Schätzliste: Einheiten, die ein Wort sind („Minuten“, „Folgen“), stehen nur bei der richtigen Zahl (`zeilenEinheit()`), kurze (m, km/h, Mio. €) auch in den Zeilen. Mit Bild und ab 7 Spielern `.voll` (niedrige Zeilen), ab 5 Avataren auf einer Kachel `.viele` (kleiner, zwei Reihen zu vier). Der Kasten „Richtig“ hat seinen Innenabstand schon, bevor er grün wird – sonst rutscht die Liste bei der Auflösung nach unten.
