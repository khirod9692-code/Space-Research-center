import test from 'node:test';
import assert from 'node:assert/strict';
import { CELESTIAL_CATALOG, getObjectById } from '../data/celestialCatalog';
import {
  AU_KM,
  LIGHT_YEAR_KM,
  calculateTelemetry,
  computeOrbitalPositionAu,
  computeSupernovaDiameterKm,
  filterCatalog,
  formatLightTravelTime,
  getStarTourQueue,
  hasInternalStructure,
  logZoomToRegime,
  logZoomToScaleKm,
  scaleKmToLogZoom,
} from './astronomyMath';

test('Sun telemetry reports ~109x diameter and ~1.3M x volume vs Earth', () => {
  const sun = getObjectById('sun');
  const earth = getObjectById('earth');
  assert.ok(sun && earth);

  const telemetry = calculateTelemetry(sun, 0, earth);
  assert.ok(telemetry.earthComparison.diameterRatio > 108 && telemetry.earthComparison.diameterRatio < 110);
  assert.ok(telemetry.earthComparison.volumeRatio > 1_250_000 && telemetry.earthComparison.volumeRatio < 1_350_000);
  assert.ok(Math.abs(telemetry.distanceFromEarth.km - AU_KM) / AU_KM < 0.01);
  assert.match(telemetry.lightTravelTimeText, /8 min/);
});

test('Earth reference telemetry reports 0 distance and 1.0x ratio', () => {
  const earth = getObjectById('earth');
  assert.ok(earth);

  const telemetry = calculateTelemetry(earth, 0, earth);
  assert.equal(telemetry.distanceFromEarth.km, 0);
  assert.equal(telemetry.earthComparison.diameterRatio, 1);
  assert.equal(telemetry.earthComparison.volumeRatio, 1);
});

test('Light-travel time formatting covers seconds, minutes, years, and Gyr', () => {
  assert.match(formatLightTravelTime(299_792.458 * 8.5), /8\.5 s/);
  assert.match(formatLightTravelTime(AU_KM), /8 min/);
  assert.match(formatLightTravelTime(4.2465 * LIGHT_YEAR_KM), /4\.25 yr/);
  assert.match(formatLightTravelTime(2_537_000 * LIGHT_YEAR_KM), /2\.54 Myr/);
  assert.match(formatLightTravelTime(46_500_000_000 * LIGHT_YEAR_KM), /46\.50 Gyr/);
});

test('Orbital position updates smoothly over simulation years', () => {
  const earth = getObjectById('earth');
  assert.ok(earth);
  const p0 = computeOrbitalPositionAu(earth, 0);
  const pHalf = computeOrbitalPositionAu(earth, 0.5);
  assert.ok(Math.abs(p0.x - 1) < 1e-6);
  assert.ok(Math.abs(pHalf.x + 1) < 1e-6);
});

test('Supernova remnant expands forward in cosmic time', () => {
  const crab = getObjectById('crab-nebula');
  assert.ok(crab);
  const d0 = computeSupernovaDiameterKm(crab, 0);
  const dFuture = computeSupernovaDiameterKm(crab, 500);
  assert.ok(dFuture > d0);
});

test('Logarithmic zoom conversions are invertible and map to valid regimes', () => {
  for (const z of [0, 20, 45, 70, 85, 98]) {
    const km = logZoomToScaleKm(z);
    const back = scaleKmToLogZoom(km);
    assert.ok(Math.abs(back - z) < 1e-6);
  }
  assert.equal(logZoomToRegime(5).id, 'planetary');
  assert.equal(logZoomToRegime(25).id, 'solar-system');
  assert.equal(logZoomToRegime(48).id, 'interstellar');
  assert.equal(logZoomToRegime(66).id, 'galactic');
  assert.equal(logZoomToRegime(82).id, 'local-group');
  assert.equal(logZoomToRegime(96).id, 'cosmic-web');
});

test('Catalog search locates Betelgeuse, Crab Nebula, Andromeda, UY Scuti, and black holes', () => {
  assert.equal(filterCatalog(CELESTIAL_CATALOG, 'betelgeuse')[0]?.id, 'betelgeuse');
  assert.equal(filterCatalog(CELESTIAL_CATALOG, 'crab')[0]?.id, 'crab-nebula');
  assert.equal(filterCatalog(CELESTIAL_CATALOG, 'andromeda')[0]?.id, 'andromeda');
  assert.equal(filterCatalog(CELESTIAL_CATALOG, 'uy scuti')[0]?.id, 'uy-scuti');
  assert.equal(filterCatalog(CELESTIAL_CATALOG, 'ton 618')[0]?.id, 'ton-618');
  assert.equal(filterCatalog(CELESTIAL_CATALOG, '', 'supernova').length, 2);
  assert.equal(filterCatalog(CELESTIAL_CATALOG, '', 'blackhole').length, 4);
});

test('Star tour queue covers stars, planets, blackholes, nebulae, and galaxies sorted by distance', () => {
  const stars = getStarTourQueue(CELESTIAL_CATALOG, 'stars');
  assert.equal(stars.length, 8);
  assert.equal(stars[0]?.id, 'sun');
  assert.equal(stars[1]?.id, 'proxima-centauri');

  const planets = getStarTourQueue(CELESTIAL_CATALOG, 'planets');
  assert.equal(planets.length, 8);
  assert.equal(planets[0]?.id, 'earth');

  const blackholes = getStarTourQueue(CELESTIAL_CATALOG, 'blackholes');
  assert.equal(blackholes.length, 4);
  assert.deepEqual(
    blackholes.map((b) => b.id),
    ['cygnus-x1', 'sagittarius-a', 'm87-star', 'ton-618'],
  );

  for (let i = 1; i < blackholes.length; i++) {
    assert.ok(blackholes[i].distanceLy >= blackholes[i - 1].distanceLy);
  }
  assert.equal(getStarTourQueue(CELESTIAL_CATALOG, 'all').length, CELESTIAL_CATALOG.length);
});

test('Every catalog object has mass, composition summing ~100%, and student educational notes', () => {
  for (const obj of CELESTIAL_CATALOG) {
    assert.ok(obj.massDescription.length > 5, `${obj.id} missing massDescription`);
    assert.ok(obj.gravityText.length > 5, `${obj.id} missing gravityText`);
    assert.ok(obj.metallicityOrDensity.length > 5, `${obj.id} missing metallicityOrDensity`);
    assert.ok(obj.studentFact.length > 10, `${obj.id} missing studentFact`);
    assert.ok(obj.composition.length >= 2, `${obj.id} needs >=2 composition items`);
    const sum = obj.composition.reduce((acc, c) => acc + c.percentage, 0);
    assert.ok(Math.abs(sum - 100) <= 0.5, `${obj.id} composition sum ${sum} != 100`);
  }

  assert.equal(hasInternalStructure(getObjectById('earth')!), true);
  assert.equal(hasInternalStructure(getObjectById('jupiter')!), true);
  assert.equal(hasInternalStructure(getObjectById('sun')!), true);
  assert.equal(hasInternalStructure(getObjectById('ton-618')!), false);
});
