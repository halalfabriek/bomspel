import {
  GRENS, controleerInstellingen, leesInstellingen, leesInvoer, metTijd, kiesDuur, maakRonde, toonSeconden,
} from './logica.js';
import * as geluid from './geluid.js';

const SLEUTEL = 'digitale-bom.instellingen';
const STOP_MS = 1000;
const KNOPPEN_NA_KNAL_MS = 1500;

const el = (id) => document.getElementById(id);
const wortel = document.documentElement;
const rustig = window.matchMedia('(prefers-reduced-motion: reduce)');

let instellingen = laad();
let ronde = null;
let staat = 'start';
let naKnalTimer = 0;

// ---------- Opslag ----------

function laad() {
  try {
    return leesInstellingen(localStorage.getItem(SLEUTEL));
  } catch {
    return controleerInstellingen(null);
  }
}

function bewaar(nieuw) {
  instellingen = controleerInstellingen(nieuw);
  try {
    localStorage.setItem(SLEUTEL, JSON.stringify(instellingen));
  } catch {
    // Opslag uit of vol: de keuze geldt dan alleen nu.
  }
}

// ---------- Schermen ----------

function naar(nieuw) {
  staat = nieuw;
  wortel.dataset.staat = nieuw;
  el('spel').hidden = nieuw === 'boem' || nieuw === 'instellingen';
  el('boem').hidden = nieuw !== 'boem';
  el('instellingen').hidden = nieuw !== 'instellingen';
  el('tandwiel').hidden = nieuw !== 'start';
  el('stop').hidden = nieuw !== 'ronde';
  el('bom').disabled = nieuw !== 'start';
  clearTimeout(naKnalTimer);
  laatStopLos();
}

// ---------- Scherm aanhouden ----------

let schermslot = null;
let schermBlijftAan = 'wakeLock' in navigator;

async function houdSchermAan() {
  if (!('wakeLock' in navigator)) return;
  try {
    const slot = await navigator.wakeLock.request('screen');
    schermBlijftAan = true;
    if (staat === 'ronde' && !schermslot) schermslot = slot;
    else slot.release().catch(() => {});
  } catch {
    schermBlijftAan = false;
  }
}

function laatSchermLos() {
  if (schermslot) schermslot.release().catch(() => {});
  schermslot = null;
}

// ---------- Ronde ----------

function start() {
  geluid.ontgrendel();
  el('melding').textContent = '';
  naar('ronde');
  ronde = maakRonde(kiesDuur(instellingen), instellingen.versnel, performance.now());
  el('tijd').toggleAttribute('hidden', !instellingen.toonTijd);
  houdSchermAan();
}

function speel(nu) {
  const { klaar, tik, laatMs, restMs } = ronde.stap(nu);
  if (klaar) {
    ontplof();
    return;
  }
  if (instellingen.toonTijd) {
    const tekst = toonSeconden(restMs);
    if (el('tijd').textContent !== tekst) {
      el('tijd').textContent = tekst;
      el('tijd').setAttribute('font-size', tekst.length > 2 ? 84 : 116);
    }
  }
  if (tik) {
    geluid.tik(laatMs);
    schok();
  }
}

function eindigRonde() {
  ronde = null;
  el('tijd').toggleAttribute('hidden', true);
  el('tijd').textContent = '';
  laatSchermLos();
}

function stopRonde(reden) {
  if (!ronde) return;
  eindigRonde();
  el('melding').textContent = reden;
  naar('start');
}

function ontplof() {
  eindigRonde();
  geluid.knal();
  tekenOntploffing();
  el('naboem').hidden = true;
  naar('boem');
  // Even wachten, zodat niemand in de schrik per ongeluk een knop raakt.
  naKnalTimer = setTimeout(() => { el('naboem').hidden = false; }, KNOPPEN_NA_KNAL_MS);
}

function schok() {
  const kant = Math.random() < 0.5 ? -1 : 1;
  const beelden = rustig.matches
    ? [{ transform: 'scale(1)' }, { transform: 'scale(1.02)' }, { transform: 'scale(1)' }]
    : [
      { transform: 'scale(1.04, 0.96)' },
      { transform: `translateY(-2%) scale(0.98, 1.03) rotate(${kant * 2.5}deg)`, offset: 0.35 },
      { transform: `scale(1.01, 0.99) rotate(${kant * -1}deg)`, offset: 0.7 },
      { transform: 'none' },
    ];
  el('schok').animate(beelden, { duration: rustig.matches ? 120 : 160, easing: 'ease-out' });
}

// ---------- Tekenen ----------

const svg = (naam, eigenschappen) => {
  const knoop = document.createElementNS('http://www.w3.org/2000/svg', naam);
  for (const [sleutel, waarde] of Object.entries(eigenschappen)) knoop.setAttribute(sleutel, waarde);
  return knoop;
};
const tussen = (a, b) => a + Math.random() * (b - a);

