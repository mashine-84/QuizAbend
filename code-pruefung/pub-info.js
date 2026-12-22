// Pub-Quiz, Gamemaster-Handy: „💡 Übrigens“ (Feld "info") nur dort (im normalen Spiel auf allen Handys),
// außerdem die Antwortliste (wer hat was geantwortet) und die Vorschau auf die nächste Frage.
// Pub-Quiz = Teams: dreifache Antwortzeit, eigene Liste in der ewigen Bestenliste.
// Aufruf: node code-pruefung/pub-info.js   (läuft auch in der GitHub-Prüfung). Ändert nichts am Projekt selbst.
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
  { kategorie: 'Test', frage: `Infofrage ${i + 1}?`, antworten: ['Richtig', 'Falsch A', 'Falsch B', 'Falsch C'], schwierigkeit: 1, info: `Geschichte ${i + 1}` })) };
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
    const host = ids[0], spieler = ids[1];
    await sleep(400);
    const d = await (await fetch(B + '/api/pakete')).json();

    async function spiel(pub) {
      const settings = { ...d.settings, blocks: [{ count: 2, disabled: [] }], pause: { on: false, minutes: 10 }, pub: { on: pub }, risk: { ...(d.settings.risk || {}), on: false } };
      const [st] = await post('/api/einstellungen', { id: host, settings });
      ok(st === 200, pub ? 'Pub-Quiz eingeschaltet' : 'Normales Spiel eingestellt');
      for (const id of ids) await post('/api/bereit', { id });
      await sleep(200);
      await post('/api/advance', { id: host });
      // bis zur Auflösung vorspulen (im Pub-Quiz löst der Gamemaster auf)
      let sahHost = false, beantwortet = false, fragezeit = 0;
      const t = Date.now();
      while (Date.now() - t < 60000 && !(tv.view && tv.view.phase === 'reveal')) {
        const h = sp[host] && sp[host].me && sp[host].me.hostQ;
        if (h && h.info) sahHost = true;
        if (tv.view && tv.view.phase === 'question' && !fragezeit) fragezeit = tv.view.phaseMs;
        if (tv.view && tv.view.phase === 'question' && !beantwortet) { beantwortet = true; const hq = sp[host] && sp[host].me && sp[host].me.hostQ, r = hq && hq.correct !== undefined ? hq.correct : 0;
          for (const id of ids) await post('/api/answer', { id, choice: id === spieler ? r : (r + 1) % 4 }); }
        if (tv.view && tv.view.phase !== 'lobby' && tv.view.phase !== 'question') await post('/api/advance', pub ? { id: host } : { role: 'tv' });
        else if (pub && tv.view && tv.view.phase === 'question') await post('/api/advance', { id: host });
        await sleep(250);
      }
      ok(tv.view && tv.view.phase === 'reveal', 'Auflösung erreicht');
      ok(fragezeit === (pub ? 15000 : 5000), `Antwortzeit ${fragezeit / 1000} s (${pub ? 'Pub-Quiz: dreifach' : 'normal'})`);
      await sleep(400);
      const qs = sp[spieler] && sp[spieler].question, qt = tv.view.question, h = sp[host] && sp[host].me && sp[host].me.hostQ;
      if (pub) {
        ok(sahHost && h && h.info, 'Pub-Quiz: Gamemaster hat den Info-Text');
        ok(qs && !qs.info, 'Pub-Quiz: Spieler-Handy bekommt keinen Info-Text');
        ok(qt && !qt.info, 'Pub-Quiz: Fernseher bekommt keinen Info-Text');
        // Gamemaster sieht, wer was geantwortet hat, und die nächste Frage
        const ant = (h && h.antworten) || [], ben = ant.find(x => x.name === 'Ben'), cleo = ant.find(x => x.name === 'Cleo');
        ok(ant.length === 2 && !ant.some(x => x.name === 'Gina'), 'Gamemaster: Antwortliste mit allen Spielern (ohne ihn selbst)');
        ok(ben && ben.stand === 'ok' && /^[A-D] · Richtig$/.test(ben.text), 'Gamemaster: Ben – „Richtig“ gewählt, richtig');
        ok(cleo && cleo.stand === 'bad' && /^[A-D] · Falsch/.test(cleo.text), 'Gamemaster: Cleo – falsche Antwort, falsch');
        ok(h && h.naechste && /^Infofrage/.test(h.naechste.text) && h.naechste.category, 'Gamemaster: Vorschau auf die nächste Frage');
        ok(qs && !qs.antworten && !(sp[spieler].me && sp[spieler].me.hostQ), 'Spieler bekommen weder Antwortliste noch Vorschau');
      } else {
        ok(qs && !!qs.info, 'Normales Spiel: Spieler-Handy bekommt den Info-Text');
      }
      await post('/api/host', { id: host, action: 'end' });
      await warte(() => tv.view && tv.view.phase === 'end', 5000);
      await post('/api/advance', { role: 'tv' });
      ok(await warte(() => tv.view && tv.view.phase === 'lobby', 10000), 'Zurück in der Lobby');
      await sleep(300);
      const b = tv.view.bestenliste || {};
      ok(b.teams === pub && (b.liste || []).some(x => x.name === 'Ben'), pub ? 'Bestenliste: Pub-Quiz zählt in der Team-Liste' : 'Bestenliste: normales Spiel in der Spieler-Liste');
      await sleep(300);
    }
    await spiel(true);
    await spiel(false);
    ok(tv.view.bestenliste && tv.view.bestenliste.spiele === 1, 'Spieler- und Team-Liste zählen ihre Spiele getrennt');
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
