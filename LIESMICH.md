# QuizAbend – Quiz am Fernseher, Antworten per Handy

2 bis 8 Spieler · der Fernseher zeigt Fragen, Timer und Punkte · jedes Handy ist ein Controller (keine App nötig).

## Einmalig: Node.js installieren
Lade Node.js (LTS-Version) von https://nodejs.org herunter und installiere es.

## Spielen
1. Ordner entpacken.
2. Starten:
   - **Windows:** Doppelklick auf `start-windows.bat`
     (Fragt die Windows-Firewall nach, bei „Private Netzwerke“ **Zugriff zulassen**.)
   - **Mac:** Rechtsklick auf `start-mac.command` → Öffnen
   - Oder im Terminal im Ordner: `node server.js`
3. Der Browser öffnet die TV-Ansicht. Laptop per HDMI an den Fernseher, **F** drücken für Vollbild.
4. Der Host öffnet die Adresse vom Fernseher am Handy und wählt im Hauptmenü „Weiterspielen“ oder „Neues Spiel“ (siehe unten).
5. Alle scannen den QR-Code mit dem Handy (selbes WLAN wie der Laptop!), geben ihren Namen ein und wählen ein Emoji. Namen und Emojis gibt es nur einmal.
6. Jeder tippt am Handy **„✋ Ich bin bereit!“** – am Fernseher erscheint dann ein grüner Haken am Avatar (blass = wartet noch, 🔌 = Handy nicht verbunden). Das Handy zeigt oben Avatar und Name (antippen ✏️: Name oder Avatar ändern bzw. das Spiel verlassen), darunter, wer schon da ist, und ein Ticket „Heute“ mit Blöcken und Fragen sowie dem eigenen Platz in der ewigen Bestenliste. Wer schon bereit ist, kann das unten wieder zurücknehmen.
   - Der 👑 (bzw. wer das Spiel leitet) sieht im Ticket zusätzlich die Extras (Spezialfrage, Risikofrage, Top-Liste) und unten **📖 Anleitung** und **⚙️ Einstellungen**. Hat er selbst „bereit“ getippt, wird sein großer Knopf zu **▶ Spiel starten** – aktiv, sobald alle bereit sind.
   - Gespielt wird am Handy **hochkant**. Hält man es quer, steht dort nur „Bitte hochkant halten“ (Tablets dürfen quer – für den Gamemaster).
7. Sind alle bereit, startet der 👑 das Spiel am Handy, oder du drückst die **Leertaste** am Laptop. Vorher geht der Start nicht; wer nicht reagiert, nimmt der 👑 unter ⚙️ › 👥 Spieler mit ✖ aus dem Spiel. Nach jedem Spiel tippen alle wieder neu.

**Steuerung am Laptop:** Leertaste/Enter = weiter (überspringt Wartezeiten) · F = Vollbild

### 🏠 Hauptmenü und Spielstände
Nach dem Einschalten (und nach „Update holen“) zeigt der Fernseher ein Startbild mit der Adresse. Das Hauptmenü selbst erscheint am Handy des Hosts: Seite öffnen, noch ohne Namen. Alle anderen sehen so lange „Gleich geht's los“, der QR-Code kommt erst danach in der Lobby.

- **Weiterspielen:** lädt den Spielstand, der zuletzt dran war.
- **Neues Spiel:** Name eingeben (z. B. „Silvester“), normales Spiel oder Pub-Quiz wählen. Die Bestenliste ist leer, alle Fragen gelten als neu; Blöcke und Pakete werden übernommen.
- **Spiel laden:** Liste mit 6 Plätzen. „✏️ Bearbeiten“ zum Umbenennen und Löschen.
- **Einstellungen:** nur, was für alle Spielstände gilt (Musik & Licht, Netzwerk, System, Speicher, Host-PIN).

Jeder **Spielstand** hat eine eigene Bestenliste, eigene schon gespielte Fragen, eigenes Wrapped und eigene Spiel-Einstellungen – so lassen sich zum Beispiel „Freunde“ und „Arbeit“ trennen. Gespeichert wird von selbst. Was vor dem Hauptmenü gespielt wurde, steht als „Spielstand 1“ auf Platz 1.

**Pi mitten im Spiel aus?** (Stecker, Absturz, Update) Das Spiel ist nicht verloren: Im Hauptmenü steht bei „Weiterspielen“ dann „läuft noch · Frage 7 von 24“. Antippen, warten, bis die Handys wieder da sind (offene Seiten kommen von selbst zurück, auf einem anderen Handy den eigenen Namen antippen), dann tippt der Host auf **▶ Weiterspielen**. Die unterbrochene Frage kommt noch einmal von vorn, alle Punkte davor bleiben. Mit „Spiel nicht fortsetzen“ geht es stattdessen in die Lobby. Der Technik-Test wird nicht gemerkt.

**Wer darf ins Menü?** Mit Host-PIN nur angemeldete Handys (ein gemerktes sofort, andere über „🔑 Mit PIN anmelden“), ohne PIN, wer zuerst da ist. Zurück geht es aus der Lobby über ⚙️ Einstellungen › **🏠 Zum Hauptmenü**; alle bleiben angemeldet.

### 📖 Anleitung für neue Mitspieler
In der Lobby tippt der 👑 auf **📖 Anleitung**. Der Fernseher erklärt Folie für Folie, wie das Spiel läuft – mit Grafik auf jeder Folie. Der 👑 blättert am Handy (‹ Zurück / Weiter ›, Liste zum Springen, ✕ Beenden), am Laptop gehen auch Leertaste/→, ← und Esc.
- Es kommen **nur die Fragearten vor, die im eingestellten Spiel drin sind**, und die Punkte-Folien passen zur Wertung (nach Tempo oder nach Schwierigkeit).
- Bei Quizfrage, Schätzfrage und den Karten können **alle am Handy ausprobieren** – der Fernseher zeigt live, wer was getippt hat. Zählt nicht für das Spiel.
- „Spiel starten“ beendet die Anleitung automatisch.
- **Anpassen:** Texte stehen in `anleitung.json` (wird bei jedem Öffnen neu gelesen), die Grafiken in `public/anleitung.js` (eine pro Folien-ID). Felder und Platzhalter sind oben in der Datei erklärt. Neue Frageart? Folie mit `nurWenn` ergänzen, Grafik dazu, `node code-pruefung/anleitung.js` prüft beides.

## Raspberry Pi (z. B. Pi 3 Model B) als feste Quiz-Box
Der Pi hängt per HDMI am Fernseher. Nach dem Einschalten startet das Quiz von selbst im Vollbild, einen Laptop brauchst du dann nicht mehr.

Du brauchst **Raspberry Pi OS mit Desktop** (nicht „Lite“), und der Pi muss im WLAN oder per Kabel im Netz sein. Dann im Terminal des Pi:
```bash
git clone https://github.com/mashine-84/QuizAbend
cd QuizAbend
./raspberry-pi/setup.sh
sudo reboot
```
Das Skript installiert Node.js und Chromium, richtet den Server als Dienst ein, öffnet nach dem Login die TV-Ansicht im Vollbild und schaltet den Bildschirmschoner ab.

**Ohne Desktop (empfohlen für Pi 3):** Statt dem Setup oben `./raspberry-pi/setup.sh --ohne-desktop` ausführen. Der Pi startet dann keinen Desktop mehr, sondern bootet direkt ins Quiz. Das spart Leistung und ist zuverlässiger. Änderungen machst du dann per SSH vom Laptop aus (`ssh <benutzer>@<hostname>.local`). Zurück zum Desktop: `./raspberry-pi/setup.sh` ohne Option ausführen und neu starten.

**Noch flüssiger (Pi 3):** `./raspberry-pi/setup.sh --ohne-desktop --720p` steuert den Fernseher mit 1280×720 an. Der Pi muss dann nur noch etwa halb so viele Bildpunkte berechnen, die Ansicht skaliert automatisch mit. Zurück zu voller Auflösung: Setup ohne `--720p` erneut ausführen.

**Startet es nicht?** `./raspberry-pi/check.sh` ausführen, die Ausgabe zeigt, wo es hängt.

- **Grafik:** Auf dem Pi läuft die TV-Ansicht im schonenden Modus (ohne Konfetti und Animationen), damit nichts ruckelt. Auf einem Pi 4/5 kannst du in `raspberry-pi/kiosk.sh` `LITE=0` setzen.
- **Steuern ohne Tastatur:** Der 👑-Spieler startet und überspringt alles am Handy.
- **Feste Adresse:** Das Setup nennt den Pi `quizabend`. Die Handys erreichen das Quiz dann auch über **http://quizabend.local**. Der QR-Code nutzt weiterhin die IP, das klappt auf jedem Handy. Mit `--name NAME` wählst du einen anderen Namen.
- **Eigenes WLAN für unterwegs:** Findet der Pi beim Start kein bekanntes WLAN, macht er nach etwa 45 Sekunden ein eigenes WLAN „QuizAbend“ auf. Name und Passwort stehen mit WLAN-QR-Code auf dem Fernseher. Zu Hause verbindet er sich wie gewohnt mit deinem WLAN, dort funktionieren dann auch Updates. Mit Netzwerkkabel geht beides gleichzeitig. Abschalten mit `--ohne-hotspot`.
  - **Quiz öffnet sich von selbst:** Im eigenen WLAN beantwortet der Pi alle Internet-Adressen selbst. Die Internet-Prüfung der Handys landet so beim Quiz, und Android („Im Netzwerk anmelden“) bzw. das iPhone (Anmeldefenster) öffnen die Quiz-Seite automatisch – wie bei einem Hotel-WLAN. Klappt das mal nicht, geht weiter der Quiz-QR-Code. Hinweis fürs iPhone: Im Anmeldefenster oben „Abbrechen“ → „Ohne Internet verwenden“ wählen, wenn man lieber in Safari spielt.
  - **Prüfen ohne SSH:** Am Handy des 👑 unter ⚙️ › 📶 Netzwerk › **Eigenes WLAN** steht, ob es eingerichtet ist, WLAN-Name und Passwort, was beim letzten Start passiert ist und das Protokoll.
  - **🧪 Eigenes WLAN testen:** Der Pi startet neu und öffnet 3 Minuten lang sein eigenes WLAN, auch wenn dein WLAN da ist. Handy damit verbinden, `http://quizabend.local` oder `http://10.42.0.1` öffnen. Danach verbindet er sich wieder mit deinem WLAN, das Ergebnis steht unter ⚙️ › 📶 Netzwerk.
  - Das eigene WLAN läuft über `hostapd` (sauberes WPA2, funktioniert mit dem WLAN-Chip des Pi 3). Fehlt `hostapd`, installiert der Pi es beim nächsten Start zu Hause selbst (steht im Protokoll). Bis dahin dient der Hotspot des NetworkManagers als Notlösung. Verbundene Handys stehen ebenfalls im Protokoll. Nach jedem WLAN-Wechsel startet der Pi avahi neu, damit `quizabend.local` erreichbar bleibt (avahi weicht sonst gern auf `quizabend-2.local` aus).
  - Das Startskript legt die Hotspot-Verbindung selbst an, falls sie fehlt. Nur der Startdienst selbst braucht einmalig `setup.sh` (steht sonst als Hinweis am Handy).
- **Update, Neustart, Ausschalten:** Unter ⚙️ Einstellungen am Handy des 👑-Spielers. Bitte den Pi so ausschalten statt einfach den Stecker zu ziehen, das schont die SD-Karte. Das Handy zeigt an, wann der Pi aus ist („✅ Jetzt Stecker ziehen“).
- **Fragen ändern:** Die Fragen kommen aus dem **Fragen-Repo** (siehe „Eigene Fragen und Pakete“). Neue Fragen dort hochladen, dann am Handy „Update holen“ oder unter ⚙️ › 📚 Fragen › 📚 Fragen-Quelle „Fragen aktualisieren“ – ohne Neustart.
- **Updates holen:** `cd QuizAbend && git pull && sudo systemctl restart quizabend`
- **Autostart abschalten:** `sudo systemctl disable quizabend` und `rm ~/.config/autostart/quizabend-kiosk.desktop`

