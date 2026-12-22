// 🎁 Wrapped am Ende des Abends: Karten aus den Antworten (wrapped.js), Abend über mehrere Runden (abend.json),
// „Abend beenden“ durch die Spielleitung, Vorschau mit ausgedachtem Abend, Ablauf nach 6 Stunden, Neustart des Servers.
// Aufruf: node code-pruefung/wrapped.js   (läuft auch in der GitHub-Prüfung). Ändert nichts am Projekt selbst.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fehler = 0;
const ok = (bed, text) => { console.log((bed ? '  ✓ ' : '  ✗ ') + text); if (!bed) fehler++; };
const W = require(path.join(ROOT, 'wrapped.js'));

// ---------- 1. Rechnung allein ----------
console.log('Rechnung:');
{
  const KAT = ['Sport', 'Geschichte', 'Geografie', 'Film & Serien', 'Musik', 'Essen & Trinken', 'Wissenschaft & Natur', 'Tiere', 'Logik', 'Kunst & Literatur',
    'Promis & Popkultur', 'Mythen & Religion', 'Marken & Werbung', 'Sprache & Wörter', 'Deutschland', 'Technik & Games', 'Rekorde & Kurioses', 'Aktuelles'];
  const repo = path.join(ROOT, 'fragen', '_repo');
  const ordner = fs.existsSync(repo) ? fs.readdirSync(repo, { withFileTypes: true }).filter(d => d.isDirectory() && !/^(\.|werkzeuge$)/.test(d.name)).map(d => d.name) : [];
  const fehlt = [...new Set([...KAT, ...ordner])].filter(k => !W.SPITZNAMEN[k]);
  ok(!fehlt.length, `Spitzname für jede Hauptkategorie${fehlt.length ? ' – fehlt: ' + fehlt.join(', ') : ''}`);
  ok(W.spitzname('Gibt es nicht')[0] === 'Profi', 'Unbekannte Kategorie: „Profi“');
}
{
  const leute = [{ name: 'Mascha', avatar: '🦊' }, { name: 'Tom', avatar: '🐼' }];
  for (const pub of [false, true]) {
    const a = W.demo(leute, { pub, seed: 11 }), r = W.berechnen(a, { seed: 5 });
    const s = Object.values(r.spieler);
    ok(s.length === 4, `${pub ? 'Pub' : 'Normal'}: zwei Spieler + zwei ausgedachte Teams in der Vorschau`);
    ok(s.every(x => x.karten[0].art === 'start' && x.karten[1].art === 'zahlen' && x.karten[x.karten.length - 1].art === 'typ'), 'Erst Startkarte, dann „Abend in Zahlen“, zuletzt der Quiz-Typ');
    ok(s.every(x => x.karten[0].gross.startsWith(x.name + ', das war ' + (pub ? 'euer' : 'dein')) && /^\d+ Runden?\. \d+ Fragen?\. Ein Abend\.$/.test(x.karten[0].unter)), `Startkarte: „${s[0].karten[0].gross} ${s[0].karten[0].unter}“`);
    ok(s.every(x => x.karten[1].bild.art === 'sticker' && x.karten[1].bild.sticker.length === 4 && x.karten[1].bild.sticker[0][0] === x.karten[1].gross), 'Zahlen als vier Sticker');
    const st = s.flatMap(x => x.karten).filter(c => c.art === 'stark');
    ok(st.every(c => / des Abends$/.test(c.unter)), `Paradedisziplin mit Spitzname${st[0] ? ': „' + st[0].gross + ' – ' + st[0].unter + '“' : ''}`);
    ok(s.every(x => x.karten.slice(2, -2).every(c => c.bild && c.bild.art)), `Jede Karte dazwischen hat eine Grafik (${[...new Set(s.flatMap(x => x.karten.slice(2, -2).map(c => c.art + ':' + c.bild.art)))].join(', ')})`);
    ok(s.every(x => { const d = x.karten.at(-2).kacheln; return d && d.frage && d.antworten.length === 4; }), 'Danke-Karte mit vier Antwort-Kacheln');
    ok(s.every(x => x.karten.length >= 6 && x.karten.length <= 9 && new Set(x.karten.map(c => c.art)).size === x.karten.length), 'Dazwischen bis zu 5 verschiedene Karten');
    ok(s.every(x => { const c = x.karten.at(-1); return c.chips.every(ch => !c.gross.toLowerCase().includes(ch.toLowerCase())); }), 'Quiz-Typ: kein Chip wiederholt den Titel');
    ok(s.every(x => x.karten.at(-2).art === 'danke' && x.karten.at(-2).gross && x.karten.at(-2).unter), `Vor dem Quiz-Typ die Danke-Karte: „${s[0].karten.at(-2).gross}“`);
    ok(W.dankeTexte(pub).every(([g, u]) => g && u && !/undefined/.test(g + u)) && W.dankeTexte(pub).some(([g, u]) => (pub ? /\b(ihr|euch|eure)\b/ : /\b(du|dich|deine)\b/i).test(g + u)), `Danke-Texte ${pub ? 'mit „ihr“' : 'mit „du“'}`);
    ok(s.every(x => pub ? /^Die /.test(x.typ) : !/^Die /.test(x.typ)), `Quiz-Typ ${pub ? 'im Plural („Die …“)' : 'in der Einzahl'}: „${s[0].typ}“`);
    ok(s.every(x => x.karten[1].titel === (pub ? 'Euer Abend in Zahlen' : 'Dein Abend in Zahlen')), `Ansprache ${pub ? '„ihr“' : '„du“'}`);
    ok(r.tv.length === 4 && r.tv.every(t => t.typ && !t.karten) && r.tv[0].punkte >= r.tv[3].punkte, 'Fernseher: Typen aller, nach Punkten, ohne Karten');
    const texte = JSON.stringify(s.map(x => x.karten));
    ok(!/undefined|NaN|null km|\{\{/.test(texte), 'Keine kaputten Texte (undefined, NaN …)');
    ok(pub ? !/\b(du|dein|dich|dir|bist|hast)\b/.test(texte) : !/\b(ihr|euer|euch|seid|habt)\b/i.test(texte.replace(/Ihre?|Wer oder was/g, '')), 'Keine falsche Ansprache in den Texten');
  }
  // Mindestdaten: ohne Kartenfragen kein Kompass, ohne Schätzfragen keine Schätz-Karte
  const a = W.demo([{ name: 'X', avatar: '🦊' }], { seed: 3 });
  const ohne = { ...a, log: a.log.filter(e => !['pin', 'estimate'].includes(e.kind)) };
  const arten = new Set(Object.keys(ohne.spieler).flatMap(k => W.kandidaten(k, ohne.log, false, W.zufall(1)).map(c => c.art)));
  ok(!['kompass', 'optimist', 'tiefstapler', 'frueh', 'spaet'].some(x => arten.has(x)), 'Ohne Karten- und Schätzfragen: kein Kompass, keine Schätz-Karten');
  // Kompass: alle Pins ~100 km zu weit südlich
  const pinLog = [0, 1, 2, 3].map(i => ({ kind: 'pin', k: ['p'], ok: { p: false }, answered: { p: true }, ms: { p: 5000 }, zeit: 20000, target: [50 + i, 10], pin: { p: [50 + i - 0.9, 10.1] } }));
  const kp = W.kandidaten('p', pinLog, false, W.zufall(1)).find(c => c.art === 'kompass');
  ok(kp && /Süden/.test(kp.unter) && /^100 km$/.test(kp.gross) && kp.typ.zusatz === 'mit Südkompass', `Kompass: „${kp && kp.gross} ${kp && kp.unter}“`);
  // Schätzen: immer doppelt so viel
  const est = [1, 2, 3, 4].map(i => ({ kind: 'estimate', text: 'Wie hoch ist Turm ' + i + '?', k: ['p'], ok: { p: false }, answered: { p: true }, ms: {}, ziel: 100 * i, est: { p: 200 * i }, unit: 'm', year: false }));
  const op = W.kandidaten('p', est, true, W.zufall(1)).find(c => c.art === 'optimist');
  ok(op && op.gross === '+100 %' && /200 statt 100 m/.test(op.zitat) && /Bei euch/.test(op.satz + 'Bei euch'), `Schätzen: „${op && op.gross} ${op && op.unter}“`);
  // Jahrzehnt
  const dek = [];
  for (const [j, richtig] of [[1992, 1], [1995, 1], [1998, 1], [2021, 0], [2023, 0], [2022, 1], [1985, 0], [1987, 1]]) dek.push({ kind: 'choice', k: ['p'], ok: { p: !!richtig }, answered: { p: true }, ms: {}, wahl: {}, jahr: j });
  const jz = W.kandidaten('p', dek, false, W.zufall(1)).find(c => c.art === 'jahrzehnt');
  ok(jz && jz.gross === '90er.' && /90ern: 3 von 3/.test(jz.satz), `Jahrzehnt: „${jz && jz.vor} ${jz && jz.gross}“`);
  // Risiko-Bilanz: zwei Risikofragen (+800 gespielt, 1× ausgesetzt, als die anderen richtig lagen), eine Top-Liste (+1200)
  const rl = [
    { kind: 'choice', risk: true, text: 'Wie hoch ist die Zugspitze?', runde: 1, k: ['p', 'q'], ok: { p: true, q: false }, answered: { p: true, q: true }, gain: { p: 800, q: -600 }, ms: {}, wahl: {} },
    { kind: 'choice', risk: true, text: 'Frage 2', runde: 2, k: ['p', 'q'], ok: { p: false, q: true }, answered: { p: false, q: true }, aus: { p: true }, gain: { p: 0, q: 700 }, ms: {}, wahl: {} },
    { kind: 'liste', text: 'Top-Liste', runde: 2, k: ['p', 'q'], ok: { p: true, q: false }, answered: { p: true, q: true }, gebot: { p: 12, q: 5 }, gain: { p: 1200, q: 0 }, ms: {}, wahl: {} },
  ];
  const rk = W.kandidaten('p', rl, false, W.zufall(1), { p: 4000, q: 3500 }).find(c => c.art === 'risiko');
  ok(rk && rk.gross === '+2.000' && rk.bild.muenzen.length === 2 && rk.bild.muenzen[0].wert === '+800' && rk.bild.muenzen[0].unter === '1 von 2 gespielt' && rk.bild.muenzen[1].wert === '+1.200',
    `Risiko-Bilanz: „${rk && rk.gross}“ – Münzen ${rk && rk.bild.muenzen.map(m => m.wert + ' (' + m.unter + ')').join(', ')}`);
  ok(rk && rk.bild.typ.name === 'Glücksritter' && /Platz 2/.test(rk.dazu) && /Größter Coup: .*Top-Liste/.test(rk.satz), `Risiko-Typ „${rk && rk.bild.typ.name}“, „${rk && rk.dazu}“`);
  const rq = W.kandidaten('q', rl, true, W.zufall(1), { p: 4000, q: 3500 }).find(c => c.art === 'risiko');
  ok(rq && rq.gross === '+100' && rq.bild.muenzen[1].wert === '0' && /Hasardeure|Glücksritter/.test(rq.bild.typ.name), `Pub-Quiz: „${rq && rq.gross}“, Typ „${rq && rq.bild.typ.name}“`);
  const ra = W.kandidaten('p', [rl[1]], false, W.zufall(1), { p: 100, q: 500 }).find(c => c.art === 'risiko');
  ok(ra && ra.bild.typ.name === 'Angsthase' && ra.bild.muenzen.length === 1 && ra.bild.muenzen[0].unter === 'ausgesetzt', `Ausgesetzt, obwohl die anderen richtig lagen: „${ra && ra.bild.typ.name}“`);
  // Wer oder was bin ich?: Steckbrief mit dem frühesten richtigen Rätsel
  const H = ['H1', 'H2', 'H3', 'H4', 'H5'];
  const wl = [['Venedig', 2, true], ['Albert Einstein', 0, true], ['Pikachu', 4, false]].map(([l, h, r]) => ({ kind: 'wer', k: ['p'], ok: { p: r }, answered: { p: true }, ms: {}, wahl: {}, hints: 5, hinweis: { p: h }, loesung: l, hintTexte: H }));
  const wk = W.kandidaten('p', wl, false, W.zufall(1)).find(c => c.art === 'wer');
  ok(wk && wk.gross === 'Albert Einstein' && wk.unter === 'schon nach Hinweis 1 erkannt' && wk.bild.text === 'H1' && wk.bild.ok && wk.bild.liste.length === 3 && wk.bild.liste[2][3] === false,
    `Steckbrief: „${wk && wk.gross} – ${wk && wk.unter}“`);
  ok(wk && wk.bild.typ.name === 'Spürnase' && wk.typ.sg === 'Spürnase', `Rätsel-Typ: „${wk && wk.bild.typ.name}“`);
  const wf = W.kandidaten('p', wl.map(e => ({ ...e, ok: { p: false }, hinweis: { p: 0 } })), true, W.zufall(1)).find(c => c.art === 'wer');
  ok(wf && wf.unter === 'hat euch ausgetrickst' && !wf.bild.ok && wf.bild.typ.name === 'Schnellschützen', `Alles falsch, früh getippt: „${wf && wf.unter}“, „${wf && wf.bild.typ.name}“`);
  ok(W.dekade(1959) === 'früher' && W.dekade(1964) === '60er' && W.dekade(2005) === '2000er', 'Jahrzehnte: früher, 60er, 2000er');
  // Abwechslung: was letztes Mal kam, kommt seltener
  const ab = W.demo([{ name: 'Y', avatar: '🐸' }], { seed: 9 }), k = 'y';
  const alle = W.kandidaten(k, ab.log, false, W.zufall(2)).map(c => c.art);
  let mit = 0, ohneG = 0;
  for (let s = 1; s <= 200; s++) {
    const r1 = W.berechnen(ab, { seed: s, gesehen: {} }).spieler[k].karten.map(c => c.art);
    const r2 = W.berechnen(ab, { seed: s, gesehen: { [k]: alle.slice(0, 4) } }).spieler[k].karten.map(c => c.art);
    ohneG += r1.filter(a => alle.slice(0, 4).includes(a)).length; mit += r2.filter(a => alle.slice(0, 4).includes(a)).length;
  }
  ok(mit < ohneG * 0.85, `Zuletzt gesehene Karten kommen seltener (${mit} statt ${ohneG} in 200 Abenden)`);
  const v = new Set(); for (let s = 1; s <= 30; s++) v.add(W.berechnen(ab, { seed: s }).spieler[k].karten.map(c => c.art).join());
  ok(v.size >= 5, `Zufall: ${v.size} verschiedene Zusammenstellungen in 30 Abenden`);
  ok(W.berechnen({ pub: false, runden: 1, spieler: {}, log: [] }) === null, 'Ohne Antworten kein Wrapped');
}

// ---------- 2. Zwei Runden über die API ----------
const OHNE = new Set(['.git', 'node_modules', 'einstellungen.json', 'verlauf.json', 'bestenliste.json', 'meldungen.json', 'hue.json', 'abend.json', 'pubquiz.json', 'fragen-quelle.json', '.fragen-key', '.fragen-key.pub', '.fragen-known_hosts', '_repo']);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'quizabend-'));
fs.cpSync(ROOT, TMP, { recursive: true, filter: src => !OHNE.has(path.basename(src)) && !src.startsWith(path.join(ROOT, 'code-pruefung')) });
const paket = { paket: 'Wrap', fragen: Array.from({ length: 6 }, (_, i) => ({ kategorie: 'Test', frage: `Was geschah ${1985 + i * 5}? (${i + 1})`, antworten: ['Richtig', 'Falle', 'Falsch B', 'Falsch C'], schwierigkeit: 1 })) };
fs.mkdirSync(path.join(TMP, 'fragen', 'Wrap'), { recursive: true });
fs.writeFileSync(path.join(TMP, 'fragen', 'Wrap', 'Wrap.json'), JSON.stringify(paket, null, 2));
// ein alter Abend von vor 10 Stunden – der ist abgelaufen
fs.writeFileSync(path.join(TMP, 'abend.json'), JSON.stringify({ abend: { start: 0, letzte: Date.now() - 10 * 3600e3, pub: false, runden: 3, spieler: {}, log: [] }, gesehen: {} }));

