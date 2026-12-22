// Sicher speichern (ablage.js): alter Stand bleibt bei Abbruch erhalten, beschädigte Datei → Sicherung, Zugangsdaten ohne Sicherung.
// Dazu die Bestenliste als echtes Beispiel. Aufruf: node code-pruefung/ablage.js   (läuft auch in der GitHub-Prüfung)
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn, execFileSync } = require('child_process');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'quizabend-'));
const ROOT = path.join(__dirname, '..');
const ablage = require('../ablage');
let fehler = 0;
const ok = (bed, text) => { console.log((bed ? '  ✓ ' : '  ✗ ') + text); if (!bed) fehler++; };
const F = path.join(TMP, 'daten.json'), lies = f => fs.readFileSync(f, 'utf8');
const meldungen = []; ablage.beiProblem(t => meldungen.push(t));

(async () => {
  ok(ablage.laden(F) === null && !meldungen.length, 'Datei gibt es noch nicht: null, keine Meldung');
  ablage.schreiben(F, '{"n":1}'); ablage.schreiben(F, '{"n":2}');
  ok(ablage.laden(F).n === 2 && lies(F + '.bak') === '{"n":1}', 'voriger Stand liegt als .bak daneben');
  ok(!fs.existsSync(F + '.tmp'), 'keine Zwischendatei bleibt liegen');

  for (const [kaputt, was] of [['{"n":', 'halb geschriebene Datei'], ['', 'leere Datei']]) {
    fs.writeFileSync(F, '{"n":3}'); ablage.schreiben(F, '{"n":4}');
    fs.writeFileSync(F + '.x', kaputt); fs.renameSync(F + '.x', F);
    meldungen.length = 0;
    ok(ablage.laden(F).n === 3 && meldungen.length === 1, `${was}: Sicherung geladen und gemeldet`);
    ok(JSON.parse(lies(F)).n === 3 && lies(F + '.kaputt') === kaputt, `${was}: repariert, beschädigte Fassung aufgehoben`);
  }
  const G = path.join(TMP, 'ohne.json'); fs.writeFileSync(G, '{kaputt'); meldungen.length = 0;
  ok(ablage.laden(G) === null && /keine Sicherung/.test(meldungen[0] || ''), 'ohne Sicherung: null, aber gemeldet');
  fs.rmSync(F); ok(ablage.laden(F) === null, 'bewusst gelöschte Datei kommt nicht aus der Sicherung zurück');

  const H = path.join(TMP, 'geheim.json');
  ablage.schreiben(H, '{"token":1}', { sicherung: false, mode: 0o600 }); ablage.schreiben(H, '{}', { sicherung: false, mode: 0o600 });
  ok(!fs.existsSync(H + '.bak') && (process.platform === 'win32' || (fs.statSync(H).mode & 0o777) === 0o600), 'Zugangsdaten: keine Sicherung, nur für den Besitzer lesbar');
  let geworfen = false; try { ablage.schreiben(path.join(TMP, 'gibtsnicht', 'x.json'), '{}'); } catch (_) { geworfen = true; }
  ok(geworfen, 'Schreiben unmöglich: Fehler geht an den Aufrufer');

  // Hart abgeschossen (wie Stecker ziehen, nur ohne die SD-Karte selbst): Datei muss immer lesbar sein
  const K = path.join(TMP, 'dauer.json');
  let heil = 0; const runden = 12;
  for (let i = 0; i < runden; i++) {
    const kind = spawn(process.execPath, ['-e', `const a=require(${JSON.stringify(path.join(ROOT, 'ablage.js'))});const t=JSON.stringify({x:'y'.repeat(3e6)});for(;;)a.schreiben(${JSON.stringify(K)},t,{sofort:false})`]);
    await new Promise(r => setTimeout(r, 120 + i * 13));
    await new Promise(r => { kind.on('exit', r); kind.kill('SIGKILL'); });
    try { if (!fs.existsSync(K) || JSON.parse(lies(K)).x.length === 3e6) heil++; } catch (_) {}
  }
  ok(fs.existsSync(K) && heil === runden, `mitten im Schreiben abgeschossen: ${heil} von ${runden}-mal lesbar`);

  // Bestenliste: wie auf dem Pi beschädigt
  const B = path.join(TMP, 'bestenliste.json');
  const mit = code => execFileSync(process.execPath, ['-e', `const b=require(${JSON.stringify(path.join(ROOT, 'bestenliste.js'))});const e=()=>b.eintragen([{name:'Anna',avatar:'a',place:1},{name:'Ben',avatar:'b',place:2}],[],{});${code}`], { env: { ...process.env, BESTENLISTE_FILE: B } }).toString();
  mit('e();e();e()'); fs.writeFileSync(B + '.x', lies(B).slice(0, 40)); fs.renameSync(B + '.x', B);
  ok(/spiele=2 siege=2/.test(mit(`const s=b.von('anna')||{};console.log('spiele='+b.info().spiele+' siege='+s.siege)`)), 'Bestenliste beschädigt: höchstens das letzte Spiel fehlt');

  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlles in Ordnung.');
  process.exit(fehler ? 1 : 0);
})();
