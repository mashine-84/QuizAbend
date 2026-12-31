// QuizAbend – kleiner Spielserver ohne zusätzliche Pakete.
// Start: node server.js   (danach öffnet sich die TV-Ansicht im Browser)

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { exec, execFile } = require('child_process');
const hue = require('./hue');   // Philips Hue (optional)

const PORT = Number(process.env.PORT) || 3000;
const DEFAULT_PER_GAME = Number(process.env.FRAGEN) || 10;
const QUESTION_TIME_MS = (Number(process.env.SEKUNDEN) || 20) * 1000;
const MATCH_TIME_MS = 30000;   // Zuordnen braucht etwas länger
const TF_TIME_MS = 30000;      // Richtig oder falsch: mehrere Aussagen lesen
const ORDER_TIME_MS = 30000;   // Reihenfolge: alles lesen und sortieren
const WER_HINWEIS_MS = 10000;  // Wer oder was bin ich?: Zeit je Hinweis (Fragezeit = Hinweise × 10 s): gut 3 s lesen, der Rest zum Nachdenken
const WER_PUB_ZEIT = 2;        // … im Pub-Quiz nur ×2 (20 s je Hinweis), sonst zieht es sich
const LISTE_TIME_MS = 120000;  // Top-Liste: alle Teams tippen gleichzeitig (gilt auch im Pub-Quiz, nicht ×3)
const LISTE_STEP_MS = 2200;    // Top-Liste: Antwort für Antwort aufdecken (vor einem Fehler und vor dem Rest des Bretts doppelt so lange)
const LISTE_GEBOTE_MS = 2500;  // Top-Liste: Gebote erst nach dem Tippen zeigen – Grundzeit …
const LISTE_GEBOT_MS = 1200;   // … plus je Gebot (nacheinander aufgedeckt, das höchste zuletzt)
const LISTE_PUNKTE = 100;      // Top-Liste: Punkte je Antwort im Gebot (Schaffen = 100 %, Scheitern: alle anderen je 50 %)
const LISTE_TOP_MAX = 30;
const PUB_ZEIT = 3;            // Pub-Quiz: dreimal so viel Zeit (Teams sollen sich besprechen) – gilt für alle Fragezeiten
// Pub-Quiz: „Handys weg!“ vor dem ersten Opener (Spielstart) – ohne Zeitlimit: der Gamemaster startet von Hand („▶️ Los geht's“),
// damit er noch ein paar Worte sagen kann. Licht und Spotify blenden dabei in 6 s herunter.
const HANDYS_ROT_MS = 10000;   // Pub-Quiz: Pause von Hand beendet – so lange steht noch „Handys weg – gleich geht's weiter“
const IDENT_MS = 4900;         // Opener „Vier Kacheln“ (Spielstart und nach der Pause), passend zu sounds/opener.mp3
const TIEBREAK_MS = 6000;      // Ansage „Stechen!“ bei Gleichstand auf Platz 1
const TIEBREAK_MAX = 10;       // Sicherheitsnetz: so oft wird höchstens gestochen (eigentlich entscheidet schon die erste Runde)
const VIP_WEG_MS = 3 * 60000;      // 👑 (im Pub-Quiz der Gamemaster) bleibt so lange, wenn sein Handy kurz weg ist (App gewechselt, Standby)
const LOBBY_AWAY_MS = Number(process.env.LOBBY_AWAY_MS) || 15 * 60000;   // Lobby: so lange bleibt ein Spieler mit gesperrtem Handy angemeldet
const INTRO_MS = 3000;         // Ankündigung mit Countdown 3-2-1
const PREVIEW_MS = 6000;       // Zuordnen: Begriffe vorab zeigen
const VOTES_MS = 3500;         // erst zeigen, wer was gewählt hat …
const REVEAL_MS = 5000;        // … dann die Lösung
const ESTIMATE_REVEAL_MS = 11500;
const MAP_REVEAL_MS = 8000;       // Karte: Ring, Linien und Liste
const INFO_MS = 6000;             // Frage mit "info": so viel länger bleibt die Auflösung stehen (zum Lesen)
const INFO_MAX = 200;             // Zeichen
const MAP_VOTES_MS = 5000;        // Karte: Pins fallen nacheinander bzw. Länder färben sich // Schätzfrage: Zahl läuft erst wie eine Slotmaschine, dann die Liste
const MATCH_STEP_MS = 2200;    // Zuordnen: Paar für Paar auflösen
const ORDER_STEP_MS = 1800;    // Reihenfolge: Platz für Platz einsortieren
const SCORES_MS = 15000;        // Balken bauen sich auf, dann sortieren sich alle ein
const SCORES_EVERY = Number(process.env.RANGLISTE) || 0; // Rangliste nur am Blockende (optional zusätzlich alle X Fragen)
const OPENING_MS = 22500;      // Intro beim Spielstart (passt zur Intro-Musik: 12 Takte bei 128 BPM)
const BLOCK_MS = 4500;         // Ankündigung eines neuen Frageblocks
const SPECIAL_MS = 3500;       // Animation "Spezialfrage"
const RISK_MS = 6000;          // Alarm "Risikofrage" vor der Frage (Jingle 5,6 s)
const RISK_CURVE = 5;          // Risikofrage: Gewicht e^(5·Fortschritt) – je später, desto wahrscheinlicher

// Schwierigkeit: Gewichte (Stufe 1/2/3) am Anfang, in der Mitte und am Ende des Spiels.
// Dazwischen wird linear übergeblendet – über alle Blöcke hinweg.
const DIFFICULTY_CURVE = [[94, 5, 1], [50, 35, 15], [15, 35, 50]];
const MAX_PLAYERS = 8;
const MIN_PLAYERS = 2;

const FRAGEN_DIR = path.join(__dirname, 'fragen');
const fragenRepo = require('./fragenrepo');   // Fragen-Repo (eigenes Git-Repo, Kopie unter fragen/_repo)
const meldungen = require('./meldungen');   // „⚑ Stimmt was nicht?“ – gemeldete Fragen (meldungen.json)
const { pickNext, ohneGleichesBild } = require('./fragenmix');   // Abwechslung bei den Fragearten (Reihenfolge im Spiel), jedes Bild nur einmal
const spielstaende = require('./spielstaende');   // 💾 Spielstände (Hauptmenü): je Runde eigene Bestenliste, Verlauf, Abend, Einstellungen
const bestenliste = require('./bestenliste');   // 🏆 Ewige Bestenliste (bestenliste.json)
if (spielstaende.aktiv() !== 1) bestenliste.oeffnen(spielstaende.pfad('bestenliste.json'));
const zertifikat = require('./zertifikat');   // sichere Adresse (https) im Heim-WLAN: DuckDNS + Let's Encrypt
const spotify = require('./spotify');         // Spotify Connect: Hintergrundmusik passend zum Spiel, Spotify-Musikfragen
const rueckblick = require('./rueckblick');   // 📊 Rückblick nach dem Spiel (Punkteverlauf, Momente, „Dein Abend“)
const wrappedRechnen = require('./wrapped');   // 🎁 Wrapped am Ende des Abends (über alle Runden)
const speicher = require('./speicher');      // 💾 Speicher der SD-Karte: frei/belegt, Aufräumen (⚙️ › 💾 Speicher)
const ablage = require('./ablage');
const fehlerlog = require('./fehlerlog');
const pizustand = require('./pizustand');    // 🌡️ Temperatur, Takt, „bremst sich“ (⚙️ › 🛠️ System)
const HTTPS_PORT = Number(process.env.HTTPS_PORT) || 443;
const SOUNDS_DIR = path.join(__dirname, 'sounds');
const HOTSPOT_FILE = path.join(__dirname, 'hotspot.json'); // von raspberry-pi/setup.sh angelegt: {ssid, password}
const UNDER_SYSTEMD = !!process.env.INVOCATION_ID;           // läuft als Dienst (Pi) -> Neustart nach Update automatisch
// Dateien des geladenen Spielstands: immer frisch fragen, der Pfad wechselt mit dem Spielstand
const settingsFile = () => spielstaende.pfad('einstellungen.json');
const historyFile = () => spielstaende.pfad('verlauf.json');   // welche Frage wann zuletzt gespielt wurde (über Spiele hinweg)

// ---------- Verlauf: möglichst keine Wiederholungen über mehrere Spieleabende ----------
let history = ablage.laden(historyFile()) || {};
let historyTimer = null;
function markPlayed(uid) {
  history[uid] = Date.now();
  clearTimeout(historyTimer);
  historyTimer = setTimeout(historySpeichern, 1500);
}
function historySpeichern() {
  clearTimeout(historyTimer); historyTimer = null;
  try { ablage.schreiben(historyFile(), JSON.stringify(history), { sofort: false }); } catch (e) { console.log('  Verlauf nicht gespeichert:', e.message); }
}
// Aus einer Auswahl die „frischesten“ Fragen: nie gespielte zuerst, sonst das älteste Drittel
function fresher(list) {
  if (list.length < 2) return list;
  const unplayed = list.filter(q => !history[q.uid]);
  if (unplayed.length) return unplayed;
  const sorted = [...list].sort((a, b) => history[a.uid] - history[b.uid]);
  return sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 3)));
}
const VIDEO_TYPES = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/mp4' };
const AUDIO_TYPES = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav' };
const MEDIA_MAX_MS = 5 * 60 * 1000; // Sicherheitsnetz, falls der Fernseher das Ende von Video/Audio nicht meldet
const IMAGE_TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

const VERSION = String(Date.now()); // ändert sich bei jedem Neustart -> Bildschirme laden neu
const COLORS = ['#ff4d6d', '#4dabf7', '#ffd43b', '#51cf66', '#cc5de8', '#ff922b', '#22d3ee', '#f783ac'];
// Tiere für alle, dazu 12 Nicht-Tiere ohne gelbe Smiley-Gesichter (für Pub-Quiz-Teams, Dez. 2026; 36 = am Handy 6 volle Reihen) – Liste wie in public/avatare.js und public/avatare/erzeugen.py
const AVATARS = ['🦊', '🐼', '🐸', '🦁', '🐙', '🐵', '🦄', '🐧', '🐶', '🐱', '🐯', '🐨', '🐷', '🐮', '🐰', '🐻', '🐲', '🦉', '🐝', '🦖', '🐢', '🦀', '🐳', '🦩', '🛸', '🔮', '🤖', '👾', '🚀', '🎸', '👻', '🎭', '🥒', '🎓', '🃏', '🧨'];

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// =====================================================================
// Fragenpakete:  fragen/<Hauptkategorie>/<Paket>.json  (+ Bilder daneben oder in bilder/)
// =====================================================================
let packs = [];        // [{id, group, name, questions, kinds}]
let packErrors = [];   // [{file, error}]

function jsonErrorText(err, text) {
  const m = /position (\d+)/.exec(err.message);
  const line = m ? text.slice(0, Number(m[1])).split('\n').length : null;
  return (line ? `Zeile ${line}: ` : '') + 'JSON-Fehler – fehlt ein Komma, eine Klammer oder ein Anführungszeichen?';
}

function resolveImage(dir, name, sub = 'bilder', types = IMAGE_TYPES) {
  for (const rel of [path.join(dir, name), path.join(dir, sub, name)]) {
    const full = path.join(FRAGEN_DIR, rel);
    if (full.startsWith(FRAGEN_DIR) && types[path.extname(full).toLowerCase()] && fs.existsSync(full))
      return '/media/' + rel.split(path.sep).map(encodeURIComponent).join('/');
  }
  return null;
}

// Schätzfragen mit Pegel-Anzeige: Gewichte immer, Längen nur bei Höhen ("Wie hoch …", "Höhe", "Wie groß …")
// ---------- Geografie: Karten (public/karten/*.json, erzeugt von karten/erzeugen.js) ----------
const KARTEN_DIR = path.join(__dirname, 'public', 'karten');
const KARTEN_NAMEN = require('./karten/namen.js');
const KARTEN = {};   // name -> { regions: Map(id -> {n, c}), cos, k, lon0 }
for (const f of (() => { try { return fs.readdirSync(KARTEN_DIR); } catch (_) { return []; } })()) {
  if (!f.endsWith('.json')) continue;
  try {
    const m = JSON.parse(fs.readFileSync(path.join(KARTEN_DIR, f), 'utf8'));
    const cos = Math.cos(m.lat0 * Math.PI / 180), [x0, y0, w, h] = m.vb;
    // Spielfeld (= Sichtbereich der Karte) in Breite/Länge: nur dort darf getippt werden
    const field = { s: -(y0 + h) / m.k, n: -y0 / m.k, w: x0 / (cos * m.k) + m.lon0, e: (x0 + w) / (cos * m.k) + m.lon0 };
    const inField = r => r.b[2] >= x0 && r.b[0] <= x0 + w && r.b[3] >= y0 && r.b[1] <= y0 + h;
    KARTEN[m.name] = { title: m.title, field, regions: new Map(m.regions.filter(inField).map(r => [r.id, { n: r.n }])) };
  } catch (e) { console.log('  Karte ' + f + ' nicht lesbar: ' + e.message); }
}
// Wie weit daneben noch Punkte gibt (km): Welt grob, Deutschland fein
const MAP_RANGE_KM = { welt: 2500, europa: 1000, deutschland: 250 };
// Pin-Fragen: bis zu diesem Abstand (km) zählt ein Tipp als richtig – pro Frage mit "radius" einstellbar
const MAP_RADIUS_KM = { welt: 300, europa: 100, deutschland: 25 };
const inMapField = (map, [lat, lon]) => { const f = KARTEN[map].field, t = 0.02; return lat >= f.s - t && lat <= f.n + t && lon >= f.w - t && lon <= f.e + t; };
const MAP_TIME_MS = Math.round(QUESTION_TIME_MS * 1.25);   // Karte zoomen und tippen dauert etwas länger
function findRegion(map, name) {
  const want = String(name).trim().toLowerCase(), k = KARTEN[map];
  const alias = KARTEN_NAMEN.ALIAS[want];
  for (const [id, r] of k.regions) if (id.toLowerCase() === want || r.n.toLowerCase() === want || id === alias) return id;
  return null;
}
function kmBetween(a, b) {
  const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const WEIGHT_UNIT = /^(mg|g|kg|t|gramm|kilo(gramm)?|tonnen?|pfund)$/i;
const LENGTH_UNIT = /^(mm|cm|m|km|meter|zentimeter|kilometer)$/i;
const HEIGHT_TEXT = /(?<![\wäöüß])(hoch|hohe[nrs]?|höhe|höher|groß|große[nrs]?)(?![\wäöüß])/i;   // \b kennt kein ß
// Top-Liste: Vergleichsschlüssel für Namen (Groß/klein, Akzente, Bindestriche egal; ä = ae, damit Kuhn ≠ Kühn)
const listeKey = w => String(w).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
function normalizeQuestion(q, dir, packName, packLevel) {
  if (!q || typeof q !== 'object') throw new Error('ist kein gültiger Eintrag');
  if (!q.frage) throw new Error('das Feld "frage" fehlt');
  const level = Number(q.schwierigkeit ?? packLevel ?? 1);
  if (![1, 2, 3].includes(level)) throw new Error('"schwierigkeit" muss 1, 2 oder 3 sein');
  const base = { category: q.kategorie || packName, text: String(q.frage), level, timeMs: Number(q.zeit) > 0 ? Number(q.zeit) * 1000 : null, image: null };
  // "info": ein Satz zur Geschichte hinter der Antwort – erscheint bei der Auflösung („💡 Übrigens …“)
  if (q.info !== undefined) {
    const info = String(q.info).replace(/\s+/g, ' ').trim();
    if (!info) throw new Error('"info" ist leer');
    if (info.length > INFO_MAX) throw new Error(`"info" ist zu lang (${info.length} Zeichen, höchstens ${INFO_MAX})`);
    base.info = info;
  }
  if (q.bild) {
    base.image = resolveImage(dir, String(q.bild));
    if (!base.image) throw new Error(`Bild "${q.bild}" nicht gefunden (in den Ordner "bilder" neben der Datei legen)`);
    // Quellenangabe (Fotograf, Lizenz) – steht klein am Bild; bei CC BY Pflicht
    if (q.bildnachweis) base.credit = String(q.bildnachweis).replace(/\s+/g, ' ').trim().slice(0, 120);
  }
  // Antwortbilder: je Antwort ein Foto – die Antwortkacheln am Fernseher werden zu Bildern, die Namen erscheinen erst bei der Auflösung
  if (q.antwortbilder !== undefined) {
    const n = Array.isArray(q.antworten) ? Math.min(q.antworten.length, 4) : 0;
    if (!n) throw new Error('"antwortbilder" geht nur zusammen mit "antworten"');
    if (!Array.isArray(q.antwortbilder) || q.antwortbilder.length !== n) throw new Error(`"antwortbilder" braucht genau ein Bild je Antwort (${n})`);
    if (q.bild || q.video || q.audio || q.spotify) throw new Error('"antwortbilder" geht nicht zusammen mit "bild", "video", "audio" oder "spotify"');
    base.answerImages = q.antwortbilder.map(name => {
      const url = resolveImage(dir, String(name));
      if (!url) throw new Error(`Antwortbild "${name}" nicht gefunden (in den Ordner "bilder" neben der Datei legen)`);
      return url;
    });
    if (new Set(base.answerImages).size !== n) throw new Error('"antwortbilder": jedes Bild nur einmal');
    if (q.antwortbildnachweise !== undefined) {
      if (!Array.isArray(q.antwortbildnachweise) || q.antwortbildnachweise.length !== n) throw new Error(`"antwortbildnachweise" braucht genau einen Nachweis je Bild (${n})`);
      base.answerCredits = q.antwortbildnachweise.map(t => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 120));
    }
  } else if (q.antwortbildnachweise !== undefined) throw new Error('"antwortbildnachweise" braucht "antwortbilder"');
  // Bildausschnitt: in der Frage nur ein Teil des Bilds, bei der Auflösung das ganze; "aufdecken": langsam herauszoomen
  if (q.ausschnitt !== undefined) {
    const a = Array.isArray(q.ausschnitt) ? q.ausschnitt.map(Number) : [];
    if (!base.image) throw new Error('"ausschnitt" braucht ein "bild"');
    if (a.length !== 4 || !a.every(Number.isFinite)) throw new Error('"ausschnitt" muss [x, y, Breite, Höhe] in Prozent des Bilds sein, z. B. [40, 20, 25, 25]');
    const [x, y, w, h] = a;
    if (x < 0 || y < 0 || w < 5 || h < 5 || x + w > 100.001 || y + h > 100.001) throw new Error('"ausschnitt" muss im Bild liegen (x, y ab 0; Breite, Höhe mindestens 5; x + Breite und y + Höhe höchstens 100)');
    base.crop = a;
  }
  if (q.aufdecken !== undefined) {
    if (typeof q.aufdecken !== 'boolean') throw new Error('"aufdecken" muss true oder false sein');
    if (q.aufdecken && !base.crop) throw new Error('"aufdecken" braucht einen "ausschnitt" (dort beginnt das Bild)');
    base.reveal = !!q.aufdecken;
  }
  if (q.merken !== undefined && q.merken !== false) {
    // Merkbild: das Bild erst nur kurz im Vollbild zeigen, die Frage kommt danach ohne Bild
    const secs = q.merken === true ? 8 : Number(q.merken);
    if (!base.image) throw new Error('"merken" braucht ein "bild"');
    if (q.video || q.audio) throw new Error('"merken" geht nicht zusammen mit "video" oder "audio"');
    if (base.crop) throw new Error('"merken" geht nicht zusammen mit "ausschnitt"');
    if (!(secs >= 2 && secs <= 60)) throw new Error('"merken" muss true oder eine Sekundenzahl von 2 bis 60 sein');
    base.flash = secs;
  }
  if (q.video) {
    base.video = resolveImage(dir, String(q.video), 'videos', VIDEO_TYPES);
    if (!base.video) throw new Error(`Video "${q.video}" nicht gefunden (mp4/webm in den Ordner "videos" neben der Datei legen)`);
    // Quellenangabe zum Video (Urheber, Lizenz) – steht beim Abspielen klein unten rechts; bei CC BY Pflicht
    if (q.videonachweis) base.videoCredit = String(q.videonachweis).replace(/\s+/g, ' ').trim().slice(0, 120);
  }
  if (q.aufloesung !== undefined) {
    // „Was passiert gleich?“: die letzten N Sekunden des Videos laufen erst bei der Auflösung (vor dem Ergebnis)
    const secs = Number(q.aufloesung);
    if (!base.video) throw new Error('"aufloesung" braucht ein "video"');
    if (!(secs >= 1 && secs <= 30)) throw new Error('"aufloesung" muss eine Sekundenzahl von 1 bis 30 sein');
    base.videoEnde = secs;
  }
  if (q.spotify && (q.audio || q.video)) throw new Error('"spotify" geht nicht zusammen mit "audio" oder "video"');
  if (q.spotify) {
    // Spotify-Musikfrage: Ausschnitt eines Songs läuft auf dem Spotify-Gerät (z. B. Receiver), nicht am Fernseher
    base.spotify = spotify.trackUri(q.spotify);
    if (!base.spotify) throw new Error('"spotify" muss ein Link zu einem Song sein (in Spotify: Song › Teilen › Link kopieren)');
    if (q.rueckwaerts) throw new Error('"rueckwaerts" geht bei Spotify-Fragen nicht');
  }
  if (q.audio || q.spotify) {
    if (q.audio) base.audio = resolveImage(dir, String(q.audio), 'audio', AUDIO_TYPES);
    if (q.audio && !base.audio) throw new Error(`Audio "${q.audio}" nicht gefunden (mp3/m4a/ogg/wav in den Ordner "audio" neben der Datei legen)`);
    // Quellenangabe zum Ton (Aufnahme, Lizenz) – steht beim Soundcheck klein unten rechts; bei CC BY Pflicht
    if (q.tonnachweis && q.audio) base.audioCredit = String(q.tonnachweis).replace(/\s+/g, ' ').trim().slice(0, 120);
    const start = Number(q.start ?? 0), dauer = q.dauer === undefined ? (q.spotify ? 25 : null) : Number(q.dauer);   // Spotify: Standard 25 s (wie Hitster)
    if (q.spotify && !(dauer <= 30)) throw new Error('"dauer" darf bei Spotify-Fragen höchstens 30 Sekunden sein');
    if (!(start >= 0) || (dauer !== null && !(dauer > 0))) throw new Error('"start" und "dauer" müssen Sekunden (Zahlen) sein');
    // "wiederholen": so oft ist der Ausschnitt zu hören (1–5), z. B. 3 bei einer Sekunde aus einem Song
    const repeat = q.wiederholen === undefined ? 1 : Number(q.wiederholen);
    if (!(Number.isInteger(repeat) && repeat >= 1 && repeat <= 5)) throw new Error('"wiederholen" muss eine ganze Zahl von 1 bis 5 sein (so oft ist der Ton zu hören)');
    // "pause": Sekunden Stille zwischen den Wiederholungen (Standard 2,5)
    const gap = q.pause === undefined ? 2.5 : Number(q.pause);
    if (!(gap >= 0.5 && gap <= 10)) throw new Error('"pause" muss eine Sekundenzahl von 0,5 bis 10 sein');
    base.audioOpts = { start, dauer, reverse: !!q.rueckwaerts, repeat, gap };
  }
  if (q.werbinich !== undefined) {
    // Wer oder was bin ich?: Hinweise von schwer nach leicht, Lösung und Vorschläge (Antwort nur aus der Vorschlagsliste)
    const hints = Array.isArray(q.werbinich) ? q.werbinich.map(h => String(h == null ? '' : h).trim()) : [];
    if (hints.length < 3 || hints.length > 6 || hints.some(h => !h))
      throw new Error('"werbinich" braucht 3 bis 6 Hinweise, vom schwersten zum leichtesten');
    const loesung = String(q.loesung == null ? '' : q.loesung).trim();
    if (!loesung || loesung.length > 40) throw new Error('"loesung" fehlt oder ist zu lang (höchstens 40 Zeichen), z. B. "Albert Einstein"');
    const vor = Array.isArray(q.vorschlaege) ? q.vorschlaege.map(v => String(v == null ? '' : v).trim()).filter(Boolean) : [];
    if (vor.some(v => v.length > 40)) throw new Error('ein Vorschlag ist zu lang (höchstens 40 Zeichen)');
    return { ...base, kind: 'wer', hints, loesung, vorschlaege: vor.filter(v => v !== loesung) };
  }
  if (q.reihenfolge !== undefined) {
    // Reihenfolge: Begriffe in der richtigen Reihenfolge (oben = erster Platz), optional mit Wert für die Auflösung:
    // ["Rad", "Buchdruck", …], [["Rad", "um 3500 v. Chr."], …] oder [{"text": "Rad", "wert": "um 3500 v. Chr."}, …]
    const raw = Array.isArray(q.reihenfolge) ? q.reihenfolge : [];
    const items = raw.map(x => Array.isArray(x) ? x : x && typeof x === 'object' ? [x.text, x.wert] : [x, null]);
    if (items.length < 3 || items.length > 6 || items.some(([t]) => t === undefined || t === null || String(t).trim() === ''))
      throw new Error('"reihenfolge" braucht 3 bis 6 Begriffe in der richtigen Reihenfolge, z. B. ["Rad", "Buchdruck", "Dampfmaschine"]');
    const texts = items.map(([t]) => String(t).trim());
    if (new Set(texts).size !== texts.length) throw new Error('bei "reihenfolge" darf kein Begriff doppelt vorkommen');
    const label = (v, def, feld) => {
      if (v === undefined || v === null) return def;
      const t = String(v).trim();
      if (!t || t.length > 30) throw new Error(`"${feld}" muss ein kurzer Text sein (höchstens 30 Zeichen), z. B. "zuerst"`);
      return t;
    };
    return { ...base, kind: 'order', order: texts, values: items.map(([, w]) => w === undefined || w === null || w === '' ? null : String(w).trim()),
      top: label(q.oben, 'zuerst', 'oben'), bottom: label(q.unten, 'zuletzt', 'unten') };
  }
  if (q.zuordnen) {
    // Bild links, zwei Spalten Puzzleteile und die Antworten rechts – dafür reicht der Platz am Fernseher nicht
    if (base.image && !base.flash) throw new Error('"zuordnen" geht nicht mit einem Bild daneben – als Merkbild ("merken") oder als Auswahlfrage stellen');
    const pairs = Array.isArray(q.zuordnen) ? q.zuordnen : Object.entries(q.zuordnen);
    if (pairs.length < 2 || pairs.length > 6 || pairs.some(p => !Array.isArray(p) || p.length !== 2 || !p[0] || !p[1]))
      throw new Error('"zuordnen" braucht 2 bis 6 Paare, z. B. {"Barack Obama": "Michelle"}');
    const lefts = pairs.map(p => String(p[0])), rights = pairs.map(p => String(p[1]));
    if (new Set(lefts).size !== lefts.length || new Set(rights).size !== rights.length)
      throw new Error('bei "zuordnen" darf kein Begriff doppelt vorkommen');
    return { ...base, kind: 'match', pairs: pairs.map(([a, b]) => [String(a), String(b)]) };
  }
  if (q.behauptungen) {
    // Richtig oder falsch: [["Aussage", true], …], [{"text": "…", "richtig": false}, …] oder {"Aussage": true, …}
    const raw = Array.isArray(q.behauptungen) ? q.behauptungen : Object.entries(q.behauptungen);
    const items = raw.map(b => Array.isArray(b) ? b : b && typeof b === 'object' ? [b.text ?? b.behauptung, b.richtig] : [null, null]);
    if (items.length < 2 || items.length > 5 || items.some(([t, r]) => !t || typeof r !== 'boolean'))
      throw new Error('"behauptungen" braucht 2 bis 5 Aussagen mit true/false, z. B. [["Der Mond ist ein Planet", false], …]');
    return { ...base, kind: 'tf', items: items.map(([t, r]) => [String(t), r]) };
  }
  if (q.schaetzen !== undefined) {
    const value = Number(String(q.schaetzen).replace(',', '.'));
    if (!isFinite(value)) throw new Error('"schaetzen" muss eine Zahl sein');
    // Jahreszahl erkannt ("In welchem Jahr …"): nur für die Anzeige (Ziffernblock ohne Komma, „Jahre“)
    const year = q.jahr !== undefined ? !!q.jahr : /\bJahr\b/i.test(String(q.frage)) && Number.isInteger(value) && !q.einheit?.match?.(/^(m|km|g|kg|s|%)$/);
    // Toleranz (±) nur, wenn sie bei der Frage steht ("toleranz": 2) – auch bei Jahreszahlen. Ohne: der Nächste gewinnt.
    let tolerance = q.toleranz === undefined || q.toleranz === false || q.toleranz === null ? null : Number(q.toleranz);
    if (tolerance !== null && !(tolerance >= 0)) throw new Error('"toleranz" muss eine Zahl ab 0 sein');
    // Auflösung am Fernseher: "pegel" (Säulen + steigender Wasserpegel) für Höhen und Gewichte, sonst Slotmaschine.
    // Automatisch erkannt, mit "anzeige": "pegel" | "slot" fest einstellbar.
    if (q.anzeige !== undefined && !['pegel', 'slot'].includes(q.anzeige)) throw new Error('"anzeige" muss "pegel" oder "slot" sein');
    const unit = q.einheit ? String(q.einheit) : '';
    const show = q.anzeige || (!year && value > 0 && (WEIGHT_UNIT.test(unit) || (LENGTH_UNIT.test(unit) && HEIGHT_TEXT.test(String(q.frage)))) ? 'pegel' : 'slot');
    return { ...base, kind: 'estimate', value, unit, year, tolerance, show };
  }
  if (q.karte !== undefined) {
    // Geografie: "ort": [Breite, Länge] -> Pin setzen; "land": "Österreich" -> Land/Bundesland antippen
    const map = String(q.karte).toLowerCase();
    if (!KARTEN[map]) throw new Error(`"karte" muss ${Object.keys(KARTEN).map(k => '"' + k + '"').join(', ') || 'eine vorhandene Karte'} sein`);
    if (q.ort !== undefined) {
      const o = Array.isArray(q.ort) ? q.ort.map(Number) : [];
      if (o.length !== 2 || !(Math.abs(o[0]) <= 90) || !(Math.abs(o[1]) <= 180)) throw new Error('"ort" muss [Breite, Länge] sein, z. B. [45.76, 4.84] für Lyon');
      if (q.toleranz !== undefined && !(Number(q.toleranz) > 0)) throw new Error('"toleranz" muss eine Entfernung in km über 0 sein');
      if (!inMapField(map, o)) throw new Error(`"ort" liegt außerhalb der Karte „${map}“ – Breite und Länge vertauscht?`);
      if (q.naechster !== undefined && typeof q.naechster !== 'boolean') throw new Error('"naechster" muss true oder false sein');
      if (q.naechster && q.radius !== undefined) throw new Error('"naechster": true und "radius" passen nicht zusammen – bei „Wer kommt am nächsten ran?“ gibt es keinen Kreis');
      if (q.radius !== undefined && !(Number(q.radius) > 0)) throw new Error('"radius" muss eine Entfernung in km über 0 sein (bis dahin zählt der Pin als richtig)');
      // „Wer kommt am nächsten ran?“: kein Kreis, wer am nächsten dran ist, gewinnt (radius 0)
      const naechster = !!q.naechster;
      const radius = naechster ? 0 : q.radius !== undefined ? Number(q.radius) : MAP_RADIUS_KM[map] || 100;
      const range = Math.max(q.toleranz !== undefined ? Number(q.toleranz) : MAP_RANGE_KM[map] || 1000, radius * 2);
      return { ...base, kind: 'pin', map, target: o, name: q.name ? String(q.name) : '', radius, range, naechster };
    }
    if (q.naechster !== undefined) throw new Error('"naechster" gibt es nur bei Pin-Fragen (mit "ort")');
    if (q.land !== undefined) {
      const region = findRegion(map, q.land);
      if (!region) throw new Error(`"${q.land}" gibt es auf der Karte "${map}" nicht${map === 'deutschland' ? ' (dort gibt es nur die Bundesländer)' : ''}`);
      return { ...base, kind: 'land', map, region, name: KARTEN[map].regions.get(region).n };
    }
    throw new Error('Kartenfrage braucht "ort": [Breite, Länge] oder "land": "Name"');
  }
  if (q.liste !== undefined) {
    // Top-Liste: "liste" = Rangliste (Platz 1 zuerst, gern 100+ Einträge), "top" = so viele zählen (Standard 30),
    // "vorschlaege" = weitere Namen ohne Rang. Alles zusammen sind die Vorschläge beim Eintippen – damit sie nichts verraten,
    // müssen es mindestens doppelt so viele sein wie "top". Eintrag: "Name" oder ["Name", "andere Schreibweise", …]
    if (!Array.isArray(q.liste)) throw new Error('"liste" muss eine Liste sein, z. B. ["Berlin", "Hamburg", …] (Platz 1 zuerst)');
    const eintrag = (x, wo) => {
      const arr = (Array.isArray(x) ? x : [x]).map(v => String(v ?? '').replace(/\s+/g, ' ').trim());
      if (!arr.length || arr.some(v => !v)) throw new Error(`leerer Eintrag in "${wo}"`);
      return { n: arr[0], a: arr.slice(1) };
    };
    const ranked = q.liste.map((x, i) => ({ ...eintrag(x, 'liste'), rank: i + 1 }));
    const extra = (Array.isArray(q.vorschlaege) ? q.vorschlaege : q.vorschlaege === undefined ? [] : null);
    if (!extra) throw new Error('"vorschlaege" muss eine Liste sein');
    const items = [...ranked, ...extra.map(x => ({ ...eintrag(x, 'vorschlaege'), rank: null }))];
    const top = q.top === undefined ? Math.min(LISTE_TOP_MAX, ranked.length) : Number(q.top);
    if (!(Number.isInteger(top) && top >= 5 && top <= LISTE_TOP_MAX)) throw new Error(`"top" muss eine ganze Zahl von 5 bis ${LISTE_TOP_MAX} sein`);
    if (ranked.length < top) throw new Error(`"liste" hat nur ${ranked.length} Einträge, "top" ist ${top}`);
    if (items.length < 2 * top) throw new Error(`zu wenige Vorschläge: ${items.length} – mindestens ${2 * top} (doppelt so viele wie "top"), sonst verraten die Vorschläge die Lösung. Mehr Einträge in "liste" oder "vorschlaege"`);
    const seen = new Map();
    for (const it of items) for (const w of [it.n, ...it.a]) {
      const k = listeKey(w);
      if (seen.has(k) && seen.get(k) !== it) throw new Error(`"${w}" kommt in "liste"/"vorschlaege" doppelt vor`);
      seen.set(k, it);
    }
    return { ...base, kind: 'liste', items, top };
  }
  if (Array.isArray(q.antworten) && q.antworten.length >= 2)
    return { ...base, kind: 'choice', answers: q.antworten.slice(0, 4).map(String) };
  throw new Error('es fehlen "antworten", "schaetzen", "zuordnen", "behauptungen", "karte" oder "liste"');
}

