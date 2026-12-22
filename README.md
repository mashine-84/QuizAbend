# QuizAbend

Ein Party-Quiz auf Deutsch für 2 bis 8 Spieler. Der Fernseher zeigt das Spiel, jedes Handy ist ein Controller. Eine App braucht niemand: QR-Code scannen, Namen eingeben, mitspielen.

![Lobby am Fernseher: QR-Code zum Mitspielen und die Spieler, die schon da sind](docs/bilder/lobby.png)

## Was es kann
- **Viele Fragearten:** Quizfragen, Schätzfragen, Orte auf der Karte, Reihenfolge, Zuordnen, „Wer oder was bin ich?“, Bilderrätsel, Ton- und Videofragen, Top-Listen
- **Pub-Quiz-Modus:** Teams spielen gegeneinander, ein Gamemaster führt am Handy oder Tablet durch den Abend
- **Drumherum:** Bestenliste über alle Abende, Rückblick nach dem Spiel, auf Wunsch Licht mit Philips Hue und Musik mit Spotify
- **Läuft zu Hause:** auf dem Laptop oder als feste Quiz-Box auf einem Raspberry Pi

## Loslegen
1. [Node.js](https://nodejs.org) installieren.
2. Dieses Repo herunterladen und `start-windows.bat` (Windows) bzw. `start-mac.command` (Mac) starten, oder im Ordner `node server.js`.
3. Laptop an den Fernseher anschließen, QR-Code mit den Handys im selben WLAN scannen.

**Fragen sind nicht dabei**, nur ein kleiner Technik-Test. Wie du eigene Fragen anlegst, steht in der Anleitung unter [Eigene Fragen und Pakete](LIESMICH.md#eigene-fragen-und-pakete).

## Weiterlesen
- [LIESMICH.md](LIESMICH.md): ausführliche Anleitung (Einrichtung, Raspberry Pi, Ablauf, Einstellungen, Hilfe bei Problemen)
- [docs/](docs): [sichere Adresse (https)](docs/SICHERE-ADRESSE.md), [Spotify](docs/SPOTIFY.md) und technische Notizen
