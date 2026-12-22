// 🌡️ Temperatur (pizustand.js): Stufen, Bremsen zählen (mit Frage), Strom, Höchstwert, Verlauf, „übertaktet“,
// am PC „nicht messbar“, und die Schnittstelle /api/temperatur (nur mit Raum-&-Technik-Rechten).
// Aufruf: node code-pruefung/temperatur.js   (läuft auch in der GitHub-Prüfung). Ändert nichts am Projekt selbst.
'use strict';
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fehler = 0;
const ok = (bed, text) => { console.log((bed ? '  ✓ ' : '  ✗ ') + text); if (!bed) fehler++; };

// Modul in eigenem Prozess mit Testwerten laufen lassen; „schritte“ Messungen abwarten, dann info() zurückgeben
function modul(test, schritte, frage) {
  const code = `const z = require(${JSON.stringify(path.join(ROOT, 'pizustand.js'))});
    z.starten({ frage: () => ${JSON.stringify(frage ?? null)} }).then(() => setTimeout(() => { console.log(JSON.stringify(z.info())); process.exit(0); }, ${schritte} * 40 + 20));`;
  const env = { ...process.env, PI_TEST_MS: '40' };
  if (test) env.PI_TEST = JSON.stringify(test); else delete env.PI_TEST;
  return JSON.parse(execFileSync(process.execPath, ['-e', code], { env, encoding: 'utf8' }).trim().split('\n').pop());
}

(async () => {
  console.log('Alles gut (Pi 3B, übertaktet):');
  let t = modul({ temp: [55, 58, 61, 57], takt: 1300, throttled: '0x0', armFreq: 1300, modell: 'Raspberry Pi 3 Model B Rev 1.2' }, 4, 3);
  ok(t.messbar && t.stufe === 'ok' && t.bremst === false, 'Stufe ok, bremst nicht');
  ok(t.normalTakt === 1200 && t.maxTakt === 1300, 'Pi 3B: normal 1200 MHz, eingestellt 1300 MHz (→ „übertaktet“)');
  ok(t.hoechst && t.hoechst.temp === 61, 'Höchstwert 61 °C');
  ok(t.gebremst.anzahl === 0 && !t.gebremst.vorStart, 'Nie gebremst');
  ok(t.strom.jetzt === false && t.strom.mal === false, 'Strom reicht');
  ok(Array.isArray(t.verlauf) && t.verlauf.length === 60 && t.verlauf.filter(x => x != null).length >= 1, 'Verlauf: 60 Punkte');

  console.log('\nWarm:');
  t = modul({ temp: 74, takt: 1200, throttled: '0x0' }, 1);
  ok(t.stufe === 'warm', 'Ab 70 °C: warm');

  console.log('\nWird heiß und bremst (bei Frage 9):');
  t = modul({ temp: [70, 81, 81, 76, 82], takt: [1300, 926, 900, 1300, 926], throttled: ['0x0', '0x20002', '0x20002', '0x20000', '0x20002'], armFreq: 1300, modell: 'Raspberry Pi 3 Model B Rev 1.2' }, 6, 9);
  ok(t.stufe === 'heiss' && t.bremst, 'Bremst gerade → Stufe heiß');
  ok(t.gebremst.anzahl === 2, 'Zweimal gebremst gezählt (dazwischen war es kurz vorbei)');
  ok(t.gebremst.erste && t.gebremst.erste.frage === 9, 'Merkt sich die Frage (9)');
  ok(t.hoechst.temp === 82, 'Höchstwert 82 °C');

  console.log('\nSchon vor QuizAbend gebremst:');
  t = modul({ temp: 60, takt: 600, throttled: '0x20000' }, 1);
  ok(t.gebremst.vorStart && t.gebremst.anzahl === 0 && t.stufe === 'ok', 'Seit dem Start gebremst, aber nicht jetzt → „bevor QuizAbend lief“');

  console.log('\nNetzteil zu schwach:');
  t = modul({ temp: 55, takt: 600, throttled: '0x50005' }, 1);
  ok(t.strom.jetzt && t.strom.mal, 'Unterspannung erkannt');

  console.log('\nNur Temperatur (ohne vcgencmd):');
  t = modul({ temp: 83, takt: null, throttled: null }, 1);
  ok(t.messbar && t.throttledBekannt === false && t.stufe === 'heiss' && t.bremst, 'Ab 80 °C gilt „bremst“ auch ohne throttled-Wert');

  console.log('\nNicht messbar:');
  t = modul({ temp: null, takt: null, throttled: null }, 1);
  ok(t && t.messbar === false, '„nicht messbar“ statt Fehler');

  console.log('\nServer (/api/temperatur, /api/pakete):');
  const PORT = Number(process.env.TEST_PORT || 3800) + Math.floor(Math.random() * 9), B = 'http://127.0.0.1:' + PORT;
  let log = '';
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), NO_BROWSER: '1', PI_TEST: JSON.stringify({ temp: 58.4, takt: 1300, throttled: '0x0', armFreq: 1300, modell: 'Raspberry Pi 3 Model B Rev 1.2' }) } });
  srv.stdout.on('data', d => { log += d; }); srv.stderr.on('data', d => { log += d; });
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/pakete'); break; } catch (_) { await sleep(100); } }
    const pk = await (await fetch(B + '/api/pakete')).json();
    ok(pk.system && pk.system.temperatur && pk.system.temperatur.temp === 58.4, 'Pakete liefern die Temperatur mit (System-Kachel)');
    const post = (p, b) => fetch(B + p, { method: 'POST', body: JSON.stringify(b) }).then(r => r.json().then(d => [r.status, d]));
    const [s0] = await post('/api/temperatur', { id: 'gibtsnicht' });
    ok(s0 === 403, 'Ohne Rechte: 403');
    const [, j] = await post('/api/join', { name: 'Tester', avatar: '🦊' });
    const ctl = new AbortController(); fetch(B + '/events?id=' + j.id, { signal: ctl.signal }).catch(() => {}); await sleep(300);   // verbunden → 👑
    const [s1, d1] = await post('/api/temperatur', { id: j.id });
    ok(s1 === 200 && d1.temperatur && d1.temperatur.stufe === 'ok', 'Als 👑 (ohne PIN): Stand kommt');
    ctl.abort();
  } catch (e) { ok(false, 'Unerwarteter Fehler: ' + (e.stack || e)); }
  srv.kill();
  ok(!/(TypeError|ReferenceError|SyntaxError|RangeError|Unhandled|uncaught)/i.test(log), 'Keine Fehler im Server-Protokoll');

  console.log(fehler ? `\n✗ ${fehler} Fehler` : '\n✓ Alles in Ordnung');
  process.exit(fehler ? 1 : 0);
})();
