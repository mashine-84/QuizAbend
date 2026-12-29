// 🕵️ Wer oder was bin ich? ("werbinich"): Einlesen, Fehlermeldungen, Vorschläge (auch aus anderen Fragen des Pakets),
// Hinweise nach und nach (Zukünftige bleiben geheim), Antworten mit Hinweis-Nummer, Wertung (Schnelligkeit und Schwierigkeit).
// Startet den Server in einer Kopie mit eigenem Testpaket. Aufruf: node code-pruefung/werbinich.js  (dauert ~40 s)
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
const GUT = { frage: 'Was bin ich?', werbinich: ['Hinweis eins', 'Hinweis zwei', 'Hinweis drei'], loesung: 'Elefant', vorschlaege: ['Nashorn', 'Giraffe', 'Elefant'], schwierigkeit: 2, kategorie: 'Test' };
const ZWEITE = { frage: 'Wer bin ich?', werbinich: ['a', 'b', 'c'], loesung: 'Albert Einstein', schwierigkeit: 1, kategorie: 'Test' };
const kaputt = [
  [{ frage: 'Zu wenige?', werbinich: ['a', 'b'], loesung: 'X' }, '3 bis 6 Hinweise'],
  [{ frage: 'Zu viele?', werbinich: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], loesung: 'X' }, '3 bis 6 Hinweise'],
  [{ frage: 'Ohne Lösung?', werbinich: ['a', 'b', 'c'] }, '"loesung" fehlt'],
  [{ frage: 'Leerer Hinweis?', werbinich: ['a', '', 'c'], loesung: 'X' }, '3 bis 6 Hinweise'],
];

function kopie() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'quizabend-'));
  fs.cpSync(ROOT, tmp, { recursive: true, filter: src => !OHNE.has(path.basename(src)) });
  const paket = (name, fragen) => {
    fs.mkdirSync(path.join(tmp, 'fragen', name), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'fragen', name, name + '.json'), JSON.stringify({ paket: name, fragen }));
  };
  paket('Gut', [GUT, ZWEITE]);
  kaputt.forEach(([q], i) => paket('Kaputt' + i, [{ schwierigkeit: 1, kategorie: 'Test', ...q }]));
  return tmp;
}

