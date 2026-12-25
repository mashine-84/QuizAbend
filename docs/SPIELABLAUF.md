# Spielablauf (`server.js`)
> Technische Notizen für Claude (Anleitung für Menschen: `LIESMICH.md`). Regeln und Wegweiser stehen in `CLAUDE.md`.

## Phasen
`lobby → [handys] → ident (Opener) → opening (Intro) → block → [risk] → intro → [media | preview] → question → [special] → votes → reveal → … → scores → pause → ident → block … → scores → [tiebreak] → end`.

- `setPhase(phase, ms, next)`, `advance()` = überspringen.
- Anleitung (`anleitung.json`, `/api/anleitung`) ist keine eigene Phase, sondern liegt über der Lobby (`anleitung` im Server, `S.anleitung` in den Clients).
- Start aus der Lobby erst, wenn alle verbundenen Spieler „bereit“ sind (`/api/bereit`, `allReady()`; wird bei jedem Spielstart zurückgesetzt).

## Anhalten, Weiter, Handy kurz weg (Test `node code-pruefung/spielablauf.js`)
- **Fortsetzen** (`unfreeze()`): `phaseMs` bleibt die ursprüngliche Länge (viertes Argument von `setPhase()`), `answerEnds`, `startedAt` und die Zeiten gegebener Antworten (`at`) wandern um die Pause mit – sonst gibt es Extrapunkte.
- **Handy weg:** Eine Frage endet erst, wenn es `WEG_FRIST_MS` (5 s) weg ist (`nochDa()`, `wegPruefen()`), nie bei angehaltenem Spiel (`allAnswered()`).
- **„Weiter“** schickt `phase` und `qNum` mit; passt das nicht mehr zum Stand, ignoriert der Server es (Doppeltipp). Ohne die beiden Felder (Tests, API) gilt es immer.
- **Wer geht:** Lobby nach `LOBBY_AWAY_MS` (15 min), wer im Spiel gegangen ist, nach dem Wechsel in die Lobby bzw. beim nächsten Start (`wegAufraeumen()`).
- **Fehler im Ablauf:** `weiterSicher()` – auch „Frage auflösen“ im Pub-Quiz läuft darüber.

## Rechte
Rechte: `canLead(id)` (Spiel leiten) und `canTech(id)` (Raum & Technik) in `server.js` – ohne Host-PIN der 👑 (`vipId()`; wer kurz weg ist – App gewechselt –, behält die Krone `VIP_WEG_MS` = 3 min, sonst würde im Pub-Quiz ein Team zum Gamemaster), mit PIN je nach Schutz nur Angemeldete (`/api/pin`, `host.json`). Angemeldete ohne 👑 behalten `canTech` und sehen das ⚙️ (Lobby: „Raum & Technik“) – so gewollt; Mitspieler ohne beides sehen es nie (`hostBtn` in `play.html`).

## Fragen ziehen, werten, melden
- Fragen ziehen: `buildGame()` mit `pickNext()` aus `fragenmix.js` (Würze-Art nie doppelt, Einstieg Quizfrage, Finale Schätzfrage; jede Bilddatei nur einmal je Spiel (`ohneGleichesBild()`, auch beim Neu-Würfeln im Plan); Verlauf (`fresher`) vor Schwierigkeit und Art; Beschreibung LIESMICH.md „Fragen-Mix“, Test `node code-pruefung/fragenmix.js`).
- Risikofrage (`risk`, Einstellung `risk.on`): `pickRisk()` wählt beim Spielstart eine Auswahl-/Länderfrage ab ★★ (exponentiell spät), `applyRisk()` wertet ±, `/api/aussetzen`.
- Fragen melden: `meldungen.js` (`/api/melden` bei Auflösung/Rangliste, Liste und Textdatei `/api/meldungen[.txt]` für `canLead`, gespeichert in `meldungen.json`), Test `node code-pruefung/meldungen.js`.
- Antworten heißen A–D (`SHAPES`), Farben je Kachel über `.c0`–`.c3` (`--k`/`--kd`/`--kt`), Lampenfarben in `hue.js` (`ANSWER`).

## Rückblick (nach der Siegerehrung)
**Rückblick** nach der Siegerehrung (in der Phase `end`, `state.rueckblick.folie` 0 = Siegerehrung, 1 = Verlauf, 2 = Momente; automatisch nach `RB_SIEGER_MS`/`RB_FOLIE_MS`, blättern `/api/rueckblick` für `canLead`, `action` `weiter`/`zurueck`/`folie` (0–2); der Pub-Quiz-Gamemaster hat dafür drei Kacheln `rbKacheln()` auf Handy und Tablet): `rueckblickNotieren()` schreibt je Frage `state.rbLog`, `rueckblick.js` rechnet Verlauf, Momente, Zahlen und je Spieler `meinAbend` (nur ans eigene Handy); Test `node code-pruefung/rueckblick.js`.

## Ewige Bestenliste
`bestenliste.js` (je Spielstand eine, `docs/SPIELSTAENDE.md`; gespeichert in `bestenliste.json` – nie committen): `bestenlisteEintragen()` beim Wechsel nach `end` (einmal je Spiel, nicht im Technik-Test, abgebrochen erst ab der Hälfte), Spieler über den Namen (klein geschrieben). Im View `S.bestenliste` (Lobby, Siegerehrung), Zurücksetzen `/api/bestenliste` (`canLead`, Lobby). Test `node code-pruefung/bestenliste.js`.
