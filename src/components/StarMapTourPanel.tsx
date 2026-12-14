import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  GraduationCap,
  Layers,
  Maximize2,
  Navigation,
  Pause,
  Play,
  X,
} from 'lucide-react';
import { CelestialObject } from '../types/astronomy';
import {
  StarTourFilter,
  formatCompactScientific,
  hasInternalStructure,
} from '../utils/astronomyMath';

interface StarMapTourPanelProps {
  open: boolean;
  queue: CelestialObject[];
  filter: StarTourFilter;
  onFilterChange: (filter: StarTourFilter) => void;
  selectedObject: CelestialObject;
  tourActive: boolean;
  tourIndex: number;
  interiorMode: boolean;
  onToggleTour: () => void;
  onPrevStop: () => void;
  onNextStop: () => void;
  onVisitObject: (obj: CelestialObject, index: number) => void;
  onToggleInterior: () => void;
  onOpenFullDetails?: () => void;
  onOverviewMap: () => void;
  onClose: () => void;
}

const FILTER_TABS: { id: StarTourFilter; label: string }[] = [
  { id: 'stars', label: 'Stars' },
  { id: 'planets', label: 'Planets' },
  { id: 'blackholes', label: 'Black Holes' },
  { id: 'nebulae', label: 'Nebulae' },
  { id: 'galaxies', label: 'Galaxies' },
  { id: 'all', label: 'All Objects' },
];

function getTourActionLabel(filter: StarTourFilter, active: boolean): string {
  if (active) return 'Pause Tour';
  switch (filter) {
    case 'stars':
      return 'Visit All Stars';
    case 'planets':
      return 'Visit All Planets';
    case 'blackholes':
      return 'Visit All Black Holes';
    case 'nebulae':
      return 'Visit All Nebulae';
    case 'galaxies':
      return 'Visit All Galaxies';
    default:
      return 'Visit All Objects';
  }
}

function formatTourDistance(obj: CelestialObject): string {
  if (obj.id === 'earth') return 'Origin · 0 ly';
  if (obj.scaleTier === 0) {
    const au = obj.distanceLy * 63241.077;
    return `${au.toFixed(2)} AU`;
  }
  return `${formatCompactScientific(obj.distanceLy, 2)} ly`;
}

