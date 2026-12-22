// Spielablauf in Sonderfällen: Anhalten/Fortsetzen (Punkte, Hinweise), Handy kurz weg, Doppeltipp auf „Weiter“,
// Schätzfragen mit Komma, Fragenplan und Extras im Pub-Quiz, Spieler, die nach Hause gehen.
// Startet den Server in einer Kopie. Aufruf: node code-pruefung/spielablauf.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
let PORT = Number(process.env.TEST_PORT || 4100);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fehler = 0;
const ok = (bed, text) => { console.log((bed ? '  ✓ ' : '  ✗ ') + text); if (!bed) fehler++; };
const OHNE = /^(\.git|node_modules|_repo|Technik-Test|code-pruefung|\.fragen-.*|\.https|(einstellungen|verlauf|bestenliste|meldungen|hue|pubquiz|host|abend|spotify|https|fehler|fragen-quelle)\.json.*)$/;
const wahl = (n, s = 1) => ({ kategorie: 'Test', frage: `Frage ${n}?`, antworten: ['Richtig', 'Falsch A', 'Falsch B', 'Falsch C'], schwierigkeit: s });

async function spiel(titel, { fragen, einst = {}, env = {}, dateien = {} }, test) {
  console.log(titel);
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'quizabend-')), port = PORT++, B = 'http://127.0.0.1:' + port;
  fs.cpSync(ROOT, TMP, { recursive: true, filter: src => !OHNE.test(path.basename(src)) });
  fs.mkdirSync(path.join(TMP, 'fragen', 'Test'), { recursive: true });
  fs.writeFileSync(path.join(TMP, 'fragen', 'Test', 'Test.json'), JSON.stringify({ paket: 'Test', fragen }));
  fs.writeFileSync(path.join(TMP, 'einstellungen.json'), JSON.stringify({ blocks: [{ count: einst.count || fragen.length, disabled: [] }], special: { on: false, mult: 2 }, risk: { on: false }, liste: { on: false }, pause: { on: false, minutes: 0 }, pub: { on: false, handys: false }, scoring: 'speed', ...einst }));
  for (const [f, d] of Object.entries(dateien)) fs.writeFileSync(path.join(TMP, f), JSON.stringify(d));
  let log = '', aus = false;
  const srv = spawn(process.execPath, ['server.js'], { cwd: TMP, env: { ...process.env, PORT: String(port), NO_BROWSER: '1', SEKUNDEN: '20', ...env } });
  srv.stdout.on('data', d => { log += d; }); srv.stderr.on('data', d => { log += d; }); srv.on('exit', () => { aus = true; });
  const V = {}, verb = {};
  const g = { V, TMP,
    post: (p, b) => fetch(B + p, { method: 'POST', body: JSON.stringify(b) }).then(async r => ({ status: r.status, ...(await r.json().catch(() => ({}))) })),
    an(id) {
      const c = verb[id] = new AbortController();
      fetch(B + (id === 'tv' ? '/events?role=tv' : '/events?id=' + id), { signal: c.signal }).then(async r => { let b = ''; for await (const t of r.body.pipeThrough(new TextDecoderStream())) { b += t; const z = b.split('\n\n'); b = z.pop(); for (const e of z) { const m = /^data: (.*)$/m.exec(e); if (m) V[id] = JSON.parse(m[1]); } } }).catch(() => {});
    },
    weg: id => verb[id].abort(),
    async dazu(name, avatar) { const j = await g.post('/api/join', { name, avatar }); g.an(j.id); await sleep(60); return j.id; },
    async warte(bed, ms = 15000) { for (const ende = Date.now() + ms; Date.now() < ende;) { if (V.tv && bed(V.tv)) return true; await sleep(30); } return false; },
    // bis zu dieser Phase weiterschalten; stand mitschicken, damit nichts übersprungen wird
    async bis(phase, qNum, ms = 20000) {
      for (const ende = Date.now() + ms; Date.now() < ende;) {
        const v = V.tv; if (v && v.phase === phase && (!qNum || v.qNum === qNum)) return true;
        if (v) await g.post('/api/advance', { role: 'tv', phase: v.phase, qNum: v.qNum }); await sleep(60);
      } return false;
    },
    async start(...ids) { for (const id of ids) await g.post('/api/bereit', { id }); await sleep(100); await g.post('/api/advance', { id: ids[0] }); } };
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/pakete'); break; } catch (_) { await sleep(100); } }
    g.an('tv'); await sleep(150);
    await test(g);
  } catch (e) { ok(false, 'Unerwarteter Fehler: ' + (e.stack || e)); }
  const schlimm = /(TypeError|ReferenceError|RangeError|uncaught)/i.test(log) || aus;
  if (schlimm) { ok(false, 'Fehler im Server-Protokoll'); console.log(log.slice(-2500)); }
  Object.values(verb).forEach(c => c.abort()); srv.kill(); fs.rmSync(TMP, { recursive: true, force: true });
}
const punkte = (v, id) => v.players.find(p => p.id === id).result.gain;

