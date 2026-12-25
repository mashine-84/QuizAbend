// 💾 Spielstände: bis zu 6 getrennte Runden (z. B. „Freunde“, „Arbeit“), wie Speicherplätze bei einem alten Konsolenspiel.
// Zu jedem gehören eigene Bestenliste, schon gespielte Fragen, Abend (Wrapped), Fragenplan/Team-Lampen und Spiel-Einstellungen.
// Platz 1 sind die Dateien im Hauptordner (so wie es sie schon immer gab – nichts muss umziehen), Platz 2–6 liegen in
// spielstaende/<Nr>/. Welcher geladen ist und wie sie heißen, steht in spielstaende.json. Nie committen.
// Test: node code-pruefung/spielstaende.js
'use strict';
const fs = require('fs'), path = require('path');
const ablage = require('./ablage');

const PLAETZE = 6, NAME_MAX = 20;
const FILE = path.join(__dirname, 'spielstaende.json'), ORDNER = path.join(__dirname, 'spielstaende');
const DATEIEN = ['einstellungen.json', 'verlauf.json', 'bestenliste.json', 'abend.json', 'pubquiz.json', 'laufend.json'];

const gueltig = nr => Number.isInteger(nr) && nr >= 1 && nr <= PLAETZE;
const pfad = (datei, nr = data.aktiv) => nr === 1 ? path.join(__dirname, datei) : path.join(ORDNER, String(nr), datei);
const sauber = name => String(name == null ? '' : name).replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
const save = () => ablage.schreiben(FILE, JSON.stringify(data, null, 1));

let data = { aktiv: 1, plaetze: {} };
{
  const d = ablage.laden(FILE);
  if (d && d.plaetze) data = { aktiv: gueltig(d.aktiv) ? d.aktiv : 1, plaetze: Object.fromEntries(Object.entries(d.plaetze).filter(([nr, s]) => gueltig(Number(nr)) && s && s.name)) };
  // Erster Start mit Hauptmenü: Was bisher gespielt wurde, ist Platz 1
  else if (['bestenliste.json', 'verlauf.json', 'abend.json'].some(f => fs.existsSync(pfad(f, 1)))) data.plaetze[1] = { name: 'Spielstand 1' };
}

const da = nr => !!data.plaetze[nr];
const aktiv = () => data.aktiv;
const name = () => (data.plaetze[data.aktiv] || {}).name || null;
function frei() { for (let nr = 1; nr <= PLAETZE; nr++) if (!da(nr)) return nr; return null; }
function vergeben(n, ausser) { const k = n.toLowerCase(); return Object.entries(data.plaetze).some(([nr, s]) => Number(nr) !== ausser && s.name.toLowerCase() === k); }
function dateienWeg(nr) {
  if (nr === 1) { for (const f of DATEIEN) for (const e of ['', '.bak', '.tmp', '.kaputt']) fs.rmSync(pfad(f, 1) + e, { force: true }); }
  else fs.rmSync(path.join(ORDNER, String(nr)), { recursive: true, force: true });
}

// Neuen Spielstand auf dem ersten freien Platz anlegen und zum geladenen machen. Rückgabe: { ok, text }
function neu(n) {
  n = sauber(n);
  const nr = frei();
  if (!n) return { ok: false, text: 'Bitte gib einen Namen ein.' };
  if (vergeben(n)) return { ok: false, text: 'So heißt schon ein Spielstand.' };
  if (!nr) return { ok: false, text: 'Alle Plätze sind belegt.' };
  dateienWeg(nr);
  if (nr > 1) fs.mkdirSync(path.join(ORDNER, String(nr)), { recursive: true });
  data.plaetze[nr] = { name: n, zuletzt: Date.now(), spiele: 0, avatare: [], pub: false };
  data.aktiv = nr; save();
  return { ok: true, nr };
}
function laden(nr) { data.aktiv = nr; save(); }
function umbenennen(nr, n) {
  n = sauber(n);
  if (!n) return { ok: false, text: 'Bitte gib einen Namen ein.' };
  if (vergeben(n, nr)) return { ok: false, text: 'So heißt schon ein Spielstand.' };
  data.plaetze[nr].name = n; save();
  return { ok: true };
}
// Löschen: erst aus dem Verzeichnis nehmen, dann die Dateien. War er geladen, rückt der zuletzt gespielte nach.
function loeschen(nr) {
  delete data.plaetze[nr];
  if (data.aktiv === nr) {
    const rest = Object.entries(data.plaetze).sort((a, b) => (b[1].zuletzt || 0) - (a[1].zuletzt || 0));
    data.aktiv = rest.length ? Number(rest[0][0]) : 1;
  }
  save(); dateienWeg(nr);
}
// Kurzinfo zum geladenen Spielstand merken (für die Liste im Hauptmenü). Gibt es noch keinen, wird Platz 1 angelegt.
function merken(info) {
  const alt = data.plaetze[data.aktiv];
  const s = { name: 'Spielstand ' + data.aktiv, ...alt, ...info };
  if (alt && JSON.stringify(alt) === JSON.stringify(s)) return;
  data.plaetze[data.aktiv] = s;
  save();
}
// Für Fernseher und Handy: 6 Plätze, leere sind null
function liste() {
  return Array.from({ length: PLAETZE }, (_, i) => {
    const s = data.plaetze[i + 1];
    return s ? { nr: i + 1, name: s.name, pub: !!s.pub, spiele: s.spiele || 0, zuletzt: s.zuletzt || null, avatare: s.avatare || [], aktiv: data.aktiv === i + 1 } : null;
  });
}

module.exports = { PLAETZE, NAME_MAX, pfad, da, aktiv, name, frei, neu, laden, umbenennen, loeschen, merken, liste };
