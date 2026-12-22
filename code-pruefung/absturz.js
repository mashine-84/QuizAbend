// Unerwartete Fehler beenden das Spiel nicht: falsche Adresse, Fehler in einer Anfrage, im Hintergrund und im Spielablauf
// (kaputte Frage wird übersprungen). Baut die Fehler in eine Kopie des Servers ein. Aufruf: node code-pruefung/absturz.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..'), PORT = Number(process.env.TEST_PORT || 4000) + Math.floor(Math.random() * 9), B = 'http://127.0.0.1:' + PORT;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fehler = 0;
const ok = (bed, text) => { console.log((bed ? '  ✓ ' : '  ✗ ') + text); if (!bed) fehler++; };
const OHNE = /^(\.git|node_modules|_repo|code-pruefung|\.fragen-.*|\.https|(einstellungen|verlauf|bestenliste|meldungen|hue|pubquiz|host|abend|spotify|https|fehler|fragen-quelle)\.json.*)$/;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'quizabend-'));
fs.cpSync(ROOT, TMP, { recursive: true, filter: src => !OHNE.test(path.basename(src)) });
fs.mkdirSync(path.join(TMP, 'fragen', 'Test'), { recursive: true });
fs.writeFileSync(path.join(TMP, 'fragen', 'Test', 'Test.json'), JSON.stringify({ paket: 'Test', fragen: Array.from({ length: 6 }, (_, i) => ({ kategorie: 'Test', frage: `Frage ${i + 1}?`, antworten: ['A', 'B', 'C', 'D'] })) }));
fs.writeFileSync(path.join(TMP, 'einstellungen.json'), JSON.stringify({ blocks: [{ count: 3, disabled: [] }], risk: { on: false }, liste: { on: false }, pause: { on: false, minutes: 0 }, sound: { on: true } }));
// Fehler einbauen: Frage 1 scheitert beim Auflösen, dazu je einer im Hintergrund, in einem Timer und in einer Anfrage
let code = fs.readFileSync(path.join(TMP, 'server.js'), 'utf8');
const ein = (alt, neu) => { if (code.split(alt).length !== 2) throw new Error('Stelle nicht (eindeutig) gefunden: ' + alt); code = code.replace(alt, () => neu); };
ein('function endAnswering() {', "function endAnswering() {\n  if (state.idx === 0) throw new Error('TEST Spielablauf');");
ein("  if (req.method === 'POST' && p === '/api/leave') {", "  if (p === '/test-anfrage') throw new Error('TEST Anfrage');\n  if (p === '/test-hintergrund') { Promise.reject(new Error('TEST Hintergrund')); setTimeout(() => { throw new Error('TEST Timer'); }, 10); res.writeHead(200); return res.end('ok'); }\n  if (req.method === 'POST' && p === '/api/leave') {");
fs.writeFileSync(path.join(TMP, 'server.js'), code);

let log = '', aus = null;
const srv = spawn(process.execPath, ['server.js'], { cwd: TMP, env: { ...process.env, PORT: String(PORT), NO_BROWSER: '1', SEKUNDEN: '3' } });
srv.stdout.on('data', d => { log += d; }); srv.stderr.on('data', d => { log += d; }); srv.on('exit', c => { aus = c === null ? 'Signal' : c; });
const post = (p, b) => fetch(B + p, { method: 'POST', body: JSON.stringify(b) }).then(async r => [r.status, await r.json()]);
const roh = p => new Promise(r => http.get({ host: '127.0.0.1', port: PORT, path: p }, x => { x.resume(); r(x.statusCode); }).on('error', e => r(e.code)));
let S = null;
function sse(q, merken) {
  const ctl = new AbortController();
  fetch(B + '/events?' + q, { signal: ctl.signal }).then(async r => { let b = ''; for await (const t of r.body.pipeThrough(new TextDecoderStream())) { b += t; const z = b.split('\n\n'); b = z.pop(); if (merken) for (const e of z) { const m = /^data: (.*)$/m.exec(e); if (m) try { S = JSON.parse(m[1]); } catch (_) {} } } }).catch(() => {});
  return ctl;
}
(async () => {
  const verb = [];
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/pakete'); break; } catch (_) { await sleep(100); } }
    ok(await roh('//') === 400 && aus === null, 'Adresse „//“: 400, Server läuft weiter');
    ok(await roh('/test-anfrage') === 500 && aus === null, 'Fehler in einer Anfrage: 500 statt Hängen, Server läuft weiter');
    await roh('/test-hintergrund'); await sleep(200);
    ok(aus === null && await roh('/tv') === 200, 'Fehler im Hintergrund und in einem Timer: Server läuft weiter');
    const [, a] = await post('/api/join', { name: 'Anna', avatar: '🦊' }), [, b] = await post('/api/join', { name: 'Ben', avatar: '🐼' });
    verb.push(sse('id=' + a.id, true), sse('id=' + b.id)); await sleep(300);
    for (const x of [a, b]) await post('/api/bereit', { id: x.id, ready: true, bereit: true });
    await post('/api/advance', { id: a.id });
    const gesehen = new Set(), ende = Date.now() + 90000; let punkte = false;
    while (Date.now() < ende && aus === null) {
      if (S) { gesehen.add(S.phase); if (S.phase === 'reveal') { punkte = true; break; } if (['ident', 'handys', 'opening', 'block', 'intro'].includes(S.phase)) await post('/api/advance', { id: a.id }); }
      await sleep(150);
    }
    ok(punkte && aus === null, `Frage 1 scheitert beim Auflösen → übersprungen, Frage 2 läuft bis zur Auflösung (${[...gesehen].join(' → ')})`);
    await sleep(700);
    const f = (await (await fetch(B + '/api/pakete')).json()).system.fehler, hat = t => f.find(x => x.text === 'TEST ' + t);
    ok(['Anfrage', 'Hintergrund', 'Timer', 'Spielablauf'].every(hat), 'alle vier Fehler stehen im Protokoll fürs Handy');
    ok(hat('Spielablauf') && /^server\.js:\d+$/.test(hat('Spielablauf').stelle) && /^Frage 1/.test(hat('Spielablauf').bei), `mit Stelle und Frage (${hat('Spielablauf') && hat('Spielablauf').stelle}, ${hat('Spielablauf') && hat('Spielablauf').bei})`);
    ok(fs.existsSync(path.join(TMP, 'fehler.json')), 'gespeichert in fehler.json');
  } catch (e) { ok(false, 'Unerwarteter Fehler im Test: ' + (e.stack || e)); }
  verb.forEach(c => c.abort());
  if (fehler) console.log('\n--- Server-Protokoll ---\n' + log.slice(-4000));
  srv.kill(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlles in Ordnung.');
  process.exit(fehler ? 1 : 0);
})();
