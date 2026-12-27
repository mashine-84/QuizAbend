#!/usr/bin/env node
// Prüft alle Fragendateien unter fragen/ auf die Regeln aus fragen/REGELN.md.
//   node pruefen.js            alle Pakete
//   node pruefen.js Sport      nur Dateien, deren Pfad „Sport“ enthält
//   node pruefen.js --bestand  zusätzlich: Bestand je Paket (Fragearten, Schwierigkeit, Medien) als Tabelle
//   node pruefen.js --stichtage  zusätzlich: alle Stichtage („Stand JJJJ“), älteste zuerst, ⏰ = nachprüfen
// ✗ Fehler: muss behoben werden (Exit-Code 1) · ⚠ Hinweis: bitte prüfen, darf aber bleiben, wenn es Absicht ist.
// Kein Paket nötig – nur Node.js.
const fs = require('fs'), path = require('path');
// Ländernamen aus den Karten des Quiz (wenn auffindbar): QuizAbend/public/karten/*.json
const KARTEN = {};
for (const dir of [path.join(__dirname, '..', 'QuizAbend', 'public', 'karten'), path.join(__dirname, '..', 'quizabend', 'public', 'karten'), path.join(__dirname, '..', '..', 'public', 'karten')]) {
  try {
    for (const f of fs.readdirSync(dir)) if (f.endsWith('.json') && !KARTEN[f.slice(0, -5)]) {
      const m = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      KARTEN[m.name] = new Set(m.regions.flatMap(r => [r.id.toLowerCase(), r.n.toLowerCase()]));
    }
  } catch (_) {}
}
// im QuizAbend-Repo: fragen/ (inkl. Kopie des Fragen-Repos unter fragen/_repo) – im Fragen-Repo selbst: dessen Hauptordner
const DIR = fs.existsSync(path.join(__dirname, 'fragen')) ? path.join(__dirname, 'fragen') : __dirname;
const ARGS = process.argv.slice(2);
const BESTAND = ARGS.includes('--bestand');
const STICHTAGE = ARGS.includes('--stichtage');
// Stichtag im Text: „Stand 2025“, „Stand Mai 2025“, „Stand Ende 2024“ (REGELN.md, Stichtage) – ab 2 Kalenderjahren alt nachprüfen
const STAND = /\bStand(?:\s+(?:Anfang|Mitte|Ende|[A-ZÄÖÜ][a-zäöü]+))?\s+((?:19|20)\d\d)\b/;
const JAHR_JETZT = new Date().getFullYear(), STAND_ALT = 2;
const GEPRUEFT_TAGE = 365;   // "geprueft": so lange gilt eine Nachprüfung, bei der es nichts Neueres gab
const stichtage = [];   // { jahr, datei, where, geprueft }
const filter = ARGS.find(a => !a.startsWith('--')) || '';

// Erlaubte Felder (wie normalizeQuestion() im Server des QuizAbend-Repos liest) – unbekannte sind meist Tippfehler
// und würden sonst still ignoriert („schwierikeit“ → Frage gilt als leicht). Neues Feld: erst im QuizAbend-Repo, dann hier.
const FELDER = new Set(['frage', 'kategorie', 'schwierigkeit', 'info', 'zeit', 'geprueft',
  'antworten', 'schaetzen', 'zuordnen', 'reihenfolge', 'werbinich', 'behauptungen', 'karte', 'liste',
  'einheit', 'anzeige', 'jahr', 'toleranz', 'oben', 'unten', 'loesung', 'vorschlaege', 'top', 'ort', 'name', 'radius', 'land', 'naechster',
  'bild', 'bildnachweis', 'merken', 'ausschnitt', 'aufdecken', 'antwortbilder', 'antwortbildnachweise', 'audio', 'tonnachweis', 'start', 'dauer', 'pause', 'rueckwaerts', 'wiederholen', 'video', 'videonachweis', 'aufloesung', 'spotify',
  'bildquelle', 'tonquelle', 'videoquelle', 'antwortbildquellen']);   // die letzten vier liest nur „Medien holen“ (GitHub Actions)
const DATEIFELDER = new Set(['paket', 'fragen', 'stand', 'schwierigkeit']);
const abstand = (a, b) => {   // Levenshtein, für „meintest du …?“
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};
const unbekannt = (k, erlaubt) => {
  const best = [...erlaubt].map(f => [f, abstand(k.toLowerCase(), f)]).sort((x, y) => x[1] - y[1])[0];
  return `unbekanntes Feld "${k}"` + (best && best[1] <= 3 ? ` – meintest du "${best[0]}"?` : ' (Tippfehler? Erlaubte Felder: FORMAT.md)');
};
const bestand = [];   // je Datei: Zählung für --bestand

// Grenzen, damit Text auf Fernseher (720p) und Handy ohne Gedrängel passt
const LIMIT = {
  frage: [100, 160],      // ab 100 Zeichen Hinweis, ab 160 Fehler
  antwort: [45, 80],
  aussage: [90, 140],
  paar: [40, 70],
  info: [140, 200],       // „💡 Übrigens“ bei der Auflösung
};
// Wörter, die oft auf veraltende Fakten hindeuten (dann lieber Stichtag in die Frage: „Stand 2025“)
const ZEITWORT = /\b(aktuell\w*|derzeit\w*|zurzeit|momentan\w*|heute|heutig\w*|neueste\w*|jüngste\w*|amtierend\w*|bisher\w*|aller Zeiten|noch immer|immer noch)\b/i;
const MEDIA = { bild: ['bilder', /\.(jpe?g|png|gif|webp|svg)$/i], video: ['videos', /\.(mp4|m4v|webm|mov)$/i], audio: ['audio', /\.(mp3|m4a|aac|ogg|opus|wav)$/i] };

const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    if (e.isDirectory()) walk(f);
    else if (e.name.toLowerCase().endsWith('.json') && f.includes(filter)) files.push(f);
  }
})(DIR);

