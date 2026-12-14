import {
  CelestialCategory,
  CelestialObject,
  ScaleRegime,
  TelemetryReadout,
} from '../types/astronomy';
import { SCALE_REGIMES } from '../data/celestialCatalog';

export const EARTH_DIAMETER_KM = 12_742;
export const SOLAR_RADIUS_KM = 696_340;
export const AU_KM = 149_597_870.7;
export const LIGHT_YEAR_KM = 9.4607304725808e12;
export const PARSEC_LY = 3.261563777;
export const SECONDS_PER_YEAR = 31_557_600;
export const SPEED_OF_LIGHT_KM_S = 299_792.458;

export function formatCompactScientific(value: number, decimals = 2): string {
  if (!Number.isFinite(value) || value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e9) {
    const exp = Math.floor(Math.log10(abs));
    const mantissa = value / Math.pow(10, exp);
    return `${mantissa.toFixed(decimals)} × 10^${exp}`;
  }
  if (abs >= 1e6) {
    return `${(value / 1e6).toFixed(decimals)}M`;
  }
  if (abs >= 1e3) {
    return value.toLocaleString('en-US', {
      maximumFractionDigits: decimals > 1 ? 1 : 0,
    });
  }
  if (abs >= 1) {
    return value.toFixed(decimals);
  }
  if (abs >= 0.001) {
    return value.toFixed(3);
  }
  const exp = Math.floor(Math.log10(abs));
  const mantissa = value / Math.pow(10, exp);
  return `${mantissa.toFixed(2)} × 10^${exp}`;
}

export function computeOrbitalPositionAu(
  obj: CelestialObject,
  simulationYears: number,
): { x: number; y: number; z: number } {
  const a = obj.semiMajorAxisAu ?? 0;
  if (a === 0) return { x: 0, y: 0, z: 0 };
  const period = obj.orbitalPeriodYears || 1;
  const phase = obj.orbitalPhaseRad ?? 0;
  const angle = phase + (simulationYears / period) * Math.PI * 2;
  const incRad = ((obj.orbitalInclinationDeg ?? 0) * Math.PI) / 180;
  const x = Math.cos(angle) * a;
  const zFlat = Math.sin(angle) * a;
  const y = zFlat * Math.sin(incRad);
  const z = zFlat * Math.cos(incRad);
  return { x, y, z };
}

export function computeSupernovaDiameterKm(
  obj: CelestialObject,
  simulationYears: number,
): number {
  if (!obj.expansionSpeedKmS) return obj.diameterKm;
  // Diameter grows at 2 * expansionSpeed * deltaSeconds, clamped >= 10% of J2000 diameter
  const deltaKm = 2 * obj.expansionSpeedKmS * simulationYears * SECONDS_PER_YEAR;
  return Math.max(obj.diameterKm * 0.1, obj.diameterKm + deltaKm);
}

export function computeRealDistanceFromEarthKm(
  obj: CelestialObject,
  simulationYears: number,
  earthObj?: CelestialObject,
): number {
  if (obj.id === 'earth') return 0;

  if (obj.scaleTier === 0 && obj.semiMajorAxisAu !== undefined) {
    const earthPos = earthObj
      ? computeOrbitalPositionAu(earthObj, simulationYears)
      : { x: 1, y: 0, z: 0 };
    const targetPos = computeOrbitalPositionAu(obj, simulationYears);
    const dx = targetPos.x - earthPos.x;
    const dy = targetPos.y - earthPos.y;
    const dz = targetPos.z - earthPos.z;
    const distAu = Math.sqrt(dx * dx + dy * dy + dz * dz);
    return distAu * AU_KM;
  }

  return obj.distanceLy * LIGHT_YEAR_KM;
}

export function formatLightTravelTime(distanceKm: number): string {
  if (distanceKm <= 0) return '0.00 s (Reference Frame)';
  const seconds = distanceKm / SPEED_OF_LIGHT_KM_S;
  if (seconds < 1) {
    return `${(seconds * 1000).toFixed(1)} ms`;
  }
  if (seconds < 60) {
    return `${seconds.toFixed(1)} s`;
  }
  if (seconds < 3600) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.round(seconds % 60);
    return `${mins} min ${secs} s`;
  }
  if (seconds < 86400) {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.round((seconds % 3600) / 60);
    return `${hrs} hr ${mins} min`;
  }
  const years = seconds / SECONDS_PER_YEAR;
  if (years < 1) {
    const days = seconds / 86400;
    return `${days.toFixed(1)} days`;
  }
  if (years < 1_000) {
    return `${years.toFixed(2)} yr`;
  }
  if (years < 1_000_000) {
    return `${(years / 1_000).toFixed(2)} kyr`;
  }
  if (years < 1_000_000_000) {
    return `${(years / 1_000_000).toFixed(2)} Myr`;
  }
  return `${(years / 1_000_000_000).toFixed(2)} Gyr`;
}