const TECH_GROUP = 'Technik-Test';
let techPacks = [];
function loadPacks() {
  const found = [], errors = [];
  const addFile = (group, rel) => {
    const full = path.join(FRAGEN_DIR, rel);
    let text, raw;
    try { text = fs.readFileSync(full, 'utf8').replace(/^﻿/, ''); raw = JSON.parse(text); }
    catch (e) { errors.push({ file: rel, error: text ? jsonErrorText(e, text) : 'Datei nicht lesbar' }); return; }
    const list = Array.isArray(raw) ? raw : raw && raw.fragen;
    const name = (!Array.isArray(raw) && raw && raw.paket) || path.basename(rel, '.json');
    if (!Array.isArray(list)) { errors.push({ file: rel, error: 'keine Liste "fragen" gefunden' }); return; }
    const questions = [], packId = rel.replace(/\\/g, '/').replace(/\.json$/i, '');
    list.forEach((q, i) => {
      try { questions.push({ ...normalizeQuestion(q, path.dirname(rel), name, !Array.isArray(raw) ? raw.schwierigkeit : undefined), uid: packId + '#' + i, pack: name }); }
      catch (e) { errors.push({ file: rel, error: `Frage ${i + 1}: ${e.message}` }); }
    });
    // Wer oder was bin ich?: Vorschläge = eigene + alle Lösungen der anderen „Wer bin ich?“-Fragen im Paket (alphabetisch)
    const werLoesungen = questions.filter(q => q.kind === 'wer').map(q => q.loesung);
    for (const q of questions) if (q.kind === 'wer')
      q.pool = [...new Set([q.loesung, ...q.vorschlaege, ...werLoesungen])].sort((a, b) => a.localeCompare(b, 'de'));
    const kinds = {
      choice: questions.some(q => q.kind === 'choice' && !q.image), image: questions.some(q => q.image),
      estimate: questions.some(q => q.kind === 'estimate'), match: questions.some(q => q.kind === 'match'), tf: questions.some(q => q.kind === 'tf'),
      order: questions.some(q => q.kind === 'order'), wer: questions.some(q => q.kind === 'wer'),
      map: questions.some(q => q.kind === 'pin' || q.kind === 'land'), liste: questions.some(q => q.kind === 'liste'),
    };
    const levels = [1, 2, 3].map(l => questions.filter(q => q.level === l).length);
    found.push({ id: rel.replace(/\\/g, '/').replace(/\.json$/i, ''), group, name, questions, kinds, levels });
  };
  // Gruppen = Ordner. Eingebaute Pakete liegen direkt in fragen/, die des Fragen-Repos in fragen/_repo/ (gleich aufgebaut)
  const scan = base => {
    const dir = path.join(FRAGEN_DIR, base);
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'de'))) {
      if (e.name.startsWith('.') || e.name.startsWith('_')) continue;
      if (e.isDirectory()) {
        for (const f of fs.readdirSync(path.join(dir, e.name)).sort((a, b) => a.localeCompare(b, 'de')))
          if (f.toLowerCase().endsWith('.json')) addFile(e.name, path.join(base, e.name, f));
      } else if (e.name.toLowerCase().endsWith('.json')) addFile('Sonstiges', path.join(base, e.name));
    }
  };
  scan('');
  scan('_repo');
  // Technik-Test (Ordner fragen/Technik-Test): nie im normalen Spiel, nur über ⚙️ › 🛠️ System › 🧪 Technik-Test
  techPacks = found.filter(p => p.group === TECH_GROUP);
  packs = found.filter(p => p.group !== TECH_GROUP);
  packErrors = errors;
  if (errors.length) console.log('  ⚠️  Probleme in Fragendateien:\n' + errors.map(e => `     ${e.file}: ${e.error}`).join('\n'));
}

// ---------- Einstellungen: Frageblöcke (je mit eigener Paketauswahl) + Spezialfrage ----------
const MAX_BLOCKS = 6;
const STANDARD = () => ({ blocks: [{ count: DEFAULT_PER_GAME, disabled: [] }], special: { on: false, mult: 2 }, risk: { on: false }, liste: { on: true }, sound: { on: true }, pause: { on: true, minutes: 10 }, pub: { on: false, handys: true }, scoring: 'speed' });
let settings = STANDARD();
function settingsLaden() {
  settings = STANDARD();
  const raw = ablage.laden(settingsFile()) || {};
  if (Array.isArray(raw.blocks)) settings.blocks = raw.blocks;
  else if (raw.disabled) settings.blocks = [{ count: raw.perGame || DEFAULT_PER_GAME, disabled: raw.disabled }]; // alte Version
  if (raw.special) settings.special = raw.special;
  if (raw.risk) settings.risk = { on: !!raw.risk.on };
  if (raw.liste) settings.liste = { on: raw.liste.on !== false };
  if (raw.sound) settings.sound = raw.sound;
  if (raw.pause) settings.pause = raw.pause;
  if (raw.pub) settings.pub = { on: !!raw.pub.on, handys: raw.pub.handys !== false };   // Pub-Quiz bleibt nach einem Neustart (z. B. „Update holen“) an
  if (raw.scoring) settings.scoring = raw.scoring;
}
try { settingsLaden(); } catch (_) {}
function saveSettings() { try { ablage.schreiben(settingsFile(), JSON.stringify(settings, null, 2)); } catch (e) { fehlerlog.notieren(e, 'Einstellungen speichern'); } }

function cleanSettings(input) {
  const blocks = (Array.isArray(input.blocks) ? input.blocks : []).slice(0, MAX_BLOCKS).map(b => ({
    count: Math.max(1, Math.min(50, Math.round(Number(b && b.count)) || DEFAULT_PER_GAME)),
    disabled: Array.isArray(b && b.disabled) ? b.disabled.filter(x => typeof x === 'string') : [],
  }));
  const sp = input.special || {}, ri = input.risk || {}, li = input.liste || {}, so = input.sound || {}, pa = input.pause || {}, pu = input.pub || {};
  return { blocks: blocks.length ? blocks : settings.blocks,
    special: { on: !!sp.on, mult: [2, 3, 4].includes(Number(sp.mult)) ? Number(sp.mult) : 2 },
    risk: { on: !!ri.on },
    liste: { on: li.on === undefined ? true : !!li.on },
    sound: { on: so.on === undefined ? true : !!so.on },
    pause: { on: pa.on === undefined ? true : !!pa.on, minutes: Math.max(0, Math.min(60, Math.round(Number(pa.minutes ?? 10)))) },
    pub: { on: !!pu.on, handys: pu.handys === undefined ? true : !!pu.handys },
    scoring: input.scoring === 'level' ? 'level' : 'speed' };   // speed: bis ~1000 je Frage nach Tempo; level: Punkte = Schwierigkeit
}

const blockPacks = b => packs.filter(p => !b.disabled.includes(p.id));
// Spotify-Musikfragen nur, wenn Spotify verbunden ist und das Gerät gewählt (nicht im eigenen WLAN)
const usable = q => !q.spotify || (spotify.ready() && !hotspot());
const blockPool = b => { const sp = spotify.ready() && !hotspot(); return blockPacks(b).flatMap(p => p.questions).filter(q => !q.spotify || sp); };   // Spotify-Stand einmal, nicht je Frage

// Pause und Block-Ansage: nur die Hauptkategorien, aus denen im Block wirklich Fragen kommen – einmal zufällig gemischt und gemerkt,
// damit die Anzeige nicht bei jedem Update springt. null, wenn sich nichts zuordnen lässt (z. B. Technik-Test).
function blockKategorien(block) {
  const memo = state.blockKat || (state.blockKat = {});
  if (memo[block] !== undefined) return memo[block];
  const gruppe = new Map(packs.map(p => [p.id, p.group]));
  const namen = [...new Set(state.questions.filter(x => x.block === block && !x.tiebreak).map(x => gruppe.get(String(x.uid).split('#')[0])).filter(Boolean))];
  for (let i = namen.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [namen[i], namen[j]] = [namen[j], namen[i]]; }
  return (memo[block] = namen.length ? namen : null);
}

function blockSummary(b) {
  const ps = blockPacks(b), groups = [...new Set(ps.map(p => p.group))];
  const allOfGroup = g => packs.filter(p => p.group === g).every(p => ps.includes(p));
  // Kurzname: ganze Hauptkategorien oder einzelne Pakete
  const names = groups.flatMap(g => allOfGroup(g) ? [g] : ps.filter(p => p.group === g).map(p => p.name));
  const available = blockPool(b).length;
  return { count: b.count, available, plays: Math.min(b.count, available), packs: ps.length, names };
}

function packSummary() {
  const blocks = settings.blocks.map(blockSummary);
  return { blocks, totalPacks: packs.length, questions: blocks.reduce((s, b) => s + b.plays, 0),
    special: settings.special, risk: settings.risk, liste: settings.liste, sound: settings.sound, pause: settings.pause, pub: settings.pub, scoring: settings.scoring, errors: packErrors.length };
}

function packList() {
  const groups = [];
  for (const p of packs) {
    let g = groups.find(x => x.name === p.group);
    if (!g) groups.push(g = { name: p.group, packs: [] });
    g.packs.push({ id: p.id, name: p.name, count: p.questions.length, kinds: p.kinds, levels: p.levels });
  }
  const all = packs.flatMap(p => p.questions);
  const played = all.filter(q => history[q.uid]).length;
  const tech = techPacks.map(p => ({ id: p.id, name: p.name, count: p.questions.filter(usable).length, total: p.questions.length }));
  return { groups, errors: packErrors, settings, summary: packSummary(), system: systemInfo(), history: { played, total: all.length }, repo: fragenRepo.status(), tech,
    meldungen: meldungen.count() };
}

// Wahrscheinlichkeit der Schwierigkeitsstufen für Frage g (0-basiert) von total
function levelWeights(g, total) {
  const t = total <= 1 ? 0 : g / (total - 1);
  const [a, b] = t <= 0.5 ? [DIFFICULTY_CURVE[0], DIFFICULTY_CURVE[1]] : [DIFFICULTY_CURVE[1], DIFFICULTY_CURVE[2]];
  const u = t <= 0.5 ? t * 2 : (t - 0.5) * 2;
  return a.map((x, i) => x + (b[i] - x) * u);
}

// =====================================================================
// Spielzustand
// =====================================================================
const players = new Map(); // id -> {id,name,color,avatar,score,connected,joinedAt}
const clients = new Set(); // {res, role, playerId}
let state = newGameState();
let timer = null;

function newGameState() {
  return { phase: 'lobby', questions: [], idx: -1, phaseEnds: 0, phaseMs: 0, startedAt: 0, answers: {}, results: {}, step: 0, stats: {}, rbLog: [] };
}

function currentQuestion() { return state.questions[state.idx]; }
// Bilderrätsel „Aufdecken“: nur nach Schnelligkeit zoomt das Bild während der Frage auf (früh tippen = mehr Punkte).
// Nach Schwierigkeit bringt Warten keinen Nachteil – dort bleibt der Ausschnitt stehen, aufgedeckt wird erst bei der Auflösung (zügiger Zoom).
const AUFLOESUNG_ZOOM_S = 3;
const wertung = () => state.scoring || settings.scoring || 'speed';
const aufdeckenAktiv = q => !!(q && q.reveal) && wertung() !== 'level';
const labelFuer = q => q && q.reveal && !aufdeckenAktiv(q) && q.label === 'Bilderrätsel · Aufdecken' ? 'Bilderrätsel · Ausschnitt' : (q && q.label) || null;

// ---------- Host & PIN ----------
// Ohne PIN: der zuerst beigetretene, verbundene Spieler ist der Gamemaster (👑) – wie bisher.
// Mit PIN: wer die PIN eingegeben hat (oder ein gemerktes Handy hat), ist „angemeldet“ und bekommt die Krone.
// Die Krone lässt sich übergeben (crownId). Was die PIN schützt, steht in hostCfg (Raum & Technik / Spiel leiten).
const HOST_FILE = path.join(__dirname, 'host.json');
let hostCfg = { pin: null, protectTech: true, protectGame: false, devices: [] };
hostCfg = { ...hostCfg, ...ablage.laden(HOST_FILE) };
const saveHost = () => { try { ablage.schreiben(HOST_FILE, JSON.stringify(hostCfg, null, 2), { sicherung: false }); } catch (e) { fehlerlog.notieren(e, 'Host-PIN speichern'); } };
const pinSet = () => !!(hostCfg.pin && hostCfg.pin.hash);
const hashPin = (pin, salt) => crypto.scryptSync(String(pin), salt, 32).toString('hex');
const hashToken = t => crypto.createHash('sha256').update(String(t)).digest('hex');
let crownId = null;              // wem die Krone gerade gehört (angemeldet oder übergeben)
let pinFails = { n: 0, until: 0 };   // Schutz gegen Durchprobieren: 5 Fehlversuche -> 60 s Sperre
let pinReset = null;             // { code, until }: Code zum Zurücksetzen, steht 60 s am Fernseher

// Kurz weg zählt noch als da: Sonst wandert die Krone beim App-Wechsel zum Nächsten – im Pub-Quiz
// würde dann ein Team zum Gamemaster bzw. die Lobby fiele ohne Gamemaster in den normalen Modus.
const fastDa = p => p.connected || (p.wegSeit && Date.now() - p.wegSeit < VIP_WEG_MS);
function vipId() {
  const list = [...players.values(), ...(menue ? steuer.values() : [])].filter(fastDa).sort((a, b) => a.joinedAt - b.joinedAt);
  const c = crownId && person(crownId);
  if (c && fastDa(c)) return c.id;
  const authed = pinSet() && list.find(p => p.authed);
  if (authed) return authed.id;
  return list[0] ? list[0].id : null;
}
// Spiel leiten (starten, weiter, Einstellungen für Spiel/Fragen, Spieler): der 👑 – mit „Spiel leiten“ geschützt nur angemeldet
const canLead = id => !!id && id === vipId() && (!pinSet() || !hostCfg.protectGame || !!(person(id) || {}).authed);
// Raum & Technik (Musik, Licht, Netzwerk, System, Fragen-Quelle): ohne PIN der 👑, mit PIN nur Angemeldete
const canTech = id => { const p = person(id); if (!p) return false;
  if (!pinSet()) return id === vipId();
  return hostCfg.protectTech ? !!p.authed : id === vipId() || !!p.authed; };
function pinInfo(id) {
  const p = person(id) || {};
  return { set: pinSet(), protectTech: hostCfg.protectTech, protectGame: hostCfg.protectGame, locked: pinFails.until > Date.now() ? Math.ceil((pinFails.until - Date.now()) / 1000) : 0,
    devices: p.authed ? hostCfg.devices.map(d => ({ id: d.id, name: d.name, added: d.added, last: d.last, mine: d.id === p.deviceId })) : [] };
}
function newDevice(p) {
  const token = crypto.randomBytes(24).toString('hex'), id = crypto.randomBytes(4).toString('hex');
  hostCfg.devices.push({ id, hash: hashToken(token), name: p.name ? `Handy von ${p.name}` : 'Host-Handy', added: Date.now(), last: Date.now() });
  hostCfg.devices = hostCfg.devices.slice(-10);
  p.deviceId = id;
  return token;
}
function becomeHost(p, remember) {
  p.authed = true; crownId = p.id;
  const token = remember ? newDevice(p) : null;
  saveHost(); broadcast();
  return token;
}
function pinAction(body) {
  const p = person(body.id), a = body.action;
  if (!p) return { ok: false, text: 'Bitte erst beitreten.' };
  const validPin = x => /^\d{4}$/.test(String(x || ''));
  const locked = () => pinFails.until > Date.now();
  const fail = () => { pinFails.n++; if (pinFails.n >= 5) { pinFails = { n: 0, until: Date.now() + 60000 }; } return { ok: false, text: locked() ? 'Zu viele Fehlversuche – 60 Sekunden warten.' : 'Falsche PIN.' }; };
  if (a === 'status') return { ok: true, pin: pinInfo(p.id) };
  if (a === 'token') {   // gemerktes Handy meldet sich an
    const d = body.token && hostCfg.devices.find(x => x.hash === hashToken(body.token));
    if (!d || !pinSet()) return { ok: false, forget: true };
    p.authed = true; p.deviceId = d.id; d.last = Date.now();
    const c = crownId && person(crownId);
    if (!c || !c.connected || !c.authed) crownId = p.id;   // Krone nur übernehmen, wenn sie gerade kein Angemeldeter hat
    saveHost(); broadcast();
    return { ok: true };
  }
  if (a === 'login') {
    if (!pinSet()) return { ok: false, text: 'Es gibt noch keine PIN.' };
    if (locked()) return { ok: false, text: 'Zu viele Fehlversuche – kurz warten.' };
    if (hashPin(body.pin, hostCfg.pin.salt) !== hostCfg.pin.hash) return fail();
    pinFails.n = 0;
    return { ok: true, token: becomeHost(p, body.remember !== false) };
  }
  if (a === 'set') {   // PIN festlegen (ohne PIN: der 👑) oder ändern (angemeldet)
    if (pinSet() ? !p.authed : p.id !== vipId()) return { ok: false, text: 'Nur der Host darf die PIN festlegen.' };
    if (!validPin(body.pin)) return { ok: false, text: 'Die PIN hat 4 Ziffern.' };
    const salt = crypto.randomBytes(8).toString('hex');
    hostCfg.pin = { salt, hash: hashPin(body.pin, salt) };
    return { ok: true, token: becomeHost(p, body.remember !== false && !p.deviceId) };
  }
  if (a === 'remove') {   // PIN entfernen: wieder wie ohne PIN
    if (!p.authed) return { ok: false, text: 'Nur angemeldet.' };
    hostCfg = { ...hostCfg, pin: null, devices: [] };
    for (const x of [...players.values(), ...steuer.values()]) { x.authed = false; x.deviceId = null; }
    saveHost(); broadcast(); return { ok: true };
  }
  if (a === 'options') {
    if (!p.authed) return { ok: false, text: 'Nur angemeldet.' };
    if (typeof body.protectTech === 'boolean') hostCfg.protectTech = body.protectTech;
    if (typeof body.protectGame === 'boolean') hostCfg.protectGame = body.protectGame;
    saveHost(); broadcast(); return { ok: true, pin: pinInfo(p.id) };
  }
  if (a === 'forget') {   // gemerktes Handy entfernen
    if (!p.authed) return { ok: false, text: 'Nur angemeldet.' };
    hostCfg.devices = hostCfg.devices.filter(d => d.id !== body.device);
    for (const x of [...players.values(), ...steuer.values()]) if (x.deviceId === body.device) { x.deviceId = null; if (x.id !== p.id) x.authed = false; }
    saveHost(); broadcast(); return { ok: true, pin: pinInfo(p.id) };
  }
  if (a === 'resetstart') {   // PIN vergessen: Code für 60 s am Fernseher – wer ihn sieht, ist im Raum
    if (!pinSet()) return { ok: false, text: 'Es gibt keine PIN.' };
    pinReset = { code: String(crypto.randomInt(0, 10000)).padStart(4, '0'), until: Date.now() + 60000, by: p.id, fails: 0 };
    clearTimeout(pinAction.t); pinAction.t = setTimeout(() => { pinReset = null; broadcast(); }, 60000);
    broadcast(); return { ok: true };
  }
  if (a === 'resetcode') {   // Code vom Fernseher + neue PIN
    if (!pinReset || pinReset.until < Date.now() || pinReset.by !== p.id) return { ok: false, text: 'Der Code ist abgelaufen – bitte neu anfordern.' };
    if (String(body.code) !== pinReset.code) { if (++pinReset.fails >= 3) { pinReset = null; broadcast(); } return { ok: false, text: 'Falscher Code.' }; }
    if (!validPin(body.pin)) return { ok: false, text: 'Die PIN hat 4 Ziffern.' };
    pinReset = null; clearTimeout(pinAction.t);
    const salt = crypto.randomBytes(8).toString('hex');
    hostCfg.pin = { salt, hash: hashPin(body.pin, salt) }; hostCfg.devices = [];   // alte gemerkte Handys gelten nicht mehr
    for (const x of [...players.values(), ...steuer.values()]) { x.authed = false; x.deviceId = null; }
    return { ok: true, token: becomeHost(p, body.remember !== false) };
  }
  if (a === 'crown') {   // Krone übergeben
    if (!canLead(p.id) && !p.authed) return { ok: false, text: 'Nur der 👑 (oder wer die PIN kennt) kann die Krone vergeben.' };   // Angemeldete können sie jederzeit zurückholen
    const t = players.get(body.target);
    if (!t || !t.connected) return { ok: false, text: 'Spieler ist nicht da.' };
    if (t.id === vipId()) return { ok: true };
    if (pinSet() && hostCfg.protectGame && !t.authed) return { ok: false, text: '„Spiel leiten“ ist mit der PIN geschützt – der andere braucht die PIN.' };
    crownId = t.id; broadcast(); return { ok: true };
  }
  return { ok: false, text: 'Unbekannte Aktion' };
}

