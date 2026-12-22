// Hue-Licht: prüft mit einer nachgebauten Bridge, welche Befehle bei den Spielphasen gesendet werden.
//   Vor allem: Bei der Auflösung leuchten die Lampen sofort in der Farbe der richtigen Antwort – nie erst weiß.
//   Außerdem: höchstens ~1 Gruppenbefehl pro Sekunde.
// Aufruf: node code-pruefung/hue.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), https = require('https'), { EventEmitter } = require('events');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fehler = 0; const ok = (c, t) => { console.log((c ? '  ✓ ' : '  ✗ ') + t); if (!c) fehler++; };

// hue.js in eine Kopie mit eigener hue.json laden (die echte bleibt unberührt)
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'quizabend-hue-'));
for (const f of ['hue.js', 'ablage.js']) fs.copyFileSync(path.join(__dirname, '..', f), path.join(TMP, f));
fs.writeFileSync(path.join(TMP, 'hue.json'), JSON.stringify({ enabled: true, ip: '192.0.2.10', appKey: 'test', group: '7', target: { kind: 'room', id: 'r' }, lights: [{ id: 'l1', name: 'Lampe', color: true, ct: true }, { id: 'l2', name: 'Team-Lampe', color: true, ct: true }] }));

// Bridge nachbauen: jede Anfrage merken und mit {} beantworten
const gesendet = [], lampen = [];
https.request = (opt, cb) => {
  const req = new EventEmitter(); let data = '';
  req.write = d => { data += d; }; req.destroy = () => {};
  req.end = () => {
    if (opt.method === 'PUT' && /groups\/7\/action/.test(opt.path)) gesendet.push({ t: Date.now(), body: JSON.parse(data || '{}') });
    if (opt.method === 'PUT' && /resource\/light\//.test(opt.path)) lampen.push({ t: Date.now(), id: opt.path.split('/').pop(), body: JSON.parse(data || '{}') });
    const res = new EventEmitter(); res.statusCode = 200;
    setImmediate(() => { cb(res); res.emit('data', opt.method === 'GET' ? '{"data":[]}' : '{}'); res.emit('end'); });
  };
  return req;
};
const hue = require(path.join(TMP, 'hue.js'));
const ANSWER = ['#ff4a1c', '#1e9bff', '#ffc21a', '#3fd12e'];

(async () => {
  try {
    await hue.onPhase('opening'); await sleep(50);
    await hue.onPhase('question'); await sleep(1100);
    gesendet.length = 0;
    // Auflösung mit Antwort A (Index 0, Orange) – von Orange nach Blau würde ein direkter Übergang durch Weiß laufen
    lampen.length = 0;
    await hue.onPhase('reveal', { q: 1, correct: 0 });
    await sleep(6500);
    const g = gesendet, same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
    ok(g.every(x => x.body.ct == null), 'kein Weiß (ct) bei der Auflösung');
    ok(g.length && Array.isArray(g[0].body.xy) && g[0].body.xy[0] > 0.5 && g[0].body.bri >= 250 && g[0].body.transitiontime === 0, `erst hell (ohne Übergang) in der Antwortfarbe Orange (xy ${g.length && g[0].body.xy})`);
    const dim = g[1];
    ok(dim && same(dim.body.xy, g[0].body.xy) && dim.body.bri <= 3 && dim.body.transitiontime >= 20 && dim.t - g[0].t <= 1700,
      `nach gut 1 s langsam in derselben Farbe abdunkeln (${dim && dim.t - g[0].t} ms, ${dim && dim.body.transitiontime / 10} s, bri ${dim && dim.body.bri})`);
    const sw = lampen[0];
    ok(sw && sw.body.dynamics.duration === 0 && sw.body.dimming.brightness <= 2 && sw.body.color.xy.x < 0.2 && sw.t - dim.t >= 2100,
      `Farbwechsel zum Blau erst ganz dunkel, ohne Übergang, direkt an die Lampe (${sw && sw.t - dim.t} ms nach dem Abdunkeln)`);
    const rise = g[2];
    ok(rise && rise.body.xy[0] < 0.2 && rise.body.bri > 90 && rise.body.bri <= 115 && sw && rise.t - sw.t <= 600,
      `gleich danach hoch ins normale dunkle Blau (${rise && sw && rise.t - sw.t} ms ganz dunkel, bri ${rise && rise.body.bri})`);
    ok(g.length === 3, `nur 3 Gruppenbefehle (${g.length})`);
    const abst = g.slice(1).map((x, i) => x.t - g[i].t);
    ok(abst.every(a => a >= 950), `Gruppe höchstens ~1 Befehl pro Sekunde (${abst.join(', ')} ms)`);

    // Schätzfrage (keine richtige Antwort-Kachel) → Grün, ebenfalls ohne Weiß
    await hue.onPhase('question'); await sleep(1100); gesendet.length = 0;
    await hue.onPhase('reveal', { q: 2, correct: null }); await sleep(1300);
    ok(gesendet.length && gesendet.every(g => g.body.ct == null) && gesendet[0].body.xy[1] > 0.5 && gesendet[0].body.transitiontime === 0, 'Schätz-/Kartenfrage: sofort Grün ohne Übergang (nicht über Hellblau)');
    // nächste Phase vor dem Dimmen: der Dimm-Befehl darf nicht mehr nachkommen
    await hue.onPhase('scores'); await sleep(200); const n0 = gesendet.length; await sleep(3500);
    ok(gesendet.slice(n0).every(g => !(g.body.bri <= 60 && g.body.xy && g.body.xy[0] < 0.2)), 'neue Phase bricht das Dimmen ab');

    // Auflösung in Schritten (Zuordnen, Reihenfolge …): dieselbe Phase kommt mehrmals – das Licht muss trotzdem wieder hochkommen
    await hue.onPhase('question'); await sleep(1100); gesendet.length = 0;
    for (let k = 0; k < 4; k++) { await hue.onPhase('reveal', { q: 3, correct: null }); await sleep(1200); }
    const letzter = gesendet[gesendet.length - 1];
    ok(letzter && letzter.body.bri > 90 && letzter.body.xy[0] < 0.2, `Auflösung in Schritten: Licht bleibt nicht dunkel (am Ende bri ${letzter && letzter.body.bri})`);

    // Team-Lampen (Pub-Quiz) ohne Stream: Einzelbefehle an die Team-Lampe, die anderen machen das normale Licht
    const team = [{ light: 'l2', color: '#4dabf7' }], blaulich = c => c && c.x < 0.25 && c.y < 0.35;
    lampen.length = 0;
    await hue.onPhase('question', { teams: team }); await sleep(1500);
    const tq = lampen.filter(l => l.id === 'l2').pop();
    ok(tq && tq.body.color && tq.body.color.xy.x < 0.25 && tq.body.dimming.brightness === 50, `Frage: Team-Lampe in der Teamfarbe, 50 % (${tq && JSON.stringify(tq.body.color)})`);
    lampen.length = 0;
    await hue.onPhase('reveal', { q: 7, correct: 1, teams: [{ ...team[0], ergebnis: 'gelb' }] }); await sleep(1200);
    const tr = lampen.filter(l => l.id === 'l2');
    ok(tr.length && tr[0].body.color.xy.x > 0.45 && tr[0].body.dynamics.duration === 0 && tr[0].body.dimming.brightness === 100, `Auflösung: Team-Lampe sofort gelb (Teilpunkte) (${tr.length && JSON.stringify(tr[0].body.color)})`);
    await sleep(2800);
    ok(!lampen.some(l => l.id === 'l2' && l.body.dimming.brightness <= 2), 'Team-Lampe macht den dunklen Farbwechsel der anderen nicht mit');
    ok(lampen.some(l => l.id === 'l1' && l.body.dimming.brightness <= 2), 'andere Lampe: Farbwechsel im Dunkeln wie gehabt');
    await sleep(2500);
    const zur = lampen.filter(l => l.id === 'l2').pop();
    ok(zur && blaulich(zur.body.color.xy) && zur.body.dimming.brightness === 50, `nach gut 4 s: Team-Lampe wieder in der Teamfarbe (${zur && JSON.stringify(zur.body.color)})`);
    void ANSWER;
  } catch (e) { ok(false, 'Ausnahme: ' + e.stack); }
  finally { fs.rmSync(TMP, { recursive: true, force: true }); }
  console.log(fehler ? `\n${fehler} Fehler` : '\nAlles in Ordnung');
  process.exit(fehler ? 1 : 0);
})();
