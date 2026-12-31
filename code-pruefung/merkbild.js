// Merkbild und Videofrage: Bild/Video ganz zeigen. Im Raster (.vwrap ist display: grid) gilt height: 100% nicht –
// ohne position: absolute wird alles, was höher als 16:9 ist, unten abgeschnitten (Silvester 2026).
// Aufruf: node code-pruefung/merkbild.js
'use strict';
const fs = require('fs'), path = require('path');
const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'tv.html'), 'utf8');
let fehler = 0;
for (const sel of ['.vwrap video', '.vwrap.flash img']) {
  const zeile = css.split('\n').find(z => z.trim().startsWith(sel + ' {')) || '';
  for (const soll of ['position: absolute', 'object-fit: contain']) {
    const ok = zeile.includes(soll); if (!ok) fehler++;
    console.log(`  ${ok ? '✓' : '✗'} ${sel}: ${soll}`);
  }
}
if (fehler) { console.log(`\n${fehler} Fehler`); process.exit(1); }
console.log('\nAlles in Ordnung.');
