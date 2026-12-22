// 📊 Rückblick nach dem Spiel: Daten je Frage, Punkteverlauf, Momente (Kopfnuss, Falle, Einig, Aufholjagd),
// Zahlen des Abends, „Dein Abend“ je Spieler, automatischer Ablauf der Folien und Blättern durch die Spielleitung.
// Aufruf: node code-pruefung/rueckblick.js   (läuft auch in der GitHub-Prüfung). Ändert nichts am Projekt selbst.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.TEST_PORT || 3900) + Math.floor(Math.random() * 9);
const B = 'http://127.0.0.1:' + PORT;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fehler = 0;
const ok = (bed, text) => { console.log((bed ? '  ✓ ' : '  ✗ ') + text); if (!bed) fehler++; };

// ---------- 1. Rechnung allein (rueckblick.js) ----------
console.log('Rechnung:');
const { berechnen } = require(path.join(ROOT, 'rueckblick.js'));
{
  const sp = [{ id: 'a', name: 'Anna', score: 500, place: 1 }, { id: 'b', name: 'Ben', score: 400, place: 2 }, { id: 'c', name: 'Cleo', score: 100, place: 3 }];
  const ids = ['a', 'b', 'c'];
  const e = (idx, block, ok, wahl, scores, extra) => ({ idx, block, kind: 'choice', text: 'Frage ' + idx, loesung: 'R', gruppe: idx < 2 ? 'Geografie' : 'Musik', ids,
    ok, answered: { a: true, b: true, c: true }, ms: { a: 2000, b: 3000, c: 4000 }, wahl, answers: ['R', 'F1', 'F2', 'F3'], correct: 0, scores, ...extra });
  const log = [
    e(0, 0, { a: true, b: false, c: true }, { a: 0, b: 1, c: 0 }, { a: 100, b: 0, c: 100 }),
    e(1, 0, { a: true, b: false, c: false }, { a: 0, b: 1, c: 1 }, { a: 200, b: 0, c: 100 }),        // Falle: 2× F1
    e(2, 1, { a: false, b: true, c: false }, { a: 2, b: 0, c: 3 }, { a: 200, b: 200, c: 100 }),
    e(3, 1, { a: false, b: false, c: false }, { a: 2, b: 3, c: 1 }, { a: 200, b: 200, c: 100 }),     // Kopfnuss: niemand
    e(4, 1, { a: true, b: true, c: true }, { a: 0, b: 0, c: 0 }, { a: 500, b: 400, c: 100 }),         // alle richtig
  ];
  const r = berechnen(log, sp, { start: 0, ende: 3600000, stats: { a: { best: 3, est: { err: 0.03 } } } });
  ok(r && r.verlauf.punkte.a.length === 6 && r.verlauf.punkte.a[0] === 0 && r.verlauf.punkte.b[5] === 400, 'Punkteverlauf: Start bei 0, ein Punkt je Frage, Endstand');
  ok(r.verlauf.bloecke.length === 2 && r.verlauf.bloecke[1].von === 2, 'Blöcke im Verlauf');
  const art = r.momente.map(m => m.art);
  ok(art[0] === 'kopfnuss' && /Niemand lag richtig/.test(r.momente[0].text) && r.momente[0].frage === 'Frage 3', 'Kopfnuss: Frage, die niemand richtig hatte');
  ok(art.includes('falle') && /\*\*2 von 3\*\* tippten auf F1/.test(r.momente.find(m => m.art === 'falle').text), 'Beliebteste Falle: 2 von 3 auf derselben falschen Antwort');
  ok(art.includes('einig') && r.momente.find(m => m.art === 'einig').frage === 'Frage 4', 'Alle waren sich einig: Frage, die alle richtig hatten');
  ok(art.includes('aufhol') && /Ben: von Platz 3 auf Platz 2/.test(r.momente.find(m => m.art === 'aufhol').frage), 'Aufholjagd: Ben von Platz 3 auf Platz 2 in Block 2');
  ok(r.momente.length <= 4, 'Höchstens 4 Momente');
  ok(r.zahlen.some(([w, t]) => t === 'Fragen' && w === '5') && r.zahlen.some(([w, t]) => t === 'gespielt' && w === '1 h 0 min'), 'Zahlen des Abends: Fragen und Spieldauer');
  const pa = r.persoenlich.a;
  ok(pa.richtig === 3 && pa.von === 5 && pa.schnellste === '2,0 s' && pa.serie === 3 && pa.schaetzung === 'nur 3,0 % daneben', 'Dein Abend: richtig, schnellste Antwort, Serie, Schätzung');
  ok(pa.stark && pa.stark[0] === 'Geografie' && pa.stark[1] === '2/2' && pa.schwach && pa.schwach[0] === 'Musik', 'Dein Abend: stärkste und schwächste Kategorie');
  ok(/^Start-Ziel-Sieg: Anna/.test(r.satz), 'Satz zur Kurve (Anna immer vorn): „' + r.satz + '“');
  const allein = berechnen(log.map(x => ({ ...x, ids: ['a'] })), [sp[0]], {});
  ok(allein && allein.momente.every(m => m.art !== 'falle') && /allein/.test(allein.satz), 'Allein gespielt: keine Vergleichs-Momente');
  ok(berechnen([], sp, {}) === null, 'Ohne Fragen kein Rückblick');
}

