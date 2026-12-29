// Spelregels zonder scherm of geluid, zodat ze los te testen zijn.

export const GRENS = Object.freeze({ min: 5, max: 300 });

export const STANDAARD = Object.freeze({
  modus: 'willekeurig',
  min: 20,
  max: 60,
  vast: 35,
  toonTijd: false,
  versnel: false,
});

export function isGeldigeTijd(waarde) {
  return Number.isInteger(waarde) && waarde >= GRENS.min && waarde <= GRENS.max;
}

// Bouwt altijd een nieuw, volledig en geldig object. Onbekende velden vallen weg.
export function controleerInstellingen(ruw) {
  const bron = ruw !== null && typeof ruw === 'object' && !Array.isArray(ruw) ? ruw : {};
  const tijd = (naam) => (isGeldigeTijd(bron[naam]) ? bron[naam] : STANDAARD[naam]);
  const schakelaar = (naam) => (typeof bron[naam] === 'boolean' ? bron[naam] : STANDAARD[naam]);

  let min = tijd('min');
  let max = tijd('max');
  if (min > max) {
    min = STANDAARD.min;
    max = STANDAARD.max;
  }

  return {
    modus: bron.modus === 'vast' || bron.modus === 'willekeurig' ? bron.modus : STANDAARD.modus,
    min,
    max,
    vast: tijd('vast'),
    toonTijd: schakelaar('toonTijd'),
    versnel: schakelaar('versnel'),
  };
}

export function leesInstellingen(tekst) {
  try {
    return controleerInstellingen(JSON.parse(tekst));
  } catch {
    return controleerInstellingen(null);
  }
}

// Zet getypte tekst om naar een geldige tijd. Geen getal: null. Buiten bereik: dichtstbijzijnde grens.
export function leesInvoer(tekst) {
  const schoon = String(tekst).trim();
  if (!/^\d{1,6}$/.test(schoon)) return null;
  return Math.min(GRENS.max, Math.max(GRENS.min, Number(schoon)));
}

// Past één tijd aan. Kruisen minimum en maximum elkaar, dan schuift de andere mee.
export function metTijd(instellingen, naam, waarde) {
  const nieuw = { ...instellingen, [naam]: waarde };
  if (naam === 'min' && nieuw.max < waarde) nieuw.max = waarde;
  if (naam === 'max' && nieuw.min > waarde) nieuw.min = waarde;
  return controleerInstellingen(nieuw);
}

export function kiesDuur(instellingen, toeval = Math.random) {
  const veilig = controleerInstellingen(instellingen);
  if (veilig.modus === 'vast') return veilig.vast * 1000;
  return Math.round((veilig.min + toeval() * (veilig.max - veilig.min)) * 1000);
}

const TIK_MS = 200;
const SNELSTE_TIK_MS = 70;

export function tikAfstand(restMs, duurMs, versnel) {
  if (!versnel) return TIK_MS;
  const deel = Math.min(1, Math.max(0, restMs / duurMs));
  return Math.max(SNELSTE_TIK_MS, TIK_MS * deel ** 0.6);
}

// Een ronde rekent alleen met een eindtijdstip. Gemiste beelden maken dus niets uit.
export function maakRonde(duurMs, versnel, begin) {
  const einde = begin + duurMs;
  let volgendeTik = begin;
  return {
    einde,
    stap(nu) {
      const restMs = Math.max(0, einde - nu);
      if (restMs === 0) return { klaar: true, tik: false, laatMs: 0, restMs };
      let tik = false;
      let laatMs = 0;
      while (nu >= volgendeTik) {
        tik = true;
        laatMs = nu - volgendeTik;
        volgendeTik += tikAfstand(einde - volgendeTik, duurMs, versnel);
      }
      return { klaar: false, tik, laatMs, restMs };
    },
  };
}

export function toonSeconden(restMs) {
  return String(Math.ceil(restMs / 1000));
}
