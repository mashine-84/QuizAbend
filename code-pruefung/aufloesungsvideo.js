// „Was passiert gleich?“ (Feld "aufloesung"): Das Video stoppt vor der Frage kurz vor Schluss, das Ende läuft
// nach dem Antworten als zweite Medien-Phase (nachspiel) – erst danach kommt die Auflösung.
//   Geprüft: Feld wird geladen und geprüft (falsche Werte → Fehler), Ablauf media → question → votes → media (nachspiel)
//   → reveal, Überspringen im Nachspiel führt zur Auflösung, Fragen ohne "aufloesung" haben kein Nachspiel, Anleitungs-Merkmal.
// Aufruf: node code-pruefung/aufloesungsvideo.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..'), PORT = Number(process.env.TEST_PORT || 3970) + Math.floor(Math.random() * 9), B = 'http://127.0.0.1:' + PORT;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fehler = 0; const ok = (c, t) => { console.log((c ? '  ✓ ' : '  ✗ ') + t); if (!c) fehler++; };

const OHNE = new Set(['.git', 'node_modules', 'einstellungen.json', 'verlauf.json', 'hue.json', 'fragen-quelle.json', '_repo', 'spotify.json', 'https.json', '.https', 'host.json', 'pubquiz.json', 'abend.json', 'meldungen.json', 'bestenliste.json']);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'quizabend-nachspiel-'));
fs.cpSync(ROOT, TMP, { recursive: true, filter: s => !OHNE.has(path.basename(s)) && !s.startsWith(path.join(ROOT, 'code-pruefung')) });
// Eigenes Paket mit kaputten Werten: muss als Fehler gemeldet werden
const kaputt = path.join(TMP, 'fragen', 'Kaputt'); fs.mkdirSync(path.join(kaputt, 'videos'), { recursive: true });
fs.copyFileSync(path.join(TMP, 'fragen', 'Technik-Test', 'videos', 'zahlen-test.mp4'), path.join(kaputt, 'videos', 'v.mp4'));
fs.writeFileSync(path.join(kaputt, 'Test.json'), JSON.stringify({ paket: 'Kaputt', fragen: [
  { frage: 'ohne Video', antworten: ['a', 'b'], aufloesung: 3 },
  { frage: 'zu lang', video: 'v.mp4', antworten: ['a', 'b'], aufloesung: 99 },
] }));
fs.writeFileSync(path.join(TMP, 'einstellungen.json'), JSON.stringify({ blocks: [{ count: 10, disabled: [] }], special: { on: false, mult: 2 }, risk: { on: false }, sound: { on: false }, pause: { on: false, minutes: 1 }, scoring: 'speed' }));
let log = '';
const srv = spawn(process.execPath, ['server.js'], { cwd: TMP, env: { ...process.env, PORT: String(PORT), NO_BROWSER: '1', SEKUNDEN: '3' } });
srv.stdout.on('data', d => { log += d; }); srv.stderr.on('data', d => { log += d; });
const post = (p, b) => fetch(B + p, { method: 'POST', body: JSON.stringify(b) }).then(async r => [r.status, await r.json().catch(() => ({}))]);
let view = null;
const sse = id => fetch(B + '/events?id=' + id).then(async r => { const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
  for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value); let k; while ((k = buf.indexOf('\n\n')) >= 0) { const l = buf.slice(0, k).split('\n').find(x => x.startsWith('data: ')); buf = buf.slice(k + 2); if (l) { view = JSON.parse(l.slice(6)); if (process.env.DEBUG && view.phase !== sse.p) { sse.p = view.phase; console.log('    ·', Date.now() % 100000, view.phase, view.question && view.question.videoEnde, view.phaseMs); } } } } }).catch(() => {});
const warte = async (f, ms = 45000) => { const t = Date.now(); while (Date.now() - t < ms) { if (view && f(view)) return true; await sleep(40); } return false; };

