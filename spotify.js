// Spotify Connect: Musik läuft auf einem Spotify-Gerät im Heimnetz (z. B. Yamaha-Receiver), das Quiz steuert nur
// „Pause“ und „Weiter“ über die offizielle Spotify-Schnittstelle (Web API). Der Pi spielt selbst keine Spotify-Musik ab.
//   - Läuft während des Spiels; pausiert, wenn das Quiz eigene Musik hat (Opener, Intro, Blockseite, Blockpause, Siegerehrung)
//     und bei Musik-/Filmfragen (ab der Ankündigung, solange Ton/Video läuft) – danach geht es weiter.
//   - Vor dem Pausieren wird ausgeblendet (1,5 s), wenn das Gerät Lautstärke über Spotify erlaubt.
//   - Braucht Spotify Premium, eine eigene (kostenlose) Spotify-App des Besitzers und die sichere Adresse (https):
//     Spotify leitet nach dem Anmelden nur an https-Adressen zurück.
//   - Im eigenen WLAN des Pi (kein Internet) ist Spotify abgeschaltet.
// Zugangsdaten in spotify.json (nicht in Git). Anmeldung per „Authorization Code mit PKCE“ – kein geheimer Schlüssel nötig.
'use strict';
const https = require('https'), http = require('http'), path = require('path'), crypto = require('crypto');
const ablage = require('./ablage');

const FILE = path.join(__dirname, 'spotify.json');
const ACCOUNTS = process.env.SPOTIFY_ACCOUNTS || 'https://accounts.spotify.com';
const API = process.env.SPOTIFY_API || 'https://api.spotify.com/v1';
const SCOPES = 'user-read-playback-state user-modify-playback-state';
const LOG_MAX = 60;

let cfg = load();
let env = { hotspot: () => false };
let pending = null;          // laufende Anmeldung: { state, verifier, redirect, at }
let want = null;             // was das Spiel gerade möchte: 'play' | 'pause' | null (nicht eingreifen)
let current = null;          // was wir zuletzt geschickt haben
let pausedByUs = false;      // nur fortsetzen, was wir selbst angehalten haben (oder zu Spielbeginn starten)
let bgSaved = null;          // Hintergrundmusik vor einer Spotify-Musikfrage: { context, item, pos }
let snippetPlayed = false;   // seit der letzten Hintergrundmusik lief ein Fragen-Ausschnitt (nicht einfach „weiter“ spielen)
let queue = Promise.resolve();
const logLines = [];

function load() { return ablage.laden(FILE) || {}; }
function save() { try { ablage.schreiben(FILE, JSON.stringify(cfg, null, 2), { sicherung: false, sofort: false, mode: 0o600 }); } catch (e) { log('Konnte spotify.json nicht speichern: ' + e.message); } }
function log(line) {
  const t = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  logLines.push(`${t}  ${line}`); if (logLines.length > LOG_MAX) logLines.shift();
  console.log('  Spotify:', line);
}

// ---------- HTTP ----------
function request(method, url, { form, json, token, timeout = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url), mod = u.protocol === 'https:' ? https : http;
    const body = form ? new URLSearchParams(form).toString() : json ? JSON.stringify(json) : null;
    const headers = { ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : json ? { 'Content-Type': 'application/json' } : {}),
      'Content-Length': body ? Buffer.byteLength(body) : 0 };
    const req = mod.request(u, { method, headers, timeout }, res => {
      let buf = ''; res.on('data', c => { buf += c; });
      res.on('aborted', () => reject(new Error('Verbindung abgerissen')));   // sonst wartet die Warteschlange für immer
      res.on('end', () => { let data = null; try { data = buf ? JSON.parse(buf) : null; } catch (_) {} resolve({ status: res.statusCode, data, retry: Number(res.headers['retry-after']) || 0 }); });
    });
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

