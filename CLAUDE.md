# QuizAbend – Hinweise für Claude

Deutsches Party-Quiz: Der Fernseher (`public/tv.html`) zeigt das Spiel, die Handys (`public/play.html`) sind die Controller, für 2–8 Spieler. Server: `server.js` (Node.js ohne Abhängigkeiten, SSE). Philips Hue: `hue.js`. Sichere Adresse (https über DuckDNS + Let's Encrypt): `zertifikat.js`. Spotify Connect (Pause/Weiter passend zum Spiel): `spotify.js`. Läuft auf einem **Raspberry Pi 3B im Kiosk-Modus mit 720p**. Bedienungsanleitung für Menschen: `LIESMICH.md`.

## Wegweiser – vor einer Änderung zuerst lesen
| Thema | Datei |
|---|---|
| Phasen, Rechte, Fragen ziehen, Risikofrage, Melden, Rückblick, ewige Bestenliste | `docs/SPIELABLAUF.md` |
| Pub-Quiz: Gamemaster (Handy/Tablet), Teams, „Handys weg“, Fragenplan | `docs/PUB-QUIZ.md` |
| Fragearten: Ausschnitt, Antwortbilder, Reihenfolge, Wer bin ich, „Was passiert gleich?“, Karten, Top-Liste, Bildbreite | `docs/FRAGEARTEN.md` |
| 🏠 Hauptmenü nach dem Einschalten, 💾 Spielstände | `docs/SPIELSTAENDE.md` |
| 🎁 Wrapped am Ende des Abends | `docs/WRAPPED.md` |
| 💾 Speicher und 🌡️ Temperatur des Pi, Fenster „Bist du sicher?“ | `docs/SYSTEM.md` |
| https (DuckDNS, Let's Encrypt) · Spotify | `docs/SICHERE-ADRESSE.md` · `docs/SPOTIFY.md` |

**Neue Notizen** gehören in die passende Datei in `docs/`, nicht hierher. Hier stehen nur Regeln, die für jede Änderung gelten, und Design-Entscheidungen. Was sich verschiebt oder wegfällt, dort im selben PR nachziehen.

**Kurz zum Ablauf:** (Hauptmenü, liegt über der Lobby; nach einem Neustart mitten im Spiel: `wieder`) `lobby → [handys] → ident (Opener) → opening (Intro) → block → [risk] → intro → [media | preview] → question → [special] → votes → reveal → … → scores → pause → ident → block … → scores → [tiebreak] → end`. `setPhase()` wechselt die Phase, `advance()` überspringt. Im Pub-Quiz gelten eigene Zeiten: immer `zeitMs(q)`, nie `q.timeMs`.

## Zusammenarbeit
- **Alles auf Deutsch**: Oberfläche, Kommentare, Commits, PR-Texte.
- **Jede Änderung als eigener PR.** Der Besitzer merged selbst. Ist ein PR noch offen, weitere Commits dorthin; ist er gemerged, neuen Branch von `origin/main` und neuen PR – nie auf einen gemergten Branch pushen.
- Vor dem Coden bei Design-Fragen erst einen Vorschlag zeigen, wenn darum gebeten wird („zeig es mir erst“).
- Der Besitzer **kann** per SSH auf den Pi (PowerShell am PC, Benutzer `gamemaster`), **arbeitet aber lieber ohne**: Änderungen über GitHub, auf den Pi kommen sie mit „Update holen“ am Handy (git pull + Neustart). Alles, was am Pi passieren muss, soll deshalb automatisch laufen und im Protokoll/Einstellungen sichtbar sein. SSH-Befehle nur vorschlagen, wenn es anders nicht geht (z. B. einmalig `setup.sh`, `config.txt`), und dann fertig zum Einfügen.

## Offene Punkte (Backlog)
- Was nicht sofort geht, wird ein **Issue** im passenden Repo (Label **„⏳ Später“**; nur am PC im Browser machbar → **„🖥️ Am PC“**), nicht nur im Chat erwähnen. Erledigt → `Closes #N` im PR (auf Englisch – „Schließt“ erkennt GitHub nicht).
- **Zu Beginn jeder Sitzung** offene Issues von `QuizAbend` und `QuizAbend-Fragen` ansehen (`gh api "repos/mashine-84/<repo>/issues?state=open" --jq '.[]|"#\(.number) \(.title)"'`) und in der ersten Antwort kurz erwähnen – vor allem „🖥️ Am PC“.

## Pi-Grenzen (wichtig für jede UI-Änderung)
- **Lite-Modus** (`html.lite`, auf dem Pi aktiv, im Browser mit `/tv?lite=1`): `html.lite *` schaltet alle Animationen und Transitions ab. Was trotzdem animiert sein soll, braucht eine Ausnahme mit höherer Spezifität und `!important` (Muster: `--an`-Variable mit `.anim`, oder Longhands mit `!important`; Verzögerungen per Inline-Style mit `!important`).
- **Nur `transform` und `opacity` animieren** (GPU). Layout-Animationen (width, grid) nur sparsam und kurz.
- **Ein AudioContext** für alles (HDMI am Pi kann nur einen Stream). Musik über `makeTrack(name)`, Einzeltöne über `shot(track, gain)`. Sich überlagernde Jingles übersteuern → vorher ausblenden.
- **Hue-Bridge**: höchstens ~1 Befehl pro Sekunde für die Gruppe (`groupSend`-Warteschlange). Mit Entertainment-Bereich läuft das Licht vom Opener bis zur Lobby als **Lichtstream** (eigener DTLS-Client `hue-dtls.js`, UDP 2100, 25 Bilder/s, `streamStimmung()` in `hue.js`; Wächter fällt bei Ausfall auf REST zurück; Test `node code-pruefung/hue-dtls.js`). `STREAM_GAMMA = 1` (Bridge korrigiert selbst), Fragelicht `FRAGE_BRI = 40`.
- OLED-Fernseher: feste, helle Elemente vermeiden, wo es geht.
- **Rückmeldungen am Handy** (Einstellungen, Update, Fehler) als **Toast** oben (`toast(text, ok, quelle)`, `toastWeg()`, `alsToast(obj, key)`), keine Kästen im Inhalt; Texte mit „…“ am Ende bleiben stehen, bis die nächste Meldung kommt.
- **Symbole:** Font Awesome Free über `public/icons.js` (erzeugt von `public/icons-erzeugen.py`). Im Code Emojis schreiben – eingetragene Emojis werden beim Anzeigen automatisch getauscht; fehlt eins, in `EMOJI` im Erzeuger eintragen und neu erzeugen. Nur Gesichter bleiben Emojis. Auf farbigen Flächen (rot/grün) das Symbol in Schriftfarbe setzen (`.fa { color: inherit; }`), sonst steht z. B. ❌ rot auf rot. Direkt: `ic('spotify', '#1DB954')`. Avatare sind im Code Emojis, angezeigt als Bilder aus Noto Color Emoji (`public/avatare/<codepoint>.png`, erzeugt mit `public/avatare/erzeugen.py`; `public/avatare.js` tauscht sie auf Fernseher und Handy) – neuer Avatar → dort erzeugen und in `AVATARS` (server.js), `AV` (avatare.js) und `erzeugen.py` gleich eintragen. 36 Avatare (24 Tiere + 12 andere, Dez. 2026): Anmeldung am Handy 6 × 6, am Tablet 9 je Reihe (`.joinform`). Keine gelben Smiley-Gesichter (zu ähnlich) und keine Emojis, die in der Oberfläche schon etwas bedeuten (🧠 💡 👑 ⚡ 🎯 🔥 🍀 🏆 ⭐ 🍺 ☕ …) – `avatare.js` tauscht jedes Avatar-Emoji in Texten gegen ein Bild.
- **Eigenes WLAN (Hotspot) = kein Internet:** Hue, https, Spotify (und alles, was Internet oder das Heimnetz braucht) sind dort abgeschaltet; `hotspot()` im Server.

## Speichern und Fehler
- **Dateien nur über `ablage.js`** lesen und schreiben (`laden()`, `schreiben(datei, text, { sicherung, sofort, mode })`), nie direkt mit `fs.writeFileSync` – sonst ist die Datei nach einem gezogenen Stecker kaputt. Zugangsdaten mit `sicherung: false`, alles mitten im Spiel mit `sofort: false` (kein Warten auf die SD-Karte). Test `node code-pruefung/ablage.js`.
- **Unerwartete Fehler** landen in `fehlerlog.js` (`fehler.json`, am Handy ⚙️ › 🛠️ System › 🩺 Fehler) und beenden den Server nicht mehr; scheitert der Spielablauf, überspringt `weiterSicher()` die Frage. Fehler beim Start beenden ihn weiterhin. Test `node code-pruefung/absturz.js`.

## Design-Entscheidungen (mit dem Besitzer abgestimmt – nicht ohne Rückfrage ändern)
- **Farben:** Hintergrund bleibt das dunkle Violett `#14102b`. Statt Reinweiß überall warmes Weiß `--papier`/`--ink` (`#f3ead8`), auch für Schrift, QR-Code und Anleitungsgrafiken.
- **Logo „QuizAbend“:** überall gleich (Klasse `.qlogo`, Fernseher und Handy) – Schrift TeX Gyre Adventor, „Quiz“ in hellem Violett `#b9aee6`, „Abend“ in Gelb; nur Größe und Animation je Stelle.
- **Hauptmenü** (Dez. 2026): klassisch und schlicht, nur am Handy – Logo, darunter Weiterspielen, Neues Spiel, Spiel laden, Einstellungen. Der Fernseher zeigt nur ein ruhiges Startbild: Logo und „Am Handy starten“ mit Adresse, beim Auswählen „Gleich geht's los …“; kein QR-Code, der kommt erst in der Lobby. Abgelehnt: das Menü auch am Fernseher (dort nicht bedienbar), Startbild mit letztem Abend, Auswahl in der Lobby, Startbild mit QR-Code, „Spielmodule“ im Regal.
- **Lobby:** Ticket mit QR links (Schrift TeX Gyre Adventor), rechts Spielerkarten (4 je Zeile) mit Live-Überschrift, Stand als Symbol am Avatar wie am Handy (✓ bereit, 🔌 nicht verbunden, blass = wartet); freie Plätze als ➕-Kreis, der nächste gelb mit „Mitspielen“. Keine gestrichelten Linien (am Pi unsauber) – einzige Ausnahme ist die Abrisskante im Ticket –, keine Tabellen mit Trennstrichen. Alle 30 s für 10 s Überblendung zur Bestenliste (Überschrift auf gleicher Höhe), Timer nur bei Beitritt/Abgang/„bereit“ zurücksetzen.
- **Handy nur hochkant:** quer gehaltene Handys (kurze Bildschirmseite < 600 px, Touch) zeigen nur „Bitte hochkant halten“ (`querPruefen()`, `#drehen`, nach Lage des Geräts, nicht des Fensters – sonst schlägt die offene Tastatur an); Tablets dürfen quer.
- **Abschicken-Knopf am Handy:** bei jeder Frageart, die man abschicken muss, in der festen Fußleiste (`fuss()`, `.fuss`, sticky) – immer dieselbe Stelle, nie nur am Ende der Seite. Bei offener Tastatur (`body.tastatur`) direkt unter den Vorschlägen.
- **Kopf am Handy im Spiel:** links Avatar und Name, rechts immer rechtsbündig Punkte, ⚑ (Frage melden: im Spiel immer da, aber nur bei Auflösung und Rangliste aktiv, sonst blass; gelb = gemeldet, öffnet `meldenAuf()` von unten) und ⚙️ – auch auf der roten/grünen Ergebnisseite. Kein schwebender Melden-Knopf.
- **Lobby am Handy:** Kopf mit Avatar und Name (Spielleitung nur an der 👑, kein Schild); Avatar mit ✏️ – Antippen öffnet „Du“ von unten (Name, Avatar, Speichern, darunter rot „Spiel verlassen“; `/api/profil`, nur in der Lobby), große Überschrift je Stand, Reihe „Wer ist da?“ mit ✓, helles Ticket „Heute“ (Blöcke/Fragen 50:50, Extras nur für die Spielleitung, gestrichelte Abrisskante wie am Fernseher, darunter ewige Bestenliste mit eigenem Platz, antippbar; kein „Noch N Personen“-Satz). Anleitung/Einstellungen nur für die Spielleitung; großer Knopf unten: bereit → (Spielleitung) Spiel starten.
- **Ewige Bestenliste am Handy:** je Spieler eine Karte – Platz als Zahl, Avatar, Name, „N Spiele“; darunter 🥇/🥈/🥉 als „1./2./3. Platz“ (1. Platz in Gold), dann die vier Sonderpreise immer in derselben Reihenfolge ⚡ 🎯 🔥 🍀 (0 = blass); keine beste Serie; Legende als fester Fuß (sticky).
- **Fragen-Screen:** kein Sound-Hinweis. Block-Ansage zeigt nur die gezogenen Hauptkategorien, einmal je Spiel gemischt (`blockKategorien()`, `state.blockKat`).
- **Bild neben den Antworten:** nur so breit, wie es bei seiner Höhe braucht, nie mehr als die Hälfte (`bildBreite()`). Schätzfragen müssen auch mit 8 Spielern und langen Namen alle Zeilen zeigen; lange Wort-Einheiten nur bei der richtigen Zahl.
- **Rückfragen, bei denen etwas verloren geht:** Fenster „Bist du sicher?“ von unten (`sicherFrage()`), das sagt, was verloren geht. „Update holen“ in der Lobby fragt nicht nach.
- **Kartenauflösung:** kein Zoom (ruckelt am Pi), nur Überblenden; der Ausschnitt (`q.rahmen`) enthält immer den gesuchten Ort.
- **Hue-Effekte:** nur der Puls im Sekundentakt im roten Countdown (jede Sekunde heller, endet bei `locked`/`votes`). Lauflicht, Feuerwerk, Antwortfarben und Farbwelle wurden ausprobiert und abgelehnt (zu unruhig bzw. bei wenigen Lampen nicht sichtbar); Siegerehrung, Spezial- und Risikofrage wie vor dem Stream. Ausnahme (gewünscht, Dez. 2026): **Team-Lampen im Pub-Quiz** – von Hand zugeordnet, über den Teamnamen (`teamLampen`: Lampe → Name klein, `teamMitName()`; gespeichert in `pubquiz.json`), `/api/hue` `teamlampen`/`teamlampe`/`zeigelampe`), Teamfarbe während der Frage, bei der Auflösung 4 s grün/gelb (Teilpunkte)/rot (`teamUeber()` in `hue.js`; im Stream über Kanal → Lampe, `kanalLampen()`); Test in `code-pruefung/hue.js` und `hue-dtls.js`.
- **Stechen** nur bei Gleichstand auf Platz 1, nur bei regulärem Spielende, nie im Technik-Test.
- **Pause (Fernseher):** Die schwebenden Symbole (`floatyIcons()`) dürfen quer über den ganzen Bildschirm ziehen, auch hinter „Pause!“, Countdown und Kategorien – so gewollt (Dez. 2026), keine freie Mitte.

## Musik & Sounds
Selbst erzeugt mit numpy/scipy (A-Dur/a-Moll, 128 BPM, gleiche Klangbausteine), Skripte in `sounds/standard/erzeugen*.py`, MP3 per ffmpeg. Eigene Dateien `sounds/<name>.*` ersetzen die Standards (gitignored). Neue Musik in die `MUSIC`-Liste in `server.js` eintragen.

## Fragen
Die Fragenpakete liegen in einem **eigenen Fragen-Repo** (`mashine-84/QuizAbend-Fragen`, privat), das der Pi nach `fragen/_repo/` klont (`fragenrepo.js`, Einstellung am Handy unter ⚙️ › 📚 Fragen › 📚 Fragen-Quelle, sichtbar nur mit `canTech`). Hier liegt nur der **🧪 Technik-Test** (`fragen/Technik-Test/`, je Bereich ein Paket mit einer Testfrage für jede Frageart und Kombination): nie im normalen Spiel (`techPacks`), Start über ⚙️ › 🛠️ System (`/api/techniktest`, `startTechTest()`, `state.tech`), Test `node code-pruefung/techniktest.js`. **Neue Frageart, neues Feld oder neue Kombination → dort eine Testfrage ergänzen.** Neue Fragen also im Fragen-Repo anlegen – dort stehen `FORMAT.md` (vollständige Format-Referenz), `REGELN.md` (vor dem Schreiben lesen) und `pruefen.js` (0 Fehler nötig).
- **Neue Frageart oder neues Feld:** hier umsetzen, die Tabelle in `LIESMICH.md` („Eigene Fragen und Pakete“) ergänzen und die **Anleitung** nachziehen (`anleitung.json`: Folie mit `nurWenn`, ggf. Varianten je `wertung`; Grafik in `public/anleitung.js`; Merkmal in `gameFeatures()` im Server; `node code-pruefung/anleitung.js`) – danach im Fragen-Repo `FORMAT.md`, `REGELN.md` und `pruefen.js` nachziehen (eigener PR dort). Sonst schreibt Claude dort Fragen nach veraltetem Stand.

## Testen
- **Vor jedem PR `node code-pruefung/alle.js`** (alle Prüfungen parallel, gut 3 Minuten; mit Namensteil nur einzelne, z. B. `alle.js hue pub`). Neue Prüfung als `code-pruefung/<name>.js` ablegen, Port aus `TEST_PORT` – sie läuft dann auch auf GitHub von selbst mit.
- Playwright mit `google-chrome`: Fernseher 1280×720 (`/tv?lite=1`), Handys 390×844.
- Server auf eigenem Port starten (`PORT=3456 node server.js`), danach beenden. Kurze Fragezeit zum Testen: `SEKUNDEN=8`.
- Zustände lassen sich am TV nachstellen: `S` setzen, `lastKey = ''; render();` (vorher `EventSource` abklemmen, sonst überschreibt der Server).
- Spiele lassen sich auch ohne Browser per API + SSE (`/api/join`, `/events?id=…`, `/api/bereit`, `/api/answer`, `/api/advance`) durchspielen – vor dem Start alle per `/api/bereit` bereit melden.
- `einstellungen.json` vor Tests sichern und danach zurückspielen; `einstellungen.json`, `verlauf.json`, `hue.json`, `https.json`, `.https/`, `spotify.json`, `host.json`, `meldungen.json`, `pubquiz.json`, `abend.json`, `laufend.json`, `fehler.json`, `spielstaende.json`, `spielstaende/`, `hotspot*` (und `*.bak`, `*.kaputt`) nie committen.
- Eigenes WLAN simulieren: `HOTSPOT=1`. https testen: `HOST_IP`, `DUCKDNS_URL`, `ACME_REPO` (Fake-acme.sh) und `HTTPS_PORT` setzen – Let's Encrypt ist im Test nicht erreichbar. Spotify: `SPOTIFY_ACCOUNTS`/`SPOTIFY_API` auf einen Fake-Server.
- Ehrlich berichten, was getestet wurde – was nur am Pi/Fernseher/Handy prüfbar ist, so benennen.