// ---------- Hauptmenü (nach dem Einschalten): Weiterspielen, Neues Spiel, Spiel laden, Einstellungen ----------
// Liegt über der Lobby (state.phase bleibt 'lobby'); solange es offen ist, zeigt der Fernseher keinen QR-Code. Bedient wird
// es am Handy, noch ohne Namen: Jedes Handy, das die Seite im Menü öffnet, bekommt eine Kennung in „steuer“ (kein Spieler).
// Ohne PIN steuert, wer zuerst da ist, mit PIN nur Angemeldete. Beim Beitreten danach (/api/join mit „von“) gehen Krone
// und Anmeldung auf den Spieler über. Ein Spiel, das über die Schnittstelle gestartet wird, schließt das Menü.
let menue = { seite: 'haupt' };   // seite am Handy: haupt | laden | neu
const steuer = new Map();   // id -> { id, name: '', authed, deviceId, connected, joinedAt, wegSeit }
const STEUER_MAX = 40, STEUER_WEG_MS = 10 * 60e3;
function person(id) { return players.get(id) || steuer.get(id); }
const canMenue = id => { const p = person(id); return !!p && (pinSet() ? !!p.authed : canLead(id)); };   // mit PIN zählt nur die Anmeldung, nicht wer gerade die Krone hat
function steuerAnmelden(id) {
  if (person(id)) return id;
  for (const s of steuer.values()) if (!s.connected && Date.now() - (s.wegSeit || s.joinedAt) > STEUER_WEG_MS) steuer.delete(s.id);
  if (steuer.size >= STEUER_MAX) return null;
  const neu = 'm' + crypto.randomBytes(9).toString('hex');
  steuer.set(neu, { id: neu, name: '', connected: false, joinedAt: Date.now() });
  return neu;
}
const standMerken = extra => { try { spielstaende.merken({ ...bestenliste.kurz(), pub: !!(settings.pub && settings.pub.on), ...extra }); } catch (e) { fehlerlog.notieren(e, 'Spielstand speichern'); } };
// Spielstand wechseln: Offenes noch in den alten schreiben, dann alles aus dem neuen lesen. Der Ton ist überall gleich.
function standWechseln(tun) {
  if (historyTimer) historySpeichern();
  pubMerken();
  if (spielstaende.name()) standMerken();
  const ton = settings.sound, r = tun();
  if (r && r.ok === false) return r;
  settingsLaden(); settings.sound = ton; saveSettings();
  history = ablage.laden(historyFile()) || {};
  pubLaden(); abendDaten = abendLaden();
  bestenliste.oeffnen(spielstaende.pfad('bestenliste.json'));
  wrapped = null; anleitung = null; state = newGameState();
  for (const p of players.values()) { p.ready = false; p.score = 0; p.streak = 0; }
  return { ok: true };
}
function menueZu(id) {
  menue = null;
  if (person(id)) crownId = id;   // wer gewählt hat, bleibt Host – auch während er noch seinen Namen eintippt
  console.log(`  💾 Spielstand geladen: ${spielstaende.name()} (Platz ${spielstaende.aktiv()})`);
}
function menueAktion(body) {
  const a = body.action, nr = Number(body.nr);
  if (a === 'anmelden') { const id = menue || person(body.id) ? steuerAnmelden(body.id) : null; return id ? { ok: true, id } : { ok: false }; }
  if (!canMenue(body.id)) return { ok: false, status: 403, text: 'Das darf nur der Host.' };
  if (pinSet() && vipId() !== body.id) crownId = body.id;   // wer angemeldet ist und das Menü bedient, leitet auch
  if (a === 'oeffnen') {   // aus der Lobby zurück; alle bleiben angemeldet
    if (state.phase !== 'lobby') return { ok: false, text: 'Das Hauptmenü geht erst nach dem Spiel.' };
    wrapped = null; anleitung = null; menue = { seite: 'haupt' };
    for (const p of players.values()) p.ready = false;
    return { ok: true };
  }
  if (!menue) return { ok: false, text: 'Das Hauptmenü ist nicht offen.' };
  if (a === 'zeige') {
    if (!['haupt', 'laden', 'neu'].includes(body.seite)) return { ok: false };
    menue = { seite: body.seite };
    return { ok: true };
  }
  if (a === 'neu') {   // Einstellungen des bisherigen Spielstands übernehmen, nur der Modus wird neu gewählt
    const vorlage = settings, r = standWechseln(() => spielstaende.neu(body.name));
    if (!r.ok) return r;
    settings = cleanSettings({ ...vorlage, pub: { ...vorlage.pub, on: !!body.pub } }); saveSettings(); standMerken({ zuletzt: Date.now() });
    menueZu(body.id);
    return { ok: true };
  }
  const ziel = a === 'weiter' ? spielstaende.aktiv() : nr;
  if (!spielstaende.da(ziel)) return { ok: false, text: 'Diesen Spielstand gibt es nicht (mehr).' };
  if (a === 'weiter' || a === 'laden') {
    try { if (ziel !== spielstaende.aktiv()) standWechseln(() => spielstaende.laden(ziel)); menueZu(body.id); spielWiederherstellen(); }
    catch (e) { fehlerlog.notieren(e, 'Spielstand laden'); menue = { seite: 'haupt' }; return { ok: false, text: 'Der Spielstand ließ sich nicht laden.' }; }
    return { ok: true };
  }
  if (a === 'umbenennen') return spielstaende.umbenennen(ziel, body.name);
  if (a === 'loeschen') {
    if (ziel === spielstaende.aktiv()) return standWechseln(() => { spielstaende.loeschen(ziel); });
    spielstaende.loeschen(ziel);
    return { ok: true };
  }
  return { ok: false, text: 'Unbekannte Aktion' };
}
// waehlt: ein Handy, das auswählen darf, ist gerade verbunden (der Fernseher zeigt dann „Gleich geht's los“ statt der Adresse)
const menueWaehlt = () => [...players.values(), ...steuer.values()].some(p => p.connected && canMenue(p.id));
const menueView = () => menue && state.phase === 'lobby' ? { seite: menue.seite, waehlt: menueWaehlt(), staende: spielstaende.liste().map(s => s && { ...s, laeuft: laufendInfo(s.nr) }) } : null;

// ---------- Pub-Quiz-Modus: der Host (👑) spielt nicht mit, sondern moderiert ----------
// Im Spiel gilt der Modus, der beim Start eingestellt war; der Host steht beim Start fest.
// Namen: im Pub-Quiz spielen Teams – Teamnamen dürfen länger sein
const maxName = () => pubActive() ? 20 : 14;
const pubActive = () => state.phase === 'lobby' ? !!(settings.pub && settings.pub.on) : !!state.pub;
const hostId = () => state.phase === 'lobby' || !state.hostId ? vipId() : state.hostId;
const isPlayer = p => !(pubActive() && p.id === hostId());

function freeSlot() {
  const used = new Set([...players.values()].map(p => p.slot));
  for (let i = 0; i < MAX_PLAYERS; i++) if (!used.has(i)) return i;
  return -1;
}

function clearTimer() { if (timer) { clearTimeout(timer); timer = null; } }
// gesamt: ursprüngliche Länge der Phase, wenn ms nur noch der Rest ist (nach „Anhalten“)
function setPhase(phase, ms, next, gesamt) {
  clearTimer();
  clearTimeout(rbTimer);
  state.frozen = null;
  state.next = next || null;
  state.phase = phase;
  if (phase === 'opening' && !state.rbStart) state.rbStart = Date.now();
  if (phase === 'end') for (const f of [bestenlisteEintragen, abendEintragen, rueckblickStarten]) { try { f(); } catch (e) { fehlerlog.notieren(e, 'Spielende'); } }   // die Siegerehrung kommt trotzdem
  if (phase === 'end' && !state.tech) laufendWeg();
  state.phaseMs = ms ? gesamt || ms : 0;
  state.phaseEnds = ms ? Date.now() + ms : 0;
  if (ms && next) timer = setTimeout(() => weiterSicher(next), ms);
  broadcast();
  hueUpdate();
  spotifyUpdate();
  // Pause: in der letzten Minute das Licht langsam herunterdimmen (bei kurzer Pause nach dem Hellwerden)
  clearTimeout(hueDimTimer);
  if (phase === 'pause' && ms) hueDimTimer = setTimeout(() => {
    if (state.phase === 'pause' && !state.frozen && !hotspot()) hue.onPhase('pausedim', { ms: Math.max(0, state.phaseEnds - Date.now() - PAUSE_GRACE_MS) }).catch(() => {});
  }, Math.max(3500, ms - 60000 - PAUSE_GRACE_MS));
  armSpotifyFinale();
}
// Von selbst weiter – auch wenn dabei etwas schiefgeht: Fehler notieren und, falls das Spiel sonst stehen bliebe,
// mit der nächsten Frage weitermachen (eine kaputte Frage soll nicht den Abend beenden)
function weiterSicher(next) {
  timer = null;
  const phase = state.phase;
  try { next(); }
  catch (e) {
    fehlerlog.notieren(e, 'Spielablauf');
    if (timer || state.phase !== phase || ['lobby', 'end'].includes(phase)) return;   // läuft schon weiter
    console.error('  🩺 Frage übersprungen');
    timer = setTimeout(() => weiterSicher(nextQuestion), 500);
  }
}
let hueDimTimer = null;

// Blockpause: Spotify läuft weiter, in der letzten Minute spielt der Fernseher seine Countdown-Musik –
// Spotify vorher ausblenden (Fade 1,5 s + Wartezeit + Funk, darum gut 3 s Vorlauf). Ohne Dauer (∞) oder ohne Quiz-Ton: durchlaufen lassen.
const SPOTIFY_FINALE_LEAD_MS = 60000 + 500 + 3000;   // dazu kommt PAUSE_GRACE_MS (weiter unten definiert)
let spotifyFinaleTimer = null;
function armSpotifyFinale() {
  clearTimeout(spotifyFinaleTimer);
  if (state.phase !== 'pause' || state.frozen || !state.phaseEnds || !settings.sound.on) return;
  spotifyFinaleTimer = setTimeout(() => {
    if (state.phase === 'pause' && !state.frozen && !hotspot()) spotify.onPhase('pausefinale');
  }, Math.max(0, state.phaseEnds - Date.now() - SPOTIFY_FINALE_LEAD_MS - PAUSE_GRACE_MS));
}

// Licht passend zur Phase (macht nichts, solange Hue nicht eingerichtet ist – und nicht im eigenen WLAN des Pi,
// dort ist die Bridge nicht erreichbar)
// Team-Lampen (Pub-Quiz): Lampe -> Teamname (klein geschrieben), von Hand am Handy zugeordnet (⚙️ › Licht).
// Über den Namen, damit Stamm-Teams ihre Lampe auch nach einem Neustart oder neuem Beitritt wieder bekommen
// (gespeichert in pubquiz.json).
const teamLampen = new Map();
const teamMitName = name => [...players.values()].find(p => p.name.toLowerCase() === name && isPlayer(p)) || null;
const teamLampenIds = () => Object.fromEntries([...teamLampen].map(([l, n]) => [l, (teamMitName(n) || {}).id]).filter(([, id]) => id));
function teamLampenInfo(ergebnisse) {
  if (!state.pub && !(state.phase === 'lobby' && pubActive())) return [];
  return [...teamLampen].map(([light, n]) => [light, teamMitName(n)]).filter(([, p]) => p).map(([light, p]) => {
    const t = { light, color: p.color };
    if (ergebnisse) { const r = state.results[p.id] || {}; t.ergebnis = r.correct ? 'gruen' : r.gain > 0 ? 'gelb' : 'rot'; }   // gelb: Teilpunkte
    return t;
  });
}
function hueUpdate() {
  if (hotspot()) return;
  const q = currentQuestion(), ph = state.frozen ? 'frozen' : state.phase;
  const info = { teams: teamLampenInfo(ph === 'reveal') };
  if (ph === 'reveal' && q) { info.q = state.idx; info.correct = q.kind === 'choice' ? q.correct : null; }
  if (ph === 'end') { const w = ranking()[0]; info.winnerColor = w && w.color; }
  if (ph === 'question' && q) { info.kind = q.kind; info.n = (q.answers || []).length; info.ends = state.phaseEnds || 0; }   // für Lichteffekte im Stream
  hue.onPhase(ph, info).catch(() => {});
}

// Spotify: läuft im Spiel, pausiert bei eigener Quiz-Musik und solange bei Musik-/Filmfragen Ton/Video läuft
function spotifyUpdate() {
  if (hotspot()) return;
  const q = currentQuestion();
  spotify.onPhase(state.phase, { sound: !!(q && (q.audio || q.video || q.spotify)) });
}


function prepareQuestion(q) {
  const out = { ...q };
  if (q.kind === 'choice') {
    const perm = shuffle(q.answers.map((_, i) => i));
    out.answers = perm.map(i => q.answers[i]);
    out.correct = perm.indexOf(0);
    if (q.answerImages) out.answerImages = perm.map(i => q.answerImages[i]);   // Antwortbilder wandern mit ihrer Antwort
    if (q.answerCredits) out.answerCredits = perm.map(i => q.answerCredits[i]);
  }
  if (q.kind === 'match') {
    const pairs = shuffle(q.pairs);
    out.left = pairs.map(p => p[0]);
    // Antworten mischen – aber nie so, dass sie zufällig schon in Lösungsreihenfolge neben den Begriffen stehen
    for (let tries = 0; tries < 20; tries++) {
      out.right = shuffle(pairs.map(p => p[1]));
      out.solution = pairs.map(p => out.right.indexOf(p[1])); // linker Index -> rechter Index
      if (pairs.length < 2 || out.solution.some((r, i) => r !== i)) break;
    }
  }
  if (q.kind === 'order') {
    // Mischen – aber nie so, dass es schon richtig (oder genau verkehrt herum) dasteht
    const n = q.order.length, idx = q.order.map((_, i) => i);
    let perm;
    for (let tries = 0; tries < 30; tries++) {
      perm = shuffle(idx);
      if (perm.some((x, i) => x !== i) && perm.some((x, i) => x !== n - 1 - i)) break;
    }
    out.items = perm.map(i => q.order[i]);                    // so stehen die Begriffe am Fernseher und am Handy
    out.solution = q.order.map((_, p) => perm.indexOf(p));    // Platz -> Index in out.items
  }
  if (q.kind === 'tf') {
    const items = shuffle(q.items);
    out.statements = items.map(i => i[0]); out.truths = items.map(i => i[1]);
  }
  const suffix = q.kind === 'estimate' ? ' · Schätzfrage' : q.kind === 'match' ? ' · Zuordnung' : q.kind === 'tf' ? ' · Richtig oder falsch' : q.kind === 'order' ? ' · Reihenfolge' : q.kind === 'wer' ? ' · Wer oder was bin ich?' : '';
  if (q.flash) { out.label = 'Merkbild' + suffix; out.icon = '📸'; }
  else if (q.video) { out.label = (q.videoEnde ? 'Was passiert gleich?' : 'Seh-Test') + suffix; out.icon = q.videoEnde ? '🎬' : '👀'; }
  else if (q.audio) { out.label = 'Soundcheck' + suffix; out.icon = '🎧'; }
  else if (q.spotify) { out.label = 'Spotify' + suffix; out.icon = '🎵'; out.brand = 'spotify'; }
  else if (q.kind === 'pin' && q.naechster) { out.label = 'Wer kommt am nächsten ran?'; out.icon = '🎯'; }
  else if (q.kind === 'pin') { out.label = 'Wo liegt das?'; out.icon = '📍'; }
  else if (q.kind === 'land') { out.label = q.map === 'deutschland' ? 'Welches Bundesland?' : 'Welches Land?'; out.icon = '🗺️'; }
  else if (q.kind === 'match') { out.label = 'Zuordnung'; out.icon = '🔗'; }
  else if (q.kind === 'tf') { out.label = 'Richtig oder falsch'; out.icon = '⚖️'; }
  else if (q.kind === 'order') { out.label = 'Reihenfolge'; out.icon = '↕️'; }
  else if (q.kind === 'wer') { out.label = 'Wer oder was bin ich?'; out.icon = '🕵️'; }
  else if (q.kind === 'liste') { out.label = `Top ${q.top}`; out.icon = '📋'; }
  else if (q.kind === 'estimate') { out.label = q.image ? 'Bilderrätsel · Schätzfrage' : 'Schätzfrage'; out.icon = q.image ? '🖼️' : '🔢'; }
  else if (q.image && q.reveal) { out.label = 'Bilderrätsel · Aufdecken'; out.icon = '🔍'; }
  else if (q.image || q.answerImages) { out.label = 'Bilderrätsel'; out.icon = '🖼️'; }
  out.timeMs = q.timeMs || (q.kind === 'liste' ? LISTE_TIME_MS : q.kind === 'match' ? MATCH_TIME_MS : q.kind === 'tf' ? TF_TIME_MS : q.kind === 'order' ? ORDER_TIME_MS : q.kind === 'wer' ? WER_HINWEIS_MS * q.hints.length : q.kind === 'pin' || q.kind === 'land' ? MAP_TIME_MS : QUESTION_TIME_MS);
  // Antworten, die nur auf Buchstaben im Bild zeigen („Welches ist echt?“ mit ["B", "A"]): nicht gemischt, sondern A, B, C, D –
  // sonst stünde auf der Kachel B der Text „A“. Welcher Buchstabe richtig ist, legt die Frage über das Bild fest.
  if (q.kind === 'choice' && out.answers.every(a => /^[A-D]$/.test(a))) {
    const perm = out.answers.map((_, i) => i).sort((x, y) => out.answers[x].localeCompare(out.answers[y]));
    const richtig = out.answers[out.correct];
    for (const k of ['answers', 'answerImages', 'answerCredits']) if (out[k]) out[k] = perm.map(i => out[k][i]);
    out.correct = out.answers.indexOf(richtig);
  }
  return out;
}

// Antwortzeit einer Frage – im Pub-Quiz dreimal so lang (alle Arten im gleichen Verhältnis)
const zeitMs = q => q.timeMs * (!state.pub || q.kind === 'liste' ? 1 : q.kind === 'wer' ? WER_PUB_ZEIT : PUB_ZEIT);   // Top-Liste: alle tippen gleichzeitig, kein ×3

function buildGame() {
  // Fragen für alle Blöcke ziehen: Schwierigkeit nach Spielfortschritt, keine Frage doppelt
  const plan = settings.blocks.map((b, bi) => ({ bi, ...blockSummary(b), pool: blockPool(b) })).filter(b => b.plays > 0);
  const total = plan.reduce((s, b) => s + b.plays, 0);
  const used = new Set(), bilder = new Set(), out = [];
  let prev = null;   // Fragen-Mix (fragenmix.js): Abwechslung bei den Fragearten, auch über Block-Grenzen hinweg
  plan.forEach((b, n) => {
    for (let k = 0; k < b.plays; k++) {
      const left = ohneGleichesBild(b.pool.filter(q => !used.has(q) && q.kind !== 'liste'), bilder);
      if (!left.length) break;
      const q = pickNext(left, { prev, pos: k, len: b.plays, weights: levelWeights(out.length, total), fresher });
      used.add(q); prev = q; if (q.image) bilder.add(q.image);
      out.push({ ...prepareQuestion(q), block: n, bi: b.bi, blockCount: plan.length, blockNames: b.names });
    }
    // Nummer innerhalb des Blocks (für "Block 1/2 · Frage 3/8")
    const inBlock = out.filter(x => x.block === n);
    inBlock.forEach((x, i) => { x.blockQ = i + 1; x.blockLen = inBlock.length; });
  });
  listeEinsetzen(out, plan);
  return out;
}

// Top-Liste: höchstens einmal pro Spiel, als Höhepunkt an vorletzter Stelle (die letzte bleibt die Finale-Schätzfrage).
// Ersetzt dort eine Frage, die Anzahl bleibt gleich. Aus allen Paketen der Blöcke, am liebsten eine lange nicht gespielte.
function listeEinsetzen(out, plan) {
  if (!settings.liste || !settings.liste.on || out.length < 4) return;
  const pool = [...new Set(plan.flatMap(b => b.pool))].filter(q => q.kind === 'liste');
  if (!pool.length) return;
  const frisch = fresher(pool), q = frisch[Math.floor(Math.random() * frisch.length)];
  const i = out.length - 2, alt = out[i];
  out[i] = { ...prepareQuestion(q), block: alt.block, bi: alt.bi, blockCount: alt.blockCount, blockNames: alt.blockNames, blockQ: alt.blockQ, blockLen: alt.blockLen };
}

// ---------- Pub-Quiz: Fragenplan, den der Host vor dem Spiel bearbeiten kann ----------
let pubPlan = null;   // { items: [{ uid, bi }], special: uid | null, seit: Zeitpunkt der Erstellung }
// ---------- Pub-Quiz-Gedächtnis (pubquiz.json): Fragenplan und Team-Lampen überstehen einen Neustart ----------
const pubFile = () => spielstaende.pfad('pubquiz.json');
let pubGemerkt = '';
function pubLaden() {
  pubPlan = null; teamLampen.clear();
  const raw = ablage.laden(pubFile()) || {};
  if (raw.plan && Array.isArray(raw.plan.items)) pubPlan = raw.plan;   // planValid() prüft beim ersten Gebrauch, ob er noch passt
  for (const [l, n] of Object.entries(raw.teamLampen || {})) if (typeof n === 'string') teamLampen.set(l, n);
  pubGemerkt = JSON.stringify({ plan: pubPlan, teamLampen: Object.fromEntries(teamLampen) });
}
try { pubLaden(); } catch (_) {}
function pubMerken() {   // nur schreiben, wenn sich etwas geändert hat (läuft bei jedem broadcast)
  const jetzt = JSON.stringify({ plan: pubPlan, teamLampen: Object.fromEntries(teamLampen) });
  if (jetzt === pubGemerkt) return;
  pubGemerkt = jetzt;
  try { ablage.schreiben(pubFile(), jetzt, { sofort: false }); } catch (e) { fehlerlog.notieren(e, 'Pub-Quiz speichern'); }
}
function teamLampenNamen() { return Object.fromEntries(teamLampen); }
const byUid = () => { const m = new Map(); packs.forEach(pk => pk.questions.forEach(q => m.set(q.uid, q))); return m; };
function planValid() {
  if (!pubPlan || !pubPlan.items.length || pubPlan.verbraucht) return false;   // „verbraucht“ hängt nicht an der Uhr (die geht am Pi ohne Internet nach)
  const m = byUid();
  // Ist eine Frage aus dem Plan inzwischen gespielt worden, ist der Plan verbraucht – sonst käme beim nächsten
  // Pub-Quiz dasselbe Spiel noch einmal. Ein Plan, der noch nicht angespielt wurde, bleibt (mit Änderungen des Hosts).
  if (pubPlan.items.some(it => history[it.uid] && history[it.uid] >= (pubPlan.seit || 0))) return false;
  return pubPlan.items.every(it => m.has(it.uid) && it.bi < settings.blocks.length);
}
// Passt die Frage noch zu den Einstellungen? (Top-Listen ausgeschaltet, Spotify nicht verbunden oder eigenes WLAN)
const planPasst = q => usable(q) && (q.kind !== 'liste' || !!(settings.liste && settings.liste.on));
// Andere Frage aus demselben Block, möglichst gleiche Schwierigkeit und noch nicht gespielt; eine Top-Liste nur für eine Top-Liste
function planErsatz(it) {
  const m = byUid(), cur = m.get(it.uid), andere = pubPlan.items.filter(x => x !== it), used = new Set(pubPlan.items.map(x => x.uid));
  const bilder = new Set(andere.map(x => (m.get(x.uid) || {}).image).filter(Boolean));
  const liste = cur.kind === 'liste' && planPasst(cur);
  let free = ohneGleichesBild(blockPool(settings.blocks[it.bi] || { disabled: [] }).filter(q => !used.has(q.uid) && planPasst(q)), bilder);
  free = (liste && free.some(q => q.kind === 'liste')) ? free.filter(q => q.kind === 'liste') : free.filter(q => q.kind !== 'liste');
  if (!free.length) return null;
  const same = free.filter(q => q.level === cur.level), list = fresher(same.length ? same : free);
  return list[Math.floor(Math.random() * list.length)];
}
// Frage im Plan austauschen; die Spezialfrage wandert mit, wenn die neue Frage eine sein kann
function planTauschen(it, q) {
  if (pubPlan.special === it.uid) pubPlan.special = specialEligibleHand(q) ? q.uid : null;
  it.uid = q.uid;
}
function planEnsure() {
  if (planValid()) {   // nur unpassende Fragen ersetzen – die Änderungen des Gamemasters bleiben
    const m = byUid();
    if (pubPlan.items.every(it => { if (planPasst(m.get(it.uid))) return true; const q = planErsatz(it); if (q) planTauschen(it, q); return !!q; })) return;
  }
  pubPlan = { items: buildGame().map(q => ({ uid: q.uid, bi: q.bi })), special: null, seit: Date.now() };
}
function planQuestions() {
  const m = byUid(), out = [];
  const bis = [...new Set(pubPlan.items.map(it => it.bi))].sort((a, b) => a - b);
  bis.forEach((bi, n) => {
    const names = blockSummary(settings.blocks[bi]).names;
    pubPlan.items.filter(it => it.bi === bi).forEach(it => out.push({ ...prepareQuestion(m.get(it.uid)), block: n, bi, blockCount: bis.length, blockNames: names }));
    const inBlock = out.filter(x => x.block === n);
    inBlock.forEach((x, i) => { x.blockQ = i + 1; x.blockLen = inBlock.length; });
  });
  return out;
}
function planItemView(q, extra) {
  const pq = prepareQuestion(q);
  return { uid: q.uid, text: q.text, kind: q.kind, icon: pq.icon || '❓', label: pq.label || 'Quizfrage', level: q.level, pack: q.pack, category: q.category, ...extra };
}
function planView() {
  const m = byUid();
  return { ok: true, specialOn: settings.special.on, special: pubPlan.special,
    blocks: settings.blocks.map((b, bi) => ({ bi, names: blockSummary(b).names })),
    items: pubPlan.items.map((it, i) => planItemView(m.get(it.uid), { i, bi: it.bi, isSpecial: pubPlan.special === it.uid })) };
}
function planAction(body) {
  planEnsure();
  const items = pubPlan.items, i = Number(body.i), it = items[i];
  const used = new Set(items.map(x => x.uid));
  const poolOf = bi => blockPool(settings.blocks[bi] || { disabled: [] });
  switch (body.action) {
    case 'get': break;
    case 'new': pubPlan = null; planEnsure(); break;
    case 'reroll': {   // zufällige andere Frage aus demselben Block, möglichst gleiche Schwierigkeit
      if (!it) return { ok: false };
      const pick = planErsatz(it);
      if (!pick) return { ok: false, text: 'Keine weiteren Fragen in diesem Block.' };
      planTauschen(it, pick);
      break;
    }
    case 'candidates': {
      if (!it) return { ok: false };
      return { ok: true, i, current: it.uid, list: poolOf(it.bi).filter(planPasst).map(q => planItemView(q, { used: used.has(q.uid) && q.uid !== it.uid })) };
    }
    case 'replace': {
      const q = byUid().get(String(body.uid));
      if (!it || !q || (used.has(q.uid) && q.uid !== it.uid)) return { ok: false, text: 'Diese Frage ist schon im Plan.' };
      planTauschen(it, q);
      break;
    }
    case 'move': {   // ↑/↓, über Blockgrenzen hinweg
      const d = Number(body.dir) < 0 ? -1 : 1, nb = items[i + d];
      if (!it || !nb) break;
      if (nb.bi === it.bi) { items[i] = nb; items[i + d] = it; }
      else it.bi = nb.bi;   // landet am Ende (↑) bzw. Anfang (↓) des Nachbarblocks
      break;
    }
    case 'special':
      if (it && pubPlan.special !== it.uid && !specialEligibleHand(byUid().get(it.uid))) return { ok: false, text: 'Eine Top-Liste kann keine Spezialfrage sein.' };
      if (it) pubPlan.special = pubPlan.special === it.uid ? null : it.uid;
      break;
    default: return { ok: false, text: 'Unbekannte Aktion' };
  }
  return planView();
}

// ---------- Risikofrage: einmal pro Spiel (wenn eingeschaltet). Richtig = Punkte, falsch = genauso viele Punkte weg,
// nicht antworten = nichts passiert. Nur Fragen mit klarem Richtig/Falsch (Auswahl, Land antippen), mindestens ★★,
// nie im ersten Drittel. Position zufällig mit exponentiell steigendem Gewicht – meist kommt sie spät.
const riskEligible = q => (q.kind === 'choice' || q.kind === 'land') && (q.level || 1) >= 2 && !q.tiebreak;
function pickRisk(qs, rnd = Math.random) {
  if (!settings.risk || !settings.risk.on || !qs.length) return null;
  const n = qs.length, from = Math.ceil(n / 3);
  const c = qs.map((q, i) => ({ q, i })).filter(({ q, i }) => i >= from && riskEligible(q) && q.uid !== state.pubSpecial);
  if (!c.length) return null;
  const w = c.map(({ i }) => Math.exp(RISK_CURVE * (n > 1 ? i / (n - 1) : 1)));
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let k = 0; k < c.length; k++) if ((r -= w[k]) <= 0) return c[k].q.uid;
  return c[c.length - 1].q.uid;
}
const isRisk = q => !!q && !!state.riskUid && q.uid === state.riskUid;

// ---------- Pub-Quiz: Risiko-/Spezialfrage von Hand auslösen (für die nächste Frage) ----------
// Gilt für die nächste Frage und ersetzt die geplante bzw. zufällige – so kommt jede höchstens einmal pro Spiel.
// Zurücknehmen geht, bis die nächste Frage beginnt; dann gilt wieder der alte Plan (falls der noch vor einem liegt).
const EXTRA_PHASEN = ['risk', 'intro', 'media', 'preview', 'question', 'locked', 'special', 'votes', 'reveal'];
const indexVon = uid => uid ? state.questions.findIndex(q => q.uid === uid) : -1;
function extrasInfo() {
  const next = state.questions[state.idx + 1];
  const riskIdx = indexVon(state.riskUid), spIdx = indexVon(state.pubSpecial);
  const riskGespielt = riskIdx >= 0 && riskIdx <= state.idx, nextIdx = state.idx + 1;
  return {
    risk: { an: !!(settings.risk && settings.risk.on), gespielt: riskGespielt, naechste: !!next && riskIdx === nextIdx,
      spaeter: riskIdx > nextIdx, moeglich: !!next && riskEligibleHand(next) },
    special: { an: !!settings.special.on, gespielt: !!state.specialDone, naechste: !!next && spIdx === nextIdx,
      spaeter: spIdx > nextIdx, zufall: !state.pubSpecial && !state.specialDone, moeglich: !!next && specialEligibleHand(next) },
  };
}
const spaeterOderNull = uid => uid && indexVon(uid) > state.idx + 1 ? uid : null;   // alter Plan, wenn er noch vor einem liegt
const riskEligibleHand = q => (q.kind === 'choice' || q.kind === 'land') && !q.tiebreak;   // braucht klares Richtig/Falsch
const specialEligibleHand = q => !q.tiebreak && q.kind !== 'liste';
function extraSetzen(art, an) {
  if (!state.pub || !EXTRA_PHASEN.includes(state.phase)) return 'Geht nur während einer Frage im Pub-Quiz.';
  const next = state.questions[state.idx + 1];
  if (!next) return 'Das war die letzte Frage.';
  const x = extrasInfo()[art];
  if (!x) return 'Unbekannt.';
  const verdraengt = a => { const v = state.verdraengt; const ja = !!v && v.art === a && v.uid === next.uid; if (ja) state.verdraengt = null; return ja; };
  if (!x.an) return art === 'risk' ? 'Die Risikofrage ist in den Einstellungen aus.' : 'Die Spezialfrage ist in den Einstellungen aus.';
  if (an) {
    if (x.gespielt) return art === 'risk' ? 'Die Risikofrage war schon dran.' : 'Die Spezialfrage war schon dran.';
    if (!x.moeglich) return art === 'risk' ? 'Als Risikofrage geht nur eine Auswahl- oder Länderfrage.' : 'Diese Frage kann keine Spezialfrage sein.';
    if (art === 'risk') {
      if (state.riskPlan === undefined) state.riskPlan = state.riskUid;   // alter Plan, falls zurückgenommen wird
      state.riskUid = next.uid;
      if (state.pubSpecial === next.uid) { state.verdraengt = { art: 'special', uid: next.uid }; state.pubSpecial = spaeterOderNull(state.specialPlan); }   // beides auf einer Frage geht nicht: Spezialfrage wieder nach Plan
    } else {
      if (state.specialPlan === undefined) state.specialPlan = state.pubSpecial;
      state.pubSpecial = next.uid;
      if (state.riskUid === next.uid) { state.verdraengt = { art: 'risk', uid: next.uid }; state.riskUid = spaeterOderNull(state.riskPlan); }
    }
  } else if (art === 'risk' && state.riskUid === next.uid) {
    state.riskUid = spaeterOderNull(state.riskPlan);
    if (verdraengt('special')) state.pubSpecial = next.uid;   // saß vorher auf dieser Frage
  } else if (art === 'special' && state.pubSpecial === next.uid) {
    state.pubSpecial = spaeterOderNull(state.specialPlan);   // ohne Plan: wieder Zufall
    if (verdraengt('risk')) state.riskUid = next.uid;
  }
  return null;
}