// ---------- Anmeldung (PKCE) ----------
const b64url = buf => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function setClientId(id) {
  id = String(id || '').trim();
  if (!/^[0-9a-f]{32}$/i.test(id)) return { ok: false, text: 'Die Client ID sieht nicht richtig aus – 32 Zeichen aus 0–9 und a–f, steht im Spotify-Dashboard bei deiner App.' };
  if (id !== cfg.clientId) cfg = { clientId: id, enabled: cfg.enabled !== false };
  save();
  return { ok: true };
}
// Adresse für „Mit Spotify verbinden“ (redirect = https://<sichere Adresse>/spotify/callback)
function loginUrl(redirect) {
  if (!cfg.clientId) return null;
  const verifier = b64url(crypto.randomBytes(48));
  pending = { state: b64url(crypto.randomBytes(16)), verifier, redirect, at: Date.now() };
  const q = new URLSearchParams({ client_id: cfg.clientId, response_type: 'code', redirect_uri: redirect, scope: SCOPES, state: pending.state,
    code_challenge_method: 'S256', code_challenge: b64url(crypto.createHash('sha256').update(verifier).digest()) });
  return `${ACCOUNTS}/authorize?${q}`;
}
async function callback(params) {
  if (params.error) return { ok: false, text: params.error === 'access_denied' ? 'Anmeldung abgebrochen.' : 'Spotify meldet: ' + params.error };
  if (!pending || params.state !== pending.state || Date.now() - pending.at > 15 * 60000) return { ok: false, text: 'Die Anmeldung ist abgelaufen – in den Einstellungen bitte erneut „Mit Spotify verbinden“ tippen.' };
  const p = pending; pending = null;
  try {
    const r = await request('POST', `${ACCOUNTS}/api/token`, { form: { grant_type: 'authorization_code', code: params.code, redirect_uri: p.redirect, client_id: cfg.clientId, code_verifier: p.verifier } });
    if (r.status !== 200 || !r.data || !r.data.access_token) return { ok: false, text: 'Spotify hat die Anmeldung nicht bestätigt' + (r.data && r.data.error_description ? ': ' + r.data.error_description : '.') };
    cfg.refresh = r.data.refresh_token; cfg.access = r.data.access_token; cfg.expires = Date.now() + (r.data.expires_in - 60) * 1000;
    const me = await api('GET', '/me');
    cfg.user = me.data && (me.data.display_name || me.data.id) || null;
    cfg.product = me.data && me.data.product || null;
    save();
    log(`Verbunden als ${cfg.user || 'unbekannt'}${cfg.product && cfg.product !== 'premium' ? ' (kein Premium – Steuerung nicht möglich)' : ''}`);
    return { ok: true, user: cfg.user };
  } catch (e) { return { ok: false, text: 'Spotify nicht erreichbar: ' + e.message }; }
}

// Nur eine Erneuerung zur selben Zeit: Der alte Schlüssel gilt danach nicht mehr, eine zweite würde uns abmelden
let erneuern = null;
function token() {
  if (cfg.access && Date.now() < cfg.expires) return Promise.resolve(cfg.access);
  if (!cfg.refresh) return Promise.resolve(null);
  if (!erneuern) erneuern = tokenHolen().finally(() => { erneuern = null; });
  return erneuern;
}
async function tokenHolen() {
  const r = await request('POST', `${ACCOUNTS}/api/token`, { form: { grant_type: 'refresh_token', refresh_token: cfg.refresh, client_id: cfg.clientId } });
  if (r.status !== 200 || !r.data || !r.data.access_token) {
    if (r.status === 400) { log('Anmeldung abgelaufen – bitte in den Einstellungen neu verbinden.'); cfg.refresh = null; cfg.access = null; save(); }
    return null;
  }
  cfg.access = r.data.access_token; cfg.expires = Date.now() + (r.data.expires_in - 60) * 1000;
  if (r.data.refresh_token) cfg.refresh = r.data.refresh_token;   // bei PKCE gibt es jedes Mal einen neuen
  save();
  return cfg.access;
}
async function api(method, p, json) {
  const t = await token();
  if (!t) return { status: 401, data: null };
  let r = await request(method, API + p, { token: t, json });
  if (r.status === 429 && r.retry && r.retry < 5) { await new Promise(res => setTimeout(res, r.retry * 1000)); r = await request(method, API + p, { token: t, json }); }
  return r;
}
const errText = r => {
  const reason = r.data && r.data.error && (r.data.error.reason || r.data.error.message);
  if (r.status === 401) return 'Nicht angemeldet.';
  if (r.status === 403) return reason === 'PREMIUM_REQUIRED' ? 'Dafür braucht es Spotify Premium.' : 'Spotify erlaubt das nicht' + (reason ? ` (${reason})` : '') + '.';
  if (r.status === 404) return 'Gerät nicht erreichbar – ist es an und im Netz?' + (reason ? ` (Spotify: ${reason})` : '');
  return `Spotify-Fehler ${r.status}${reason ? ' (' + reason + ')' : ''}`;
};