let errors = 0, warnings = 0, total = 0;
// Alle Top-Listen vorab einsammeln: Reihenfolge-Fragen sollen nicht dieselbe Rangliste noch einmal abfragen
// (REGELN.md, „Reihenfolge oder Top-Liste?“). Name (auch Aliase, klein) -> Fundstelle der Top-Liste
const topNamen = new Map(), alleDateien = [];
(function walk(d) {   // alle Dateien, auch wenn nur ein Teil geprüft wird
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    if (e.isDirectory()) walk(f); else if (e.name.toLowerCase().endsWith('.json')) alleDateien.push(f);
  }
})(DIR);
for (const file of alleDateien) {
  try {
    const r = JSON.parse(fs.readFileSync(file, 'utf8')), l = Array.isArray(r) ? r : r && r.fragen;
    (Array.isArray(l) ? l : []).forEach((q, i) => {
      if (!q || !Array.isArray(q.liste)) return;
      const wo = `${path.relative(DIR, file)} #${i + 1}`;
      q.liste.forEach(e => (Array.isArray(e) ? e : [e]).forEach(n => topNamen.set(String(n).toLowerCase().trim(), wo)));
    });
  } catch (_) {}
}
const seen = new Map();   // normalisierter Fragetext -> Fundstelle (Dubletten über alle Pakete)
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9äöüß]+/g, ' ').trim();
const len = s => [...String(s)].length;