(async () => {
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/pakete'); break; } catch (_) { await sleep(100); } }
    const d = await (await fetch(B + '/api/pakete')).json();
    const fe = d.errors.map(e => e.error).join('\n');
    ok(/"aufloesung" braucht ein "video"/.test(fe), 'ohne Video: Fehler gemeldet');
    ok(/"aufloesung" muss eine Sekundenzahl von 1 bis 30/.test(fe), 'zu großer Wert: Fehler gemeldet');
    const tech = (d.tech || []).find(t => /Video|Seh/.test(t.id || t.name));
    ok(!!tech, 'Seh-Test-Paket im Technik-Test gefunden');

    const [, j] = await post('/api/join', { name: 'Anna', avatar: '🦊' }); sse(j.id); await sleep(300);
    const [st] = await post('/api/techniktest', { id: j.id, packs: [tech.id] });
    ok(st === 200, 'Technik-Test (nur Seh-Test) gestartet');

    let gefunden = false, ohneNachspiel = true;
    for (let n = 0; n < 12 && !gefunden; n++) {
      // bis zur Medien-Phase einer Frage
      if (!await warte(v => v.phase === 'media' || v.phase === 'end')) { ok(false, 'Medien-Phase kommt (' + (view && view.phase) + ')'); break; }
      if (view.phase === 'end') break;
      const q = view.question;
      if (!q.videoEnde) {
        await post('/api/media', { role: 'tv', event: 'ended' });
        await warte(v => v.phase === 'question');
        await warte(v => v.phase === 'reveal');
        ohneNachspiel = ohneNachspiel && !view.question.nachspiel;
        await post('/api/advance', { role: 'tv' });
        continue;
      }
      gefunden = true;
      ok(q.videoEnde === 2 && q.nachspiel === false, 'vor der Frage: videoEnde 2, noch kein Nachspiel');
      ok(/selbst erzeugt/.test(q.videoCredit || ''), 'Quellenangabe zum Video kommt am Fernseher an');
      await post('/api/media', { role: 'tv', event: 'ended' });
      ok(await warte(v => v.phase === 'question'), 'nach dem gekürzten Video kommt die Frage');
      await post('/api/answer', { id: j.id, choice: view.question.answers.indexOf('Eine grüne 6') });
      ok(await warte(v => v.phase === 'votes'), 'Antworten werden gezeigt');
      ok(await warte(v => v.phase === 'media' && v.question.nachspiel === true), 'danach läuft das Ende des Videos (Nachspiel)');
      await sleep(300);
      ok(view.phase === 'media', 'Nachspiel wartet auf das Ende des Videos');
      await post('/api/media', { role: 'tv', event: 'ended' });
      ok(await warte(v => v.phase === 'reveal'), 'nach dem Nachspiel kommt die Auflösung');
      ok(!(view.question && view.question.nachspiel), 'in der Auflösung kein Nachspiel mehr');
      const me = view.players.find(p => p.id === j.id);
      ok(me && me.score > 0, `richtige Antwort gewertet (${me && me.score} Punkte)`);
    }
    ok(gefunden, 'Frage mit "aufloesung" gespielt');
    ok(ohneNachspiel, 'Fragen ohne "aufloesung" haben kein Nachspiel');

    // Überspringen im Nachspiel → Auflösung (eigener Durchlauf: Technik-Test neu starten)
    await post('/api/advance', { role: 'tv' });
    for (let i = 0; i < 20 && view.phase !== 'end'; i++) { await post('/api/advance', { role: 'tv' }); await sleep(80); }
    await post('/api/advance', { role: 'tv' }); await warte(v => v.phase === 'lobby');
    await post('/api/techniktest', { id: j.id, packs: [tech.id] });
    let geprueft = false;
    for (let n = 0; n < 12 && !geprueft; n++) {
      if (!await warte(v => v.phase === 'media' || v.phase === 'end')) break;
      if (view.phase === 'end') break;
      const mitEnde = !!view.question.videoEnde;
      await post('/api/advance', { role: 'tv' });            // Video überspringen
      await warte(v => v.phase === 'question');
      await post('/api/advance', { role: 'tv' });            // Frage beenden
      if (mitEnde) {
        ok(await warte(v => v.phase === 'media' && v.question.nachspiel), 'auch ohne Antworten: Nachspiel kommt');
        await post('/api/advance', { role: 'tv' });          // Nachspiel überspringen
        ok(await warte(v => v.phase === 'reveal'), '⏭ im Nachspiel führt zur Auflösung');
        geprueft = true;
      } else { await warte(v => v.phase === 'reveal'); }
      await post('/api/advance', { role: 'tv' });
    }
    ok(geprueft, 'Überspringen geprüft');
    ok(!/TypeError|ReferenceError|Error:/.test(log.replace(/Fehler in Paket[^\n]*/g, '')), 'keine Fehler im Server-Protokoll');
  } catch (e) { ok(false, 'Ausnahme: ' + e.stack); }
  srv.kill(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fehler ? `\n${fehler} Fehler` : '\nAlles in Ordnung');
  process.exit(fehler ? 1 : 0);
})();