## Ablauf und Punkte
- **🎬 Intro beim Spielstart (22 Sekunden, mit Musik):** Der Fernseher zeigt, was die Runde bringt: Anzahl Blöcke und Fragen, die Kategorien (gemischt, die Reihenfolge wird nicht verraten), die Fragearten, ob es eine Spezialfrage oder eine Risikofrage gibt und wer mitspielt. Der 👑-Spieler kann das Intro am Handy überspringen.
- Ein Spiel besteht aus einem oder mehreren **Frageblöcken**, jeder mit eigener Paketauswahl und Fragenanzahl. Die **Block-Ansage** (und „Als Nächstes“ in der Pause) zeigt nur die Hauptkategorien, die in diesem Block wirklich drankommen – in zufälliger Reihenfolge, damit sie nichts über die Reihenfolge der Fragen verrät.
- **Schwierigkeit:** Am Anfang kommen fast nur leichte Fragen, schwere werden mit jeder Frage wahrscheinlicher, über alle Blöcke hinweg:

  | Spielfortschritt | ★ leicht | ★★ mittel | ★★★ schwer |
  |---|---|---|---|
  | erste Frage | 94 % | 5 % | 1 % |
  | Mitte | 50 % | 35 % | 15 % |
  | letzte Frage | 15 % | 35 % | 50 % |

  Dazwischen wird gleichmäßig übergeblendet. Fehlt in einem Block eine Stufe, verteilen sich ihre Prozente auf die anderen Stufen.
- **🎛️ Fragen-Mix** (damit es nicht monoton wird, `fragenmix.js`): Die normale Quizfrage (Auswahl ohne Bild und Ton) ist der Grundton und darf sich wiederholen. Alles andere ist Würze: Bilderrätsel (auch Antwortbilder), Merkbild, Soundcheck, Spotify, Seh-Test, Schätzen, Zuordnen, Reihenfolge, Wer bin ich?, Richtig oder falsch und Karte (Pin und Land zählen zusammen).
  - **Nie zweimal dieselbe Würze-Art hintereinander**, auch nicht über die Blockgrenze und die Pause hinweg.
  - **Grundton oder Würze** im Verhältnis dessen, was in den gewählten Paketen steckt. **Unter den Würze-Arten hat jede die gleiche Chance**, egal, wie viele Fragen es von ihr gibt. So überrollen z. B. 129 Spotify-Fragen nicht die 7 Merkbilder.
  - **Nicht zweimal dasselbe Paket** hintereinander, und Höhepunkte (Bild, Merkbild, Ton, Spotify, Video) nicht direkt nacheinander.
  - **Jedes Bild nur einmal je Spiel:** Zeigen zwei Fragen dieselbe Bilddatei (etwa einmal ganz und einmal als Ausschnitt), kommt höchstens eine davon dran – sonst wäre die zweite geschenkt. Gilt auch beim 🎲 Neu-Würfeln im Pub-Quiz-Fragenplan (von Hand darf der Host trotzdem jede Frage wählen).
  - **Dramaturgie je Block:** Die erste Frage ist eine normale Quizfrage zum Reinkommen, die letzte möglichst eine Schätzfrage – die mischt die Punkte vor der Zwischenwertung noch einmal auf (ab 3 Fragen im Block).
  - Geht eine Regel nicht auf (z. B. ein Block nur mit Karten- oder Spotify-Fragen), gibt sie nach – das Spiel bricht nie ab. Wichtigste Regel ist die Würze-Regel, dann Einstieg/Finale, dann Paket, dann Höhepunkte. Die Schwierigkeitskurve bleibt wie oben.
  - **Schon gespielt geht vor:** Zuerst wird geschaut, welche der passenden Fragen noch nie (oder am längsten nicht) dran waren – erst daraus werden Schwierigkeit und Art gezogen. Ist von einer Würze-Art alles schon gespielt, kommt sie seltener dran, bis auch der Rest durch ist.
  - Die **📋 Top-Liste** läuft nicht im Mix: Ist sie an und steckt eine in den Paketen, ersetzt sie nach dem Ziehen die vorletzte Frage des Spiels (die Anzahl bleibt gleich).
  - Im Pub-Quiz baut der Vorschlag nach denselben Regeln; was der Host von Hand ändert, bleibt so.
- **⭐ Spezialfrage** (an- und abschaltbar): Genau einmal pro Spiel zählt eine zufällige Frage doppelt, dreifach oder vierfach. Verraten wird das erst nach dem Antworten. Die Chance liegt bei der ersten Frage bei 1 % und steigt dann gleichmäßig bis 100 % bei der letzten Frage.
- **⚠️ Risikofrage** (an- und abschaltbar): Einmal pro Spiel kündigt ein roter Alarm vor der Frage eine Risikofrage an. Wer richtig antwortet, bekommt die Punkte wie immer. Wer falsch antwortet, verliert genauso viele Punkte, wie es für richtig gegeben hätte (gleiche Antwortzeit, ohne Serienbonus; bei Wertung nach Schwierigkeit 1–3 Punkte). Wer nicht antwortet oder am Handy auf „🙈 Aussetzen“ tippt, dem passiert nichts – auch die Serie bleibt stehen (haben alle geantwortet oder ausgesetzt, endet die Frage sofort). Bei der Auflösung zeigt der Fernseher neben jedem Spieler groß ＋, − oder 🙈 – die Beträge bleiben wie immer bis zum Blockende geheim. Es kommen nur Auswahl- und Länderfragen ab ★★ in Frage, nie im ersten Drittel des Spiels; je später, desto wahrscheinlicher (exponentiell, bei 20 Fragen landet sie zu etwa 75 % unter den letzten fünf). Nie zugleich Spezialfrage. Der Punktestand kann dadurch auch unter 0 fallen.
- **📋 Top-Liste** (an- und abschaltbar, Standard an): Haben die Pakete eine Top-Liste (z. B. „Die 30 größten Städte Deutschlands“), kommt einmal pro Spiel eine davon als Höhepunkt vor der letzten Frage. **Alle tippen gleichzeitig** (2 Minuten, auch im Pub-Quiz), so viele sie kennen. Beim Tippen schlägt das Handy Namen aus einer langen Liste vor (mindestens doppelt so viele wie gesucht) – das hilft beim Schreiben, verrät aber nichts. Zuerst kommen die besten Treffer: der Name genau so, dann Namen, die so anfangen, erst danach Treffer über andere Schreibweisen (bei „Isl“ steht Island vor „Baffin Island“). **Die Anzahl der Einträge ist das Gebot** – geheim: Während des Tippens zeigt der Fernseher nur, wer schon abgegeben hat. Erst danach deckt er die Gebote nacheinander auf, vom niedrigsten zum höchsten, und dann folgt die Auflösung. Aufgedeckt wird das **höchste Gebot** (Gleichstand: wer zuerst abgeschickt hat), Antwort für Antwort aufs Brett – erst alle richtigen, ein Fehler ganz am Schluss („Lübeck – gibt es, aber Platz 36“). **Alles richtig:** 100 Punkte je Eintrag. **Ein Fehler:** das bietende Team bekommt nichts, **alle anderen je die Hälfte**. Bei Punkten nach Schwierigkeit ist der Wert ein Fünftel des Gebots (aufgerundet). Keine Spezial- oder Risikofrage, zählt nicht für die Auszeichnungen.
- **Auswahlfrage:** Richtig = 500 bis 1000 Punkte, je schneller, desto mehr.
- **Bilderrätsel und Schätzfragen** werden mit einem Countdown angekündigt. Erst danach erscheinen Bild und Frage.
- **Schätzfrage:** Je näher dran, desto mehr Punkte (bis 800). Wer am nächsten dran ist, bekommt +200 dazu. Am Handy zeigt die Eingabe Tausenderpunkte (42195 → 42.195); das Komma ist das Dezimalkomma.
- **Auflösung von Schätzfragen** mit Abwechslung: Meist läuft die richtige Zahl wie eine **Slotmaschine** ein – jedes Mal mit einer anderen Bewegung (von unten hochzählen, von oben herab, über das Ziel hinaus pendeln, eine Finte mit falschem Halt, Ziffern rasten einzeln ein). Bei **Höhen und Gewichten** gibt es stattdessen den **Pegel**: Jede Schätzung ist eine Säule, ein Wasserpegel steigt bis zur richtigen Zahl, wer am nächsten dran ist, leuchtet.
- **Jahreszahlen** („In welchem Jahr …“): Punkte gibt es nur bei höchstens ±2 Jahren Abweichung. Exakt bringt 800, ±1 Jahr 530 und ±2 Jahre 270 Punkte, dazu +200 für den Nächsten. Wer weiter danebenliegt, bekommt 0 Punkte.
- **Zuordnung:** Erst erscheinen nur die Begriffe, dann die Frage. Am Handy ordnest du die Partner den Zahlen zu; mit ▲ ▼ tauschst du einen Partner mit dem darüber bzw. darunter. Aufgelöst wird Paar für Paar, Punkte gibt es pro richtigem Paar.
- **🕵️ Wer oder was bin ich?:** Hinweis für Hinweis wird es leichter – alle 10 Sekunden kommt ein neuer, die möglichen Punkte sinken (1000 → 800 → … → 200). Am Handy tippst du ein paar Buchstaben, wählst einen Vorschlag und loggst ihn ein – nur **ein Versuch**. Solange die Tastatur offen ist, schrumpft der Kopf auf eine Zeile (Hinweis und Punkte), damit Vorschläge und Knopf sichtbar bleiben (genauso bei der Top-Liste). Am Fernseher erscheint dein Avatar neben dem Hinweis, bei dem du getippt hast (was, bleibt geheim). Haben alle getippt, wird sofort aufgelöst. Falsch kostet nichts.
- **↕️ Reihenfolge:** 3 bis 6 Begriffe in die richtige Reihenfolge bringen (z. B. vom ältesten zum neuesten). Am Handy tippst du sie der Reihe nach an; mit ▲ ▼ verschiebst du einen Begriff um einen Platz, ein Tipp auf den Namen macht den Platz wieder frei (genauso beim Zuordnen). Oben und unten steht, was der erste und der letzte Platz bedeuten. Auf dem Fernseher rutscht Platz für Platz der richtige Begriff an seine Stelle, auf Wunsch mit Wert (Jahr, Länge …), danach erscheinen die Avatare derer, die den Platz richtig hatten. Punkte gibt es für jeden Begriff am richtigen Platz.
- **⚖️ Richtig oder falsch:** Mehrere Behauptungen (meist 3). Am Handy tippst du bei jeder auf *Richtig* oder *Falsch* und schickst ab. Auf dem Fernseher wird Aussage für Aussage aufgedeckt, danach erscheinen die Avatare derer, die richtig lagen. Punkte gibt es pro richtig eingeschätzter Aussage. Beispiele stehen in vielen Themenpaketen des Fragen-Repos.
- Wer mehrere Fragen in Folge richtig hat, bekommt bis zu +150 Serienbonus.
- Ist die Zeit um, zeigt der Fernseher erst, wer was gewählt hat. Danach kommt die Auflösung.
- **Punkte bleiben bis zum Blockende geheim.** Bei der Auflösung sieht man nur richtig (✓), knapp daneben (≈) oder falsch (✗), am Handy steht „Punkte und Platz gibt's am Ende des Blocks“.
- **Rangliste am Ende jedes Blocks:** Alle stehen erst in der Reihenfolge, in der sie beigetreten sind (wie in der Lobby). Alle Balken wachsen gleich schnell von links nach rechts, die Punkte zählen mit. Wer weniger Punkte hat, bleibt früher stehen; der längste Balken braucht 8 Sekunden. Erst wenn alle Balken fertig sind, schieben sich die Spieler animiert auf ihre Plätze. Die Handys zeigen den eigenen Platz erst danach.
- **🍺 Pause nach jedem Block** (abschaltbar): Pausen-Bildschirm mit Countdown, standardmäßig 10 Minuten. Der 👑-Spieler kann die Pause beenden oder um 5 Minuten verlängern. Bei „∞“ läuft sie, bis er weiter drückt. In der **letzten Minute** läuft auf dem Fernseher Spannungsmusik, die genau mit dem Ende der Pause aufhört (siehe „Eigene Pausenmusik“).
- **🔊 Sounds** (abschaltbar): Ticken in den letzten 5 Sekunden, Gong bei der Auflösung, Fanfare bei der Siegerehrung. Am Laptop braucht der Browser für Ton einmal einen Klick auf den Fernseher-Bildschirm.
- Handy-Akku leer oder Seite neu geladen? Einfach wieder öffnen, der Spielstand bleibt erhalten.