export function calculateTelemetry(
  obj: CelestialObject,
  simulationYears: number,
  earthObj?: CelestialObject,
): TelemetryReadout {
  const effectiveDiameterKm = computeSupernovaDiameterKm(obj, simulationYears);
  const solarRadii = effectiveDiameterKm / (SOLAR_RADIUS_KM * 2);
  const diameterLy = effectiveDiameterKm / LIGHT_YEAR_KM;

  let primaryDiameter = `${formatCompactScientific(effectiveDiameterKm, 1)} km`;
  if (diameterLy >= 0.05) {
    primaryDiameter = `${formatCompactScientific(diameterLy, 2)} ly`;
  } else if (solarRadii >= 0.5) {
    primaryDiameter = `${formatCompactScientific(solarRadii, 2)} D☉`;
  }

  const distKm = computeRealDistanceFromEarthKm(obj, simulationYears, earthObj);
  const distAu = distKm / AU_KM;
  const distLy = distKm / LIGHT_YEAR_KM;
  const distPc = distLy / PARSEC_LY;

  let primaryDist = '0 km';
  if (obj.id === 'earth') {
    primaryDist = '0 km (Origin)';
  } else if (distLy >= 0.1) {
    primaryDist = `${formatCompactScientific(distLy, 2)} ly`;
  } else {
    primaryDist = `${distAu.toFixed(3)} AU`;
  }

  const diameterRatio = effectiveDiameterKm / EARTH_DIAMETER_KM;
  const volumeRatio = Math.pow(diameterRatio, 3);

  let headlineRatioText = '1.0× Earth diameter';
  let detailText = '1:1 Terrestrial Reference Baseline';

  if (obj.id !== 'earth') {
    if (diameterRatio >= 1) {
      const volDisplay =
        volumeRatio >= 1000
          ? `${formatCompactScientific(volumeRatio, 1)}×`
          : `${volumeRatio.toFixed(1)}×`;
      headlineRatioText = `${volDisplay} larger than Earth (vol)`;
      detailText = `${formatCompactScientific(diameterRatio, 2)}× Earth diameter`;
    } else {
      const invRatio = 1 / diameterRatio;
      headlineRatioText = `${diameterRatio.toFixed(2)}× Earth diameter`;
      detailText = `Earth is ${invRatio.toFixed(2)}× wider`;
    }
  }

  return {
    diameter: {
      kmText: `${formatCompactScientific(effectiveDiameterKm, 2)} km`,
      solarRadiiText: `${formatCompactScientific(solarRadii, 3)} D☉`,
      lightYearsText: `${formatCompactScientific(diameterLy, 3)} ly`,
      primaryText: primaryDiameter,
    },
    distanceFromEarth: {
      km: distKm,
      kmText: `${formatCompactScientific(distKm, 2)} km`,
      auText: `${formatCompactScientific(distAu, 3)} AU`,
      lyText: `${formatCompactScientific(distLy, 4)} ly`,
      pcText: `${formatCompactScientific(distPc, 4)} pc`,
      primaryText: primaryDist,
    },
    lightTravelTimeText: formatLightTravelTime(distKm),
    earthComparison: {
      diameterRatio,
      volumeRatio,
      headlineRatioText,
      detailText,
    },
  };
}

/** Maps logZoom (0..100) to approximate physical view span in kilometers (10^4 to 10^24 km) */
export function logZoomToScaleKm(logZoom: number): number {
  const clamped = Math.max(0, Math.min(100, logZoom));
  const exponent = 4 + (clamped / 100) * 20;
  return Math.pow(10, exponent);
}

export function scaleKmToLogZoom(scaleKm: number): number {
  if (scaleKm <= 1e4) return 0;
  const exp = Math.log10(scaleKm);
  return Math.max(0, Math.min(100, ((exp - 4) / 20) * 100));
}

export function formatScaleSpan(logZoom: number): string {
  const km = logZoomToScaleKm(logZoom);
  const ly = km / LIGHT_YEAR_KM;
  const au = km / AU_KM;
  if (ly >= 1e9) return `${(ly / 1e9).toFixed(1)} Gly`;
  if (ly >= 1e6) return `${(ly / 1e6).toFixed(1)} Mly`;
  if (ly >= 1e3) return `${(ly / 1e3).toFixed(1)} kly`;
  if (ly >= 0.5) return `${ly.toFixed(1)} ly`;
  if (au >= 0.2) return `${au.toFixed(1)} AU`;
  return `${formatCompactScientific(km, 1)} km`;
}

export function logZoomToRegime(logZoom: number): ScaleRegime {
  for (let i = SCALE_REGIMES.length - 1; i >= 0; i--) {
    if (logZoom >= SCALE_REGIMES[i].minZoom) {
      return SCALE_REGIMES[i];
    }
  }
  return SCALE_REGIMES[0];
}

export function filterCatalog(
  catalog: CelestialObject[],
  query: string,
  category: CelestialCategory | 'all' = 'all',
): CelestialObject[] {
  const q = query.trim().toLowerCase();
  return catalog.filter((obj) => {
    if (category !== 'all' && obj.category !== category) return false;
    if (!q) return true;
    return (
      obj.name.toLowerCase().includes(q) ||
      obj.designation.toLowerCase().includes(q) ||
      obj.category.toLowerCase().includes(q) ||
      (obj.constellation && obj.constellation.toLowerCase().includes(q)) ||
      obj.tags.some((t) => t.toLowerCase().includes(q))
    );
  });
}

export type StarTourFilter = 'stars' | 'planets' | 'blackholes' | 'nebulae' | 'galaxies' | 'all';

export function getStarTourQueue(
  catalog: CelestialObject[],
  filter: StarTourFilter = 'stars',
): CelestialObject[] {
  const filtered = catalog.filter((obj) => {
    if (filter === 'stars') return obj.category === 'star';
    if (filter === 'planets') return obj.category === 'planet';
    if (filter === 'blackholes') return obj.category === 'blackhole';
    if (filter === 'nebulae') return obj.category === 'supernova' || obj.category === 'nebula';
    if (filter === 'galaxies') return obj.category === 'galaxy' || obj.category === 'cosmic';
    return true;
  });

  return [...filtered].sort((a, b) => a.distanceLy - b.distanceLy);
}

export function hasInternalStructure(obj: CelestialObject): boolean {
  return Boolean(obj.internalLayers && obj.internalLayers.length >= 2);
}

