// Pub-Quiz merkt sich etwas über einen Neustart (z. B. „Update holen“) hinweg:
// den Modus selbst (einstellungen.json), den Fragenplan samt Spezialfrage und die Team-Lampen
// (über den Teamnamen, in pubquiz.json). Startet den Server zweimal in einer Kopie.
// Aufruf: node code-pruefung/pub-merken.js   (läuft auch in der GitHub-Prüfung). Ändert nichts am Projekt selbst.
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

const OHNE = new Set(['.git', 'node_modules', 'einstellungen.json', 'verlauf.json', 'bestenliste.json', 'meldungen.json', 'hue.json', 'pubquiz.json', 'host.json', 'fragen-quelle.json', '.fragen-key', '.fragen-key.pub', '.fragen-known_hosts', '_repo']);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'quizabend-'));
fs.cpSync(ROOT, TMP, { recursive: true, filter: src => !OHNE.has(path.basename(src)) && !src.startsWith(path.join(ROOT, 'code-pruefung')) });
const testpaket = { paket: 'Merken', fragen: Array.from({ length: 12 }, (_, i) => (
  { kategorie: 'Test', frage: `Frage ${i + 1}?`, antworten: ['Richtig', 'Falsch A', 'Falsch B', 'Falsch C'], schwierigkeit: 1 + (i % 3) })) };
fs.mkdirSync(path.join(TMP, 'fragen', 'Merken'), { recursive: true });
fs.writeFileSync(path.join(TMP, 'fragen', 'Merken', 'Merken.json'), JSON.stringify(testpaket, null, 2));
// Hue „eingerichtet“ mit erfundener Bridge (nicht erreichbar – für die Zuordnung reicht die Lampenliste)
fs.writeFileSync(path.join(TMP, 'hue.json'), JSON.stringify({ enabled: true, ip: '192.0.2.10', appKey: 'x', group: 'g',
  target: { kind: 'room', id: 'r', name: 'Wohnzimmer' }, lights: [{ id: 'l1', name: 'Stehlampe', color: true }, { id: 'l2', name: 'Regal', color: true }] }));

let log = '', srv = null, beendet = false;
function starten() {
  srv = spawn(process.execPath, ['server.js'], { cwd: TMP, env: { ...process.env, PORT: String(PORT), NO_BROWSER: '1' } });
  srv.stdout.on('data', d => { log += d; });
  srv.stderr.on('data', d => { log += d; });
  srv.on('exit', code => { if (code && code !== 143 && code !== null) { beendet = true; log += `\n[Server beendet mit Code ${code}]`; } });
}
async function bereit() { for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/pakete'); return; } catch (_) { await sleep(100); } } }
const post = (p, b) => fetch(B + p, { method: 'POST', body: JSON.stringify(b) }).then(r => r.json().then(d => [r.status, d]));
function sse(query) { const ctl = new AbortController(); fetch(B + '/events?' + query, { signal: ctl.signal }).then(r => r.body.getReader().read()).catch(() => {}); return ctl; }

(async () => {
  const verb = [];
  try {
    starten(); await bereit();
    let [, host] = await post('/api/join', { name: 'Gamemaster', avatar: '🦊' }); verb.push(sse('id=' + host.id));
    const [, team] = await post('/api/join', { name: 'Schlaumeier', avatar: '🐼' }); verb.push(sse('id=' + team.id));
    await sleep(400);
    const d = await (await fetch(B + '/api/pakete')).json();
    await post('/api/einstellungen', { id: host.id, settings: { ...d.settings, pub: { on: true }, special: { on: true, mult: 2 }, blocks: [{ count: 6, disabled: [] }] } });
    const [, plan] = await post('/api/plan', { id: host.id, action: 'get' });
    const [, plan2] = await post('/api/plan', { id: host.id, action: 'special', i: 3 });
    ok(plan.items && plan.items.length === 6 && plan2.special === plan.items[3].uid, 'Fragenplan mit Spezialfrage (Frage 4) angelegt');
    const [, tl] = await post('/api/hue', { id: host.id, action: 'teamlampe', light: 'l2', team: team.id });
    ok(tl.ok && tl.namen && tl.namen.l2 === 'schlaumeier', 'Team-Lampe „Regal“ → Schlaumeier (über den Namen)');
    await sleep(500);
    const gemerkt = JSON.parse(fs.readFileSync(path.join(TMP, 'pubquiz.json'), 'utf8'));
    ok(gemerkt.plan && gemerkt.plan.special === plan2.special && gemerkt.teamLampen.l2 === 'schlaumeier', 'pubquiz.json geschrieben');

    // --- Neustart (wie nach „Update holen“) ---
    verb.forEach(c => c.abort()); verb.length = 0;
    srv.kill(); await sleep(600);
    starten(); await bereit();
    const d2 = await (await fetch(B + '/api/pakete')).json();
    ok(d2.settings.pub && d2.settings.pub.on === true, 'Pub-Quiz ist nach dem Neustart noch an');
    [, host] = await post('/api/join', { name: 'Gamemaster', avatar: '🦊' }); verb.push(sse('id=' + host.id));
    await sleep(300);
    const [, p3] = await post('/api/plan', { id: host.id, action: 'get' });
    ok(p3.items && p3.items.map(x => x.uid).join() === plan.items.map(x => x.uid).join(), 'Fragenplan ist noch derselbe');
    ok(p3.special === plan2.special, 'Spezialfrage im Plan ist noch gesetzt');
    let [, tl2] = await post('/api/hue', { id: host.id, action: 'teamlampen' });
    ok(tl2.namen && tl2.namen.l2 === 'schlaumeier' && !tl2.zuordnung.l2, 'Team-Lampe gemerkt, Team noch nicht da');
    const [, wieder] = await post('/api/join', { name: 'schlaumeier', avatar: '🐸' }); verb.push(sse('id=' + wieder.id));
    await sleep(300);
    [, tl2] = await post('/api/hue', { id: host.id, action: 'teamlampen' });
    ok(tl2.zuordnung && tl2.zuordnung.l2 === wieder.id, 'Team kommt wieder (Groß-/Kleinschreibung egal) → hat seine Lampe');
    const [st] = await post('/api/profil', { id: wieder.id, name: 'Schlaumeier 2.0', avatar: '🐸' });
    [, tl2] = await post('/api/hue', { id: host.id, action: 'teamlampen' });
    ok(st === 200 && tl2.namen.l2 === 'schlaumeier 2.0' && tl2.zuordnung.l2 === wieder.id, 'Team benennt sich in der Lobby um → Lampe wandert mit');
  } catch (e) {
    ok(false, 'Unerwarteter Fehler im Test: ' + (e.stack || e));
  }
  verb.forEach(c => c.abort());
  const absturz = /(TypeError|ReferenceError|SyntaxError|RangeError|Unhandled|uncaught)/i.test(log) || beendet;
  ok(!absturz, 'Keine Fehler im Server-Protokoll');
  if (absturz || fehler) console.log('\n--- Server-Protokoll ---\n' + log.slice(-4000));
  srv.kill();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlles in Ordnung.');
  process.exit(fehler ? 1 : 0);
})();