## Einstellungen am Handy (👑)
Der 👑-Spieler tippt in der Lobby auf **⚙️ Einstellungen**, im Spiel oben rechts auf **⚙️**. Die Startseite zeigt Kacheln mit dem aktuellen Stand (✓ grün = läuft, ⚠️ gelb = braucht Aufmerksamkeit), aufgeteilt in **Vor dem Spiel** und **Raum & Technik**. Antippen öffnet den Bereich, „‹“ geht zurück, „Fertig“ schließt.

**Während des Spiels** steht oben die Spielsteuerung: **⏸ Anhalten / ▶️ Fortsetzen** (Timer, Video und Ton stoppen, alle Bildschirme zeigen „Spiel angehalten“), **⏭ Überspringen**, in der Pause **Pause beenden / ➕ 5 Minuten**, und **⏹ Spiel beenden** (zweimal tippen; geht sofort zur Siegerehrung mit dem aktuellen Punktestand, danach „Neue Runde“). Darunter nur die Bereiche, die im Spiel Sinn ergeben (👥 Spieler, 🎵 Musik & Licht, 📶 Netzwerk, 🛠️ System). 🎲 Spiel und 📚 Fragen lassen sich erst nach dem Spiel wieder ändern.

**🎲 Spiel**
- **Modus:** *Normal* (alle spielen mit, läuft von selbst) oder **🍻 Pub-Quiz** (der 👑-Spieler moderiert, siehe unten).
- **🏅 Punkte:** *Schnelligkeit* (Standard): bis zu 1000 Punkte je Frage, schnellere richtige Antworten bringen mehr, dazu Serienbonus; Schätz- und Zuordnungsfragen geben Teilpunkte. *Schwierigkeit*: eine richtige Antwort bringt so viele Punkte wie die Schwierigkeit der Frage (1–3), Tempo zählt nicht. Ausnahmen: Bei Zuordnungsfragen gibt jedes richtige Paar 1 Punkt (3 von 4 richtig = 3 Punkte), bei „Richtig oder falsch“ jede richtig eingeschätzte Aussage 1 Punkt, bei der Reihenfolge jeder Begriff am richtigen Platz 1 Punkt, bei „Wer bin ich?“ 3/2/1 Punkte je nachdem, ob man im ersten, zweiten oder letzten Drittel der Hinweise richtig getippt hat, bei Schätzfragen bekommt, wer am nächsten dran ist, die Punkte der Schwierigkeit (bei Jahreszahlen nur innerhalb von ±2 Jahren). Die Spezialfrage vervielfacht in beiden Fällen.
- **⭐ Spezialfrage:** an/aus und der Multiplikator ×2, ×3 oder ×4.
- **⚠️ Risikofrage:** an/aus.
- **📋 Top-Liste:** an/aus (Standard an).
- **🍺 Pause zwischen den Blöcken** an/aus mit Dauer.

**📚 Fragen**
- **Anzahl Blöcke** (1 bis 6). Antippen eines Blocks öffnet seine Einstellungen: wie viele Fragen er hat und welche Pakete er nutzt. Pakete lassen sich einzeln oder als ganze Hauptkategorie an- und abhaken. Neben jedem Paket steht, wie viele leichte, mittlere und schwere Fragen es enthält.
- **⚑ Gemeldete Fragen:** Bei jeder Auflösung (und in der Rangliste danach für die letzte Frage) kann jeder am Handy oben im Kopf auf ⚑ tippen (neben ⚙️; sonst ist es blass und gesperrt) und einen Grund wählen: Antwort falsch, Frage unklar, zu leicht, zu schwer oder Bild/Ton kaputt (zurücknehmen geht auch). Hier siehst du alle Meldungen je Frage mit Lösung und Namen, lädst sie als Textdatei herunter (für Claude, der damit die Fragen im Fragen-Repo verbessert) und löschst erledigte. Gespeichert in `meldungen.json`.
- **🔁 Schon gespielt:** Der Pi merkt sich in `verlauf.json`, welche Fragen schon gespielt wurden. Neue Spiele nehmen zuerst Fragen, die noch nicht dran waren; sind alle durch, die, die am längsten her sind. Hier steht, wie viele schon gespielt wurden, und der Verlauf lässt sich zurücksetzen.
- Im Pub-Quiz-Modus: **Fragen vorab planen**. Der Plan bleibt stehen, bis daraus gespielt wurde; danach wird für das nächste Pub-Quiz automatisch ein neuer gezogen (mit Fragen, die noch nicht dran waren).
- Fehler in Fragendateien, zum Beispiel ein fehlendes Komma, erscheinen hier mit Dateiname und Zeile.

**👥 Spieler** – auch im Spiel: alle Spieler mit Stand (✓ bereit, 🔌 nicht verbunden) und „Dabei: N von 8“. **Antippen** öffnet ein Blatt von unten: **👑 Krone übergeben**, **✏️ Umbenennen**, **✖ Aus dem Spiel nehmen** (fragt einmal nach). Die eigene Zeile öffnet in der Lobby „Du“ (Name, Avatar).

**🎵 Musik & Licht**
- **Ton am Fernseher:** Musik und Sounds an/aus (umstellen in der Lobby).
- **Spotify:** Stand, „Spotify im Spiel steuern“ an/aus; Gerät, Playlist, Lautstärke und Test auf der Unterseite (siehe unten).
- **Philips Hue:** Stand; Koppeln, Lampen und Test auf der Unterseite (siehe unten).

**📶 Netzwerk**
- **🔒 Sichere Adresse:** Stand (aktiv, Zertifikat, im Heimnetz erreichbar); Einrichten und Details auf der Unterseite (siehe unten).
- **Eigenes WLAN:** ob es eingerichtet ist, WLAN-Name und Passwort, letzter Start, Test und Protokoll.

**🔑 Host-PIN** – damit nicht jeder, der zuerst kommt, alles darf:
- **Ohne PIN** (Standard) ist 👑, wer zuerst beitritt, und darf alles. In der Lobby erinnert ein Hinweis daran, eine PIN festzulegen.
- **PIN festlegen** (4 Ziffern) kann der 👑. Wer die PIN eingibt („👑 Host werden“ in der Lobby oder 🔒 an einer gesperrten Kachel), ist **angemeldet** und bekommt die Krone. Das Handy wird gemerkt und ist beim nächsten Mal automatisch Host – auch nach einem Neustart des Pi.
- **Was die PIN schützt:** *Raum & Technik* (Musik & Licht, Netzwerk, System, Fragen-Quelle – Standard an) und *Auch das Spiel leiten* (Starten, Weiter, Spiel- und Fragen-Einstellungen – Standard aus).
- **Kurz weg zählt nicht:** Wechselt der 👑 am Handy kurz die App oder geht der Bildschirm aus, behält er die Krone 3 Minuten lang (im Pub-Quiz bleibt er so Gamemaster, statt dass ein Team die Rolle bekommt). Kommt er nicht zurück, geht die Krone an ein angemeldetes Handy, sonst an den, der am längsten dabei ist.
- **Krone übergeben:** unter 👥 Spieler den Namen antippen › 👑 Krone übergeben. Der andere leitet dann das Spiel; an die Technik kommt er nur mit PIN. Wer angemeldet ist, kann die Krone jederzeit zurückholen.
- **Wer sieht das ⚙️?** Nur der 👑 und Handys, die mit der PIN angemeldet sind – alle anderen nie. Angemeldet, aber ohne Krone heißt der Knopf in der Lobby „⚙️ Raum & Technik“: So kommst du an Licht und Netzwerk, auch wenn jemand anderes das Spiel leitet.
- **Gemerkte Handys** stehen unter 🔑 Host-PIN und lassen sich dort entfernen. **PIN ändern** und **PIN entfernen** ebenfalls dort.
- **PIN vergessen?** „Mit Code vom Fernseher zurücksetzen“: Der Fernseher zeigt 60 Sekunden lang einen Code – wer ihn eintippt (also im Raum ist), legt eine neue PIN fest. Alle gemerkten Handys gelten danach nicht mehr.
- Nach 5 falschen PINs ist die Eingabe 60 Sekunden gesperrt. Die PIN liegt nur als Hash in `host.json` auf dem Pi.

**🛠️ System**
- **🌡️ Temperatur** (oben auf der Seite, live alle 10 Sekunden): große Zahl mit Einschätzung (✓ Alles gut unter 70 °C, Warm, 🔥 Bremst gerade ab 80 °C), Skala bis 90 °C mit der Grenze, ab der sich der Pi selbst bremst, Verlauf der letzten 30 Minuten, Takt (mit „übertaktet“, wenn in der `config.txt` mehr als der Normaltakt steht, und „0,93 GHz statt 1,3 GHz“, wenn er bremst), Höchstwert, **Seit dem Start** („✓ nie gebremst“ oder „⚠️ 2-mal gebremst, zuerst bei Frage 9“) und **Strom** („⚡ zu schwach“ bei schwachem Netzteil). Ist der Strom zu schwach, steht ein Hinweis mit Tipp darunter. Die System-Kachel zeigt sie wie die Speicher-Kachel: Temperatur links, dieselbe Pille wie auf der Seite rechts (✓ Alles gut / Warm / 🔥 Bremst), darunter die Skala mit Punkt. Nur am Handy, nicht am Fernseher. Gemessen mit `vcgencmd` (ohne nur die Temperatur aus `/sys`); am PC steht „nicht messbar“.
- **Update holen, Pi neu starten, Pi ausschalten.** Vorher fragt ein Fenster „Bist du sicher?“ und sagt, was verloren geht: Ein laufendes Spiel wird unterbrochen und lässt sich danach fortsetzen (siehe „Hauptmenü und Spielstände“). „Update holen“ in der Lobby startet ohne Nachfrage.
- **💾 Speicher:** wie voll die SD-Karte ist – auf der Kachel links belegt, rechts frei und ein Balken in den Farben der Aufteilung (System & Programme, Fragen mit Bildern und Tönen, Musik & Sounds, Protokolle). Der Pi misst beim Start und dann alle 10 Minuten von selbst, beim Öffnen der Seite sofort. Kleine Werte stehen in MB. Liegt das Systemprotokoll nur im Arbeitsspeicher (Standard bei Raspberry Pi OS ohne `/var/log/journal`), zählt es 0; darf QuizAbend seine Größe nicht lesen, steht dort „nicht messbar“ und es zählt unter „System & Programme“ mit. Unter 2 GB frei wird es gelb, unter 500 MB rot: Dann steht auch am Fernseher in der Lobby ein Hinweis, und „Update holen“ fragt vorher nach. Jeder Wechsel steht im Protokoll („💾 …“). **🧹 Aufräumen** löscht nur den Git-Zwischenspeicher (Programm und Fragen), kürzt das WLAN-Protokoll und – wenn die Regel aus `setup.sh` da ist – das Systemprotokoll auf 100 MB. Fragen, Bestenliste und Einstellungen bleiben.

