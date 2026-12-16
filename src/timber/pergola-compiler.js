// Kompiliert einen geprueften Pergolaplan in hoechstens zwei Geometrien:
// Holz und optional Mauerwerk. Die Grammatik bleibt in pergola-planer.js; hier werden
// ausschliesslich Bauteilachsen in die gemeinsamen Holzprimitive uebersetzt.

import { ausgeklinkterBalken, balken, pfostenMitZapfen, rundstab, stiel, strebe, verschmelze, zapfenBalken } from './holzbau.js';
import { setzeHolzUv, setzeWeltUv } from './uv-weltmass.js';
import { pruefePergolaPlan } from './pergola-planer.js';

const FINAL_FARBEN = Object.freeze({
  pfosten: '#765237',
  querbalken: '#8c6744',
  laengstraeger: '#805b3c',
  dachlamelle: '#a47b52',
  strebe: '#68452f',
  rankgitter: '#936b45',
  gitterrahmen: '#7f593a',
  holznagel: '#3d2719',
  mauer: '#b3aa93',
  mauerabdeckung: '#d1c8b4'
});

const ROLLEN_FARBEN = Object.freeze({
  pfosten: '#14b8a6',
  querbalken: '#f59e0b',
  laengstraeger: '#2563eb',
  dachlamelle: '#eab308',
  strebe: '#ef4444',
  rankgitter: '#a855f7',
  gitterrahmen: '#7c3aed',
  holznagel: '#111827',
  mauer: '#94a3b8',
  mauerabdeckung: '#e2e8f0'
});

function hash01(seed) {
  const wert = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
  return wert - Math.floor(wert);
}