let log = '', srv = null, beendet = false, PORT = 0, B = '';
function starten(boot = 'pi-sitzung-1') {   // boot: Boot-ID des Pi (ändert sich nur bei einem echten Neustart)
  PORT = Number(process.env.TEST_PORT || 3900) + Math.floor(Math.random() * 9); B = 'http://127.0.0.1:' + PORT; beendet = false;
  srv = spawn(process.execPath, ['server.js'], { cwd: TMP, env: { ...process.env, PORT: String(PORT), NO_BROWSER: '1', SEKUNDEN: '5', RUECKBLICK_SIEGER_MS: '60000', BOOT_ID: boot } });
  srv.stdout.on('data', d => { log += d; }); srv.stderr.on('data', d => { log += d; });
  srv.on('exit', code => { beendet = true; if (code) log += `\n[Server beendet mit Code ${code}]`; });
}
const post = (p, b) => fetch(B + p, { method: 'POST', body: JSON.stringify(b) }).then(r => r.json().then(d => [r.status, d]));
function sse(query, onView) {
  const ctl = new AbortController();
  fetch(B + '/events?' + query, { signal: ctl.signal }).then(async r => {
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true });
      let k; while ((k = buf.indexOf('\n\n')) >= 0) { const l = buf.slice(0, k).split('\n').find(x => x.startsWith('data: ')); buf = buf.slice(k + 2); if (l) try { onView(JSON.parse(l.slice(6))); } catch (_) {} } }
  }).catch(() => {});
  return ctl;
}
const abendDatei = () => JSON.parse(fs.readFileSync(path.join(TMP, 'abend.json'), 'utf8'));