**Bei Gleichstand und Auszeichnungen** (fest eingebaut):
- **🥇 Plätze bei Gleichstand:** Wer gleich viele Punkte hat, steht auf demselben Platz, der nächste Platz wird übersprungen (zweimal Platz 1, dann Platz 3).
- **🏅 Auszeichnungen:** Bei der Siegerehrung erscheinen unter dem Podest Sonderpreise: ⚡ Schnellster Finger (kürzeste Zeit bis zur richtigen Antwort, ab 2 richtigen), 🎯 Beste Schätzung (geringste Abweichung), 🔥 Längste Serie (ab 3 richtigen am Stück) und 🍀 Glückspilz (richtig in den letzten 3 Sekunden). Preise gibt es nur, wenn jemand sie verdient hat, und sie werden möglichst auf verschiedene Spieler verteilt. Am Handy sieht jeder seinen eigenen Preis.
- **📊 Rückblick:** Nach der Siegerehrung (30 Sekunden) zeigt der Fernseher von selbst zwei Folien, je 15 Sekunden, danach wieder die Siegerehrung. **„So lief der Abend“**: eine Linie je Spieler mit dem Punktestand nach jeder Frage – die Linien bauen sich in 4 Sekunden von links auf, dann erscheinen die Namen –, Blöcke leicht hinterlegt, darüber ein Satz zum Verlauf (Führungswechsel, größte Aufholjagd, Sieger). **„Die Momente des Abends“**: 🧠 Die Kopfnuss (die wenigsten richtig), 🪤 Die beliebteste Falle (die falsche Antwort, die die meisten gewählt haben), 🤝 Alle waren sich einig (alle richtig, am schnellsten), 📈 Die größte Aufholjagd (meiste Plätze in einem Block) – fehlt einer, kommt ⚖️ Die Entscheidung (Abstand um Platz 1); darunter Fragen, Antworten, Anteil richtig, Führungswechsel und Spieldauer. Am Handy sieht jeder **„Dein Abend“** (im Pub-Quiz „Euer Abend“): Platz und Abstand, eigene Sonderpreise, richtige Antworten, schnellste Antwort, beste Serie, bester Block, stärkste und schwächste Kategorie, beste Schätzung und die ewige Bestenliste. Der 👑 kann am Handy den Rückblick zeigen und blättern („‹ Zurück“ / „Weiter ›“) – dann läuft nichts mehr von selbst. Im Pub-Quiz hat der Gamemaster (Handy und Tablet) dafür drei Kacheln „Siegerehrung · So lief der Abend · Momente des Abends“: die laufende ist markiert, Antippen springt direkt hin. Nicht im Technik-Test.
- **🎁 Wrapped – der Abend zum Mitnehmen:** Ein Abend kann aus mehreren Runden bestehen. Erst wenn der 👑 (im Pub-Quiz der Gamemaster) nach dem letzten Spiel **„🎁 Abend beenden“** antippt (auf der Rangliste am Ende bzw. bei „Dein Abend“; im Pub-Quiz auf Handy oder Tablet des Gamemasters), bekommt jeder am Handy eine Story aus Karten wie bei Spotify: jede Karte läuft 9 Sekunden, dann kommt die nächste; Antippen rechts blättert weiter, links zurück, oben hält ⏸ an und ✕ schließt das Wrapped auf diesem Handy („🎁 Wrapped wieder öffnen“ holt es zurück): erst eine Startkarte („Marcel, das war dein Quizabend.“, mit Avatar), dann „Dein Abend in Zahlen“ als vier bunte Sticker, dann einige Karten, die aus den Antworten etwas über dich ableiten – Bauch oder Kopf, Last-Minute-Tipper, Gegen den Strom oder Mit dem Schwarm (die vier Antwort-Kacheln einer Beispielfrage), Fallen (eine falsche Antwort, die viele gewählt haben), Optimist oder Tiefstapler beim Schätzen, innerer Kompass bei Kartenfragen, Lieblingsjahrzehnt, Paradedisziplin mit Spitzname je Kategorie („Sportskanone des Abends“, „Wandelndes Geschichtsbuch“ …), Blitzmerker (schnellste richtige Antwort als Stoppuhr), Im Flow (längste Serie als Perlenkette), Steckbrief bei „Wer oder was bin ich?“ (welches Rätsel nach welchem Hinweis erkannt, mit Rätsel-Typ: Hellseher, Schnellschütze, Spürnase oder Holzweg-Wanderer), Risiko-Bilanz (zwei Münzen für Risikofragen und Top-Listen werden geworfen und landen auf den gewonnenen oder verlorenen Punkten, dazu ein Risiko-Typ: Glücksritter, Hasardeur, Stratege oder Angsthase) –, dann eine Danke-Karte mit den vier Antwort-Kacheln aus dem Spiel („Und, wie war’s?“ – D: „Alles davon“ ✓) und einem von zehn Sätzen, zufällig und am Schluss **„Dein Quiz-Typ“** (z. B. „Grübler mit Südkompass“) als Poster mit Antwort-Kacheln und Avatar; „📸 Als Bild teilen“ macht daraus eine Sammelkarte (1080 × 1350) mit buntem Rahmen, Platz, Punkten und Datum; wer den Abend gewonnen hat, bekommt eine **Holo-Karte**: Goldrahmen, Regenbogen-Schimmer, Sterne, Titel in Gold, „Sieger des Abends“ und Strahlenkranz im Hintergrund (in der App schimmert sie bewegt, im Bild eingefroren). Welche Karten kommen, ist zufällig, auffällige Ergebnisse häufiger; was beim letzten Mal schon kam, seltener. Der Fernseher zeigt dazu „Die Typen des Abends“. Im Pub-Quiz heißt es „ihr“ und gilt je Team. Gezählt werden alle Runden seit dem letzten Wrapped (über den Namen, auch über einen Neustart – `abend.json`); nach 6 Stunden ohne neue Runde oder bei einem Wechsel zwischen normalem Modus und Pub-Quiz beginnt ein neuer Abend. Weil der Pi keine Uhr mit Batterie hat (im eigenen WLAN ohne Internet stimmt die Zeit nach dem Einschalten nicht), fragt die Lobby nach einem Neustart des Pi die Spielleitung: „Weiterzählen“ oder „Neuer Abend“ – ohne Auswahl beginnt beim Spielstart ein neuer Abend (ein Neustart der App über „Update holen“ zählt nicht). Nicht gezählt: Technik-Test und Spiele, die vor der Hälfte abgebrochen wurden. Zum Ausprobieren ohne Spiel: ⚙️ › 🛠️ System › **🎁 Wrapped-Vorschau** (in der Lobby, mit ausgedachten Daten; zählt nichts).
- **🏆 Ewige Bestenliste:** Jedes fertige Spiel (mit mindestens 2 Spielern) wird eingetragen: Siege, 2. und 3. Plätze, Auszeichnungen und die längste Serie – über alle Spieleabende. Spieler werden über ihren **Namen** wiedererkannt (Groß-/Kleinschreibung egal), also immer mit demselben Namen mitspielen. Am Fernseher steht in der Lobby neben jedem Namen 🏆 und die Zahl der Siege; außerdem wechselt die Lobby alle 30 Sekunden für 10 Sekunden zur Bestenliste (die besten 5, wer heute dabei ist, ist markiert; sanft überblendet, Überschrift in derselben Höhe wie in der Lobby) – auch als Bildschirmschoner; kommt jemand dazu oder tippt „bereit“, ist sofort wieder die Lobby da. am Handy steht in der Lobby im Ticket „🏆 Ewige Bestenliste“ mit dem eigenen Platz (antippen öffnet die ganze Liste) – dort hat jeder eine Karte mit 🥇/🥈/🥉 (wie oft 1., 2. und 3. Platz) und den vier Sonderpreisen in fester Reihenfolge (⚡ 🎯 🔥 🍀, nicht gewonnene blass mit 0), die Legende steht fest am unteren Rand und bei der Siegerehrung „dein 5. Sieg“. Ein mit „⏹ Spiel beenden“ abgebrochenes Spiel zählt erst ab der Hälfte der Fragen, der Technik-Test nie. Teams aus dem Pub-Quiz stehen in einer eigenen Liste. Unter ⚙️ › 👥 Spieler stehen Spieler, Spiele und Tage der laufenden Saison. **Neue Saison** (zurücksetzen): dort „Neue Saison starten …“ (in der Lobby) – ein Blatt zeigt, was gelöscht wird, erst „Bestenliste löschen“ setzt zurück. Gespeichert in `bestenliste.json`.
- **⚔️ Stechen:** Sind am Spielende mehrere punktgleich auf Platz 1, kommt nach der Rangliste („Gleichstand an der Spitze – gleich wird gestochen!“) und vor dem Siegerpodest eine Extra-Schätzfrage. Nur die Punktgleichen dürfen antworten, die anderen schauen zu. Die Frage kommt aus allen Schätzfragen und ist möglichst eine der schwersten, die in diesem Spiel noch nicht dran war. Wer am nächsten dran ist, bekommt einen halben Punkt und gewinnt. Sind mehrere gleich nah dran, gewinnt, wer schneller geantwortet hat. Hat niemand geantwortet, wird mit einer neuen Frage erneut gestochen. Danach geht es direkt zum Podest – dort gibt es also immer nur einen Ersten. (Sind keine Schätzfragen mehr übrig, entscheidet das Los.) **Kein Stechen** gibt es bei Gleichstand auf Platz 2 oder 3 (Platz wird geteilt), wenn das Spiel mit „⏹ Spiel beenden“ abgebrochen wird (direkt zum Podest) und im Technik-Test.

Die Einstellungen bleiben gespeichert (`einstellungen.json`).

## Eigene Fragen und Pakete
### Fragen-Repo
Die Fragenpakete liegen **nicht** in diesem Repo, sondern in einem eigenen (gern privaten) Git-Repo, z. B. `QuizAbend-Fragen`. So lässt sich das Quiz aktualisieren, ohne die Fragen anzufassen – und Fragen mit fremden Logos o. Ä. bleiben privat. In diesem Repo liegt nur der **🧪 Technik-Test** (`fragen/Technik-Test/`, eine Testfrage je Frageart), der im normalen Spiel nie vorkommt. Ohne Fragen-Repo gibt es also keine Spielfragen.

Einrichten am 👑-Handy unter ⚙️ › 📚 Fragen › **📚 Fragen-Quelle** (ganz unten; ändern geht in der Lobby und braucht – wie Raum & Technik – mit PIN die Anmeldung):
1. **Privates Repo?** Erst **🔑 Schlüssel erzeugen**, den angezeigten Schlüssel kopieren und im Fragen-Repo auf GitHub unter *Settings › Deploy keys › Add deploy key* eintragen (**ohne** Schreibzugriff). Öffentliche Repos brauchen das nicht.
2. Repo-Adresse eintragen (z. B. `https://github.com/name/QuizAbend-Fragen`) und **Laden**.
3. Danach aktualisiert **Update holen** das Fragen-Repo mit; neue Fragen brauchen keinen Neustart. Einzeln geht es mit **Fragen aktualisieren**.
- **Wechseln:** Neue Adresse eintragen → die alte Kopie auf dem Pi wird gelöscht und das neue Repo geladen. Im alten Repo selbst geht nichts verloren, zurückwechseln geht jederzeit. **Fragen-Repo entfernen** löscht nur die Kopie auf dem Pi.
- Auf dem Pi liegt die Kopie unter `fragen/_repo/`, die Einstellung in `fragen-quelle.json`, der Schlüssel in `.fragen-key` (alles nicht im Git).
- Der Verlauf „schon gespielt“ gilt je Repo – nach einem Wechsel sind die Fragen des neuen Repos alle neu.

