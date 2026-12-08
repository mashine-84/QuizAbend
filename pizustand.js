// 🌡️ Temperatur des Pi: Temperatur, Takt und „bremst sich“ (throttled) – sichtbar am Handy (⚙️ › 🛠️ System),
// damit man ohne SSH sieht, ob der Pi zu heiß wird (z. B. nach dem Übertakten oder hinter dem Fernseher).
// Misst alle 10 Sekunden mit vcgencmd; fehlt das, nur die Temperatur aus /sys. Am PC: „nicht messbar“.
// Merkt sich 30 Minuten Verlauf, den Höchstwert und wie oft (und ab welcher Frage) der Pi seit dem Start gebremst hat.
'use strict';
const fs = require('fs');
const { execFile } = require('child_process');

const TAKT_MS = Number(process.env.PI_TEST_MS) || 10000;
const VERLAUF_MS = 30 * 60 * 1000;
const PUNKTE = 60;                    // Verlauf fürs Handy: 60 Punkte (je 30 s der höchste Wert)
const WARM = 70, HEISS = 80;          // ab 80 °C bremst der Pi (Raspberry Pi 3/4)
// Normaltakt je Modell (MHz) – damit „übertaktet“ angezeigt werden kann
const NORMAL = [[/Pi 5/, 2400], [/Pi 4/, 1500], [/Pi 3 Model B Plus|Pi 3 Model A Plus/, 1400], [/Pi 3/, 1200], [/Zero 2/, 1000]];
// Zum Testen: PI_TEST='{"temp":[58,81],"takt":[1300,926],"throttled":["0x0","0x20002"],"armFreq":1300,"modell":"Raspberry Pi 3 Model B Rev 1.2"}'
// (Listen werden Messung für Messung abgearbeitet, der letzte Wert bleibt stehen; PI_TEST_MS verkürzt den Takt)
const TEST = (() => { try { return process.env.PI_TEST ? JSON.parse(process.env.PI_TEST) : null; } catch (_) { return null; } })();

let stand = null, verlauf = [], hoechst = null, gebremst = { anzahl: 0, erste: null, letzte: null, vorStart: false }, strom = { jetzt: false, mal: false };
let warBremse = false, frageFn = null, modell = '', armFreq = null, schritt = 0, laeuft = false;

const run = (cmd, args) => new Promise(res => execFile(cmd, args, { timeout: 5000 }, (err, out) => res(err ? null : String(out || ''))));
const testWert = k => { const v = TEST[k]; return Array.isArray(v) ? v[Math.min(schritt, v.length - 1)] : v; };

async function lesen() {
  if (TEST) return { temp: testWert('temp'), takt: testWert('takt'), throttled: testWert('throttled') != null ? parseInt(testWert('throttled'), 16) : null };
  const [t, f, th] = await Promise.all([run('vcgencmd', ['measure_temp']), run('vcgencmd', ['measure_clock', 'arm']), run('vcgencmd', ['get_throttled'])]);
  let temp = t && /temp=([\d.]+)/.exec(t) ? parseFloat(/temp=([\d.]+)/.exec(t)[1]) : null;
  if (temp == null) try { temp = parseInt(fs.readFileSync('/sys/class/thermal/thermal_zone0/temp', 'utf8'), 10) / 1000; } catch (_) {}
  let takt = f && /=(\d+)/.exec(f) ? Math.round(parseInt(/=(\d+)/.exec(f)[1], 10) / 1e6) : null;
  if (takt == null) try { takt = Math.round(parseInt(fs.readFileSync('/sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq', 'utf8'), 10) / 1000); } catch (_) {}
  const throttled = th && /=0x([0-9a-f]+)/i.exec(th) ? parseInt(/=0x([0-9a-f]+)/i.exec(th)[1], 16) : null;
  return { temp: Number.isFinite(temp) ? temp : null, takt: Number.isFinite(takt) ? takt : null, throttled };
}