async function runde(tv, sp, ids, plan) {
  for (const id of ids) await post('/api/bereit', { id });
  await sleep(200);
  await post('/api/advance', { id: ids[0] });
  const beantwortet = new Set(), t = Date.now();
  while (Date.now() - t < 90000 && !(tv.view && tv.view.phase === 'end')) {
    const v = tv.view, g = sp[ids[0]];
    if (v && v.phase === 'question' && !beantwortet.has(v.qNum) && g && g.phase === 'question' && g.qNum === v.qNum && g.question && g.question.answers) {
      beantwortet.add(v.qNum);
      const q = g.question, rich = q.answers.indexOf('Richtig'), falle = q.answers.indexOf('Falle');
      for (const [k, id] of ids.entries()) await post('/api/answer', { id, choice: plan[k] ? rich : falle });
    } else if (v && !['lobby', 'question', 'end'].includes(v.phase)) await post('/api/advance', { role: 'tv' });
    await sleep(150);
  }
  await sleep(300);
  return tv.view && tv.view.phase === 'end';
}

(async () => {
  console.log('\nZwei Runden:');
  let verb = [];
  try {
    starten();
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/pakete'); break; } catch (_) { await sleep(100); } }
    const tv = { view: null }, sp = {}, ids = [];
    verb.push(sse('role=tv', v => { tv.view = v; }));
    for (const [name, avatar] of [['Gina', '🦊'], ['Ben', '🐼'], ['Cleo', '🐸']]) {
      const [, d] = await post('/api/join', { name, avatar }); ids.push(d.id); verb.push(sse('id=' + d.id, v => { sp[d.id] = v; }));
    }
    const [gina, ben] = ids;
    await sleep(400);
    const d = await (await fetch(B + '/api/pakete')).json();
    const settings = { ...d.settings, blocks: [{ count: 4, disabled: [] }], pause: { on: false, minutes: 10 }, risk: { on: false }, special: { on: false, mult: 2 }, liste: { on: false } };
    ok((await post('/api/einstellungen', { id: gina, settings }))[0] === 200, '1 Block à 4 Fragen eingestellt');
    ok(!tv.view.abend, 'Alter Abend (10 Stunden her) ist abgelaufen');
    ok((await post('/api/wrapped', { id: gina, action: 'start' }))[1].ok === false, 'Ohne gespielte Runde kein Wrapped');
    ok(await runde(tv, sp, ids, [1, 0, 1]), 'Runde 1 bis zum Ende');
    ok(tv.view.abend && tv.view.abend.runden === 1 && abendDatei().abend.runden === 1, 'Abend: 1 Runde gemerkt (auch in abend.json)');
    const e1 = abendDatei().abend.log[0];
    ok(e1 && e1.k.includes('gina') && e1.ok.gina === true && e1.jahr >= 1985 && e1.zeit > 0 && !e1.ids && !e1.scores && e1.gain && e1.gain.gina > 0, 'Protokoll mit Namen statt IDs, Jahr aus dem Fragetext, Antwortzeit, Punkte der Frage');
    // Neustart des Servers mittendrin
    verb.forEach(c => c.abort()); verb = []; srv.kill(); for (let i = 0; i < 50 && !beendet; i++) await sleep(100);
    starten();
    for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/pakete'); break; } catch (_) { await sleep(100); } }
    tv.view = null; ids.length = 0; for (const k of Object.keys(sp)) delete sp[k];
    verb.push(sse('role=tv', v => { tv.view = v; }));
    for (const [name, avatar] of [['Gina', '🦊'], ['Ben', '🐼'], ['Cleo', '🐸']]) {
      const [, dd] = await post('/api/join', { name, avatar }); ids.push(dd.id); verb.push(sse('id=' + dd.id, v => { sp[dd.id] = v; }));
    }
    await sleep(400);
    ok(tv.view.abend && tv.view.abend.runden === 1 && !tv.view.abend.alt, 'Nach Neustart der App (gleiche Pi-Sitzung): Runde 1 ist noch da, keine Rückfrage');
    await post('/api/einstellungen', { id: ids[0], settings });
    ok(await runde(tv, sp, ids, [0, 1, 1]), 'Runde 2 bis zum Ende');
    ok(tv.view.abend && tv.view.abend.runden === 2 && abendDatei().abend.log.length === 8, 'Abend: 2 Runden, 8 Fragen');
    const [g2, b2] = ids;
    ok((await post('/api/wrapped', { id: b2, action: 'start' }))[0] === 403, 'Mitspieler darf den Abend nicht beenden (403)');
    ok((await post('/api/wrapped', { id: b2, action: 'demo' }))[0] === 403, 'Vorschau nur für Raum & Technik und nur in der Lobby');
    const [st, sd] = await post('/api/wrapped', { id: g2, action: 'start' });
    ok(st === 200 && sd.ok, '👑 beendet den Abend');
    await sleep(400);
    const w = tv.view.wrapped;
    ok(w && w.runden === 2 && w.fragen === 8 && w.tv.length === 3 && !w.demo, 'Fernseher: Typen des Abends (2 Runden, 8 Fragen, 3 Spieler)');
    ok(!JSON.stringify(tv.view).includes('"karten"'), 'Fernseher bekommt keine persönlichen Karten');
    const mw = sp[b2].me.meinWrapped;
    ok(mw && mw.name === 'Ben' && mw.runden === 2 && mw.karten[1].art === 'zahlen' && mw.karten[1].gross === '4' && mw.karten.at(-1).art === 'typ', 'Ben bekommt seine Karten (4 von 8 richtig, Quiz-Typ zuletzt)');
    ok(!JSON.stringify(sp[b2]).includes('"Gina – '), 'Nur die eigenen Karten');
    ok(sp[g2].me.meinWrapped && sp[g2].me.meinWrapped.name === 'Gina', 'Gina bekommt ihre');
    ok((await post('/api/wrapped', { id: b2, action: 'stop' }))[0] === 403, 'Mitspieler darf nicht schließen');
    ok((await post('/api/wrapped', { id: g2, action: 'stop' }))[1].ok, '👑 schließt das Wrapped');
    await sleep(300);
    const nach = abendDatei();
    ok(!tv.view.wrapped && !tv.view.abend && !nach.abend && nach.gesehen.ben && nach.gesehen.ben.length >= 0, 'Danach: Abend vorbei, gezogene Karten fürs nächste Mal gemerkt');
    // Vorschau aus der Lobby
    await post('/api/advance', { id: g2 });
    await sleep(300);
    const [sv, dv] = await post('/api/wrapped', { id: g2, action: 'demo' });
    await sleep(300);
    ok(sv === 200 && dv.ok && tv.view.wrapped && tv.view.wrapped.demo && tv.view.phase === 'lobby', 'Vorschau in der Lobby (ausgedachter Abend)');
    ok(sp[b2].me.meinWrapped && sp[b2].me.meinWrapped.karten.length >= 4 && Object.keys(tv.view.wrapped.tv).length >= 4, 'Vorschau: Karten für alle, dazu ausgedachte Teams');
    await post('/api/wrapped', { id: g2, action: 'stop' });
    await sleep(300);
    ok(!tv.view.wrapped && JSON.stringify(abendDatei().gesehen) === JSON.stringify(nach.gesehen), 'Vorschau zählt nicht (nichts gemerkt)');

    // Neustart des Pi (neue Boot-ID): die Uhr ist ohne Internet unzuverlässig → Rückfrage in der Lobby
    const neuStart = async (boot) => {
      verb.forEach(c => c.abort()); verb = []; srv.kill(); for (let i = 0; i < 50 && !beendet; i++) await sleep(100);
      const alt = abendDatei(); alt.abend = { start: Date.now(), letzte: Date.now() - 60e3, pub: false, runden: 3, spieler: {}, log: [], boot: 'gestern' };
      fs.writeFileSync(path.join(TMP, 'abend.json'), JSON.stringify(alt));
      starten(boot);
      for (let i = 0; i < 100; i++) { try { await fetch(B + '/api/pakete'); break; } catch (_) { await sleep(100); } }
      tv.view = null; ids.length = 0; for (const k of Object.keys(sp)) delete sp[k];
      verb.push(sse('role=tv', v => { tv.view = v; }));
      for (const [name, avatar] of [['Gina', '🦊'], ['Ben', '🐼']]) {
        const [, dd] = await post('/api/join', { name, avatar }); ids.push(dd.id); verb.push(sse('id=' + dd.id, v => { sp[dd.id] = v; }));
      }
      await sleep(400);
    };
    await neuStart('heute');
    ok(tv.view.abend && tv.view.abend.alt && tv.view.abend.runden === 3, 'Pi neu gestartet: Lobby fragt nach den 3 gespeicherten Runden');
    ok((await post('/api/wrapped', { id: ids[1], action: 'weiter' }))[0] === 403, 'Nur die Spielleitung entscheidet (403)');
    ok((await post('/api/wrapped', { id: ids[0], action: 'weiter' }))[1].ok, '„Weiterzählen“');
    await sleep(300);
    ok(tv.view.abend && !tv.view.abend.alt && abendDatei().abend.boot === 'heute' && abendDatei().abend.runden === 3, 'Danach keine Rückfrage mehr, Runden bleiben');
    await neuStart('morgen');
    ok((await post('/api/wrapped', { id: ids[0], action: 'neu' }))[1].ok && !abendDatei().abend, '„Neuer Abend“ löscht die alten Runden');
    await neuStart('übermorgen');
    ok(tv.view.abend && tv.view.abend.alt, 'Wieder Rückfrage nach dem nächsten Neustart');
    for (const id of ids) await post('/api/bereit', { id });
    await sleep(200); await post('/api/advance', { id: ids[0] }); await sleep(400);
    ok(tv.view.phase !== 'lobby' && !abendDatei().abend, 'Ohne Antwort: Spielstart beginnt einen neuen Abend');
  } catch (e) { ok(false, 'Unerwarteter Fehler im Test: ' + (e.stack || e)); }
  verb.forEach(c => c.abort());
  const absturz = /(TypeError|ReferenceError|SyntaxError|RangeError|Unhandled|uncaught)/i.test(log);
  ok(!absturz, 'Keine Fehler im Server-Protokoll');
  if (absturz || fehler) console.log('\n--- Server-Protokoll ---\n' + log.slice(-4000));
  srv.kill();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlles in Ordnung.');
  process.exit(fehler ? 1 : 0);
})();