function sterVorm(punten, buiten, binnen, hoogte) {
  const delen = [];
  for (let i = 0; i < punten * 2; i += 1) {
    const hoek = (i / (punten * 2)) * Math.PI * 2 + tussen(-0.05, 0.05);
    const straal = (i % 2 ? binnen : buiten) * tussen(0.88, 1.12);
    delen.push(`${Math.round(Math.cos(hoek) * straal)} ${Math.round(Math.sin(hoek) * straal * hoogte - 70)}`);
  }
  return `M${delen.join('L')}Z`;
}

const WOLKEN = [
  { x: -215, y: 300, r: 88 }, { x: 215, y: 330, r: 96 }, { x: 0, y: 420, r: 120 },
  { x: -200, y: -400, r: 84 }, { x: 40, y: -450, r: 100 }, { x: 230, y: -375, r: 78 },
];

function tekenOntploffing() {
  el('ster1').setAttribute('d', sterVorm(15, 440, 270, 1.05));
  el('ster2').setAttribute('d', sterVorm(13, 285, 190, 0.95));
  el('rook').replaceChildren(...WOLKEN.map(({ x, y, r }, i) => {
    const wolk = svg('g', { class: 'wolk' });
    wolk.style.setProperty('--x', `${x}px`);
    wolk.style.setProperty('--y', `${y}px`);
    wolk.style.animationDelay = `${0.35 + i * 0.07}s`;
    const pof = svg('g', { class: 'pof' });
    pof.style.animationDelay = `${-i * 0.7}s`;
    const bollen = [0, 1, 2, 3, 4].map((n) => {
      const hoek = (n / 5) * Math.PI * 2 + tussen(-0.25, 0.25);
      return { cx: Math.cos(hoek) * r * 0.72, cy: Math.sin(hoek) * r * 0.5, r: r * tussen(0.55, 0.72) };
    });
    // Eerst alle randen, dan alle vullingen: zo krijgt de hele wolk één omtrek.
    pof.append(
      ...bollen.map((b) => svg('circle', { ...b, r: b.r + 11, fill: '#000' })),
      ...bollen.map((b) => svg('circle', { ...b, fill: '#5b5b66' })),
      ...bollen.slice(3, 4).map((b) => svg('circle', {
        cx: b.cx - b.r * 0.1, cy: b.cy - b.r * 0.15, r: b.r * 0.55, fill: '#85858f',
      })),
    );
    wolk.append(pof);
    return wolk;
  }));
}

// Vonken volgen alleen toeval en verraden dus nooit de resterende tijd.
const vonken = Array.from({ length: 16 }, (_, i) => {
  const knoop = svg('path', {
    d: 'M-9 0L0 -4L9 0L0 4Z', fill: i % 3 ? '#ffe34d' : '#ff5a1f', stroke: '#000', 'stroke-width': 3, 'stroke-linejoin': 'round',
  });
  el('vonken').append(knoop);
  return { knoop, x: 0, y: 0, vx: 0, vy: 0, leeft: -Math.random() * 0.8, duur: 1, groot: 1 };
});

function beweegVonken(dt) {
  const druk = staat === 'ronde' ? 1 : 0.55;
  vonken.forEach((v, i) => {
    v.leeft += dt;
    if (v.leeft < 0 || i >= vonken.length * druk) {
      v.knoop.setAttribute('opacity', 0);
      return;
    }
    if (v.leeft > v.duur || v.vx === 0) {
      const hoek = tussen(-Math.PI * 1.1, Math.PI * 0.1);
      const kracht = tussen(130, 300);
      Object.assign(v, {
        x: 0, y: 0, vx: Math.cos(hoek) * kracht, vy: Math.sin(hoek) * kracht, leeft: 0, duur: tussen(0.3, 0.65), groot: tussen(0.7, 1.5),
      });
    }
    v.vy += 620 * dt;
    v.x += v.vx * dt;
    v.y += v.vy * dt;
    const draai = (Math.atan2(v.vy, v.vx) * 180) / Math.PI;
    const krimp = v.groot * (1 - (v.leeft / v.duur) ** 2);
    v.knoop.setAttribute('opacity', 1);
    v.knoop.setAttribute('transform', `translate(${v.x.toFixed(1)} ${v.y.toFixed(1)}) rotate(${draai.toFixed(0)}) scale(${Math.max(0.01, krimp).toFixed(2)})`);
  });
}

let vorigBeeld = performance.now();
function beeld() {
  const nu = performance.now();
  if (ronde) speel(nu);
  if (staat === 'start' || staat === 'ronde') beweegVonken(Math.min(0.05, (nu - vorigBeeld) / 1000));
  vorigBeeld = nu;
  requestAnimationFrame(beeld);
}

