// Antwortbilder ("antwortbilder", "antwortbildnachweise"): Einlesen, Fehlermeldungen, Mischen und wer was bekommt.
// Startet den Server in einer Kopie mit eigenem Testpaket. Aufruf: node code-pruefung/antwortbilder.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.TEST_PORT || 3700) + Math.floor(Math.random() * 9);
const B = 'http://127.0.0.1:' + PORT;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fehler = 0;
const ok = (bed, text) => { console.log((bed ? '  ✓ ' : '  ✗ ') + text); if (!bed) fehler++; };

const OHNE = new Set(['.git', 'node_modules', 'einstellungen.json', 'verlauf.json', 'hue.json', 'fragen-quelle.json', '.fragen-key', '.fragen-key.pub', '.fragen-known_hosts', '_repo', 'code-pruefung']);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'quizabend-'));
fs.cpSync(ROOT, TMP, { recursive: true, filter: src => !OHNE.has(path.basename(src)) });

const FORMEN = ['stern', 'kreis', 'quadrat', 'dreieck'];
const paket = (name, fragen) => {
  fs.mkdirSync(path.join(TMP, 'fragen', name, 'bilder'), { recursive: true });
  for (const f of FORMEN) fs.copyFileSync(path.join(ROOT, 'fragen', 'Technik-Test', 'bilder', `form-${f}.png`), path.join(TMP, 'fragen', name, 'bilder', `form-${f}.png`));
  fs.writeFileSync(path.join(TMP, 'fragen', name, name + '.json'), JSON.stringify({ paket: name, fragen }));
};
const bilder = FORMEN.map(f => `form-${f}.png`);
const auswahl = { antworten: ['Stern', 'Kreis', 'Quadrat', 'Dreieck'], schwierigkeit: 1, kategorie: 'Test' };
paket('Gut', [{ frage: 'Welches Bild zeigt den Stern?', antwortbilder: bilder, antwortbildnachweise: FORMEN.map(f => 'Nachweis ' + f), ...auswahl }]);
// Jede dieser Fragen muss abgelehnt werden
const kaputt = [
  [{ frage: 'Zu wenige Bilder?', antwortbilder: bilder.slice(0, 3), ...auswahl }, 'genau ein Bild je Antwort'],
  [{ frage: 'Bild fehlt?', antwortbilder: [...bilder.slice(0, 3), 'gibtsnicht.png'], ...auswahl }, 'Antwortbild "gibtsnicht.png" nicht gefunden'],
  [{ frage: 'Doppelt?', antwortbilder: [bilder[0], bilder[0], bilder[1], bilder[2]], ...auswahl }, 'jedes Bild nur einmal'],
  [{ frage: 'Mit Bild?', bild: bilder[0], antwortbilder: bilder, ...auswahl }, 'geht nicht zusammen mit "bild"'],
  [{ frage: 'Schätzfrage?', schaetzen: 5, antwortbilder: bilder, schwierigkeit: 1 }, 'geht nur zusammen mit "antworten"'],
  [{ frage: 'Nachweise falsch?', antwortbilder: bilder, antwortbildnachweise: ['nur einer'], ...auswahl }, 'genau einen Nachweis je Bild'],
  [{ frage: 'Nachweise ohne Bilder?', antwortbildnachweise: ['a', 'b', 'c', 'd'], ...auswahl }, '"antwortbildnachweise" braucht "antwortbilder"'],
];
kaputt.forEach(([q], i) => paket('Kaputt' + i, [q]));

let log = '';
const srv = spawn(process.execPath, ['server.js'], { cwd: TMP, env: { ...process.env, PORT: String(PORT), NO_BROWSER: '1', SEKUNDEN: '8' } });
srv.stdout.on('data', d => { log += d; });
srv.stderr.on('data', d => { log += d; });
let beendet = false;
srv.on('exit', code => { beendet = true; if (code) log += `\n[Server beendet mit Code ${code}]`; });
const post = (p, b) => fetch(B + p, { method: 'POST', body: JSON.stringify(b) }).then(r => r.json().then(d => [r.status, d]));
function sse(query, onView) {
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
}