// ---------- 2. Ganzes Spiel über die API ----------
const OHNE = new Set(['.git', 'node_modules', 'einstellungen.json', 'verlauf.json', 'bestenliste.json', 'meldungen.json', 'hue.json', 'fragen-quelle.json', '.fragen-key', '.fragen-key.pub', '.fragen-known_hosts', '_repo']);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'quizabend-'));
fs.cpSync(ROOT, TMP, { recursive: true, filter: src => !OHNE.has(path.basename(src)) && !src.startsWith(path.join(ROOT, 'code-pruefung')) });
const paket = { paket: 'Rück', fragen: Array.from({ length: 6 }, (_, i) => ({ kategorie: 'Test', frage: `Rückfrage ${i + 1}?`, antworten: ['Richtig', 'Falle', 'Falsch B', 'Falsch C'], schwierigkeit: 1 })) };
fs.mkdirSync(path.join(TMP, 'fragen', 'Rück'), { recursive: true });
fs.writeFileSync(path.join(TMP, 'fragen', 'Rück', 'Rück.json'), JSON.stringify(paket, null, 2));

let log = '';
const srv = spawn(process.execPath, ['server.js'], { cwd: TMP, env: { ...process.env, PORT: String(PORT), NO_BROWSER: '1', SEKUNDEN: '5', RUECKBLICK_SIEGER_MS: '1500', RUECKBLICK_FOLIE_MS: '1500' } });
srv.stdout.on('data', d => { log += d; }); srv.stderr.on('data', d => { log += d; });
let beendet = false;
srv.on('exit', code => { beendet = true; if (code) log += `\n[Server beendet mit Code ${code}]`; });
const post = (p, b) => fetch(B + p, { method: 'POST', body: JSON.stringify(b) }).then(r => r.json().then(d => [r.status, d]));
function sse(query, onView) {
  const ctl = new AbortController();
  fetch(B + '/events?' + query, { signal: ctl.signal }).then(async r => {
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true });
      let k; while ((k = buf.indexOf('\n\n')) >= 0) { const l = buf.slice(0, k).split('\n').find(x => x.startsWith('data: ')); buf = buf.slice(k + 2); if (l) try { onView(JSON.parse(l.slice(6))); } catch (_) {} } }
  }).catch(() => {});
  return ctl;
}

