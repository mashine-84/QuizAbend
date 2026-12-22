// Spotify-Steuerung bei Störungen (Fake-Spotify): Abspielen wird nachgeholt, Lautstärke kommt zurück, abgerissene Antwort blockiert
// nichts, eine Musikfrage hört beim Anhalten/Überspringen auf, nur eine Token-Erneuerung zugleich. Dazu die Git-Sperre nach
// gezogenem Stecker. Aufruf: node code-pruefung/spotify.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { execFileSync } = require('child_process');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'quizabend-spotify-'));
for (const f of ['spotify.js', 'fragenrepo.js', 'ablage.js']) fs.copyFileSync(path.join(__dirname, '..', f), path.join(TMP, f));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fehler = 0; const ok = (c, t) => { console.log((c ? '  ✓ ' : '  ✗ ') + t); if (!c) fehler++; };

const S = { laeuft: true, vol: 60, song: 'spotify:track:BG', refresh: 'r0', nr: 0, stoer: null };
const srv = http.createServer((q, r) => {
  let b = ''; q.on('data', c => { b += c; }); q.on('end', async () => {
    const u = new URL(q.url, 'http://x'), p = u.pathname, was = q.method + ' ' + p;
    const aus = (c, o) => { r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(o ? JSON.stringify(o) : ''); };
    const st = S.stoer && S.stoer(was, u);
    if (st === 'abriss') { r.writeHead(200, { 'Content-Length': 500 }); r.write('{"a":'); return setTimeout(() => q.socket.destroy(), 30); }
    if (st) return aus(st, {});
    if (p === '/api/token') { const alt = new URLSearchParams(b).get('refresh_token'); await sleep(100); if (alt !== S.refresh) return aus(400, {}); S.refresh = 'r' + ++S.nr; return aus(200, { access_token: 'a' + S.nr, expires_in: 3600, refresh_token: S.refresh }); }
    if (p === '/me/player/devices') return aus(200, { devices: [{ id: 'y', name: 'Yamaha', supports_volume: true }] });
    if (was === 'GET /me/player') return aus(200, { is_playing: S.laeuft, item: { uri: S.song }, context: { uri: 'spotify:playlist:PL' }, progress_ms: 1, device: { id: 'y', name: 'Yamaha', supports_volume: true, volume_percent: S.vol } });
    if (p === '/me/player/volume') S.vol = Number(u.searchParams.get('volume_percent'));
    if (p === '/me/player/pause') S.laeuft = false;
    if (p === '/me/player/play') { const j = b ? JSON.parse(b) : {}; if (j.uris) S.song = j.uris[0]; else if (j.context_uri) S.song = 'spotify:track:BG'; S.laeuft = true; }
    aus(204);
  });
});
const ruhe = async (bed, ms = 8000) => { for (const e = Date.now() + ms; Date.now() < e;) { if (bed()) return true; await sleep(50); } return false; };

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  process.env.SPOTIFY_ACCOUNTS = process.env.SPOTIFY_API = 'http://127.0.0.1:' + srv.address().port;
  fs.writeFileSync(path.join(TMP, 'spotify.json'), JSON.stringify({ clientId: 'c'.repeat(32), refresh: 'r0', access: 'a0', expires: Date.now() + 3e6, device: { id: 'y', name: 'Yamaha' }, playlist: 'spotify:playlist:PL', enabled: true, qVolume: 90 }));
  const sp = require(path.join(TMP, 'spotify.js')); sp.start({ hotspot: () => false });

  let n = 0; S.laeuft = false; S.stoer = w => w === 'PUT /me/player/play' && ++n <= 1 ? 502 : null;   // Gerät am Anfang noch nicht bereit
  sp.onPhase('opening'); await sleep(700); sp.onPhase('question'); await sleep(900); ok(!S.laeuft, 'Abspielen scheitert beim Spielstart');
  sp.onPhase('votes'); ok(await ruhe(() => S.laeuft), 'nächste Phase holt es nach');

  let vor = S.vol, lautAuf = 0; S.stoer = (w, u) => w === 'PUT /me/player/volume' && u.searchParams.get('volume_percent') === String(vor) && ++lautAuf <= 2 ? 502 : null;
  sp.onPhase('block'); await ruhe(() => !S.laeuft); await sleep(1200); ok(S.vol === 0, 'Zurückstellen der Lautstärke scheitert nach dem Ausblenden');
  sp.onPhase('question'); await ruhe(() => S.laeuft); ok(S.vol === vor, `beim Weiterspielen ist sie wieder da (${S.vol})`);

  S.stoer = null; sp.onPhase('intro', { sound: true }); await ruhe(() => !S.laeuft); await sleep(500);
  let gewollt = true; const job = sp.snippet('spotify:track:FRAGE', { start: 0, dauer: 20 }, () => gewollt);
  await ruhe(() => S.laeuft && S.song === 'spotify:track:FRAGE'); const laut = S.vol; await sleep(500);
  gewollt = false; const t = Date.now(); await ruhe(() => !S.laeuft); await job;
  ok(Date.now() - t < 1500 && laut === 90 && S.vol === vor, 'Musikfrage angehalten: Song stoppt gleich, Lautstärke wieder wie vorher');
  S.stoer = w => w === 'PUT /me/player/play' ? 502 : null; await sp.snippet('spotify:track:X', { dauer: 1 }); ok(S.vol === vor, 'Musikfrage gescheitert: Lautstärke wie vorher');

  let einmal = true; S.stoer = w => w === 'PUT /me/player/play' && einmal ? (einmal = false, 'abriss') : null;
  sp.onPhase('question'); await sleep(900); sp.onPhase('votes'); ok(await ruhe(() => S.laeuft), 'Antwort reißt mittendrin ab: Steuerung läuft weiter');

  S.stoer = null; const f = path.join(TMP, 'spotify2'); fs.mkdirSync(f); for (const x of ['spotify.js', 'ablage.js']) fs.copyFileSync(path.join(TMP, x), path.join(f, x));
  fs.writeFileSync(path.join(f, 'spotify.json'), JSON.stringify({ clientId: 'c'.repeat(32), refresh: S.refresh, access: 'alt', expires: 1, device: { id: 'y', name: 'Yamaha' }, enabled: true }));
  const sp2 = require(path.join(f, 'spotify.js')); await Promise.all([sp2.devices(), sp2.devices(), sp2.devices()]); ok(sp2.status().connected && S.nr === 1, 'Schlüssel abgelaufen, drei Anfragen zugleich: nur eine Erneuerung');

  const repo = path.join(TMP, 'repo'); execFileSync('git', ['init', '-q', repo]); const { sperreLoesen } = require(path.join(TMP, 'fragenrepo.js'));
  const lock = path.join(repo, '.git', 'index.lock');
  fs.writeFileSync(lock, ''); sperreLoesen(repo); ok(fs.existsSync(lock), 'frische Git-Sperre bleibt (gehört einem laufenden Update)');
  fs.utimesSync(lock, new Date(Date.now() - 3600e3), new Date(Date.now() - 3600e3)); sperreLoesen(repo); ok(!fs.existsSync(lock), 'Git-Sperre von vor dem Neustart wird gelöst');

  srv.closeAllConnections(); srv.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlles in Ordnung.'); process.exit(fehler ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