// ---------- Geräte, Wiedergabe ----------
async function devices() {
  const r = await api('GET', '/me/player/devices');
  if (r.status !== 200) return { ok: false, text: errText(r) };
  return { ok: true, devices: (r.data.devices || []).map(d => ({ id: d.id, name: d.name, type: d.type, active: d.is_active, volume: d.supports_volume })) };
}
function selectDevice(id, name) { cfg.device = { id: String(id || ''), name: String(name || '') }; save(); log(`Gerät: ${cfg.device.name}`); return { ok: true }; }
// Spotify-Link zu einem Song → spotify:track:ID (oder null)
function trackUri(link) {
  const m = String(link || '').trim().match(/(?:open\.spotify\.com\/(?:intl-\w+\/)?track\/|spotify:track:)([A-Za-z0-9]{22})/);
  return m ? `spotify:track:${m[1]}` : null;
}
function setPlaylist(link) {
  link = String(link || '').trim();
  if (!link) { cfg.playlist = null; save(); return { ok: true }; }
  const m = link.match(/(?:open\.spotify\.com\/(?:intl-\w+\/)?|spotify:)(playlist|album)[/:]([A-Za-z0-9]+)/);
  if (!m) return { ok: false, text: 'Bitte einen Spotify-Link zu einer Playlist oder einem Album einfügen (Teilen › Link kopieren).' };
  cfg.playlist = `spotify:${m[1]}:${m[2]}`; save();
  return { ok: true };
}
function enable(on) { cfg.enabled = !!on; save(); if (!on) want = null; return { ok: true }; }

