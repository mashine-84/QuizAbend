// ↕️ Reihenfolge ("reihenfolge"): Einlesen, Fehlermeldungen, Mischen, Antworten, Wertung (Schnelligkeit und
// Schwierigkeit) und die schrittweise Auflösung. Startet den Server in einer Kopie mit eigenem Testpaket.
// Aufruf: node code-pruefung/reihenfolge.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fehler = 0;
const ok = (bed, text) => { console.log((bed ? '  ✓ ' : '  ✗ ') + text); if (!bed) fehler++; };

const OHNE = new Set(['.git', 'node_modules', 'einstellungen.json', 'verlauf.json', 'hue.json', 'fragen-quelle.json', '.fragen-key', '.fragen-key.pub', '.fragen-known_hosts', '_repo', 'code-pruefung', 'bestenliste.json', 'meldungen.json']);
const RICHTIG = ['Rad', 'Buchdruck', 'Dampfmaschine', 'Telefon', 'Fernseher'];
const WERTE = ['um 3500 v. Chr.', 'um 1450', '1712', '1876', '1926'];
const GUT = { frage: 'Was wurde zuerst erfunden?', reihenfolge: RICHTIG.map((t, i) => i === 0 ? { text: t, wert: WERTE[i] } : [t, WERTE[i]]), oben: 'am ältesten', unten: 'am neuesten', schwierigkeit: 2, kategorie: 'Test' };
const kaputt = [
  [{ frage: 'Zu wenige?', reihenfolge: ['A', 'B'] }, '3 bis 6 Begriffe'],
  [{ frage: 'Zu viele?', reihenfolge: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] }, '3 bis 6 Begriffe'],
  [{ frage: 'Doppelt?', reihenfolge: ['A', 'B', 'A'] }, 'kein Begriff doppelt'],
  [{ frage: 'Leer?', reihenfolge: ['A', '', 'C'] }, '3 bis 6 Begriffe'],
  [{ frage: 'Langes oben?', reihenfolge: ['A', 'B', 'C'], oben: 'x'.repeat(31) }, '"oben" muss ein kurzer Text'],
];

function kopie() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'quizabend-'));
  fs.cpSync(ROOT, tmp, { recursive: true, filter: src => !OHNE.has(path.basename(src)) });
  const paket = (name, fragen) => {
    fs.mkdirSync(path.join(tmp, 'fragen', name), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'fragen', name, name + '.json'), JSON.stringify({ paket: name, fragen }));
  };
  paket('Gut', [GUT]);
  kaputt.forEach(([q], i) => paket('Kaputt' + i, [{ schwierigkeit: 1, kategorie: 'Test', ...q }]));
  return tmp;
}

