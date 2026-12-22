// Fehlerprotokoll (⚙️ › 🛠️ System › 🩺 Fehler): unerwartete Fehler abfangen, statt mitten im Spiel abzustürzen.
// Die letzten Fehler stehen in fehler.json (übersteht einen Neustart, wird nicht committet).
// Test: node code-pruefung/absturz.js
'use strict';
const path = require('path');
const ablage = require('./ablage');

const FILE = path.join(__dirname, 'fehler.json');
const MAX = 20;
const NOTBREMSE = 1000;         // so viele Fehler in 10 s: Dauerschleife – dann lieber neu starten
let liste = ablage.laden(FILE);
if (!Array.isArray(liste)) liste = [];
let lage = () => '', timer = null, fenster = 0, zaehler = 0;

function speichern() {
  if (timer) return;
  timer = setTimeout(() => { timer = null; try { ablage.schreiben(FILE, JSON.stringify(liste, null, 1), { sicherung: false, sofort: false }); } catch (_) {} }, 500);
}
// Erste Stelle im eigenen Code, z. B. „server.js:1234“
const stelle = e => { const m = String((e && e.stack) || '').split('\n').slice(1).map(z => /([\w-]+\.js:\d+):\d+\)?$/.exec(z)).find(Boolean); return m ? m[1] : ''; };

function notieren(e, wo) {
  const text = String((e && e.message) || e).slice(0, 300), st = stelle(e);
  let bei = ''; try { bei = lage(); } catch (_) {}
  const alt = liste.find(x => x.text === text && x.stelle === st);
  if (alt) { alt.zahl++; alt.zeit = Date.now(); alt.bei = bei; liste.splice(liste.indexOf(alt), 1); liste.unshift(alt); }
  else liste.unshift({ zeit: Date.now(), text, stelle: st, wo: wo || '', bei, zahl: 1 });
  liste.length = Math.min(liste.length, MAX);
  if (!alt || alt.zahl % 100 === 0) console.error(`  🩺 Fehler abgefangen [uncaught] (${wo || '?'}${bei ? ', ' + bei : ''}):`, (e && e.stack) || e);
  speichern();
}

// aktuell: () => Text, wo das Spiel gerade ist. Erst aufrufen, wenn der Server läuft – Fehler beim Start sollen ihn beenden.
function abfangen(aktuell) {
  lage = aktuell || lage;
  const fang = wo => e => {
    const jetzt = Date.now();
    if (jetzt - fenster > 10000) { fenster = jetzt; zaehler = 0; }
    if (++zaehler > NOTBREMSE) { console.error('  🩺 Zu viele Fehler – Neustart'); process.exit(1); }
    notieren(e, wo);
  };
  process.on('uncaughtException', fang('Programm'));
  process.on('unhandledRejection', fang('Hintergrund'));
}

ablage.beiProblem(text => notieren(text, 'Speichern'));
module.exports = { notieren, abfangen, liste: () => liste };