(async () => {
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/pakete'); break; } catch (_) { await sleep(100); } }
    const ids = [], verb = [], tv = { view: null }, handy = { view: null };
    verb.push(sse('role=tv', v => { tv.view = v; }));
    for (const [name, avatar] of [['Anna', '🦊'], ['Ben', '🐼']]) {
      const [, j] = await post('/api/join', { name, avatar });
      ids.push(j.id); verb.push(sse('id=' + j.id, ids.length === 1 ? v => { handy.view = v; } : null));
    }
    await sleep(300);
    const d = await (await fetch(B + '/api/pakete')).json();
    const packs = d.groups.flatMap(g => g.packs);
    ok(packs.find(p => p.name === 'Gut') && packs.find(p => p.name === 'Gut').count === 1, 'Gute Frage mit Antwortbildern wird geladen');
    kaputt.forEach(([q, meldung], i) => {
      const p = packs.find(x => x.name === 'Kaputt' + i);
      ok(!p || p.count === 0, `abgelehnt: ${q.frage}`);
      ok(log.includes(meldung) || JSON.stringify(d).includes(meldung), `  Meldung „${meldung}“`);
    });
    const s = { ...d.settings, blocks: [{ count: 1, disabled: packs.filter(p => p.name !== 'Gut').map(p => p.id) }], pause: { on: false, minutes: 10 }, special: { on: false, mult: 2 }, risk: { on: false }, pub: { on: false } };
    await post('/api/einstellungen', { id: ids[0], settings: s });
    for (let runde = 0; runde < 3; runde++) {   // mehrmals, damit verschiedene Mischungen vorkommen
      for (const id of ids) await post('/api/bereit', { id });
      await sleep(200);
      await post('/api/advance', { id: ids[0] });
      for (let i = 0; i < 200 && !(tv.view && tv.view.phase === 'question'); i++) { await post('/api/advance', { role: 'tv' }); await sleep(80); }
      await sleep(150);
      const q = tv.view.question || {}, hq = (handy.view && handy.view.question) || {};
      if (!runde) {
        ok(tv.view.phase === 'question' && (q.answerImages || []).length === 4, 'Fernseher bekommt 4 Antwortbilder');
        ok((q.answerCredits || []).length === 4, 'Fernseher bekommt die Nachweise');
        ok(q.answers && q.answers.length === 4 && q.answers.every(a => a === ''), 'Während der Frage keine Namen (Fernseher)');
        ok(hq.answers && hq.answers.length === 4 && hq.answers.every(a => a === ''), 'Während der Frage keine Namen (Handy)');
        ok(!hq.answerImages && !hq.answerCredits, 'Handy bekommt keine Bilddateien (Dateiname könnte verraten)');
        ok((tv.view.vorladen || []).filter(u => /form-/.test(u)).length === 4, 'Fernseher lädt die 4 Antwortbilder vor');
        ok(q.label === 'Bilderrätsel', `Label „${q.label}“`);
      }
      const bilderFrage = q.answerImages || [];
      for (let i = 0; i < 100 && tv.view.phase !== 'reveal'; i++) { await post('/api/advance', { role: 'tv' }); await sleep(60); }
      const r = tv.view.question || {}, hr = (handy.view && handy.view.question) || {};
      const passt = (r.answers || []).every((a, i) => (r.answerImages[i] || '').endsWith(`form-${a.toLowerCase()}.png`) && (r.answerCredits[i] || '') === 'Nachweis ' + a.toLowerCase());
      ok(passt && JSON.stringify(r.answerImages) === JSON.stringify(bilderFrage), `Runde ${runde + 1}: Bild und Nachweis passen nach dem Mischen zur Antwort (${(r.answers || []).join(', ')})`);
      ok(r.answers[r.correct] === "Stern", `Runde ${runde + 1}: richtig ist „${r.answers[r.correct]}“ (Kachel ${"ABCD"[r.correct]})`);
      ok(hr.answers && hr.answers.join() === r.answers.join(), `Runde ${runde + 1}: bei der Auflösung sieht auch das Handy die Namen`);
      for (let i = 0; i < 300 && tv.view.phase !== 'end'; i++) { await post('/api/advance', { role: 'tv' }); await sleep(40); }
      await post('/api/advance', { id: ids[0] });   // Neue Runde → Lobby
      for (let i = 0; i < 50 && tv.view.phase !== 'lobby'; i++) await sleep(60);
    }
    verb.forEach(c => c.abort());
  } catch (e) {
    ok(false, 'Unerwarteter Fehler im Test: ' + (e.stack || e));
  }
  const absturz = /(TypeError|ReferenceError|SyntaxError|RangeError|Unhandled|uncaught)/i.test(log) || beendet;
  ok(!absturz, 'Keine Fehler im Server-Protokoll');
  if (absturz || fehler) console.log('\n--- Server-Protokoll ---\n' + log.slice(-3000));
  srv.kill();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlles in Ordnung.');
  process.exit(fehler ? 1 : 0);
})();
