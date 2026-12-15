// 🎁 Wrapped am Ende des Abends: Aus allen Antworten eines Abends (auch über mehrere Runden) wird für jeden Spieler
// bzw. jedes Team eine kleine Geschichte aus Karten – nicht nur „wie viel richtig“, sondern WIE gespielt wurde:
// Bauch oder Kopf, Last-Minute, gegen den Strom, Fallen, Schätz-Optimisten, Zeitgefühl, innerer Kompass, Jahrzehnt,
// Geduld bei „Wer bin ich?“, Risiko. Daraus der „Quiz-Typ“. Reine Rechnung ohne Zustand (der Server sammelt in abend.json).
//
// Abend (vom Server): { pub, runden, start, spieler: { key: { name, avatar, punkte, runden } }, log: [Eintrag] }
// Eintrag (wie das Rückblick-Protokoll, aber mit Namen statt IDs): { runde, block, kind, text, loesung, gruppe, k: [keys],
//   ok, answered, ms, wahl, est, pin, hinweis, gebot, aus, gain (je key), zeit, answers, correct, ziel, year, unit, target, hints, hintTexte, loesung, risk, jahr }
'use strict';

const nf = (n, d = 1) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const zahl = n => Math.round(n).toLocaleString('de-DE');
const quote = (ok, n) => n ? ok / n : 0;
const kurz = (t, n = 90) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + ' …' : t; };
const pick = (rnd, a) => a[Math.floor(rnd() * a.length) % a.length];

// Jahrzehnt einer Frage: „60er“ … „90er“, „2000er“ …; vor 1960 zusammen
const dekade = j => j < 1960 ? 'früher' : j >= 2000 ? `${Math.floor(j / 10) * 10}er` : `${String(Math.floor(j / 10) * 10).slice(2)}er`;
const dekDat = d => d === 'früher' ? 'Zeit vor 1960' : `${d}n`;   // „in den 90ern“
const DEK_ORDNUNG = d => d === 'früher' ? 0 : parseInt(d.length === 4 ? '19' + d : d, 10);

// Ansprache: Pub-Quiz = Team („ihr“), sonst eine Person („du“)
function sprache(pub) {
  return pub
    ? { eurer: 'eurer', ihr: 'ihr', Ihr: 'Ihr', euer: 'euer', Euer: 'Euer', eure: 'eure', Eure: 'Eure', euch: 'euch', seid: 'seid', habt: 'habt', wart: 'wart', lagt: 'lagt', wusstet: 'wusstet', dir: 'euch' }
    : { eurer: 'deiner', ihr: 'du', Ihr: 'Du', euer: 'dein', Euer: 'Dein', eure: 'deine', Eure: 'Deine', euch: 'dich', seid: 'bist', habt: 'hast', wart: 'warst', lagt: 'lagst', wusstet: 'wusstest', dir: 'dir' };
}

// Danke-Karte vor dem Quiz-Typ: ein Satz aus dieser Liste, zufällig. [Überschrift, Unterzeile] je Ansprache.
function dankeTexte(pub) {
  const G = sprache(pub);
  return [
    ['Danke fürs Mitraten!', 'Bis zum nächsten Quizabend …'],
    ['Das war’s für heute.', 'Schlaf gut – und träum nicht von Jahreszahlen.'],
    [`Danke, dass ${G.ihr} dabei ${G.wart}!`, 'Bis zur nächsten Runde …'],
    ['Gut geraten ist halb gewusst.', 'Danke für den Abend – bis bald!'],
    ['Das Quiz macht jetzt Feierabend.', `${G.Ihr} auch? Bis zum nächsten Mal …`],
    [`Danke für ${G.eure} Antworten.`, 'Auch für die falschen. Bis bald …'],
    ['Wissen ist Macht. Raten ist Spaß.', 'Danke für den Abend!'],
    ['Danke für einen großartigen Abend!', `Die nächsten Fragen warten schon auf ${G.euch} …`],
    ['Das war ein Abend!', `Danke, dass ${G.ihr} mitgespielt ${G.habt}.`],
    ['Vorhang zu, Licht an.', 'Danke fürs Mitspielen – bis zum nächsten Mal …'],
  ];
}

// Paradedisziplin: Spitzname je Hauptkategorie (Ordner im Fragen-Repo) – [du, ihr]. Fehlt einer: „Profi“.
const SPITZNAMEN = {
  'Sport': ['Sportskanone', 'Sportskanonen'], 'Geschichte': ['Wandelndes Geschichtsbuch', 'Wandelnde Geschichtsbücher'],
  'Geografie': ['Menschlicher Globus', 'Menschliche Globen'], 'Film & Serien': ['Serienjunkie', 'Serienjunkies'],
  'Musik': ['Wandelnde Playlist', 'Wandelnde Playlists'], 'Essen & Trinken': ['Feinschmecker', 'Feinschmecker'],
  'Wissenschaft & Natur': ['Hobby-Professor', 'Hobby-Professoren'], 'Tiere': ['Tierflüsterer', 'Tierflüsterer'],
  'Logik': ['Rätselknacker', 'Rätselknacker'], 'Kunst & Literatur': ['Bücherwurm', 'Bücherwürmer'],
  'Promis & Popkultur': ['Klatschspalten-Profi', 'Klatschspalten-Profis'], 'Mythen & Religion': ['Orakel', 'Orakel'],
  'Marken & Werbung': ['Logo-Detektiv', 'Logo-Detektive'], 'Sprache & Wörter': ['Wortakrobat', 'Wortakrobaten'],
  'Deutschland': ['Vereinsmeier', 'Vereinsmeier'], 'Technik & Games': ['Endgegner', 'Endgegner'],
  'Rekorde & Kurioses': ['Rekordhalter', 'Rekordhalter'], 'Aktuelles': ['Nachrichtenticker', 'Nachrichtenticker'],
};
const spitzname = gruppe => SPITZNAMEN[gruppe] || ['Profi', 'Profis'];

// Die vier Antwort-Kacheln auf der Danke-Karte – eine kleine Quizfrage, D ist immer richtig („Alles davon“)
const DANKE_KACHELN = [
  { frage: 'Und, wie war’s?', antworten: ['Gut', 'Sehr gut', 'Legendär', 'Alles davon'] },
  { frage: 'Wer hat heute gewonnen?', antworten: ['Die Schlausten', 'Die Schnellsten', 'Die Lautesten', 'Wir alle'] },
  { frage: 'Nochmal?', antworten: ['Ja', 'Auf jeden Fall', 'Nächste Woche', 'Am liebsten sofort'] },
  { frage: 'Was bleibt vom Abend?', antworten: ['Wissen', 'Punkte', 'Muskelkater im Daumen', 'Alles davon'] },
];