async function spiel(scoring) {
  const TMP = kopie(), PORT = Number(process.env.TEST_PORT || 3700) + Math.floor(Math.random() * 9), B = 'http://127.0.0.1:' + PORT;
  let log = '', beendet = false;
  const srv = spawn(process.execPath, ['server.js'], { cwd: TMP, env: { ...process.env, PORT: String(PORT), NO_BROWSER: '1' } });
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
    const ids = [], verb = [], tv = { view: null, hintsGesehen: new Set(), zuViel: false }, handy = {};
    verb.push(sse('role=tv', v => {
      tv.view = v;
      const q = v.question;
      if (v.phase === 'question' && q && q.kind === 'wer') { tv.hintsGesehen.add(q.hints.length); if (q.hints.length !== q.hinweis + 1) tv.zuViel = true; }
    }));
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
      ok(gut && gut.count === 2, 'Gute Fragen werden geladen');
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
    ok(tv.view.phase === 'question' && q.kind === 'wer', `Frage läuft als „Wer bin ich?“ (${q.kind})`);
    ok(q.label === 'Wer oder was bin ich?' && q.icon === '🕵️', `Label „${q.label}“ ${q.icon}`);
    ok(q.hintCount === 3 && q.hints.length === 1 && q.hinweis === 0, 'Am Anfang ist nur der erste Hinweis zu sehen');
    ok(q.loesung === undefined, 'Lösung bleibt während der Frage geheim');
    const pool = q.pool || [];
    ok(pool.length >= 2 && [...pool].sort((a, b) => a.localeCompare(b, 'de')).join() === pool.join(), `Vorschläge alphabetisch (${pool.join(', ')})`);
    const andere = q.text === 'Was bin ich?' ? 'Albert Einstein' : 'Elefant', loes = q.text === 'Was bin ich?' ? 'Elefant' : 'Albert Einstein';
    ok(pool.includes(andere), 'Lösung der anderen „Wer bin ich?“-Frage im Paket steht mit in den Vorschlägen');
    ok(new Set(pool).size === pool.length && pool.includes(loes), 'Lösung genau einmal dabei');
    ok(JSON.stringify(q.werte) === (scoring === 'level' ? '[3,2,1]' : '[1000,670,330]'), `Punkte je Hinweis ${JSON.stringify(q.werte)}`);
    const [st] = await post('/api/answer', { id: ids[2], wahl: 999 });
    ok(st >= 400, 'ungültige Wahl wird abgelehnt');
    const falsch = pool.findIndex(x => x !== loes);
    await post('/api/answer', { id: ids[0], wahl: pool.indexOf(loes) });                      // Anna: sofort richtig
    for (let i = 0; i < 400 && tv.view.question.hinweis < 1; i++) await sleep(50);
    ok(tv.view.question.hinweis === 1 && tv.view.question.hints.length === 2, 'Nach 10 s kommt Hinweis 2 (per Broadcast)');
    ok(tv.view.question.eingeloggt && tv.view.question.eingeloggt[ids[0]] === 0, 'Fernseher weiß, dass Anna bei Hinweis 1 eingeloggt hat');
    ok(!JSON.stringify(tv.view).includes('"wahl"'), 'Was jemand getippt hat, bleibt bis zur Auflösung geheim');
    await post('/api/answer', { id: ids[1], wahl: falsch });                                     // Ben: Hinweis 2, falsch
    for (let i = 0; i < 400 && tv.view.question.hinweis < 2; i++) await sleep(50);
    await post('/api/answer', { id: ids[2], wahl: pool.indexOf(loes) });                      // Cem: Hinweis 3, richtig → alle fertig
    for (let i = 0; i < 1000 && !(tv.view.phase === 'reveal' && tv.view.players.every(p => p.result)); i++) await sleep(50);
    ok(!tv.zuViel, 'Nie mehr Hinweise geschickt als gerade dran sind');
    const vq = tv.view.question, r = Object.fromEntries(tv.view.players.map(p => [p.name, p.result]));
    ok(vq.loesung === loes && vq.hints.length === 3, 'Auflösung: Lösung und alle Hinweise');
    ok(r.Anna.correct && r.Anna.hinweis === 0, 'Anna: richtig bei Hinweis 1');
    ok(!r.Ben.correct && r.Ben.hinweis === 1 && r.Ben.gain === 0 && r.Ben.wahl === pool[falsch], 'Ben: falsch, 0 Punkte, kein Abzug');
    ok(r.Cem.correct && r.Cem.hinweis === 2, 'Cem: richtig bei Hinweis 3');
    if (scoring === 'level') ok(r.Anna.gain === 3 && r.Cem.gain === 1, `nach Schwierigkeit: 3 / 1 (Anna ${r.Anna.gain}, Cem ${r.Cem.gain})`);
    else ok(r.Anna.gain >= 1000 && r.Cem.gain >= 330 && r.Cem.gain < 500, `nach Schnelligkeit: nach Hinweis (Anna ${r.Anna.gain}, Cem ${r.Cem.gain})`);
    // eigene Verbindung: Die Nachricht ans Handy kann kurz nach der an den Fernseher ankommen
    for (let i = 0; i < 60 && !(handy.Anna && handy.Anna.me && handy.Anna.me.result); i++) await sleep(50);
    const ha = handy.Anna && handy.Anna.me;
    ok(ha && ha.answer && ha.answer.hinweis === 0 && ha.result && ha.result.correct, 'Annas Handy bekommt eigene Antwort und Ergebnis');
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