// Gerät finden (die ID kann sich ändern, wenn der Receiver neu startet – dann über den Namen)
async function deviceId() {
  if (!cfg.device) return null;
  const d = await devices();
  if (!d.ok) return cfg.device.id || null;
  const hit = d.devices.find(x => x.id === cfg.device.id) || d.devices.find(x => x.name === cfg.device.name);
  if (hit && hit.id !== cfg.device.id) { cfg.device.id = hit.id; save(); }
  return hit ? hit.id : null;
}
// Abspielen auf dem Gerät. Manche Geräte (z. B. Alexa/Echo, oder Receiver nach längerer Pause) lehnen „play“ ab,
// solange sie nicht die aktive Spotify-Wiedergabe sind (404 „Device not found“). Dann erst die Wiedergabe auf das
// Gerät übertragen („wecken“) und es nochmal versuchen.
const OK = r => [200, 202, 204].includes(r.status);
async function playOn(id, body) {
  const q = `?device_id=${encodeURIComponent(id)}`;
  let r = await api('PUT', '/me/player/play' + q, body);
  for (let k = 0; k < 2 && r.status === 404; k++) {
    if (k === 0) log('Gerät antwortet nicht – übertrage die Wiedergabe darauf …');
    await api('PUT', '/me/player', { device_ids: [id], play: false });
    await new Promise(res => setTimeout(res, 1500 + k * 1500));
    r = await api('PUT', '/me/player/play' + q, body);
  }
  return r;
}
// Verstellte Lautstärke (Ausblenden, Musikfrage), die noch nicht bestätigt zurückgestellt ist: { vol, dq }
let volOffen = null;
async function volZurueck() {
  for (let k = 0; volOffen && k < 2; k++) {
    if (k) await new Promise(res => setTimeout(res, 500));
    if (OK(await api('PUT', `/me/player/volume?volume_percent=${volOffen.vol}${volOffen.dq}`).catch(() => ({ status: 0 })))) volOffen = null;
  }
}
async function play(opts = {}) {
  const id = await deviceId();
  if (!id) { log(`${cfg.device ? cfg.device.name : 'Gerät'} nicht gefunden – ist es an?`); return { ok: false, text: 'Gerät nicht gefunden – ist der Receiver an?' }; }
  await volZurueck();   // letztes Mal nicht geklappt? Sonst läuft die Musik unhörbar leise
  // Nach einer Spotify-Musikfrage: die gemerkte Hintergrundmusik an derselben Stelle fortsetzen
  if (bgSaved) {
    const b = bgSaved; bgSaved = null; snippetPlayed = false;
    const body = b.context ? { context_uri: b.context, offset: { uri: b.item }, position_ms: b.pos } : { uris: [b.item], position_ms: b.pos };
    const r = await playOn(id, body);
    if (OK(r)) return { ok: true };
    log('Hintergrundmusik nicht fortgesetzt: ' + errText(r));
  }
  // Weiterspielen; gibt es nichts zum Weiterspielen (oder ist es der Spielstart mit Playlist), die Playlist starten.
  // Lief zuletzt ein Fragen-Ausschnitt, nicht „weiter“ (das wäre der Rest des Fragen-Songs) – dann nur die Playlist.
  if (snippetPlayed && !cfg.playlist) return { ok: true, skipped: true };
  let r = (opts.start || snippetPlayed) && cfg.playlist ? { status: 0 } : await playOn(id);
  snippetPlayed = false;
  if (!OK(r) && cfg.playlist) r = await playOn(id, { context_uri: cfg.playlist });
  if ([200, 202, 204].includes(r.status)) return { ok: true };
  log('Abspielen ging nicht: ' + errText(r));
  return { ok: false, text: errText(r) };
}
const FADE_MS = 1500, FADE_STEPS = 6;   // Ausblenden vor dem Pausieren: 1,5 s in 6 Schritten (höchstens ~1 Befehl pro 250 ms)
// force: auch pausieren, wenn Spotify gerade auf einem anderen Gerät läuft (Test-Knopf)
async function pause(opts = {}) {
  const st = await api('GET', '/me/player');
  if (st.status === 401) return { ok: false, text: errText(st) };
  if (![200, 204].includes(st.status)) { log('Stand nicht abrufbar: ' + errText(st)); return { ok: false, text: errText(st) }; }
  if (st.status === 204 || !st.data || !st.data.is_playing) return { ok: true, wasPlaying: false, text: 'Es lief gerade nichts.' };   // läuft nichts: nichts zu tun
  const on = st.data.device || {};
  // Läuft es auf einem anderen Gerät, im Spiel nicht eingreifen. Erkannt wird das Gerät über ID oder Namen
  // (die ID kann sich ändern, z. B. bei Alexa nach dem Übertragen).
  const ours = !cfg.device || on.id === cfg.device.id || on.name === cfg.device.name;
  if (!ours && !opts.force) { log(`Nicht pausiert: Spotify spielt gerade auf „${on.name || 'anderem Gerät'}“`); return { ok: true, wasPlaying: false, text: `Spotify spielt gerade auf „${on.name}“ – nicht angehalten.` }; }
  const dq = on.id ? `?device_id=${encodeURIComponent(on.id)}` : '';
  // Ausblenden: Lautstärke in Schritten herunter, pausieren, Lautstärke wieder zurück (für das nächste Abspielen).
  // Geht nur, wenn das Gerät Lautstärke über Spotify erlaubt – sonst wird direkt pausiert.
  const jetzt = volOffen ? volOffen.vol : on.volume_percent;
  const vol = on.supports_volume !== false && Number.isFinite(jetzt) && jetzt > 0 && !opts.noFade ? jetzt : null;
  let faded = false;
  // opts.fadeMs: langsamer ausblenden (Pub-Quiz „Handys weg“ beim Start: 6 s, im Gleichklang mit dem Licht), ein Schritt je 500 ms
  const ms = opts.fadeMs || FADE_MS, steps = opts.fadeMs ? Math.max(FADE_STEPS, Math.round(opts.fadeMs / 500)) : FADE_STEPS;
  if (vol) {
    for (let i = 1; i <= steps; i++) {
      const v = await api('PUT', `/me/player/volume?volume_percent=${Math.round(vol * (1 - i / steps) ** 1.5)}${dq ? '&' + dq.slice(1) : ''}`);
      if (!OK(v)) break;   // Gerät lehnt Lautstärke ab (z. B. VOLUME_CONTROL_DISALLOW): ohne Ausblenden weiter
      faded = true; volOffen = { vol, dq: dq ? '&' + dq.slice(1) : '' };
      await new Promise(res => setTimeout(res, ms / steps));
    }
  }
  const r = await api('PUT', '/me/player/pause' + dq);
  if (faded) { await new Promise(res => setTimeout(res, 300)); await volZurueck(); }
  if (OK(r)) return { ok: true, wasPlaying: true };
  log('Pausieren ging nicht: ' + errText(r));
  return { ok: false, text: errText(r) };
}

const ready = () => !!(cfg.refresh && cfg.device && cfg.enabled !== false && !env.hotspot());