for (const file of files.sort()) {
  const rel = path.relative(DIR, file), out = [];
  const err = (where, msg) => { out.push(`  ✗ ${where}: ${msg}`); errors++; };
  const warn = (where, msg) => { out.push(`  ⚠ ${where}: ${msg}`); warnings++; };
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.log(`\n${rel}\n  ✗ Datei ist kein gültiges JSON: ${e.message}`); errors++; continue; }
  const list = Array.isArray(raw) ? raw : raw && raw.fragen;
  if (!Array.isArray(list)) { console.log(`\n${rel}\n  ✗ es fehlt die Liste "fragen"`); errors++; continue; }
  if (!Array.isArray(raw) && !raw.paket) warn('Datei', 'kein "paket"-Name (dann gilt der Dateiname)');
  if (!Array.isArray(raw)) for (const k of Object.keys(raw)) if (!DATEIFELDER.has(k)) err('Datei', unbekannt(k, DATEIFELDER));
  const zahl = { datei: rel, fragen: list.length, s1: 0, s2: 0, s3: 0, Auswahl: 0, Schätzen: 0, Zuordnen: 0, Reihenfolge: 0, 'Richtig/falsch': 0, 'Wer bin ich': 0, Pin: 0, Land: 0, 'Top-Liste': 0,
    Bild: 0, Merkbild: 0, Ausschnitt: 0, Antwortbilder: 0, Ton: 0, Hörrätsel: 0, Video: 0, Spotify: 0, 'Schätzen mit Bild': 0 };
  bestand.push(zahl);
  const packLevel = !Array.isArray(raw) && raw.schwierigkeit;
  // Aktuelles/Jahresrückblick: "stand" (JJJJ-MM-TT) ist Pflicht; älter als 2 Monate → neu erzeugen (REGELN.md, Jahresrückblick)
  const stand = !Array.isArray(raw) && raw.stand;
  if (/^Aktuelles[\\/]/.test(rel) && !stand) err('Datei', 'Pakete unter „Aktuelles“ brauchen "stand": "JJJJ-MM-TT" (Tag der Erstellung)');
  if (stand) {
    const t = Date.parse(stand + 'T00:00:00Z');
    if (!/^\d{4}-\d\d-\d\d$/.test(stand) || isNaN(t)) err('Datei', `"stand" muss ein Datum JJJJ-MM-TT sein, nicht „${stand}“`);
    else {
      const tage = Math.floor((Date.now() - t) / 864e5);
      if (tage > 61) warn('Datei', `⏰ Stand ${stand} ist ${tage} Tage alt (über 2 Monate) – Fragen neu erzeugen: nur Ereignisse der letzten 12 Monate (REGELN.md, Jahresrückblick)`);
    }
  }
  let tfTrue = 0, tfAll = 0;
  // Wer oder was bin ich?: alle Lösungen der Datei zählen im Spiel als Vorschläge mit
  const werLoesungen = list.filter(q => q && q.werbinich !== undefined && q.loesung).map(q => String(q.loesung).trim());

  list.forEach((q, i) => {
    total++;
    const where = `#${i + 1}${q && q.frage ? ' „' + String(q.frage).slice(0, 45) + (len(q.frage) > 45 ? '…' : '') + '“' : ''}`;
    if (!q || typeof q !== 'object') return err(where, 'ist kein gültiger Eintrag');
    for (const k of Object.keys(q)) if (!FELDER.has(k)) err(where, unbekannt(k, FELDER));
    if (!q.frage) return err(where, 'das Feld "frage" fehlt');
    // für --bestand zählen
    const st = Number(q.schwierigkeit ?? packLevel ?? 1); if (st >= 1 && st <= 3) zahl['s' + st]++;
    const art = q.antworten !== undefined ? 'Auswahl' : q.schaetzen !== undefined ? 'Schätzen' : q.zuordnen !== undefined ? 'Zuordnen' : q.reihenfolge !== undefined ? 'Reihenfolge'
      : q.werbinich !== undefined ? 'Wer bin ich' : q.behauptungen !== undefined ? 'Richtig/falsch' : q.liste !== undefined ? 'Top-Liste' : q.karte !== undefined ? (q.land !== undefined ? 'Land' : 'Pin') : null;
    if (art) zahl[art]++;
    if (q.bild || q.bildquelle || q.antwortbilder || q.antwortbildquellen) zahl.Bild++;
    if (q.merken !== undefined) zahl.Merkbild++;
    if (q.antwortbilder || q.antwortbildquellen) zahl.Antwortbilder++;
    if (q.ausschnitt !== undefined) zahl.Ausschnitt++;
    if (q.audio || q.tonquelle) { zahl.Ton++; if (/^lesung-/.test(q.audio || '')) zahl.Hörrätsel++; }
    if (q.video || q.videoquelle) zahl.Video++;
    if (q.spotify) zahl.Spotify++;
    if (art === 'Schätzen' && (q.bild || q.bildquelle || q.video || q.videoquelle)) zahl['Schätzen mit Bild']++;
    const types = ['antworten', 'schaetzen', 'zuordnen', 'reihenfolge', 'werbinich', 'behauptungen', 'karte', 'liste'].filter(k => q[k] !== undefined);
    if (types.length !== 1) return err(where, types.length ? `mehrere Fragearten gleichzeitig (${types.join(', ')})` : 'es fehlt "antworten", "schaetzen", "zuordnen", "reihenfolge", "werbinich", "behauptungen", "karte" oder "liste"');

    // allgemein
    if (q.schwierigkeit === undefined && !(raw && raw.schwierigkeit)) warn(where, 'keine "schwierigkeit" (1, 2 oder 3) – zählt dann als 1');
    else if (q.schwierigkeit !== undefined && ![1, 2, 3].includes(q.schwierigkeit)) err(where, '"schwierigkeit" muss 1, 2 oder 3 sein');
    const fl = len(q.frage);
    if (fl > LIMIT.frage[1]) err(where, `Frage zu lang (${fl} Zeichen, max. ${LIMIT.frage[1]})`);
    else if (fl > LIMIT.frage[0]) warn(where, `Frage lang (${fl} Zeichen) – kürzer liest sich am Fernseher besser`);
    // "info": ein Satz zur Geschichte hinter der Antwort (erscheint bei der Auflösung)
    if (q.info !== undefined) {
      const il = typeof q.info === 'string' ? len(q.info.trim()) : 0;
      if (!il) err(where, '"info" muss ein Text sein');
      else if (il > LIMIT.info[1]) err(where, `"info" zu lang (${il} Zeichen, max. ${LIMIT.info[1]})`);
      else if (il > LIMIT.info[0]) warn(where, `"info" lang (${il} Zeichen) – ein, höchstens zwei kurze Sätze lesen sich am Fernseher besser`);
    }
    const sm = !/^Aktuelles[\\/]/.test(rel) && (STAND.exec(q.frage) || STAND.exec(typeof q.info === 'string' ? q.info : ''));
    if (sm) stichtage.push({ jahr: Number(sm[1]), datei: rel, where, geprueft: q.geprueft });
    // "geprueft": wann der Stichtag zuletzt nachgeschlagen wurde (nur für diese Prüfung, das Spiel ignoriert es)
    if (q.geprueft !== undefined) {
      const g = String(q.geprueft), d = new Date(g + 'T00:00:00Z');
      if (!/^\d{4}-\d\d-\d\d$/.test(g) || isNaN(d) || d.toISOString().slice(0, 10) !== g) err(where, '"geprueft" muss ein Datum sein, z. B. "2026-12-22"');
      else if (d - Date.now() > 864e5) err(where, `"geprueft" liegt in der Zukunft (${g})`);
      else if (!sm) warn(where, '"geprueft" ohne „(Stand JJJJ)“ in Frage oder "info" – wirkt nicht');
    }
    if (ZEITWORT.test(q.frage) && !/\b(19|20)\d\d\b/.test(q.frage)) warn(where, `„${q.frage.match(ZEITWORT)[0]}“ – veraltet die Antwort? Dann Stichtag in die Frage („Stand 2025“)`);
    const key = norm(q.frage) + '|' + norm(JSON.stringify(q.antworten || q.schaetzen || q.zuordnen || q.reihenfolge || q.werbinich || q.behauptungen || (q.liste && q.liste.slice(0, 5)) || [q.karte, q.ort, q.land])) + '|' + (q.spotify || q.audio || q.video || q.bild || JSON.stringify(q.antwortbilder || q.antwortbildquellen || ''));
    if (seen.has(key)) err(where, `doppelt – gleiche Frage steht schon in ${seen.get(key)}`); else seen.set(key, `${rel} #${i + 1}`);
    for (const [field, [sub, ext]] of Object.entries(MEDIA)) {
      if (!q[field]) continue;
      const name = String(q[field]), d = path.dirname(file);
      if (!ext.test(name)) err(where, `"${field}": Dateityp von „${name}“ wird nicht unterstützt`);
      else if (![path.join(d, name), path.join(d, sub, name)].some(f => fs.existsSync(f))) err(where, `"${field}": „${name}“ nicht gefunden (in den Ordner „${sub}“ neben der Datei legen)`);
    }
    if (q.merken !== undefined && !q.bild && !q.bildquelle) err(where, '"merken" braucht ein "bild"');
    // „Was passiert gleich?“: die letzten N Sekunden des Videos laufen erst vor der Auflösung
    if (q.aufloesung !== undefined) {
      if (!q.video && !q.videoquelle) err(where, '"aufloesung" braucht ein "video"');
      if (!(Number(q.aufloesung) >= 1 && Number(q.aufloesung) <= 30)) err(where, '"aufloesung" muss eine Sekundenzahl von 1 bis 30 sein');
      else if (q.videoquelle && Number(q.videoquelle.dauer) - Number(q.aufloesung) < 5) err(where, '"aufloesung" ist zu lang – vor der Frage blieben weniger als 5 Sekunden Video');
    }
    // Bildausschnitt: in der Frage nur ein Teil des Bilds (x, y, Breite, Höhe in %), bei der Auflösung das ganze
    if (q.ausschnitt !== undefined) {
      const a = Array.isArray(q.ausschnitt) ? q.ausschnitt.map(Number) : [];
      if (!q.bild && !q.bildquelle) err(where, '"ausschnitt" braucht ein "bild"');
      if (a.length !== 4 || !a.every(Number.isFinite)) err(where, '"ausschnitt" muss [x, y, Breite, Höhe] in Prozent des Bilds sein, z. B. [40, 20, 25, 25]');
      else if (a[0] < 0 || a[1] < 0 || a[2] < 5 || a[3] < 5 || a[0] + a[2] > 100.001 || a[1] + a[3] > 100.001) err(where, '"ausschnitt" muss im Bild liegen (x, y ab 0; Breite, Höhe mindestens 5; x + Breite und y + Höhe höchstens 100)');
      else if (a[2] > 70 && a[3] > 70) warn(where, '"ausschnitt" ist fast das ganze Bild – lohnt sich kaum');
      if (q.merken !== undefined) err(where, '"merken" geht nicht zusammen mit "ausschnitt"');
      if (q.karte !== undefined) warn(where, '"ausschnitt" bei Kartenfragen: das Bild ist dort sehr klein');
    }
    if (q.aufdecken !== undefined) {
      if (typeof q.aufdecken !== 'boolean') err(where, '"aufdecken" muss true oder false sein');
      if (q.aufdecken && q.ausschnitt === undefined) err(where, '"aufdecken" braucht einen "ausschnitt" (dort beginnt das Bild)');
    }
    // Antwortbilder: je Antwort ein Bild (Kacheln am Fernseher), Namen erst bei der Auflösung; "antwortbildquellen" holt „Medien holen“
    const BQ = ['commons', 'artic', 'nasa', 'ddb', 'tmdb'];
    if (q.antwortbilder !== undefined || q.antwortbildquellen !== undefined) {
      const n = Array.isArray(q.antworten) ? Math.min(q.antworten.length, 4) : 0;
      if (!n) err(where, '"antwortbilder" geht nur zusammen mit "antworten"');
      if (q.bild || q.bildquelle || q.video || q.videoquelle || q.audio || q.tonquelle || q.spotify) err(where, '"antwortbilder" geht nicht zusammen mit "bild", "video", "audio" oder "spotify"');
      if (q.antwortbildquellen !== undefined) {
        const l = q.antwortbildquellen;
        if (!Array.isArray(l) || l.length !== n || !l.every(bq => bq && typeof bq === 'object' && Object.keys(bq).length === 1 && BQ.includes(Object.keys(bq)[0])))
          err(where, `"antwortbildquellen" braucht je Antwort (${n}) ein Objekt wie bei "bildquelle", z. B. {"commons": "Datei.jpg"}`);
        if (q.antwortbilder === undefined) warn(where, '"antwortbildquellen" ohne "antwortbilder" – werden beim Push von GitHub Actions („Medien holen“) geholt');
        else if (q.antwortbildnachweise === undefined) err(where, '"antwortbildnachweise" fehlt (trägt „Medien holen“ automatisch ein)');
      }
      if (q.antwortbilder !== undefined) {
        const l = q.antwortbilder, d = path.dirname(file);
        if (!Array.isArray(l) || l.length !== n) err(where, `"antwortbilder" braucht genau ein Bild je Antwort (${n})`);
        else {
          if (new Set(l.map(String)).size !== l.length) err(where, '"antwortbilder": jedes Bild nur einmal');
          for (const name of l.map(String)) {
            if (!MEDIA.bild[1].test(name)) err(where, `"antwortbilder": Dateityp von „${name}“ wird nicht unterstützt`);
            else if (![path.join(d, name), path.join(d, 'bilder', name)].some(f => fs.existsSync(f))) err(where, `"antwortbilder": „${name}“ nicht gefunden (in den Ordner „bilder“ neben der Datei legen)`);
          }
        }
      }
    }
    if (q.antwortbildnachweise !== undefined) {
      const l = q.antwortbildnachweise, n = (q.antwortbilder || q.antwortbildquellen || []).length;
      if (q.antwortbilder === undefined && q.antwortbildquellen === undefined) err(where, '"antwortbildnachweise" braucht "antwortbilder"');
      else if (!Array.isArray(l) || l.length !== n || !l.every(t => typeof t === 'string' && len(t) <= 100)) err(where, `"antwortbildnachweise" braucht je Bild (${n}) einen Text bis 100 Zeichen`);
    }
    // Bilder aus freien Quellen: "bildquelle" → GitHub Actions („Medien holen“) lädt das Bild und trägt "bild" + "bildnachweis" ein
    if (q.bildquelle !== undefined) {
      const bq = q.bildquelle, keys = bq && typeof bq === 'object' ? Object.keys(bq) : [];
      if (keys.length !== 1 || !['commons', 'artic', 'nasa', 'ddb', 'tmdb'].includes(keys[0]))
        err(where, '"bildquelle" braucht genau eins von "commons" (Wikimedia Commons), "artic" (Art Institute of Chicago), "nasa" (NASA), "ddb" (Deutsche Digitale Bibliothek) oder "tmdb" (Filmposter, nur privat)');
      if (!q.bild) warn(where, '"bildquelle" ohne "bild" – wird beim Push von GitHub Actions („Medien holen“) geholt');
      else if (!q.bildnachweis) err(where, '"bildnachweis" fehlt (trägt „Medien holen“ automatisch ein)');
    }
    if (q.bildnachweis !== undefined && (typeof q.bildnachweis !== 'string' || len(q.bildnachweis) > 100)) err(where, '"bildnachweis" muss ein Text bis 100 Zeichen sein');
    // Töne aus Archiven: "tonquelle" → GitHub Actions („Medien holen“) lädt den Ton und trägt "audio" + "tonnachweis" ein
    if (q.tonquelle !== undefined) {
      const tq = q.tonquelle, keys = tq && typeof tq === 'object' ? Object.keys(tq).filter(k => !['urheber', 'ab', 'bis'].includes(k)) : [];
      if (keys.length !== 1 || !['tierstimmen', 'bbc', 'commons', 'ddb'].includes(keys[0]))
        err(where, '"tonquelle" braucht genau eins von "tierstimmen" (Tierstimmenarchiv Berlin), "bbc" (BBC Sound Effects), "commons" oder "ddb" (Deutsche Digitale Bibliothek)');
      if (tq && ((tq.ab !== undefined && !(Number(tq.ab) >= 0)) || (tq.bis !== undefined && !(Number(tq.bis) > (Number(tq.ab) || 0)))))
        err(where, '"tonquelle": "ab"/"bis" sind Sekunden in der Originalaufnahme, "bis" muss nach "ab" liegen');
      if (tq && tq.tierstimmen && !tq.urheber) err(where, '"tonquelle" mit "tierstimmen" braucht "urheber" (steht in der Deutschen Digitalen Bibliothek)');
      if (!q.audio) warn(where, '"tonquelle" ohne "audio" – wird beim Push von GitHub Actions („Medien holen“) geholt');
      else if (!q.tonnachweis) err(where, '"tonnachweis" fehlt (trägt „Medien holen“ automatisch ein)');
      if (q.dauer === undefined) warn(where, '"tonquelle": "dauer" setzen (Archivaufnahmen sind meist länger als nötig, 5–10 Sekunden reichen)');
    }
    // Videos aus Archiven: "videoquelle" → GitHub Actions („Medien holen“) lädt und schneidet das Video und trägt "video" ein
    if (q.videoquelle !== undefined) {
      const vq = q.videoquelle, keys = vq && typeof vq === 'object' ? Object.keys(vq).filter(k => !['start', 'dauer', 'ton'].includes(k)) : [];
      if (keys.length !== 1 || !['nasa', 'commons'].includes(keys[0])) err(where, '"videoquelle" braucht genau eine Quelle: "nasa" (NASA Image and Video Library) oder "commons" (Wikimedia Commons), dazu "start" und "dauer"');
      else if (!(Number(vq.dauer) >= 10 && Number(vq.dauer) <= 60)) err(where, '"videoquelle": "dauer" muss 10–60 Sekunden sein');
      if (vq && vq.ton !== undefined && typeof vq.ton !== 'boolean') err(where, '"videoquelle": "ton" muss true oder false sein (ohne Angabe: Video ohne Ton)');
      if (vq && vq.start !== undefined && !(Number(vq.start) >= 0)) err(where, '"videoquelle": "start" muss eine Sekundenzahl ab 0 sein');
      if (q.start !== undefined || q.dauer !== undefined) err(where, '"start"/"dauer" bei "videoquelle" in das Objekt schreiben – das Video wird beim Holen zugeschnitten');
      if (q.video && vq && vq.commons && !q.videonachweis) err(where, '"videonachweis" fehlt (trägt „Medien holen“ automatisch ein)');
      if (!q.video) warn(where, '"videoquelle" ohne "video" – wird beim Push von GitHub Actions („Medien holen“) geholt');
    }
    if (q.videonachweis !== undefined) {
      if (typeof q.videonachweis !== 'string' || len(q.videonachweis) > 100) err(where, '"videonachweis" muss ein Text bis 100 Zeichen sein');
      if (!q.video && !q.videoquelle) err(where, '"videonachweis" gehört zu einer Frage mit "video"');
    }
    if (q.tonnachweis !== undefined) {
      if (typeof q.tonnachweis !== 'string' || len(q.tonnachweis) > 100) err(where, '"tonnachweis" muss ein Text bis 100 Zeichen sein');
      if (!q.audio && !q.tonquelle) err(where, '"tonnachweis" gehört zu einer Frage mit "audio"');
    }
    // Spotify-Musikfrage: Song-Link, Ausschnitt läuft auf dem Spotify-Gerät
    if (q.spotify !== undefined) {
      if (!/(?:open\.spotify\.com\/(?:intl-\w+\/)?track\/|spotify:track:)[A-Za-z0-9]{22}/.test(String(q.spotify))) err(where, '"spotify" muss ein Link zu einem Song sein (Spotify: Song › Teilen › Link kopieren)');
      if (q.audio || q.video) err(where, '"spotify" geht nicht zusammen mit "audio" oder "video"');
      if (q.rueckwaerts) err(where, '"rueckwaerts" geht bei Spotify-Fragen nicht');
      if (q.dauer !== undefined && !(Number(q.dauer) > 0 && Number(q.dauer) <= 30)) err(where, '"dauer" muss bei Spotify-Fragen 1 bis 30 Sekunden sein');
      if (q.start !== undefined && !(Number(q.start) >= 0)) err(where, '"start" muss eine Sekundenzahl sein');
      if (!/(^|[\\/])Musik[\\/]Spotify\.json$/.test(rel)) warn(where, 'Spotify-Fragen gehören nach Musik/Spotify.json (Paket „Spotify“)');
    }

    // je Frageart
    if (q.antworten !== undefined) {
      const a = q.antworten;
      if (!Array.isArray(a) || a.length < 2) return err(where, '"antworten" braucht mindestens 2 Einträge (die richtige zuerst)');
      if (a.length > 4) err(where, `${a.length} Antworten – nur die ersten 4 werden benutzt`);
      else if (a.length < 4 && !(q.antwortbilder || q.antwortbildquellen)) warn(where, `nur ${a.length} Antworten – 4 sind Standard`);   // bei Antwortbildern sind 2 üblich („Welches ist echt?“)
      // gleich = bis auf Groß-/Kleinschreibung und Leerzeichen am Rand; Bindestrich, Akzente usw. zählen
      // (Rechtschreib-Fragen: „E-Mail“ / „E Mail“ / „Email“ sind verschiedene Antworten)
      if (new Set(a.map(x => String(x).trim().toLowerCase().replace(/\s+/g, ' '))).size !== a.length) err(where, 'zwei Antworten sind gleich');
      a.forEach(x => { const l = len(x); if (l > LIMIT.antwort[1]) err(where, `Antwort zu lang (${l} Zeichen): „${String(x).slice(0, 40)}…“`); else if (l > LIMIT.antwort[0]) warn(where, `Antwort lang (${l} Zeichen): „${String(x).slice(0, 40)}…“`); });
      if (a.some(x => /^(alle|keine) (der )?(genannten|antworten)/i.test(x))) warn(where, '„alle/keine der genannten“ – lieber vier echte Antworten');
    }
    if (q.schaetzen !== undefined) {
      const v = Number(String(q.schaetzen).replace(',', '.'));
      if (!isFinite(v)) err(where, '"schaetzen" muss eine Zahl sein');
      // wie im Spiel: „Jahr“ in der Frage + ganze Zahl (und keine Einheit wie m/kg) = Jahreszahl
      const year = q.jahr !== undefined ? !!q.jahr : /\bJahr\b/i.test(q.frage) && Number.isInteger(v) && !/^(m|km|g|kg|s|%)$/.test(q.einheit || '');
      if (!year && !q.einheit && !/^wie viele\b/i.test(q.frage)) warn(where, 'keine "einheit" – bei Schätzfragen hilft z. B. „m“, „km“, „Stück“');
      // Toleranz (±) nur, wenn angegeben (kein Standard, auch nicht bei Jahreszahlen). Aktuell nur bei Jahreszahlen üblich;
      // Ereignisse der letzten 50 Jahre bekommen höchstens ±2 (kleiner geht, macht's schwerer)
      if (q.toleranz !== undefined && q.toleranz !== false) {
        if (!(typeof q.toleranz === 'number' && q.toleranz >= 0)) err(where, '"toleranz" muss eine Zahl ab 0 sein');
        else if (!year) warn(where, '"toleranz" bei einer Schätzfrage ohne Jahreszahl – aktuell nur bei Jahreszahlen vorgesehen');
        else if (q.toleranz > 2 && !/v\.\s*Chr/i.test(q.frage) && v >= new Date().getFullYear() - 50)
          warn(where, `Ereignis der letzten 50 Jahre (${v}) – hier höchstens ±2 (weniger macht es schwerer)`);
      }
    }
    if (q.karte !== undefined) {
      // Geografie: "ort": [Breite, Länge] (Pin setzen) oder "land": Name (Land/Bundesland antippen)
      const map = String(q.karte).toLowerCase();
      if (!['welt', 'europa', 'deutschland'].includes(map)) err(where, '"karte" muss "welt", "europa" oder "deutschland" sein');
      if ((q.ort !== undefined) === (q.land !== undefined)) err(where, 'Kartenfrage braucht genau eins: "ort": [Breite, Länge] oder "land": "Name"');
      if (q.ort !== undefined) {
        const o = Array.isArray(q.ort) ? q.ort.map(Number) : [];
        if (o.length !== 2 || !(Math.abs(o[0]) <= 90) || !(Math.abs(o[1]) <= 180)) err(where, '"ort" muss [Breite, Länge] sein, z. B. [45.76, 4.84]');
        else {
          if (!q.name) warn(where, 'kein "name" – er steht bei der Auflösung am Ring auf der Karte');
          const box = { europa: [-24, 34, 44, 71], deutschland: [5.3, 47.2, 15.6, 55.1] }[map];
          if (box && !(o[1] >= box[0] && o[1] <= box[2] && o[0] >= box[1] && o[0] <= box[3])) err(where, `"ort" liegt außerhalb der Karte „${map}“ – Breite und Länge vertauscht?`);
        }
        if (q.toleranz !== undefined && !(Number(q.toleranz) > 0)) err(where, '"toleranz" muss eine Entfernung in km über 0 sein');
        if (q.radius !== undefined && !(Number(q.radius) > 0)) err(where, '"radius" muss eine Entfernung in km über 0 sein (bis dahin zählt der Pin als richtig)');
        // „Wer kommt am nächsten ran?“: kein Kreis – wer am nächsten dran ist, gewinnt
        if (q.naechster !== undefined && typeof q.naechster !== 'boolean') err(where, '"naechster" muss true oder false sein');
        if (q.naechster && q.radius !== undefined) err(where, '"naechster": true und "radius" passen nicht zusammen – bei „Wer kommt am nächsten ran?“ gibt es keinen Kreis');
      }
      if (q.naechster !== undefined && q.ort === undefined) err(where, '"naechster" gibt es nur bei Pin-Fragen (mit "ort")');
      if (q.land !== undefined && KARTEN[map] && !KARTEN[map].has(String(q.land).toLowerCase())) err(where, `„${q.land}“ gibt es auf der Karte „${map}“ nicht (Namen wie in der Karte, z. B. „Nordmazedonien“, „Moldau“)`);
    }
    if (q.zuordnen !== undefined) {
      if ((q.bild || q.bildquelle) && !q.merken) err(where, '"zuordnen" geht nicht mit einem Bild daneben (am Fernseher ist kein Platz) – als Merkbild ("merken") oder als Auswahlfrage stellen');
      const pairs = Array.isArray(q.zuordnen) ? q.zuordnen : Object.entries(q.zuordnen);
      if (pairs.length < 2 || pairs.length > 6) err(where, `"zuordnen" braucht 2 bis 6 Paare (hat ${pairs.length})`);
      else if (pairs.length < 3 || pairs.length > 5) warn(where, `${pairs.length} Paare – 3 bis 5 spielen sich am besten`);
      pairs.flat().forEach(x => { const l = len(x); if (l > LIMIT.paar[1]) err(where, `Begriff zu lang (${l} Zeichen): „${String(x).slice(0, 40)}…“`); else if (l > LIMIT.paar[0]) warn(where, `Begriff lang (${l} Zeichen): „${String(x).slice(0, 40)}…“`); });
      const L = pairs.map(p => norm(p[0])), R = pairs.map(p => norm(p[1]));
      if (new Set(L).size !== L.length || new Set(R).size !== R.length) err(where, 'ein Begriff kommt doppelt vor');
    }
    // ↕️ Reihenfolge: Begriffe in der richtigen Reihenfolge (oben = Platz 1), je Begriff optional ein Wert für die Auflösung
    if (q.reihenfolge !== undefined) {
      const items = (Array.isArray(q.reihenfolge) ? q.reihenfolge : []).map(x => Array.isArray(x) ? x : x && typeof x === 'object' ? [x.text, x.wert] : [x, null]);
      if (items.length < 3 || items.length > 6 || items.some(([t]) => t === undefined || t === null || String(t).trim() === ''))
        err(where, `"reihenfolge" braucht 3 bis 6 Begriffe in der richtigen Reihenfolge (hat ${items.length})`);
      else {
        if (items.length === 3) warn(where, '3 Begriffe – 4 bis 5 sind spannender (bei 3 trifft man zu oft durch Raten)');
        items.forEach(([t, w]) => {
          const l = len(t); if (l > LIMIT.paar[1]) err(where, `Begriff zu lang (${l} Zeichen): „${String(t).slice(0, 40)}…“`); else if (l > LIMIT.paar[0]) warn(where, `Begriff lang (${l} Zeichen): „${String(t).slice(0, 40)}…“`);
          if (w !== undefined && w !== null && len(w) > 20) warn(where, `Wert lang (${len(w)} Zeichen): „${w}“ – kurz halten (Jahr, Zahl mit Einheit)`);
        });
        const T = items.map(([t]) => norm(t));
        if (new Set(T).size !== T.length) err(where, 'ein Begriff kommt doppelt vor');
        const mitWert = items.filter(([, w]) => w !== undefined && w !== null && String(w).trim() !== '').length;
        const treffer = {};
        items.forEach(([t]) => { const wo = topNamen.get(String(t).toLowerCase().trim()); if (wo) (treffer[wo] = treffer[wo] || []).push(String(t)); });
        for (const [wo, namen] of Object.entries(treffer)) if (namen.length >= 3)
          warn(where, `${namen.length} Begriffe stehen auch in der Top-Liste ${wo} (${namen.join(', ')}) – eine Rangliste nur in einer Form (REGELN.md, „Reihenfolge oder Top-Liste?“)`);
        if (!mitWert) warn(where, 'keine Werte – bei der Auflösung hilft z. B. das Jahr: [["Rad", "um 3500 v. Chr."], …]');
        else if (mitWert < items.length) warn(where, `nur ${mitWert} von ${items.length} Begriffen haben einen Wert`);
      }
      for (const f of ['oben', 'unten']) if (q[f] !== undefined && !(typeof q[f] === 'string' && q[f].trim() && len(q[f]) <= 30)) err(where, `"${f}" muss ein kurzer Text sein (höchstens 30 Zeichen), z. B. "am größten"`);
    }
    for (const f of ['oben', 'unten']) if (q[f] !== undefined && q.reihenfolge === undefined) err(where, `"${f}" gibt es nur bei "reihenfolge"`);
    // 🕵️ Wer oder was bin ich?: Hinweise von schwer nach leicht, "loesung", "vorschlaege" (Antwort nur aus der Vorschlagsliste)
    if (q.werbinich !== undefined) {
      const H = Array.isArray(q.werbinich) ? q.werbinich.map(h => String(h == null ? '' : h).trim()) : [];
      if (H.length < 3 || H.length > 6 || H.some(h => !h)) err(where, `"werbinich" braucht 3 bis 6 Hinweise, vom schwersten zum leichtesten (hat ${H.length})`);
      else {
        if (H.length < 4) warn(where, `${H.length} Hinweise – 5 sind ideal (30 Sekunden, Punkte 1000 … 200)`);
        H.forEach((h, k) => { const l = len(h); if (l > 120) err(where, `Hinweis ${k + 1} zu lang (${l} Zeichen, höchstens 120)`); else if (l > 85) warn(where, `Hinweis ${k + 1} lang (${l} Zeichen) – bis 85 passt er in eine Zeile am Fernseher`); });
      }
      const L = String(q.loesung == null ? '' : q.loesung).trim();
      if (!L) err(where, '"loesung" fehlt (z. B. "Albert Einstein")');
      else if (len(L) > 40) err(where, '"loesung" zu lang (höchstens 40 Zeichen)');
      const V = q.vorschlaege === undefined ? [] : Array.isArray(q.vorschlaege) ? q.vorschlaege.map(v => String(v == null ? '' : v).trim()) : null;
      if (!V) err(where, '"vorschlaege" muss eine Liste sein');
      else {
        if (V.some(v => !v || len(v) > 40)) err(where, 'leerer oder zu langer Vorschlag (höchstens 40 Zeichen)');
        const K = V.map(norm);
        if (new Set(K).size !== K.length) err(where, 'ein Vorschlag kommt doppelt vor');
        const pool = new Set([L, ...V, ...werLoesungen].filter(Boolean).map(norm));
        if (pool.size < 15) warn(where, `nur ${pool.size} Vorschläge (mit den Lösungen der anderen „Wer bin ich?“-Fragen der Datei) – ab 15 verraten sie die Lösung nicht`);
      }
      // Verrät ein früher Hinweis schon den Namen?
      if (L && H.length >= 3) {
        const teile = norm(L).split(' ').filter(w => w.length >= 4);
        H.slice(0, -1).forEach((h, k) => { if (teile.some(w => (' ' + norm(h) + ' ').includes(' ' + w + ' '))) warn(where, `Hinweis ${k + 1} nennt die Lösung („${L}“) – höchstens im letzten Hinweis`); });
      }
    }
    for (const f of ['loesung']) if (q[f] !== undefined && q.werbinich === undefined) err(where, `"${f}" gibt es nur bei "werbinich"`);
    // 📋 Top-Liste: "liste" = Rangliste (Platz 1 zuerst), "top" = so viele zählen, "vorschlaege" = weitere Namen ohne Platz
    if (q.liste !== undefined) {
      const ent = x => (Array.isArray(x) ? x : [x]).map(v => String(v ?? '').trim());
      const L = Array.isArray(q.liste) ? q.liste.map(ent) : null, V = q.vorschlaege === undefined ? [] : Array.isArray(q.vorschlaege) ? q.vorschlaege.map(ent) : null;
      const top = q.top === undefined ? Math.min(30, L ? L.length : 0) : q.top;
      if (!L) err(where, '"liste" muss eine Liste sein (Platz 1 zuerst)');
      else if (!V) err(where, '"vorschlaege" muss eine Liste sein');
      else if (!(Number.isInteger(top) && top >= 5 && top <= 30)) err(where, '"top" muss eine ganze Zahl von 5 bis 30 sein');
      else if (L.length < top) err(where, `"liste" hat nur ${L.length} Einträge, "top" ist ${top}`);
      else if ([...L, ...V].some(e => !e.length || e.some(v => !v))) err(where, 'leerer Eintrag in "liste" oder "vorschlaege"');
      else {
        const alle = L.length + V.length;
        if (alle < 2 * top) err(where, `zu wenige Vorschläge: ${alle} – mindestens ${2 * top} (doppelt so viele wie "top"), sonst verraten die Vorschläge die Lösung`);
        else if (alle < 4 * top) warn(where, `${alle} Vorschläge bei Top ${top} – mehr (ab ${4 * top}) macht es schwerer, die Lösung aus den Vorschlägen zu erraten`);
        const key = w => String(w).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
        const gesehen = new Map();
        [...L, ...V].forEach((e, n) => e.forEach(w => { const k = key(w); if (gesehen.has(k) && gesehen.get(k) !== n) err(where, `„${w}“ kommt in "liste"/"vorschlaege" doppelt vor`); gesehen.set(k, n); }));
        [...L, ...V].forEach(e => { const l = len(e[0]); if (l > 28) warn(where, `Name lang (${l} Zeichen): „${e[0]}“ – passt am Fernseher kaum aufs Brett`); });
        if (!/\b(19|20)\d\d\b/.test(q.frage + ' ' + (q.info || ''))) warn(where, 'Top-Liste ohne Stichtag – Ranglisten ändern sich, Jahr in die Frage („Stand 2024“)');
      }
    }
    if (q.behauptungen !== undefined) {
      const raw2 = Array.isArray(q.behauptungen) ? q.behauptungen : Object.entries(q.behauptungen);
      const items = raw2.map(b => Array.isArray(b) ? b : b && typeof b === 'object' ? [b.text ?? b.behauptung, b.richtig] : [null, null]);
      if (items.length < 2 || items.length > 5 || items.some(([t, r]) => !t || typeof r !== 'boolean')) err(where, '"behauptungen" braucht 2 bis 5 Aussagen mit true/false');
      else {
        if (items.length !== 3) warn(where, `${items.length} Aussagen – 3 sind Standard`);
        items.forEach(([t]) => { const l = len(t); if (l > LIMIT.aussage[1]) err(where, `Aussage zu lang (${l} Zeichen)`); else if (l > LIMIT.aussage[0]) warn(where, `Aussage lang (${l} Zeichen)`); });
        tfTrue += items.filter(x => x[1]).length; tfAll += items.length;
      }
    }
  });
  if (tfAll >= 6 && (tfTrue / tfAll < 0.3 || tfTrue / tfAll > 0.7)) warn('Paket', `Richtig/Falsch unausgewogen: ${tfTrue} von ${tfAll} Aussagen stimmen – etwa die Hälfte ist besser`);
  if (!BESTAND || out.length) console.log(`\n${rel} (${list.length} Fragen)${out.length ? '\n' + out.join('\n') : '  ✓'}`);
}

