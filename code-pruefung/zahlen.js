// Zahlen am Fernseher und Handy (fmt): deutsches Komma, höchstens 3 Nachkommastellen, keine Rechenreste.
// Aufruf: node code-pruefung/zahlen.js
'use strict';
const fs = require('fs'), path = require('path');
let fehler = 0;
for (const datei of ['tv.html', 'play.html']) {
  const m = /^const fmt = (.+);$/m.exec(fs.readFileSync(path.join(__dirname, '..', 'public', datei), 'utf8'));
  const fmt = m ? eval(m[1]) : () => 'fmt nicht gefunden';
  for (const [n, soll] of [[9.38 - 7.32, '2,06'], [7.42 - 7.32, '0,1'], [0.1 + 0.2, '0,3'], [42.195, '42,195'], [3.5, '3,5'], [-1.5, '-1,5'], [10 / 3, '3,333'], [0, '0'], [1989, '1989'], [12345.5, '12.345,5'], [2850000, '2.850.000']]) {
    const ist = fmt(n), ok = ist === soll; if (!ok) fehler++;
    console.log(`  ${ok ? '✓' : '✗'} ${datei}: ${n} → ${ist}${ok ? '' : ` (soll ${soll})`}`);
  }
}
if (fehler) { console.log(`\n${fehler} Fehler`); process.exit(1); }
console.log('\nAlles in Ordnung.');
