// 💾 Hauptmenü und Spielstände: bestehende Dateien werden Platz 1, jeder Spielstand hat eigene Bestenliste, Fragen und
// Einstellungen, Rechte im Menü (ohne PIN: wer zuerst da ist, mit PIN: nur Angemeldete), Übergabe der Krone beim Beitreten,
// Neustart, Umbenennen, Löschen.  Aufruf: node code-pruefung/spielstaende.js
'use strict';
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..'), PORT = Number(process.env.TEST_PORT || 3900) + 6;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-staende-'));
const OHNE = new Set(['.git', 'node_modules', 'einstellungen.json', 'verlauf.json', 'bestenliste.json', 'abend.json', 'pubquiz.json', 'meldungen.json', 'hue.json', 'host.json', 'spielstaende.json', 'spielstaende',
  'fragen-quelle.json', '_repo', 'spotify.json', 'https.json', '.https', 'code-pruefung']);
fs.cpSync(ROOT, TMP, { recursive: true, filter: s => s === ROOT || !OHNE.has(path.basename(s)) });
fs.mkdirSync(path.join(TMP, 'fragen', 'Test'), { recursive: true });
fs.writeFileSync(path.join(TMP, 'fragen', 'Test', 'P.json'), JSON.stringify({ fragen: Array.from({ length: 6 }, (_, i) => ({ frage: 'Frage ' + i, antworten: ['a', 'b', 'c', 'd'] })) }));
// Bestand wie vor dem Hauptmenü
const J = f => JSON.parse(fs.readFileSync(path.join(TMP, f), 'utf8')), W = (f, o) => fs.writeFileSync(path.join(TMP, f), JSON.stringify(o));
W('bestenliste.json', { seit: '2026-01-01T00:00:00Z', spiele: 12, teamSpiele: 0, teams: {}, spieler: { anna: { name: 'Anna', avatar: '🦊', spiele: 12, siege: 7, zweite: 0, dritte: 0, preise: {}, serie: 0, zuletzt: '2026-12-01T00:00:00Z' } } });
W('verlauf.json', { 'Test/P#0': 1 });
W('einstellungen.json', { blocks: [{ count: 3, disabled: [] }], sound: { on: false }, scoring: 'level' });

