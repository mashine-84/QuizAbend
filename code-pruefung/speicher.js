// 💾 Speicher (SD-Karte): Messen, Stufen (ok / gelb unter 2 GB / rot unter 500 MB), Hinweis am Fernseher, Aufräumen, Rechte.
// Aufruf: node code-pruefung/speicher.js   (läuft auch in der GitHub-Prüfung). Ändert nichts am Projekt selbst.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fehler = 0;
const ok = (bed, text) => { console.log((bed ? '  ✓ ' : '  ✗ ') + text); if (!bed) fehler++; };
const GB = 1024 ** 3;

const OHNE = new Set(['.git', 'node_modules', 'einstellungen.json', 'verlauf.json', 'bestenliste.json', 'meldungen.json', 'hue.json', 'fragen-quelle.json', '.fragen-key', '.fragen-key.pub', '.fragen-known_hosts', '_repo']);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'quizabend-'));
fs.cpSync(ROOT, TMP, { recursive: true, filter: src => !OHNE.has(path.basename(src)) && !src.startsWith(path.join(ROOT, 'code-pruefung')) });

// Server mit (oder ohne) vorgegebenen Speicherwerten starten
async function mitServer(test, fn) {
  const PORT = Number(process.env.TEST_PORT || 3900) + Math.floor(Math.random() * 9), B = 'http://127.0.0.1:' + PORT;
  let log = '', beendet = false;
  const env = { ...process.env, PORT: String(PORT), NO_BROWSER: '1' };
  if (test) env.SPEICHER_TEST = JSON.stringify(test); else delete env.SPEICHER_TEST;
  const srv = spawn(process.execPath, ['server.js'], { cwd: TMP, env });
  srv.stdout.on('data', d => { log += d; }); srv.stderr.on('data', d => { log += d; });
  srv.on('exit', code => { beendet = true; if (code) log += `\n[Server beendet mit Code ${code}]`; });
  const post = (p, b) => fetch(B + p, { method: 'POST', body: JSON.stringify(b) }).then(r => r.json().then(d => [r.status, d]));
  const tv = { view: null }, ctl = new AbortController();
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/pakete'); break; } catch (_) { await sleep(100); } }
    fetch(B + '/events?role=tv', { signal: ctl.signal }).then(async r => {
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true });
        let k; while ((k = buf.indexOf('\n\n')) >= 0) { const l = buf.slice(0, k).split('\n').find(x => x.startsWith('data: ')); buf = buf.slice(k + 2); if (l) try { tv.view = JSON.parse(l.slice(6)); } catch (_) {} } }
    }).catch(() => {});
    // Messen läuft im Hintergrund (du, journalctl) – kurz warten, bis ein Stand da ist
    let sp = null;
    for (let i = 0; i < 100 && !sp; i++) { sp = ((await (await fetch(B + '/api/pakete')).json()).system || {}).speicher; if (!sp) await sleep(100); }
    await fn({ B, post, tv, sp, pakete: async () => (await (await fetch(B + '/api/pakete')).json()).system.speicher });
  } catch (e) { ok(false, 'Unerwarteter Fehler im Test: ' + (e.stack || e)); }
  ctl.abort();
  const absturz = /(TypeError|ReferenceError|SyntaxError|RangeError|Unhandled|uncaught)/i.test(log) || beendet;
  ok(!absturz, 'Keine Fehler im Server-Protokoll');
  if (absturz) console.log('\n--- Server-Protokoll ---\n' + log.slice(-3000));
  srv.kill();
  return log;
}