(async () => {
  console.log('\nGanzes Spiel:');
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/pakete'); break; } catch (_) { await sleep(100); } }
    const tv = { view: null }, sp = {}, folien = [], verb = [sse('role=tv', v => { tv.view = v; const f = v.rueckblick ? v.rueckblick.folie : null; if (f != null && folien[folien.length - 1] !== f) folien.push(f); })], ids = [];
    for (const [name, avatar] of [['Gina', '🦊'], ['Ben', '🐼'], ['Cleo', '🐸']]) {
      const [, d] = await post('/api/join', { name, avatar }); ids.push(d.id); verb.push(sse('id=' + d.id, v => { sp[d.id] = v; }));
    }
    const [gina, ben, cleo] = ids;
    await sleep(400);
    const d = await (await fetch(B + '/api/pakete')).json();
    const settings = { ...d.settings, blocks: [{ count: 3, disabled: [] }, { count: 3, disabled: [] }], pause: { on: false, minutes: 10 }, risk: { on: false }, special: { on: false, mult: 2 }, liste: { on: false } };
    ok((await post('/api/einstellungen', { id: gina, settings }))[0] === 200, '2 Blöcke à 3 Fragen eingestellt');
    for (const id of ids) await post('/api/bereit', { id });
    await sleep(200);
    await post('/api/advance', { id: gina });
    // Wer liegt richtig? Frage 1 alle, 2 nur Gina (Ben und Cleo in die Falle), 3 nur Gina, 4 nur Ben, 5 niemand, 6 Ben und Cleo
    const plan = [[1, 1, 1], [1, 'f', 'f'], [1, 0, 0], [0, 1, 0], [0, 0, 0], [0, 1, 1]];
    const beantwortet = new Set(), t = Date.now(), texte = {};
    while (Date.now() - t < 120000 && !(tv.view && tv.view.phase === 'end')) {
      const v = tv.view;
      const g = sp[gina];
      if (v && v.phase === 'question' && !beantwortet.has(v.qNum) && g && g.phase === 'question' && g.qNum === v.qNum && g.question && g.question.answers) {   // Handy hat die neue Frage
        beantwortet.add(v.qNum);
        const q = g.question; texte[v.qNum] = q.text; const rich = q.answers.indexOf('Richtig'), falle = q.answers.indexOf('Falle'), falsch = q.answers.indexOf('Falsch B');
        for (const [k, id] of ids.entries()) { const w = plan[v.qNum - 1][k]; await post('/api/answer', { id, choice: w === 1 ? rich : w === 'f' ? falle : falsch }); }
      } else if (v && !['lobby', 'question', 'end'].includes(v.phase) && (v.phase !== 'question')) await post('/api/advance', { role: 'tv' });
      await sleep(200);
    }
    ok(tv.view && tv.view.phase === 'end', 'Spielende erreicht');
    await sleep(300);
    const r = tv.view.rueckblick;
    ok(r && r.folie === 0, 'Erst die Siegerehrung (Folie 0)');
    ok(r && r.verlauf.ids.length === 3 && r.verlauf.punkte[ben].length === 7 && r.verlauf.bloecke.length === 2, 'Verlauf: 3 Spieler, 6 Fragen, 2 Blöcke');
    const art = (r && r.momente || []).map(m => m.art);
    ok(art.includes('kopfnuss') && r.momente.find(m => m.art === 'kopfnuss').frage === texte[5], 'Kopfnuss: 5. Frage (niemand richtig)');
    ok(art.includes('falle') && /\*\*2 von 3\*\* tippten auf Falle/.test(r.momente.find(m => m.art === 'falle').text), 'Falle: 2 von 3 auf „Falle“');
    ok(art.includes('einig') && r.momente.find(m => m.art === 'einig').frage === texte[1], 'Einig: 1. Frage (alle richtig)');
    ok(r && r.zahlen.some(([w, t]) => t === 'Fragen' && w === '6') && r.zahlen.some(([w, t]) => t === 'Antworten' && w === '18'), 'Zahlen: 6 Fragen, 18 Antworten');
    const mein = sp[ben].me.meinAbend;
    ok(mein && mein.richtig === 3 && mein.von === 6, 'Ben: „Dein Abend“ mit 3 von 6 richtig');
    ok(!sp[ben].me.meinAbend.persoenlich && sp[gina].me.meinAbend.richtig === 3, 'Jeder bekommt nur den eigenen Abend');
    ok(!JSON.stringify(tv.view).includes('persoenlich'), 'Fernseher bekommt keine persönlichen Daten');
    // automatischer Ablauf: Siegerehrung → Folie 1 → Folie 2 → Siegerehrung
    for (let i = 0; i < 80 && folien.join('') !== '0120'; i++) await sleep(100);
    ok(folien.join('') === '0120', 'Folien laufen von selbst: Verlauf, Momente, zurück zur Siegerehrung');
    await sleep(2000);
    ok(tv.view.rueckblick.folie === 0, 'Danach bleibt die Siegerehrung stehen');
    // Blättern
    ok((await post('/api/rueckblick', { id: ben, action: 'weiter' }))[0] === 403, 'Mitspieler darf nicht blättern (403)');
    const [s1, a1] = await post('/api/rueckblick', { id: gina, action: 'weiter' });
    ok(s1 === 200 && a1.folie === 1, '👑 blättert weiter zu Folie 1');
    ok((await post('/api/rueckblick', { id: gina, action: 'zurueck' }))[1].folie === 0, '👑 blättert zurück');
    ok((await post('/api/rueckblick', { id: gina, action: 'zurueck' }))[1].folie === 2, 'Zurück von der Siegerehrung springt zu Folie 2');
    ok((await post('/api/rueckblick', { id: gina, action: 'folie', folie: 1 }))[1].folie === 1, '👑 springt direkt zu Folie 1 (Gamemaster-Kacheln)');
    ok((await post('/api/rueckblick', { id: gina, action: 'folie', folie: 0 }))[1].folie === 0, '👑 springt direkt zur Siegerehrung');
    ok((await post('/api/rueckblick', { id: gina, action: 'folie', folie: 7 }))[1].folie === 1, 'Unbekannte Folie: wie „weiter“');
    // Neue Runde: Rückblick ist weg
    await post('/api/advance', { id: gina });
    await sleep(400);
    ok(tv.view.phase === 'lobby' && !tv.view.rueckblick && !sp[ben].me.meinAbend, 'Neue Runde: kein Rückblick mehr');
    verb.forEach(c => c.abort());
  } catch (e) { ok(false, 'Unerwarteter Fehler im Test: ' + (e.stack || e)); }
  const absturz = /(TypeError|ReferenceError|SyntaxError|RangeError|Unhandled|uncaught)/i.test(log) || beendet;
  ok(!absturz, 'Keine Fehler im Server-Protokoll');
  if (absturz || fehler) console.log('\n--- Server-Protokoll ---\n' + log.slice(-4000));
  srv.kill();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlles in Ordnung.');
  process.exit(fehler ? 1 : 0);
})();