### Aufbau eines Fragen-Repos
Jede Datei ist ein **Paket**, jeder Ordner darüber eine **Hauptkategorie**:
```
QuizAbend-Fragen/
  Geschichte/          ← Ordner = Hauptkategorie
    Weltgeschichte.json
    Zeitreisen.json
    bilder/            ← Bilder für die Fragen dieses Ordners
    audio/             ← Töne (Soundcheck, Hörrätsel)
  Sport/               ← neuer Ordner = neue Hauptkategorie
    Fussball.json
  FORMAT.md            ← alle Felder und Fragearten
  REGELN.md            ← Regeln für gute Fragen
  pruefen.js           ← node pruefen.js prüft alle Pakete
  werkzeuge/           ← Hilfsskripte (Medien holen und suchen)
```
Eine Paketdatei sieht so aus, und die Frageart ergibt sich aus den Feldern:
```json
{
  "paket": "Fußball",
  "fragen": [
    {"frage": "Wie viele Spieler hat ein Team auf dem Feld?", "antworten": ["11", "10", "12", "9"], "schwierigkeit": 1},

    {"bild": "trikot.jpg", "frage": "Welcher Verein trägt dieses Trikot?", "antworten": ["Schalke", "Dortmund", "Bayern", "Köln"]},

    {"bild": "stadion.jpg", "frage": "Wie viele Zuschauer passen in dieses Stadion?", "schaetzen": 81365},
    {"frage": "Wie lang ist ein Fußballfeld höchstens?", "schaetzen": 120, "einheit": "m"},

    {"frage": "Welcher Verein spielt in welchem Stadion?",
     "zuordnen": {"Bayern München": "Allianz Arena", "Borussia Dortmund": "Signal Iduna Park", "Schalke 04": "Veltins-Arena", "1. FC Köln": "RheinEnergieStadion"}},

    {"frage": "Welche Behauptungen sind richtig, welche falsch?",
     "behauptungen": [["Ein Marathon ist 42,195 km lang.", true], ["Golf war noch nie olympisch.", false], ["Ein Basketballkorb hängt 3,05 m hoch.", true]]},

    {"frage": "Was wurde zuerst ausgespielt?", "oben": "zuerst", "unten": "zuletzt",
     "reihenfolge": [["Fußball-WM", "1930"], ["Europapokal der Landesmeister", "1955/56"], ["Fußball-EM", "1960"], ["Bundesliga", "1963/64"]]}
  ]
}
```
| Frageart | So schreibst du sie |
|---|---|
| Auswahl | `"antworten": [...]` mit 2 bis 4 Antworten. **Die erste ist immer die richtige**, im Spiel wird gemischt. |
| Bilderrätsel | zusätzlich `"bild": "datei.jpg"`. Das Bild in den Ordner `bilder` neben der Datei legen (jpg, png, webp, gif oder svg). |
| 🖼️ Antwortbilder | zusätzlich zu `"antworten"` je Antwort ein Bild: `"antwortbilder": ["a.jpg", "b.jpg", "c.jpg", "d.jpg"]` (gleiche Reihenfolge, das erste gehört zur richtigen Antwort), optional `"antwortbildnachweise": [...]` (je Bild ein Nachweis, steht klein im Bild). Am Fernseher werden die Antwortkacheln zu Fotos mit A–D, die **Namen erscheinen erst bei der Auflösung**; am Handy nur A–D. Fotos werden auf die Kachel zugeschnitten (Motiv mittig, am besten hochkant oder quadratisch); deutlich breitere oder höhere Bilder (Logos, Flaggen, Tastaturen) zeigt der Fernseher ganz. Mit 2 Bildern ideal für „Welches ist echt?“ (gespiegelt, verfälscht). Nicht zusammen mit `bild`, `video`, `audio` oder `spotify`. Beispiel: „Welcher dieser Drinks ist der Aperol Spritz?“ |
| 🔍 Ausschnitt / Aufdecken | zusätzlich zum Bild `"ausschnitt": [x, y, Breite, Höhe]` in Prozent des Bilds (z. B. `[40, 20, 25, 25]`): In der Frage zeigt der Fernseher nur diesen Teil, bei der Auflösung zoomt er auf das ganze Bild. Mit `"aufdecken": true` zoomt das Bild schon während der Frage langsam vom Ausschnitt bis zum ganzen Bild (endet mit der Fragezeit; „⏸ Anhalten“ hält auch den Zoom an) – aber nur bei **Punkten nach Schnelligkeit**, wo frühes Tippen sich lohnt. Bei **Punkten nach Schwierigkeit** bleibt es während der Frage beim Ausschnitt („Bilderrätsel · Ausschnitt“), und bei der Auflösung zoomt das Bild in 3 Sekunden sichtbar aufs Ganze (sonst 1,2 Sekunden). Nicht zusammen mit `"merken"`. |
| 📸 Merkbild | zusätzlich `"bild": "datei.jpg"` **und** `"merken": 8`. Das Bild erscheint erst 8 Sekunden im Vollbild auf dem Fernseher (wie ein Video), danach kommt die Frage **ohne** Bild. `"merken": true` = 8 Sekunden, erlaubt sind 2 bis 60. Geht mit Auswahl-, Schätz-, Zuordnungs- und Richtig-oder-falsch-Fragen, nicht zusammen mit Video oder Audio. |
| Schätzfrage | `"schaetzen": 330` statt Antworten, optional mit `"einheit": "m"`. Geht mit oder ohne Bild. Eine **Toleranz (±)** gibt es nur, wenn sie bei der Frage steht: Mit `"toleranz": 2` gibt es nur bis 2 daneben Punkte (bei Jahreszahlen z. B. ±2 Jahre; `0` = genau). Ohne Toleranz zählt, wer am nächsten dran ist – auch bei Jahreszahlen. Fragen mit „Jahr“ im Text werden als Jahreszahl erkannt (Ziffernblock ohne Komma, Anzeige in Jahren); `"jahr": false` schaltet die Erkennung ab. Die Auflösung als **Pegel** kommt automatisch bei Gewichten (`g`, `kg`, `t` …) und bei Höhen (Einheit `m`/`cm`/`km` und „hoch“, „Höhe“ oder „groß“ in der Frage); mit `"anzeige": "pegel"` oder `"anzeige": "slot"` legst du es selbst fest. |
| 👀 Seh-Test | zusätzlich `"video": "clip.mp4"`. Das Video in den Ordner `videos` neben der Datei legen. Es läuft nach der Ankündigung im Vollbild auf dem Fernseher, danach kommt die Frage. Geht mit jeder Frageart. |
| 🎬 Was passiert gleich? | zusätzlich zu `"video"`: `"aufloesung": 8` – die letzten 8 Sekunden (1–30) des Videos werden zurückgehalten. Vor der Frage stoppt das Video kurz vor dem entscheidenden Moment und bleibt 2,5 Sekunden stehen (Pause-Symbol). Nach dem Antworten kommt erst wieder dieses Standbild (Pause-Symbol klein unten links, wird zum Play-Symbol), eine halbe Sekunde später läuft das Ende im Vollbild („🎬 Und so ging es weiter …“), das letzte Bild bleibt noch kurz stehen, danach kommt die Auflösung. Ideal mit Auswahl: „Was passiert gleich?“ |
| 🎧 Soundcheck | zusätzlich `"audio": "lied.mp3"`. Die Datei in den Ordner `audio` neben der Datei legen (mp3, m4a, ogg oder wav). Optional: `"start": 30` und `"dauer": 10` (Sekunden) spielen nur einen Ausschnitt, `"rueckwaerts": true` spielt ihn rückwärts, `"wiederholen": 3` lässt ihn 3-mal hören (1 bis 5 – praktisch bei sehr kurzen Ausschnitten). Dazwischen sind 2,5 Sekunden Pause, mit `"pause": 4` stellst du sie selbst ein (0,5 bis 10 Sekunden). Geht mit jeder Frageart. |
| 🎵 Spotify | zusätzlich `"spotify": "https://open.spotify.com/track/…"` (Song › Teilen › Link kopieren). Der Ausschnitt läuft auf dem Spotify-Gerät (z. B. Receiver), die Hintergrundmusik pausiert und geht danach an derselben Stelle weiter. `"start"` (Startpunkt, z. B. hinter ein langes Intro) und `"dauer"` (Standard 25 Sekunden wie bei Hitster, höchstens 30), `"wiederholen"` und `"pause"` wie beim Soundcheck; nicht rückwärts. Am Fernseher als **Spotify** (grün) gekennzeichnet. Diese Fragen kommen ins Paket `Musik/Spotify.json` und werden nur gespielt, wenn Spotify verbunden ist (nicht im eigenen WLAN). Mehr: [docs/SPOTIFY.md](docs/SPOTIFY.md) |
| Zuordnung | `"zuordnen": {"Begriff": "Partner", ...}` mit 2 bis 6 Paaren. Die Reihenfolge wird im Spiel gemischt. Nicht zusammen mit einem Bild (dafür ist kein Platz), nur als Merkbild. |
| 🕵️ Wer oder was bin ich? | `"werbinich": ["schwerster Hinweis", ..., "leichtester"]` (3–6, 5 ideal), `"loesung": "Albert Einstein"`, `"vorschlaege": ["Isaac Newton", ...]` – die Lösungen der anderen „Wer bin ich?“-Fragen im Paket kommen automatisch dazu (zusammen 15+). Geantwortet wird nur aus den Vorschlägen. 10 Sekunden je Hinweis (`zeit` gilt nicht), ein `bild` erscheint erst bei der Auflösung. |
| ↕️ Reihenfolge | `"reihenfolge": ["Erster", "Zweiter", ...]` mit 3 bis 6 Begriffen **in der richtigen Reihenfolge** (oben = erster Platz). Mit Wert für die Auflösung: `[["Rad", "um 3500 v. Chr."], ...]` oder `[{"text": "Rad", "wert": "um 3500 v. Chr."}, ...]`. Optional `"oben"` und `"unten"` (je bis 30 Zeichen, Standard „zuerst“/„zuletzt“), z. B. `"oben": "am größten"`. Im Spiel gemischt (nie schon richtig oder genau verkehrt herum). Standardzeit 30 Sekunden. |
| ⚖️ Richtig oder falsch | `"behauptungen": [["Aussage", true], ["Aussage", false], ...]` mit 2 bis 5 Aussagen, `true` = stimmt, `false` = stimmt nicht. Die Reihenfolge wird im Spiel gemischt. Standardzeit 30 Sekunden. |
| 📋 Top-Liste | `"liste": ["Berlin", "Hamburg", ["Frankfurt am Main", "Frankfurt"], ...]` als **Rangliste, Platz 1 zuerst**, gern weit über die gesuchten Plätze hinaus (z. B. 200 Städte). `"top": 30` (5–30, Standard 30) sagt, wie viele zählen; der Rest der Liste dient als Vorschläge und zeigt bei Fehlern den Platz („Platz 36“). Ein Eintrag als Liste nennt andere Schreibweisen (für die Vorschläge). Optional `"vorschlaege": [...]` mit weiteren Namen ohne Platz. Liste und Vorschläge zusammen müssen **mindestens doppelt so viele** Einträge haben wie `top`, sonst verraten die Vorschläge die Lösung; kein Name doppelt. Höchstens eine pro Spiel, vor der letzten Frage. Standardzeit 2 Minuten. |
| 🗺️ Karte | `"karte": "europa"` (oder `"welt"`, `"deutschland"`) und **entweder** `"ort": [45.76, 4.84], "name": "Lyon"` (Breite, Länge – am Handy einen **Pin setzen**, am Fernseher fallen die Pins der Spieler auf die Karte, **richtig** ist ein Pin im **Radius** um den Ort – Standard 300 km (Welt), 100 km (Europa), 25 km (Deutschland), pro Frage mit `"radius": 50` (km); der Radius steht am Handy bei der Frage und erscheint bei der Auflösung als goldener Kreis. Punkte: im Radius 700–1000 (je näher, desto mehr), außerhalb Teilpunkte bis 2500 km (Welt), 1000 km (Europa) bzw. 250 km (Deutschland), mit `"toleranz": 300` (km) einstellbar, danach nichts; bei Punkten nach Schwierigkeit zählt nur „im Radius“; mit `"naechster": true` wird daraus **🎯 Wer kommt am nächsten ran?** – ohne Kreis und ohne `radius`: wer am nächsten dran ist, gewinnt, gleich nah ist bis 3 % (mindestens 1 km) weiter weg; Punkte nach Entfernung bis 800 und +200 für den Nächsten, bei Punkten nach Schwierigkeit bekommen nur die Nächsten die Punkte – gut für Orte, die keiner genau trifft, z. B. das Titanic-Wrack) **oder** `"land": "Österreich"` (am Handy das **Land antippen**, auf der Deutschland-Karte ein **Bundesland**, z. B. `"land": "Sachsen"`; deutscher oder englischer Name). Koordinaten z. B. aus Wikipedia (rechts oben im Artikel). Getippt werden kann nur im **Spielfeld** – dem Ausschnitt, den der Fernseher zeigt; am Handy ist der Rest abgedunkelt und gestrichelt umrandet. Bei der Auflösung erscheint erst die gesuchte Stadt, danach die Linien zu den Pins. Standardzeit 25 Sekunden. |

