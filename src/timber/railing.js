// Gelaender fuer alles, was man begeht.
//
// EINE Umsetzung fuer Steg, Rampe, Treppe und Hoehenweg - und sie ist kein Neubau,
// sondern `compileFence` mit einem Teilplan: Stuetzprofil ist die Oberkante des Belags,
// die Mittellinie liegt um die halbe Breite versetzt. Damit gelten am Gelaender dieselben
// Arten, dasselbe Pfostenraster und dieselbe Gefaellebehandlung wie am freistehenden
// Zaun, und eine neue Zaunart ist dort automatisch eine neue Gelaenderart.
//
// Vier Seiten-Betriebsarten statt drei: "einseitig" liess offen, WELCHE Seite gemeint
// ist - bei einem Steg am Hang ist das der Unterschied zwischen Absturzsicherung und
// Zierleiste.

import { compileFence } from '../fences/barrier-compiler.js';

const finite = (wert, ersatz) => (Number.isFinite(Number(wert)) ? Number(wert) : ersatz);

export const RAILING_MODES = Object.freeze(['ohne', 'links', 'rechts', 'beidseitig']);

// Welche Seiten ein Modus bedeutet. -1 ist links in Laufrichtung, +1 rechts.
export function railingSides(modus) {
  const gewaehlt = RAILING_MODES.includes(modus) ? modus : 'ohne';
  if (gewaehlt === 'beidseitig') return [-1, 1];
  if (gewaehlt === 'links') return [-1];
  if (gewaehlt === 'rechts') return [1];
  return [];
}

// Eine seitlich versetzte Kopie der Mittellinie. Bewusst ohne Gehrung: das Gelaender ist
// schmal, und eine Gehrungsrechnung an einer 6-cm-Latte kostet mehr, als sie einbringt.
export function offsetPolyline(punkte, versatz, closed = false) {
  return punkte.map((punkt, index) => {
    const vorher = punkte[closed && index === 0 ? punkte.length - 2 : Math.max(0, index - 1)];
    const nachher = punkte[closed && index === punkte.length - 1 ? 1 : Math.min(punkte.length - 1, index + 1)];
    const dx = nachher.x - vorher.x;
    const dz = nachher.z - vorher.z;
    const laenge = Math.hypot(dx, dz) || 1;
    return { x: punkt.x - (dz / laenge) * versatz, z: punkt.z + (dx / laenge) * versatz };
  });
}

// Baut die Gelaender eines begehbaren Bauteils.
//
//   points   Mittellinie
//   topAt    Funktion (punkt) -> Oberkante des Belags an dieser Stelle
//   width    Breite des Belags
//   settings railingMode, railingHeight, postSpacing, fenceType, railCount,
//            picketGap, picketWidth, seed, color, hueVariationDeg
//
// Liefert ein Array von Geometrien - leer, wenn kein Gelaender gewuenscht ist.
export function buildRailings(THREE, { points, topAt, surfaceAt, width, settings = {}, parts, closed = false }) {
  const seiten = railingSides(settings.railingMode);
  if (!seiten.length || !Array.isArray(points) || points.length < 2) return [];

  const belagBreite = Math.max(0.3, finite(width, 1.2));
  const pfosten = Math.max(0.05, Math.min(0.1, belagBreite * 0.055));
  // Ein Handlauf steht am RAND, nicht auf der Mitte der Randbohle - sonst laeuft man mit
  // der Schulter dagegen, bevor man ihn greift.
  const versatzBetrag = belagBreite * 0.5 - pfosten * 0.6;

  const geometrien = [];
  for (const seite of seiten) {
    const linie = offsetPolyline(points, seite * versatzBetrag, closed);
    const teilPlan = {
      closed, adapted: { points: linie },
      compilerReadyPoints: linie,
      // Das Gelaender steht AUF dem Belag. Sein Stuetzprofil ist deshalb dessen
      // Oberkante, nicht das Gelaende - sonst waechst es von unten durch.
      supportProfile: linie.map(punkt => topAt(punkt)),
      // Worauf die Staebe und Pfosten AUFSETZEN. An einer Treppe ist das der Tritt, nicht
      // die geglaettete Steigungslinie darueber - sonst schwebt das Gelaender eine halbe
      // Steigung ueber der Stufe. Ohne eigene Angabe bleibt es die Stuetzlinie.
      fussProfile: linie.map(punkt => (typeof surfaceAt === 'function' ? surfaceAt(punkt) : topAt(punkt))),
      startY: topAt(linie[0]),
      settings: {
        height: Math.max(0.4, Math.min(1.4, finite(settings.railingHeight, 0.95))),
        width: pfosten,
        postSpacing: Math.max(0.8, Math.min(4, finite(settings.postSpacing, 1.8))),
        railCount: Math.max(0, Math.min(6, Math.round(finite(settings.railCount, 2)))),
        fenceType: settings.fenceType || 'staket',
        picketGap: finite(settings.picketGap, 0.1),
        picketWidth: finite(settings.picketWidth, 0.045),
        // Der Gelaenderpfosten wird am Belag befestigt, nicht eingegraben. Die 6 cm sind
        // die Ueberlaenge nach unten, mit der er durch die Bohlen greift.
        foundationDepth: 0.06,
        seed: finite(settings.seed, 1) + (seite > 0 ? 11 : 29),
        color: settings.color ?? null,
        hueVariationDeg: finite(settings.hueVariationDeg, 6)
      }
    };
    const gelaender = compileFence(THREE, teilPlan);
    if (gelaender?.geometry) {
      geometrien.push(gelaender.geometry);
      for (const part of gelaender.bauteile) parts?.push({ ...part, role: 'railing', side: seite === -1 ? 'left' : 'right' });
    }
  }
  return geometrien;
}