function faerbe(THREE, geometry, rolle, seed, rollenfarben) {
  const basis = new THREE.Color((rollenfarben ? ROLLEN_FARBEN : FINAL_FARBEN)[rolle] || '#8b6847');
  const variation = rollenfarben || rolle === 'mauerabdeckung' ? 1 :
    rolle === 'mauer' ? 0.81 + hash01(seed) * 0.32 : 0.92 + hash01(seed) * 0.14;
  const farbe = basis.multiplyScalar(variation);
  const anzahl = geometry.attributes.position.count;
  const farben = new Float32Array(anzahl * 3);
  for (let index = 0; index < anzahl; index += 1) {
    farben[index * 3] = farbe.r;
    farben[index * 3 + 1] = farbe.g;
    farben[index * 3 + 2] = farbe.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  return geometry;
}

function dreiecke(geometry) {
  if (!geometry) return 0;
  return (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
}

export function kompilierePergola(THREE, plan, { rollenfarben = false } = {}) {
  if (!THREE?.BufferGeometry) throw new Error('Pergola compiler requires Three.js.');
  pruefePergolaPlan(plan);
  const knoten = new Map(plan.knoten.map(eintrag => [eintrag.id, eintrag]));
  const holzGeometrien = [];
  const mauerGeometrien = [];
  const bauteile = [];
  const offsets = new Map([[holzGeometrien, 0], [mauerGeometrien, 0]]);

  for (let index = 0; index < plan.mitglieder.length; index += 1) {
    const mitglied = plan.mitglieder[index];
    const beam = mitglied.rolle === 'laengstraeger';
    const von = beam ? mitglied.schnittVon.punkt : knoten.get(mitglied.von);
    const bis = beam ? mitglied.schnittBis.punkt : knoten.get(mitglied.bis);
    let gebaut = null;
    if (mitglied.rolle === 'pfosten') {
      gebaut = mitglied.zapfen ? pfostenMitZapfen(THREE, {
        fuss: von, kopf: bis, staerke: mitglied.breite, tiefe: mitglied.hoehe,
        gierung: mitglied.gierung || 0, zapfenHoehe: mitglied.zapfen.hoeheM,
        zapfenBreite: mitglied.zapfen.breiteM, zapfenTiefe: mitglied.zapfen.tiefeM, art: 'pfosten'
      }) : stiel(THREE, {
        fuss: von, kopf: bis, staerke: mitglied.breite, tiefe: mitglied.hoehe,
        gierung: mitglied.gierung || 0, art: 'pfosten'
      });
    } else if (mitglied.rolle === 'querbalken' && mitglied.zapfen) {
      gebaut = zapfenBalken(THREE, {
        von, bis, breite: mitglied.breite, hoehe: mitglied.hoehe,
        zapfenLaenge: mitglied.zapfen.laengeM, zapfenBreite: mitglied.zapfen.breiteM,
        zapfenHoehe: mitglied.zapfen.hoeheM, zapfenHochVersatz: mitglied.zapfen.hochVersatzM,
        art: mitglied.art
      });
    } else if (mitglied.rolle === 'holznagel') {
      gebaut = rundstab(THREE, { von, bis, durchmesser: mitglied.breite, art: mitglied.art });
    } else if (mitglied.rolle === 'strebe') {
      gebaut = strebe(THREE, {
        von, bis, staerke: mitglied.breite, art: 'strebe',
        schnittVon: mitglied.schnittVon, schnittBis: mitglied.schnittBis
      });
    } else if (mitglied.rolle === 'dachlamelle' && mitglied.ausklinkungen?.length) {
      gebaut = ausgeklinkterBalken(THREE, {
        von,
        bis,
        breite: mitglied.breite,
        hoehe: mitglied.hoehe,
        ausklinkungen: mitglied.ausklinkungen,
        art: mitglied.art
      });
    } else {
      gebaut = balken(THREE, {
        von,
        bis,
        breite: mitglied.breite,
        hoehe: mitglied.hoehe,
        schnittVon: mitglied.schnittVon,
        schnittBis: mitglied.schnittBis,
        querVersatz: mitglied.querVersatz || 0,
        querAchse: mitglied.querAchse,
        art: mitglied.art
      });
    }
    if (!gebaut) continue;
    faerbe(THREE, gebaut.geometry, mitglied.rolle, plan.settings.seed + index * 17, rollenfarben);
    const ziel = mitglied.rolle === 'mauer' || mitglied.rolle === 'mauerabdeckung' ? mauerGeometrien : holzGeometrien;
    if (ziel === holzGeometrien) setzeHolzUv(THREE, gebaut.geometry, von, bis);
    else setzeWeltUv(THREE, gebaut.geometry);
    ziel.push(gebaut.geometry);
    const triangleStart = offsets.get(ziel), triangleCount = dreiecke(gebaut.geometry);
    offsets.set(ziel, triangleStart + triangleCount);
    bauteile.push({ ...gebaut.bauteil, id: mitglied.id, rolle: mitglied.rolle, triangleStart, triangleCount });
  }

  const holzGeometry = holzGeometrien.length ? verschmelze(THREE, holzGeometrien) : null;
  const mauerGeometry = mauerGeometrien.length ? verschmelze(THREE, mauerGeometrien) : null;
  const geometrien = Number(Boolean(holzGeometry)) + Number(Boolean(mauerGeometry));
  const triangleCount = dreiecke(holzGeometry) + dreiecke(mauerGeometry);
  const vertexCount = (holzGeometry?.attributes.position.count || 0) + (mauerGeometry?.attributes.position.count || 0);
  const grenzen = plan.kostenGrenzen;
  if (geometrien > grenzen.geometrien || triangleCount > grenzen.dreiecke || vertexCount > grenzen.vertices || bauteile.length > grenzen.bauteile) {
    holzGeometry?.dispose?.();
    mauerGeometry?.dispose?.();
    throw new Error(`Pergola exceeds budget. ${geometrien}/${grenzen.geometrien} batches, ${triangleCount}/${grenzen.dreiecke} triangles, ${vertexCount}/${grenzen.vertices} vertices, ${bauteile.length}/${grenzen.bauteile} parts`);
  }
  return {
    kind: 'pergola-fachwerk',
    plan,
    holzGeometry,
    mauerGeometry,
    bauteile,
    metrics: Object.freeze({
      geometrien,
      dreiecke: triangleCount,
      vertices: vertexCount,
      bauteile: bauteile.length,
      holzBauteile: bauteile.filter(eintrag => eintrag.rolle !== 'mauer' && eintrag.rolle !== 'mauerabdeckung').length,
      gitterBauteile: bauteile.filter(eintrag => eintrag.rolle === 'rankgitter' || eintrag.rolle === 'gitterrahmen').length,
      mauerBauteile: bauteile.filter(eintrag => eintrag.rolle === 'mauer' || eintrag.rolle === 'mauerabdeckung').length,
      drawCalls: geometrien,
      kostenGrenzen: grenzen
    })
  };
}