// Alle möglichen Karten für einen Spieler/ein Team. Jede Karte: { art, titel, vor?, gross, unter, satz, zitat?, bild?, chip, typ?, score }
// score 0…1: wie auffällig – auffällige Karten kommen eher dran. Karten ohne genug Daten gibt es gar nicht.
function kandidaten(k, L, pub, rnd, punkte = null) {   // punkte: { key: Punkte des Abends } – für den Vergleich auf der Risiko-Karte
  const G = sprache(pub), out = [];
  const mine = L.filter(e => e.k.includes(k)), dran = mine.filter(e => e.answered[k]);
  const add = c => out.push(c);

  // ⚡ Bauch oder Kopf: schnelle Antworten (erstes Drittel der Zeit) gegen lange überlegte (letzte 40 %)
  const timed = dran.filter(e => ['choice', 'land'].includes(e.kind) && e.ms[k] > 0 && e.zeit > 0);
  const schnell = timed.filter(e => e.ms[k] < e.zeit * 0.35), lang = timed.filter(e => e.ms[k] > e.zeit * 0.6);
  if (timed.length >= 8 && schnell.length >= 3 && lang.length >= 3) {
    const okS = schnell.filter(e => e.ok[k]).length, okL = lang.filter(e => e.ok[k]).length;
    const d = quote(okS, schnell.length) - quote(okL, lang.length);
    const bild = { art: 'balken', zeilen: [['Schnell getippt', `${okS} von ${schnell.length}`, quote(okS, schnell.length)], [pub ? 'Lange diskutiert' : 'Lange überlegt', `${okL} von ${lang.length}`, quote(okL, lang.length)]] };
    if (d >= 0.15) add({ art: 'bauch', titel: 'Bauch oder Kopf?', gross: pub ? 'Ihr seid Bauchmenschen.' : 'Du bist ein Bauchmensch.', bild,
      satz: pick(rnd, [`${G.Euer} erster Impuls stimmt. Je länger ${G.ihr} überlegt ${G.habt}, desto öfter ging's daneben.`,
        pub ? 'Hört auf euren Bauch – er weiß es meistens besser.' : 'Hör auf deinen Bauch – er weiß es meistens besser.']),
      chip: 'Bauch statt Kopf', typ: { sg: 'Bauchmensch', pl: 'Bauchmenschen', zusatz: 'mit Bauchgefühl' }, score: Math.min(1, d * 1.5) });
    else if (d <= -0.15) add({ art: 'kopf', titel: 'Bauch oder Kopf?', gross: pub ? 'Ihr seid Kopfmenschen.' : 'Du bist ein Kopfmensch.', bild,
      satz: pick(rnd, [`Gut Ding will Weile haben: Wenn ${G.ihr} länger überlegt ${G.habt}, ${G.lagt} ${G.ihr} öfter richtig.`,
        pub ? 'Erst diskutieren, dann tippen – bei euch zahlt sich das aus.' : 'Erst nachdenken, dann tippen – bei dir zahlt sich das aus.']),
      chip: 'Kopf statt Bauch', typ: { sg: 'Grübler', pl: 'Grübler', zusatz: 'mit Bedenkzeit' }, score: Math.min(1, -d * 1.5) });
  }

  // ⏱️ Last-Minute: Antworten in den letzten 20 % der Zeit
  const mitZeit = dran.filter(e => e.ms[k] > 0 && e.zeit > 0);
  if (mitZeit.length >= 8) {
    const knapp = mitZeit.filter(e => e.ms[k] > e.zeit * 0.8).length, anteil = quote(knapp, mitZeit.length);
    if (anteil >= 0.35) add({ art: 'lastminute', titel: 'Auf den letzten Drücker', gross: `${knapp}×`, unter: 'in den letzten Sekunden getippt',
      bild: { art: 'balken', zeilen: [['Kurz vor Schluss', `${knapp} von ${mitZeit.length}`, anteil], ['Mit Zeit übrig', `${mitZeit.length - knapp} von ${mitZeit.length}`, 1 - anteil]] },
      satz: pick(rnd, [pub ? 'Nervenstark: Bei euch lief die Uhr oft schon fast ab.' : 'Nervenstark: Bei dir lief die Uhr oft schon fast ab.',
        `Warum früh tippen, wenn man auch spät tippen kann? ${G.Eure} Nerven möchten wir haben.`]),
      chip: 'Last-Minute-Tipper', typ: { sg: 'Last-Minute-Profi', pl: 'Last-Minute-Profis', zusatz: 'auf den letzten Drücker' }, score: Math.min(1, anteil * 1.3) });
  }

  // 🐑 Gegen den Strom / mit dem Schwarm (Auswahlfragen mit mindestens 3 Antworten)
  const mitAndern = dran.filter(e => e.kind === 'choice' && e.wahl[k] != null && e.k.filter(x => e.wahl[x] != null).length >= 3);
  if (mitAndern.length >= 6) {
    let allein = 0, alleinOk = 0, mehrheit = 0, bspAllein = null, bspMehr = null;
    for (const e of mitAndern) {
      const z = {}; for (const x of e.k) if (e.wahl[x] != null) z[e.wahl[x]] = (z[e.wahl[x]] || 0) + 1;
      const mein = z[e.wahl[k]], top = Math.max(...Object.values(z));
      const bsp = { zahl: [0, 1, 2, 3].map(i => z[i] || 0), mein: e.wahl[k], richtig: e.correct };
      if (mein === 1) { allein++; if (e.ok[k]) alleinOk++; if (!bspAllein || (e.ok[k] && !bspAllein.ok)) bspAllein = { ...bsp, ok: !!e.ok[k] }; }
      if (mein === top && mein >= 2) { mehrheit++; if (!bspMehr || mein > bspMehr.zahl[bspMehr.mein]) bspMehr = bsp; }
    }
    const anteilM = quote(mehrheit, mitAndern.length);
    if (allein >= 3) add({ art: 'freigeist', titel: 'Gegen den Strom', gross: `${allein}×`, unter: 'allein mit dieser Antwort', bild: bspAllein && { art: 'antworten', ...bspAllein },
      satz: alleinOk ? `Davon ${alleinOk}-mal richtig – da ${G.wusstet} ${G.ihr}, was sonst keiner wusste.` : pick(rnd, ['Mutig – auch wenn es diesmal nicht geklappt hat.', 'Eigene Meinung zählt. Punkte leider nicht immer.']),
      chip: 'Gegen den Strom', typ: { sg: 'Freigeist', pl: 'Freigeister', zusatz: 'gegen den Strom' }, score: Math.min(1, quote(allein, mitAndern.length) * 2 + (alleinOk ? 0.2 : 0)) });
    else if (anteilM >= 0.8 && mitAndern.length >= 8) add({ art: 'schwarm', titel: 'Mit dem Schwarm', gross: `${Math.round(anteilM * 100)} %`, unter: 'mit der Mehrheit getippt', bild: bspMehr && { art: 'antworten', ...bspMehr },
      satz: pick(rnd, [`Fast immer ${G.wart} ${G.ihr} mit den meisten einer Meinung. Schwarmintelligenz!`, 'Wo alle hinlaufen, kann es nicht ganz falsch sein – meistens jedenfalls.']),
      chip: 'Mit dem Schwarm', typ: { sg: 'Schwarmdenker', pl: 'Schwarmdenker', zusatz: 'mit Schwarmintelligenz' }, score: Math.min(1, (anteilM - 0.6) * 2) });
  }

  // 🪤 Fallen: Fragen, bei denen eine falsche Antwort viele angelockt hat (mind. 2 und 40 % der Antworten)
  const fallen = [];
  for (const e of dran.filter(e => e.kind === 'choice' && e.wahl[k] != null && e.answers)) {
    const z = {}, n = e.k.filter(x => e.wahl[x] != null).length;
    if (n < 3) continue;
    for (const x of e.k) if (e.wahl[x] != null && e.wahl[x] !== e.correct) z[e.wahl[x]] = (z[e.wahl[x]] || 0) + 1;
    const w = Object.entries(z).sort((a, b) => b[1] - a[1])[0];
    if (w && w[1] >= Math.max(2, n * 0.4)) fallen.push({ e, w: +w[0], n: w[1], drin: e.wahl[k] === +w[0] });
  }
  if (fallen.length >= 2) {
    const drin = fallen.filter(f => f.drin).length, bsp = fallen.find(f => f.drin) || fallen[0];
    const zitat = `Zum Beispiel „${kurz(bsp.e.text, 80)}“ – ${bsp.n} haben „${bsp.e.answers[bsp.w]}“ getippt, richtig war „${bsp.e.answers[bsp.e.correct]}“.`;
    const fbild = { art: 'punkte', punkte: fallen.map(f => !f.drin), ja: 'nicht reingefallen', nein: 'reingefallen' };
    // Was eine Falle ist, steht gleich vorn – sonst versteht die Karte keiner
    const erkl = `${fallen.length}-mal gab es eine falsche Antwort, die viele gewählt haben.`;
    if (quote(drin, fallen.length) >= 0.6) add({ art: 'fallen', titel: 'Der Fallen-Magnet', gross: `${drin} von ${fallen.length}`, unter: `Mal ${pub ? 'seid ihr' : 'bist du'} mit reingefallen`, zitat, bild: fbild,
      satz: `${erkl} ${pick(rnd, [`Meistens ${G.wart} ${G.ihr} dabei – aber in bester Gesellschaft.`, 'Reingefallen? Ja. Allein? Nie.'])}`,
      chip: 'Fallen-Magnet', typ: { sg: 'Fallensammler', pl: 'Fallensammler', zusatz: 'mit Hang zur Falle' }, score: Math.min(1, quote(drin, fallen.length) * 0.9) });
    else if (!drin) add({ art: 'fallensicher', titel: 'Fallensicher', gross: `${fallen.length} von ${fallen.length}`, unter: `Mal ${pub ? 'seid ihr' : 'bist du'} nicht reingefallen`, zitat, bild: fbild,
      satz: `${erkl} ${pick(rnd, [`Wo andere reingetappt sind, ${G.seid} ${G.ihr} elegant drumherum.`, 'Keine Falle zu tief, kein Trick zu fies.'])}`,
      chip: 'Fallensicher', typ: { sg: 'Fuchs', pl: 'Füchse', zusatz: 'mit Fallen-Radar' }, score: Math.min(1, 0.4 + fallen.length * 0.12) });
  }

  // 📏 Schätzen: zu hoch oder zu niedrig (Mittel der Verhältnisse, logarithmisch) – ohne Jahreszahlen
  const sch = dran.filter(e => e.kind === 'estimate' && !e.year && e.est && e.est[k] > 0 && e.ziel > 0);
  if (sch.length >= 3) {
    const r = sch.map(e => Math.log(e.est[k] / e.ziel)), m = r.reduce((a, b) => a + b, 0) / r.length;
    if (Math.abs(m) >= Math.log(1.25)) {
      const i = r.reduce((b, x, j) => Math.abs(x) > Math.abs(r[b]) && Math.sign(x) === Math.sign(m) ? j : b, r.findIndex(x => Math.sign(x) === Math.sign(m)));
      const e = sch[i], zitat = `„${kurz(e.text, 70)}“ – ${zahl(e.est[k])} statt ${zahl(e.ziel)}${e.unit ? ' ' + e.unit : ''}.`;
      const bild = { art: 'skala', links: 'zu niedrig', rechts: 'zu hoch', punkte: r.map(x => Math.max(-1, Math.min(1, x / Math.log(4)))) };
      if (m > 0) add({ art: 'optimist', titel: 'Beim Schätzen', gross: `+${Math.round((Math.exp(m) - 1) * 100)} %`, unter: 'im Schnitt zu hoch geschätzt', zitat, bild,
        satz: pick(rnd, [`Bei ${G.dir} ist alles ein bisschen größer.`, pub ? 'Groß denken – das könnt ihr.' : 'Groß denken – das kannst du.']),
        chip: pub ? 'Optimisten' : 'Optimist', typ: { sg: 'Optimist', pl: 'Optimisten', zusatz: 'mit großen Zahlen' }, score: Math.min(1, Math.abs(m)) });
      else add({ art: 'tiefstapler', titel: 'Beim Schätzen', gross: `−${Math.round((1 - Math.exp(m)) * 100)} %`, unter: 'im Schnitt zu niedrig geschätzt', zitat, bild,
        satz: pick(rnd, ['Lieber tiefstapeln als angeben.', pub ? 'Die Welt ist größer, als ihr denkt – ein bisschen jedenfalls.' : 'Die Welt ist größer, als du denkst – ein bisschen jedenfalls.']),
        chip: 'Tiefstapler', typ: { sg: 'Tiefstapler', pl: 'Tiefstapler', zusatz: 'mit kleinen Zahlen' }, score: Math.min(1, Math.abs(m)) });
    }
  }

  // 🕰️ Zeitgefühl: Jahreszahlen im Schnitt zu früh oder zu spät
  const jahre = dran.filter(e => e.kind === 'estimate' && e.year && e.est && e.est[k] != null);
  if (jahre.length >= 3) {
    const d = jahre.map(e => e.est[k] - e.ziel), m = d.reduce((a, b) => a + b, 0) / d.length, j = Math.round(Math.abs(m));
    const bild = { art: 'skala', links: 'zu früh', rechts: 'zu spät', punkte: d.map(x => Math.max(-1, Math.min(1, x / 25))) };
    if (m <= -3) add({ art: 'frueh', titel: `${G.Euer} Zeitgefühl`, gross: `${j} Jahre`, unter: 'im Schnitt zu früh geschätzt', bild,
      satz: pick(rnd, [`Für ${G.euch} ist alles älter, als es ist.`, 'Die Vergangenheit ist näher, als man denkt.']),
      chip: 'Zu früh dran', typ: { sg: 'Nostalgiker', pl: 'Nostalgiker', zusatz: 'aus der Zeitmaschine' }, score: Math.min(1, Math.abs(m) / 12) });
    else if (m >= 3) add({ art: 'spaet', titel: `${G.Euer} Zeitgefühl`, gross: `${j} Jahre`, unter: 'im Schnitt zu spät geschätzt', bild,
      satz: pick(rnd, [`Für ${G.euch} ist alles jünger, als es ist.`, 'Die Zeit vergeht schneller, als man denkt.']),
      chip: 'Zu spät dran', typ: { sg: 'Spätzünder', pl: 'Spätzünder', zusatz: 'mit Zeitverschiebung' }, score: Math.min(1, Math.abs(m) / 12) });
  }

  // 🧭 Innerer Kompass: wohin die Pins im Schnitt verrutschen
  const pins = dran.filter(e => e.kind === 'pin' && e.pin && Array.isArray(e.pin[k]) && Array.isArray(e.target));
  if (pins.length >= 3) {
    const v = pins.map(e => { const [la, lo] = e.pin[k], [tla, tlo] = e.target; return [(lo - tlo) * 111.3 * Math.cos(tla * Math.PI / 180), (la - tla) * 111.3]; });
    const mx = v.reduce((a, b) => a + b[0], 0) / v.length, my = v.reduce((a, b) => a + b[1], 0) / v.length;
    const dist = Math.hypot(mx, my), schnitt = v.reduce((a, b) => a + Math.hypot(b[0], b[1]), 0) / v.length;
    if (dist >= 25 && dist / Math.max(1, schnitt) >= 0.35) {
      const R = [['Osten', 'östlich', 'Ost'], ['Nordosten', 'nordöstlich', 'Nordost'], ['Norden', 'nördlich', 'Nord'], ['Nordwesten', 'nordwestlich', 'Nordwest'],
        ['Westen', 'westlich', 'West'], ['Südwesten', 'südwestlich', 'Südwest'], ['Süden', 'südlich', 'Süd'], ['Südosten', 'südöstlich', 'Südost']];
      const r = R[(Math.round(Math.atan2(my, mx) / (Math.PI / 4)) + 8) % 8], km = dist >= 100 ? Math.round(dist / 10) * 10 : Math.round(dist);
      const sprueche = r[2].startsWith('Süd') ? ['Fernweh?', 'Urlaubsreif?'] : r[2].startsWith('Nord') ? ['Sehnsucht nach dem Meer?', 'Zu viel Fernweh nach Skandinavien?'] : ['Das Navi braucht ein Update.', 'Die Welt ist rund – fast.'];
      const s = Math.max(...v.map(p => Math.max(Math.abs(p[0]), Math.abs(p[1]))), 1);
      add({ art: 'kompass', titel: `${G.Euer} innerer Kompass`, gross: `${zahl(km)} km`, unter: `zu weit im ${r[0]}`,
        bild: { art: 'kompass', punkte: v.map(p => [p[0] / s, p[1] / s]), mittel: [mx / s, my / s] },
        satz: `Bei ${pins.length} Kartenfragen lagen ${G.eure} Pins im Schnitt ${r[1]} vom Ziel. ${pick(rnd, sprueche)}`,
        chip: `${zahl(km)} km zu weit ${r[1]}`, typ: { sg: 'Weltenbummler', pl: 'Weltenbummler', zusatz: `mit ${r[2]}kompass` },
        score: Math.min(1, dist / 150) * Math.min(1, dist / Math.max(1, schnitt) + 0.2) });
    }
  }

  // 📼 Jahrzehnt: aus welcher Zeit am meisten gewusst wird (Jahr aus der Frage, der Lösung oder der Schätzfrage)
  const dat = mine.filter(e => e.jahr);
  if (dat.length >= 6) {
    const g = {};
    for (const e of dat) { const d = dekade(e.jahr); (g[d] = g[d] || { d, n: 0, ok: 0 }).n++; if (e.ok[k]) g[d].ok++; }
    const gr = Object.values(g).filter(x => x.n >= 2).sort((a, b) => DEK_ORDNUNG(a.d) - DEK_ORDNUNG(b.d));
    const gesamt = quote(dat.filter(e => e.ok[k]).length, dat.length);
    const best = [...gr].sort((a, b) => quote(b.ok, b.n) - quote(a.ok, a.n) || b.n - a.n)[0];
    const schwach = [...gr].sort((a, b) => quote(a.ok, a.n) - quote(b.ok, b.n) || b.n - a.n)[0];
    if (gr.length >= 2 && best && quote(best.ok, best.n) >= 0.6 && quote(best.ok, best.n) >= gesamt + 0.12) {
      const neu = best.d !== 'früher' && DEK_ORDNUNG(best.d) >= 2010;
      add({ art: 'jahrzehnt', titel: `${G.Euer} Jahrzehnt`, vor: `Am meisten ${G.wusstet} ${G.ihr} über die`, gross: best.d === 'früher' ? 'Zeit vor 1960.' : `${best.d}.`,
        bild: { art: 'saeulen', spalten: gr.map(x => [x.d === 'früher' ? '< 60' : x.d.replace(/^(\d\d)(\d\d)er$/, '$2er'), `${x.ok}/${x.n}`, quote(x.ok, x.n), x === best]) },
        satz: `Fragen aus den ${dekDat(best.d)}: ${best.ok} von ${best.n} richtig.` + (schwach && schwach !== best && quote(schwach.ok, schwach.n) < quote(best.ok, best.n) ? ` Aus den ${dekDat(schwach.d)}: ${schwach.ok} von ${schwach.n}.` : ''),
        chip: best.d === 'früher' ? 'Alte Schule' : `Zu Hause in den ${dekDat(best.d)}`,
        typ: neu ? { sg: 'Trendscout', pl: 'Trendscouts', zusatz: `aus den ${dekDat(best.d)}` } : { sg: 'Retro-Fan', pl: 'Retro-Fans', zusatz: best.d === 'früher' ? 'der alten Schule' : `aus den ${dekDat(best.d)}` },
        score: Math.min(1, (quote(best.ok, best.n) - gesamt) * 2.5) });
    }
  }

  // 🕵️ „Wer oder was bin ich?“ als Steckbrief: der beste Moment (am frühesten richtig erkannt), der Hinweis, der gereicht hat,
  // die übrigen verdeckt, dazu alle Rätsel des Abends als Punktreihe und genau ein Rätsel-Typ (früh/spät × richtig/falsch).
  const wer = dran.filter(e => e.kind === 'wer' && e.hinweis && e.hinweis[k] != null && e.hints > 1);
  if (wer.length >= 2) {
    const rel = wer.reduce((a, e) => a + e.hinweis[k] / (e.hints - 1), 0) / wer.length;
    const ok = wer.filter(e => e.ok[k]).length, frueh = rel <= 0.4, gut = ok / wer.length >= 0.5;
    const name = e => e.loesung || 'das Rätsel';
    const richtig = wer.filter(e => e.ok[k]).sort((a, b) => a.hinweis[k] / a.hints - b.hinweis[k] / b.hints);
    const best = richtig[0] || [...wer].sort((a, b) => a.hinweis[k] - b.hinweis[k])[0];
    const h = best.hinweis[k];
    const T = frueh
      ? (gut ? { name: 'Hellseher', text: 'früh getippt – und meistens richtig', sg: 'Hellseher', pl: 'Hellseher', zusatz: 'mit Mut zur Lücke' }
        : { name: pub ? 'Schnellschützen' : 'Schnellschütze', text: 'früh getippt – und oft daneben', sg: 'Schnellschütze', pl: 'Schnellschützen', zusatz: 'mit lockerem Finger' })
      : (gut ? { name: pub ? 'Spürnasen' : 'Spürnase', text: 'abgewartet – und richtig gelegen', sg: 'Spürnase', pl: 'Spürnasen', zusatz: 'mit Engelsgeduld' }
        : { name: 'Holzweg-Wanderer', text: 'abgewartet – und trotzdem daneben', sg: 'Holzweg-Wanderer', pl: 'Holzweg-Wanderer', zusatz: 'mit Umwegen' });
    const unter = !best.ok[k] ? `hat ${G.euch} ausgetrickst` : h === 0 ? 'schon nach Hinweis 1 erkannt' : h === best.hints - 1 ? 'erst beim letzten Hinweis erkannt' : `nach Hinweis ${h + 1} erkannt`;
    add({ art: 'wer', titel: 'Wer oder was bin ich?', gross: kurz(name(best), 18), unter,
      bild: { art: 'steckbrief', nr: h + 1, von: best.hints, text: best.hintTexte ? best.hintTexte[h] || '' : '', ok: !!best.ok[k],
        liste: wer.slice(0, 4).map(e => [kurz(name(e), 22), e.hinweis[k] + 1, e.hints, !!e.ok[k]]), typ: { name: T.name, text: T.text } },
      satz: `${ok} von ${wer.length} Rätseln gelöst.`,
      chip: T.sg, typ: { sg: T.sg, pl: T.pl, zusatz: T.zusatz }, score: Math.min(0.9, 0.35 + (best.ok[k] && h === 0 ? 0.3 : 0) + Math.abs(rel - 0.5) * 0.5) });
  }

  // 🎲 Risiko-Bilanz: was Risikofragen und Top-Listen an Punkten gebracht oder gekostet haben (e.gain = Punkte der Frage).
  // Zwei Münzen (Risikofragen / Top-Listen), darüber die Summe, dazu genau ein Risiko-Typ aus Mut × Erfolg.
  const rf = mine.filter(e => e.risk && (e.answered[k] || (e.aus && e.aus[k])));
  const tl = mine.filter(e => e.kind === 'liste' && e.gebot && e.gebot[k] > 0);
  if (rf.length + tl.length >= 1) {
    const g = e => (e.gain && e.gain[k]) || 0;
    const gespielt = rf.filter(e => !(e.aus && e.aus[k])), aus = rf.filter(e => e.aus && e.aus[k]);
    const sumR = gespielt.reduce((a, e) => a + g(e), 0), sumT = tl.reduce((a, e) => a + g(e), 0), sum = sumR + sumT;
    // Mut: Risikofrage gespielt, Top-Liste mindestens so hoch geboten wie die Hälfte der anderen
    let mut = gespielt.length;
    for (const e of tl) { const alle = Object.values(e.gebot).filter(x => x > 0).sort((a, b) => a - b); if (e.gebot[k] >= alle[Math.floor((alle.length - 1) / 2)]) mut++; }
    const mutig = mut / (rf.length + tl.length) >= 0.5;
    // ausgesetzt, obwohl die meisten anderen richtig lagen → hätte sich gelohnt
    const verpasst = aus.filter(e => { const an = e.k.filter(x => x !== k && e.answered[x]); return an.length && an.filter(x => e.ok[x]).length / an.length >= 0.5; }).length;
    const T = mutig
      ? (sum >= 0 ? { name: 'Glücksritter', text: 'viel riskiert – und es hat sich gelohnt', sg: 'Glücksritter', pl: 'Glücksritter', zusatz: 'mit Pokerface', spruch: 'No risk, no fun.' }
        : { name: pub ? 'Hasardeure' : 'Hasardeur', text: 'viel riskiert – und es ging schief', sg: 'Hasardeur', pl: 'Hasardeure', zusatz: 'mit Hang zum Risiko', spruch: 'Mutig war’s. Teuer auch.' })
      : (verpasst ? { name: pub ? 'Angsthasen' : 'Angsthase', text: 'ausgesetzt – dabei hätte es sich gelohnt', sg: 'Angsthase', pl: 'Angsthasen', zusatz: 'auf Nummer sicher', spruch: 'Beim nächsten Mal einfach mal springen.' }
        : { name: pub ? 'Strategen' : 'Stratege', text: 'vorsichtig – und genau richtig', sg: 'Stratege', pl: 'Strategen', zusatz: 'mit Sicherheitsgurt', spruch: 'Rechtzeitig ausgestiegen – clever.' });
    const vz = n => (n > 0 ? '+' : n < 0 ? '−' : '') + zahl(Math.abs(n));
    // Vergleich: Anteil an den eigenen Punkten bzw. welcher Platz ohne Risiko
    let dazu = '';
    if (punkte && punkte[k] != null) {
      const ohne = punkte[k] - sum, pl = n => 1 + Object.entries(punkte).filter(([x, p]) => x !== k && p > n).length;
      if (pl(ohne) !== pl(punkte[k])) dazu = `ohne Risiko ${pub ? 'wärt ihr' : 'wärst du'} auf Platz ${pl(ohne)} gelandet`;
      else if (sum > 0 && punkte[k] > 0) dazu = `${Math.round(sum / punkte[k] * 100)} % ${G.eurer} Punkte`;
    }
    const runden = new Set(mine.map(e => e.runde || 1)).size;
    if (runden > 1 && /%/.test(dazu)) dazu += ` – in ${runden} Runden`;
    const muenzen = [];
    if (rf.length) muenzen.push({ titel: rf.length === 1 ? 'Risikofrage' : 'Risikofragen', wert: gespielt.length ? vz(sumR) : '0', plus: sumR > 0, minus: sumR < 0,
      unter: rf.length === 1 ? (gespielt.length ? 'gespielt' : 'ausgesetzt') : `${gespielt.length} von ${rf.length} gespielt` });
    if (tl.length) muenzen.push({ titel: tl.length === 1 ? 'Top-Liste' : 'Top-Listen', wert: vz(sumT), plus: sumT > 0, minus: sumT < 0,
      unter: tl.length === 1 ? `${tl[0].gebot[k]} geboten` : `${tl.filter(e => e.ok[k]).length} von ${tl.length} geschafft` });
    // größter Coup (bester Moment) oder teuerster Moment
    const alle = [...gespielt, ...tl], best = alle.reduce((b, e) => !b || g(e) > g(b) ? e : b, null), schlecht = alle.reduce((b, e) => !b || g(e) < g(b) ? e : b, null);
    let satz = T.spruch;
    if (best && g(best) > 0) satz = `Größter Coup: Bei „${kurz(best.text, 60)}“ ${G.habt} ${G.ihr} ${best.kind === 'liste' ? best.gebot[k] + ' geboten' : 'alles gesetzt'} und ${zahl(g(best))} ${g(best) === 1 ? 'Punkt' : 'Punkte'} geholt. ${T.spruch}`;
    else if (schlecht && g(schlecht) < 0) satz = `Teuerster Moment: „${kurz(schlecht.text, 60)}“ – ${zahl(-g(schlecht))} ${g(schlecht) === -1 ? 'Punkt' : 'Punkte'} weg. ${T.spruch}`;
    add({ art: 'risiko', titel: 'Hoch gepokert?', gross: vz(sum), unter: Math.abs(sum) === 1 ? 'Punkt durch Risiko' : 'Punkte durch Risiko', dazu,
      bild: { art: 'muenzen', muenzen, typ: { name: T.name, text: T.text } }, satz,
      chip: T.sg, typ: { sg: T.sg, pl: T.pl, zusatz: T.zusatz }, score: Math.min(0.9, 0.4 + 0.1 * Math.min(rf.length + tl.length, 4) + (sum ? 0.1 : 0)) });
  }

  // Ersatzkarten (immer möglich, aber unauffällig): Paradedisziplin, schnellste Antwort, längste Serie
  const gr = {};
  for (const e of mine) if (e.gruppe && e.kind !== 'liste') { const g = gr[e.gruppe] || (gr[e.gruppe] = { n: 0, ok: 0 }); g.n++; if (e.ok[k]) g.ok++; }
  const stark = Object.entries(gr).filter(([, g]) => g.n >= 3 && g.ok >= 2).sort((a, b) => quote(b[1].ok, b[1].n) - quote(a[1].ok, a[1].n) || b[1].n - a[1].n)[0];
  const grListe = Object.entries(gr).filter(([, g]) => g.n >= 2).sort((a, b) => quote(b[1].ok, b[1].n) - quote(a[1].ok, a[1].n) || b[1].n - a[1].n).slice(0, 4);
  const sn = stark && spitzname(stark[0]);
  if (stark && Object.keys(gr).length >= 2) add({ art: 'stark', titel: 'Paradedisziplin', gross: stark[0], unter: `${pub ? sn[1] : sn[0]} des Abends`,
    bild: { art: 'balken', zeilen: grListe.map(([n, g]) => [n, `${g.ok} von ${g.n}`, quote(g.ok, g.n)]) },
    satz: pick(rnd, [`Hier macht ${G.dir} so schnell keiner was vor.`, `Wenn ${stark[0]} kommt, ${G.seid} ${G.ihr} da.`]),
    chip: `Stark in ${stark[0]}`, typ: { sg: sn[0], pl: sn[1], zusatz: `mit Herz für ${stark[0]}` }, score: 0.12 + quote(stark[1].ok, stark[1].n) * 0.2 });
  const fix = timed.filter(e => e.ok[k]).sort((a, b) => a.ms[k] - b.ms[k])[0];
  if (fix) add({ art: 'tempo', titel: 'Blitzmerker', gross: `${nf(fix.ms[k] / 1000)} s`, unter: 'die schnellste richtige Antwort',
    bild: { art: 'uhr', anteil: Math.min(1, fix.ms[k] / fix.zeit), gesamt: Math.round(fix.zeit / 1000) }, zitat: `„${kurz(fix.text, 80)}“`,
    satz: pick(rnd, ['Kaum gelesen, schon getippt.', 'Schneller als der Fernseher.']), chip: 'Schnell wie der Blitz',
    typ: { sg: 'Blitzmerker', pl: 'Blitzmerker', zusatz: 'mit Turbo' }, score: fix.ms[k] < 3000 ? 0.3 : 0.12 });
  let serie = 0, lauf = 0, ende = -1;
  mine.forEach((e, j) => { if (e.ok[k]) { if (++lauf > serie) { serie = lauf; ende = j; } } else lauf = 0; });
  if (serie >= 4) add({ art: 'serie', titel: 'Im Flow', gross: `${serie} am Stück`, unter: 'richtige Antworten hintereinander',
    bild: { art: 'kette', perlen: mine.map(e => !!e.ok[k]), von: ende - serie + 1, bis: ende },
    satz: pick(rnd, ['Ein Lauf wie im Bilderbuch.', 'Da lief es einfach.']), chip: `${serie} am Stück`,
    typ: { sg: 'Dauerläufer', pl: 'Dauerläufer', zusatz: 'im Flow' }, score: Math.min(0.5, 0.1 + serie * 0.04) });

  return out;
}