// ---------- Stoppen: 1 seconde vasthouden ----------

let stopTimer = 0;

function houdStopVast() {
  if (stopTimer || staat !== 'ronde') return;
  el('stop').classList.add('bezig');
  stopTimer = setTimeout(() => stopRonde(''), STOP_MS);
}

function laatStopLos() {
  clearTimeout(stopTimer);
  stopTimer = 0;
  el('stop').classList.remove('bezig');
}

el('stop').addEventListener('pointerdown', (e) => {
  if (e.isPrimary && e.button === 0) houdStopVast();
});
for (const soort of ['pointerup', 'pointercancel', 'pointerleave', 'blur', 'keyup']) {
  el('stop').addEventListener(soort, laatStopLos);
}
el('stop').addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    houdStopVast();
  }
});

// ---------- Instellingenscherm ----------

const velden = ['min', 'max', 'vast'];
const tijduitleg = (tekst = 'In seconden') => { el('tijdfout').textContent = tekst; };

function toonInstellingen() {
  for (const veld of velden) el(veld).value = String(instellingen[veld]);
  for (const keuze of document.querySelectorAll('input[name="modus"]')) keuze.checked = keuze.value === instellingen.modus;
  for (const rij of document.querySelectorAll('[data-modus]')) rij.hidden = rij.dataset.modus !== instellingen.modus;
  el('toonTijd').checked = instellingen.toonTijd;
  el('versnel').checked = instellingen.versnel;
  el('schermuitleg').hidden = schermBlijftAan;
}

function verwerkTijd(veld) {
  const invoer = el(veld).value;
  const waarde = leesInvoer(invoer);
  if (waarde !== null) bewaar(metTijd(instellingen, veld, waarde));
  tijduitleg(waarde === null || String(waarde) !== String(Number(invoer))
    ? `Kies een getal van ${GRENS.min} tot ${GRENS.max}` : undefined);
  toonInstellingen();
}

for (const veld of velden) {
  el(veld).addEventListener('change', () => verwerkTijd(veld));
  el(veld).addEventListener('focus', () => el(veld).select());
  el(veld).addEventListener('keydown', (e) => { if (e.key === 'Enter') el(veld).blur(); });
}

for (const knop of document.querySelectorAll('[data-stap]')) {
  const { veld, stap } = knop.dataset;
  let herhaal = 0;
  const pasAan = () => {
    const waarde = leesInvoer(String(instellingen[veld] + Number(stap)));
    if (waarde !== null) bewaar(metTijd(instellingen, veld, waarde));
    tijduitleg();
    toonInstellingen();
  };
  const los = () => { clearTimeout(herhaal); };
  knop.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    if (velden.includes(document.activeElement?.id)) document.activeElement.blur();
    pasAan();
    const verder = () => { pasAan(); herhaal = setTimeout(verder, 70); };
    los();
    herhaal = setTimeout(verder, 450);
  });
  for (const soort of ['pointerup', 'pointercancel', 'pointerleave']) knop.addEventListener(soort, los);
  // Toetsenbord en VoiceOver geven een klik zonder aanraking.
  knop.addEventListener('click', (e) => { if (e.detail === 0) pasAan(); });
}

for (const keuze of document.querySelectorAll('input[name="modus"]')) {
  keuze.addEventListener('change', () => {
    bewaar({ ...instellingen, modus: keuze.value });
    tijduitleg();
    toonInstellingen();
  });
}
for (const naam of ['toonTijd', 'versnel']) {
  el(naam).addEventListener('change', () => bewaar({ ...instellingen, [naam]: el(naam).checked }));
}

// ---------- Knoppen ----------

el('bom').addEventListener('click', () => { if (staat === 'start') start(); });
el('opnieuw').addEventListener('click', start);
el('naarstart').addEventListener('click', () => naar('start'));
el('tandwiel').addEventListener('click', () => {
  el('melding').textContent = '';
  tijduitleg();
  toonInstellingen();
  naar('instellingen');
});
el('klaar').addEventListener('click', () => naar('start'));

// ---------- Achtergrond ----------

function naarAchtergrond() {
  stopRonde('Gestopt: de app was even weg.');
  geluid.sluit();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) naarAchtergrond(); });
window.addEventListener('pagehide', naarAchtergrond);

// ---------- Niet zoomen, scrollen of selecteren ----------

const blokkeer = (e) => e.preventDefault();
document.addEventListener('gesturestart', blokkeer);
document.addEventListener('contextmenu', blokkeer);
document.addEventListener('dblclick', blokkeer);
document.addEventListener('touchmove', (e) => {
  if (e.touches.length > 1 || !e.target.closest?.('.lijst')) e.preventDefault();
}, { passive: false });

naar('start');
requestAnimationFrame(beeld);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
}
