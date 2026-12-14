import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CELESTIAL_CATALOG, getObjectById } from './data/celestialCatalog';
import { UniverseScene } from './engine/UniverseScene';
import { ControlDock } from './components/ControlDock';
import { SearchAndBookmarks } from './components/SearchAndBookmarks';
import { StarMapTourPanel } from './components/StarMapTourPanel';
import { TelemetryHUD } from './components/TelemetryHUD';
import { VirtualJoystick } from './components/VirtualJoystick';
import { CompareEarthModal } from './components/CompareEarthModal';
import { CelestialObject, FlightInput, SpectrumMode } from './types/astronomy';
import {
  StarTourFilter,
  calculateTelemetry,
  getStarTourQueue,
  hasInternalStructure,
} from './utils/astronomyMath';

const BOOKMARKS_KEY = 'src_space_research_bookmarks_v1';
const DEFAULT_BOOKMARKS = ['earth', 'saturn', 'sagittarius-a', 'm87-star', 'crab-nebula', 'andromeda'];

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const universeRef = useRef<UniverseScene | null>(null);

  const [selectedId, setSelectedId] = useState<string>('earth');
  const [showHudCard, setShowHudCard] = useState<boolean>(true);
  const [logZoom, setLogZoom] = useState<number>(23);
  const [spectrumMode, setSpectrumMode] = useState<SpectrumMode>('visible');
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [timeSpeed, setTimeSpeed] = useState<number>(0.05);
  const [simulationYears, setSimulationYears] = useState<number>(0);
  const [interiorMode, setInteriorMode] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );

  // 3D Star Map & "Visit All Objects" tour state
  const [starMapOpen, setStarMapOpen] = useState<boolean>(false);
  const [tourFilter, setTourFilter] = useState<StarTourFilter>('stars');
  const [tourActive, setTourActive] = useState<boolean>(false);
  const [tourIndex, setTourIndex] = useState<number>(1); // Starts on Proxima Centauri (index 1 after Sun)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = (e: MediaQueryListEvent) => setDockCollapsed(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const [showFlightPad, setShowFlightPad] = useState<boolean>(false);
  const [warpState, setWarpState] = useState<{ active: boolean; targetName?: string }>({
    active: false,
  });
  const [compareTarget, setCompareTarget] = useState<CelestialObject | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const [bookmarks, setBookmarks] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(BOOKMARKS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_BOOKMARKS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks));
    } catch {
      // Ignore storage errors
    }
  }, [bookmarks]);

  const tourQueue = useMemo(
    () => getStarTourQueue(CELESTIAL_CATALOG, tourFilter),
    [tourFilter],
  );

  // Keep simulationYears synced for telemetry display while running
  useEffect(() => {
    if (isPaused) return;
    const id = window.setInterval(() => {
      setSimulationYears((prev) => prev + timeSpeed * 0.25);
    }, 250);
    return () => window.clearInterval(id);
  }, [isPaused, timeSpeed]);

  // Mount Three.js UniverseScene once
  useEffect(() => {
    if (!canvasMountRef.current) return;
    const scene = new UniverseScene(canvasMountRef.current, {
      onSelectObject: (id) => {
        setSelectedId(id);
        setShowHudCard(true);
      },
      onLogZoomChange: (z) => setLogZoom(z),
      onWarpStateChange: (active, targetName) => setWarpState({ active, targetName }),
      onInteriorModeChange: (active) => setInteriorMode(active),
      onWebGLError: (msg) => setWebglError(msg),
    });
    universeRef.current = scene;

    return () => {
      scene.dispose();
      universeRef.current = null;
    };
  }, []);

  // Keyboard shortcut 'H' to toggle dock collapse
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key.toLowerCase() === 'h') {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Sync simulation controls to Three.js engine
  useEffect(() => {
    universeRef.current?.setSpectrumMode(spectrumMode);
  }, [spectrumMode]);

  useEffect(() => {
    universeRef.current?.setSimulationState(isPaused, timeSpeed);
  }, [isPaused, timeSpeed]);

  const handleZoomChange = useCallback((nextZoom: number, recenterRegime = false) => {
    setLogZoom(nextZoom);
    universeRef.current?.setLogZoom(nextZoom, recenterRegime);
  }, []);

  const handleEpochScrub = useCallback(
    (years: number) => {
      setSimulationYears(years);
      universeRef.current?.setSimulationState(isPaused, timeSpeed, years);
    },
    [isPaused, timeSpeed],
  );

  const handleSelectAndFly = useCallback((id: string) => {
    setSelectedId(id);
    setShowHudCard(true);
    setInteriorMode(false);
    universeRef.current?.flyTo(id);
  }, []);

  const handleToggleInterior = useCallback(() => {
    const current = getObjectById(selectedId);
    if (!current || !hasInternalStructure(current)) return;
    const next = !interiorMode;
    setInteriorMode(next);
    if (next) {
      // Ensure star map overview is exited if inspecting a Solar System body inside
      if (current.scaleTier === 0 && starMapOpen) {
        setStarMapOpen(false);
        setTourActive(false);
        universeRef.current?.setStarMapMode(false);
      }
      if (typeof window !== 'undefined' && window.innerWidth < 640) {
        setStarMapOpen(false);
        setDockCollapsed(true);
        setShowHudCard(true);
      }
    }
    universeRef.current?.setInteriorCutaway(next, true);
  }, [selectedId, interiorMode, starMapOpen]);

  const handleToggleStarMap = useCallback(() => {
    setStarMapOpen((prev) => {
      const next = !prev;
      universeRef.current?.setStarMapMode(next, next);
      if (next && typeof window !== 'undefined' && window.innerWidth < 640) {
        setDockCollapsed(true);
      }
      if (!next) {
        setTourActive(false);
      }
      return next;
    });
  }, []);

  const handleCloseStarMap = useCallback(() => {
    setStarMapOpen(false);
    setTourActive(false);
    universeRef.current?.setStarMapMode(false);
  }, []);

  const handleOverviewMap = useCallback(() => {
    setTourActive(false);
    universeRef.current?.setStarMapMode(true, true);
  }, []);

  const visitQueueIndex = useCallback(
    (index: number) => {
      if (tourQueue.length === 0) return;
      const wrapped = ((index % tourQueue.length) + tourQueue.length) % tourQueue.length;
      const target = tourQueue[wrapped];
      setTourIndex(wrapped);
      if (target.scaleTier > 0) {
        universeRef.current?.setStarMapMode(true, false);
      } else {
        universeRef.current?.setStarMapMode(false, false);
      }
      handleSelectAndFly(target.id);
    },
    [tourQueue, handleSelectAndFly],
  );

  const handleToggleTour = useCallback(() => {
    if (tourQueue.length === 0) return;
    setTourActive((prev) => {
      const next = !prev;
      if (next) {
        const startIdx = tourIndex % tourQueue.length;
        const target = tourQueue[startIdx];
        if (target.scaleTier > 0) {
          universeRef.current?.setStarMapMode(true, false);
        } else {
          universeRef.current?.setStarMapMode(false, false);
        }
        handleSelectAndFly(target.id);
      }
      return next;
    });
  }, [tourQueue, tourIndex, handleSelectAndFly]);

  // Auto-advance through all objects when tourActive is enabled
  useEffect(() => {
    if (!tourActive || !starMapOpen || tourQueue.length === 0) return;
    const id = window.setInterval(() => {
      setTourIndex((prev) => {
        const nextIdx = (prev + 1) % tourQueue.length;
        const nextObj = tourQueue[nextIdx];
        if (nextObj) {
          setSelectedId(nextObj.id);
          setShowHudCard(true);
          setInteriorMode(false);
          universeRef.current?.setStarMapMode(nextObj.scaleTier > 0, false);
          universeRef.current?.flyTo(nextObj.id);
        }
        return nextIdx;
      });
    }, 4800);
    return () => window.clearInterval(id);
  }, [tourActive, starMapOpen, tourQueue]);

  const handleToggleBookmark = useCallback((id: string) => {
    setBookmarks((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  const handleFlightInput = useCallback((input: FlightInput) => {
    universeRef.current?.setFlightInput(input);
  }, []);

  const earthObj = useMemo(() => getObjectById('earth'), []);
  const selectedObject = useMemo(
    () => getObjectById(selectedId) ?? CELESTIAL_CATALOG[0],
    [selectedId],
  );

  const telemetry = useMemo(
    () => calculateTelemetry(selectedObject, simulationYears, earthObj),
    [selectedObject, simulationYears, earthObj],
  );

  const compareTelemetry = useMemo(
    () =>
      compareTarget
        ? calculateTelemetry(compareTarget, simulationYears, earthObj)
        : null,
    [compareTarget, simulationYears, earthObj],
  );

  const isMobileDockOpen = !dockCollapsed;

  return (
    <main
      data-selected={selectedObject.id}
      data-spectrum={spectrumMode}
      data-warping={warpState.active ? 'true' : 'false'}
      data-starmap={starMapOpen ? 'true' : 'false'}
      data-interior={interiorMode ? 'true' : 'false'}
      data-zoom={Math.round(logZoom)}
      className="relative h-screen w-screen overflow-hidden bg-[#06080E]"
    >
      {/* Dedicated Isolated WebGL Container with native pinch/drag handling */}
      <div
        ref={canvasMountRef}
        data-testid="universe-viewport"
        className="absolute inset-0 h-full w-full cursor-crosshair touch-none select-none"
      />

      {/* Graceful WebGL Fallback Banner if context lost */}
      {webglError && (
        <div className="fixed inset-x-4 top-20 z-50 mx-auto max-w-md rounded-xl border border-amber-500/40 bg-[#0B0F19] p-4 text-center text-xs text-amber-300">
          {webglError}
        </div>
      )}

      {/* Warp Transit Banner */}
      {warpState.active && warpState.targetName && (
        <div className="pointer-events-none fixed top-[120px] sm:top-20 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-cyan-500/50 bg-[#0B0F19]/92 px-4 py-1.5 font-mono text-xs font-medium text-cyan-300 shadow-lg whitespace-nowrap">
          Engaging Warp Drive · Destination: {warpState.targetName}
        </div>
      )}

      {/* Top-Left Search, Show 3D Map & Bookmarks */}
      <SearchAndBookmarks
        selectedId={selectedObject.id}
        bookmarks={bookmarks}
        starMapOpen={starMapOpen}
        onToggleStarMap={handleToggleStarMap}
        onSelectAndFly={(id) => {
          setTourActive(false);
          handleSelectAndFly(id);
        }}
        onToggleBookmark={handleToggleBookmark}
      />

      {/* 3D Space Explorer & Visit All Objects Tour */}
      <StarMapTourPanel
        open={starMapOpen}
        queue={tourQueue}
        filter={tourFilter}
        onFilterChange={(nextFilter) => {
          setTourFilter(nextFilter);
          setTourActive(false);
          setTourIndex(0);
        }}
        selectedObject={selectedObject}
        tourActive={tourActive}
        tourIndex={tourIndex}
        interiorMode={interiorMode}
        onToggleTour={handleToggleTour}
        onPrevStop={() => {
          setTourActive(false);
          visitQueueIndex(tourIndex - 1);
        }}
        onNextStop={() => {
          setTourActive(false);
          visitQueueIndex(tourIndex + 1);
        }}
        onVisitObject={(obj, idx) => {
          setTourActive(false);
          setTourIndex(idx);
          universeRef.current?.setStarMapMode(obj.scaleTier > 0, false);
          handleSelectAndFly(obj.id);
        }}
        onToggleInterior={handleToggleInterior}
        onOpenFullDetails={() => {
          setStarMapOpen(false);
          setTourActive(false);
          setShowHudCard(true);
        }}
        onOverviewMap={handleOverviewMap}
        onClose={handleCloseStarMap}
      />

      {/* Selected Object Telemetry HUD (auto-yields on mobile when 3D Star Map or Controls sheet is open) */}
      {showHudCard && (
        <TelemetryHUD
          object={selectedObject}
          telemetry={telemetry}
          isBookmarked={bookmarks.includes(selectedObject.id)}
          isWarping={warpState.active && warpState.targetName === selectedObject.name}
          interiorMode={interiorMode}
          hiddenOnMobile={starMapOpen || isMobileDockOpen}
          onFlyTo={(id) => universeRef.current?.flyTo(id)}
          onCompareWithEarth={(obj) => setCompareTarget(obj)}
          onToggleInterior={handleToggleInterior}
          onToggleBookmark={handleToggleBookmark}
          onClose={() => setShowHudCard(false)}
        />
      )}

      {/* Optional On-Screen Virtual Flight Joystick */}
      {showFlightPad && <VirtualJoystick onChange={handleFlightInput} />}

      {/* Collapsible Bottom Control Dock */}
      <ControlDock
        collapsed={dockCollapsed}
        onToggleCollapse={() => {
          setDockCollapsed((prev) => {
            const next = !prev;
            if (!next && typeof window !== 'undefined' && window.innerWidth < 640) {
              setStarMapOpen(false);
              setTourActive(false);
              universeRef.current?.setStarMapMode(false);
            }
            return next;
          });
        }}
        logZoom={logZoom}
        onZoomChange={handleZoomChange}
        spectrumMode={spectrumMode}
        onSpectrumChange={setSpectrumMode}
        isPaused={isPaused}
        onTogglePause={() => setIsPaused((p) => !p)}
        timeSpeed={timeSpeed}
        onTimeSpeedChange={(s) => {
          setTimeSpeed(s);
          if (isPaused) setIsPaused(false);
        }}
        simulationYears={simulationYears}
        onEpochScrub={handleEpochScrub}
        showFlightPad={showFlightPad}
        onToggleFlightPad={() => setShowFlightPad((f) => !f)}
      />

      {/* Side-by-Side 3D Earth Comparison Modal */}
      {compareTarget && compareTelemetry && (
        <CompareEarthModal
          target={compareTarget}
          telemetry={compareTelemetry}
          onClose={() => setCompareTarget(null)}
        />
      )}
    </main>
  );
}