// ---------- Spotify-Musikfrage: Ausschnitt eines Songs auf dem Gerät abspielen ----------
// Zeit vom bestätigten Abspielbefehl bis der Ton aus dem Lautsprecher kommt (für den Balken am TV).
// Seit das Gerät schon bei der Ankündigung angesprochen wird, startet der Ton schneller: 0,3 s.
const SNIP_TAIL_MS = 300;
function setQuestionVolume(v) {
  v = Math.round(Number(v));
  cfg.qVolume = v >= 5 && v <= 100 ? v : null;   // leer/0: Lautstärke der Hintergrundmusik beibehalten
  save();
  return { ok: true };
}
// opts: { start, dauer, repeat, gap } in Sekunden. Läuft in derselben Warteschlange wie Pause/Weiter.
// Vorher wird die Hintergrundmusik (Playlist + Stelle) gemerkt, danach geht sie dort weiter.
const wait = ms => new Promise(r => setTimeout(r, ms));
// wartet, bricht aber ab, sobald der Ausschnitt nicht mehr gebraucht wird (angehalten, übersprungen)
async function waitSolange(ms, gewollt) { for (const ende = Date.now() + ms; Date.now() < ende && gewollt();) await wait(Math.min(250, ende - Date.now())); }
// onStart(k): wird gerufen, sobald Spotify das Abspielen der k-ten Wiederholung bestätigt hat (für die Anzeige am TV)
function snippet(uri, opts, stillWanted = () => true, onStart = () => {}) {
  const job = queue.then(async () => {
    const id = await deviceId();
    if (!id) { log('Musikfrage: Gerät nicht gefunden'); return { ok: false }; }
    const st = await api('GET', '/me/player');
    if (!bgSaved && st.status === 200 && st.data && st.data.item && st.data.item.uri !== uri && (st.data.is_playing || pausedByUs))
      bgSaved = { context: st.data.context && st.data.context.uri || null, item: st.data.item.uri, pos: st.data.progress_ms || 0 };
    if (st.status === 200 && st.data && st.data.is_playing) await api('PUT', '/me/player/pause');
    // Eigene Lautstärke für Spotify-Fragen (Hintergrundmusik ist oft leiser eingestellt); danach zurück
    const dq = `&device_id=${encodeURIComponent(id)}`;
    const bgVol = volOffen ? volOffen.vol : st.status === 200 && st.data && st.data.device && Number.isFinite(st.data.device.volume_percent) ? st.data.device.volume_percent : null;
    if (cfg.qVolume && bgVol !== null && cfg.qVolume !== bgVol && OK(await api('PUT', `/me/player/volume?volume_percent=${cfg.qVolume}${dq}`))) volOffen = { vol: bgVol, dq };
    const n = opts.repeat || 1, len = (opts.dauer || 10) * 1000, gap = (opts.gap ?? 2.5) * 1000;
    snippetPlayed = true;
    log(`Musikfrage: ${uri} ab ${opts.start || 0} s, ${len / 1000} s${n > 1 ? `, ${n}×` : ''}`);
    for (let k = 0; k < n; k++) {
      if (!stillWanted()) break;
      const r = await playOn(id, { uris: [uri], position_ms: Math.round((opts.start || 0) * 1000) });
      if (!OK(r)) { log('Musikfrage ging nicht: ' + errText(r)); await volZurueck(); return { ok: false }; }
      onStart(k);
      await waitSolange(len, stillWanted);
      await api('PUT', '/me/player/pause');
      if (k < n - 1) await waitSolange(gap, stillWanted);
    }
    await wait(SNIP_TAIL_MS);   // der Ton kommt etwas später aus dem Lautsprecher – so läuft der Balken am TV zu Ende
    await volZurueck();
    current = 'pause';
    if (bgSaved) pausedByUs = true;
    return { ok: true };
  }).catch(e => { log('Musikfrage: ' + e.message); return { ok: false }; });
  queue = job.then(() => {});
  return job;
}