**Gute Fragen schreiben:** Regeln (Schwierigkeit, Länge, falsche Antworten, Stichtage …) stehen in `REGELN.md` im Fragen-Repo. Mit `node pruefen.js` (im Fragen-Repo oder hier) prüfst du alle Fragendateien auf Fehler und Hinweise. Bilder, Töne und Videos aus freien Archiven (Wikimedia Commons, NASA, Deutsche Digitale Bibliothek …) holt im Fragen-Repo ein GitHub-Workflow über `bildquelle`, `tonquelle` und `videoquelle`. Das steht in `FORMAT.md` und `REGELN.md` dort. Das Spiel selbst liest nur die fertigen Felder `bild`, `antwortbilder`, `audio` und `video`.

Optional bei jeder Frage:
- `"schwierigkeit": 1`, `2` oder `3` für leicht, mittel oder schwer (ohne Angabe gilt 1). Gilt sie für ein ganzes Paket, kannst du `"schwierigkeit": 2` auch oben neben `"paket"` schreiben.
- `"kategorie": "Flaggen"`, sonst gilt der Paketname.
- `"bildnachweis": "Foto: Max Muster, CC BY-SA 4.0 (Wikimedia Commons)"` – Quellenangabe zum Bild; steht klein unten rechts im Bild (bei CC-BY-Lizenzen Pflicht).
- `"tonnachweis": "Ton: Max Muster, CC BY-NC-SA 4.0 (Tierstimmenarchiv Berlin)"` – Quellenangabe zum Ton bei Soundcheck-Fragen (`"audio"`); steht während des Abspielens klein unten rechts.
- `"videonachweis": "Video: Max Muster, CC BY 4.0 (Wikimedia Commons)"` – Quellenangabe zum Video (`"video"`); steht während des Abspielens klein unten rechts (bei CC-BY-Lizenzen Pflicht).
- `"info": "Nintendo begann 1889 mit Spielkarten."` – ein, höchstens zwei Sätze zur Geschichte hinter der Antwort (höchstens 200 Zeichen). Erscheint nach der Auflösung **nur am Handy** als **„💡 Übrigens …“** unter dem Ergebnis (der Fernseher bleibt bei der Auflösung); die Auflösung bleibt dafür 6 Sekunden länger stehen. Im Pub-Quiz sieht es **nur der Gamemaster** (schon während der Frage, zum Vorlesen) – die Handys der Spieler zeigen es dort nicht.
- `"zeit": 30` in Sekunden.
Achte auf die Kommas zwischen den Einträgen. Neue oder geänderte Dateien erscheinen beim nächsten Öffnen der Paketauswahl.

