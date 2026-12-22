// Pub-Quiz: „📵 Handys weg!“ (Phase 'handys') nur beim Spielstart vor dem Opener, abschaltbar (settings.pub.handys),
// nie im normalen Spiel; „Weiter“ springt zum Opener. Pause ohne Zeitlimit von Hand beendet: erst noch 10 s Pause
// („Handys weg – gleich geht's weiter“), dann der Opener – ohne „Handys weg“-Seite.
// Aufruf: node code-pruefung/handys-weg.js   (läuft auch in der GitHub-Prüfung). Ändert nichts am Projekt selbst.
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

const testpaket = { paket: 'Handys', fragen: Array.from({ length: 6 }, (_, i) => (
  { kategorie: 'Test', frage: `Infofrage ${i + 1}?`, antworten: ['Richtig', 'Falsch A', 'Falsch B', 'Falsch C'], schwierigkeit: 1, info: `Geschichte ${i + 1}` })) };
fs.mkdirSync(path.join(TMP, 'fragen', 'Handys'), { recursive: true });
fs.writeFileSync(path.join(TMP, 'fragen', 'Handys', 'Info.json'), JSON.stringify(testpaket, null, 2));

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
    const tv = { view: null, phasen: [] }, sp = {};
    const verb = [sse('role=tv', v => { if (!tv.view || tv.view.phase !== v.phase || tv.view.phaseMs !== v.phaseMs) tv.phasen.push({ phase: v.phase, ms: v.phaseMs, weg: v.handysWeg }); tv.view = v; })];
    const ids = [];
    for (const [name, avatar] of [['Gina', '🦊'], ['Ben', '🐼'], ['Cleo', '🐸']]) {
      const [, d] = await post('/api/join', { name, avatar });
      ids.push(d.id); verb.push(sse('id=' + d.id, v => { sp[d.id] = v; }));
    }
    const host = ids[0], spieler = ids[1];
    await sleep(400);
    const d = await (await fetch(B + '/api/pakete')).json();
    ok(d.settings.pub && d.settings.pub.handys === true, 'Voreinstellung: „Handys weg“ ist an');

    // Spiel mit 2 Blöcken à 1 Frage und Pause ohne Zeitlimit; läuft bis zur zweiten Frage (nach der Pause)
    async function spiel(pub, extra = {}) {
      const settings = { ...d.settings, blocks: [{ count: 1, disabled: [] }, { count: 1, disabled: [] }], pause: { on: true, minutes: 0 }, pub: { on: pub, ...extra }, risk: { on: false }, special: { on: false, mult: 2 } };
      const [st, r] = await post('/api/einstellungen', { id: host, settings });
      ok(st === 200 && r.settings && r.settings.pub && r.settings.pub.handys === (extra.handys !== false), `Einstellung gespeichert (${pub ? 'Pub-Quiz' : 'normal'}, Handys weg ${extra.handys === false ? 'aus' : 'an'})`);
      for (const id of ids) await post('/api/bereit', { id });
      await sleep(200);
      tv.phasen = [];
      await post('/api/advance', { id: host });
      const start = Date.now();
      let fragen = 0, seit = '';
      while (Date.now() - start < 60000) {
        const v = tv.view; if (!v) { await sleep(80); continue; }
        if (v.phase === 'question' && seit !== 'q' + v.qNum) { seit = 'q' + v.qNum; fragen++; if (fragen === 2) break; }
        if (v.phase === 'handys' && !tv.gesehen) { tv.gesehen = true; await sleep(300); tv.spielerBeiHandys = sp[spieler] && sp[spieler].phase; }
        if (v.phase !== 'lobby') await post('/api/advance', pub ? { id: host } : { role: 'tv' });
        await sleep(250);
      }
      const ph = tv.phasen.map(x => x.phase);
      const i1 = ph.indexOf('handys'), iP = ph.indexOf('pause'), i2 = ph.indexOf('handys', iP);
      return { ph, i1, iP, i2, fragen, p: tv.phasen };
    }
    async function zurueck() {
      await post('/api/host', { id: host, action: 'end' });
      await warte(() => tv.view && tv.view.phase === 'end', 5000);
      await post('/api/advance', { role: 'tv' });
      await warte(() => tv.view && tv.view.phase === 'lobby', 10000);
      tv.gesehen = false; await sleep(300);
    }

    let r = await spiel(true);
    ok(r.fragen === 2, 'Pub-Quiz: beide Blöcke gespielt');
    ok(r.i1 === 0 && r.ph[1] === 'ident', 'Spielstart: Lobby → Handys weg → Opener');   // phasen beginnt nach der Lobby
    ok(r.p[r.i1] && r.p[r.i1].ms === 0, 'Handys weg ohne Zeitlimit: der Gamemaster startet von Hand');
    ok(tv.spielerBeiHandys === 'handys', 'Kapitäns-Handy ist in derselben Phase');
    ok(r.iP > 0 && r.i2 === -1, 'Nach der Pause keine „Handys weg“-Seite mehr');
    ok(r.p[r.iP].ms === 0 && r.p[r.iP].weg === true, 'Pause ohne Zeitlimit, Fernseher weiß: Pub-Quiz mit „Handys weg“');
    ok(r.p[r.iP + 1] && r.p[r.iP + 1].phase === 'pause' && r.p[r.iP + 1].ms === 11500, 'Pause von Hand beendet: noch 10 s Pause (roter Hinweis)');
    ok(r.p[r.iP + 2] && r.p[r.iP + 2].phase === 'ident', 'Danach (nochmal Weiter) der Opener');
    await zurueck();

    r = await spiel(true, { handys: false });
    ok(r.fragen === 2 && r.i1 === -1 && r.ph[0] === 'ident', 'Abgeschaltet: kein „Handys weg“, gleich der Opener');
    ok(r.p[r.iP].weg === false && r.p[r.iP + 1] && r.p[r.iP + 1].phase === 'ident', 'Abgeschaltet: Pause endet von Hand sofort');
    await zurueck();

    r = await spiel(false);
    ok(r.fragen === 2 && r.i1 === -1, 'Normales Spiel: kein „Handys weg“');
    ok(r.p[r.iP].weg === false && r.p[r.iP + 1] && r.p[r.iP + 1].phase === 'ident', 'Normales Spiel: Pause endet sofort');
    await zurueck();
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