async function spiel(scoring) {
  const TMP = kopie(), PORT = Number(process.env.TEST_PORT || 3800) + Math.floor(Math.random() * 9), B = 'http://127.0.0.1:' + PORT;
  let log = '', beendet = false;
  const srv = spawn(process.execPath, ['server.js'], { cwd: TMP, env: { ...process.env, PORT: String(PORT), NO_BROWSER: '1', SEKUNDEN: '8' } });
  srv.stdout.on('data', d => { log += d; }); srv.stderr.on('data', d => { log += d; });
  srv.on('exit', code => { beendet = true; if (code) log += `\n[Server beendet mit Code ${code}]`; });
  const post = (p, b) => fetch(B + p, { method: 'POST', body: JSON.stringify(b) }).then(r => r.json().then(d => [r.status, d]));
  const sse = (query, onView) => {
    const ctl = new AbortController();
    fetch(B + '/events?' + query, { signal: ctl.signal }).then(async r => {
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let k;
        while ((k = buf.indexOf('\n\n')) >= 0) {
          const line = buf.slice(0, k).split('\n').find(l => l.startsWith('data: ')); buf = buf.slice(k + 2);
          if (line && onView) try { onView(JSON.parse(line.slice(6))); } catch (_) {}
        }
      }
    }).catch(() => {});
    return ctl;
  };
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/pakete'); break; } catch (_) { await sleep(100); } }
    const ids = [], verb = [], tv = { view: null, steps: new Set() }, handy = {};
    verb.push(sse('role=tv', v => { tv.view = v; if (v.phase === 'reveal' && v.question && v.question.step !== undefined) tv.steps.add(v.question.step); }));
    for (const [name, avatar] of [['Anna', '🦊'], ['Ben', '🐼'], ['Cem', '🐸']]) {
      const [, j] = await post('/api/join', { name, avatar });
      ids.push(j.id); verb.push(sse('id=' + j.id, v => { handy[name] = v; }));
    }
    await sleep(300);
    const d = await (await fetch(B + '/api/pakete')).json();
    const packs = d.groups.flatMap(g => g.packs);
    if (scoring === 'speed') {
      console.log('Einlesen');
      const gut = packs.find(p => p.name === 'Gut');
      ok(gut && gut.count === 1, 'Gute Frage (Text, [Text, Wert] und {text, wert} gemischt) wird geladen');
      kaputt.forEach(([q, meldung], i) => {
        const p = packs.find(x => x.name === 'Kaputt' + i);
        ok(!p || p.count === 0, `abgelehnt: ${q.frage}`);
        ok(log.includes(meldung) || JSON.stringify(d).includes(meldung), `  Meldung „${meldung}“`);
      });
    }
    console.log(`Spiel (Wertung ${scoring === 'level' ? 'nach Schwierigkeit' : 'nach Schnelligkeit'})`);
    const s = { ...d.settings, scoring, blocks: [{ count: 1, disabled: packs.filter(p => p.name !== 'Gut').map(p => p.id) }], pause: { on: false, minutes: 10 }, special: { on: false, mult: 2 }, risk: { on: false }, pub: { on: false } };
    await post('/api/einstellungen', { id: ids[0], settings: s });
    for (const id of ids) await post('/api/bereit', { id });
    await sleep(200);
    await post('/api/advance', { id: ids[0] });
    for (let i = 0; i < 200 && !(tv.view && tv.view.phase === 'question'); i++) { await post('/api/advance', { role: 'tv' }); await sleep(80); }
    const q = tv.view.question || {};
    ok(tv.view.phase === 'question' && q.kind === 'order', `Frage läuft als Reihenfolge (${q.kind})`);
    ok(q.label === 'Reihenfolge' && q.icon === '↕️', `Label „${q.label}“ ${q.icon}`);
    ok(Array.isArray(q.items) && q.items.length === 5 && RICHTIG.every(t => q.items.includes(t)), 'Fernseher bekommt alle Begriffe');
    ok(JSON.stringify(q.items) !== JSON.stringify(RICHTIG) && JSON.stringify(q.items) !== JSON.stringify([...RICHTIG].reverse()), 'gemischt – nicht schon richtig und nicht genau verkehrt herum');
    ok(q.top === 'am ältesten' && q.bottom === 'am neuesten', 'oben/unten kommen an');
    ok(q.solution === undefined && q.values === undefined, 'Lösung und Werte bleiben während der Frage geheim');
    if (scoring === 'level') ok(q.points === 1 && q.perPlace === true, 'Punkte-Anzeige: 1 Punkt je Platz');
    const idx = t => q.items.indexOf(t);
    const richtig = RICHTIG.map(idx);
    const halb = [idx('Rad'), idx('Buchdruck'), idx('Telefon'), idx('Dampfmaschine'), idx('Fernseher')];   // 3 von 5 am richtigen Platz
    const [st1] = await post('/api/answer', { id: ids[2], order: [0, 0, 1, 2, 3] });
    ok(st1 >= 400, 'doppelter Begriff wird abgelehnt');
    const [st2] = await post('/api/answer', { id: ids[2], order: [0, 1, 2] });
    ok(st2 >= 400, 'zu kurze Antwort wird abgelehnt');
    await post('/api/answer', { id: ids[0], order: richtig });
    await sleep(300);
    await post('/api/answer', { id: ids[1], order: halb });
    // Cem antwortet nicht – Antworten schließen (die Zeit ist fest 30 s), dann laufen Stimmen und Auflösung
    await sleep(200);
    await post('/api/advance', { id: ids[0] });
    for (let i = 0; i < 600 && !(tv.view.phase === 'reveal' && tv.view.question.step >= 5 && tv.view.question.info === undefined && tv.view.players.every(p => p.result)); i++) await sleep(50);
    const r = Object.fromEntries(tv.view.players.map(p => [p.name, p.result]));
    const vq = tv.view.question;
    ok(vq.step === 5 && JSON.stringify(vq.solution) === JSON.stringify(richtig), 'Auflösung: alle 5 Plätze mit der richtigen Lösung');
    ok(JSON.stringify(vq.values) === JSON.stringify(WERTE), 'Werte kommen bei der Auflösung mit');
    ok(tv.steps.size >= 3, `Plätze werden einzeln aufgedeckt (Schritte gesehen: ${[...tv.steps].sort().join(', ')})`);
    ok(r.Anna.correct && r.Anna.right === 5, 'Anna: alles richtig');
    ok(!r.Ben.correct && r.Ben.right === 3 && JSON.stringify(r.Ben.pairs) === '[true,true,false,false,true]', `Ben: 3 von 5 (${JSON.stringify(r.Ben.pairs)})`);
    ok(!r.Cem.answered && r.Cem.gain === 0, 'Cem: keine Antwort, keine Punkte');
    if (scoring === 'level') ok(r.Anna.gain === 5 && r.Ben.gain === 3, `nach Schwierigkeit: 1 Punkt je Platz (Anna ${r.Anna.gain}, Ben ${r.Ben.gain})`);
    else ok(r.Anna.gain > 500 && r.Ben.gain > 0 && r.Ben.gain < r.Anna.gain * 0.7, `nach Schnelligkeit: Teilpunkte (Anna ${r.Anna.gain}, Ben ${r.Ben.gain})`);
    const hb = handy.Ben && handy.Ben.me;
    ok(hb && hb.result && hb.result.right === 3 && hb.answer && Array.isArray(hb.answer.order), 'Bens Handy bekommt Ergebnis und eigene Antwort');
    verb.forEach(c => c.abort());
  } catch (e) {
    ok(false, 'Unerwarteter Fehler im Test: ' + (e.stack || e));
  }
  const absturz = /(TypeError|ReferenceError|SyntaxError|RangeError|Unhandled|uncaught)/i.test(log) || beendet;
  ok(!absturz, 'Keine Fehler im Server-Protokoll');
  if (absturz) console.log('\n--- Server-Protokoll ---\n' + log.slice(-3000));
  srv.kill();
  fs.rmSync(TMP, { recursive: true, force: true });
}

(async () => {
  await spiel('speed');
  await spiel('level');
  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlles in Ordnung.');
  process.exit(fehler ? 1 : 0);
})();