function startGame() {
  loadPacks();
  if (pubActive()) planEnsure();
  const questions = pubActive() ? planQuestions() : buildGame();
  if (!questions.length) return false;
  laufendWeg();   // ein altes, nicht fortgesetztes Spiel ist damit erledigt
  for (const p of [...players.values()]) if (!p.connected && p.wegSeit && Date.now() - p.wegSeit >= LOBBY_AWAY_MS) players.delete(p.id);   // schon lange weg: spielt nicht mehr mit
  for (const p of players.values()) { p.score = 0; p.streak = 0; p.ready = false; }
  wrappedSchliessen();   // 🎁 ein offenes Wrapped ist damit gesehen
  if (!state.tech && abendAlt()) { abendDaten.abend = null; abendSpeichern(); console.log('  🎁 Pi neu gestartet, keiner hat „Weiterzählen“ getippt – neuer Abend'); }
  const pub = pubActive(), host = vipId();
  menue = null; standMerken({ zuletzt: Date.now() });
  state = newGameState(); anleitung = null;
  state.pub = pub; state.hostId = pub ? host : null; state.scoring = settings.scoring;
  state.pubSpecial = pub && settings.special.on ? (pubPlan && pubPlan.special) || null : null;
  state.questions = questions;
  state.riskUid = pickRisk(questions);
  state.opening = openingInfo(questions);
  showIdent(() => setPhase('opening', OPENING_MS, nextQuestion));   // erst der Opener, dann das Intro
  return true;
}

// Technik-Test: alle Fragearten und Kombinationen der gewählten Testpakete der Reihe nach (ein Block je Paket).
// Ohne Opener, Risiko-/Spezialfrage, Stechen und Pause; zählt nicht als „schon gespielt“. Spotify-Fragen nur, wenn verbunden.
// extra = 'special' | 'risk': nur eine Auswahlfrage – mit Spezialfrage-Screen (nach dem Antworten) bzw. Risikofrage-Screen (davor)
function startTechTest(ids, extra) {
  loadPacks();
  let sel = techPacks.filter(p => !ids || ids.includes(p.id)).map(p => ({ p, qs: p.questions.filter(usable) })).filter(b => b.qs.length);
  if (extra) {
    const p = techPacks.find(x => x.questions.some(q => q.kind === 'choice' && !q.image && !q.audio && !q.video && !q.spotify));
    const q = p && p.questions.find(q => q.kind === 'choice' && !q.image && !q.audio && !q.video && !q.spotify);
    sel = q ? [{ p: { ...p, name: extra === 'risk' ? 'Risikofrage' : 'Spezialfrage' }, qs: [q] }] : [];
  }
  if (!sel.length) return false;
  const questions = [];
  sel.forEach(({ p, qs }, n) => qs.forEach((q, i) => questions.push({ ...prepareQuestion(q), block: n, bi: 0, blockCount: sel.length,
    blockNames: ['🧪 ' + p.name], blockQ: i + 1, blockLen: qs.length })));
  for (const p of players.values()) { p.score = 0; p.streak = 0; p.ready = false; }
  menue = null;
  state = newGameState(); anleitung = null;
  state.tech = true; state.pub = false; state.hostId = null; state.scoring = settings.scoring;
  state.pubSpecial = extra === 'special' ? questions[0].uid : null; state.questions = questions;
  state.riskUid = extra === 'risk' ? questions[0].uid : null;
  state.opening = openingInfo(questions);
  console.log(`  🧪 Technik-Test: ${questions.length} Fragen aus ${sel.map(b => b.p.name).join(', ')}`);
  nextQuestion();
  return true;
}

// Opener (Branding-Einspieler): läuft beim Spielstart und nach der Pause; überspringbar
// Im Pub-Quiz kommt beim Spielstart davor „📵 Handys weg!“: nur das Kapitäns-Handy bleibt auf dem Tisch
// (abschaltbar: settings.pub.handys). Nach der Pause erinnert stattdessen der rote Hinweis in der letzten Minute.
const handysWeg = () => !!(state.pub && !state.tech && settings.pub.handys !== false);
function showIdent(next) {
  const ident = () => { state.identNext = next; setPhase('ident', IDENT_MS, next); };
  if (handysWeg() && state.idx < 0) {
    state.handysNext = ident;
    return setPhase('handys', 0, ident);
  }
  ident();
}

// Was erwartet uns heute? Kategorien gemischt, damit die Reihenfolge nichts verrät
function openingInfo(questions) {
  const blocks = [];
  questions.forEach(q => { blocks[q.block] = (blocks[q.block] || 0) + 1; });
  const cats = shuffle([...new Set(questions.map(q => q.category).filter(Boolean))]);
  const T = [
    ['choice', '❓', 'Quizfragen', q => q.kind === 'choice' && !q.image && !q.video && !q.audio && !q.spotify],
    ['image', '🖼️', 'Bilderrätsel', q => q.image && !q.flash && !q.video && !q.audio],
    ['flash', '📸', 'Merkbild', q => q.flash],
    ['estimate', '🔢', 'Schätzfragen', q => q.kind === 'estimate' && !q.image && !q.video && !q.audio && !q.spotify],
    ['match', '🔗', 'Zuordnung', q => q.kind === 'match' && !q.video && !q.audio && !q.spotify],
    ['tf', '⚖️', 'Richtig oder falsch', q => q.kind === 'tf' && !q.video && !q.audio && !q.spotify],
    ['order', '↕️', 'Reihenfolge', q => q.kind === 'order' && !q.video && !q.audio && !q.spotify],
    ['wer', '🕵️', 'Wer oder was bin ich?', q => q.kind === 'wer' && !q.video && !q.audio && !q.spotify],
    ['pin', '📍', 'Wo liegt das?', q => q.kind === 'pin' && !q.naechster],
    ['naechster', '🎯', 'Wer kommt am nächsten ran?', q => q.kind === 'pin' && q.naechster],
    ['land', '🗺️', 'Länder auf der Karte', q => q.kind === 'land'],
    ['video', '👀', 'Seh-Test', q => q.video],
    ['audio', '🎧', 'Soundcheck', q => q.audio],
    ['spotify', '🎵', 'Spotify', q => q.spotify],
  ];
  const types = T.filter(([, , , f]) => questions.some(f)).map(([id, icon, label]) => ({ id, icon, label }));
  return {
    blocks: blocks.filter(Boolean), questions: questions.length, categories: cats, types,
    special: settings.special && settings.special.on ? settings.special.mult : null,
    risk: !!state.riskUid,
    pause: settings.pause && settings.pause.on && blocks.length > 1 ? settings.pause.minutes : null,
    scoring: settings.scoring,
  };
}

// ---------- Spiel fortsetzen nach einem Neustart (laufend.json, je Spielstand) ----------
// Das laufende Spiel wird an drei sicheren Stellen gemerkt: „frage“ (vor jeder Frage – sie wird dann wiederholt),
// „danach“ (Frage ausgewertet – weiter mit dem, was nach der Auflösung kommt) und „pause“ (weiter mit dem nächsten Block).
// „Weiterspielen“/„Spiel laden“ im Hauptmenü stellt es wieder her und zeigt die Phase „wieder“: Handys kommen von selbst
// zurück (gleiche Kennung), neue Handys übernehmen ihren Spieler über den Namen. Weiter geht es erst, wenn die Spielleitung tippt.
const laufendFile = nr => spielstaende.pfad('laufend.json', nr);
function laufendMerken(punkt) {
  if (state.tech) return;
  const { next, handysNext, identNext, frozen, snip, rueckblick, opening, ...rest } = state;
  try {
    ablage.schreiben(laufendFile(), JSON.stringify({ v: 1, punkt, frage: state.idx + 1, von: state.questions.filter(q => !q.tiebreak).length, dauer: Math.max(0, Date.now() - (state.rbStart || Date.now())), state: rest,
      players: [...players.values()].map(({ id, name, slot, color, avatar, score, streak }) => ({ id, name, slot, color, avatar, score, streak })) }), { sofort: false });
  } catch (e) { fehlerlog.notieren(e, 'Laufendes Spiel merken'); }
}
function laufendWeg() { for (const e of ['', '.bak', '.tmp']) { try { fs.rmSync(laufendFile() + e, { force: true }); } catch (_) {} } }
// Kurzinfo fürs Hauptmenü; nur neu lesen, wenn sich die Datei geändert hat
const laufendCache = new Map();
function laufendInfo(nr) {
  let t; try { t = fs.statSync(laufendFile(nr)).mtimeMs; } catch (_) { return null; }
  const c = laufendCache.get(nr);
  if (c && c.t === t) return c.info;
  const d = ablage.laden(laufendFile(nr)), info = d && d.v === 1 ? { frage: Math.min(d.frage + (d.punkt === 'frage' ? 0 : 1), d.von), von: d.von } : null;
  laufendCache.set(nr, { t, info });
  return info;
}
function spielWiederherstellen() {
  let d = ablage.laden(laufendFile());
  if (!d || d.v !== 1 || !d.state || !Array.isArray(d.state.questions) || !d.state.questions.length || !Array.isArray(d.players)) return false;
  // Wer schon da ist (Menü aus der Lobby geöffnet), wird über den Namen erkannt und behält seine Kennung
  let text = JSON.stringify(d);
  const da = [...players.values()];
  for (const p of da) { const alt = d.players.find(x => x.name.toLowerCase() === p.name.toLowerCase()); if (alt && alt.id !== p.id) text = text.split(alt.id).join(p.id); }
  d = JSON.parse(text);
  players.clear();
  const jetzt = Date.now();
  d.players.forEach((p, i) => {
    const n = da.find(x => x.id === p.id) || {};
    players.set(p.id, { ...p, connected: !!n.connected, wegSeit: n.connected ? undefined : jetzt, authed: n.authed, deviceId: n.deviceId, joinedAt: jetzt - 60000 + i, wieder: !n.connected });
  });
  for (const p of da) {   // war im alten Spiel nicht dabei: steigt neu ein, solange Platz ist
    if (players.has(p.id) || freeSlot() < 0) continue;
    const slot = freeSlot(), taken = new Set([...players.values()].map(x => x.avatar));
    players.set(p.id, { ...p, slot, color: COLORS[slot], avatar: taken.has(p.avatar) ? AVATARS.find(a => !taken.has(a)) : p.avatar, score: 0, streak: 0, joinedAt: jetzt });
  }
  state = { ...newGameState(), ...d.state, phase: 'lobby', wieder: { punkt: d.punkt, dauer: d.dauer || 0 } };
  if (d.punkt === 'frage') state.idx--;   // die Frage kommt noch einmal von vorn
  console.log(`  ▶️ Spiel fortsetzen: ${state.idx + 1} von ${state.questions.length} Fragen gespielt`);
  setPhase('wieder', 0, null);
  return true;
}
function wiederWeiter() {
  if (!connectedCount()) return;   // noch niemand zurück
  const w = state.wieder;
  state.wieder = null; state.rbStart = Date.now() - w.dauer;
  if (w.punkt === 'danach') afterReveal(); else nextQuestion();
}
// Handy übernimmt einen Spieler (neu beigetreten oder zurückgekehrt): Anmeldung und Krone aus dem Hauptmenü mitnehmen
function steuerUebernehmen(von, id) {
  const st = von && steuer.get(von), p = players.get(id);
  if (!st || !p) return;
  if (st.authed && pinSet()) { p.authed = true; p.deviceId = st.deviceId; const d = hostCfg.devices.find(x => x.id === st.deviceId); if (d && d.name === 'Host-Handy') { d.name = `Handy von ${p.name}`; saveHost(); } }
  if (crownId === st.id) {
    crownId = id;
    // Pub-Quiz: Der Gamemaster ist jetzt jemand anderes als beim Start – der alte fehlt und wäre sonst ein Team
    const alt = state.phase === 'wieder' && state.pub && state.hostId !== id && players.get(state.hostId);
    if (alt && !alt.connected && !state.stats[p.id]) { players.delete(alt.id); state.hostId = id; }
  }
  steuer.delete(st.id);
}

function nextQuestion() {
  state.idx++;
  if (state.idx >= state.questions.length) return setPhase('end');
  state.answers = {};
  state.skipped = {};   // Risikofrage: bewusst ausgesetzt
  state.results = {};
  state.step = 0;
  state.nachspiel = false; state.nachspielGezeigt = false;   // „aufloesung“: Video-Ende vor der Auflösung
  state.entwuerfe = {};   // Top-Liste: Einträge, die noch nicht abgeschickt sind (zählen fürs Live-Gebot)
  state.liste = null;     // Top-Liste: Auswertung (höchstes Gebot, Reihenfolge beim Aufdecken)
  state.special = false;
  laufendMerken('frage');
  const q = currentQuestion(), prev = state.questions[state.idx - 1];
  if (!prev || prev.block !== q.block) setPhase('block', BLOCK_MS, beginQuestion); // neuer Block (auch wenn es nur einen gibt)
  else beginQuestion();
}

function beginQuestion() {
  if (state.pub && !state.tech && pubPlan) pubPlan.verbraucht = true;   // nächste Runde: neuer Fragenplan
  if (!state.tech) markPlayed(currentQuestion().uid);   // Technik-Test zählt nicht als gespielt
  if (currentQuestion().tiebreak) return startAnswering();
  if (isRisk(currentQuestion()) && state.phase !== 'risk') return setPhase('risk', RISK_MS, beginQuestion);   // roter Alarm vor der Frage   // Stechen: die Ansage „Stechen!“ ersetzt die Fragen-Ansage
  if (currentQuestion().label) setPhase('intro', INTRO_MS, afterIntro); // neue Fragearten werden angekündigt
  else startAnswering();
}

function afterIntro() {
  const q = currentQuestion();
  if (q.flash) setPhase('media', q.flash * 1000, afterMedia);             // Merkbild: Bild nur kurz zeigen, dann die Frage
  else if (q.video || q.audio) setPhase('media', MEDIA_MAX_MS, afterMedia); // erst Video/Audio, dann die Frage
  else if (q.spotify) playSpotifySnippet(q);
  else afterMedia();
}

// Spotify-Musikfrage: Ausschnitt auf dem Spotify-Gerät, danach die Frage. Sicherheitsnetz: Gesamtdauer + 10 s
function playSpotifySnippet(q) {
  const o = q.audioOpts, n = o.repeat || 1, total = (n * o.dauer + (n - 1) * o.gap) * 1000;
  const key = state.idx, nr = state.snipNr = (state.snipNr || 0) + 1;   // nr: nach dem Anhalten läuft ein neuer Ausschnitt, der alte zählt nicht mehr
  const dran = () => state.idx === key && state.snipNr === nr && state.phase === 'media' && !state.frozen;
  state.snip = null;   // { k, at }: wann Spotify die k-te Wiederholung tatsächlich gestartet hat (Anzeige am Fernseher)
  setPhase('media', total + 10000, afterMedia);
  spotify.snippet(q.spotify, o, dran,
    k => { if (dran()) { state.snip = { k, at: Date.now() }; broadcast(); } }).then(r => {
    if (!dran()) return;
    if (!r.ok) console.log('  Spotify-Musikfrage ging nicht – weiter mit der Frage');
    afterMedia();
  });
}

// Video/Ton zu Ende (oder übersprungen): vor der Frage → Frage, beim Nachspiel („aufloesung“) → Auflösung
function mediaFertig() {
  if (state.nachspiel) { state.nachspiel = false; reveal(); }
  else afterMedia();
}

// „Was passiert gleich?“: vor der Auflösung läuft das zurückgehaltene Ende des Videos (Feld "aufloesung")
function revealMitNachspiel() {
  const q = currentQuestion();
  if (q.videoEnde && !state.nachspielGezeigt) { state.nachspiel = true; state.nachspielGezeigt = true; return setPhase('media', MEDIA_MAX_MS, mediaFertig); }
  reveal();
}

function afterMedia() {
  if (currentQuestion().kind === 'match') setPhase('preview', PREVIEW_MS, startAnswering);
  else startAnswering();
}

function startAnswering() {
  state.startedAt = Date.now();
  state.answerEnds = state.startedAt + zeitMs(currentQuestion());
  setPhase('question', zeitMs(currentQuestion()), endAnswering);
}

function endAnswering() {
  // Pub-Quiz: Antworten sind zu, aufgelöst wird erst auf Knopfdruck des Hosts
  if (state.pub && state.phase === 'question') { if (currentQuestion().kind === 'liste') listeEntwuerfeAbgeben(); return setPhase('locked', 0, null); }
  if (currentQuestion().kind === 'liste') listeEntwuerfeAbgeben();
  if (currentQuestion().tiebreak || isRisk(currentQuestion()) || currentQuestion().kind === 'liste') return showAnswers();   // beim Stechen, der Risiko- und der Top-Liste keine Spezialfrage
  // Spezialfrage: genau einmal pro Spiel. Chance steigt linear von 1 % (erste Frage) auf 100 % (letzte Frage)
  if ((settings.special.on || state.tech) && !state.specialDone && state.pubSpecial) {   // Technik-Test: auch wenn ausgeschaltet
    // vom Host festgelegte Spezialfrage
    if (currentQuestion().uid === state.pubSpecial) { state.special = true; state.specialDone = true; return setPhase('special', SPECIAL_MS, showAnswers); }
  } else if (settings.special.on && !state.specialDone && !state.tech) {
    const k = state.idx, n = state.questions.length;
    const chance = n <= 1 ? 1 : 0.01 + 0.99 * k / (n - 1);
    if (Math.random() < chance) {
      state.special = true; state.specialDone = true;
      return setPhase('special', SPECIAL_MS, showAnswers);
    }
  }
  showAnswers();
}

// Fragen, die Schritt für Schritt aufgelöst werden (Zuordnen: Paar für Paar, Richtig/falsch: Aussage für Aussage)
const stepCount = q => q.kind === 'match' ? q.left.length : q.kind === 'tf' ? q.statements.length : q.kind === 'order' ? q.items.length : q.kind === 'liste' ? (state.liste ? state.liste.order.length + 1 : 0) : 0;   // Top-Liste: je Antwort ein Schritt, dann der Rest des Bretts

// ---------- Top-Liste ----------
// Wer bis zum Ende der Zeit Einträge hat, aber nicht abgeschickt hat: die Einträge gelten (abgeschickt zum Zeitende)
function listeEntwuerfeAbgeben() {
  const now = Date.now();
  for (const [id, items] of Object.entries(state.entwuerfe || {}))
    if (!state.answers[id] && items.length) state.answers[id] = { liste: items, at: now };
}
// Das Team mit dem höchsten Gebot (= meisten Einträgen); Gleichstand: wer zuerst abgeschickt hat.
// Aufgedeckt wird erst alles Richtige, ein Fehler ganz am Schluss (sonst ist die Spannung weg).
function listeAuswerten(q) {
  const kand = Object.entries(state.answers).filter(([id, a]) => a.liste && a.liste.length && players.has(id))
    .sort((a, b) => b[1].liste.length - a[1].liste.length || a[1].at - b[1].at);
  if (!kand.length) return { id: null, order: [], falsch: 0, ok: false, gebot: 0 };
  const [id, a] = kand[0];
  const eintr = a.liste.map(i => q.items[i]).map(it => ({ n: it.n, rank: it.rank, ok: !!it.rank && it.rank <= q.top }));
  // Aufgedeckt werden alle Richtigen und nur der erste Fehler – danach ist das Gebot geplatzt, weitere Fehler werden nur gezählt
  const falsch = eintr.filter(e => !e.ok), order = [...eintr.filter(e => e.ok), ...falsch.slice(0, 1)];
  return { id, order, falsch: falsch.length, ok: eintr.every(e => e.ok), gebot: eintr.length };
}
function scoreListe(q, level) {
  const L = state.liste = listeAuswerten(q);
  const wert = level ? Math.max(1, Math.ceil(L.gebot / 5)) : L.gebot * LISTE_PUNKTE;
  const halb = level ? Math.ceil(wert / 2) : round10(wert / 2);
  for (const p of players.values()) {
    if (!isPlayer(p)) continue;
    const a = state.answers[p.id];
    const mein = a && a.liste ? a.liste.map(i => q.items[i]) : [];
    const right = mein.filter(it => it.rank && it.rank <= q.top).length;
    const leader = p.id === L.id;
    const gain = !L.id ? 0 : leader ? (L.ok ? wert : 0) : (L.ok ? 0 : halb);
    p.score += gain;
    state.results[p.id] = { gain, correct: leader ? L.ok : gain > 0, answered: !!mein.length, leader, n: mein.length, right };
  }
}
// Vorschläge beim Eintippen: alle Namen alphabetisch, ohne Rang (der bleibt auf dem Server). Index = Position hier.
// Wer oder was bin ich?: welcher Hinweis gerade zu sehen ist (0 = erster) – aus der abgelaufenen Fragezeit, auch beim Anhalten
function werHinweis(q) {
  if (!q || q.kind !== 'wer') return 0;
  if (state.phase !== 'question') return q.hints.length - 1;
  const ms = state.phaseMs || zeitMs(q), rest = state.frozen ? state.frozen.remaining : Math.max(0, state.phaseEnds - Date.now());
  return Math.max(0, Math.min(q.hints.length - 1, Math.floor((ms - rest) / (ms / q.hints.length))));
}
// Punkte je Hinweis: Schnelligkeit 1000 … 200 (gleichmäßig), Schwierigkeit 3/2/1 (erstes, zweites, letztes Drittel der Hinweise)
function werPunkte(q, k, level) {
  const n = q.hints.length;
  if (level) return 3 - Math.floor(k * 3 / n);
  return round10(1000 * (n - k) / n);
}
// Ein neuer Hinweis ist dran → alle bekommen ihn (prüft zweimal je Sekunde, kostet nichts, wenn keine „Wer bin ich?“-Frage läuft)
let werZuletzt = null;
setInterval(() => {
  const q = currentQuestion();
  if (!q || q.kind !== 'wer' || state.phase !== 'question') { werZuletzt = null; return; }
  const k = state.idx + ':' + werHinweis(q);
  if (k !== werZuletzt) { const erst = werZuletzt === null; werZuletzt = k; if (!erst) broadcast(); }
}, 250).unref();

function listeVorschlaege(q) {
  if (!q.vorschlagOrder) {
    const idx = q.items.map((_, i) => i).sort((a, b) => q.items[a].n.localeCompare(q.items[b].n, 'de'));
    Object.defineProperty(q, 'vorschlagOrder', { value: idx, enumerable: false });
  }
  return q.vorschlagOrder;
}

function showAnswers() {
  const q = currentQuestion();
  // Top-Liste: erst jetzt die Gebote zeigen (der Fernseher deckt sie nacheinander auf), dann die Auflösung
  if (q.kind === 'liste') return setPhase('votes', LISTE_GEBOTE_MS + LISTE_GEBOT_MS * Object.values(state.answers).filter(a => a.liste).length, reveal);
  if (stepCount(q)) revealMitNachspiel();
  else setPhase('votes', ['pin', 'land'].includes(currentQuestion().kind) ? MAP_VOTES_MS : VOTES_MS, revealMitNachspiel);
}

// ---------- Auszeichnungen bei der Siegerehrung: Statistik je Spieler während des Spiels ----------
function recordStats() {
  const q = currentQuestion();
  if (!q || q.tiebreak || q.kind === 'liste') return;
  for (const p of players.values()) {
    if (!isPlayer(p)) continue;
    const st = state.stats[p.id] || (state.stats[p.id] = { times: [], streak: 0, best: 0, late: 0, est: null });
    const a = state.answers[p.id], r = state.results[p.id], ok = !!(r && r.correct);
    const left = a ? Math.max(0, state.answerEnds - a.at) : 0;
    if (a && ok && q.kind !== 'estimate' && q.kind !== 'pin') st.times.push(zeitMs(q) - left);
    if (!a && r && r.risk) continue;   // Risikofrage ausgelassen: zählt nicht
    st.streak = ok ? st.streak + 1 : 0; st.best = Math.max(st.best, st.streak);
    if (a && ok && left <= 3000) st.late++;
    if (a && q.kind === 'estimate') {
      const err = estErr(q, a.value);
      if (!st.est || err < st.est.err) st.est = { err, value: a.value, target: q.value, unit: q.unit || '', year: !!q.year };
    }
  }
}
// ---------- 📊 Rückblick: je Frage notieren, am Ende auswerten (rueckblick.js) ----------
function rueckblickNotieren() {
  const q = currentQuestion();
  if (!q || state.tech) return;
  const ids = [...players.values()].filter(isPlayer).map(p => p.id);
  const zahlText = v => q.year ? String(v) : Number(v).toLocaleString('de-DE', { maximumFractionDigits: 2 });
  const loesung = q.kind === 'choice' ? q.answers[q.correct] : q.kind === 'estimate' ? zahlText(q.value) + (q.unit ? ' ' + q.unit : '')
    : ['pin', 'land'].includes(q.kind) ? q.name || null : null;
  const gruppe = (packs.find(p => p.id === String(q.uid).split('#')[0]) || {}).group || null;
  const e = { idx: state.idx, block: q.block, kind: q.kind, text: q.text, loesung, gruppe, tiebreak: !!q.tiebreak,
    ids, ok: {}, answered: {}, ms: {}, wahl: {}, scores: {}, gain: {} };
  if (q.kind === 'choice') { e.answers = q.answers; e.correct = q.correct; }
  // fürs 🎁 Wrapped: wie geantwortet wurde (Zeit, Schätzwert, Pin, Hinweis, Gebot, Risiko) und aus welchem Jahr die Frage handelt
  e.zeit = zeitMs(q); e.risk = isRisk(q); e.jahr = themaJahr(q);
  if (q.kind === 'estimate') { e.ziel = q.value; e.year = !!q.year; e.unit = q.unit || ''; e.est = {}; }
  if (q.kind === 'pin') { e.target = q.target; e.pin = {}; }
  if (q.kind === 'wer') { e.hints = q.hints.length; e.hinweis = {}; e.loesung = q.loesung; e.hintTexte = q.hints; }   // Steckbrief im Wrapped
  if (q.kind === 'liste') e.gebot = {};
  if (e.risk) e.aus = {};
  for (const id of ids) {
    const a = state.answers[id], r = state.results[id];
    e.ok[id] = !!(r && r.correct); e.answered[id] = !!a; e.gain[id] = (r && r.gain) || 0;   // Punkte dieser Frage (Risiko-Bilanz im Wrapped)
    if (a && a.at && state.startedAt) e.ms[id] = Math.max(0, a.at - state.startedAt);
    if (a && a.choice != null) e.wahl[id] = a.choice;
    if (a && e.est && a.value != null) e.est[id] = a.value;
    if (a && e.pin && Array.isArray(a.pos)) e.pin[id] = a.pos;
    if (a && e.hinweis && a.hinweis != null) e.hinweis[id] = a.hinweis;
    if (a && e.gebot && Array.isArray(a.liste)) e.gebot[id] = a.liste.length;
    if (e.aus && (state.skipped || {})[id]) e.aus[id] = true;
    e.scores[id] = players.get(id).score;
  }
  state.rbLog.push(e);
}
// Ablauf in der Phase „end“: erst die Siegerehrung, dann Folie 1 (Verlauf) und 2 (Momente), dann wieder die Siegerehrung.
// Der 👑 kann am Handy blättern – dann läuft nichts mehr von selbst.
const RB_SIEGER_MS = Number(process.env.RUECKBLICK_SIEGER_MS) || 30000, RB_FOLIE_MS = Number(process.env.RUECKBLICK_FOLIE_MS) || 15000;
let rbTimer = null;
function rueckblickStarten() {
  state.rueckblick = null;
  if (state.tech || !state.rbLog.length) return;
  const daten = rueckblick.berechnen(state.rbLog, ranking(), { start: state.rbStart, ende: Date.now(), stats: state.stats, pub: state.pub });
  if (!daten) return;
  state.rueckblick = { ...daten, folie: 0 };
  const zeige = (f, ms, dann) => { rbTimer = setTimeout(() => { if (state.phase !== 'end' || !state.rueckblick) return; state.rueckblick.folie = f; broadcast(); if (dann) dann(); }, ms); };
  zeige(1, RB_SIEGER_MS, () => zeige(2, RB_FOLIE_MS, () => zeige(0, RB_FOLIE_MS)));
}
function rueckblickView(id) {
  const r = state.rueckblick;
  if (state.phase !== 'end' || !r) return null;
  return { folie: r.folie, satz: r.satz, wechsel: r.wechsel, verlauf: r.verlauf, momente: r.momente, zahlen: r.zahlen };
}

