# Speicher und Temperatur des Pi
> Technische Notizen für Claude (Anleitung für Menschen: `LIESMICH.md`). Regeln und Wegweiser stehen in `CLAUDE.md`.

- Speicher der SD-Karte (⚙️ › 💾 Speicher, gelb < 2 GB, rot < 500 MB mit Hinweis am Fernseher, Aufräumen ohne root): `speicher.js`, Test `node code-pruefung/speicher.js`, Werte zum Testen mit `SPEICHER_TEST`.
- Temperatur des Pi (⚙️ › 🛠️ System › 🌡️, live alle 10 s per `/api/temperatur`, Verlauf 30 min, „gebremst bei Frage N“, Strom; nur Handy, kein Hinweis am Fernseher): `pizustand.js`, Test `node code-pruefung/temperatur.js`, Werte zum Testen mit `PI_TEST` (+ `PI_TEST_MS`).

## „Bist du sicher?“ (Neustart, Ausschalten, Update)
`sicherFrage({ titel, text, ja, rot, tun })` in `play.html` zeigt ein Fenster von unten (Stil wie „Du“, außerhalb von `main`). `sysAction()` nutzt es für Neustart, Ausschalten und WLAN-Test immer, für „Update holen“ nur bei laufendem Spiel oder fast vollem Speicher. Für neue Rückfragen, bei denen etwas verloren geht, dieses Fenster nehmen; die übrigen Knöpfe („Spiel beenden“, Trennen, Entfernen) fragen weiter mit „Nochmal tippen“ nach.