// --bestand: Tabelle je Paket (Markdown) und Summen – statt Zahlen von Hand in CLAUDE.md zu pflegen
if (BESTAND) {
  const SP = ['Auswahl', 'Schätzen', 'Zuordnen', 'Reihenfolge', 'Richtig/falsch', 'Wer bin ich', 'Pin', 'Land', 'Top-Liste', 'Bild', 'Merkbild', 'Ausschnitt', 'Antwortbilder', 'Ton', 'Hörrätsel', 'Video', 'Spotify'];
  const pz = (a, b) => b ? Math.round(100 * a / b) + ' %' : '–';
  console.log('\n## Bestand (' + new Date().toISOString().slice(0, 10) + ')\n');
  console.log('| Paket | Fragen | leicht | mittel | schwer | ' + SP.join(' | ') + ' |');
  console.log('|---|' + '---:|'.repeat(4 + SP.length));
  const summe = { fragen: 0, s1: 0, s2: 0, s3: 0 };
  for (const z of bestand) {
    console.log(`| ${z.datei.replace(/\.json$/, '')} | ${z.fragen} | ${pz(z.s1, z.fragen)} | ${pz(z.s2, z.fragen)} | ${pz(z.s3, z.fragen)} | ` + SP.map(k => z[k] || '').join(' | ') + ' |');
    for (const k of ['fragen', 's1', 's2', 's3', ...SP, 'Schätzen mit Bild']) summe[k] = (summe[k] || 0) + (z[k] || 0);
  }
  console.log(`| **Summe** | **${summe.fragen}** | ${pz(summe.s1, summe.fragen)} | ${pz(summe.s2, summe.fragen)} | ${pz(summe.s3, summe.fragen)} | ` + SP.map(k => summe[k]).join(' | ') + ' |');
  const wenigLeicht = bestand.filter(z => z.fragen >= 10 && z.s1 / z.fragen < 0.295).map(z => `${path.basename(z.datei, '.json')} ${pz(z.s1, z.fragen)}`);
  console.log(`\nTon ${summe.Ton} (davon ${summe.Hörrätsel} Hörrätsel) · Video ${summe.Video} · Merkbilder ${summe.Merkbild} · Ausschnitt ${summe.Ausschnitt} · Antwortbilder ${summe.Antwortbilder} · Schätzen mit Bild/Video ${summe['Schätzen mit Bild']} · Reihenfolge ${summe.Reihenfolge} · Wer bin ich ${summe['Wer bin ich']} · Top-Listen ${summe['Top-Liste']}`);
  if (wenigLeicht.length) console.log(`Unter 30 % leichte Fragen (Ziel grob 40 %): ${wenigLeicht.join(', ')}`);
}