// Aus welchem Jahr handelt eine Frage? (fürs 🎁 Wrapped, Karte „Euer Jahrzehnt“): Schätzfrage nach einer Jahreszahl,
// sonst eine Jahreszahl im Fragetext oder in der richtigen Antwort („Dieser Song erschien 1989 …“). Ohne Jahr: null.
function themaJahr(q) {
  if (q.kind === 'estimate') return q.year && q.value >= 1900 && q.value <= 2100 ? q.value : null;
  const m = [q.text, q.kind === 'choice' ? q.answers[q.correct] : ''].join(' ').match(/\b(19\d\d|20[0-4]\d)\b/);
  return m ? +m[1] : null;
}

// ---------- 🎁 Wrapped: der Abend über mehrere Runden (abend.json) ----------
// Jede reguläre Runde (nicht Technik-Test, nicht zu früh abgebrochen) wird beim Spielende an den Abend angehängt –
// Spieler bzw. Teams über den Namen (klein geschrieben), weil jedes Handy bei jedem Beitritt eine neue ID bekommt.
// Erst wenn die Spielleitung „🎁 Abend beenden“ tippt, rechnet wrapped.js die Karten aus; beim Schließen ist der Abend vorbei.
// Ohne Spiel für ABEND_ABLAUF_MS beginnt der nächste Abend von vorn. „gesehen“ (welche Karten zuletzt kamen) bleibt erhalten.
const abendFile = () => spielstaende.pfad('abend.json');
const ABEND_ABLAUF_MS = Number(process.env.ABEND_ABLAUF_MS) || 6 * 3600e3;
const abendLaden = () => ({ abend: null, gesehen: {}, ...ablage.laden(abendFile()) });
let abendDaten = abendLaden();
const abendSpeichern = () => { try { ablage.schreiben(abendFile(), JSON.stringify(abendDaten)); } catch (e) { console.log('  🎁 abend.json nicht gespeichert: ' + e.message); } };
const nameKey = n => String(n || '').trim().toLowerCase();
// Der Pi 3B hat keine Uhr mit Batterie – ohne Internet (eigenes WLAN) stimmt die Zeit nach dem Einschalten nicht,
// die 6 Stunden greifen dann nicht. Deshalb merkt sich der Abend, in welcher Sitzung des Pi er lief (Linux-Boot-ID,
// neu bei jedem Einschalten; ein Neustart der App über „Update holen“ ändert sie nicht). Nach einem Neustart des Pi
// fragt die Lobby die Spielleitung „Weiterzählen“ oder „Neuer Abend“; ohne Antwort beginnt beim Spielstart ein neuer.
const BOOT_ID = process.env.BOOT_ID || (() => { try { return fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim(); } catch (_) { return ''; } })();
const abendAlt = () => { const A = abendAktuell(); return !!(A && BOOT_ID && A.boot && A.boot !== BOOT_ID); };
function abendAktuell() {
  const A = abendDaten.abend;
  if (A && Date.now() - (A.letzte || 0) > ABEND_ABLAUF_MS) { abendDaten.abend = null; abendSpeichern(); console.log('  🎁 Abend abgelaufen – der nächste beginnt neu'); }
  return abendDaten.abend;
}
function abendEintragen() {
  if (state.tech || state.abendDrin || !state.rbLog.length) return;
  state.abendDrin = true;
  if (state.idx + 1 < Math.ceil(state.questions.filter(q => !q.tiebreak).length / 2)) return;   // wie die Bestenliste: zu früh beendet zählt nicht
  let A = abendAktuell();
  if (A && A.pub !== !!state.pub) A = null;   // Wechsel zwischen Pub-Quiz und normalem Spiel: neuer Abend
  if (!A) A = abendDaten.abend = { start: Date.now(), letzte: 0, pub: !!state.pub, runden: 0, spieler: {}, log: [] };
  A.runden++; A.letzte = Date.now(); A.boot = BOOT_ID;
  const keyVon = {};
  for (const p of ranking()) {
    const k = keyVon[p.id] = nameKey(p.name), s = A.spieler[k] || (A.spieler[k] = { name: p.name, avatar: p.avatar, punkte: 0, runden: 0 });
    s.name = p.name; s.avatar = p.avatar; s.punkte += p.score; s.runden++;
  }
  const um = m => m && Object.fromEntries(Object.entries(m).filter(([id]) => keyVon[id]).map(([id, v]) => [keyVon[id], v]));
  for (const e of state.rbLog) {
    if (e.tiebreak) continue;
    const { ids, scores, ...rest } = e;
    const n = { ...rest, runde: A.runden, k: ids.filter(id => keyVon[id]).map(id => keyVon[id]) };
    for (const f of ['ok', 'answered', 'ms', 'wahl', 'est', 'pin', 'hinweis', 'gebot', 'aus', 'gain']) if (n[f]) n[f] = um(n[f]);
    A.log.push(n);
  }
  if (A.log.length > 2000) A.log = A.log.slice(-2000);
  abendSpeichern();
  console.log(`  🎁 Abend: Runde ${A.runden} gemerkt (${A.log.length} Fragen, ${Object.keys(A.spieler).length} ${A.pub ? 'Teams' : 'Spieler'})`);
}
let wrapped = null;   // { daten (wrapped.js), demo } – liegt über Lobby bzw. Siegerehrung, bis die Spielleitung es schließt
function wrappedStarten(demo) {
  if (demo) {
    const leute = [...players.values()].filter(isPlayer).map(p => ({ name: p.name, avatar: p.avatar }));
    const daten = wrappedRechnen.berechnen(wrappedRechnen.demo(leute, { pub: pubActive() }), {});
    if (!daten) return false;
    wrapped = { daten, demo: true };
  } else {
    const A = abendAktuell();
    const daten = A && wrappedRechnen.berechnen(A, { gesehen: abendDaten.gesehen || {} });
    if (!daten) return false;
    wrapped = { daten, demo: false };
    console.log(`  🎁 Wrapped: ${A.runden} ${A.runden === 1 ? 'Runde' : 'Runden'}, ${Object.keys(daten.spieler).length} ${A.pub ? 'Teams' : 'Spieler'}`);
  }
  return true;
}
function wrappedSchliessen() {
  if (!wrapped) return;
  if (!wrapped.demo) {   // der Abend ist vorbei – fürs nächste Mal merken, welche Karten kamen
    abendDaten.gesehen = { ...(abendDaten.gesehen || {}), ...wrapped.daten.gewaehlt };
    abendDaten.abend = null;
    abendSpeichern();
  }
  wrapped = null;
}
const wrappedAktiv = () => !!wrapped && ['lobby', 'end'].includes(state.phase) && !anleitung;
function wrappedView() {
  if (!wrappedAktiv()) return null;
  const d = wrapped.daten;
  return { pub: d.pub, runden: d.runden, fragen: d.fragen, tv: d.tv, demo: wrapped.demo };
}

// Sonderpreise: nur wer sie sich verdient hat; Gleichstand -> wer zuerst beigetreten ist
function computeAwards() {
  const list = ranking().map(p => ({ p, st: state.stats[p.id] })).filter(x => x.st);
  // Preise möglichst verteilen: wer schon einen hat, kommt nur zum Zug, wenn sonst niemand die Bedingung erfüllt
  const out = [], has = id => out.some(o => o.id === id);
  const best = (score, ok) => { const c = list.filter(x => ok(x.st)).sort((a, b) => score(a.st) - score(b.st) || a.p.joined - b.p.joined); return c.find(x => !has(x.p.id)) || c[0]; };
  const nf = (n, d = 1) => n.toFixed(d).replace('.', ',');
  const avg = st => st.times.reduce((s, t) => s + t, 0) / st.times.length;
  let w = best(avg, st => st.times.length >= 2);
  if (w) out.push({ icon: '⚡', title: 'Schnellster Finger', id: w.p.id, text: `Ø ${nf(avg(w.st) / 1000)} s bis zur richtigen Antwort` });
  w = best(st => st.est.err, st => st.est);
  if (w) { const e = w.st.est, u = e.unit ? ' ' + e.unit : '', f = n => e.year ? String(n) : n.toLocaleString('de-DE');
    out.push({ icon: '🎯', title: 'Beste Schätzung', id: w.p.id, text: e.err === 0 ? `Punktgenau: ${f(e.value)}${u}` : `${f(e.value)}${u} statt ${f(e.target)}${u}${e.year ? '' : ` – nur ${e.err < 0.1 ? nf(e.err * 100) : Math.round(e.err * 100)} % daneben`}` }); }
  w = best(st => -st.best, st => st.best >= 3);
  if (w) out.push({ icon: '🔥', title: 'Längste Serie', id: w.p.id, text: `${w.st.best} richtige Antworten am Stück` });
  w = best(st => -st.late, st => st.late >= 1);
  if (w) out.push({ icon: '🍀', title: 'Glückspilz', id: w.p.id, text: `${w.st.late}× in den letzten 3 Sekunden richtig` });
  return out;
}

// Ewige Bestenliste: jedes fertig gespielte Spiel einmal eintragen (nicht der Technik-Test)
function bestenlisteEintragen() {
  if (state.tech || state.bestenliste) return;
  state.bestenliste = true;
  // „⏹ Spiel beenden“ mittendrin: zählt erst, wenn mindestens die Hälfte der Fragen gespielt ist
  if (state.idx + 1 < Math.ceil(state.questions.filter(q => !q.tiebreak).length / 2)) return console.log('  🏆 Bestenliste: Spiel zu früh beendet – zählt nicht');
  const r = ranking(), byId = Object.fromEntries(r.map(p => [p.id, p]));
  const serien = Object.fromEntries(r.map(p => [p.name, (state.stats[p.id] || {}).best || 0]));
  const awards = computeAwards().filter(a => byId[a.id]).map(a => ({ name: byId[a.id].name, title: a.title, icon: a.icon }));
  if (bestenliste.eintragen(r.map(p => ({ name: p.name, avatar: p.avatar, place: p.place })), awards, serien, state.pub))   // Pub-Quiz: eigene Liste für Teams
    standMerken(), console.log(`  🏆 Bestenliste${state.pub ? ' (Teams)' : ''}: Spiel eingetragen (Sieg: ${r.filter(p => p.place === 1).map(p => p.name).join(', ')})`);
}

function streakBonus(p, ok) {
  p.streak = ok ? (p.streak || 0) + 1 : 0;
  return ok ? Math.min(p.streak - 1, 3) * 50 : 0;
}
const round10 = x => Math.round(x / 10) * 10;

// Wie weit daneben (Anteil): sonst relativ zum Wert. Jahreszahlen relativ dazu, wie lange es her ist (mind. 10 Jahre) –
// 1989 statt 1980 ist ein deutlicher Fehler, 1500 statt 1453 nicht so sehr (ohne Toleranz gilt das für jede Jahresfrage).
const estErr = (q, v) => Math.abs(v - q.value) / (q.year ? Math.max(10, Math.abs(new Date().getFullYear() - q.value)) : Math.max(Math.abs(q.value), 1));

// Abstand zweier Zahlen ohne Rundungsfehler: |7,22 − 7,32| und |7,42 − 7,32| sind gleich weit weg
const abstand = (a, b) => Math.round(Math.abs(a - b) * 1e6) / 1e6;

function scoreQuestion() {
  const q = currentQuestion();
  if (inTiebreak(q)) return scoreTiebreak(q);
  if (q.kind === 'liste') return scoreListe(q, (state.scoring || settings.scoring) === 'level');
  if ((state.scoring || settings.scoring) === 'level') return scoreByLevel(q);
  const speed = a => Math.max(0, state.answerEnds - a.at) / zeitMs(q); // 1 = sofort, 0 = letzte Sekunde
  const list = [...players.values()];
  if (q.kind === 'estimate') {
    const tol = q.tolerance;
    const inRange = d => tol === null || d <= tol;
    const diffs = list.map(p => state.answers[p.id]).filter(Boolean).map(a => abstand(a.value, q.value)).filter(inRange);
    const best = diffs.length ? Math.min(...diffs) : null;
    for (const p of list) {
      const a = state.answers[p.id];
      if (!a) { streakBonus(p, false); state.results[p.id] = { gain: 0, correct: false, answered: false }; continue; }
      const diff = abstand(a.value, q.value);
      // Mit Toleranz: exakt = volle Punkte, am Rand weniger, außerhalb nichts
      const acc = tol !== null ? (diff <= tol ? 1 - diff / (tol + 1) : 0)
        : q.value === 0 && !q.year ? (diff === 0 ? 1 : 0) : Math.max(0, 1 - estErr(q, a.value));
      const closest = best !== null && diff === best;
      const gain = round10(800 * acc) + (closest ? 200 : 0) + streakBonus(p, closest);
      p.score += gain;
      state.results[p.id] = { gain, correct: closest, exact: diff === 0, answered: true, value: a.value, outOfRange: !inRange(diff) };
    }
  } else if (q.kind === 'pin' && q.naechster) {
    // Wer kommt am nächsten ran?: Punkte nach Entfernung (bis 800, ab "range" nichts), der Nächste +200 (Gleichstand: alle Gleichnahen)
    const near = pinNaechste(list, q);
    for (const p of list) {
      const a = state.answers[p.id];
      if (!a) { streakBonus(p, false); state.results[p.id] = { gain: 0, correct: false, answered: false }; continue; }
      const d = kmBetween(a.pos, q.target), closest = near(d);
      const gain = round10(800 * Math.max(0, 1 - d / q.range)) + (closest ? 200 : 0) + streakBonus(p, closest);
      p.score += gain;
      state.results[p.id] = { gain, correct: closest, answered: true, km: Math.round(d * 10) / 10, outOfRange: d > q.range };
    }
  } else if (q.kind === 'pin') {
    // Im Radius = richtig: 700–1000 Punkte (je näher, desto mehr). Außerhalb Teilpunkte bis "range" (bis 600), dann nichts.
    for (const p of list) {
      const a = state.answers[p.id];
      if (!a) { streakBonus(p, false); state.results[p.id] = { gain: 0, correct: false, answered: false }; continue; }
      const d = kmBetween(a.pos, q.target), inside = d <= q.radius;
      const base = inside ? 700 + 300 * (1 - d / q.radius) : 600 * Math.max(0, 1 - (d - q.radius) / (q.range - q.radius));
      const gain = round10(base) + streakBonus(p, inside);
      p.score += gain;
      state.results[p.id] = { gain, correct: inside, answered: true, km: Math.round(d * 10) / 10, outOfRange: d > q.range };
    }
  } else if (q.kind === 'land') {
    for (const p of list) {
      const a = state.answers[p.id], ok = !!a && a.region === q.region;
      const gain = ok ? round10(500 + 500 * speed(a)) + streakBonus(p, true) : (streakBonus(p, false), 0);
      p.score += gain;
      state.results[p.id] = { gain, correct: ok, answered: !!a, region: a ? a.region : null };
    }
  } else if (q.kind === 'match') {
    for (const p of list) {
      const a = state.answers[p.id];
      if (!a) { streakBonus(p, false); state.results[p.id] = { gain: 0, correct: false, answered: false, pairs: q.left.map(() => false) }; continue; }
      const pairs = q.solution.map((r, i) => a.order[i] === r);
      const k = pairs.filter(Boolean).length, all = k === pairs.length;
      const gain = round10((k / pairs.length) * (500 + 500 * speed(a))) + streakBonus(p, all);
      p.score += gain;
      state.results[p.id] = { gain, correct: all, answered: true, pairs, right: k };
    }
  } else if (q.kind === 'wer') {
    // Wer oder was bin ich?: Punkte nach dem Hinweis, bei dem man eingeloggt hat (nicht nach der Zeit) – 1000/800/600/400/200 bei 5 Hinweisen
    for (const p of list) {
      const a = state.answers[p.id];
      if (!a) { streakBonus(p, false); state.results[p.id] = { gain: 0, correct: false, answered: false }; continue; }
      const ok = q.pool[a.wahl] === q.loesung;
      const gain = ok ? werPunkte(q, a.hinweis, false) + streakBonus(p, true) : (streakBonus(p, false), 0);
      p.score += gain;
      state.results[p.id] = { gain, correct: ok, answered: true, hinweis: a.hinweis, wahl: q.pool[a.wahl] };
    }
  } else if (q.kind === 'order') {
    // Reihenfolge: jeder Begriff auf dem richtigen Platz zählt (wie ein Paar beim Zuordnen)
    for (const p of list) {
      const a = state.answers[p.id];
      if (!a) { streakBonus(p, false); state.results[p.id] = { gain: 0, correct: false, answered: false, pairs: q.items.map(() => false) }; continue; }
      const pairs = q.solution.map((j, pl) => a.order[pl] === j), k = pairs.filter(Boolean).length, all = k === pairs.length;
      const gain = round10((k / pairs.length) * (500 + 500 * speed(a))) + streakBonus(p, all);
      p.score += gain;
      state.results[p.id] = { gain, correct: all, answered: true, pairs, right: k };
    }
  } else if (q.kind === 'tf') {
    for (const p of list) {
      const a = state.answers[p.id];
      if (!a) { streakBonus(p, false); state.results[p.id] = { gain: 0, correct: false, answered: false, pairs: q.truths.map(() => false) }; continue; }
      const pairs = q.truths.map((t, i) => a.marks[i] === t), k = pairs.filter(Boolean).length, all = k === pairs.length;
      const gain = round10((k / pairs.length) * (500 + 500 * speed(a))) + streakBonus(p, all);
      p.score += gain;
      state.results[p.id] = { gain, correct: all, answered: true, pairs, right: k };
    }
  } else {
    for (const p of list) {
      const a = state.answers[p.id];
      const ok = !!a && a.choice === q.correct;
      const gain = ok ? round10(500 + 500 * speed(a)) + streakBonus(p, true) : (streakBonus(p, false), 0);
      p.score += gain;
      state.results[p.id] = { gain, correct: ok, answered: !!a, choice: a ? a.choice : null };
    }
  }
}

// Risikofrage: falsch = so viele Punkte abziehen, wie es für richtig gegeben hätte (gleiche Antwortzeit, ohne Serienbonus);
// nicht geantwortet = nichts passiert (auch die Serie bleibt stehen)
function applyRisk(streaks) {
  const q = currentQuestion(), level = (state.scoring || settings.scoring) === 'level';
  for (const p of players.values()) {
    const a = state.answers[p.id], r = state.results[p.id];
    if (!r) continue;
    r.risk = true;
    if (!a) { p.streak = streaks.get(p.id) || 0; if ((state.skipped || {})[p.id]) r.skipped = true; continue; }
    if (r.correct) continue;
    const speed = Math.max(0, state.answerEnds - a.at) / zeitMs(q);
    const loss = level ? (q.level || 1) : round10(500 + 500 * speed);
    p.score -= loss; r.gain = -loss;
  }
}

// „Wer kommt am nächsten ran?“: Prüffunktion für „ist am nächsten dran“. Gleich nah ist, wer höchstens 3 % (mindestens 1 km)
// weiter weg ist als der Beste – zwei Pins liegen sonst praktisch nie exakt gleich weit weg.
const NAECHSTER_GLEICH = 0.03;
function pinNaechste(list, q) {
  const ds = list.map(p => state.answers[p.id]).filter(Boolean).map(a => kmBetween(a.pos, q.target));
  if (!ds.length) return () => false;
  const best = Math.min(...ds), grenze = Math.max(best * (1 + NAECHSTER_GLEICH), best + 1);
  return d => d <= grenze;
}

// Alternative Wertung: richtige Antwort = so viele Punkte wie die Schwierigkeit (1–3).
// Zuordnung: jedes richtige Paar 1 Punkt. Schätzfrage: wer am nächsten dran ist (bei Toleranz nur innerhalb).
function scoreByLevel(q) {
  const list = [...players.values()], lv = q.level || 1;
  if (q.kind === 'estimate') {
    const tol = q.tolerance, inRange = d => tol === null || d <= tol;
    const diffs = list.map(p => state.answers[p.id]).filter(Boolean).map(a => abstand(a.value, q.value)).filter(inRange);
    const best = diffs.length ? Math.min(...diffs) : null;
    for (const p of list) {
      const a = state.answers[p.id];
      if (!a) { state.results[p.id] = { gain: 0, correct: false, answered: false }; continue; }
      const diff = abstand(a.value, q.value), closest = best !== null && diff === best;
      const gain = closest ? lv : 0;
      p.score += gain;
      state.results[p.id] = { gain, correct: closest, exact: diff === 0, answered: true, value: a.value, outOfRange: !inRange(diff) };
    }
  } else if (q.kind === 'pin' && q.naechster) {
    // Wer kommt am nächsten ran?: nur der Nächste bekommt die Punkte der Schwierigkeit (Gleichstand: alle Gleichnahen)
    const near = pinNaechste(list, q);
    for (const p of list) {
      const a = state.answers[p.id];
      if (!a) { state.results[p.id] = { gain: 0, correct: false, answered: false }; continue; }
      const d = kmBetween(a.pos, q.target), closest = near(d), gain = closest ? lv : 0;
      p.score += gain;
      state.results[p.id] = { gain, correct: closest, answered: true, km: Math.round(d * 10) / 10, outOfRange: d > q.range };
    }
  } else if (q.kind === 'pin') {
    // Im Radius = richtig = Punkte der Schwierigkeit
    for (const p of list) {
      const a = state.answers[p.id];
      if (!a) { state.results[p.id] = { gain: 0, correct: false, answered: false }; continue; }
      const d = kmBetween(a.pos, q.target), inside = d <= q.radius, gain = inside ? lv : 0;
      p.score += gain;
      state.results[p.id] = { gain, correct: inside, answered: true, km: Math.round(d * 10) / 10, outOfRange: d > q.range };
    }
  } else if (q.kind === 'land') {
    for (const p of list) {
      const a = state.answers[p.id], ok = !!a && a.region === q.region, gain = ok ? lv : 0;
      p.score += gain;
      state.results[p.id] = { gain, correct: ok, answered: !!a, region: a ? a.region : null };
    }
  } else if (q.kind === 'match') {
    for (const p of list) {
      const a = state.answers[p.id];
      if (!a) { state.results[p.id] = { gain: 0, correct: false, answered: false, pairs: q.left.map(() => false) }; continue; }
      const pairs = q.solution.map((r, i) => a.order[i] === r), k = pairs.filter(Boolean).length;
      p.score += k;
      state.results[p.id] = { gain: k, correct: k === pairs.length, answered: true, pairs, right: k };
    }
  } else if (q.kind === 'wer') {
    // Wer oder was bin ich?: früh richtig 3, in der Mitte 2, beim letzten Hinweis 1 Punkt
    for (const p of list) {
      const a = state.answers[p.id];
      if (!a) { state.results[p.id] = { gain: 0, correct: false, answered: false }; continue; }
      const ok = q.pool[a.wahl] === q.loesung, gain = ok ? werPunkte(q, a.hinweis, true) : 0;
      p.score += gain;
      state.results[p.id] = { gain, correct: ok, answered: true, hinweis: a.hinweis, wahl: q.pool[a.wahl] };
    }
  } else if (q.kind === 'order') {
    // Reihenfolge: jeder Begriff auf dem richtigen Platz 1 Punkt
    for (const p of list) {
      const a = state.answers[p.id];
      if (!a) { state.results[p.id] = { gain: 0, correct: false, answered: false, pairs: q.items.map(() => false) }; continue; }
      const pairs = q.solution.map((j, pl) => a.order[pl] === j), k = pairs.filter(Boolean).length;
      p.score += k;
      state.results[p.id] = { gain: k, correct: k === pairs.length, answered: true, pairs, right: k };
    }
  } else if (q.kind === 'tf') {
    // Richtig oder falsch: jede richtig eingeschätzte Aussage 1 Punkt
    for (const p of list) {
      const a = state.answers[p.id];
      if (!a) { state.results[p.id] = { gain: 0, correct: false, answered: false, pairs: q.truths.map(() => false) }; continue; }
      const pairs = q.truths.map((t, i) => a.marks[i] === t), k = pairs.filter(Boolean).length;
      p.score += k;
      state.results[p.id] = { gain: k, correct: k === pairs.length, answered: true, pairs, right: k };
    }
  } else {
    for (const p of list) {
      const a = state.answers[p.id], ok = !!a && a.choice === q.correct, gain = ok ? lv : 0;
      p.score += gain;
      state.results[p.id] = { gain, correct: ok, answered: !!a, choice: a ? a.choice : null };
    }
  }
}

function reveal() {
  const risky = isRisk(currentQuestion()), streaks = risky ? new Map([...players.values()].map(p => [p.id, p.streak])) : null;
  scoreQuestion();
  if (risky) applyRisk(streaks);
  recordStats();
  if (state.special) {
    const m = settings.special.mult;
    for (const [id, r] of Object.entries(state.results)) {
      const p = players.get(id);
      if (p && r.gain) { p.score += r.gain * (m - 1); r.gain *= m; }
      r.mult = m;
    }
  }
  rueckblickNotieren();
  laufendMerken('danach');
  const q = currentQuestion();
  if (stepCount(q)) {
    state.step = 0;
    const stepOn = () => {
      state.step++;
      if (state.step >= stepCount(q)) setPhase('reveal', state.pub ? 0 : REVEAL_MS + 1500 + (q.info ? INFO_MS : 0), afterReveal);   // + Zeit für Kasten-Ausblenden und Avatare
      else if (q.kind === 'liste') {   // Top-Liste: Antwort für Antwort; vor dem Fehler (und vor dem Rest des Bretts) eine Atempause
        const naechste = state.liste.order[state.step];
        setPhase('reveal', !naechste || !naechste.ok ? LISTE_STEP_MS * 2 : LISTE_STEP_MS, stepOn);
      }
      else setPhase('reveal', q.kind === 'order' ? ORDER_STEP_MS : MATCH_STEP_MS, stepOn);
    };
    setPhase('reveal', q.kind === 'liste' ? 2500 : 1200, stepOn);
  } else setPhase('reveal', state.pub ? 0 : (q.kind === 'estimate' ? ESTIMATE_REVEAL_MS : q.kind === 'pin' || q.kind === 'land' ? MAP_REVEAL_MS : REVEAL_MS) + (q.info ? INFO_MS : 0), state.pub ? null : afterReveal);
}

function afterReveal() {
  const last = state.idx >= state.questions.length - 1;
  // nach dem Stechen direkt zur Siegerehrung (oder noch einmal stechen, falls niemand geantwortet hat)
  if (currentQuestion().tiebreak) { if (!startTiebreak()) setPhase('end'); return; }
  const next = state.questions[state.idx + 1];
  const blockEnd = next && next.block !== currentQuestion().block;
  if (last || blockEnd || (SCORES_EVERY && (state.idx + 1) % SCORES_EVERY === 0)) showScores();
  else nextQuestion();
}

function isBlockEnd() {
  const next = state.questions[state.idx + 1];
  return !!next && next.block !== currentQuestion().block;
}

function afterScores() {
  // Spielende: erst die Rangliste, dann bei Gleichstand auf Platz 1 das Stechen, danach das Podest
  if (state.idx >= state.questions.length - 1) { if (state.tech || !startTiebreak()) setPhase('end'); }
  else if (isBlockEnd() && settings.pause.on && !state.tech) startBlockPause();
  else nextQuestion();
}

function showScores() { setPhase('scores', SCORES_MS, afterScores); }

// Pause zwischen zwei Blöcken (Bier holen, Klo …). 0 Minuten = bis der Host weiter drückt
// Nach Ablauf bleibt 0:00 noch kurz stehen (Schlussschlag der Musik), erst dann geht es weiter
const PAUSE_GRACE_MS = 1500;
function startBlockPause() {
  laufendMerken('pause');
  const ms = settings.pause.minutes * 60000;
  setPhase('pause', ms ? ms + PAUSE_GRACE_MS : 0, afterPause);
}
function afterPause() { showIdent(nextQuestion); }   // nach der Pause holt der Opener alle zurück an den Fernseher

// Spiel jederzeit anhalten: Timer einfrieren und später an derselben Stelle weitermachen
function freeze() {
  if (state.frozen || ['lobby', 'end', 'wieder'].includes(state.phase)) return;
  const remaining = state.phaseEnds ? Math.max(0, state.phaseEnds - Date.now()) : 0;
  clearTimer();
  state.frozen = { remaining, hadTimer: !!state.phaseEnds };
  clearTimeout(hueDimTimer); clearTimeout(spotifyFinaleTimer);
  broadcast();
  hueUpdate();
}
function unfreeze() {
  const f = state.frozen;
  if (!f) return;
  if (state.phase === 'question') {   // Schnelligkeit fair weiterrechnen: auch die schon gegebenen Antworten um die Pause verschieben
    const ende = Date.now() + f.remaining, pause = ende - state.answerEnds;
    state.answerEnds = ende; state.startedAt += pause;
    for (const a of Object.values(state.answers)) a.at += pause;
    wegPruefen();   // ging in der Pause jemand weg, auf den alle gewartet haben?
  }
  if (state.phase === 'media' && currentQuestion().spotify && !state.nachspiel) { state.frozen = null; return playSpotifySnippet(currentQuestion()); }   // Song von vorn
  if (f.hadTimer && f.remaining <= 0 && state.next) { state.frozen = null; return state.next(); }
  setPhase(state.phase, f.hadTimer ? f.remaining : 0, state.next, state.phaseMs);
}