// ---------- Spielphasen ----------
// Quiz hat eigene Musik/Ton: Spotify pausieren. Sonst (während des Spiels) spielen. Lobby: nicht eingreifen.
// block: Blockseite mit Jingle; dazu die Ankündigung vor Musik-/Filmfragen (siehe onPhase).
// pause: in der Blockpause läuft Spotify, nur in der letzten Minute (Countdown-Musik am Fernseher) nicht – das meldet
// der Server als eigene Phase 'pausefinale'.
const PAUSE_PHASES = new Set(['handys', 'ident', 'opening', 'block', 'risk', 'pausefinale', 'media', 'end']);   // handys: Pub-Quiz-Start, langsam ausblenden (HANDYS_FADE_MS)
const HANDYS_FADE_MS = 6000;   // wie das Licht (hue.js, Phase 'handys')
const PLAY_PHASES = new Set(['intro', 'preview', 'question', 'locked', 'special', 'votes', 'reveal', 'scores', 'tiebreak', 'pause']);
let gameStarted = false, fehlversuche = 0;
// Hat nicht geklappt: die nächste Phase versucht es noch einmal (höchstens 5-mal, dann erst wieder nach der nächsten Pause)
function nochmal(target) { if (++fehlversuche <= 5 && want === target) want = null; }
// info.sound: in der Medien-Phase läuft Ton oder Video (beim Merkbild nicht – dann weiterspielen)
function onPhase(phase, info = {}) {
  if (!ready()) return;
  if (phase === 'lobby') {
    gameStarted = false; want = null;
    // Nach einem Spiel (Siegerehrung hat pausiert): Musik in der Lobby weiterlaufen lassen – an derselben Stelle.
    // Die nächste Runde pausiert dann für den Opener und setzt danach fort, statt die Playlist neu zu starten.
    if (pausedByUs) {
      want = 'play';
      queue = queue.then(() => new Promise(r => setTimeout(r, 400))).then(async () => {
        if (want !== 'play' || !ready()) return;
        const r = await play();
        if (r.ok) { current = 'play'; pausedByUs = false; log('Weiter (Lobby nach dem Spiel)'); }
      }).catch(e => log('Nicht erreichbar: ' + e.message));
    } else current = null;
    return;
  }
  if (phase === 'media' && !info.sound) phase = 'question';
  if (phase === 'intro' && info.sound) phase = 'media';   // Ankündigung einer Musik-/Film-/Spotify-Frage: Musik schon hier aus
  const next = PAUSE_PHASES.has(phase) ? 'pause' : PLAY_PHASES.has(phase) ? 'play' : null;
  if (!next || next === want) return;
  if (want !== null) fehlversuche = 0;   // echter Wechsel, kein neuer Versuch
  want = next;
  const fadeMs = phase === 'handys' ? HANDYS_FADE_MS : 0;
  // nacheinander abarbeiten, kurz warten: schnelle Phasenwechsel (Überspringen) schicken nur den letzten Stand
  queue = queue.then(() => new Promise(r => setTimeout(r, 400))).then(async () => {
    if (want === current || !ready()) return;
    const target = want;
    try {
      if (target === 'pause') {
        const r = await pause(fadeMs ? { fadeMs } : {});
        if (r.ok) { current = 'pause'; if (r.wasPlaying) { pausedByUs = true; log('Pause (Quiz spielt eigenen Ton)'); } } else nochmal(target);
      } else {
        // fortsetzen nur, wenn wir selbst angehalten haben – oder einmal zu Spielbeginn starten
        if (!pausedByUs && gameStarted) { current = 'play'; return; }
        // Spielbeginn: lief vorher schon Musik (und wir haben sie für den Opener angehalten), die fortsetzen –
        // sonst die eingestellte Playlist starten (oder das Letzte fortsetzen)
        const start = !gameStarted && !pausedByUs;
        const r = await play({ start });
        if (!r.ok) return nochmal(target);
        gameStarted = true;
        if (r.ok) { current = 'play'; pausedByUs = false; log(start ? 'Musik zum Spielstart' : 'Weiter'); }
      }
    } catch (e) { log('Nicht erreichbar: ' + e.message); nochmal(target); }
  });
}

function status() {
  return { clientId: cfg.clientId || '', connected: !!cfg.refresh, user: cfg.user || null, product: cfg.product || null, device: cfg.device || null,
    playlist: cfg.playlist || null, qVolume: cfg.qVolume || null, enabled: cfg.enabled !== false, blocked: !!env.hotspot(), log: logLines.slice(-30) };
}
function forget() { cfg = { clientId: cfg.clientId, enabled: true }; save(); want = current = null; log('Verbindung getrennt.'); return { ok: true }; }
async function test(action) { return action === 'pause' ? pause({ force: true }) : play({ start: true }); }
function start(e) { env = { ...env, ...e }; }

module.exports = { setQuestionVolume, start, status, setClientId, loginUrl, callback, devices, selectDevice, setPlaylist, enable, forget, test, onPhase, snippet, ready, trackUri };