// Stichtage: im normalen Lauf nur eine Zeile, mit --stichtage die ganze Liste (älteste zuerst)
// Fällig = Stand alt und nicht in den letzten 12 Monaten nachgeprüft ("geprueft")
const istFaellig = t => JAHR_JETZT - t.jahr >= STAND_ALT && !(t.geprueft && Date.now() - new Date(t.geprueft) < GEPRUEFT_TAGE * 864e5);
const faellig = stichtage.filter(istFaellig);
if (STICHTAGE) {
  console.log(`\n## Stichtage (${stichtage.length}, ⏰ = ${STAND_ALT}+ Jahre alt: nachprüfen und Zahl + Jahr aktualisieren – gibt es nichts Neueres, Jahr lassen und "geprueft" mit Datum eintragen)\n`);
  for (const t of [...stichtage].sort((a, b) => a.jahr - b.jahr || a.datei.localeCompare(b.datei))) console.log(`  ${istFaellig(t) ? '⏰' : '  '} ${t.jahr}  ${t.datei} ${t.where}${t.geprueft ? ` (geprüft ${t.geprueft})` : ''}`);
} else if (faellig.length) console.log(`\n⏰ ${faellig.length} ${faellig.length === 1 ? 'Stichtag ist' : 'Stichtage sind'} ${STAND_ALT} Jahre oder älter – nachprüfen: node pruefen.js --stichtage`);

console.log(`\n${total} Fragen in ${files.length} Dateien geprüft: ${errors} Fehler, ${warnings} Hinweise.`);
process.exit(errors ? 1 : 0);