function advance() {
  // "Weiter"-Knopf (👑 am Handy oder Leertaste am TV): überspringt Wartezeiten
  const q = currentQuestion();
  state.frozen = null;
  switch (state.phase) {
    case 'lobby': if (connectedCount() >= minPlayers() && allReady()) startGame(); break;   // erst, wenn alle „bereit“ getippt haben
    case 'wieder': wiederWeiter(); break;
    case 'opening': nextQuestion(); break;
    case 'tiebreak': nextQuestion(); break;
    case 'block': beginQuestion(); break;
    case 'risk': beginQuestion(); break;
    case 'intro': afterIntro(); break;
    case 'media': mediaFertig(); break;
    case 'preview': startAnswering(); break;
    case 'question': endAnswering(); break;
    case 'locked': weiterSicher(endAnswering); break;   // Pub-Quiz: Host löst auf
    case 'special': showAnswers(); break;
    case 'votes': revealMitNachspiel(); break;
    case 'reveal':
      if (stepCount(q) && state.step < stepCount(q)) { state.step = stepCount(q); setPhase('reveal', state.pub ? 0 : REVEAL_MS + (q.info ? INFO_MS : 0), state.pub ? null : afterReveal); }
      else afterReveal();
      break;
    case 'scores': afterScores(); break;
    case 'pause':
      // Pub-Quiz: Pause von Hand beendet, aber noch nicht in der letzten Minute (oder ohne Zeitlimit) – erst noch
      // 10 s „Handys weg – gleich geht's weiter“ (der Hinweis wird rot, die Handys vibrieren), dann der Opener
      if (handysWeg() && !state.frozen && (!state.phaseEnds || state.phaseEnds - Date.now() > HANDYS_ROT_MS + PAUSE_GRACE_MS + 500)) {
        setPhase('pause', HANDYS_ROT_MS + PAUSE_GRACE_MS, afterPause);
      } else afterPause();
      break;
    case 'handys': state.handysNext ? state.handysNext() : nextQuestion(); break;
    case 'ident': state.identNext ? state.identNext() : nextQuestion(); break;
    case 'end':
      for (const p of players.values()) { p.score = 0; p.streak = 0; }
      state = newGameState();
      setPhase('lobby');
      // Wer im Spiel nach Hause gegangen ist: noch kurz Zeit zum Wiederkommen, dann wird der Platz frei
      for (const p of players.values()) if (!p.connected && p.wegSeit) wegAufraeumen(Math.max(Math.min(60000, LOBBY_AWAY_MS), LOBBY_AWAY_MS - (Date.now() - p.wegSeit)));
      break;
  }
}

// Lobby: nach „ms“ alle entfernen, die seit mindestens LOBBY_AWAY_MS weg sind (sonst spielen sie jede Runde als „weg“ mit)
function wegAufraeumen(ms) {
  setTimeout(() => {
    if (state.phase !== 'lobby') return;
    const lange = [...players.values()].filter(p => !p.connected && p.wegSeit && Date.now() - p.wegSeit >= LOBBY_AWAY_MS - 100);
    lange.forEach(p => players.delete(p.id));
    if (lange.length) broadcast();
  }, ms);
}
function connectedCount() { return [...players.values()].filter(p => p.connected && isPlayer(p)).length; }
// Lobby: Jeder tippt „Ich bin bereit!“. Gestartet wird erst, wenn alle verbundenen Spieler bereit sind
// (wer nicht reagiert, kann der 👑 entfernen). Nach jedem Spielstart ist wieder niemand bereit.
const notReady = () => [...players.values()].filter(p => p.connected && isPlayer(p) && !p.ready);
const allReady = () => !notReady().length;
const minPlayers = () => pubActive() ? 1 : MIN_PLAYERS;

// Ein Handy ist oft nur einen Moment weg (Seite neu geladen, Bildschirm aus) – so lange wird noch auf die Antwort gewartet
const WEG_FRIST_MS = 5000;
const nochDa = p => p.connected || (p.wegSeit && Date.now() - p.wegSeit < WEG_FRIST_MS);
// Nach der Frist nachsehen: Haben alle geantwortet, die noch da sind? Dann muss niemand auf das Ende der Zeit warten.
function wegPruefen() {
  const spiel = state, idx = state.idx;
  setTimeout(() => { if (state === spiel && state.idx === idx && state.phase === 'question' && allAnswered()) endAnswering(); }, WEG_FRIST_MS + 50);
}
function allAnswered() {
  if (state.frozen) return false;   // angehalten: nichts läuft von selbst weiter
  const q = currentQuestion();
  const active = [...players.values()].filter(p => nochDa(p) && isPlayer(p) && mayAnswer(q, p));
  return active.length > 0 && active.every(p => state.answers[p.id] || (state.skipped || {})[p.id]);
}

// =====================================================================
// Ansichten für TV und Handy
// =====================================================================
// Plätze mit Gleichstand: gleiche Punkte = gleicher Platz, danach geht es mit der Position weiter (1, 1, 3)
function ranking() {
  const list = [...players.values()].filter(isPlayer)
    .sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt)
    .map(p => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar, score: p.score, connected: p.connected, joined: p.joinedAt,
      answered: !!(state.answers[p.id] || (state.skipped || {})[p.id]), result: state.results[p.id] || null, ready: !!p.ready }));
  list.forEach((p, i) => { p.place = i && p.score === list[i - 1].score ? list[i - 1].place : i + 1; });
  return list;
}

function rankOf(id) { const p = ranking().find(x => x.id === id); return p ? p.place : 0; }

// ---------- Stechen: Gleichstand auf Platz 1 am Spielende ----------
function topTied() {
  const top = ranking().filter(p => p.place === 1);
  return top.length > 1 ? top.map(p => p.id) : null;
}
// Schätzfrage aus allen geladenen Paketen: möglichst die schwierigste, die in diesem Spiel noch nicht dran war
function pickTiebreakQuestion() {
  const used = new Set(state.questions.map(q => q.uid));
  const all = packs.flatMap(p => p.questions).filter(q => q.kind === 'estimate' && !q.video && !q.audio && !q.spotify && !q.flash && !used.has(q.uid));
  for (const lv of [3, 2, 1]) {
    const c = fresher(all.filter(q => (q.level || 1) === lv));
    if (c.length) return c[Math.floor(Math.random() * c.length)];
  }
  return null;
}
function startTiebreak() {
  const ids = topTied();
  const round = ((state.tiebreak && state.tiebreak.round) || 0) + 1;
  if (!ids) return false;   // kein Gleichstand auf Platz 1
  const q = round <= TIEBREAK_MAX ? pickTiebreakQuestion() : null;
  if (!q) {
    // keine Schätzfrage mehr übrig (oder Sicherheitsnetz): das Los entscheidet – auf dem Podest gibt es nur einen Ersten
    const p = players.get(ids[Math.floor(Math.random() * ids.length)]);
    if (p) { p.score += 0.5; console.log('  Stechen: keine Schätzfrage mehr übrig – Los entscheidet für', p.name); }
    return false;
  }
  const prev = currentQuestion();
  state.questions.push({ ...prepareQuestion(q), label: null, block: prev.block, bi: prev.bi, blockCount: prev.blockCount, blockNames: prev.blockNames,
    blockQ: prev.blockQ, blockLen: prev.blockLen, tiebreak: true });
  state.tiebreak = { ids, round };
  setPhase('tiebreak', TIEBREAK_MS, nextQuestion);
  return true;
}
const inTiebreak = q => !!(q && q.tiebreak && state.tiebreak);
const mayAnswer = (q, p) => !inTiebreak(q) || state.tiebreak.ids.includes(p.id);
// Wertung des Stechens: wer am nächsten dran ist, bekommt einen halben Punkt – das reicht zum Entscheiden.
// Gleich nah dran? Dann gewinnt, wer schneller geantwortet hat. Hat niemand geantwortet, wird erneut gestochen.
function scoreTiebreak(q) {
  const ids = state.tiebreak.ids;
  const answered = ids.filter(id => state.answers[id])
    .map(id => ({ id, diff: abstand(state.answers[id].value, q.value), at: state.answers[id].at }))
    .sort((a, b) => a.diff - b.diff || a.at - b.at);
  const best = answered.length ? answered[0].diff : null, winner = answered.length ? answered[0].id : null;
  for (const id of ids) {
    const p = players.get(id), a = state.answers[id];
    if (!p) continue;
    if (!a) { state.results[id] = { gain: 0, correct: false, answered: false }; continue; }
    const diff = abstand(a.value, q.value), win = winner === id;
    if (win) p.score += 0.5;
    state.results[id] = { gain: win ? 0.5 : 0, correct: win, exact: diff === 0, answered: true, value: a.value, outOfRange: false };
  }
}

function baseView() {
  const q = currentQuestion(), sum = packSummary();   // einmal je Update (zählt alle Fragen der Blöcke)
  const ph = state.phase;
  const v = {
    phase: ph, vip: vipId(), minPlayers: minPlayers(), maxPlayers: MAX_PLAYERS, allReady: allReady(),
    pin: { set: pinSet(), protectTech: hostCfg.protectTech, protectGame: hostCfg.protectGame, resetting: !!(pinReset && pinReset.until > Date.now()) },
    taken: [...players.values()].map(p => p.avatar),   // vergebene Emojis (auch das des Gamemasters)
    pub: pubActive() ? { host: (() => { const h = players.get(hostId()); return h ? { id: h.id, name: h.name, avatar: h.avatar, color: h.color, connected: h.connected } : null; })() } : null,
    players: ranking(), qNum: state.idx + 1, qTotal: state.questions.length,
    remainingMs: state.frozen ? state.frozen.remaining : state.phaseEnds ? Math.max(0, state.phaseEnds - Date.now()) : 0, phaseMs: state.phaseMs,
    frozen: !!state.frozen, system: systemMsg,
    speicherKnapp: ph === 'lobby' && speicher.stufe() === 'rot' ? (speicher.info() || {}).frei : null,   // 💾 unter 500 MB frei: Hinweis am Fernseher
    opening: state.phase === 'opening' ? state.opening : null,
    wieder: ph === 'wieder' ? { punkt: state.wieder.punkt, frage: Math.min(state.idx + 2, state.questions.length), letzte: state.idx + 1 >= state.questions.length } : null,   // Spiel nach Neustart fortsetzen
    fehlt: ph === 'lobby' ? [] : [...players.values()].filter(p => p.wieder && !p.connected).map(p => ({ name: p.name, avatar: p.avatar, host: !!state.pub && p.id === state.hostId })),   // noch nicht zurück: zum Antippen beim Beitreten
    handysWeg: handysWeg(),   // Pub-Quiz: in der letzten Pausenminute „Handys weg“ (Fernseher rot, Handys vibrieren)
    version: VERSION, packs: sum, avatars: AVATARS,
    block: q ? { num: q.block + 1, total: q.blockCount, names: blockKategorien(q.block) || q.blockNames, q: q.blockQ, len: q.blockLen } : null,
    nextBlock: (() => { const n = state.questions[state.idx + 1]; return n && q && n.block !== q.block ? { num: n.block + 1, total: n.blockCount, names: blockKategorien(n.block) || n.blockNames } : null; })(),
    special: state.special && ['special', 'votes', 'reveal'].includes(ph) ? { mult: settings.special.mult } : null,
    risk: isRisk(q) && ['risk', 'intro', 'media', 'preview', 'question', 'locked', 'votes', 'reveal'].includes(ph),   // Risikofrage (vor der Frage angekündigt)
    // Stechen um Platz 1: wer darf antworten (nur in der Ansage und während der Stechen-Frage)
    tiebreak: state.tiebreak && (ph === 'tiebreak' || (q && q.tiebreak)) ? { ids: state.tiebreak.ids, round: state.tiebreak.round } : null,
    awards: ph === 'end' ? computeAwards() : null,   // Sonderpreise bei der Siegerehrung
    rueckblick: rueckblickView(),   // 📊 Rückblick nach der Siegerehrung (Folie 0 = Siegerehrung)
    bestenliste: ['lobby', 'end'].includes(ph) ? bestenliste.info(pubActive()) : null,   // 🏆 Ewige Bestenliste (Lobby, Siegerehrung)
    anleitung: anleitungView(sum),
    menue: menueView(), stand: spielstaende.name(),   // Hauptmenü (liegt über der Lobby), Name des geladenen Spielstands
    wrapped: wrappedView(),   // 🎁 Wrapped am Ende des Abends (Fernseher: „Die Typen des Abends“)
    abend: ['lobby', 'end'].includes(ph) && abendAktuell() ? { runden: abendDaten.abend.runden, pub: abendDaten.abend.pub, alt: abendAlt() } : null,   // gesammelte Runden (für „🎁 Abend beenden“)
  };
  if (q && ['risk', 'intro', 'media', 'preview', 'question', 'locked', 'special', 'votes', 'reveal'].includes(ph)) {
    const vq = v.question = { kind: q.kind, label: labelFuer(q), icon: q.icon || null, category: q.category, tiebreak: !!q.tiebreak }; // Schwierigkeit wird im Spiel nicht verraten …
    // … außer bei Punkten nach Schwierigkeit: dann steht oben, was die Frage bringt (Zuordnen: 1 Punkt je Paar)
    if ((state.scoring || settings.scoring) === 'level') { vq.points = q.kind === 'wer' ? 3 : stepCount(q) ? 1 : (q.level || 1); vq.perPair = q.kind === 'match'; vq.perItem = q.kind === 'tf'; vq.perPlace = q.kind === 'order'; }
    if (ph === 'media' && q.spotify && state.snip) vq.snip = { k: state.snip.k, sinceMs: Date.now() - state.snip.at };
    if (ph === 'media') { vq.videoEnde = q.videoEnde || 0; vq.nachspiel = !!state.nachspiel; vq.video = q.video || null; vq.videoCredit = q.videoCredit || null; vq.audio = q.audio || null; vq.spotify = !!q.spotify; vq.audioOpts = q.audioOpts || null; vq.audioCredit = q.audioCredit || null; vq.flash = q.flash ? q.image : null; vq.credit = q.flash ? q.credit || null : null; }
    if (q.brand) vq.brand = q.brand;
    if (ph !== 'intro' && ph !== 'media' && q.kind === 'match') vq.left = q.left;
    if (['question', 'locked', 'special', 'votes', 'reveal'].includes(ph)) {
      vq.text = q.text; vq.image = q.flash ? null : q.image;   // Merkbild: in der Frage kein Bild mehr
      if (vq.image && q.crop) { vq.ausschnitt = q.crop; vq.aufdecken = aufdeckenAktiv(q); if (q.reveal && !vq.aufdecken) vq.aufloesungZoom = AUFLOESUNG_ZOOM_S; }
      if (q.credit && (vq.image || ph === 'reveal')) vq.credit = q.credit;
      if (q.kind === 'choice') vq.answers = q.answerImages && ph !== 'reveal' ? q.answers.map(() => '') : q.answers;   // mit Antwortbildern: Namen erst bei der Auflösung
      if (q.answerImages) { vq.answerImages = q.answerImages; vq.answerCredits = q.answerCredits || null; }
      if (q.kind === 'match') vq.right = q.right;
      if (q.kind === 'tf') vq.statements = q.statements;
      if (q.kind === 'order') { vq.items = q.items; vq.top = q.top; vq.bottom = q.bottom; }
      if (q.kind === 'wer') {
        const k = werHinweis(q);
        vq.hints = q.hints.slice(0, k + 1); vq.hintCount = q.hints.length; vq.hinweis = k; vq.pool = q.pool;
        vq.werLevel = wertung() === 'level'; vq.werte = q.hints.map((_, i) => werPunkte(q, i, vq.werLevel));
        // wer bei welchem Hinweis eingeloggt hat (ohne die Antwort)
        vq.eingeloggt = Object.fromEntries(Object.entries(state.answers).filter(([, a]) => a.hinweis !== undefined).map(([id, a]) => [id, a.hinweis]));
      }
      if (q.kind === 'estimate') { vq.unit = q.unit; vq.year = q.year; vq.tolerance = q.tolerance; vq.show = q.show; }
      if (q.kind === 'pin' || q.kind === 'land') vq.map = q.map;
      if (q.kind === 'pin') { vq.range = q.range; vq.radius = q.radius; vq.naechster = !!q.naechster; }
      if (q.kind === 'liste') {
        vq.top = q.top;
        // Gebote: während des Tippens nur, wer abgegeben hat (die Zahl bleibt geheim), ab „votes“ die Anzahl – nie die Einträge
        const offen = ['votes', 'reveal'].includes(state.phase);
        vq.gebote = Object.fromEntries([...players.values()].filter(isPlayer).map(p => {
          const a = state.answers[p.id], e = state.entwuerfe[p.id];
          return [p.id, { n: offen ? (a ? a.liste.length : e ? e.length : 0) : null, fertig: !!a, tippt: !a && !!(e && e.length) }];
        }));
        // Wer den Zuschlag bekommt (höchstes Gebot, bei Gleichstand wer zuerst abgegeben hat) – damit der Fernseher ihn zuletzt zeigt
        if (offen) {
          const reihe = Object.entries(state.answers).filter(([id, a]) => a.liste && a.liste.length && vq.gebote[id])
            .sort((x, y) => y[1].liste.length - x[1].liste.length || x[1].at - y[1].at);
          reihe.forEach(([id], i) => { vq.gebote[id].rang = i + 1; });
          if (reihe.length) {
            const [sid, sa] = reihe[0];
            vq.gebote[sid].zuschlag = true;
            vq.gebote[sid].gleichstand = reihe.slice(1).some(([, a]) => a.liste.length === sa.liste.length);
          }
        }
      }
    }
    if (ph === 'votes' || ph === 'reveal') {
      const byTime = Object.entries(state.answers).sort((a, b) => a[1].at - b[1].at);
      if (q.kind === 'choice') {
        vq.voters = q.answers.map((_, i) => byTime.filter(([, a]) => a.choice === i).map(([id]) => id));
        vq.counts = vq.voters.map(l => l.length);
      }
      if (q.kind === 'estimate')
        vq.guesses = byTime.map(([id, a]) => ({ id, value: a.value })).sort((a, b) => a.value - b.value);
      if (q.kind === 'pin') vq.pins = byTime.map(([id, a]) => ({ id, pos: a.pos }));
      if (q.kind === 'land') vq.picks = byTime.map(([id, a]) => ({ id, region: a.region, n: KARTEN[q.map].regions.get(a.region).n }));
      // Kartenausschnitt schon beim Zeigen der Tipps inkl. Lösung, damit er bei der Auflösung nicht noch einmal springt
      // (die Antworten sind da schon gesperrt; der Fernseher zeigt die Lösung erst bei „reveal“)
      if (q.kind === 'pin') vq.rahmen = { pos: q.target, radius: q.radius };
      if (q.kind === 'land') vq.rahmen = { region: q.region };
    }
    if (ph === 'reveal') {
      if (q.kind === 'choice') vq.correct = q.correct;
      if (q.kind === 'estimate') vq.value = q.value;
      if (q.kind === 'pin') { vq.target = q.target; vq.name = q.name; }
      if (q.kind === 'land') { vq.region = q.region; vq.name = q.name; }
      if (q.kind === 'match') { vq.solution = q.solution.slice(0, state.step); vq.step = state.step; }
      if (q.kind === 'tf') { vq.truths = q.truths.slice(0, state.step); vq.step = state.step; }
      if (q.kind === 'order') { vq.solution = q.solution.slice(0, state.step); vq.values = q.values.slice(0, state.step); vq.step = state.step; }
      if (q.kind === 'wer') { vq.hints = q.hints; vq.loesung = q.loesung; }
      if (q.kind === 'liste' && state.liste) {
        const L = state.liste, fertig = state.step >= stepCount(q);
        vq.step = state.step;
        vq.liste = { id: L.id, gebot: L.gebot, ok: L.ok, step: state.step, fertig, ...(fertig ? { falsch: L.falsch } : {}),
          auf: L.order.slice(0, state.step),
          // am Ende das ganze Brett (Platz 1 bis top)
          brett: fertig ? q.items.filter(it => it.rank && it.rank <= q.top).map(it => it.n) : null };
      }
      // erst, wenn alles aufgedeckt ist; im Pub-Quiz nur beim Gamemaster (hostSolution), der es vorliest
      if (q.info && !state.pub && (!stepCount(q) || state.step >= stepCount(q))) vq.info = q.info;
    }
  }
  return v;
}

// Fragen melden: bei der Auflösung (und der Rangliste direkt danach) für die gerade gespielte Frage
const meldbar = () => ['reveal', 'scores'].includes(state.phase) && !!currentQuestion() && !!currentQuestion().uid;

// Top-Liste: die eigenen Einträge (Namen + Position in den Vorschlägen), damit das Handy nach einem Neuladen weitermachen kann
function meineListe(id) {
  const q = currentQuestion();
  if (!q || q.kind !== 'liste' || !['question', 'locked', 'votes', 'reveal'].includes(state.phase)) return null;
  const a = state.answers[id], items = a ? a.liste : (state.entwuerfe || {})[id] || [];
  const pos = new Map(listeVorschlaege(q).map((it, k) => [it, k]));
  const r = state.results[id];
  return { fertig: !!a, eintraege: items.map(i => ({ k: pos.get(i), n: q.items[i].n,
    // eigene Treffer erst bei der Auflösung, wenn alles aufgedeckt ist
    ...(state.phase === 'reveal' && state.step >= stepCount(q) ? { ok: !!q.items[i].rank && q.items[i].rank <= q.top, rank: q.items[i].rank } : {}) })) };
}

// 🖼️ Bilder der aktuellen und der nächsten Frage, damit der Fernseher sie lädt und entpackt, bevor sie gebraucht werden
// (am Pi dauert ein großes Bild sonst spürbar, gerade beim Aufdecken). Nur an den Fernseher – der Dateiname könnte etwas verraten.
function bilderZumVorladen() {
  if (['lobby', 'end'].includes(state.phase) || !state.questions.length) return [];
  return [state.questions[state.idx], state.questions[state.idx + 1]].filter(Boolean).flatMap(q => [q.image, ...(q.answerImages || [])]).filter(Boolean);
}
function viewFor(client, base) {
  if (client.role === 'tv') return { ...base, join: joinInfo(), vorladen: bilderZumVorladen(), pinReset: pinReset && pinReset.until > Date.now() ? { code: pinReset.code, until: pinReset.until } : null };
  const me = players.get(client.playerId), st = !me && base.menue && steuer.get(client.playerId);
  // Handy im Hauptmenü, noch ohne Namen: nur die Rechte
  if (st) return { ...base, kicked: false, me: { id: st.id, name: '', avatar: '', color: '#b9aee6', score: 0, steuer: true, isVip: vipId() === st.id, authed: !!st.authed, canLead: canLead(st.id), canTech: canTech(st.id), canMenue: canMenue(st.id) } };
  if (base.question && base.question.answerImages) {   // Antwortbilder nur an den Fernseher – Dateinamen könnten die Lösung verraten
    const { answerImages, answerCredits, ...rest } = base.question;
    base = { ...base, question: rest };
  }
  return { ...base, kicked: !me && kickedIds.has(client.playerId), me: me ? {
    id: me.id, name: me.name, color: me.color, avatar: me.avatar, score: me.score,
    rank: rankOf(me.id), isVip: vipId() === me.id, authed: !!me.authed, canLead: canLead(me.id), canTech: canTech(me.id), canMenue: canMenue(me.id),
    isHost: pubActive() && hostId() === me.id, hostQ: pubActive() && hostId() === me.id ? hostSolution() : null,
    answer: state.answers[me.id] || null,
    liste: meineListe(me.id),
    skipped: !!(state.skipped || {})[me.id],
    result: state.results[me.id] || null,
    gemeldet: meldbar() ? meldungen.mine(currentQuestion().uid, me.name) : null,
    meinAbend: state.phase === 'end' && state.rueckblick ? state.rueckblick.persoenlich[me.id] || null : null,   // 📊 „Dein Abend“
    meinWrapped: wrappedAktiv() ? wrapped.daten.spieler[nameKey(me.name)] || null : null,   // 🎁 eigene Karten (nur ans eigene Handy)
  } : null };
}

// ---------- Anleitung „So geht QuizAbend“ ----------
// Inhalt in anleitung.json (wird bei jedem Öffnen neu gelesen, also ohne Neustart änderbar). Der 👑 öffnet sie in der Lobby
// und blättert am Handy; alle können bei Folien mit "uebung" am Handy ausprobieren, der Fernseher zeigt die Tipps.
// Folien erscheinen nur, wenn das im Spiel vorkommt (nurWenn), und passend zur Wertung (wertung: speed | level).
const ANLEITUNG_FILE = path.join(__dirname, 'anleitung.json');
let anleitung = null;   // { folien, id (aktuelle Folie), tries: { folienId: { spielerId: Antwort } } }
function gameFeatures() {
  const f = new Set(), qs = settings.blocks.flatMap(blockPool);
  for (const q of qs) {
    f.add(q.kind === 'pin' && q.naechster ? 'naechster' : q.kind);
    if ((q.image && !q.flash) || q.answerImages) f.add('image');
    if (q.crop) f.add(q.reveal && settings.scoring !== 'level' ? 'aufdecken' : 'ausschnitt');   // nach Schwierigkeit kein Aufdecken während der Frage
    if (q.flash) f.add('flash');
    if (q.audio) f.add('audio');
    if (q.video) f.add('video');
    if (q.videoEnde) f.add('nachspiel');
    if (q.spotify) f.add('spotify');
  }
  if (settings.pub && settings.pub.on) f.add('pub');
  if (settings.special && settings.special.on) f.add('special');
  if (settings.risk && settings.risk.on) f.add('risk');
  if (!(settings.liste && settings.liste.on)) f.delete('liste');   // Top-Liste ausgeschaltet: keine Anleitungsfolie
  if (settings.pause && settings.pause.on && settings.blocks.length > 1) f.add('pause');
  return f;
}
function anleitungInfo(sum = packSummary()) {
  const h = players.get(pubActive() ? hostId() : vipId());
  const nb = sum.blocks.filter(b => b.plays).length || 1;
  return { zeit: QUESTION_TIME_MS / 1000 * (pubActive() ? PUB_ZEIT : 1), fragen: sum.questions, bloecke: nb, scoring: settings.scoring,
    spezial: settings.special && settings.special.on ? settings.special.mult : null,
    pause: settings.pause && settings.pause.on && nb > 1 ? settings.pause.minutes : null,
    radius: MAP_RADIUS_KM, host: h ? { name: h.name, avatar: h.avatar, color: h.color } : null, pub: !!(settings.pub && settings.pub.on) };
}
function anleitungFolien(info = anleitungInfo()) {
  const f = gameFeatures();
  const vals = { zeit: info.zeit, host: info.host ? info.host.name : 'Der Host', fragen: info.fragen, spezial: info.spezial || 2,
    bloecke: info.bloecke === 1 ? '1 Block' : info.bloecke + ' Blöcke', pause: info.pause,
    spezial_kurz: info.spezial ? ` · ⭐ Spezialfrage ×${info.spezial}` : '', pause_kurz: info.pause != null ? ` · 🍺 ${info.pause ? info.pause + ' Min. ' : ''}Pause` : '',
    hinweis_s: WER_HINWEIS_MS / 1000 * (pubActive() ? WER_PUB_ZEIT : 1), zeit_lang: MATCH_TIME_MS / 1000 * (pubActive() ? PUB_ZEIT : 1),
    radius_welt: MAP_RADIUS_KM.welt, radius_europa: MAP_RADIUS_KM.europa, radius_deutschland: MAP_RADIUS_KM.deutschland };
  const fill = t => String(t == null ? '' : t).replace(/\{(\w+)\}/g, (m, k) => vals[k] != null ? vals[k] : m);
  return anleitung.folien.filter(x => (!x.nurWenn || [].concat(x.nurWenn).some(k => f.has(k))) && (!x.wertung || x.wertung === settings.scoring))
    .map(x => ({ id: String(x.id), icon: x.icon || null, kicker: fill(x.kicker), titel: fill(x.titel), text: fill(x.text), punkte: (x.punkte || []).map(fill),
      tipp: x.tipp ? fill(x.tipp) : null, uebung: x.uebung && KARTEN_OK(x.uebung) ? { ...x.uebung, frage: fill(x.uebung.frage) } : null }));
}
const KARTEN_OK = u => !['pin', 'land'].includes(u.art) || !!KARTEN[u.karte || 'deutschland'];
function anleitungLesen() {
  try {
    const raw = JSON.parse(fs.readFileSync(ANLEITUNG_FILE, 'utf8'));
    if (!Array.isArray(raw.folien) || !raw.folien.length) throw new Error('keine Folien');
    return raw.folien.filter(x => x && x.id && x.titel);
  } catch (e) { console.log('  Anleitung nicht lesbar: ' + e.message); return null; }
}
function anleitungView(sum) {
  if (!anleitung || state.phase !== 'lobby') return null;
  const info = anleitungInfo(sum), list = anleitungFolien(info);
  if (!list.length) return null;
  let idx = list.findIndex(x => x.id === anleitung.id);
  if (idx < 0) idx = Math.min(anleitung.idx || 0, list.length - 1);
  anleitung.id = list[idx].id; anleitung.idx = idx;
  const s = list[idx], u = s.uebung;
  const tries = u ? Object.entries(anleitung.tries[s.id] || {}).filter(([id]) => players.has(id)).sort((a, b) => a[1].at - b[1].at).map(([id, a]) => {
    const t = { id };
    if (u.art === 'choice') t.choice = a.choice;
    if (u.art === 'estimate') t.value = a.value;
    if (u.art === 'pin') t.pos = a.pos;
    if (u.art === 'land') { t.region = a.region; t.n = KARTEN[u.karte || 'deutschland'].regions.get(a.region).n; }
    return t;
  }) : null;
  return { idx, total: list.length, slide: s, tries, info, list: list.map(x => ({ id: x.id, titel: x.titel })) };
}
function anleitungAction(body) {
  const a = body.action;
  if (state.phase !== 'lobby') return { ok: false, text: 'Die Anleitung geht nur vor dem Spiel.' };
  if (a === 'try') {
    const pl = players.get(body.id), v = anleitungView();
    const u = v && v.slide.uebung;
    if (!pl || !u) return { ok: false };
    let ans = null;
    if (u.art === 'choice' && [0, 1, 2, 3].includes(body.choice)) ans = { choice: body.choice };
    if (u.art === 'estimate' && Number.isFinite(Number(body.value)) && Math.abs(Number(body.value)) < 1e9 && body.value !== '') ans = { value: Number(body.value) };
    if (u.art === 'pin' && Array.isArray(body.pos) && body.pos.length === 2 && body.pos.every(Number.isFinite) && inMapField(u.karte || 'deutschland', body.pos)) ans = { pos: body.pos.map(n => Math.round(n * 1e4) / 1e4) };
    if (u.art === 'land' && KARTEN[u.karte || 'deutschland'].regions.has(body.region)) ans = { region: body.region };
    if (!ans) return { ok: false };
    (anleitung.tries[v.slide.id] = anleitung.tries[v.slide.id] || {})[pl.id] = { ...ans, at: Date.now() };   // Üben: ändern erlaubt
    return { ok: true };
  }
  if (body.role !== 'tv' && !canLead(body.id)) return { ok: false, status: 403 };
  if (a === 'start') {
    const folien = anleitungLesen();
    if (!folien) return { ok: false, text: 'anleitung.json fehlt oder ist kaputt – Details im Protokoll.' };
    anleitung = { folien, id: null, idx: 0, tries: {} };
    if (!anleitungView()) { anleitung = null; return { ok: false, text: 'Keine passenden Folien.' }; }
    return { ok: true };
  }
  if (!anleitung) return { ok: false };
  if (a === 'stop') { anleitung = null; return { ok: true }; }
  const v = anleitungView(); if (!v) return { ok: false };
  let to = v.idx;
  if (a === 'next') to++;
  else if (a === 'prev') to--;
  else if (a === 'goto') to = Math.round(Number(body.idx));
  if (!(to >= 0 && to < v.total)) return a === 'next' && to === v.total ? (anleitung = null, { ok: true, done: true }) : { ok: false };
  anleitung.idx = to; anleitung.id = v.list[to].id;
  return { ok: true };
}

