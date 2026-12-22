// Pub-Quiz, Gamemaster: Risiko- und Spezialfrage von Hand für die nächste Frage auslösen (ersetzt die geplante,
// kommt danach nicht noch einmal, Zurücknehmen stellt den Plan wieder her), dazu die Daten fürs Tablet
// (Antwortzeit je Team, Punkte der Frage, Team-IDs). Aufruf: node code-pruefung/gm-extras.js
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

const OHNE = new Set(['.git', 'node_modules', 'einstellungen.json', 'verlauf.json', 'bestenliste.json', 'meldungen.json', 'hue.json', 'fragen-quelle.json', '.fragen-key', '.fragen-key.pub', '.fragen-known_hosts', '_repo']);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'quizabend-'));
fs.cpSync(ROOT, TMP, { recursive: true, filter: src => !OHNE.has(path.basename(src)) && !src.startsWith(path.join(ROOT, 'code-pruefung')) });

const testpaket = { paket: 'Info', fragen: Array.from({ length: 6 }, (_, i) => (
  { kategorie: 'Test', frage: `Frage ${i + 1}?`, antworten: ['Richtig', 'Falsch A', 'Falsch B', 'Falsch C'], schwierigkeit: 2 })) };
fs.mkdirSync(path.join(TMP, 'fragen', 'Info'), { recursive: true });
fs.writeFileSync(path.join(TMP, 'fragen', 'Info', 'Info.json'), JSON.stringify(testpaket, null, 2));

let log = '';
const srv = spawn(process.execPath, ['server.js'], { cwd: TMP, env: { ...process.env, PORT: String(PORT), NO_BROWSER: '1', SEKUNDEN: '5' } });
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
const warte = async (bed, ms = 30000) => { const t = Date.now(); while (!bed() && Date.now() - t < ms) await sleep(80); return bed(); };

