// Dateien sicher speichern: Wird beim Schreiben der Stecker gezogen, bleibt der alte Stand erhalten.
// Geschrieben wird erst <datei>.tmp, dann mit einem Schritt ausgetauscht (rename). Der vorige Stand bleibt als <datei>.bak.
// Ist eine Datei trotzdem beschädigt, wird die Sicherung geladen; die beschädigte Fassung bleibt als <datei>.kaputt liegen.
// Test: node code-pruefung/ablage.js
'use strict';
const fs = require('fs'), path = require('path');

let melder = null;
const wartend = [];   // Meldungen, bevor das Fehlerprotokoll bereit ist (Module laden ihre Dateien beim Start)
const melden = text => { console.log('  💾 ' + text); if (melder) melder(text); else wartend.push(text); };
function beiProblem(cb) { melder = cb; wartend.splice(0).forEach(cb); }

const lesen = f => JSON.parse(fs.readFileSync(f, 'utf8'));

// Inhalt der Datei oder null (gibt es nicht bzw. nicht zu retten)
function laden(file) {
  try { return lesen(file); }
  catch (e) {
    if (e.code === 'ENOENT') return null;   // gibt es noch nicht oder wurde bewusst gelöscht – keine alte Sicherung zurückholen
    const name = path.basename(file);
    if (e.code) { melden(`${name} lässt sich nicht lesen (${e.code})`); return null; }
    try { fs.copyFileSync(file, file + '.kaputt'); fs.chmodSync(file + '.kaputt', 0o600); } catch (_) {}
    let alt;
    try { alt = lesen(file + '.bak'); }
    catch (_) { melden(`${name} war beschädigt und es gibt keine Sicherung – beginnt neu`); return null; }
    try { schreiben(file, JSON.stringify(alt, null, 1), { sicherung: false }); } catch (_) {}
    melden(`${name} war beschädigt – letzte Sicherung geladen`);
    return alt;
  }
}

// text schreiben. sicherung: vorigen Stand als .bak behalten (bei Zugangsdaten aus, damit Gelöschtes wirklich weg ist).
// sofort: warten, bis alles auf der SD-Karte ist – aus bei Dateien, die mitten im Spiel geschrieben werden (kann kurz bremsen).
function schreiben(file, text, { sicherung = true, sofort = true, mode } = {}) {
  const tmp = file + '.tmp';
  if (mode === undefined) { try { mode = fs.statSync(file).mode & 0o777; } catch (_) { mode = 0o644; } }
  try {
    const fd = fs.openSync(tmp, 'w', mode);
    try { fs.writeFileSync(fd, text); if (sofort) fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.chmodSync(tmp, mode);
    if (sicherung && fs.existsSync(file)) {
      try { fs.rmSync(file + '.bak', { force: true }); fs.linkSync(file, file + '.bak'); }
      catch (_) { try { fs.copyFileSync(file, file + '.bak'); } catch (_) {} }   // Dateisystem ohne Hardlinks
    }
    fs.renameSync(tmp, file);
  } catch (e) { try { fs.rmSync(tmp, { force: true }); } catch (_) {} throw e; }
  if (sofort) { try { const d = fs.openSync(path.dirname(file), 'r'); try { fs.fsyncSync(d); } finally { fs.closeSync(d); } } catch (_) {} }   // Windows kann das nicht
}

module.exports = { laden, schreiben, beiProblem };