// Pub-Quiz: Der Host sieht am Handy die Frage samt Lösung (zum Moderieren)
function hostSolution() {
  const q = currentQuestion();
  if (!q || !['risk', 'intro', 'media', 'preview', 'question', 'locked', 'special', 'votes', 'reveal'].includes(state.phase)) return null;
  const out = { kind: q.kind, text: q.text, category: q.category, label: labelFuer(q), icon: q.icon || null, special: state.pubSpecial === q.uid, risk: isRisk(q) };
  if (q.brand) out.brand = q.brand;
  if (q.kind === 'choice') { out.answers = q.answers; out.correct = q.correct; }
  if (q.kind === 'estimate') { out.value = q.value; out.unit = q.unit; out.year = q.year; out.tolerance = q.tolerance; }
  if (q.kind === 'pin') { out.solution = (q.name || 'Ort') + ` (${q.target[0].toFixed(2)}, ${q.target[1].toFixed(2)}) – ` + (q.naechster ? 'wer am nächsten dran ist, gewinnt' : `richtig bis ${q.radius} km`); }
  if (q.kind === 'land') out.solution = q.name;
  if (q.kind === 'match') out.pairs = q.left.map((l, i) => [l, q.right[q.solution[i]]]);
  if (q.kind === 'tf') out.items = q.statements.map((t, i) => [t, q.truths[i]]);
  if (q.kind === 'order') { out.order = q.order.map((t, i) => [t, q.values[i]]); out.top = q.top; out.bottom = q.bottom; }
  if (q.kind === 'wer') { out.loesung = q.loesung; out.hints = q.hints; }
  if (q.kind === 'liste') out.liste = q.items.filter(it => it.rank && it.rank <= q.top).map(it => it.n);
  const next = state.questions[state.idx + 1];
  out.isLast = !next; out.blockEnd = !!next && next.block !== q.block;
  if (q.info) out.info = q.info;   // Gamemaster kann es vorlesen
  // Was hat wer geantwortet? Ab „Antworten zu“ – zum Moderieren („Ben, mutig mit Australien!“)
  // Antwortzeit je Team (Sekunden seit Fragebeginn) – schon während der Frage
  out.zeiten = {};
  for (const p of players.values()) { const a = state.answers[p.id]; if (a && a.at && state.startedAt) out.zeiten[p.id] = Math.max(0, Math.round((a.at - state.startedAt) / 100) / 10); }
  out.lampen = Object.values(teamLampenIds());   // Teams mit eigener Hue-Lampe
  out.extras = extrasInfo();
  if (['locked', 'votes', 'reveal'].includes(state.phase)) out.antworten = [...players.values()].filter(isPlayer).map(p => {
    const a = state.answers[p.id], r = state.results[p.id] || null;
    const [text, zusatz] = antwortText(q, a, r, !!(state.skipped || {})[p.id]);
    return { id: p.id, gain: r ? r.gain || 0 : null, name: p.name, avatar: p.avatar, color: p.color, text, zusatz,
      stand: !a ? 'none' : !r ? (q.kind === 'choice' ? (a.choice === q.correct ? 'ok' : 'bad') : 'open') : r.correct ? 'ok' : r.gain > 0 ? 'mid' : 'bad' };
  });
  // Vorschau auf die nächste Frage, damit die Überleitung vorbereitet werden kann
  if (next) out.naechste = { category: next.category, text: next.text, label: next.label || null, icon: next.icon || null,
    risk: isRisk(next), special: !!state.pubSpecial && state.pubSpecial === next.uid, neuerBlock: next.block !== q.block };
  return out;
}

// Antwort eines Spielers als kurzer Text für den Gamemaster: [Antwort, Zusatz]
function antwortText(q, a, r, skipped) {
  if (!a) return [skipped ? '🙈 ausgesetzt' : 'keine Antwort', ''];
  const zahl = v => Number(v).toLocaleString('de-DE', { maximumFractionDigits: 2 });
  if (q.kind === 'choice') return ['ABCD'[a.choice] + ' · ' + q.answers[a.choice], ''];
  if (q.kind === 'estimate') return [(q.year ? String(a.value) : zahl(a.value)) + (q.unit ? ' ' + q.unit : ''),
    !r ? '' : r.exact ? 'exakt!' : `${q.year ? Math.abs(a.value - q.value) : zahl(Math.abs(a.value - q.value))} daneben`];
  if (q.kind === 'pin') return r ? [`${zahl(r.km)} km daneben`, ''] : ['Pin gesetzt', ''];
  if (q.kind === 'land') { const reg = KARTEN[q.map] && KARTEN[q.map].regions.get(a.region); return [reg ? reg.n : a.region, '']; }
  if (q.kind === 'match') return r ? [`${r.right} von ${q.left.length} Paaren`, ''] : ['abgeschickt', ''];
  if (q.kind === 'tf') return r ? [`${r.right} von ${q.statements.length} richtig`, ''] : ['abgeschickt', ''];
  if (q.kind === 'order') return r ? [`${r.right} von ${q.items.length} am richtigen Platz`, ''] : ['abgeschickt', ''];
  if (q.kind === 'wer') return [q.pool[a.wahl], `nach Hinweis ${a.hinweis + 1}`];
  if (q.kind === 'liste') return [`${a.liste.length} genannt${r ? ` · ${r.right} richtig` : ''}`, r && r.leader ? 'höchstes Gebot' : ''];
  return ['abgeschickt', ''];
}

function send(client, data) {
  try { client.res.write(`data: ${JSON.stringify(data)}\n\n`); } catch (_) {}
}

function broadcast() {
  pubMerken();
  const base = baseView();
  for (const c of clients) send(c, viewFor(c, base));
}

// ---------- Netzwerk-Infos ----------
// Anfrage an einen fremden Namen, während das eigene WLAN läuft? (CAPTIVE=1 erzwingt das zum Testen)
function captiveRedirect(req) {
  const host = String(req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
  if (!host || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host === 'localhost' || host.endsWith('.local')) return false;
  if (process.env.CAPTIVE === '1') return true;
  return !!hotspot();
}

// Eigenes WLAN des Pi aktiv? Wird sehr oft gefragt (z. B. für jede Spotify-Frage beim Zählen der Fragen, bei jedem Update
// an die Handys) – os.networkInterfaces() ist am Pi teuer, daher höchstens alle 3 Sekunden wirklich nachsehen.
// (Mit 129 Spotify-Fragen und verbundenem Spotify waren es Tausende Aufrufe je Update – die Anleitung wurde am Pi zäh.)
var hotspotCache = null;   // var: hotspot() kann schon beim Start (vor dieser Zeile) gefragt werden
function hotspot() {
  if (process.env.HOTSPOT === '1') return { ssid: 'QuizAbend', password: '' };   // HOTSPOT=1 simuliert es für Tests
  const jetzt = Date.now();
  if (!hotspotCache || jetzt - hotspotCache.t > 3000) hotspotCache = { t: jetzt, wert: hotspotJetzt() };
  return hotspotCache.wert;
}
function hotspotJetzt() {
  // NetworkManager-Hotspot hat immer 10.42.0.1
  const active = Object.values(os.networkInterfaces()).flat().some(i => i && i.address === '10.42.0.1');
  if (!active) return null;
  try { const h = JSON.parse(fs.readFileSync(HOTSPOT_FILE, 'utf8')); return { ssid: h.ssid, password: h.password }; } catch (_) { return { ssid: 'QuizAbend', password: '' }; }
}

function lanIp() {
  if (process.env.HOST_IP) return process.env.HOST_IP;
  if (hotspot()) return '10.42.0.1';
  const candidates = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const i of list || []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      let prio = 3;
      if (i.address.startsWith('192.168.')) prio = 0;
      else if (i.address.startsWith('10.')) prio = 1;
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(i.address)) prio = 2;
      if (/vmnet|vbox|virtual|docker|veth|utun|tailscale|zerotier|hyper-v|vethernet/i.test(name)) prio += 10;
      candidates.push({ address: i.address, prio });
    }
  }
  candidates.sort((a, b) => a.prio - b.prio);
  return candidates[0] ? candidates[0].address : 'localhost';
}

// kleine Ergebnis-Seite nach der Spotify-Anmeldung
function spotifyPage(res, ok, text, base) {
  res.writeHead(ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Spotify – QuizAbend</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#14102b;color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box">
<div><div style="font-size:64px">${ok ? '✅' : '⚠️'}</div><h1 style="font-size:24px">${ok ? 'Spotify verbunden' : 'Hat nicht geklappt'}</h1>
<p style="color:#b9b2e6;font-size:17px;line-height:1.4">${String(text).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</p>
<a href="${base || '/'}" style="display:inline-block;margin-top:12px;background:#f5b014;color:#1b1440;font-weight:800;padding:14px 22px;border-radius:14px;text-decoration:none">Zurück zum Quiz</a></div>`);
}

// Sichere Adresse nutzen? Nur im Heim-WLAN, mit gültigem Zertifikat und wenn der Name im Heimnetz auflöst
let httpsServer = null;
function httpsReady() {
  if (!httpsServer || !httpsServer.listening || hotspot()) return null;
  const st = zertifikat.status();
  if (!st.ready) return null;
  return `https://${st.host}${HTTPS_PORT === 443 ? '' : ':' + HTTPS_PORT}/`;
}

function joinInfo() {
  const port = PORT === 80 ? '' : `:${PORT}`;
  const host = os.hostname();
  // Feste Adresse über mDNS (z. B. quizabend.local), nur wenn der Rechner einen sinnvollen Namen hat
  const local = UNDER_SYSTEMD && host && !/^localhost$/i.test(host) && !host.includes('.') ? `http://${host.toLowerCase()}.local${port}` : null;
  const sec = httpsReady();
  if (sec) return { url: sec, local: null, secure: true, wifi: null };
  return { url: `http://${lanIp()}${port}/`, local, wifi: hotspot() };
}

// =====================================================================
// System: Update holen, Pi neu starten / ausschalten (nur Host)
// =====================================================================
let systemMsg = null;      // wird allen Bildschirmen angezeigt, z. B. "Pi fährt herunter"
const kickedIds = new Set();

function systemInfo() {
  return { canUpdate: fs.existsSync(path.join(__dirname, '.git')), canPower: process.platform === 'linux' && UNDER_SYSTEMD,
    autoRestart: UNDER_SYSTEMD, hostname: os.hostname(), wifi: wifiInfo(), speicher: speicher.info(), temperatur: pizustand.info(), fehler: fehlerlog.liste() };
}

// ---------- Eigenes WLAN: Stand fürs Handy (ohne SSH prüfbar) ----------
let wifiCache = { service: null, connection: null };
function refreshWifi() {
  if (process.platform !== 'linux') return;
  execFile('systemctl', ['is-enabled', 'quizabend-hotspot.service'], { timeout: 3000 }, (err, out) => { wifiCache.service = String(out || '').trim() || 'fehlt'; });
  execFile('nmcli', ['-t', '-f', 'NAME', 'con', 'show'], { timeout: 3000 }, (err, out) => {
    wifiCache.connection = err ? null : String(out).split('\n').includes('QuizAbend-Hotspot');
  });
}
refreshWifi(); setInterval(refreshWifi, 30000);
function wifiInfo() {
  if (process.platform !== 'linux') return null;
  let status = null, log = [];
  try { status = JSON.parse(fs.readFileSync(path.join(__dirname, 'hotspot-status.json'), 'utf8')); } catch (_) {}
  try { log = fs.readFileSync(path.join(__dirname, 'hotspot.log'), 'utf8').trim().split('\n').slice(-40); } catch (_) {}
  const hs = hotspot() || (() => { try { return JSON.parse(fs.readFileSync(HOTSPOT_FILE, 'utf8')); } catch (_) { return null; } })();
  return { service: wifiCache.service, connection: wifiCache.connection, status, log, active: !!hotspot(),
    ssid: hs && hs.ssid, password: hs && hs.password, testPending: fs.existsSync(path.join(__dirname, 'hotspot-test')) };
}

function runSystem(action) {
  return new Promise(resolve => {
    if (action === 'update') {
      fragenRepo.sperreLoesen(__dirname);
      execFile('git', ['pull', '--ff-only'], { cwd: __dirname, timeout: 60000 }, async (err, out, errOut) => {
        const text = (out + errOut).trim();
        if (err) return resolve({ ok: false, text: text || String(err) });
        const changed = !/already up to date|bereits aktuell/i.test(text);
        // Fragen-Repo gleich mit aktualisieren (neue Fragen brauchen keinen Neustart)
        const fr = await fragenRepo.update();
        const frText = fr.none ? '' : fr.ok ? (fr.changed ? ' · Neue Fragen geladen ✓' : ' · Fragen aktuell ✓') : ' · Fragen: ' + fr.text;
        if (fr.ok && fr.changed && !(changed && UNDER_SYSTEMD)) { loadPacks(); pubPlan = null; broadcast(); }
        if (!changed) return resolve({ ok: true, changed: false, fragen: fr, text: text + frText });
        if (changed && UNDER_SYSTEMD) {
          systemMsg = { icon: 'update', text: 'Update installiert', sub: 'QuizAbend startet neu …' };
          broadcast();
          setTimeout(() => process.exit(0), 1500); // systemd startet den Dienst neu, Bildschirme laden automatisch neu
        }
        resolve({ ok: true, changed, restart: changed && UNDER_SYSTEMD, fragen: fr, text: text + frText });
      });
    } else if (action === 'reboot' || action === 'poweroff' || action === 'hotspottest') {
      if (!systemInfo().canPower) return resolve({ ok: false, text: 'Nur auf dem Raspberry Pi (als Dienst) möglich.' });
      if (action === 'hotspottest') {   // Merker für das Startskript: eigenes WLAN sofort für 3 Minuten
        try { fs.writeFileSync(path.join(__dirname, 'hotspot-test'), new Date().toISOString()); } catch (e) { return resolve({ ok: false, text: 'Konnte den Test nicht vorbereiten: ' + e.message }); }
        systemMsg = { icon: '📶', text: 'Test: eigenes WLAN', sub: 'Pi startet neu und öffnet für 3 Minuten das WLAN „' + ((wifiInfo() || {}).ssid || 'QuizAbend') + '“.' };
        broadcast();
        setTimeout(() => execFile('sudo', ['-n', '/usr/bin/systemctl', 'reboot'], (err, out, errOut) => {
          if (err) { systemMsg = null; broadcast(); console.error('  Neustart fehlgeschlagen:', errOut || err.message); }
        }), 1500);
        return resolve({ ok: true });
      }
      systemMsg = action === 'reboot' ? { icon: '🔄', text: 'Pi startet neu …', sub: 'Gleich geht es weiter.' }
        : { icon: '🔌', text: 'Pi fährt herunter', sub: 'Stecker noch drin lassen – das Handy sagt Bescheid, wann er raus kann.', power: 'off' };
      broadcast();
      setTimeout(() => execFile('sudo', ['-n', '/usr/bin/systemctl', action], (err, out, errOut) => {
        if (err) { systemMsg = null; broadcast(); console.error('  System-Aktion fehlgeschlagen:', errOut || err.message); }
      }), 1500);
      resolve({ ok: true });
    } else resolve({ ok: false, text: 'Unbekannte Aktion' });
  });
}

// =====================================================================
// HTTP
// =====================================================================
function readBody(req) {
  return new Promise(resolve => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 1e5) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch (_) { resolve({}); } });
  });
}

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

const MIME = { '.json': 'application/json; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.otf': 'font/otf', '.woff2': 'font/woff2' };

function serveFile(res, file, cache) {   // cache: Sekunden im Browser behalten (z. B. Avatar-Bilder, die bei jedem Neuzeichnen vorkommen)
  const full = path.join(__dirname, 'public', file);
  fs.readFile(full, (err, buf) => {
    if (err) { res.writeHead(404); res.end('Nicht gefunden'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'Cache-Control': cache ? 'max-age=' + cache : 'no-store' });
    res.end(buf);
  });
}

function serveMedia(req, res, rel) {
  let full;
  try { full = path.normalize(path.join(FRAGEN_DIR, decodeURIComponent(rel))); } catch (_) { full = ''; }
  const ext = path.extname(full).toLowerCase();
  const type = IMAGE_TYPES[ext] || VIDEO_TYPES[ext] || AUDIO_TYPES[ext];
  if (!full.startsWith(FRAGEN_DIR + path.sep) || !type) { res.writeHead(404); res.end(); return; }
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); res.end(); return; }
    // Videos in Stücken ausliefern (Range), damit sie sofort starten und flüssig laufen
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2]));
      let end = m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
      if (start >= st.size || start > end) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); res.end(); return; }
      res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1, 'Cache-Control': 'max-age=3600' });
      fs.createReadStream(full, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': st.size, 'Cache-Control': 'max-age=3600' });
      fs.createReadStream(full).pipe(res);
    }
  });
}

// Musik (Intro, letzte Pausenminute): eigene Datei sounds/<name>.* hat Vorrang vor sounds/standard/
const MUSIC = ['opener', 'pause-finale', 'quiz-intro', 'block-start', 'aufloesung', 'siegerehrung', 'rangliste', 'spezialfrage', 'risikofrage', 'countdown', 'hinweis'];
function musicFile(name) {
  for (const dir of [SOUNDS_DIR, path.join(SOUNDS_DIR, 'standard')]) {
    for (const ext of Object.keys(AUDIO_TYPES)) {
      const f = path.join(dir, name + ext);
      if (fs.existsSync(f)) return f;
    }
  }
  return null;
}
function serveMusic(res, name) {
  const f = MUSIC.includes(name) && musicFile(name);
  if (!f) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': AUDIO_TYPES[path.extname(f).toLowerCase()], 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
}

// Top-Liste: Einträge kommen als Positionen in der Vorschlagsliste (alphabetisch) – hier in Positionen von q.items umrechnen
function listeEintraege(q, raw) {
  const order = listeVorschlaege(q);
  if (!Array.isArray(raw) || raw.length > q.top) return null;
  const out = raw.map(Number).map(i => Number.isInteger(i) && i >= 0 && i < order.length ? order[i] : -1);
  return out.includes(-1) || new Set(out).size !== out.length ? null : out;
}
function validAnswer(q, body) {
  if (q.kind === 'choice') {
    const choice = Number(body.choice);
    return Number.isInteger(choice) && choice >= 0 && choice < q.answers.length ? { choice } : null;
  }
  if (q.kind === 'estimate') {
    const value = Number(String(body.value).replace(',', '.'));
    return body.value !== '' && isFinite(value) && Math.abs(value) < 1e12 ? { value } : null;
  }
  if (q.kind === 'pin') {
    const pos = Array.isArray(body.pos) ? body.pos.map(Number) : [];
    if (!(pos.length === 2 && Math.abs(pos[0]) <= 90 && Math.abs(pos[1]) <= 360) || !inMapField(q.map, pos)) return null;   // nur im Spielfeld
    return { pos: [pos[0], ((pos[1] + 540) % 360) - 180] };
  }
  if (q.kind === 'land') return typeof body.region === 'string' && KARTEN[q.map].regions.has(body.region) ? { region: body.region } : null;
  if (q.kind === 'match') {
    const order = body.order, n = q.left.length;
    const ok = Array.isArray(order) && order.length === n && new Set(order).size === n && order.every(x => Number.isInteger(x) && x >= 0 && x < n);
    return ok ? { order } : null;
  }
  if (q.kind === 'wer') {
    // wahl = Index in q.pool; gemerkt wird, bei welchem Hinweis eingeloggt wurde
    const wahl = Number(body.wahl);
    return Number.isInteger(wahl) && wahl >= 0 && wahl < q.pool.length ? { wahl, hinweis: werHinweis(q) } : null;
  }
  if (q.kind === 'order') {
    // order[Platz] = Index in q.items (jeder Begriff genau einmal)
    const order = body.order, n = q.items.length;
    const ok = Array.isArray(order) && order.length === n && new Set(order).size === n && order.every(x => Number.isInteger(x) && x >= 0 && x < n);
    return ok ? { order } : null;
  }
  if (q.kind === 'liste') {
    const l = listeEintraege(q, body.liste);
    return l && l.length ? { liste: l } : null;
  }
  if (q.kind === 'tf') {
    const marks = body.marks;
    return Array.isArray(marks) && marks.length === q.statements.length && marks.every(m => typeof m === 'boolean') ? { marks } : null;
  }
  return null;
}

