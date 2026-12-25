// ▶️ Spiel nach einem Neustart fortsetzen (laufend.json): harter Abbruch mitten in der Frage, nach der Auflösung und in der
// Pause; Punkte, Reihenfolge der Fragen und Spieler bleiben, Handys kommen zurück, neues Handy über den Namen, Pub-Quiz.
// Aufruf: node code-pruefung/fortsetzen.js
'use strict';
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..'), PORT = Number(process.env.TEST_PORT || 3900) + 7;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-weiter-'));
const OHNE = new Set(['.git', 'node_modules', 'einstellungen.json', 'verlauf.json', 'bestenliste.json', 'abend.json', 'pubquiz.json', 'laufend.json', 'meldungen.json', 'hue.json', 'host.json', 'spielstaende.json', 'spielstaende',
  'fragen-quelle.json', '_repo', 'spotify.json', 'https.json', '.https', 'code-pruefung']);
fs.cpSync(ROOT, TMP, { recursive: true, filter: s => s === ROOT || !OHNE.has(path.basename(s)) });
fs.mkdirSync(path.join(TMP, 'fragen', 'Test'), { recursive: true });
fs.writeFileSync(path.join(TMP, 'fragen', 'Test', 'P.json'), JSON.stringify({ fragen: Array.from({ length: 12 }, (_, i) => ({ frage: 'Frage ' + i, antworten: ['richtig', 'b', 'c', 'd'] })) }));
const einst = pub => fs.writeFileSync(path.join(TMP, 'einstellungen.json'), JSON.stringify({ blocks: [{ count: 3, disabled: [] }, { count: 3, disabled: [] }], sound: { on: false }, special: { on: false }, risk: { on: false }, pause: { on: true, minutes: 10 }, pub: { on: pub, handys: false } }));
let fehler = 0; const ok = (b, t) => { console.log(`  ${b ? '✓' : '✗'} ${t}`); if (!b) fehler++; };
const sl = ms => new Promise(r => setTimeout(r, ms));
let srv = null, offen = [];
async function starten() {
  srv = spawn(process.execPath, ['server.js'], { cwd: TMP, env: { ...process.env, PORT: String(PORT), NO_BROWSER: '1', EXTRA_PORT: '' }, stdio: ['ignore', 'ignore', 'pipe'] });
  srv.stderr.on('data', d => { console.log('    [Server] ' + String(d).trim()); });
  for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${PORT}/api/pakete`); return; } catch (_) { await sl(100); } }
  throw new Error('Server startet nicht');
}
async function stecker() { offen.splice(0).forEach(r => r.destroy()); await new Promise(r => { srv.on('exit', r); srv.kill('SIGKILL'); }); }   // wie Stecker ziehen
const post = async (p, b) => { const r = await fetch(`http://127.0.0.1:${PORT}${p}`, { method: 'POST', body: JSON.stringify(b) }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
function zu(frage) {
  const c = { v: null }; let buf = '';
  c.req = http.get(`http://127.0.0.1:${PORT}/events?${frage}`, r => { r.setEncoding('utf8'); r.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const m = /^data: (.*)$/m.exec(buf.slice(0, i)); buf = buf.slice(i + 2); if (m) c.v = JSON.parse(m[1]); } }); r.on('error', () => {}); });
  c.req.on('error', () => {}); offen.push(c.req); return c;
}
let tv;
const weiter = async () => { await post('/api/advance', { role: 'tv' }); await sl(40); };
const bis = async (ph, n) => { for (let i = 0; i < 40 && !(tv.v.phase === ph && (!n || tv.v.qNum === n)); i++) await weiter(); return tv.v.phase === ph && (!n || tv.v.qNum === n); };
const antworten = async (id, richtig) => { const a = tv.v.question.answers; await post('/api/answer', { id, choice: richtig ? a.indexOf('richtig') : (a.indexOf('richtig') + 1) % 4 }); await sl(40); };
const beitreten = async (name, avatar) => { const { id } = await post('/api/join', { name, avatar }); zu('id=' + id); return id; };
const punkte = () => Object.fromEntries(tv.v.players.map(p => [p.name, p.score]));
const fragen = () => JSON.parse(fs.readFileSync(path.join(TMP, 'laufend.json'), 'utf8')).state.questions.map(q => q.uid).join();
async function hoch() {   // Neustart, Host im Menü tippt „Weiterspielen“
  await starten(); tv = zu('role=tv'); await sl(120);
  const { id } = await post('/api/menue', { action: 'anmelden' }); const h = zu('id=' + id); await sl(80);
  const m = tv.v.menue; await post('/api/menue', { id, action: 'weiter' }); await sl(750);
  return { id, m, h };
}
(async () => {
  try {
    einst(false); await starten(); tv = zu('role=tv');
    const anna = await beitreten('Anna', '🦊'), ben = await beitreten('Ben', '🐼'), cleo = await beitreten('Cleo', '🐸'); await sl(80);
    for (const id of [anna, ben, cleo]) await post('/api/bereit', { id });
    console.log('Stecker gezogen mitten in Frage 2');
    await bis('question', 1); await antworten(anna, true); await antworten(ben, false); await bis('reveal', 1);
    const p1 = punkte(); ok(p1.Anna > 0 && p1.Ben === 0, 'Frage 1 gewertet');
    await bis('question', 2); await antworten(ben, true);
    const plan = fragen(), text2 = tv.v.question.text;
    await stecker(); let r = await hoch();
    ok(r.m.staende[0].laeuft && r.m.staende[0].laeuft.frage === 2 && r.m.staende[0].laeuft.von === 6, 'Hauptmenü zeigt „Frage 2 von 6“');
    ok(tv.v.phase === 'wieder' && tv.v.wieder.frage === 2 && tv.v.players.length === 3 && !tv.v.question, 'Zwischenbildschirm mit allen Spielern, ohne Frage');
    ok(tv.v.fehlt.length === 3, 'alle fehlen noch');
    await weiter(); ok(tv.v.phase === 'wieder', 'ohne Spieler geht es nicht weiter');
    ok((await post('/api/join', { id: anna, von: r.id })).id === anna, 'Annas Handy kommt mit seiner alten Kennung zurück'); let ca = zu('id=' + anna); await sl(80);
    ok(ca.v.me.canLead && ca.v.vip === anna, 'und ist Host, weil es das Menü bedient hat');
    ok((await post('/api/join', { name: 'ben' })).id === ben, 'Ben kommt mit einem neuen Handy über den Namen zurück'); zu('id=' + ben); await sl(80);
    ok((await post('/api/join', { name: 'Anna', avatar: '🐨' })).status === 409, 'ein verbundener Spieler lässt sich nicht übernehmen');
    ok(tv.v.fehlt.length === 1 && tv.v.fehlt[0].name === 'Cleo', 'nur Cleo fehlt noch');
    ok(JSON.stringify(punkte()) === JSON.stringify(p1), 'Punkte wie vor dem Neustart');
    await weiter(); await bis('question', 2);
    ok(tv.v.question.text === text2 && tv.v.qNum === 2, 'dieselbe Frage 2 noch einmal');
    ok(!tv.v.players.some(p => p.answered), 'die alte Antwort zählt nicht mehr');
    await antworten(ben, true); await antworten(anna, false); await bis('reveal', 2);
    console.log('Stecker gezogen nach der Auflösung');
    const p2 = punkte(); await stecker(); r = await hoch();
    ok(tv.v.wieder.frage === 3 && JSON.stringify(punkte()) === JSON.stringify(p2), 'Frage 2 zählt, weiter mit Frage 3');
    ok(fragen() === plan, 'gleiche Fragen in gleicher Reihenfolge');
    await post('/api/join', { id: anna, von: r.id }); ca = zu('id=' + anna); await post('/api/join', { id: ben }); zu('id=' + ben); await sl(80);
    await weiter(); ok(await bis('question', 3), 'Frage 3 kommt');
    ok(await bis('pause'), 'Pause nach Block 1');
    console.log('Stecker gezogen in der Pause');
    await stecker(); r = await hoch();
    ok(tv.v.wieder.frage === 4, 'weiter mit Block 2');
    await post('/api/join', { id: ben }); zu('id=' + ben); await sl(80); await weiter();
    ok(tv.v.phase === 'block' && tv.v.block.num === 2, 'Blockansage 2, ohne noch einmal Pause');
    ok((await post('/api/join', { name: 'Cleo' })).id === cleo, 'Cleo kommt mitten im Spiel zurück'); zu('id=' + cleo);
    ok(await bis('end'), 'Spiel zu Ende gespielt');
    ok(!fs.existsSync(path.join(TMP, 'laufend.json')) && tv.v.bestenliste.spiele === 1, 'einmal in der Bestenliste, nichts mehr zum Fortsetzen');
    ok(tv.v.rueckblick && tv.v.rueckblick.verlauf, 'Rückblick umfasst das ganze Spiel');
    await stecker(); r = await hoch(); ok(tv.v.phase === 'lobby', 'danach startet „Weiterspielen“ in die Lobby');

    console.log('Verwerfen');
    const a2 = await beitreten('Anna', '🦊'), b2 = await beitreten('Ben', '🐼'); await sl(60); for (const id of [a2, b2]) await post('/api/bereit', { id });
    await bis('question', 1); await stecker(); r = await hoch(); await post('/api/join', { id: a2, von: r.id }); zu('id=' + a2); await sl(80);
    ok((await post('/api/host', { id: a2, action: 'verwerfen' })).ok, 'Host setzt nicht fort'); await sl(60);
    ok(tv.v.phase === 'lobby' && tv.v.players.length === 1 && !fs.existsSync(path.join(TMP, 'laufend.json')), 'Lobby, Datei weg');
    await stecker();

    console.log('Pub-Quiz: Gamemaster');
    fs.rmSync(path.join(TMP, 'einstellungen.json')); einst(true); await starten(); tv = zu('role=tv');
    const gm = await beitreten('Marcel', '🥒'), t1 = await beitreten('Quizzlies', '🦉'), t2 = await beitreten('Rater', '🐙'); await sl(80);
    for (const id of [t1, t2]) await post('/api/bereit', { id });
    await bis('question', 1); await antworten(t1, true); await bis('reveal', 1); await bis('question', 2);
    await stecker(); r = await hoch();
    ok(tv.v.pub && tv.v.players.length === 2 && tv.v.fehlt.some(f => f.name === 'Marcel' && f.host), 'Gamemaster steht nicht bei den Teams, lässt sich aber antippen');
    await post('/api/join', { name: 'Marcel', von: r.id }); const cg = zu('id=' + gm); await post('/api/join', { id: t1 }); zu('id=' + t1); await sl(80);
    ok(cg.v.me.isHost && cg.v.me.canLead, 'Marcel ist wieder Gamemaster');
    ok(tv.v.players.find(p => p.name === 'Quizzlies').score > 0, 'Punkte der Teams sind da');
    await weiter(); ok(await bis('question', 2), 'weiter mit Frage 2');
    await stecker(); r = await hoch(); const neu = (await post('/api/join', { name: 'Tina', avatar: '🐨', von: r.id })).id, cn = zu('id=' + neu); await sl(80);
    ok(cn.v.me.isHost && tv.v.players.length === 2, 'ein anderer Host übernimmt als Gamemaster, der alte wird kein Team');
    const ig = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8'); ok(ig.includes('laufend.json'), 'laufend.json steht in .gitignore');
  } catch (e) { console.error(e); fehler++; }
  finally { try { await stecker(); } catch (_) {} fs.rmSync(TMP, { recursive: true, force: true }); }
  console.log(fehler ? `\n${fehler} Fehler` : '\nAlles in Ordnung.');
  process.exit(fehler ? 1 : 0);
})();
