// Alle geluid wordt hier ter plekke gemaakt met de Web Audio API.

let ctx = null;
let uitgang = null;
let ruis = null;
let zwaar = false;

function maakRuis(ac, seconden) {
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * seconden), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function vervormer(ac, kracht) {
  const curve = new Float32Array(1025);
  for (let i = 0; i < curve.length; i += 1) {
    curve[i] = Math.tanh(((i / 512) - 1) * kracht);
  }
  const knoop = ac.createWaveShaper();
  knoop.curve = curve;
  return knoop;
}

function volume(ac, naar, t, top, opkomst, uitsterving) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(top, t + opkomst);
  // Eerst hoorbaar uitrollen, daarna snel naar stil.
  g.gain.exponentialRampToValueAtTime(top * 0.06, t + opkomst + uitsterving);
  g.gain.exponentialRampToValueAtTime(0.0001, t + opkomst + uitsterving * 1.2);
  g.connect(naar);
  return g;
}

function ruisStoot(ac, buffer, naar, t, { type, van, tot, q = 0.7, top, opkomst = 0.002, uit }) {
  const bron = ac.createBufferSource();
  bron.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(van, t);
  filter.frequency.exponentialRampToValueAtTime(tot, t + uit * 0.7);
  bron.connect(filter);
  filter.connect(volume(ac, naar, t, top, opkomst, uit));
  bron.start(t, Math.random() * 0.4, opkomst + uit * 1.2);
}

function toon(ac, naar, t, { vorm, van, tot, glij, top, opkomst = 0.003, uit }) {
  const osc = ac.createOscillator();
  osc.type = vorm;
  osc.frequency.setValueAtTime(van, t);
  osc.frequency.exponentialRampToValueAtTime(tot, t + glij);
  osc.connect(volume(ac, naar, t, top, opkomst, uit));
  osc.start(t);
  osc.stop(t + opkomst + uit * 1.2);
}

export function maakUitgang(ac) {
  const demper = ac.createDynamicsCompressor();
  demper.threshold.value = -10;
  demper.ratio.value = 6;
  demper.attack.value = 0.002;
  demper.release.value = 0.2;
  const plafond = vervormer(ac, 1.2);
  demper.connect(plafond);
  plafond.connect(ac.destination);
  return demper;
}

// Kookwekker: een palletje valt in het tandwiel (klik), slaat aan (klak) en het kastje klinkt hol na.
export function bouwTik(ac, buffer, naar, t, zwaar = true) {
  const kracht = zwaar ? 1 : 0.75;
  const klik = (moment, sterkte) => {
    ruisStoot(ac, buffer, naar, moment, {
      type: 'bandpass', van: 5200, tot: 3600, q: 1.2, top: 1.3 * sterkte, opkomst: 0.0005, uit: 0.007,
    });
    // Tonen die niet op elkaar passen, klinken als metaal.
    for (const [hoogte, deel] of [[2730, 1], [4190, 0.7], [6370, 0.4]]) {
      const f = zwaar ? hoogte : hoogte * 1.06;
      toon(ac, naar, moment, { vorm: 'sine', van: f, tot: f * 0.99, glij: 0.02, top: 0.25 * deel * sterkte, opkomst: 0.0005, uit: 0.018 });
    }
  };
  klik(t, 0.45 * kracht);
  klik(t + 0.011, kracht);
  toon(ac, naar, t + 0.011, {
    vorm: 'triangle', van: zwaar ? 980 : 1060, tot: 820, glij: 0.03, top: 0.38 * kracht, opkomst: 0.001, uit: 0.03,
  });
}

export function bouwKnal(ac, buffer, naar, t) {
  // Vervorming geeft boventonen, zodat de dreun ook uit een kleine telefoonspeaker komt.
  const dreun = vervormer(ac, 3);
  const dreunVolume = ac.createGain();
  dreunVolume.gain.value = 0.8;
  dreun.connect(dreunVolume);
  dreunVolume.connect(naar);

  // Klap vooraan.
  ruisStoot(ac, buffer, naar, t, { type: 'highpass', van: 1800, tot: 900, top: 1.1, opkomst: 0.001, uit: 0.09 });
  // Vuurbal: brede ruis die steeds doffer wordt.
  ruisStoot(ac, buffer, dreun, t, { type: 'lowpass', van: 7000, tot: 380, top: 2.6, opkomst: 0.004, uit: 2.4 });
  // Lage dreun.
  toon(ac, dreun, t, { vorm: 'sine', van: 170, tot: 42, glij: 1.1, top: 0.45, uit: 1.9 });
  toon(ac, dreun, t, { vorm: 'triangle', van: 320, tot: 90, glij: 0.7, top: 0.6, uit: 1.1 });
  // Rommelende uitsterving.
  ruisStoot(ac, buffer, naar, t + 0.12, { type: 'lowpass', van: 600, tot: 220, top: 1.3, opkomst: 0.15, uit: 2.9 });
  // Neervallend puin.
  for (let i = 0; i < 6; i += 1) {
    ruisStoot(ac, buffer, naar, t + 0.45 + i * 0.22 + Math.random() * 0.15, {
      type: 'bandpass', van: 260 + Math.random() * 500, tot: 160, q: 1, top: 0.5 / (1 + i * 0.35), uit: 0.18,
    });
  }
}

export const maakRuisBuffer = (ac) => maakRuis(ac, 4);

// Aanroepen vanuit een tik van de speler, anders houdt iOS het geluid tegen.
export function ontgrendel() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  } catch {
    // Oudere iOS-versie: spel werkt gewoon door.
  }
  try {
    if (!ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      ctx = new Context();
      uitgang = maakUitgang(ctx);
      ruis = maakRuisBuffer(ctx);
      const stil = ctx.createBufferSource();
      stil.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      stil.connect(ctx.destination);
      stil.start();
    }
    hervat();
  } catch {
    ctx = null;
  }
}

function hervat() {
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

// Beelden komen nooit precies op tijd. Een vaste kleine vertraging min de achterstand houdt het ritme strak.
const TIK_MARGE_MS = 35;

export function tik(laatMs = 0) {
  if (!ctx) return;
  hervat();
  // Een stilstaande klok zou alle gemiste tikken later tegelijk afspelen.
  if (ctx.state !== 'running' && ctx.currentTime > 0) return;
  zwaar = !zwaar;
  bouwTik(ctx, ruis, uitgang, ctx.currentTime + Math.max(0, TIK_MARGE_MS - laatMs) / 1000, zwaar);
}

export function knal() {
  if (!ctx) return;
  hervat();
  bouwKnal(ctx, ruis, uitgang, ctx.currentTime);
}

// Na een uitstapje naar de achtergrond kan iOS geluid kapot teruggeven. Daarom begint de volgende ronde vers.
export function sluit() {
  if (!ctx) return;
  ctx.close().catch(() => {});
  ctx = null;
}
