// Ewige Bestenliste: Siege, Podestplätze und Auszeichnungen über alle Spieleabende (bestenliste.json, je Spielstand eine – spielstaende.js).
// Spieler werden über ihren Namen wiedererkannt (Groß-/Kleinschreibung egal). Zurücksetzen: ⚙️ › 👥 Spieler.
// Teams aus dem Pub-Quiz stehen in einer eigenen Liste (teams = true), damit „Die Quizzlies“ nicht neben „Ben“ landen.
'use strict';
const path = require('path');
const ablage = require('./ablage');

let FILE = process.env.BESTENLISTE_FILE || path.join(__dirname, 'bestenliste.json');
const neu = () => ({ seit: new Date().toISOString(), spiele: 0, spieler: {}, teamSpiele: 0, teams: {} });
let data = neu();
function oeffnen(file) { FILE = file; const d = ablage.laden(FILE); data = d && d.spieler ? { teamSpiele: 0, teams: {}, ...d } : neu(); }
oeffnen(FILE);
const topf = teams => teams ? data.teams : data.spieler;
const save = () => { try { ablage.schreiben(FILE, JSON.stringify(data, null, 1)); } catch (e) { console.log('  Bestenliste nicht gespeichert:', e.message); } };
const key = name => String(name || '').trim().toLowerCase();

// Ein beendetes Spiel eintragen. ranking: [{ name, avatar, place }], awards: [{ name, title, icon }], serien: { name: längste Serie }
function eintragen(ranking, awards, serien, teams) {
  if (!ranking || ranking.length < 2) return false;   // allein zählt nicht
  if (teams) data.teamSpiele++; else data.spiele++;
  const T = topf(teams);
  const jetzt = new Date().toISOString();
  for (const p of ranking) {
    const k = key(p.name); if (!k) continue;
    const s = T[k] || (T[k] = { name: p.name, avatar: p.avatar, spiele: 0, siege: 0, zweite: 0, dritte: 0, preise: {}, serie: 0 });
    s.name = p.name; s.avatar = p.avatar; s.zuletzt = jetzt; s.spiele++;
    if (p.place === 1) s.siege++; else if (p.place === 2) s.zweite++; else if (p.place === 3) s.dritte++;
    s.serie = Math.max(s.serie || 0, (serien || {})[p.name] || 0);
  }
  for (const a of awards || []) {
    const s = T[key(a.name)]; if (!s) continue;
    const t = `${a.icon} ${a.title}`;
    s.preise[t] = (s.preise[t] || 0) + 1;
  }
  save();
  return true;
}

// Sortiert: Siege, dann 2./3. Plätze, dann Siegquote
function liste(teams) {
  return Object.values(topf(teams)).sort((a, b) => b.siege - a.siege || b.zweite - a.zweite || b.dritte - a.dritte
    || b.siege / b.spiele - a.siege / a.spiele || a.name.localeCompare(b.name, 'de'));
}
function info(teams) { return { seit: data.seit, spiele: teams ? data.teamSpiele : data.spiele, liste: liste(teams), teams: !!teams }; }
function von(name, teams) { return topf(teams)[key(name)] || null; }
function reset() { data = neu(); save(); }

// Kurzinfo fürs Hauptmenü: alle Spiele (auch Pub-Quiz) und die Avatare derer, die zuletzt dabei waren
function kurz() {
  const alle = [...Object.values(data.spieler), ...Object.values(data.teams)].sort((a, b) => String(b.zuletzt).localeCompare(String(a.zuletzt)));
  return { spiele: data.spiele + data.teamSpiele, avatare: [...new Set(alle.map(x => x.avatar))].slice(0, 3) };
}

module.exports = { eintragen, info, von, reset, oeffnen, kurz };