export const StarMapTourPanel: React.FC<StarMapTourPanelProps> = ({
  open,
  queue,
  filter,
  onFilterChange,
  selectedObject,
  tourActive,
  tourIndex,
  interiorMode,
  onToggleTour,
  onPrevStop,
  onNextStop,
  onVisitObject,
  onToggleInterior,
  onOpenFullDetails,
  onOverviewMap,
  onClose,
}) => {
  if (!open) return null;

  const safeIndex = queue.length > 0 ? tourIndex % queue.length : 0;
  const activeInQueue = queue.find((o) => o.id === selectedObject.id) ?? queue[safeIndex] ?? selectedObject;
  const supportsInterior = hasInternalStructure(activeInQueue);

  return (
    <section
      aria-label="3D Star Map and Visit All Objects Tour"
      className="pointer-events-auto fixed bottom-12 left-3 right-3 z-20 flex max-h-[54vh] flex-col rounded-xl border border-cyan-500/40 bg-[#0B0F19]/95 shadow-2xl sm:top-[132px] sm:left-4 sm:right-auto sm:bottom-auto sm:w-[475px] sm:max-h-[calc(100vh-250px)]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-3.5 py-2.5 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-cyan-400 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-50 truncate">
              3D Space Tour
            </h2>
          </div>
          <p className="text-[11px] text-slate-400 truncate">
            Earth-centered 3D globe · Visit stars, planets &amp; black holes
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOverviewMap}
            className="min-h-[40px] sm:min-h-[34px] rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:border-cyan-500/50 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Overview Map
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close 3D Star Map"
            className="inline-flex min-h-[40px] min-w-[40px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Visit All Objects Auto-Tour Controls */}
      <div className="border-b border-slate-800/80 bg-slate-950/65 px-3.5 py-2 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleTour}
            disabled={queue.length === 0}
            className={`inline-flex min-h-[44px] sm:min-h-[38px] flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tourActive
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
            }`}
          >
            {tourActive ? (
              <>
                <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{getTourActionLabel(filter, true)}</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{getTourActionLabel(filter, false)}</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onPrevStop}
              disabled={queue.length === 0}
              aria-label="Previous stop in tour"
              className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onNextStop}
              disabled={queue.length === 0}
              aria-label="Next stop in tour"
              className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-slate-300 tabular-nums">
          <span className="truncate">
            Stop {safeIndex + 1} of {queue.length}
            <span aria-hidden="true"> · </span>
            <span className="text-cyan-300 font-semibold">{activeInQueue.name}</span>
          </span>
          <span className="text-amber-300 shrink-0">{formatTourDistance(activeInQueue)}</span>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-800/80 px-3 py-1.5 shrink-0">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onFilterChange(tab.id)}
              className={`min-h-[36px] sm:min-h-[30px] rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/45'
                  : 'text-slate-400 hover:text-slate-100 border border-transparent hover:bg-slate-800/60'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Body: Active Student Science Card + Directory List */}
      <div className="custom-scroll flex-1 overflow-y-auto">
        {/* Active Visited Object Student Science Brief */}
        <div className="border-b border-slate-800/80 bg-slate-900/55 px-3.5 py-2.5 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: activeInQueue.colorHex }}
                  aria-hidden="true"
                />
                <span className="font-display text-sm font-bold text-slate-50 truncate">
                  {activeInQueue.name}
                </span>
                <span className="font-mono text-[11px] text-amber-300 tabular-nums shrink-0">
                  · {formatTourDistance(activeInQueue)}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                {activeInQueue.designation}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {supportsInterior && (
                <button
                  type="button"
                  onClick={onToggleInterior}
                  aria-pressed={interiorMode}
                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                    interiorMode
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-cyan-500/40 bg-slate-900 text-cyan-300 hover:border-cyan-400'
                  }`}
                >
                  <Layers className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{interiorMode ? 'Outside' : 'Inside 3D'}</span>
                </button>
              )}
              {onOpenFullDetails && (
                <button
                  type="button"
                  onClick={onOpenFullDetails}
                  aria-label={`Open full details for ${activeInQueue.name}`}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-500/50 sm:hidden cursor-pointer"
                >
                  <Maximize2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Full Card</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
            <div className="min-w-0">
              <span className="text-slate-400">Weightage: </span>
              <span className="font-mono text-slate-100 tabular-nums">
                {activeInQueue.massDescription}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400">Gravity: </span>
              <span className="font-mono text-amber-300 tabular-nums">
                {activeInQueue.gravityText}
              </span>
            </div>
            <div className="col-span-2 min-w-0">
              <span className="text-slate-400">Metals &amp; Density: </span>
              <span className="font-mono text-cyan-300 tabular-nums">
                {activeInQueue.metallicityOrDensity}
              </span>
            </div>
          </div>

          {activeInQueue.composition.length > 0 && (
            <div className="space-y-1">
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-950">
                {activeInQueue.composition.map((el) => (
                  <div
                    key={el.element}
                    style={{
                      width: `${Math.max(el.percentage, 2)}%`,
                      backgroundColor: el.colorHex,
                    }}
                    title={`${el.element}: ${el.percentage}%`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-300">
                {activeInQueue.composition.slice(0, 3).map((el) => (
                  <span key={el.element} className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: el.colorHex }}
                      aria-hidden="true"
                    />
                    <span>{el.element}:</span>
                    <span className="text-slate-100">{el.percentage}%</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-start gap-1.5 text-[11px] leading-snug text-slate-200">
            <GraduationCap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" aria-hidden="true" />
            <span>{activeInQueue.studentFact}</span>
          </div>
        </div>

        {/* Ordered Directory */}
        <div className="divide-y divide-slate-800/60 px-2 py-1">
          {queue.map((obj, idx) => {
            const isCurrent = obj.id === selectedObject.id;
            return (
              <div
                key={obj.id}
                className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition-colors ${
                  isCurrent ? 'bg-cyan-500/12' : 'hover:bg-slate-800/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onVisitObject(obj, idx)}
                  className="flex flex-1 items-center gap-2.5 text-left min-w-0 min-h-[44px] cursor-pointer"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: obj.colorHex }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-100 truncate">
                        {obj.name}
                      </span>
                      <span className="font-mono text-[11px] text-amber-300 tabular-nums shrink-0">
                        {formatTourDistance(obj)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      <span>{obj.spectralClass}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{obj.massDescription.split('·')[0].trim()}</span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onVisitObject(obj, idx)}
                  aria-label={`Visit ${obj.name}`}
                  className={`inline-flex min-h-[40px] sm:min-h-[32px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    isCurrent
                      ? 'bg-cyan-500 text-slate-950'
                      : 'border border-slate-700/80 bg-slate-900 text-cyan-300 hover:border-cyan-500/50'
                  }`}
                >
                  <Navigation className="h-3 w-3" aria-hidden="true" />
                  <span>Visit</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
