export type CelestialCategory =
  | 'planet'
  | 'star'
  | 'supernova'
  | 'nebula'
  | 'blackhole'
  | 'galaxy'
  | 'cosmic';

export type SpectrumMode = 'visible' | 'infrared' | 'xray';

export type ScaleRegimeId =
  | 'planetary'
  | 'solar-system'
  | 'interstellar'
  | 'galactic'
  | 'local-group'
  | 'cosmic-web';

export interface ScaleRegime {
  id: ScaleRegimeId;
  label: string;
  minZoom: number;
  maxZoom: number;
  defaultZoom: number;
  scaleDescription: string;
}

export interface ElementComposition {
  element: string;
  percentage: number;
  colorHex: string;
}

export interface InternalLayer {
  name: string;
  radiusRatio: number;
  colorHex: string;
  stateOrMaterial: string;
  temperatureNote: string;
}

export interface CelestialObject {
  id: string;
  name: string;
  designation: string;
  category: CelestialCategory;
  constellation?: string;
  /** Physical diameter in kilometers at epoch J2000 (epoch 0) */
  diameterKm: number;
  /** True astrophysical distance from Earth in light-years (for non-solar objects) */
  distanceLy: number;
  /** True astrophysical distance from Sun in AU (for solar system objects) */
  semiMajorAxisAu?: number;
  /** Orbital period in Earth years (for solar system objects) */
  orbitalPeriodYears?: number;
  /** Initial orbital phase angle in radians */
  orbitalPhaseRad?: number;
  /** Orbital inclination in degrees */
  orbitalInclinationDeg?: number;
  /** Supernova / nebula expansion speed in km/s */
  expansionSpeedKmS?: number;
  /** Surface or effective temperature in Kelvin */
  temperatureK?: number;
  /** Spectral type or morphological class */
  spectralClass: string;
  /** Visual primary hex color */
  colorHex: string;
  /** Secondary accent hex color (bands, rings, filaments) */
  secondaryColorHex: string;
  /** Has planetary rings (e.g. Saturn, Uranus) */
  hasRings?: boolean;
  /** Has bipolar relativistic plasma jets (e.g. M87*, TON 618) */
  hasRelativisticJet?: boolean;
  /** Scale tier (0: Solar System, 1: Interstellar/Nebula, 2: Galactic/Local Group, 3: Cosmic Web) */
  scaleTier: 0 | 1 | 2 | 3;
  /** Optimal logZoom (0-100) when warping to this target */
  targetZoom: number;
  /** Normalized 3D position anchor inside its scale tier */
  scenePosition: [number, number, number];
  /** Visual radius in its tier's scene coordinates */
  visualRadius: number;
  /** Concise scientific summary */
  summary: string;
  /** Student-friendly mass / weightage summary */
  massDescription: string;
  /** Surface gravity or gravitational field description */
  gravityText: string;
  /** Metallicity ([Fe/H]) or bulk density / Schwarzschild readout */
  metallicityOrDensity: string;
  /** Elemental, metal, and matter breakdown */
  composition: ElementComposition[];
  /** Real 3D internal layers visible when zooming inside/under the body */
  internalLayers?: InternalLayer[];
  /** Bite-sized student science takeaway */
  studentFact: string;
  /** Search tags */
  tags: string[];
}

export interface TelemetryReadout {
  diameter: {
    kmText: string;
    solarRadiiText: string;
    lightYearsText: string;
    primaryText: string;
  };
  distanceFromEarth: {
    km: number;
    kmText: string;
    auText: string;
    lyText: string;
    pcText: string;
    primaryText: string;
  };
  lightTravelTimeText: string;
  earthComparison: {
    diameterRatio: number;
    volumeRatio: number;
    headlineRatioText: string;
    detailText: string;
  };
}

export interface FlightInput {
  forward: number; // -1 to 1
  right: number;   // -1 to 1
  up: number;      // -1 to 1
}