// Zufall (für Tests mit festem Startwert)
function zufall(seed) {
  if (seed == null) return Math.random;
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// abend: siehe oben. gesehen: { key: [arten vom letzten Mal] } – die kommen seltener dran.
// Ergebnis: { pub, runden, fragen, spieler: { key: { name, avatar, punkte, runden, platz, von, typ, karten } }, tv: [...], gewaehlt: { key: [arten] } }
function berechnen(abend, { gesehen = {}, seed = null, mitte = 5 } = {}) {
  if (!abend || !abend.log || !abend.log.length) return null;
  const rnd = zufall(seed), pub = !!abend.pub, G = sprache(pub), L = abend.log;
  const keys = Object.keys(abend.spieler || {}).filter(k => L.some(e => e.k.includes(k)));
  if (!keys.length) return null;
  const rang = [...keys].sort((a, b) => abend.spieler[b].punkte - abend.spieler[a].punkte);
  const platz = k => 1 + rang.filter(o => abend.spieler[o].punkte > abend.spieler[k].punkte).length;
  const spieler = {}, gewaehlt = {};

  for (const k of keys) {
    const s = abend.spieler[k], mine = L.filter(e => e.k.includes(k)), ok = mine.filter(e => e.ok[k]).length;
    const kand = kandidaten(k, L, pub, rnd, Object.fromEntries(keys.map(x => [x, abend.spieler[x].punkte])));
    const alt = new Set(gesehen[k] || []);
    // ziehen: Gewicht = Auffälligkeit × Zufall, was letztes Mal kam, seltener
    const pool = kand.map(c => ({ c, w: (0.08 + c.score) * (alt.has(c.art) ? 0.35 : 1) * (0.65 + 0.7 * rnd()) }));
    const gezogen = [];
    while (gezogen.length < mitte && pool.length) {
      const sum = pool.reduce((a, x) => a + x.w, 0);
      let r = rnd() * sum, i = 0;
      while (i < pool.length - 1 && (r -= pool[i].w) > 0) i++;
      gezogen.push(pool.splice(i, 1)[0].c);
    }
    // Reihenfolge: die auffälligste Karte zuletzt (vor dem Typ) – Spannung bis zum Schluss
    gezogen.sort((a, b) => a.score - b.score);

    // Quiz-Typ: Hauptwort von der auffälligsten Karte, Zusatz von der zweiten
    const nachScore = [...gezogen].filter(c => c.typ).sort((a, b) => b.score - a.score);
    const haupt = nachScore[0], neben = nachScore.find(c => c !== haupt && c.typ.zusatz && c.typ.sg !== (haupt && haupt.typ.sg));
    const nomen = haupt ? (pub ? haupt.typ.pl : haupt.typ.sg) : 'Allrounder', zusatz = neben ? neben.typ.zusatz : 'mit Quiz-Fieber';
    const titel = (pub ? 'Die ' : '') + nomen + ' ' + zusatz;
    // Chips: die stärksten Karten – aber nicht, was schon im Titel steht („Glücksritter“ unter „Glücksritter aus den 2010ern“)
    const imTitel = c => c.chip && (titel.toLowerCase().includes(c.chip.toLowerCase()) || c === haupt && c.chip === c.typ.sg);
    const chips = nachScore.filter(c => c.chip && !imTitel(c)).slice(0, 3).map(c => c.chip);

    const zahlen = { art: 'zahlen', titel: `${G.Euer} Abend in Zahlen`, gross: `${ok}`, unter: `von ${mine.length} Fragen richtig`,
      bild: { art: 'sticker', sticker: [[`${ok}`, `von ${mine.length} Fragen richtig`], [zahl(s.punkte), 'Punkte'], [`${platz(k)}.`, `Platz von ${keys.length}`], [Math.round(quote(ok, mine.length) * 100) + ' %', 'richtig']] },
      satz: quote(ok, mine.length) >= 0.7 ? pick(rnd, ['Respekt – da steckt einiges an Wissen drin.', 'Viel richtig, wenig Zufall.'])
        : quote(ok, mine.length) >= 0.45 ? pick(rnd, ['Solide! Mehr richtig als falsch – fast.', 'Ordentlich was gewusst.']) : pick(rnd, ['Dabei sein ist alles – und Spaß hat es trotzdem gemacht.', 'Nicht alles gewusst, aber alles gegeben.']) };
    const typKarte = { art: 'typ', titel: `${G.Euer} Quiz-Typ`, gross: titel, chips, name: s.name, avatar: s.avatar, platz: platz(k), von: keys.length, punkte: s.punkte, runden: s.runden, quote: Math.round(quote(ok, mine.length) * 100) };
    const [dg, du] = pick(rnd, dankeTexte(pub));
    const danke = { art: 'danke', gross: dg, unter: du, kacheln: pick(rnd, DANKE_KACHELN) };
    // Startkarte: wer, wie viele Runden und Fragen – „verpackt“ wie ein Geschenk
    const fr = mine.length;
    const start = { art: 'start', name: s.name, avatar: s.avatar, gross: `${s.name}, das war ${G.euer} Quizabend.`,
      unter: `${s.runden} ${s.runden === 1 ? 'Runde' : 'Runden'}. ${fr} ${fr === 1 ? 'Frage' : 'Fragen'}. Ein Abend.` };
    spieler[k] = { name: s.name, avatar: s.avatar, punkte: s.punkte, runden: s.runden, platz: platz(k), von: keys.length, typ: titel, karten: [start, zahlen, ...gezogen, danke, typKarte] };
    gewaehlt[k] = gezogen.map(c => c.art);
  }
  const tv = rang.map(k => ({ name: spieler[k].name, avatar: spieler[k].avatar, punkte: spieler[k].punkte, platz: spieler[k].platz, typ: spieler[k].typ, runden: spieler[k].runden }));
  return { pub, runden: abend.runden || 1, fragen: L.length, spieler, tv, gewaehlt };
}

// 🧪 Vorschau: ein ausgedachter Abend (2 Runden) für die angegebenen Spieler, plus ein paar erfundene Teams –
// damit man das Wrapped am Pi ausprobieren kann, ohne einen ganzen Abend zu spielen.
const DEMO_TEAMS = [['Quizzly Bears', '🐻'], ['Die Excel-lenten', '🦉'], ['Team Montagmorgen', '🦊'], ['Ctrl + Alt + Sieg', '🤖']];
function demo(namen, { pub = false, seed = null } = {}) {
  const rnd = zufall(seed), leute = namen.map(n => ({ name: n.name, avatar: n.avatar }));
  for (const [name, avatar] of DEMO_TEAMS) if (leute.length < 4 && !leute.some(l => l.name.toLowerCase() === name.toLowerCase())) leute.push({ name, avatar });
  const key = l => l.name.trim().toLowerCase();
  // jedem ein Profil – damit die Karten unterschiedlich ausfallen
  const prof = leute.map(() => ({ wissen: 0.45 + rnd() * 0.35, bauch: rnd() < 0.5, spaet: rnd() < 0.35, schaetz: (rnd() - 0.5) * 1.6, jahr: Math.round((rnd() - 0.5) * 24),
    pin: [(rnd() - 0.5) * 3, (rnd() - 0.5) * 3], dek: [1970, 1980, 1990, 2000, 2010][Math.floor(rnd() * 5)], mut: rnd(), geduld: rnd() }));
  const GRUPPEN = ['Geografie', 'Geschichte', 'Musik', 'Film & Serien', 'Sport', 'Wissenschaft & Natur'];
  const spieler = {}, log = [];
  leute.forEach(l => { spieler[key(l)] = { name: l.name, avatar: l.avatar, punkte: 0, runden: 2 }; });
  for (let runde = 1; runde <= 2; runde++) for (let i = 0; i < 24; i++) {
    const art = i % 12 === 5 ? 'estimate' : i % 12 === 8 ? 'pin' : i === 10 ? 'wer' : i === 22 ? 'liste' : 'choice';
    const ks = leute.map(key), zeit = 20000, risk = i === 15;
    const e = { runde, block: Math.floor(i / 8), kind: art, text: `Testfrage ${i + 1} (Runde ${runde})`, loesung: null, gruppe: GRUPPEN[i % GRUPPEN.length],
      k: ks, ok: {}, answered: {}, ms: {}, wahl: {}, zeit, risk };
    if (art === 'choice') {
      e.answers = ['Antwort A', 'Antwort B', 'Antwort C', 'Antwort D']; e.correct = Math.floor(rnd() * 4);
      if (rnd() < 0.45) e.jahr = 1965 + Math.floor(rnd() * 60);
      const falle = (e.correct + 1 + Math.floor(rnd() * 3)) % 4;
      leute.forEach((l, j) => {
        const p = prof[j], k = ks[j];
        const schnell = rnd() < (p.spaet ? 0.25 : 0.55), ms = schnell ? zeit * (0.08 + rnd() * 0.25) : zeit * (p.spaet ? 0.82 + rnd() * 0.16 : 0.62 + rnd() * 0.3);
        let w = p.wissen + (p.bauch ? (schnell ? 0.2 : -0.2) : (schnell ? -0.2 : 0.2));
        if (e.jahr) w += Math.floor(e.jahr / 10) * 10 === p.dek ? 0.3 : -0.1;
        if (risk && p.mut < 0.3) { e.aus = e.aus || {}; e.aus[k] = true; return; }
        const ok = rnd() < Math.max(0.05, Math.min(0.95, w));
        e.answered[k] = true; e.ms[k] = Math.round(ms); e.wahl[k] = ok ? e.correct : rnd() < 0.6 ? falle : (e.correct + 1 + Math.floor(rnd() * 3)) % 4; e.ok[k] = e.wahl[k] === e.correct;
      });
    } else if (art === 'estimate') {
      const jahr = i % 2 === 1; e.year = jahr; e.ziel = jahr ? 1950 + Math.floor(rnd() * 70) : Math.round(100 + rnd() * 9000); e.unit = jahr ? '' : 'm'; e.est = {};
      if (jahr) e.jahr = e.ziel;
      leute.forEach((l, j) => {
        const p = prof[j], k = ks[j], v = jahr ? Math.round(e.ziel + p.jahr + (rnd() - 0.5) * 10) : Math.round(e.ziel * Math.exp(p.schaetz + (rnd() - 0.5) * 0.6));
        e.est[k] = v; e.answered[k] = true; e.ms[k] = Math.round(zeit * (0.3 + rnd() * 0.6)); e.ok[k] = false;
      });
      const best = Math.min(...ks.map(k => Math.abs(e.est[k] - e.ziel))); ks.forEach(k => { e.ok[k] = Math.abs(e.est[k] - e.ziel) === best; });
    } else if (art === 'pin') {
      e.target = [45 + rnd() * 12, 2 + rnd() * 20]; e.pin = {};
      leute.forEach((l, j) => {
        const p = prof[j], k = ks[j], pos = [e.target[0] + p.pin[1] + (rnd() - 0.5) * 1.2, e.target[1] + p.pin[0] + (rnd() - 0.5) * 1.8];
        e.pin[k] = pos; e.answered[k] = true; e.ms[k] = Math.round(zeit * (0.3 + rnd() * 0.6)); e.ok[k] = Math.hypot(pos[0] - e.target[0], pos[1] - e.target[1]) < 0.8;
      });
    } else if (art === 'wer') {
      e.hints = 5; e.hinweis = {}; e.loesung = runde === 1 ? 'Albert Einstein' : 'Venedig';
      e.hintTexte = runde === 1 ? ['Ich habe in einem Patentamt gearbeitet – und nebenbei die Zeit verbogen.', 'Mein Gehirn wurde nach meinem Tod gestohlen.', 'Den Nobelpreis bekam ich nicht für mein berühmtestes Werk.', 'Ich spielte gern Geige.', 'E = mc²']
        : ['Ich habe mehr Brücken als Straßen.', 'Ich versinke jedes Jahr ein paar Millimeter.', 'Bei mir fährt man Gondel statt Bus.', 'Mein Karneval ist weltberühmt.', 'Ich liege in Italien.'];
      leute.forEach((l, j) => { const p = prof[j], k = ks[j]; e.hinweis[k] = Math.min(4, Math.floor(p.geduld * 5)); e.answered[k] = true; e.ok[k] = rnd() < 0.4 + p.geduld * 0.5; });
    } else {
      e.gebot = {};
      leute.forEach((l, j) => { const p = prof[j], k = ks[j]; e.gebot[k] = 3 + Math.round(p.mut * 15); e.answered[k] = true; e.ok[k] = rnd() < 0.5; });
    }
    e.gain = {};
    ks.forEach(k => {
      if (e.ok[k]) { const p = e.gebot ? e.gebot[k] * 100 : 400 + Math.round(rnd() * 500); e.gain[k] = p; spieler[k].punkte += p; }
      else if (risk && e.answered[k]) { const p = 500 + Math.round(rnd() * 5) * 100; e.gain[k] = -p; spieler[k].punkte -= p; }
    });
    log.push(e);
  }
  return { pub, runden: 2, start: Date.now() - 3 * 3600e3, letzte: Date.now(), spieler, log, demo: true };
}

module.exports = { dankeTexte, SPITZNAMEN, spitzname, berechnen, kandidaten, demo, dekade, zufall };
