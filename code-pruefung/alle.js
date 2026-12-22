// Alle Prüfungen auf einmal, parallel (jede startet ihren eigenen Server auf eigenem Port in einer Kopie).
// Aufruf: node code-pruefung/alle.js            alles (gut 3 Minuten)
//         node code-pruefung/alle.js hue wer    nur Prüfungen, deren Name „hue“ oder „wer“ enthält
// Neue Prüfung: einfach als code-pruefung/<name>.js ablegen – läuft hier und auf GitHub automatisch mit.
// Bedingung: Exit-Code 1 bei Fehlern, Port aus TEST_PORT (Muster: Number(process.env.TEST_PORT || 3900) + …).
'use strict';
const fs = require('fs'), path = require('path');
const { spawn } = require('child_process');

const GLEICHZEITIG = Number(process.env.GLEICHZEITIG) || 8;   // die meisten warten nur auf Timer im Spiel
const MAX_MS = 8 * 60e3;
const LANGSAM = ['aufloesungsvideo', 'topliste', 'handys-weg', 'werbinich', 'techniktest', 'wrapped'];   // zuerst, damit am Ende nichts nachläuft

const filter = process.argv.slice(2);
const namen = fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && f !== path.basename(__filename)).map(f => f.slice(0, -3))
  .filter(n => !filter.length || filter.some(x => n.includes(x)));
const rang = n => { const i = LANGSAM.indexOf(n); return i < 0 ? LANGSAM.length : i; };
namen.sort((a, b) => rang(a) - rang(b) || a.localeCompare(b));
if (!namen.length) { console.log('Keine passende Prüfung gefunden.'); process.exit(1); }

const rot = [], beginn = Date.now(), sek = t => ((Date.now() - t) / 1000).toFixed(0) + ' s';
function eine(name, nr) {
  return new Promise(fertig => {
    const t = Date.now(); let log = '', zuLang = false;
    const p = spawn(process.execPath, [path.join(__dirname, name + '.js')], { env: { ...process.env, TEST_PORT: String(20000 + nr * 10) } });
    const uhr = setTimeout(() => { zuLang = true; p.kill(); }, MAX_MS);
    p.stdout.on('data', d => { log += d; }); p.stderr.on('data', d => { log += d; });
    p.on('close', code => {
      clearTimeout(uhr);
      if (zuLang) log += `\nAbgebrochen: länger als ${MAX_MS / 60e3} Minuten`;
      const gut = code === 0 && !zuLang;
      console.log(`${gut ? '✓' : '✗'} ${name} (${sek(t)})`);
      if (!gut) rot.push({ name, log });
      fertig();
    });
  });
}

(async () => {
  let nr = 0;
  await Promise.all(Array.from({ length: Math.min(GLEICHZEITIG, namen.length) }, async () => { while (nr < namen.length) { const i = nr++; await eine(namen[i], i); } }));
  for (const { name, log } of rot) {
    console.log(`\n========== ✗ ${name} ==========\n${log.slice(-6000)}`);
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=Prüfung ${name}::${(log.match(/^.*✗.*$/m) || ['fehlgeschlagen'])[0].trim()}`);
  }
  console.log(rot.length ? `\n${rot.length} von ${namen.length} Prüfungen rot: ${rot.map(r => r.name).join(', ')}` : `\nAlle ${namen.length} Prüfungen grün (${sek(beginn)}).`);
  process.exit(rot.length ? 1 : 0);
})();