(async () => {
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/pakete'); break; } catch (_) { await sleep(100); } }
    const tv = { view: null }, sp = {};
    const verb = [sse('role=tv', v => { tv.view = v; })];
    const ids = [];
    for (const [name, avatar] of [['Gina', '🦊'], ['Ben', '🐼'], ['Cleo', '🐸']]) {
      const [, d] = await post('/api/join', { name, avatar });
      ids.push(d.id); verb.push(sse('id=' + d.id, v => { sp[d.id] = v; }));
    }
    const host = ids[0], ben = ids[1];
    await sleep(400);
    const d = await (await fetch(B + '/api/pakete')).json();
    const settings = { ...d.settings, blocks: [{ count: 6, disabled: [] }], pause: { on: false, minutes: 10 }, pub: { on: true }, risk: { on: true }, special: { on: true, mult: 2 } };
    ok((await post('/api/einstellungen', { id: host, settings }))[0] === 200, 'Pub-Quiz mit Risiko- und Spezialfrage eingestellt');
    // Spezialfrage im Plan auf die letzte Frage legen (dann gibt es keinen Zufall)
    const [, plan] = await post('/api/plan', { id: host, action: 'special', i: 5 });
    ok(plan && plan.special, 'Plan: Spezialfrage bei Frage 6');
    for (const id of ids) await post('/api/bereit', { id });
    await sleep(200);
    await post('/api/advance', { id: host });

    const hq = () => sp[host] && sp[host].me && sp[host].me.hostQ;
    const phasen = {};   // Frage-Nr. -> gesehene Phasen
    let letzte = '';
    const merke = () => { const v = tv.view; if (v && v.qNum) { (phasen[v.qNum] = phasen[v.qNum] || new Set()).add(v.phase); } };
    setInterval(merke, 40);
    const beantwortet = new Set();
    // spielt bis Frage n in Phase ph (alle antworten; Ben immer richtig, Cleo falsch)
    async function bis(n, ph, ms = 60000) {
      const t = Date.now();
      while (Date.now() - t < ms) {
        const v = tv.view; merke();
        if (v && v.qNum === n && v.phase === ph) return true;
        if (v && v.phase === 'question' && !beantwortet.has(v.qNum)) {
          beantwortet.add(v.qNum); await sleep(300);
          await post('/api/answer', { id: ben, choice: (hq() || {}).correct ?? 0 });
          await sleep(200);
          await post('/api/answer', { id: ids[2], choice: (((hq() || {}).correct ?? 0) + 1) % 4 });
        } else if (v && !['lobby', 'question', 'end'].includes(v.phase) && letzte !== v.phase + v.qNum + (v.question && v.question.step)) {
          letzte = v.phase + v.qNum + (v.question && v.question.step);
          if (!(v.qNum === n && ph === 'reveal' && ['locked', 'votes'].includes(v.phase))) await post('/api/advance', { id: host });
          else await post('/api/advance', { id: host });
        }
        await sleep(120);
      }
      return false;
    }
    ok(await bis(1, 'reveal'), 'Frage 1 aufgelöst');
    await sleep(300);
    let h = hq();
    ok(h && h.extras && h.extras.risk.an && h.extras.special.an, 'Gamemaster bekommt den Stand von Risiko- und Spezialfrage');
    ok(h.extras.risk.spaeter || !h.extras.risk.naechste, `automatische Risikofrage liegt später (oder gar nicht)`);
    ok(h.extras.special.spaeter, 'geplante Spezialfrage liegt später');
    const ant = h.antworten || [], b = ant.find(a => a.id === ben);
    ok(b && b.gain > 0 && b.stand === 'ok', 'Antwortliste hat ID und Punkte der Frage');
    ok(h.zeiten && typeof h.zeiten[ben] === 'number' && h.zeiten[ben] >= 0, `Antwortzeit je Team (${h.zeiten && h.zeiten[ben]} s)`);
    // Risikofrage für Frage 2 auslösen, dann Spezialfrage auf dieselbe (ersetzt), zurück, wieder Risiko
    ok((await post('/api/host', { id: host, action: 'extra', art: 'risk', an: true }))[0] === 200, 'Risikofrage für die nächste Frage ausgelöst');
    await sleep(200); h = hq();
    ok(h.naechste.risk && h.extras.risk.naechste && !h.extras.risk.spaeter, 'nächste Frage ist jetzt die Risikofrage, die automatische fällt weg');
    await post('/api/host', { id: host, action: 'extra', art: 'special', an: true }); await sleep(200); h = hq();
    ok(h.naechste.special && !h.naechste.risk, 'Spezialfrage auf derselben Frage ersetzt die Risikofrage');
    ok(!h.extras.special.spaeter, 'geplante Spezialfrage (Frage 6) fällt dafür weg');
    await post('/api/host', { id: host, action: 'extra', art: 'special', an: false }); await sleep(200); h = hq();
    ok(!h.naechste.special && h.extras.special.spaeter, 'Zurücknehmen: Spezialfrage wieder bei Frage 6');
    await post('/api/host', { id: host, action: 'extra', art: 'risk', an: true }); await sleep(200);
    ok(hq().naechste.risk, 'Risikofrage wieder für Frage 2');
    ok(await bis(2, 'reveal'), 'Frage 2 aufgelöst');
    ok(phasen[2] && phasen[2].has('risk'), 'Frage 2 kam mit Risiko-Alarm');
    const cleo = (hq().antworten || []).find(a => a.name === 'Cleo');
    ok(cleo && cleo.gain < 0, `Risikofrage: falsch kostet Punkte (${cleo && cleo.gain})`);
    h = hq();
    ok(h.extras.risk.gespielt, 'Risikofrage gilt als gespielt');
    const [st409, e409] = await post('/api/host', { id: host, action: 'extra', art: 'risk', an: true });
    ok(st409 === 409 && /schon dran/.test(e409.error || ''), 'zweite Risikofrage wird abgelehnt');
    // Spezialfrage für Frage 3
    ok((await post('/api/host', { id: host, action: 'extra', art: 'special', an: true }))[0] === 200, 'Spezialfrage für Frage 3 ausgelöst');
    ok(await bis(3, 'reveal'), 'Frage 3 aufgelöst');
    ok(phasen[3] && phasen[3].has('special') && !phasen[3].has('risk'), 'Frage 3 kam als Spezialfrage');
    ok(hq().extras.special.gespielt, 'Spezialfrage gilt als gespielt');
    ok(await bis(6, 'reveal'), 'bis Frage 6 gespielt');
    const spaeter = [4, 5, 6].filter(n => phasen[n] && (phasen[n].has('risk') || phasen[n].has('special')));
    ok(!spaeter.length, `danach keine Risiko- oder Spezialfrage mehr (${spaeter.join(', ') || 'keine'})`);
    verb.forEach(c => c.abort());
  } catch (e) {
    ok(false, 'Unerwarteter Fehler im Test: ' + (e.stack || e));
  }
  const absturz = /(TypeError|ReferenceError|SyntaxError|RangeError|Unhandled|uncaught)/i.test(log) || beendet;
  ok(!absturz, 'Keine Fehler im Server-Protokoll');
  if (absturz || fehler) console.log('\n--- Server-Protokoll ---\n' + log.slice(-4000));
  srv.kill();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlles in Ordnung.');
  process.exit(fehler ? 1 : 0);
})();