(async () => {
  await spiel('Anhalten und Fortsetzen', { fragen: [wahl(1), wahl(2)] }, async g => {
    const a = await g.dazu('Anna', '🦊'), b = await g.dazu('Ben', '🐼');
    await g.start(a, b); await g.bis('question', 1);
    const i = g.V.tv.question.answers.indexOf('Richtig');
    await g.post('/api/answer', { id: a, choice: i });
    await g.post('/api/host', { id: a, action: 'pause' }); await sleep(3000);
    ok(g.V.tv.frozen, 'Spiel ist angehalten');
    g.weg(b); await sleep(5600);
    ok(g.V.tv.frozen && g.V.tv.phase === 'question', 'Handy des Letzten geht aus: Spiel bleibt angehalten');
    g.an(b); await sleep(200);
    await g.post('/api/host', { id: a, action: 'resume' }); await sleep(200);
    ok(!g.V.tv.frozen && g.V.tv.phase === 'question', 'läuft nach dem Fortsetzen weiter');
    await g.post('/api/answer', { id: b, choice: i });
    await g.warte(v => v.phase === 'reveal' && v.players.every(p => p.result));
    ok(punkte(g.V.tv, a) <= 1000 && punkte(g.V.tv, a) >= 950, `Pause gibt keine Extrapunkte (Anna ${punkte(g.V.tv, a)}, höchstens 1000)`);
    // Handy kurz weg: Frage bleibt offen; länger weg: Frage endet
    await g.bis('question', 2); await g.post('/api/answer', { id: a, choice: 0 });
    g.weg(b); await sleep(800);
    ok(g.V.tv.phase === 'question', 'Handy lädt neu: Frage bleibt offen');
    g.an(b); await sleep(300); g.weg(b);
    ok(await g.warte(v => v.phase !== 'question', 7000), 'länger als 5 s weg: Frage endet, niemand muss warten');
  });

  await spiel('Doppeltipp auf „Weiter“', { fragen: [wahl(1)] }, async g => {
    const a = await g.dazu('Anna', '🦊'), b = await g.dazu('Ben', '🐼');
    await g.start(a, b); await g.bis('scores');
    const v = g.V.tv, k = { id: a, phase: v.phase, qNum: v.qNum };
    const [, zwei] = await Promise.all([g.post('/api/advance', k), g.post('/api/advance', k)]); await sleep(200);
    ok(g.V.tv.phase === 'end' && zwei.veraltet, 'letzte Rangliste doppelt getippt: Siegerehrung kommt trotzdem');
  });

  await spiel('„Wer bin ich?“ und Komma', { fragen: [{ kategorie: 'Test', frage: 'Was bin ich?', werbinich: ['H1', 'H2', 'H3', 'H4'], loesung: 'Elefant', vorschlaege: ['Maus', 'Löwe', 'Tiger', 'Bär', 'Hase', 'Igel', 'Fuchs', 'Dachs', 'Reh', 'Hund', 'Katze'] }, { kategorie: 'Test', frage: 'Wie breit ist ein Tor?', schaetzen: 7.32, einheit: 'm' }] }, async g => {
    const a = await g.dazu('Anna', '🦊'), b = await g.dazu('Ben', '🐼');
    await g.start(a, b);
    for (let n = 1; n <= 2; n++) {
      await g.bis('question', n);
      if (g.V.tv.question.kind === 'wer') {
        await g.warte(v => v.question.hinweis === 1, 12000);
        await g.post('/api/host', { id: a, action: 'pause' }); await sleep(300); await g.post('/api/host', { id: a, action: 'resume' }); await sleep(400);
        ok(g.V.tv.question.hinweis === 1 && g.V.tv.question.hints.length === 2, 'Anhalten bei Hinweis 2: geht bei Hinweis 2 weiter');
        await g.post('/api/answer', { id: a, wahl: g.V.tv.question.pool.indexOf('Elefant') });
        await g.bis('reveal', n); await g.warte(v => v.players.every(p => p.result));
        ok(punkte(g.V.tv, a) <= 850, `volle Punkte gibt es nicht noch einmal (${punkte(g.V.tv, a)} statt 1000)`);
      } else {
        await g.post('/api/answer', { id: a, value: 7.22 }); await g.post('/api/answer', { id: b, value: 7.42 });
        await g.warte(v => v.phase === 'reveal' && v.players.every(p => p.result));
        const r = g.V.tv.players.map(p => p.result);
        ok(r.every(x => x.correct), '7,22 und 7,42 sind gleich nah an 7,32: beide „am nächsten dran“');
      }
    }
  });

  const pub = { pub: { on: true, handys: false }, special: { on: true, mult: 2 }, risk: { on: true }, liste: { on: true } };
  const top = { kategorie: 'Test', frage: 'Die 5 größten Dinge?', liste: 'Eins Zwei Drei Vier Fünf Sechs Sieben Acht Neun Zehn'.split(' '), top: 5 };
  await spiel('Fragenplan im Pub-Quiz', { fragen: [...Array.from({ length: 10 }, (_, i) => wahl(i + 1, 3)), top], einst: { ...pub, count: 5 } }, async g => {
    const h = await g.dazu('Gina', '🦊'), t = await g.dazu('Team', '🐼');
    let plan = await g.post('/api/plan', { id: h, action: 'get' });
    const li = plan.items.findIndex(x => x.kind === 'liste');
    const r = await g.post('/api/plan', { id: h, action: 'special', i: li });
    ok(li >= 0 && r.ok === false && /Top-Liste/.test(r.text), 'Top-Liste lässt sich nicht als Spezialfrage setzen');
    for (let k = 0; k < 6; k++) plan = await g.post('/api/plan', { id: h, action: 'reroll', i: k % 3 });
    ok(plan.items.filter(x => x.kind === 'liste').length === 1, '🎲 zieht keine zweite Top-Liste');
    const vorher = plan.items.map(x => x.uid), d = g.V[h];
    const einst = (await (await fetch(`http://127.0.0.1:${PORT - 1}/api/pakete`)).json()).settings;
    await g.post('/api/einstellungen', { id: h, settings: { ...einst, liste: { on: false } } });
    plan = await g.post('/api/plan', { id: h, action: 'get' });
    ok(plan.items.every(x => x.kind !== 'liste') && plan.items.filter((x, i) => x.uid === vorher[i]).length === 4, 'Top-Liste ausgeschaltet: nur sie wird ersetzt, der Rest vom Plan bleibt');
    // Uhr ging beim Anlegen vor (Pi ohne Internet): Plan gilt trotzdem nur für eine Runde
    await g.start(h, t); await g.bis('question', 1); await g.post('/api/host', { id: h, action: 'end' }); await g.bis('lobby');
    const neu = await g.post('/api/plan', { id: h, action: 'get' });
    ok(neu.items.map(x => x.uid).join() !== plan.items.map(x => x.uid).join(), 'nächste Runde: neuer Fragenplan');
    ok(d && d.me, 'Gamemaster ist noch da');
  });
  await spiel('Extras von Hand zurücknehmen', { fragen: Array.from({ length: 4 }, (_, i) => wahl(i + 1, 3)), einst: pub }, async g => {
    const h = await g.dazu('Gina', '🦊'), t = await g.dazu('Team', '🐼');
    await g.start(h, t); await g.bis('question', 1);
    const x = () => g.V[h].me.hostQ.extras, extra = (art, an) => g.post('/api/host', { id: h, action: 'extra', art, an });
    await extra('risk', true); await sleep(150);
    const gesetzt = x() && x().risk.naechste;
    await extra('special', true); await sleep(150); const verdraengt = !x().risk.naechste;
    await extra('special', false); await sleep(150);
    ok(gesetzt && verdraengt && x().risk.naechste, '⭐ setzen und zurücknehmen: Risikofrage steht wieder auf der nächsten Frage');
  });

  await spiel('Wer nach Hause geht', { fragen: [wahl(1)], env: { LOBBY_AWAY_MS: '1500' } }, async g => {
    const a = await g.dazu('Anna', '🦊'), b = await g.dazu('Ben', '🐼'), c = await g.dazu('Cleo', '🐸');
    g.weg(c); await sleep(900); g.an(c); await sleep(300); g.weg(c); await sleep(500);
    ok(g.V.tv.players.some(p => p.id === c), 'Lobby: kurz weg, wieder da, kurz weg → bleibt angemeldet');
    g.an(c); await sleep(200);
    await g.start(a, b, c); await g.bis('question', 1); g.weg(c);
    await g.bis('end'); await g.bis('lobby'); await sleep(2200);
    ok(!g.V.tv.players.some(p => p.id === c) && g.V.tv.players.length === 2, 'im Spiel gegangen: nach dem Spiel wird der Platz frei');
  });

  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlles in Ordnung.');
  process.exit(fehler ? 1 : 0);
})();