const server = http.createServer((req, res) => anfrage(req, res).catch(e => {   // Fehler bei einer Anfrage: nur diese scheitert
  fehlerlog.notieren(e, 'Anfrage ' + String(req.url).split('?')[0].slice(0, 80));
  if (!res.headersSent) json(res, 500, { ok: false, text: 'Da ist etwas schiefgegangen – bitte noch einmal versuchen.' }); else res.end();
}));
async function anfrage(req, res) {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch (_) { res.writeHead(400); return res.end('Ungültige Adresse'); }   // z. B. „//“
  const p = url.pathname;

  // Eigenes WLAN: Die Handys prüfen beim Verbinden, ob es Internet gibt (z. B. connectivitycheck.gstatic.com,
  // captive.apple.com). Der Pi beantwortet dort alle Namen selbst – hier leiten wir solche Anfragen auf die
  // Quiz-Seite um. Dann öffnet das Handy das Quiz von selbst, wie die Anmeldeseite eines Hotel-WLANs.
  if (captiveRedirect(req)) {
    res.writeHead(302, { Location: 'http://10.42.0.1/', 'Cache-Control': 'no-store', 'Content-Type': 'text/html; charset=utf-8' });
    return res.end('<!doctype html><meta charset="utf-8"><title>QuizAbend</title><a href="http://10.42.0.1/">Zum QuizAbend</a>');
  }

  // Heim-WLAN mit sicherer Adresse: Handys, die über http kommen, auf https umleiten (nur Seitenaufrufe,
  // nicht der Fernseher am Pi selbst und keine API-Aufrufe)
  if (!req.socket.encrypted && req.method === 'GET' && (p === '/' || p === '/play' || p === '/play.html')) {
    const sec = httpsReady(), hostName = String(req.headers.host || '').replace(/:\d+$/, '');
    if (sec && !['localhost', '127.0.0.1', '::1'].includes(hostName)) {
      res.writeHead(302, { Location: sec.replace(/\/$/, '') + req.url, 'Cache-Control': 'no-store' });
      return res.end();
    }
  }

  if (req.method === 'GET' && (p === '/' || p === '/play')) return serveFile(res, 'play.html');
  if (req.method === 'GET' && p === '/tv') return serveFile(res, 'tv.html');
  if (req.method === 'GET' && p === '/qr.js') return serveFile(res, 'qr.js');
  if (req.method === 'GET' && p === '/icons.js') return serveFile(res, 'icons.js');
  if (req.method === 'GET' && p === '/avatare.js') return serveFile(res, 'avatare.js');
  if (req.method === 'GET' && /^\/avatare\/[0-9a-f]{4,6}\.png$/.test(p)) return serveFile(res, p.slice(1), 86400);   // Avatar-Bilder (nur Codepoint-Namen)
  if (req.method === 'GET' && p === '/karte.js') return serveFile(res, 'karte.js');
  if (req.method === 'GET' && p === '/anleitung.js') return serveFile(res, 'anleitung.js');
  if (req.method === 'GET' && /^\/fonts\/jost-(600|800|900)\.woff2$/.test(p)) return serveFile(res, p.slice(1), 86400);   // Schrift im 🎁 Wrapped (Jost, SIL OFL)
  if (req.method === 'GET' && p === '/fonts/texgyreadventor-bold.otf') return serveFile(res, 'fonts/texgyreadventor-bold.otf');   // Schrift der Lobby (TeX Gyre Adventor, GUST Font License)
  if (req.method === 'GET' && /^\/karten\/[a-z]+\.json$/.test(p) && KARTEN[p.slice(8, -5)]) return serveFile(res, 'karten/' + p.slice(8));
  if (req.method === 'GET' && p.startsWith('/media/')) return serveMedia(req, res, p.slice(7));
  if (req.method === 'GET' && p.startsWith('/sounds/')) return serveMusic(res, p.slice(8));

  if (req.method === 'GET' && p === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 1500\n\n');
    const client = { res, role: url.searchParams.get('role') === 'tv' ? 'tv' : 'player', playerId: url.searchParams.get('id') || null };
    const pl = client.playerId && person(client.playerId);
    if (client.role === 'player' && pl) { pl.connected = true; delete pl.wegSeit; delete pl.wieder; }
    clients.add(client);
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (_) {} }, 15000);
    req.on('close', () => {
      clearInterval(ping);
      clients.delete(client);
      if (pl && ![...clients].some(c => c.playerId === pl.id)) {
        pl.connected = false; pl.wegSeit = Date.now();
        setTimeout(broadcast, VIP_WEG_MS + 50);   // danach geht die Krone weiter, falls das Handy nicht zurückkommt
        // In der Lobby: wer lange weg bleibt, wird entfernt (Platz wird frei). Kurz weg (Handy im Standby,
        // App gewechselt) zählt nicht – beim Aufwecken verbindet sich das Handy mit derselben Kennung neu.
        // Wer während des Spiels gegangen ist: siehe advance() (Neue Runde) und startGame().
        if (state.phase === 'lobby') wegAufraeumen(LOBBY_AWAY_MS);
        if (state.phase === 'question') wegPruefen();
      }
      broadcast();
    });
    broadcast();
    return;
  }

  if (req.method === 'POST' && p === '/api/join') {
    const body = await readBody(req);
    const existing = body.id && players.get(body.id);
    if (existing) { steuerUebernehmen(body.von, existing.id); broadcast(); return json(res, 200, { id: existing.id, name: existing.name, avatar: existing.avatar }); }
    const name = String(body.name || '').replace(/\s+/g, ' ').trim().slice(0, maxName());
    if (!name) return json(res, 400, { error: 'Bitte gib einen Namen ein.' });
    const gleich = [...players.values()].find(p => p.name.toLowerCase() === name.toLowerCase());
    if (gleich && gleich.wieder && !gleich.connected) {   // fortgesetztes Spiel: anderes Handy (oder Kennung weg) – über den Namen zurück
      steuerUebernehmen(body.von, gleich.id); broadcast();
      return json(res, 200, { id: gleich.id, name: gleich.name, avatar: gleich.avatar });
    }
    if (gleich) return json(res, 409, { error: 'Der Name ist schon vergeben.' });
    const slot = freeSlot();
    if (slot < 0) return json(res, 409, { error: 'Das Spiel ist voll (max. 8 Spieler).' });
    const taken = new Set([...players.values()].map(p => p.avatar));
    let avatar = AVATARS.includes(body.avatar) ? body.avatar : AVATARS.find(a => !taken.has(a));
    if (taken.has(avatar)) return json(res, 409, { error: 'Dieses Emoji hat schon jemand – bitte ein anderes wählen.', avatarTaken: true });
    const id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    players.set(id, { id, name, slot, color: COLORS[slot], avatar, score: 0, streak: 0, connected: false, joinedAt: Date.now() });
    steuerUebernehmen(body.von, id);   // hat dieses Handy eben das Hauptmenü bedient?
    broadcast();
    return json(res, 200, { id });
  }

  // Eigenen Namen und Avatar ändern (nur in der Lobby – die Bestenliste erkennt Spieler am Namen)
  if (req.method === 'POST' && p === '/api/profil') {
    const body = await readBody(req);
    const pl = players.get(body.id);
    if (!pl) return json(res, 404, { error: 'Du bist nicht (mehr) im Spiel.' });
    if (state.phase !== 'lobby') return json(res, 409, { error: 'Ändern geht nur vor dem Spiel.' });
    const name = String(body.name ?? pl.name).replace(/\s+/g, ' ').trim().slice(0, maxName());
    if (!name) return json(res, 400, { error: 'Bitte gib einen Namen ein.' });
    if ([...players.values()].some(p => p.id !== pl.id && p.name.toLowerCase() === name.toLowerCase()))
      return json(res, 409, { error: 'Der Name ist schon vergeben.' });
    const avatar = body.avatar ?? pl.avatar;
    if (!AVATARS.includes(avatar)) return json(res, 400, { error: 'Unbekanntes Emoji.' });
    if (avatar !== pl.avatar && [...players.values()].some(p => p.id !== pl.id && p.avatar === avatar))
      return json(res, 409, { error: 'Dieses Emoji hat schon jemand – bitte ein anderes wählen.', avatarTaken: true });
    for (const [l, n] of teamLampen) if (n === pl.name.toLowerCase()) teamLampen.set(l, name.toLowerCase());   // Team-Lampe wandert mit
    pl.name = name; pl.avatar = avatar;
    broadcast();
    return json(res, 200, { ok: true, name, avatar });
  }

  // Hauptmenü und Spielstände
  if (req.method === 'POST' && p === '/api/menue') {
    const r = menueAktion(await readBody(req));
    broadcast();
    return json(res, r.status || (r.ok ? 200 : 409), r);
  }

  if (req.method === 'POST' && p === '/api/bereit') {
    const body = await readBody(req);
    const pl = players.get(body.id);
    if (!pl || state.phase !== 'lobby') return json(res, 409, { ok: false });
    pl.ready = body.ready !== false;
    broadcast();
    return json(res, 200, { ok: true });
  }

  if (req.method === 'POST' && p === '/api/answer') {
    const body = await readBody(req);
    const pl = players.get(body.id);
    const q = currentQuestion();
    const answer = pl && isPlayer(pl) && mayAnswer(q, pl) && state.phase === 'question' && !state.frozen && !state.answers[pl.id] && validAnswer(q, body);
    if (!answer) return json(res, 409, { ok: false });
    state.answers[pl.id] = { ...answer, at: Date.now() };
    if (allAnswered()) endAnswering(); else broadcast();
    return json(res, 200, { ok: true });
  }

  // Top-Liste: Zwischenstand beim Eintippen (das Live-Gebot am Fernseher); abgeschickt wird über /api/answer
  if (req.method === 'POST' && p === '/api/liste') {
    const body = await readBody(req);
    const pl = players.get(body.id), q = currentQuestion();
    if (!(pl && isPlayer(pl) && q && q.kind === 'liste' && mayAnswer(q, pl) && state.phase === 'question' && !state.frozen && !state.answers[pl.id])) return json(res, 409, { ok: false });
    const l = Array.isArray(body.liste) && !body.liste.length ? [] : listeEintraege(q, body.liste);
    if (!l) return json(res, 400, { ok: false });
    state.entwuerfe[pl.id] = l;
    broadcast();
    return json(res, 200, { ok: true });
  }
  if (req.method === 'GET' && p === '/api/liste/vorschlaege') {
    const q = currentQuestion();
    if (!q || q.kind !== 'liste' || !['intro', 'question', 'locked', 'votes', 'reveal'].includes(state.phase)) return json(res, 404, { ok: false });
    return json(res, 200, { ok: true, idx: state.idx, top: q.top, namen: listeVorschlaege(q).map(i => [q.items[i].n, ...q.items[i].a]) });
  }

  // Risikofrage: bewusst aussetzen (zählt wie „fertig“, damit niemand auf das Ende der Zeit warten muss)
  if (req.method === 'POST' && p === '/api/aussetzen') {
    const body = await readBody(req);
    const pl = players.get(body.id), q = currentQuestion();
    if (!(pl && isPlayer(pl) && isRisk(q) && mayAnswer(q, pl) && state.phase === 'question' && !state.frozen && !state.answers[pl.id] && !state.skipped[pl.id])) return json(res, 409, { ok: false });
    state.skipped[pl.id] = true;
    if (allAnswered()) endAnswering(); else broadcast();
    return json(res, 200, { ok: true });
  }

  if (req.method === 'POST' && (p === '/api/media' || p === '/api/video')) {
    const body = await readBody(req);
    if (body.role === 'tv' && state.phase === 'media' && !state.frozen) {
      if (body.event === 'info') console.log('  [TV-Medien]', JSON.stringify(body.info));
      else if (body.event === 'ended' || body.event === 'error') mediaFertig();
      else if (body.event === 'duration' && Number(body.seconds) > 0) {
        // Sicherheitsnetz an die echte Länge anpassen (+5 s Puffer)
        const left = Math.min(MEDIA_MAX_MS, (Number(body.seconds) - (Number(body.position) || 0) + 5) * 1000);
        setPhase('media', left, mediaFertig);
      }
    }
    return json(res, 200, { ok: true });
  }

  if (req.method === 'POST' && p === '/api/advance') {
    const body = await readBody(req);
    // Steuern darf der Fernseher (role=tv) oder der Gamemaster
    if (body.role !== 'tv' && !canLead(body.id)) return json(res, 403, { ok: false });
    // Doppelt getippt oder die Uhr war schneller: Der Knopf gehörte zu einem Bildschirm, der schon vorbei ist → nichts überspringen
    if (body.phase !== undefined && (body.phase !== state.phase || body.qNum !== state.idx + 1)) return json(res, 200, { ok: true, veraltet: true });
    advance();
    return json(res, 200, { ok: true });
  }

  if (req.method === 'GET' && p === '/api/pakete') {
    if (state.phase === 'lobby') loadPacks(); // neue/geänderte Dateien sofort sehen
    broadcast();
    return json(res, 200, packList());
  }

  if (req.method === 'POST' && p === '/api/einstellungen') {
    const body = await readBody(req);
    if (!canLead(body.id) || state.phase !== 'lobby') return json(res, 403, { ok: false });
    const before = JSON.stringify(settings.blocks);
    settings = cleanSettings(body.settings || {});
    if (JSON.stringify(settings.blocks) !== before) pubPlan = null;   // andere Blöcke/Pakete -> Fragenplan neu ziehen
    if (pubPlan && pubPlan.special && !settings.special.on) pubPlan.special = null;
    saveSettings();
    broadcast();
    return json(res, 200, packList());
  }

  // Fragen-Repo: eintragen/wechseln (ersetzt die alte Kopie), aktualisieren, Schlüssel erzeugen (nur 👑)
  if (req.method === 'POST' && p === '/api/fragenrepo') {
    const body = await readBody(req);
    if (!canTech(body.id)) return json(res, 403, { ok: false });
    if (body.action === 'set' && state.phase !== 'lobby') return json(res, 409, { ok: false, text: 'Das Fragen-Repo lässt sich nur in der Lobby wechseln.' });
    const r = body.action === 'set' ? await fragenRepo.set(body.url) : body.action === 'update' ? await fragenRepo.update()
      : body.action === 'key' ? await fragenRepo.ensureKey() : { ok: false, text: 'Unbekannte Aktion' };
    if (body.action !== 'key' && (r.ok || r.removed)) { loadPacks(); pubPlan = null; broadcast(); }
    return json(res, 200, { ...r, packs: packList() });
  }

  // Verlauf zurücksetzen: danach gelten alle Fragen wieder als neu (nur 👑, nur in der Lobby)
  if (req.method === 'POST' && p === '/api/verlauf') {
    const body = await readBody(req);
    if (!canLead(body.id) || state.phase !== 'lobby') return json(res, 403, { ok: false });
    history = {};
    clearTimeout(historyTimer);   // sonst schreibt ein noch wartendes Speichern den alten Stand zurück
    try { ablage.schreiben(historyFile(), '{}'); } catch (e) { fehlerlog.notieren(e, 'Verlauf zurücksetzen'); }
    pubPlan = null;
    return json(res, 200, packList());
  }

  // Frage melden („⚑ Stimmt was nicht?“): jeder Spieler, für die gerade aufgelöste Frage
  if (req.method === 'POST' && p === '/api/melden') {
    const body = await readBody(req), me = players.get(body.id);
    if (!me || !meldbar()) return json(res, 409, { ok: false });
    const q = currentQuestion();
    const ok = body.grund === null ? (meldungen.removeOne(q.uid, me.name), true) : meldungen.add(q, String(body.grund), me.name, fragenRepo.status().commit);
    if (ok && body.grund) console.log(`  ⚑ Frage gemeldet (${body.grund}) von ${me.name}: ${q.uid}`);
    broadcast();
    return json(res, ok ? 200 : 400, { ok });
  }
  // Gemeldete Fragen ansehen, herunterladen, löschen (wer das Spiel leiten darf)
  if (req.method === 'GET' && (p === '/api/meldungen' || p === '/api/meldungen.txt')) {
    if (!canLead(url.searchParams.get('id'))) return json(res, 403, { ok: false });
    if (p === '/api/meldungen') return json(res, 200, { ok: true, gruende: meldungen.GRUENDE, liste: meldungen.grouped() });
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="fragen-meldungen-${new Date().toISOString().slice(0, 10)}.txt"` });
    return res.end(meldungen.text());
  }
  if (req.method === 'POST' && p === '/api/meldungen') {
    const body = await readBody(req);
    if (!canLead(body.id)) return json(res, 403, { ok: false });
    meldungen.remove(body.uid ? String(body.uid) : null);   // eine Frage oder alle
    return json(res, 200, { ok: true, gruende: meldungen.GRUENDE, liste: meldungen.grouped() });
  }

  // Technik-Test starten (⚙️ › 🛠️ System, nur in der Lobby): packs = Liste von Paket-IDs, sonst alle
  if (req.method === 'POST' && p === '/api/techniktest') {
    const body = await readBody(req);
    if (!canTech(body.id) || state.phase !== 'lobby') return json(res, 403, { ok: false });
    const ids = Array.isArray(body.packs) ? body.packs.map(String) : null;
    const extra = ['special', 'risk'].includes(body.extra) ? body.extra : null;
    return json(res, 200, { ok: startTechTest(ids, extra) });
  }

  // 🎁 Wrapped: action 'start' (Abend beenden, Spielleitung, in Lobby/Siegerehrung), 'demo' (Vorschau mit ausgedachten
  // Daten, Raum & Technik, nur Lobby – zählt nicht), 'stop' (schließen: ein echter Abend ist danach vorbei)
  if (req.method === 'POST' && p === '/api/wrapped') {
    const body = await readBody(req), a = body.action;
    if (!['lobby', 'end'].includes(state.phase) || anleitung) return json(res, 409, { ok: false });
    if (a === 'stop') { if (!canLead(body.id)) return json(res, 403, { ok: false }); wrappedSchliessen(); broadcast(); return json(res, 200, { ok: true }); }
    if (a === 'weiter' || a === 'neu') {   // nach einem Neustart des Pi: gespeicherten Abend fortsetzen oder verwerfen
      if (!canLead(body.id) || state.phase !== 'lobby' || !abendAktuell()) return json(res, 403, { ok: false });
      if (a === 'weiter') abendDaten.abend.boot = BOOT_ID; else abendDaten.abend = null;
      abendSpeichern(); console.log(a === 'weiter' ? '  🎁 Abend wird weitergezählt' : '  🎁 Neuer Abend (alter verworfen)');
      broadcast(); return json(res, 200, { ok: true });
    }
    if (a === 'demo') { if (!canTech(body.id) || state.phase !== 'lobby') return json(res, 403, { ok: false }); }
    else if (a !== 'start' || !canLead(body.id)) return json(res, 403, { ok: false });
    if (wrapped && !wrapped.demo && a === 'demo') return json(res, 409, { ok: false });
    if (wrapped && wrapped.demo) wrapped = null;
    const ok = wrappedStarten(a === 'demo');
    broadcast();
    return json(res, 200, { ok });
  }

  // Ewige Bestenliste zurücksetzen (wer das Spiel leiten darf, nur in der Lobby)
  if (req.method === 'POST' && p === '/api/bestenliste') {
    const body = await readBody(req);
    if (!canLead(body.id) || state.phase !== 'lobby') return json(res, 403, { ok: false });
    bestenliste.reset();
    console.log('  🏆 Bestenliste zurückgesetzt');
    broadcast();
    return json(res, 200, { ok: true });
  }

  // Pub-Quiz: Fragenplan bearbeiten (nur 👑, nur in der Lobby)
  if (req.method === 'POST' && p === '/api/plan') {
    const body = await readBody(req);
    if (!canLead(body.id) || state.phase !== 'lobby') return json(res, 403, { ok: false });
    loadPacks();
    const r = planAction(body); pubMerken();
    return json(res, 200, r);
  }

  if (req.method === 'POST' && p === '/api/anleitung') {
    const body = await readBody(req);
    const r = anleitungAction(body);
    if (r.ok) broadcast();
    return json(res, r.status || (r.ok ? 200 : 409), r);
  }

  if (req.method === 'POST' && p === '/api/host') {
    const body = await readBody(req);
    if (body.role !== 'tv' && !canLead(body.id)) return json(res, 403, { ok: false });
    const target = players.get(body.target);
    switch (body.action) {
      case 'pause': freeze(); break;
      case 'resume': unfreeze(); break;
      case 'extra': {   // Pub-Quiz: nächste Frage als Risiko-/Spezialfrage (an = true) oder zurücknehmen
        const fehler = extraSetzen(body.art === 'risk' ? 'risk' : body.art === 'special' ? 'special' : '', !!body.an);
        if (fehler) return json(res, 409, { ok: false, error: fehler });
        break;
      }
      case 'end': // Spiel vorzeitig beenden: direkt zur Siegerehrung mit dem aktuellen Punktestand
        if (!['lobby', 'end'].includes(state.phase)) setPhase('end');
        break;
      case 'verwerfen': // nach einem Neustart: angefangenes Spiel nicht fortsetzen, zurück in die Lobby
        if (state.phase !== 'wieder') break;
        laufendWeg();
        for (const p of [...players.values()]) { if (p.connected) { p.score = 0; p.streak = 0; p.ready = false; } else players.delete(p.id); }
        state = newGameState(); setPhase('lobby');
        break;
      case 'extend': // Blockpause um 5 Minuten verlängern
        if (state.phase === 'pause') setPhase('pause', (state.phaseEnds ? Math.max(0, state.phaseEnds - Date.now()) : 0) + 5 * 60000, state.next);
        break;
      case 'kick':
        if (!target || target.id === body.id) return json(res, 400, { ok: false, error: 'Diesen Spieler kann man nicht entfernen.' });
        players.delete(target.id); delete state.answers[target.id]; kickedIds.add(target.id);
        if (state.phase === 'question' && allAnswered()) { endAnswering(); return json(res, 200, { ok: true }); }
        break;
      case 'rename': {
        const name = String(body.name || '').replace(/\s+/g, ' ').trim().slice(0, maxName());
        if (!target || !name) return json(res, 400, { ok: false, error: 'Bitte einen Namen eingeben.' });
        if ([...players.values()].some(p => p.id !== target.id && p.name.toLowerCase() === name.toLowerCase()))
          return json(res, 409, { ok: false, error: 'Der Name ist schon vergeben.' });
        for (const [l, n] of teamLampen) if (n === target.name.toLowerCase()) teamLampen.set(l, name.toLowerCase());   // Team-Lampe wandert mit
        target.name = name;
        break;
      }
      default: return json(res, 400, { ok: false });
    }
    broadcast();
    return json(res, 200, { ok: true });
  }

  // 📊 Rückblick blättern (Spielleitung): weiter, zurück – danach läuft nichts mehr von selbst
  if (req.method === 'POST' && p === '/api/rueckblick') {
    const body = await readBody(req);
    if (!canLead(body.id) || state.phase !== 'end' || !state.rueckblick) return json(res, 403, { ok: false });
    clearTimeout(rbTimer);
    const r = state.rueckblick;
    const ziel = Number(body.folie);   // Gamemaster: direkt zu einer Folie springen (0 Siegerehrung, 1 Verlauf, 2 Momente)
    r.folie = body.action === 'folie' && [0, 1, 2].includes(ziel) ? ziel : body.action === 'zurueck' ? (r.folie + 2) % 3 : body.action === 'siegerehrung' ? 0 : (r.folie + 1) % 3;
    broadcast();
    return json(res, 200, { ok: true, folie: r.folie });
  }

  // 🌡️ Temperatur: aktueller Stand fürs Handy (System-Seite fragt alle 10 s nach)
  if (req.method === 'POST' && p === '/api/temperatur') {
    const body = await readBody(req);
    if (!canTech(body.id)) return json(res, 403, { ok: false });
    return json(res, 200, { ok: true, temperatur: pizustand.info() });
  }

  // 💾 Speicher: neu messen oder aufräumen (Raum & Technik)
  if (req.method === 'POST' && p === '/api/speicher') {
    const body = await readBody(req);
    if (!canTech(body.id)) return json(res, 403, { ok: false });
    if (body.action === 'aufraeumen') { const r = await speicher.aufraeumen(); broadcast(); return json(res, 200, r); }
    await speicher.messen(); broadcast();
    return json(res, 200, { ok: true, speicher: speicher.info() });
  }

  if (req.method === 'POST' && p === '/api/system') {
    const body = await readBody(req);
    if (!canTech(body.id)) return json(res, 403, { ok: false });
    return json(res, 200, await runSystem(body.action));
  }

  // Philips Hue einrichten (nur 👑)
  if (req.method === 'POST' && p === '/api/hue') {
    const body = await readBody(req);
    if (!canTech(body.id)) return json(res, 403, { ok: false });
    const a = body.action;
    let r;
    if (hotspot() && !['status', 'forget'].includes(a)) r = { ok: false, text: 'Philips Hue geht nur im Heim-WLAN – im eigenen WLAN des Pi ist die Bridge nicht erreichbar.' };
    else if (a === 'status') r = { ok: true, ...hue.status(), blocked: !!hotspot() };
    else if (a === 'discover') r = { ok: true, ips: await hue.discover() };
    else if (a === 'pair') r = await hue.pair(String(body.ip || '').trim());
    else if (a === 'targets') r = await hue.targets();
    else if (a === 'select') {
      r = await hue.select(body.kind, String(body.target || ''));
      const da = new Set(hue.lampen().map(l => l.id));   // Team-Lampen aus dem alten Bereich vergessen
      for (const l of [...teamLampen.keys()]) if (!da.has(l)) teamLampen.delete(l);
    }
    else if (a === 'enable') r = hue.enable(body.on);
    else if (a === 'test') r = await hue.test();
    else if (a === 'stoptest') r = hue.stopTest();
    else if (a === 'lichtshow') r = await hue.lichtshow();
    else if (a === 'stream') r = hue.setStream(!!body.on);
    else if (a === 'effekt') r = hue.setEffekt(String(body.name || ''), !!body.on);
    else if (a === 'forget') { r = hue.forget(); teamLampen.clear(); }
    else if (a === 'teamlampen') r = { ok: true, lampen: hue.lampen(), zuordnung: teamLampenIds(), namen: teamLampenNamen() };
    else if (a === 'teamlampe') {   // Lampe einem Team geben (team = Spieler-ID) oder freigeben (team leer)
      const light = String(body.light || ''), lampe = hue.lampen().find(l => l.id === light), team = body.team ? players.get(String(body.team)) : null;
      if (!lampe || !lampe.color) r = { ok: false, text: 'Diese Lampe kann keine Farben.' };
      else if (body.team && (!team || !isPlayer(team))) r = { ok: false, text: 'Dieses Team gibt es nicht (mehr).' };
      else {
        if (team) teamLampen.set(light, team.name.toLowerCase()); else teamLampen.delete(light);
        if (state.phase === 'lobby') hue.zeigeLampe(light, team ? team.color : null).catch(() => {}); else hueUpdate();
        r = { ok: true, zuordnung: teamLampenIds(), namen: teamLampenNamen() };
      }
    }
    else if (a === 'zeigelampe') { const light = String(body.light || ''), t = teamLampen.has(light) ? teamMitName(teamLampen.get(light)) : null;
      r = state.phase === 'lobby' ? await hue.zeigeLampe(light, t ? t.color : null) : { ok: false, text: 'Geht nur in der Lobby.' }; }
    else r = { ok: false, text: 'Unbekannte Aktion' };
    pubMerken();
    return json(res, 200, r);
  }

  // Sichere Adresse (https): Status, einrichten, prüfen, entfernen (nur 👑)
  if (req.method === 'POST' && p === '/api/https') {
    const body = await readBody(req);
    if (!canTech(body.id)) return json(res, 403, { ok: false });
    let r;
    if (body.action === 'status') r = { ok: true };
    else if (body.action === 'set') r = await zertifikat.set(body.name, body.token);
    else if (body.action === 'check') { zertifikat.tick({ force: true }).catch(() => {}); r = { ok: true, started: true }; }
    else if (body.action === 'remove') r = zertifikat.remove();
    else r = { ok: false, text: 'Unbekannte Aktion' };
    return json(res, 200, { ...r, status: { ...zertifikat.status(), active: !!httpsReady() } });
  }

  // Spotify: Einstellungen (nur 👑)
  if (req.method === 'POST' && p === '/api/spotify') {
    const body = await readBody(req);
    if (!canTech(body.id)) return json(res, 403, { ok: false });
    const a = body.action;
    let r;
    if (hotspot() && !['status', 'forget'].includes(a)) r = { ok: false, text: 'Spotify geht nur im Heim-WLAN – im eigenen WLAN des Pi gibt es kein Internet.' };
    else if (a === 'status') r = { ok: true };
    else if (a === 'client') r = spotify.setClientId(body.clientId);
    else if (a === 'devices') r = await spotify.devices();
    else if (a === 'select') r = spotify.selectDevice(body.device, body.name);
    else if (a === 'playlist') r = spotify.setPlaylist(body.link);
    else if (a === 'qvolume') r = spotify.setQuestionVolume(body.volume);
    else if (a === 'enable') r = spotify.enable(body.on);
    else if (a === 'play' || a === 'pause') r = await spotify.test(a);
    else if (a === 'forget') r = spotify.forget();
    else r = { ok: false, text: 'Unbekannte Aktion' };
    const sec = httpsReady();
    return json(res, 200, { ...r, status: { ...spotify.status(), https: sec, redirect: sec ? sec + 'spotify/callback' : null } });
  }
  // Anmelden: vom Handy aus zu Spotify, zurück kommt Spotify auf /spotify/callback (nur über die sichere Adresse)
  if (req.method === 'GET' && p === '/spotify/login') {
    const sec = httpsReady();
    if (!canTech(url.searchParams.get('id')) || !sec) return spotifyPage(res, false, sec ? 'Nur der Host kann Spotify verbinden.' : 'Erst die sichere Adresse (https) einrichten – Spotify braucht sie für die Anmeldung.', sec);
    const to = spotify.loginUrl(sec + 'spotify/callback');
    if (!to) return spotifyPage(res, false, 'Erst die Client ID eintragen.', sec);
    res.writeHead(302, { Location: to, 'Cache-Control': 'no-store' });
    return res.end();
  }
  if (req.method === 'GET' && p === '/spotify/callback') {
    const r = await spotify.callback(Object.fromEntries(url.searchParams));
    return spotifyPage(res, r.ok, r.ok ? `Verbunden als ${r.user || 'Spotify-Nutzer'}. Wähle jetzt in den Einstellungen dein Gerät.` : r.text, httpsReady());
  }

  // Host-PIN: anmelden, festlegen, ändern, gemerkte Handys, Zurücksetzen per Code am Fernseher, Krone übergeben
  if (req.method === 'POST' && p === '/api/pin') {
    const body = await readBody(req);
    return json(res, 200, pinAction(body));
  }

  if (req.method === 'POST' && p === '/api/leave') {
    const body = await readBody(req);
    if (players.has(body.id)) { players.delete(body.id); broadcast(); }
    return json(res, 200, { ok: true });
  }

  res.writeHead(404); res.end('Nicht gefunden');
}

server.on('error', err => {
  if (err.code === 'EADDRINUSE') console.error(`\n  ⚠️  Port ${PORT} ist schon belegt – läuft das Quiz schon in einem anderen Fenster?\n`);
  else console.error(err);
  process.exit(1);
});

loadPacks();
// Netzwerk ändert sich (z. B. eigenes WLAN startet nach dem Booten)? Dann TV-Lobby aktualisieren
let lastJoin = '';
setInterval(() => { const j = JSON.stringify(joinInfo()); if (j !== lastJoin) { lastJoin = j; broadcast(); } }, 10000);
// Optional zusätzlich auf einem zweiten Port lauschen (am Pi: 80 und weiterhin 3000)
const EXTRA_PORT = Number(process.env.EXTRA_PORT) || 0;
if (EXTRA_PORT && EXTRA_PORT !== PORT) http.createServer(server.listeners('request')[0]).listen(EXTRA_PORT, '0.0.0.0').on('error', () => {});
// Fragen-Repo beim Start im Hintergrund auf den neuesten Stand bringen (fehlt die Kopie, wird sie geholt)
if (fragenRepo.status().url) fragenRepo.update().then(r => { if (r.ok && r.changed) { loadPacks(); broadcast(); } if (!r.ok) console.log('  Fragen-Repo:', r.text); });

spotify.start({ hotspot: () => !!hotspot() });
// https-Server: startet, sobald es ein Zertifikat gibt; bei Erneuerung wird es ohne Neustart getauscht
zertifikat.start({
  lanIp: () => { const ip = lanIp(); return ip === '10.42.0.1' ? null : ip; },
  hotspot: () => !!hotspot(),
  onCert: c => {
    if (!c) { if (httpsServer) { httpsServer.close(); httpsServer = null; broadcast(); } return; }
    if (httpsServer) { try { httpsServer.setSecureContext({ key: c.key, cert: c.cert }); } catch (e) { console.log('  https: Zertifikat nicht übernommen:', e.message); } broadcast(); return; }
    httpsServer = require('https').createServer({ key: c.key, cert: c.cert }, server.listeners('request')[0]);
    httpsServer.on('error', e => { console.log(`  https: Port ${HTTPS_PORT} nicht nutzbar:`, e.message); httpsServer = null; });
    httpsServer.listen(HTTPS_PORT, '0.0.0.0', () => { console.log(`  🔒 https läuft auf Port ${HTTPS_PORT}`); broadcast(); });
  },
});

speicher.starten(() => broadcast());   // 💾 misst gleich und dann alle 10 Minuten; Hinweis am Fernseher bei Wechsel
// 🌡️ misst alle 10 Sekunden; merkt sich, bei welcher Frage der Pi zum ersten Mal gebremst hat
pizustand.starten({ frage: () => state.phase !== 'lobby' && state.phase !== 'end' && state.questions.length ? state.idx + 1 : null });
server.listen(PORT, '0.0.0.0', () => {
  // 🩺 ab jetzt beendet ein unerwarteter Fehler das Spiel nicht mehr (Fehler beim Start dagegen schon)
  fehlerlog.abfangen(() => state.phase === 'lobby' ? 'Lobby' : `Frage ${state.idx + 1}, ${state.phase}`);
  const tvUrl = `http://localhost:${PORT}/tv`;
  const s = packSummary();
  console.log('\n  🎉 QuizAbend läuft!\n');
  console.log(`  📺 Fernseher (auf diesem Gerät öffnen):  ${tvUrl}`);
  console.log(`  📱 Handys (im selben WLAN):              ${joinInfo().url}`);
  console.log(`  📚 ${s.totalPacks} Fragenpakete, ${s.blocks.length} Block/Blöcke, ${s.questions} Fragen pro Spiel\n`);
  console.log('  Beenden mit Strg+C\n');
  if (!process.env.NO_BROWSER) {
    const cmd = process.platform === 'win32' ? `start "" "${tvUrl}"` : process.platform === 'darwin' ? `open "${tvUrl}"` : `xdg-open "${tvUrl}"`;
    exec(cmd, () => {});
  }
});