## Videos und Audio für Seh-Test und Soundcheck
- **Format:** MP4 mit H.264-Video und AAC-Ton, am besten 720p und 10 bis 60 Sekunden lang. Auf dem Raspberry Pi 3 kann 1080p ruckeln.
- **Umwandeln** geht mit dem kostenlosen Programm [ffmpeg](https://ffmpeg.org):
  ```bash
  ffmpeg -i mein-video.mov -vf scale=-2:720 -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart clip.mp4
  ```
- **Ton am Laptop:** Browser blockieren Videos mit Ton, solange niemand auf die Seite geklickt hat. Dann läuft das Video stumm mit dem Hinweis „Ton blockiert“, ein Klick oder die Taste **M** schaltet den Ton ein. Am Raspberry Pi ist das schon freigeschaltet.
- **Soundcheck-Beispiel:**
  ```json
  {"audio": "song.mp3", "start": 45, "dauer": 12, "rueckwaerts": true, "frage": "Welcher Song lief rückwärts?", "antworten": ["…", "…", "…", "…"]}
  ```
  Das Quiz schneidet den Ausschnitt selbst zu und dreht ihn um, die Datei bleibt unverändert. Verwende nur Musik, die du privat nutzen darfst.
- **🧪 Technik-Test** (⚙️ › 🛠️ System, in der Lobby): spielt eine Testfrage für jede Frageart und Kombination – Auswahl mit 2–4 Antworten, Bilderrätsel, Antwortbilder (4, 2 und breite Bilder), Merkbild, alle Schätzfrage-Varianten (Slotmaschine, Pegel, Jahr mit Toleranz, mit Bild), Zuordnung, Reihenfolge, Richtig oder falsch, Top-Liste, Karte (Pin und Land, Welt/Europa/Deutschland, kleine Länder, mit Bild), Soundcheck (rückwärts, wiederholt, mit jeder Frageart, gesprochene Sprache), Seh-Test (auch „Was passiert gleich?“ mit `aufloesung`) und Spotify (nur wenn verbunden). Alles nacheinander oder einzeln je Bereich. Außerdem **⭐ Spezialfrage-Screen** und **⚠️ Risikofrage-Screen**: je eine Frage, bei der der Screen sicher kommt (auch wenn Spezial- oder Risikofrage in den Einstellungen aus sind). Läuft wie ein Spiel, auch allein, zählt aber nicht als gespielt – ohne Pause, Stechen, Risiko- und Spezialfrage. Die Testpakete liegen in `fragen/Technik-Test/` (Bilder selbst erzeugt mit `erzeugen.py`) und tauchen nie in normalen Spielen auf.

## Eigene Musik und Jingles
Alle Stücke sind selbst erzeugt, frei nutzbar und klingen einheitlich (A-Dur, 128 BPM, gleiche Klänge). Sie liegen in `sounds/standard/`:
| Datei | Wann | Länge |
|---|---|---|
| `opener.mp3` | Opener „Vier Kacheln“ beim Spielstart und nach der Pause (Erkennungsmotiv A – Cis – E – A); die Animation am Fernseher ist auf diese Zeiten abgestimmt | 4,9 s |
| `quiz-intro.mp3` | Intro beim Spielstart, Folien wechseln im Takt | 22,5 s |
| `block-start.mp3` | Ansage eines neuen Frageblocks | 4,5 s |
| `aufloesung.mp3` | Auflösung jeder Frage | 1,6 s |
| `hinweis.mp3` | neuer Hinweis bei „Wer oder was bin ich?“ (wird je Hinweis eine Stufe höher abgespielt) | 1 s |
| `rangliste.mp3` | Rangliste am Blockende: Spannung, solange die Balken wachsen, Auflösung beim Einsortieren | 13 s |
| `spezialfrage.mp3` | Alarm, wenn die Spezialfrage eingeblendet wird | 3,5 s |
| `risikofrage.mp3` | Roter Alarm vor der Risikofrage (a-Moll, Sirene) | 5,6 s |
| `countdown.mp3` | letzte 10 Sekunden einer Frage: startet leise, baut Spannung auf (wie die Pausenmusik, nur dezenter); bei Sekunde 10 ist die Zeit um, danach klingt ein Schlussakkord aus | 11,8 s |
| `pause-finale.mp3` | letzte Minute der Pause, ein Schlag pro Sekunde zum Countdown | 60 s |
| `siegerehrung.mp3` | Siegerpodest | 10 s |

Die Erzeuger-Skripte liegen daneben. Jede Datei lässt sich ersetzen, hier am Beispiel der Pausenmusik. Intro und Block-Start werden zum Ende ihrer Ansage ausgeblendet, wenn dein Song deutlich länger ist.

**Eigenen Song verwenden:** Leg ihn als `sounds/pause-finale.mp3` in den Quiz-Ordner, also neben den Ordner `standard`. Erlaubt sind auch `.m4a`, `.ogg` und `.wav`. Diese Datei hat Vorrang. Sie wird von Updates nicht angefasst, weil Git sie ignoriert. Löschst du sie, ist wieder die Standardmusik dran.
- **Vom Laptop auf den Pi kopieren:** `scp mein-song.mp3 <benutzer>@quizabend.local:QuizAbend/sounds/pause-finale.mp3`. Ein Neustart ist nicht nötig, die nächste Pause lädt die neue Datei.
- **Länge:** Ideal sind genau 60 Sekunden. Ein längerer Song startet bei 1:00 von vorn und wird zum Pausenende ausgeblendet. Ein kürzerer startet so, dass er genau zum Pausenende aufhört.
- Wird die Pause verlängert oder übersprungen, blendet die Musik aus. Ist „Sounds“ in den Einstellungen aus, bleibt es still.

## 🍻 Pub-Quiz-Modus
Einschalten unter ⚙️ › 🎲 Spiel › Modus **🍻 Pub-Quiz**. Der 👑-Spieler wird zum **Gamemaster**: Er steht nicht in der Spielerliste, beantwortet keine Fragen und taucht nicht in der Rangliste auf.

**Normal und Pub-Quiz im Vergleich:**

| | Normal | 🍻 Pub-Quiz |
|---|---|---|
| Wer spielt | Jeder mit eigenem Handy | **Teams**, ein Handy pro Team (Name bis 20 Zeichen) |
| Wer leitet | Der 👑 spielt mit, das Spiel läuft von selbst | Der **Gamemaster** moderiert und spielt nicht mit |
| Antwortzeit | 20 s (Zuordnung, Reihenfolge, Richtig oder falsch 30 s, Karte 25 s) | **dreimal so lang**: 60 s (90 s, 75 s) – außer Top-Liste |
| 📋 Top-Liste | 2 Minuten, alle tippen gleichzeitig | genauso (2 Minuten, nicht ×3) – Teams bieten gegeneinander |
| Auflösen und weiter | automatisch | per Knopf am Gamemaster-Handy |
| Fragen | zufällig gezogen | vorab planbar („📋 Fragen planen“) |
| Lösung vorab | – | sieht der Gamemaster am Handy |
| „💡 Übrigens“ | auf allen Handys | nur beim Gamemaster, zum Vorlesen |
| Wer hat was geantwortet, nächste Frage | – | sieht der Gamemaster am Handy |
| 📵 Handys weg | – | beim Spielstart: nur das Kapitäns-Handy; in der Pause alle frei, in der letzten Minute rot (abschaltbar) |
| Ewige Bestenliste | Liste der Spieler | eigene Liste der Teams |
| Nach Neustart des Pi | Standard | aus – wieder normal |

**Gespielt wird in Teams:** ein Handy pro Team, der Name ist der Teamname (bis 20 Zeichen, am Fernseher bei Bedarf zweizeilig). Fernseher und Handys sprechen von „Teams“ („Wie heißt euer Team?“, „Wir sind bereit!“, „2 von 3 Teams sind bereit“). Damit sich die Teams besprechen können, gibt es **dreimal so viel Zeit** für jede Frage: 60 statt 20 Sekunden, Zuordnung, Reihenfolge und Richtig oder falsch 90 statt 30, Karten 75 statt 25, Fragen mit eigener `"zeit"` ebenso ×3. Nur bei „Wer oder was bin ich?“ ist es doppelt so viel: alle 20 Sekunden ein neuer Hinweis. Punkte für Tempo werden entsprechend auf die längere Zeit umgerechnet. Die **ewige Bestenliste** führt Teams in einer eigenen Liste – im Pub-Quiz zeigen Lobby und Siegerehrung die Team-Liste, sonst die der Einzelspieler. Auf dem Fernseher steht er in der Lobby als „🎤 Gamemaster“. Der Modus bleibt auch nach einem Neustart des Pi (z. B. nach „Update holen“) an, bis man ihn ausschaltet.

**📵 Handys weg:** Beim **Spielstart** zeigt der Fernseher vor dem Opener „Handys weg!“: Nur das **Kapitäns-Handy** (das Handy, mit dem das Team spielt) bleibt auf dem Tisch, alle anderen kommen in die Tasche – kein Googeln, kein Nachschlagen. Die Team-Handys vibrieren dabei und zeigen oben eine Meldung. Die Seite bleibt stehen, bis der Gamemaster am Handy **„▶️ Los geht's“** tippt – so bleibt Zeit für ein paar Worte. Licht und Spotify-Musik blenden dabei in 6 Sekunden gemeinsam herunter. **In der Pause** steht unten am Fernseher und auf den Handys grün „📱 Handys frei“. In der **letzten Minute** (wenn die Countdown-Musik beginnt) wird der Hinweis rot – „Handys weg – gleich geht's weiter“ –, die Team-Handys vibrieren noch einmal und zeigen die Meldung. Das geht nur, wenn die Quiz-Seite gerade offen ist – ist der Bildschirm aus oder eine andere App vorn, kommt beides, sobald jemand wieder ins Quiz schaut. Beendet der Gamemaster die Pause vorher (oder ist sie ohne Zeitlimit), läuft erst noch 10 Sekunden lang dieser rote Hinweis; ein zweites „Pause beenden“ geht sofort weiter. Abschalten unter ⚙️ › 🎲 Spiel (nur im Pub-Quiz zu sehen). Nicht im Technik-Test.

**📱 Gamemaster am Tablet:** Hält der Gamemaster ein Tablet quer (z. B. iPad, Galaxy Tab; ab 900 Pixel Breite), bekommt er eine eigene Ansicht: links groß die Frage mit Lösung, „💡 Übrigens“ zum Vorlesen und darunter die nächste Frage; rechts alle Teams nach Punkten – während der Frage mit Antwortzeit („✓ 6,2 s“, „tippt …“, „🔌 weg“), bei der Auflösung mit Antwort, ✓/≈/✗, Punkten der Frage und Aufstieg (▲) sowie drei Zahlen (schnellste richtige Antwort, Anteil richtig, Abstand Platz 1 → 2). Oben die Restzeit als Ring, „⏸ Anhalten“ und ⚙️, unten rechts der große Knopf, unten links die Sonderaktionen (⚠️ Risikofrage, ⭐ Spezialfrage für die nächste Frage, ⚑ Frage melden). Haben Teams eine Hue-Lampe, zeigt ein Punkt am Avatar ihre Farbe. Hochkant und am Handy bleibt die gewohnte Ansicht.

**⚠️ Risiko- und ⭐ Spezialfrage von Hand:** Unter „Als Nächstes“ kann der Gamemaster die **nächste Frage** zur Risiko- oder Spezialfrage machen (Handy und Tablet, bis die nächste Frage beginnt). Sie ersetzt die geplante bzw. zufällige und kommt danach in diesem Spiel nicht noch einmal; war sie schon dran, ist der Knopf aus. „Zurücknehmen“ stellt den alten Plan wieder her. Geht nur, wenn das Extra unter ⚙️ › 🎲 Spiel eingeschaltet ist; Risikofrage nur bei Auswahl- und Länderfragen, beides zusammen auf einer Frage nicht.

**Vor dem Spiel – „📋 Fragen planen“** (in der Lobby oder unter ⚙️ › 📚 Fragen): Das Quiz zieht die Fragen wie gewohnt, der Gamemaster kann sie danach bearbeiten:
- **↑ / ↓** ändern die Reihenfolge, auch über Blockgrenzen hinweg (die oberste Frage eines Blocks rutscht mit ↑ ans Ende des vorherigen Blocks).
- **🎲** zieht eine andere Frage aus demselben Block, möglichst mit gleicher Schwierigkeit.
- **📋** zeigt alle Fragen der Pakete des Blocks zum gezielten Auswählen.
- **⭐** legt die Spezialfrage fest (nur wenn die Spezialfrage eingeschaltet ist). Ohne ⭐ wird sie wie gewohnt zufällig gewählt.
- **🎲 Neu** zieht alle Fragen neu. Ändern sich Blöcke oder Pakete, wird der Plan ebenfalls neu gezogen.
- Der Plan **übersteht einen Neustart** (gespeichert in `pubquiz.json`) – man kann ihn also tagsüber vorbereiten. Verbraucht ist er erst, wenn eine Frage daraus gespielt wurde.

**Im Spiel** zeigt das Handy des Gamemasters die Frage **mit Lösung**, wie viele schon geantwortet haben, und unten immer einen großen Knopf mit dem nächsten Schritt:
- Während die Spieler antworten: „⏹ Antworten jetzt schließen“ (optional, sonst läuft die Zeit ab).
- Wenn die Zeit um ist oder alle geantwortet haben, wartet das Spiel: „🔍 Frage auflösen“.
- Nach der Auflösung wartet das Spiel wieder: „➡ Nächste Frage“, am Blockende „📊 Zur Rangliste“, nach der letzten Frage „🏆 Zur Siegerehrung“.
- **Wer hat was geantwortet:** Sind die Antworten zu, listet das Handy jeden Spieler mit seiner Antwort auf – bei Auswahlfragen Buchstabe und Antwort, bei Schätzfragen die Zahl und wie weit daneben, bei Karten die km, bei Ländern das getippte Land, bei Zuordnung, Reihenfolge und Richtig oder falsch „3 von 4“. Grün ✓ = richtig bzw. am nächsten dran, gelb ≈ = Teilpunkte, ✗ = falsch, grau = keine Antwort. So lässt sich gut moderieren („Ben, mutig mit Australien!“).
- **Als Nächstes:** Unten steht die nächste Frage mit Kategorie und Frageart (ohne Lösung), damit sich die Überleitung vorbereiten lässt. Nach der Auflösung steckt diese Vorschau direkt im Knopf „➡ Nächste Frage“ (am Blockende „📊 Zur Rangliste“ mit „Danach, im neuen Block“).
- Intro, Block-Ansage, Rangliste und Pause laufen weiter automatisch, lassen sich aber überspringen.

## 🔒 Sichere Adresse (https)
Im Heim-WLAN kann das Quiz über eine echte https-Adresse laufen, z. B. `https://meinquiz.duckdns.org`. Vorteil: Die Handys dürfen den Bildschirm zuverlässig anlassen (Chrome erlaubt das nur bei https), und die Verbindung ist verschlüsselt. Kostenlos über DuckDNS und Let's Encrypt.

**Ausführlich – was das ist, Vorteile, Abhängigkeiten, Datenschutz, Fehlersuche:** [docs/SICHERE-ADRESSE.md](docs/SICHERE-ADRESSE.md)

**Einrichten (einmalig, am Handy des 👑 unter ⚙️ › 📶 Netzwerk › 🔒 Sichere Adresse):**
1. Am Handy duckdns.org öffnen und anmelden (z. B. mit Google).
2. Einen Namen ausdenken (z. B. `meinquiz`) und „add domain“ tippen.
3. Den **token** oben auf der Seite kopieren, Name und Token in den Einstellungen eintragen, „Einrichten“ tippen.

Der Pi trägt dann seine Heimnetz-IP bei DuckDNS ein, holt das Zertifikat (dafür lädt er beim ersten Mal das Programm acme.sh von GitHub) und erneuert es alle 60 Tage selbst. Das dauert beim ersten Mal 1–3 Minuten. Danach zeigt der Fernseher die https-Adresse im QR-Code, und Handys, die die alte Adresse öffnen, werden umgeleitet. Der Fernseher am Pi selbst bleibt bei `http://localhost`.

- **Fritz!Box & Co.:** Viele Router blockieren Namen, die auf ein Gerät im Heimnetz zeigen („DNS-Rebind-Schutz“). Dann steht in den Einstellungen ein Hinweis. Lösung bei der Fritz!Box: Heimnetz › Netzwerk › Netzwerkeinstellungen › DNS-Rebind-Schutz → den Namen (z. B. `meinquiz.duckdns.org`) eintragen.
- **Eigenes WLAN des Pi:** Dort gibt es kein Internet – die sichere Adresse ruht, das Quiz läuft wie gewohnt über `http://10.42.0.1`.
- Wer beim Umstellen schon mitspielt, muss einmal neu beitreten (neue Adresse = neues Gerät für den Browser).
- Name, Token und Zertifikat liegen in `https.json` und `.https/` (nicht im Git).

## 🎵 Spotify
Während des Spiels läuft deine Spotify-Musik auf einem Spotify-Connect-Gerät im Heimnetz (z. B. dem Receiver). Das Quiz pausiert Spotify bei Opener, Intro, Blockseite, in der letzten Minute der Blockpause (Countdown-Musik) und bei der Siegerehrung sowie bei Musik- und Filmfragen ab der Ankündigung, solange Ton oder Video läuft – vorher wird ausgeblendet, danach geht es weiter. Der Quiz-Ton bleibt am Fernseher.

Braucht **Spotify Premium**, eine kostenlose eigene Spotify-App (developer.spotify.com) und die **sichere Adresse** (https). Nur im Heim-WLAN. Einrichten am Handy des 👑 unter ⚙️ › 🎵 Musik & Licht › 🎵 Spotify.

**Ausführlich – Ablauf, Vorteile, Abhängigkeiten, Einrichten, Datenschutz, Fehlersuche:** [docs/SPOTIFY.md](docs/SPOTIFY.md)

## 💡 Philips Hue
Das Quiz kann das Licht im Raum mitsteuern. Es braucht dafür nur die Hue Bridge im selben Netz, keine Zusatzsoftware.

**Nur im Heim-WLAN:** Hat der Pi sein eigenes WLAN an, ist die Bridge nicht erreichbar – dann bleibt das Licht unverändert, und die Einstellungen zeigen einen Hinweis.

**Einrichten (einmalig, am Handy des 👑 unter ⚙️ › 🎵 Musik & Licht › 💡 Philips Hue):**
1. „Bridge suchen“ tippen. Das braucht Internet; ohne Internet die IP der Bridge eintippen (Hue-App › Einstellungen › Bridges › ⓘ).
2. Den runden Knopf oben auf der Bridge drücken und innerhalb von 30 Sekunden „Verbinden“ tippen.
3. Den Bereich wählen: einen Entertainment-Bereich (z. B. „TV“), einen Raum oder eine Zone. Bridge und Bereich stehen danach oben zusammen in einer Karte; „Ändern“ neben dem Bereich klappt die Auswahl wieder auf.
4. Mit „Testen“ prüfen: Die Lampen pulsieren 3 Sekunden gold (mit „Test stoppen“ abbrechbar), danach ist alles wie vorher.
5. Nur bei einem Entertainment-Bereich: **„🌈 Lichtshow testen“** probiert den schnellen Lichtweg (Hue Entertainment, verschlüsselter Stream über UDP-Port 2100) aus. 5 Sekunden wandern die Antwortfarben über die Lampen; jeder Schritt steht im Protokoll („Hue-Lichtshow: …“). Klappt das, läuft das Licht im Spiel automatisch als Lichtstream (siehe unten).

**Was im Spiel passiert:**
| Moment | Licht |
|---|---|
| Intro, Block-Ansage, Rangliste | Lila, gedimmt |
| Frage | Dunkles Blau-Lila, gedimmt (40 %) (bei Video/Audio fast aus) |
| Auflösung | Sofort hell in der Farbe der richtigen Antwort aufblitzen, nach gut 1 Sekunde in gut 2 Sekunden in derselben Farbe abdunkeln, ganz dunkel nur einen Augenblick die Farbe wechseln und gleich wieder hoch ins dunkle Blau – so läuft der Übergang nicht durch Weiß (A orange-rot, B himmelblau, C warmgelb, D grün; bei Schätz- und Zuordnungsfragen grün) |
| Spezialfrage | Gold, volle Helligkeit, pulsiert, solange der Spezialfrage-Screen zu sehen ist |
| Risikofrage | Dunkelrot, volle Helligkeit, pulsiert während des Alarms |
| Pause zwischen den Blöcken | Hell und warmweiß; in der letzten Minute dimmt es langsam (über die ganze Minute) auf das Lila der nächsten Block-Ansage. Wird die Pause verlängert, wird es wieder hell |
| Spiel angehalten | Warmweiß, halbe Helligkeit |
| Siegerehrung | Farbe des Gewinners, pulsiert |
| Zurück in der Lobby | Licht wie vor dem Spiel |

- Lampen ohne Farbe werden nur gedimmt.
- **Mit einem Entertainment-Bereich** läuft das Licht im Spiel als **Lichtstream** (Hue Entertainment, 25 Bilder pro Sekunde): Das Quiz rechnet Übergänge und Pulsieren selbst – weicher, genauer, ohne Zwischentöne wie Weiß oder Hellblau. Der Stream startet mit dem Opener und endet in der Lobby; so lange reagieren die Lampen des Bereichs nicht auf die Hue-App. Klappt er nicht oder bricht ab (z. B. Bridge-Neustart), nimmt das Quiz für dieses Spiel automatisch den normalen Weg und schreibt den Grund ins Protokoll („Hue: Lichtstream …“). Abschaltbar mit „Schneller Lichtweg (Stream)“.
- **👥 Team-Lampen (nur Pub-Quiz):** Unter ⚙️ › 🎵 Musik & Licht › 💡 Philips Hue lässt sich jede Farblampe von Hand einem Team geben (Antippen des Lampennamens lässt sie in der Lobby 3 Sekunden aufleuchten). Während der Frage leuchtet die Lampe in der Farbe des Teams (50 %), bei der Auflösung 4 Sekunden **grün** (richtig), **gelb** (ein Teil der Punkte, z. B. bei Zuordnen oder Schätzen nach Schnelligkeit) oder **rot** (nichts oder nicht geantwortet), danach wieder Teamfarbe. Alle anderen Phasen und Lampen ohne Team: normales Licht. Die Zuordnung merkt sich der Pi über den **Teamnamen** (Groß-/Kleinschreibung egal, auch nach einem Neustart): Kommt ein Team mit demselben Namen wieder, hat es seine Lampe; benennt es sich in der Lobby um, wandert sie mit. Ist ein Team gerade nicht da, steht es in der Auswahl als „(noch nicht da)“. Mit Lichtstream schalten alle Team-Lampen gleichzeitig, ohne Stream kurz nacheinander (Einzelbefehle).
- **Lichteffekt im Stream** (abschaltbar): **Puls im Sekundentakt, wenn der Countdown rot wird** – in den letzten 5 Sekunden leuchtet das Licht bei jeder Zahl kurz auf, jedes Mal etwas heller.
- **Ohne Stream** (Raum, Zone oder Schalter aus) schickt das Quiz jeden Lichtwechsel als einen Gruppenbefehl an den ganzen Bereich, so schalten alle Lampen gleichzeitig. Die Bridge erlaubt etwa einen Gruppenbefehl pro Sekunde.
- Läuft gleichzeitig Hue Sync (App oder Sync Box) für denselben Bereich, ignoriert die Bridge die Befehle des Quiz. Hue Sync also vorher ausschalten.
- Die Zugangsdaten liegen in `hue.json` im Quiz-Ordner (nicht in Git). „Verbindung trennen“ löscht sie.

## Einstellungen (optional, beim Start setzen)
| Variable | Bedeutung | Standard |
|---|---|---|
| `FRAGEN` | Fragen pro Runde | 10 |
| `SEKUNDEN` | Zeit pro Frage | 20 |
| `RANGLISTE` | zusätzlich eine Rangliste nach jeder X. Frage (0 = nur am Blockende) | 0 |
| `PORT` | Port des Servers | 3000 |
| `HOST_IP` | Adresse im QR-Code erzwingen | automatisch |

Beispiel (Mac/Linux): `FRAGEN=15 SEKUNDEN=15 node server.js`
Beispiel (Windows, Eingabeaufforderung): `set FRAGEN=15 && node server.js`

## Probleme?
- **Etwas war komisch, das Spiel lief aber weiter:** ⚙️ › 🛠️ System › 🩺 Fehler zeigt, was abgefangen wurde (mit Frage und Uhrzeit) – Protokoll kopieren und an Claude schicken. Eine Frage, die sich nicht auflösen lässt, wird übersprungen.
- **Stecker gezogen, während gespeichert wurde:** Bestenliste, Verlauf und Einstellungen bleiben erhalten. Ist eine Datei doch beschädigt, wird die letzte Sicherung geladen (steht dann unter 🩺 Fehler).
- **Handy lädt die Seite nicht:** Handy und Laptop müssen im selben WLAN sein (kein Gäste-WLAN). Unter Windows die Firewall-Freigabe prüfen. Wenn der QR-Code eine falsche Adresse zeigt (z. B. wegen VPN), starte mit `HOST_IP=<deine-IP>`.
- **„Port 3000 ist schon belegt“:** Das Quiz läuft schon in einem anderen Fenster. Schließe es oder nutze `PORT=3001`.

## Aufbau (zum Weiterentwickeln)
- `server.js`: Spiellogik und Webserver (nur Node.js, keine Zusatzpakete). Echtzeit per Server-Sent Events.
- `public/tv.html`: Fernseher-Ansicht (Lobby, Frage, Auflösung, Rangliste, Siegerpodest)
- `public/play.html`: Handy-Controller
- `public/qr.js`: QR-Code-Generator (funktioniert offline)
- `anleitung.json` und `public/anleitung.js`: Anleitung „So geht QuizAbend“ (Texte bzw. Grafiken je Folie)
- `public/karte.js` und `public/karten/*.json`: Karten für Geografie-Fragen, offline. Erzeugt mit `node karten/erzeugen.js` aus `karten/quelle/`: Länder aus **Natural Earth** (gemeinfrei, über das npm-Paket `world-atlas`, ISC), Bundesländer aus **deutschlandGeoJSON** (github.com/isellsoap/deutschlandGeoJSON, Unlicense = gemeinfrei). Deutsche Ländernamen in `karten/namen.js`.
- `public/icons.js`: Symbole aus **Font Awesome Free** (https://fontawesome.com, Icons unter CC BY 4.0), funktioniert offline. Im Code stehen weiter Emojis; `icons.js` tauscht sie beim Anzeigen gegen die Symbole (Spieler-Avatare und Gesichter wie 🤫 bleiben Emojis). Erzeugt mit `public/icons-erzeugen.py` – neue Symbole dort eintragen.
- `public/avatare/`: Bilder der Spieler-Avatare (aus Noto Color Emoji, SIL Open Font License 1.1, erzeugt mit `python3 public/avatare/erzeugen.py`) – `public/avatare.js` tauscht Avatar-Emojis auf Fernseher und Handy gegen diese Bilder, damit sie überall gleich aussehen (sonst hat jedes Handy seinen eigenen Emoji-Stil).
- `public/fonts/jost-600.woff2`, `jost-800.woff2`, `jost-900.woff2`: Schrift **Jost** (SIL Open Font License 1.1, `JOST-OFL.txt` daneben) für die Überschriften im 🎁 Wrapped und das gespeicherte Bild – liegt lokal, braucht kein Internet
- `public/fonts/texgyreadventor-bold.otf`: Schrift **TeX Gyre Adventor** (GUST Font License, liegt daneben) für Ticket und Spielerkarten in der Lobby – liegt auf dem Pi, braucht kein Internet.
- `hue.js`: Philips-Hue-Steuerung (Kopplung, Bereich, Licht je Spielphase)
- `hue-dtls.js`: kleiner DTLS-Client für Hue Entertainment (nur das Verfahren, das die Bridge verlangt; keine Abhängigkeiten), Test: `node code-pruefung/hue-dtls.js`
- `rueckblick.js`: 📊 Rückblick nach dem Spiel berechnen (Verlauf, Momente, „Dein Abend“); Test: `node code-pruefung/rueckblick.js`
- `wrapped.js`: 🎁 Wrapped am Abendende (Karten, Quiz-Typ, Vorschau-Daten; Abend in `abend.json`); Test: `node code-pruefung/wrapped.js`
- `pizustand.js`: 🌡️ Temperatur, Takt und Drosselung des Pi (⚙️ › 🛠️ System); Test: `node code-pruefung/temperatur.js`
- `spielstaende.js`: 💾 Spielstände im Hauptmenü (`spielstaende.json`, `spielstaende/`); Test: `node code-pruefung/spielstaende.js`, laufendes Spiel fortsetzen: `node code-pruefung/fortsetzen.js`
- `bestenliste.js`: 🏆 ewige Bestenliste (`bestenliste.json`); Test: `node code-pruefung/bestenliste.js`
- `meldungen.js`: ⚑ gemeldete Fragen (`meldungen.json`); Test: `node code-pruefung/meldungen.js`
- `spotify.js`: Spotify Connect (Pause/Weiter passend zum Spiel), `zertifikat.js`: sichere Adresse (https über DuckDNS + Let's Encrypt)
- `speicher.js`: 💾 Speicher der SD-Karte messen (frei, Aufteilung), Warnstufen, Aufräumen; Test: `node code-pruefung/speicher.js`
- `sounds/`: Pausenmusik (`standard/` mit Erzeuger-Skript, eigene Datei daneben)
- `fragen/`: der 🧪 Technik-Test; `fragen/_repo/`: Kopie des Fragen-Repos (`fragenrepo.js`)
- `code-pruefung/`: automatische Prüfungen, alle auf einmal mit `node code-pruefung/alle.js` (läuft auch auf GitHub bei jedem PR)
- `ablage.js`: 💾 speichert alle Dateien so, dass ein gezogener Stecker sie nicht zerstört (Sicherung als `.bak`, beschädigte Fassung als `.kaputt`); Test: `node code-pruefung/ablage.js`
- `fehlerlog.js`: 🩺 fängt unerwartete Fehler ab, statt abzustürzen (`fehler.json`); Test: `node code-pruefung/absturz.js`
- `einstellungen.json`: gewählte Pakete (legt das Spiel selbst an)
