// 💾 Speicher (SD-Karte): wie viel frei ist und was den Platz belegt – sichtbar am Handy (⚙️ › 💾 Speicher),
// damit ein volles Medium am Pi auffällt, ohne SSH. Misst beim Start und dann alle 10 Minuten im Hintergrund.
// Aufräumen löscht nur, was QuizAbend ohne root darf: Git-Zwischenspeicher (git gc) und alte Zeilen im WLAN-Protokoll;
// das Systemprotokoll (journald) nur, wenn die sudo-Regel aus setup.sh das erlaubt.
'use strict';
const fs = require('fs'), path = require('path');
const { execFile } = require('child_process');

const DIR = __dirname;
const GB = 1024 ** 3;
const GELB = 2 * GB, ROT = 0.5 * GB;            // unter 2 GB frei: gelb, unter 500 MB: rot (auch Hinweis am Fernseher)
const TAKT_MS = 10 * 60 * 1000;
// Zum Testen: SPEICHER_TEST='{"gesamt":16,"frei":1.6,"fragen":1.4,"musik":0.3,"protokolle":6.3}' (in GB)
const TEST = (() => { try { return process.env.SPEICHER_TEST ? JSON.parse(process.env.SPEICHER_TEST) : null; } catch (_) { return null; } })();

let stand = null, laeuft = null, letzteStufe = 'ok', beiWechsel = null;

const run = (cmd, args, opts) => new Promise(res => execFile(cmd, args, { timeout: 60000, ...opts }, (err, out, errOut) => res({ err, out: String(out || ''), errOut: String(errOut || '') })));

// Größe eines Ordners in Bytes (du; fehlt du, zählt Node selbst – langsamer, aber überall)
async function ordner(p) {
  if (!fs.existsSync(p)) return 0;
  const r = await run('du', ['-sk', p]);
  if (!r.err) { const kb = parseInt(r.out, 10); if (kb >= 0) return kb * 1024; }
  let sum = 0;
  const walk = d => { let l = []; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of l) { const f = path.join(d, e.name); try { if (e.isDirectory()) walk(f); else if (e.isFile()) sum += fs.statSync(f).size; } catch (_) {} } };
  walk(p);
  return sum;
}
const datei = f => { try { return fs.statSync(f).size; } catch (_) { return 0; } };

// Systemprotokoll (journald): „Archived and active journals take up 48.0M in the file system.“
// Ohne /var/log/journal liegt es nur im Arbeitsspeicher (nicht auf der Karte) → 0. Darf QuizAbend es nicht lesen → null („nicht messbar“).
async function journal() {
  if (process.platform !== 'linux' || !fs.existsSync('/var/log/journal')) return 0;
  const r = await run('journalctl', ['--disk-usage'], { timeout: 15000 });
  const m = /take up ([\d.]+)\s*([KMGT])?/i.exec(r.out + r.errOut);
  if (!m) return null;
  return parseFloat(m[1]) * ({ K: 1024, M: 1024 ** 2, G: GB, T: 1024 * GB }[(m[2] || '').toUpperCase()] || 1);
}

function platte() {
  try { const s = fs.statfsSync(DIR); return { gesamt: s.blocks * s.bsize, frei: s.bavail * s.bsize }; } catch (_) { return null; }
}