let fehler = 0; const ok = (b, t) => { console.log(`  ${b ? '✓' : '✗'} ${t}`); if (!b) fehler++; };
const sl = ms => new Promise(r => setTimeout(r, ms));
let srv = null; const offen = [];
async function starten() {
  srv = spawn(process.execPath, ['server.js'], { cwd: TMP, env: { ...process.env, PORT: String(PORT), NO_BROWSER: '1', EXTRA_PORT: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stderr.on('data', d => console.log('    [Server] ' + String(d).trim()));
  for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${PORT}/api/pakete`); return; } catch (_) { await sl(100); } }
  throw new Error('Server startet nicht');
}
async function stoppen() { offen.splice(0).forEach(r => r.destroy()); await new Promise(r => { srv.on('exit', r); srv.kill(); }); }
const post = async (p, b) => { const r = await fetch(`http://127.0.0.1:${PORT}${p}`, { method: 'POST', body: JSON.stringify(b) }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
function zu(frage) {   // SSE-Verbindung, v = letzter Stand
  const c = { v: null }; let buf = '';
  c.req = http.get(`http://127.0.0.1:${PORT}/events?${frage}`, r => { r.setEncoding('utf8'); r.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const m = /^data: (.*)$/m.exec(buf.slice(0, i)); buf = buf.slice(i + 2); if (m) c.v = JSON.parse(m[1]); } }); r.on('error', () => {}); });
  c.req.on('error', () => {}); offen.push(c.req); return c;
}
const menue = (id, action, x) => post('/api/menue', { id, action, ...x });
const handy = async () => { const { id } = await menue(undefined, 'anmelden'); const c = zu('id=' + id); c.id = id; await sl(80); return c; };

(async () => {
  try {
    await starten();
    console.log('Nach dem Einschalten');
    const tv = zu('role=tv'); await sl(150);
    ok(tv.v.menue && tv.v.menue.seite === 'haupt', 'Fernseher zeigt das Hauptmenü');
    ok(tv.v.menue.staende.length === 6 && tv.v.menue.staende[0].name === 'Spielstand 1' && tv.v.menue.staende[1] === null, 'was es schon gab, ist Platz 1');
    ok(tv.v.menue.waehlt === false, 'ohne Handy zeigt der Fernseher, wo es losgeht');
    const host = await handy(), gast = await handy();
    ok(tv.v.menue.waehlt === true, 'mit Handy „Gleich geht\'s los“');
    ok(host.v.me.canMenue && host.v.me.canTech && !gast.v.me.canMenue, 'ohne PIN steuert, wer zuerst da ist');
    ok((await menue(gast.id, 'weiter')).status === 403 && (await menue('falsch', 'weiter')).status === 403, 'andere dürfen nichts auswählen');

    console.log('Weiterspielen');
    await menue(host.id, 'weiter'); await sl(100);
    ok(!tv.v.menue && tv.v.stand === 'Spielstand 1' && tv.v.bestenliste.spiele === 12, 'Lobby mit der alten Bestenliste (12 Spiele)');
    ok(tv.v.packs.scoring === 'level' && tv.v.packs.blocks[0].count === 3, 'mit den alten Einstellungen');
    ok(!host.v.me, 'das Handy darf jetzt seinen Namen eintippen');
    const ben = (await post('/api/join', { name: 'Ben', avatar: '🐼', von: gast.id })).id, cb = zu('id=' + ben); await sl(80);
    ok(!cb.v.me.canLead, 'Ben ist schneller, wird aber nicht Host');
    const anna = (await post('/api/join', { name: 'Anna', avatar: '🦊', von: host.id })).id, ca = zu('id=' + anna); await sl(80);
    ok(ca.v.me.canLead && ca.v.vip === anna, 'Anna hat das Menü bedient und bekommt die Krone');

    console.log('Neues Spiel');
    ok((await menue(ben, 'oeffnen')).status === 403, 'Ben darf nicht zurück ins Hauptmenü');
    await post('/api/bereit', { id: ben });
    ok((await menue(anna, 'oeffnen')).ok, 'Anna öffnet das Hauptmenü aus der Lobby'); await sl(80);
    ok(tv.v.menue && tv.v.players.length === 2 && !tv.v.players.some(p => p.ready), 'alle bleiben angemeldet, niemand ist bereit');
    ok(!(await menue(anna, 'neu', { name: '  ' })).ok && !(await menue(anna, 'neu', { name: 'spielstand 1' })).ok && tv.v.menue, 'leerer und doppelter Name abgelehnt');
    ok((await menue(anna, 'neu', { name: 'Arbeit', pub: true })).ok, 'neuer Spielstand „Arbeit“ (Pub-Quiz)'); await sl(80);
    ok(tv.v.stand === 'Arbeit' && tv.v.pub && tv.v.bestenliste.spiele === 0, 'Pub-Quiz mit leerer Bestenliste');
    const pk = await (await fetch(`http://127.0.0.1:${PORT}/api/pakete`)).json();
    ok(pk.history.played === 0, 'alle Fragen gelten als neu');
    ok(pk.settings.blocks[0].count === 3 && pk.settings.sound.on === false, 'Blöcke und Ton übernommen');
    await post('/api/einstellungen', { id: anna, settings: { ...pk.settings, pub: { on: false }, blocks: [{ count: 2, disabled: [] }] } });

    console.log('Spielen zählt nur im geladenen Spielstand');
    for (const id of [anna, ben]) await post('/api/bereit', { id });
    await post('/api/advance', { id: anna }); await sl(80);
    ok(tv.v.phase !== 'lobby', 'Spiel läuft');
    ok(!(await menue(anna, 'oeffnen')).ok, 'während des Spiels kein Hauptmenü');
    for (let i = 0; i < 80 && tv.v.phase !== 'end'; i++) { await post('/api/advance', { id: anna }); await sl(40); }
    ok(tv.v.phase === 'end' && tv.v.bestenliste.spiele === 1, 'Spiel zu Ende, 1 Spiel in der Bestenliste');
    await sl(1600);
    ok(Object.keys(J('spielstaende/2/verlauf.json')).length === 2 && Object.keys(J('verlauf.json')).length === 1, 'gespielte Fragen nur bei „Arbeit“ gemerkt');
    ok(J('bestenliste.json').spiele === 12 && J('spielstaende/2/bestenliste.json').spiele === 1, 'Bestenlisten getrennt');
    await post('/api/advance', { id: anna }); await sl(80);

    console.log('Wechseln, Neustart');
    await menue(anna, 'oeffnen'); await sl(80);
    const s2 = tv.v.menue.staende[1];
    ok(s2.aktiv && s2.spiele === 1 && s2.avatare.length === 2 && s2.zuletzt, 'Liste zeigt Spiele, Avatare und Datum');
    await menue(anna, 'laden', { nr: 5 }); ok(tv.v.menue, 'leerer Platz lässt sich nicht laden');
    await menue(anna, 'laden', { nr: 1 }); await sl(750);
    ok(tv.v.stand === 'Spielstand 1' && tv.v.bestenliste.spiele === 12 && tv.v.packs.blocks[0].count === 3, 'zurück im ersten Spielstand, alles wie vorher');
    await post('/api/pin', { id: anna, action: 'set', pin: '1234' });
    const token = (await post('/api/pin', { id: anna, action: 'login', pin: '1234' })).token;
    await stoppen(); await starten();
    const tv2 = zu('role=tv'), erstes = await handy(), h2 = await handy(); await sl(100);
    ok(tv2.v.menue && tv2.v.menue.staende.filter(Boolean).length === 2, 'nach dem Neustart wieder das Hauptmenü mit beiden Spielständen');
    ok(!erstes.v.me.canMenue && !h2.v.me.canMenue, 'mit PIN reicht „zuerst da“ nicht');
    await post('/api/pin', { id: h2.id, action: 'token', token }); await sl(80);
    ok(h2.v.me.canMenue && !erstes.v.me.canMenue, 'das gemerkte Handy steuert, ohne Namen');
    await post('/api/pin', { id: erstes.id, action: 'login', pin: '1234' }); await sl(80);
    ok(erstes.v.me.canMenue && h2.v.me.canMenue && h2.v.pin.set, 'ein anderes Handy meldet sich mit der PIN an; beide Angemeldeten dürfen, auch ohne Krone');
    await menue(h2.id, 'laden', { nr: 2 }); await sl(750);
    const anna2 = (await post('/api/join', { name: 'Anna', avatar: '🦊', von: h2.id })).id, c2 = zu('id=' + anna2); await sl(80);
    ok(c2.v.me.authed && c2.v.me.canLead && c2.v.me.canTech, 'nach dem Beitreten weiter angemeldet und Host');

    console.log('Bearbeiten');
    await menue(anna2, 'oeffnen');
    ok((await menue(anna2, 'umbenennen', { nr: 1, name: 'Freunde' })).ok && !(await menue(anna2, 'umbenennen', { nr: 1, name: 'arbeit' })).ok, 'umbenennen, aber kein doppelter Name');
    for (const n of ['C', 'D', 'E', 'F']) { await menue(anna2, 'neu', { name: n }); await menue(anna2, 'oeffnen'); }
    ok(!(await menue(anna2, 'neu', { name: 'G' })).ok, 'ein siebter passt nicht'); await sl(50);
    ok(tv2.v.menue.staende.every(Boolean) && tv2.v.menue.staende[5].aktiv, 'alle 6 Plätze belegt');
    await menue(anna2, 'loeschen', { nr: 6 }); await sl(50);
    ok(!tv2.v.menue.staende[5] && tv2.v.menue.staende.filter(s => s && s.aktiv).length === 1 && !fs.existsSync(path.join(TMP, 'spielstaende/6')), 'geladenen Spielstand gelöscht, ein anderer rückt nach');
    await menue(anna2, 'loeschen', { nr: 1 });
    ok(!fs.existsSync(path.join(TMP, 'bestenliste.json')) && !fs.existsSync(path.join(TMP, 'verlauf.json')), 'Platz 1 gelöscht: Dateien weg');
    await menue(anna2, 'neu', { name: 'Familie' }); await sl(80);
    ok(tv2.v.stand === 'Familie' && tv2.v.bestenliste.spiele === 0 && J('spielstaende.json').aktiv === 1, 'neuer Spielstand nimmt den freien Platz 1, leer');
    ok(J('einstellungen.json').sound.on === false, 'der Ton bleibt überall aus');
    const ig = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
    ok(ig.includes('spielstaende.json') && ig.includes('spielstaende/'), 'Spielstände stehen in .gitignore');
  } catch (e) { console.error(e); fehler++; }
  finally { try { await stoppen(); } catch (_) {} fs.rmSync(TMP, { recursive: true, force: true }); }
  console.log(fehler ? `\n${fehler} Fehler` : '\nAlles in Ordnung.');
  process.exit(fehler ? 1 : 0);
})();
