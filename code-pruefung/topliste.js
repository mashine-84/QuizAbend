// 📋 Top-Liste: Format, Platz im Spiel (vorletzte Frage), Vorschläge ohne Rang, Live-Gebote, Wertung
// (Gebote während des Tippens geheim, erst vor der Auflösung sichtbar; höchstes Gebot alles richtig = Gebot × 100; ein Fehler = alle anderen je die Hälfte), Gleichstand, Entwürfe zum Zeitende,
// Reihenfolge beim Aufdecken (Richtige zuerst), Punkte nach Schwierigkeit, keine ×3-Zeit im Pub-Quiz.
// Aufruf: node code-pruefung/topliste.js   (läuft auch in der GitHub-Prüfung). Ändert nichts am Projekt selbst.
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

const ZAHLEN = ['Eins', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Elf', 'Zwölf', 'Dreizehn', 'Vierzehn', 'Fünfzehn', 'Sechzehn', 'Siebzehn', 'Achtzehn', 'Neunzehn', 'Zwanzig'];
const testpaket = { paket: 'Liste', fragen: [
  ...Array.from({ length: 6 }, (_, i) => ({ frage: `Frage ${i + 1}?`, antworten: ['Richtig', 'A', 'B', 'C'], schwierigkeit: 1 })),
  { frage: 'Wie viel ist 2 + 2?', schaetzen: 4 },
  { kategorie: 'Zahlen', frage: 'Die Zahlen 1 bis 10', liste: ZAHLEN.map((z, i) => [z, String(i + 1)]), top: 10, vorschlaege: ['Null', 'Hundert'] },
] };
fs.mkdirSync(path.join(TMP, 'fragen', 'Liste'), { recursive: true });
fs.writeFileSync(path.join(TMP, 'fragen', 'Liste', 'Liste.json'), JSON.stringify(testpaket, null, 2));
// Fehlerhafte Listen: zu wenige Vorschläge, doppelter Name, "top" größer als die Liste
fs.mkdirSync(path.join(TMP, 'fragen', 'Kaputt'), { recursive: true });
fs.writeFileSync(path.join(TMP, 'fragen', 'Kaputt', 'Kaputt.json'), JSON.stringify({ paket: 'Kaputt', fragen: [
  { frage: 'zu wenig', liste: ZAHLEN.slice(0, 12), top: 10 },
  { frage: 'doppelt', liste: [...ZAHLEN, 'eins'], top: 10 },
  { frage: 'zu groß', liste: ZAHLEN, top: 25 },
] }));

let log = '';
const srv = spawn(process.execPath, ['server.js'], { cwd: TMP, env: { ...process.env, PORT: String(PORT), NO_BROWSER: '1', SEKUNDEN: '3' } });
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
    for (const [name, avatar] of [['Gina', '🦊'], ['Ben', '🐼'], ['Cleo', '🐸'], ['Dana', '🦉']]) {
      const [, d] = await post('/api/join', { name, avatar });
      ids.push(d.id); verb.push(sse('id=' + d.id, v => { sp[d.id] = v; }));
    }
    const [gina, ben, cleo, dana] = ids;
    await sleep(400);
    const d = await (await fetch(B + '/api/pakete')).json();
    const fehlerText = (d.errors || []).map(e => e.error).join(' | ');
    ok(/zu wenige Vorschläge/.test(fehlerText), 'Fehler: zu wenige Vorschläge wird gemeldet');
    ok(/doppelt vor/.test(fehlerText), 'Fehler: doppelter Name wird gemeldet');
    ok(/"top" ist 25/.test(fehlerText), 'Fehler: "top" größer als die Liste wird gemeldet');

    // Ein Spiel bis zur Top-Liste; plan(vs) liefert je Spieler die Einträge (Namen) oder null; fertig = abschicken
    async function spiel({ pub = false, scoring = 'speed', plan, ohneAbschicken = [] }) {
      const settings = { ...d.settings, blocks: [{ count: 5, disabled: ['Kaputt/Kaputt'] }], pause: { on: false, minutes: 10 }, pub: { on: pub }, scoring,
        risk: { on: false }, special: { on: true, mult: 2 }, liste: { on: true } };
      const [st] = await post('/api/einstellungen', { id: gina, settings });
      ok(st === 200, `Einstellungen (${pub ? 'Pub-Quiz' : 'normal'}, ${scoring})`);
      for (const id of ids) await post('/api/bereit', { id });
      await sleep(200);
      await post('/api/advance', { id: gina });
      const spieler = pub ? ids.slice(1) : ids;
      let posListe = null;
      const t = Date.now();
      while (Date.now() - t < 90000) {
        const v = tv.view, q = v && v.question;
        if (v && v.phase === 'question' && q && q.kind === 'liste') { posListe = v.qNum; break; }
        if (v && v.phase === 'question' && q) for (const id of spieler) await post('/api/answer', { id, choice: 0, value: '4' });
        if (v && !['lobby', 'question'].includes(v.phase)) await post('/api/advance', pub ? { id: gina } : { role: 'tv' });
        await sleep(150);
      }
      ok(posListe === 4, `Top-Liste kommt an vorletzter Stelle (Frage ${posListe} von 5)`);
      ok(tv.view.phaseMs === 120000, `Antwortzeit 120 s, auch im Pub-Quiz nicht ×3 (${tv.view.phaseMs / 1000} s)`);
      const vs = await (await fetch(B + '/api/liste/vorschlaege')).json();
      ok(vs.ok && vs.namen.length === 22 && vs.namen.every(n => Array.isArray(n) && n.every(x => typeof x === 'string')), 'Vorschläge: 22 Namen, nur Text (kein Rang)');
      const sortiert = vs.namen.map(n => n[0]);
      ok(sortiert.join() === [...sortiert].sort((a, b) => a.localeCompare(b, 'de')).join(), 'Vorschläge sind alphabetisch (verraten keine Reihenfolge)');
      const k = n => sortiert.indexOf(n);
      const listen = plan();
      // erst Entwürfe (Live-Gebot), dann abschicken
      for (const [id, namen] of Object.entries(listen)) await post('/api/liste', { id, liste: namen.slice(0, 2).map(k) });
      await sleep(300);
      const g = tv.view.question.gebote || {};
      ok(Object.entries(listen).every(([id]) => g[id] && g[id].n === null && g[id].tippt && !g[id].fertig), 'Während des Tippens: Fernseher sieht nur „tippt …“, nicht wie viele');
      ok(!/Sechs|Sieben|"rank"/.test(JSON.stringify(sp[ben].question)), 'Spieler-Ansicht der Frage verrät keine Lösung');
      for (const [id, namen] of Object.entries(listen)) {
        if (ohneAbschicken.includes(id)) await post('/api/liste', { id, liste: namen.map(k) });
        else { await post('/api/answer', { id, liste: namen.map(k) }); await sleep(30); }
      }
      await sleep(500);   // nicht alle haben abgeschickt: Antworten schließen (wie „Zeit um“)
      if (tv.view.phase === 'question') await post('/api/advance', pub ? { id: gina } : { role: 'tv' });
      await warte(() => tv.view && ['locked', 'votes', 'reveal'].includes(tv.view.phase), 10000);
      if (tv.view.phase === 'locked') ok(Object.values(tv.view.question.gebote).every(x => x.n === null), 'Pub-Quiz „Antworten zu“: Gebote noch geheim');
      if (tv.view.phase === 'locked') await post('/api/advance', { id: gina });
      ok(await warte(() => tv.view.phase === 'votes', 10000), 'Vor der Auflösung: Phase „Gebote“');
      const gv = tv.view.question.gebote || {}; letzteGebote = gv;
      ok(Object.entries(listen).every(([id, namen]) => gv[id] && gv[id].n === namen.length), 'Vor der Auflösung: alle Gebote mit Anzahl sichtbar');
      ok(await warte(() => tv.view.phase === 'reveal' && tv.view.question.liste && tv.view.question.liste.fertig, 60000), 'Auflösung bis zum Ende aufgedeckt');
      await sleep(300);
      const L = tv.view.question.liste, erg = Object.fromEntries(tv.view.players.map(p => [p.id, p.result]));
      const out = { L, erg, gv: letzteGebote, ende: async () => {
        await post('/api/host', { id: gina, action: 'end' });
        await warte(() => tv.view && tv.view.phase === 'end', 5000);
        await post('/api/advance', { role: 'tv' });
        await warte(() => tv.view && tv.view.phase === 'lobby', 10000); await sleep(300);
      } };
      return out;
    }
    const Z = n => ZAHLEN.slice(0, n);
    var letzteGebote = null;

    // 1) Höchstes Gebot alles richtig: Cleo 6 richtige -> +600, alle anderen 0; Aufdecken in Reihenfolge der Plätze egal, alle ok
    let r = await spiel({ plan: () => ({ [gina]: Z(3), [ben]: Z(4), [cleo]: Z(6), [dana]: ['Elf', 'Eins'] }) });
    ok(r.L.id === cleo && r.L.gebot === 6 && r.L.ok, 'Höchstes Gebot: Cleo mit 6, alles richtig');
    ok(r.erg[cleo].gain === 600 && [gina, ben, dana].every(id => r.erg[id].gain === 0), 'Wertung: Cleo +600 (6 × 100), die anderen 0');
    ok(r.L.brett && r.L.brett.length === 10 && r.L.brett[0] === 'Eins', 'Am Ende das ganze Brett (10 Plätze)');
    await r.ende();

    // 2) Höchstes Gebot mit Fehler: Ben 7 inkl. „Elf“ (Platz 11) -> 0, alle anderen je 350; Fehler wird zuletzt aufgedeckt
    r = await spiel({ plan: () => ({ [gina]: Z(3), [ben]: ['Elf', ...Z(6)], [cleo]: Z(5), [dana]: Z(2) }) });
    ok(r.L.id === ben && !r.L.ok && r.L.gebot === 7, 'Höchstes Gebot: Ben mit 7, geplatzt');
    ok(r.L.auf.slice(0, 6).every(e => e.ok) && !r.L.auf[6].ok && r.L.auf[6].rank === 11, 'Aufdecken: erst die 6 Richtigen, „Elf“ (Platz 11) zuletzt');
    ok(r.erg[ben].gain === 0 && [gina, cleo, dana].every(id => r.erg[id].gain === 350), 'Wertung: Ben 0, alle anderen je 350 (Hälfte von 700)');
    await r.ende();

    // 3) Gleichstand: wer zuerst abgeschickt hat; Dana schickt nicht ab – ihr Entwurf zählt zum Zeitende
    r = await spiel({ plan: () => ({ [gina]: Z(4), [ben]: Z(4), [dana]: Z(5) }), ohneAbschicken: [dana] });
    ok(r.L.id === dana && r.L.gebot === 5, 'Nicht abgeschickter Entwurf zählt zum Zeitende (Dana, 5)');
    await r.ende();
    r = await spiel({ plan: () => ({ [gina]: Z(4), [ben]: Z(4) }) });
    ok(r.L.id === gina, 'Gleichstand 4:4 – wer zuerst abgeschickt hat (Gina)');
    ok(r.gv && r.gv[gina].zuschlag && r.gv[gina].gleichstand && !r.gv[ben].zuschlag && r.gv[gina].rang === 1 && r.gv[ben].rang === 2, 'Gleichstand: Fernseher erfährt, wer den Zuschlag bekommt (Gina, zuerst abgegeben)');
    await r.ende();

    // 4) Punkte nach Schwierigkeit: Gebot 8 mit zwei Fehlern geplatzt -> Wert ceil(8/5) = 2, andere je 1; aufgedeckt wird nur der erste Fehler
    r = await spiel({ scoring: 'level', plan: () => ({ [gina]: Z(2), [ben]: ['Null', 'Elf', ...Z(6)] }) });
    ok(r.erg[ben].gain === 0 && r.erg[gina].gain === 1 && r.erg[cleo].gain === 1, 'Nach Schwierigkeit: Wert 2 (ceil(8/5)), andere je 1');
    ok(r.L.auf.length === 7 && r.L.auf.filter(e => !e.ok).length === 1 && r.L.falsch === 2, 'Mehrere Fehler: nur der erste wird aufgedeckt, die anderen nur gezählt');
    ok(r.L.auf[6].n === 'Null' && r.L.auf[6].rank === null, '„Null“ steht nicht in der Liste (ohne Platz)');
    await r.ende();

    // 5) Pub-Quiz: Gamemaster spielt nicht mit, Teams bieten; keine ×3-Zeit (oben geprüft)
    r = await spiel({ pub: true, plan: () => ({ [ben]: Z(3), [cleo]: Z(2), [dana]: Z(1) }) });
    ok(r.L.id === ben && r.L.ok && r.erg[ben].gain === 300, 'Pub-Quiz: Ben (Team) +300');
    ok(!r.erg[gina] || r.erg[gina].gain === 0, 'Pub-Quiz: Gamemaster bekommt nichts');
    await r.ende();

    // 6) Top-Liste ausgeschaltet: kommt nicht vor
    {
      const settings = { ...d.settings, blocks: [{ count: 5, disabled: ['Kaputt/Kaputt'] }], pause: { on: false, minutes: 10 }, pub: { on: false }, risk: { on: false }, special: { on: false, mult: 2 }, liste: { on: false } };
      await post('/api/einstellungen', { id: gina, settings });
      for (const id of ids) await post('/api/bereit', { id });
      await sleep(200); await post('/api/advance', { id: gina });
      let gesehen = false; const t = Date.now();
      while (Date.now() - t < 60000 && !(tv.view && tv.view.phase === 'end')) {
        const v = tv.view, q = v && v.question;
        if (q && q.kind === 'liste') gesehen = true;
        if (v && v.phase === 'question' && q) for (const id of ids) await post('/api/answer', { id, choice: 0, value: '4' });
        if (v && !['lobby', 'question', 'end'].includes(v.phase)) await post('/api/advance', { role: 'tv' });
        await sleep(120);
      }
      ok(tv.view.phase === 'end' && !gesehen, 'Ausgeschaltet: keine Top-Liste im Spiel');
    }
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