async function messen() {
  if (laeuft) return; laeuft = true;
  try {
    const m = await lesen(); schritt++;
    const zeit = Date.now();
    if (m.temp != null) {
      verlauf.push([zeit, m.temp]);
      verlauf = verlauf.filter(([z]) => zeit - z <= VERLAUF_MS);
      if (!hoechst || m.temp >= hoechst.temp || zeit - hoechst.zeit > VERLAUF_MS) {
        // Höchstwert der letzten 30 Minuten (fällt er aus dem Fenster, neu bestimmen)
        hoechst = verlauf.reduce((a, [z, t]) => !a || t >= a.temp ? { temp: t, zeit: z } : a, null);
      }
    }
    // get_throttled: Bit 0 Unterspannung jetzt, 1 Takt gedeckelt jetzt, 2 gebremst jetzt, 3 Temperaturgrenze jetzt;
    // Bit 16–19 dasselbe „seit dem Start des Pi“
    const th = m.throttled;
    const bremse = th != null ? (th & 0xE) !== 0 : m.temp != null && m.temp >= HEISS;
    if (th != null) {
      strom = { jetzt: (th & 0x1) !== 0, mal: (th & 0x10000) !== 0 };
      if (!stand && (th & 0xE0000) && !bremse) gebremst.vorStart = true;   // schon gebremst, bevor QuizAbend lief
    }
    if (bremse && !warBremse) {
      const wann = { zeit, frage: frageFn ? frageFn() : null };
      gebremst.anzahl++; gebremst.letzte = wann; if (!gebremst.erste) gebremst.erste = wann;
    }
    warBremse = bremse;
    stand = { zeit, temp: m.temp, takt: m.takt, throttled: th, bremst: bremse };
  } finally { laeuft = false; }
}

function stufe() {
  if (!stand || stand.temp == null) return null;
  return stand.bremst || stand.temp >= HEISS ? 'heiss' : stand.temp >= WARM ? 'warm' : 'ok';
}
const normalTakt = () => { const n = NORMAL.find(([re]) => re.test(modell)); return n ? n[1] : null; };

// Verlauf für das Handy: höchstens 60 Punkte, je Abschnitt der höchste Wert (Spitzen sollen sichtbar bleiben)
function kurve() {
  if (!verlauf.length) return [];
  const ende = verlauf[verlauf.length - 1][0], schrittMs = VERLAUF_MS / PUNKTE, out = [];
  for (let i = 0; i < PUNKTE; i++) {
    const von = ende - VERLAUF_MS + i * schrittMs, bis = von + schrittMs;
    const w = verlauf.filter(([z]) => z > von && z <= bis).map(([, t]) => t);
    out.push(w.length ? Math.max(...w) : null);
  }
  return out;
}

function info() {
  if (!stand) return null;
  if (stand.temp == null) return { messbar: false };
  return {
    messbar: true, zeit: stand.zeit, temp: Math.round(stand.temp * 10) / 10, takt: stand.takt, bremst: stand.bremst, stufe: stufe(),
    maxTakt: armFreq, normalTakt: normalTakt(), throttledBekannt: stand.throttled != null,
    hoechst, verlauf: kurve(), gebremst, strom, WARM, HEISS,
  };
}

async function starten(opts) {
  frageFn = (opts && opts.frage) || null;
  if (TEST) { modell = TEST.modell || ''; armFreq = TEST.armFreq || null; }
  else {
    try { modell = fs.readFileSync('/proc/device-tree/model', 'utf8').replace(/\0/g, ''); } catch (_) {}
    const a = await run('vcgencmd', ['get_config', 'arm_freq']);
    armFreq = a && /=(\d+)/.exec(a) ? parseInt(/=(\d+)/.exec(a)[1], 10) : null;
  }
  await messen();
  setInterval(messen, TAKT_MS).unref();
}

module.exports = { starten, messen, info, stufe };