(async () => {
  console.log('Echte Messung:');
  await mitServer(null, async ({ sp }) => {
    ok(sp && sp.gesamt > 0 && sp.frei > 0 && sp.frei <= sp.gesamt, 'Gesamt und frei gemessen' + (sp ? ` (${(sp.frei / GB).toFixed(1)} von ${(sp.gesamt / GB).toFixed(1)} GB frei)` : ''));
    ok(sp && sp.teile.length === 4 && sp.teile.every(([n, w], i) => typeof n === 'string' && (w >= 0 || i === 3 && w === null)), 'Aufteilung: System, Fragen, Musik, Protokolle');
    ok(sp && sp.teile[1][1] > 0 && sp.teile[2][1] > 0, 'Fragen (Technik-Test) und Musik belegen Platz');
    ok(sp && Math.abs(sp.teile.reduce((a, [, w]) => a + (w || 0), 0) - sp.belegt) < 1024 * 1024 || (sp && sp.teile[0][1] === 0), 'Aufteilung ergibt zusammen „belegt“');
    ok(sp && ['ok', 'gelb', 'rot'].includes(sp.stufe) && sp.zeit > 0, 'Stufe und Zeit der Messung');
  });

  console.log('\nGenug Platz:');
  await mitServer({ gesamt: 24, frei: 15.9, fragen: 1.4, musik: 0.3, protokolle: 0.2 }, async ({ sp, tv }) => {
    ok(sp && sp.stufe === 'ok', 'Stufe ok bei 15,9 GB frei');
    ok(sp && Math.abs(sp.teile[0][1] / GB - 6.2) < 0.01, 'System & Programme = belegt minus der Rest (6,2 GB)');
    await sleep(300);
    ok(tv.view && tv.view.speicherKnapp === null, 'Kein Hinweis am Fernseher');
  });

  console.log('\nProtokolle nicht messbar:');
  await mitServer({ gesamt: 14, frei: 6.1, fragen: 0.15, musik: 0.002, protokolle: null }, async ({ sp }) => {
    ok(sp && sp.teile[3][1] === null, 'Protokolle: null statt einer falschen 0');
    ok(sp && Math.abs(sp.teile[0][1] / GB - (14 - 6.1 - 0.15 - 0.002)) < 0.01, 'Sie zählen unter „System & Programme“ mit');
  });

  console.log('\nWird knapp (gelb):');
  await mitServer({ gesamt: 16, frei: 1.6, fragen: 1.4, musik: 0.3, protokolle: 6.3 }, async ({ sp, tv }) => {
    ok(sp && sp.stufe === 'gelb', 'Stufe gelb unter 2 GB');
    await sleep(300);
    ok(tv.view && tv.view.speicherKnapp === null, 'Gelb: noch kein Hinweis am Fernseher');
  });

  console.log('\nFast voll (rot):');
  const log = await mitServer({ gesamt: 16, frei: 0.3, fragen: 1.4, musik: 0.3, protokolle: 8 }, async ({ B, sp, tv, post, pakete }) => {
    ok(sp && sp.stufe === 'rot', 'Stufe rot unter 500 MB');
    const [, a] = await post('/api/join', { name: 'Gina', avatar: '🦊' });
    const [, b] = await post('/api/join', { name: 'Ben', avatar: '🐼' });
    const verb = [a, b].map(x => { const c = new AbortController(); fetch(B + '/events?id=' + x.id, { signal: c.signal }).catch(() => {}); return c; });   // 👑 zählt erst verbunden
    await sleep(400);
    ok(tv.view && tv.view.speicherKnapp > 0 && tv.view.speicherKnapp < 0.5 * GB, 'Hinweis am Fernseher in der Lobby (freie Bytes)');
    const [st1] = await post('/api/speicher', { id: b.id, action: 'aufraeumen' });
    ok(st1 === 403, 'Aufräumen nur mit Raum & Technik (Mitspieler: 403)');
    const [st2, r] = await post('/api/speicher', { id: a.id, action: 'aufraeumen' });
    ok(st2 === 200 && r.ok && Array.isArray(r.schritte) && r.speicher && r.speicher.stufe === 'rot', 'Aufräumen läuft durch und liefert den neuen Stand');
    const [st3, m] = await post('/api/speicher', { id: a.id, action: 'messen' });
    ok(st3 === 200 && m.speicher && m.speicher.frei === sp.frei, 'Neu messen auf Wunsch');
    ok((await pakete()).stufe === 'rot', 'Stand steht auch in den Einstellungen (/api/pakete)');
    verb.forEach(c => c.abort());
  });
  ok(/💾 ⚠️ Speicher fast voll/.test(log), 'Warnung steht im Protokoll');

  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlles in Ordnung.');
  process.exit(fehler ? 1 : 0);
})();
