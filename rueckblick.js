// 📊 Rückblick nach dem Spiel: aus dem Protokoll jeder Frage (wer richtig lag, was gewählt wurde, wie schnell,
// Punktestand danach) werden der Punkteverlauf, die „Momente des Abends“, die Zahlen des Abends und je Spieler
// „Dein Abend“ berechnet. Reine Rechnung ohne Zustand – der Server sammelt, der Fernseher und die Handys zeigen.
'use strict';

const nf = (n, d = 1) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const zahl = n => Math.round(n).toLocaleString('de-DE');
const quote = (ok, n) => n ? ok / n : 0;

// Platz je Spieler zu einem Stand (Gleichstand = gleicher Platz)
function plaetze(ids, score) {
  const out = {};
  for (const id of ids) out[id] = 1 + ids.filter(o => (score[o] || 0) > (score[id] || 0)).length;
  return out;
}

// log: [{ idx, block, kind, text, loesung, gruppe, tiebreak, ids: [..], ok: {id}, answered: {id}, ms: {id}, wahl: {id}, answers, correct, scores: {id} }]
// spieler: [{ id, name, avatar, color, score, place }] (Endstand), start/ende: Zeitpunkte, stats: state.stats, pub: Teams
function berechnen(log, spieler, { start, ende, stats, pub } = {}) {
  const L = log.filter(e => !e.tiebreak);
  if (!L.length || spieler.length < 1) return null;
  const ids = spieler.map(p => p.id), byId = Object.fromEntries(spieler.map(p => [p.id, p]));
  const name = id => (byId[id] || {}).name || '?';

  // Punkteverlauf: Stand nach jeder Frage (vor der ersten: 0); wer später kam, steht vorher auf 0
  const punkte = Object.fromEntries(ids.map(id => [id, [0]]));
  for (const e of L) for (const id of ids) punkte[id].push(e.scores[id] != null ? e.scores[id] : punkte[id][punkte[id].length - 1]);
  // Endstand (Stechen, Spezialfrage am Ende …) als letzter Punkt, falls er abweicht
  for (const id of ids) { const a = punkte[id]; if (a[a.length - 1] !== byId[id].score) a[a.length - 1] = byId[id].score; }
  const bloecke = [...new Set(L.map(e => e.block))].map(b => ({ block: b, von: L.findIndex(e => e.block === b), bis: L.length - 1 - [...L].reverse().findIndex(e => e.block === b) }));

  // Führungswechsel: wer allein vorn liegt; bei Gleichstand bleibt der bisherige Führende
  let fuehrt = null, wechsel = 0;
  for (let k = 1; k < punkte[ids[0]].length; k++) {
    const s = Object.fromEntries(ids.map(id => [id, punkte[id][k]])), max = Math.max(...ids.map(id => s[id]));
    const vorn = ids.filter(id => s[id] === max);
    if (max <= 0 || vorn.length > 1 && (fuehrt === null || vorn.includes(fuehrt))) continue;
    const neu = vorn.includes(fuehrt) ? fuehrt : vorn[0];
    if (fuehrt !== null && neu !== fuehrt) wechsel++;
    fuehrt = neu;
  }

  // Größte Aufholjagd: wer in einem Block die meisten Plätze gutgemacht hat
  let aufhol = null;
  if (ids.length >= 2) for (const b of bloecke) {
    if (b.von === 0 && bloecke.length > 1) continue;   // im ersten Block gibt es noch nichts aufzuholen
    const vor = plaetze(ids, Object.fromEntries(ids.map(id => [id, punkte[id][b.von]])));
    const nach = plaetze(ids, Object.fromEntries(ids.map(id => [id, punkte[id][b.bis + 1]])));
    for (const id of ids) {
      const gut = vor[id] - nach[id];
      const pts = punkte[id][b.bis + 1] - punkte[id][b.von];
      if (gut > 0 && (!aufhol || gut > aufhol.gut || gut === aufhol.gut && pts > aufhol.pts)) {
        const fr = L.slice(b.von, b.bis + 1).filter(e => e.ids.includes(id));
        aufhol = { id, gut, von: vor[id], auf: nach[id], block: b.block + 1, pts, richtig: fr.filter(e => e.ok[id]).length, n: fr.length };
      }
    }
  }

  // Satz über der Kurve
  const sieger = spieler.filter(p => p.place === 1);
  const siegerText = sieger.length > 1 ? `${sieger.map(p => p.name).join(' und ')} teilen sich den Sieg` : `am Ende hat ${sieger[0].name} die Nase vorn`;
  let satz;
  if (ids.length < 2) satz = `${name(ids[0])} hat allein gespielt – ${zahl(byId[ids[0]].score)} Punkte.`;
  else if (!wechsel) satz = sieger.length === 1 && fuehrt === sieger[0].id ? `Start-Ziel-Sieg: ${sieger[0].name} lag von Anfang an vorn.` : `Kein Führungswechsel – ${siegerText}.`;
  else {
    const hol = aufhol ? `${name(aufhol.id)} ${pub ? 'holen' : 'holt'} in Block ${aufhol.block} von Platz ${aufhol.von} ${aufhol.auf === 1 ? 'bis ganz nach vorn' : 'auf Platz ' + aufhol.auf}` : '';
    satz = [hol, siegerText].filter(Boolean).join(', ') + '.';
    satz = satz.charAt(0).toUpperCase() + satz.slice(1);
  }

  // ---------- Momente des Abends (bis zu 4, in dieser Reihenfolge) ----------
  const momente = [];
  const wer = e => e.ids.filter(id => e.answered[id] || e.ok[id]);
  const bewertbar = L.filter(e => e.kind !== 'liste' && e.ids.length >= 2 && wer(e).length >= 2);
  // 🧠 Kopfnuss: die wenigsten richtig (bei gleich wenigen: mehr haben es versucht)
  const kopf = bewertbar.map(e => ({ e, ok: e.ids.filter(id => e.ok[id]).length, n: wer(e).length }))
    .filter(x => x.ok < x.n).sort((a, b) => quote(a.ok, a.n) - quote(b.ok, b.n) || b.n - a.n)[0];
  if (kopf) {
    const richtig = kopf.e.ids.filter(id => kopf.e.ok[id]);
    momente.push({ art: 'kopfnuss', icon: '🧠', titel: 'Die Kopfnuss', frage: kopf.e.text,
      text: (!richtig.length ? 'Niemand lag richtig' : richtig.length === 1 ? `Nur ${name(richtig[0])} lag richtig` : `Nur ${richtig.length} von ${kopf.n} lagen richtig`) + (kopf.e.loesung ? ` – gesucht war **${kopf.e.loesung}**.` : '.'),
      wer: kopf.e.ids.map(id => [id, !!kopf.e.ok[id]]) });
  }
  // 🪤 Beliebteste Falle: die falsche Antwort, die die meisten gewählt haben (mindestens 2)
  let falle = null;
  for (const e of L.filter(e => e.kind === 'choice' && e.answers && e !== (kopf && kopf.e))) {   // nicht dieselbe Frage wie die Kopfnuss
    const zaehl = {};
    for (const id of e.ids) if (e.wahl[id] != null && e.wahl[id] !== e.correct) zaehl[e.wahl[id]] = (zaehl[e.wahl[id]] || 0) + 1;
    for (const [w, n] of Object.entries(zaehl)) if (n >= 2 && (!falle || n > falle.n || n === falle.n && n / wer(e).length > falle.n / falle.von)) falle = { e, w: +w, n, von: wer(e).length };
  }
  if (falle) {
    const e = falle.e, richtig = e.ids.filter(id => e.ok[id]);
    momente.push({ art: 'falle', icon: '🪤', titel: 'Die beliebteste Falle', frage: e.text,
      text: `**${falle.n} von ${falle.von}** tippten auf ${e.answers[falle.w]}. Richtig ist ${e.answers[e.correct]}` + (richtig.length === 1 ? ` – nur ${name(richtig[0])} ist nicht reingefallen.` : !richtig.length ? ' – niemand ist ihr entkommen.' : '.'),
      wer: e.ids.map(id => [id, !!e.ok[id]]) });
  }
  // 🤝 Alle waren sich einig: alle richtig, am schnellsten (nur Fragen mit Antwortzeit: Auswahl, Land)
  const einig = bewertbar.filter(e => ['choice', 'land'].includes(e.kind) && e.ids.every(id => e.ok[id]))
    .map(e => ({ e, ms: e.ids.reduce((s, id) => s + (e.ms[id] || 0), 0) / e.ids.length })).sort((a, b) => a.ms - b.ms)[0];
  if (einig) momente.push({ art: 'einig', icon: '🤝', titel: 'Alle waren sich einig', frage: einig.e.text,
    text: `Alle richtig, im Schnitt nach **${nf(einig.ms / 1000)} Sekunden**${bewertbar.filter(e => ['choice', 'land'].includes(e.kind) && e.ids.every(id => e.ok[id])).length > 1 ? ' – die schnellste Frage des Abends' : ''}.`,
    wer: einig.e.ids.map(id => [id, true]) });
  // 📈 Größte Aufholjagd
  if (aufhol) momente.push({ art: 'aufhol', icon: '📈', titel: 'Die größte Aufholjagd', frage: `${name(aufhol.id)}: von Platz ${aufhol.von} auf Platz ${aufhol.auf}`,
    text: `In Block ${aufhol.block} ${aufhol.n ? `**${aufhol.richtig} von ${aufhol.n}** richtig – ` : ''}${zahl(aufhol.pts)} Punkte in einem Block.`, wer: [[aufhol.id, true]] });
  // Ersatz, falls etwas fehlt: ⚖️ knappste Entscheidung (Abstand zwischen den ersten beiden)
  const end = [...spieler].sort((a, b) => b.score - a.score);
  if (momente.length < 4 && end.length >= 2) {
    const d = end[0].score - end[1].score;
    momente.push({ art: 'knapp', icon: '⚖️', titel: d ? 'Die Entscheidung' : 'Gleichstand an der Spitze', frage: d ? `${zahl(d)} Punkte zwischen ${end[0].name} und ${end[1].name}` : `${end[0].name} und ${end[1].name} punktgleich`,
      text: d ? `So ${d <= Math.max(100, end[0].score * 0.05) ? 'knapp' : 'deutlich'} fiel die Entscheidung um Platz 1.` : 'Am Ende trennte die beiden kein einziger Punkt.', wer: [[end[0].id, true], [end[1].id, true]] });
  }

  // ---------- Zahlen des Abends ----------
  let antworten = 0, richtig = 0;
  for (const e of L) for (const id of e.ids) if (e.answered[id]) { antworten++; if (e.ok[id]) richtig++; }
  const dauer = start != null && ende ? Math.max(0, ende - start) : 0;
  const zahlen = [[String(L.length), L.length === 1 ? 'Frage' : 'Fragen'], [zahl(antworten), 'Antworten'], [Math.round(quote(richtig, antworten) * 100) + ' %', 'richtig']];
  if (ids.length >= 2) zahlen.push([wechsel + '×', 'neue Spitze']);
  if (dauer >= 60000) { const m = Math.round(dauer / 60000); zahlen.push([m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`, 'gespielt']); }

  // ---------- Dein Abend (je Spieler) ----------
  const persoenlich = {};
  for (const id of ids) {
    const meine = L.filter(e => e.ids.includes(id));
    const ok = meine.filter(e => e.ok[id]).length;
    const zeiten = meine.filter(e => e.ok[id] && ['choice', 'land'].includes(e.kind) && e.ms[id] > 0).map(e => e.ms[id]);
    const proBlock = bloecke.map(b => ({ block: b.block + 1, pts: punkte[id][b.bis + 1] - punkte[id][b.von] }));
    const besterBlock = bloecke.length > 1 ? proBlock.reduce((a, b) => b.pts > a.pts ? b : a) : null;
    const gr = {};
    for (const e of meine) if (e.gruppe && e.kind !== 'liste') { const g = gr[e.gruppe] || (gr[e.gruppe] = { n: 0, ok: 0 }); g.n++; if (e.ok[id]) g.ok++; }
    const gl = Object.keys(gr).length >= 2 ? Object.entries(gr).filter(([, g]) => g.n >= 2) : [];   // nur sinnvoll bei mehreren Kategorien
    const stark = gl.sort((a, b) => quote(b[1].ok, b[1].n) - quote(a[1].ok, a[1].n) || b[1].n - a[1].n)[0];
    const schwach = [...gl].sort((a, b) => quote(a[1].ok, a[1].n) - quote(b[1].ok, b[1].n) || b[1].n - a[1].n).find(x => x !== stark && quote(x[1].ok, x[1].n) < quote(stark[1].ok, stark[1].n));
    const st = (stats || {})[id] || {};
    const est = st.est;
    persoenlich[id] = {
      richtig: ok, von: meine.length,
      schnellste: zeiten.length ? nf(Math.min(...zeiten) / 1000) + ' s' : null,
      serie: st.best >= 2 ? st.best : null,
      besterBlock: besterBlock && besterBlock.pts > 0 ? besterBlock.block : null,
      stark: stark ? [stark[0], `${stark[1].ok}/${stark[1].n}`] : null,
      schwach: schwach ? [schwach[0], `${schwach[1].ok}/${schwach[1].n}`] : null,
      schaetzung: est ? (est.err === 0 ? 'punktgenau' : est.year ? `nur ${Math.abs(est.value - est.target)} Jahre daneben` : `nur ${est.err < 0.1 ? nf(est.err * 100) : Math.round(est.err * 100)} % daneben`) : null,
    };
  }

  return { verlauf: { ids, punkte, bloecke: bloecke.map(b => ({ block: b.block + 1, von: b.von, bis: b.bis + 1 })) }, satz, wechsel, momente: momente.slice(0, 4), zahlen, persoenlich };
}

module.exports = { berechnen };