async function messen() {
  if (laeuft) return laeuft;
  laeuft = (async () => {
    let t;
    if (TEST) t = { gesamt: TEST.gesamt * GB, frei: TEST.frei * GB, fragen: (TEST.fragen || 0) * GB, musik: (TEST.musik || 0) * GB, protokolle: TEST.protokolle === null ? null : (TEST.protokolle || 0) * GB };
    else {
      const p = platte();
      if (!p) return (stand = null);
      const [fragen, musik, j] = await Promise.all([ordner(path.join(DIR, 'fragen')), ordner(path.join(DIR, 'sounds')), journal()]);
      t = { ...p, fragen, musik, protokolle: j === null ? null : j + datei(path.join(DIR, 'hotspot.log')) };
    }
    const belegt = Math.max(0, t.gesamt - t.frei);
    // „System & Programme“ = alles andere, was auf der Karte belegt ist
    t.system = Math.max(0, belegt - t.fragen - t.musik - (t.protokolle || 0));   // nicht messbare Protokolle stecken hier mit drin
    t.belegt = belegt;
    t.stufe = t.frei < ROT ? 'rot' : t.frei < GELB ? 'gelb' : 'ok';
    t.zeit = Date.now();
    if (t.stufe !== letzteStufe) {
      console.log(t.stufe === 'ok' ? `  💾 Speicher wieder in Ordnung: ${gbText(t.frei)} frei`
        : `  💾 ⚠️ Speicher ${t.stufe === 'rot' ? 'fast voll' : 'wird knapp'}: nur noch ${gbText(t.frei)} frei (Protokolle ${t.protokolle === null ? 'nicht messbar' : gbText(t.protokolle)})`);
      letzteStufe = t.stufe;
      if (beiWechsel) setImmediate(beiWechsel);
    }
    return (stand = t);
  })().finally(() => { laeuft = null; });
  return laeuft;
}

// unter 1 GB in MB, sonst GB mit einer Nachkommastelle (wie am Handy)
const gbText = b => b < GB ? (b < 1024 ** 2 ? '< 1 MB' : Math.round(b / 1024 ** 2) + ' MB') : (b / GB).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' GB';

// Aufräumen: nur Zwischenspeicher und Protokolle – Fragen, Bestenliste und Einstellungen bleiben
async function aufraeumen() {
  const vorher = stand ? stand.frei : (platte() || {}).frei || 0;
  const schritte = [];
  for (const d of [DIR, path.join(DIR, 'fragen', '_repo')]) {
    if (!fs.existsSync(path.join(d, '.git'))) continue;
    const r = await run('git', ['gc', '--prune=now', '--quiet'], { cwd: d, timeout: 180000 });
    schritte.push((d === DIR ? 'Programm' : 'Fragen') + (r.err ? ': Git-Aufräumen ging nicht' : ': Git aufgeräumt'));
  }
  // WLAN-Protokoll auf die letzten 500 Zeilen kürzen
  const log = path.join(DIR, 'hotspot.log');
  try { const z = fs.readFileSync(log, 'utf8').split('\n'); if (z.length > 500) { fs.writeFileSync(log, z.slice(-500).join('\n')); schritte.push('WLAN-Protokoll gekürzt'); } } catch (_) {}
  // Systemprotokoll: braucht die sudo-Regel aus setup.sh (sonst still überspringen)
  if (process.platform === 'linux') {
    const r = await run('sudo', ['-n', '/usr/bin/journalctl', '--vacuum-size=100M'], { timeout: 60000 });
    schritte.push(r.err ? 'Systemprotokoll: nicht erlaubt (das System begrenzt es selbst)' : 'Systemprotokoll auf 100 MB gekürzt');
  }
  const t = await messen();
  const gewonnen = t ? Math.max(0, t.frei - vorher) : 0;
  console.log(`  💾 Aufgeräumt: ${gbText(gewonnen)} gewonnen (${schritte.join(', ')})`);
  return { ok: true, gewonnen, schritte, speicher: info() };
}

function info() {
  if (!stand) return null;
  const s = stand;
  return { gesamt: s.gesamt, frei: s.frei, belegt: s.belegt, stufe: s.stufe, zeit: s.zeit,
    teile: [['System & Programme', s.system], ['Fragen (Bilder & Töne)', s.fragen], ['Musik & Sounds', s.musik], ['Protokolle', s.protokolle]] };
}

function starten(cb) { beiWechsel = cb || null; messen(); setInterval(messen, TAKT_MS).unref(); }

module.exports = { starten, messen, aufraeumen, info, stufe: () => stand && stand.stufe, GELB, ROT };
