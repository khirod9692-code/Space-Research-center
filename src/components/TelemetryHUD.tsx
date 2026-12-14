import React, { useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Globe,
  GraduationCap,
  Layers,
  Navigation,
  X,
} from 'lucide-react';
import { getPreviewImageForObject } from '../engine/assetUrls';
import { CelestialObject, TelemetryReadout } from '../types/astronomy';
import { hasInternalStructure } from '../utils/astronomyMath';

interface TelemetryHUDProps {
  object: CelestialObject;
  telemetry: TelemetryReadout;
  isBookmarked: boolean;
  isWarping: boolean;
  interiorMode: boolean;
  hiddenOnMobile?: boolean;
  onFlyTo: (id: string) => void;
  onCompareWithEarth: (obj: CelestialObject) => void;
  onToggleInterior: () => void;
  onToggleBookmark: (id: string) => void;
  onClose?: () => void;
}

export const TelemetryHUD: React.FC<TelemetryHUDProps> = ({
  object,
  telemetry,
  isBookmarked,
  isWarping,
  interiorMode,
  hiddenOnMobile = false,
  onFlyTo,
  onCompareWithEarth,
  onToggleInterior,
  onToggleBookmark,
  onClose,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );
  const [layersExpanded, setLayersExpanded] = useState<boolean>(false);
  const [imgFailed, setImgFailed] = useState(false);

  React.useEffect(() => {
    setImgFailed(false);
    setLayersExpanded(false);
  }, [object.id]);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = (e: MediaQueryListEvent) => setCollapsed(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const previewImg = getPreviewImageForObject(object);
  const supportsInterior = hasInternalStructure(object);
  const showLayersList =
    supportsInterior && (interiorMode || layersExpanded) && Boolean(object.internalLayers?.length);

  return (
    <aside
      aria-label={`Telemetry for ${object.name}`}
      className={`${
        hiddenOnMobile ? 'hidden sm:block' : 'block'
      } custom-scroll pointer-events-auto fixed bottom-12 left-3 right-3 z-20 max-h-[62vh] overflow-y-auto rounded-xl border border-slate-800/90 bg-[#0B0F19]/92 shadow-2xl sm:top-4 sm:right-4 sm:bottom-auto sm:left-auto sm:w-[376px] sm:max-h-[calc(100vh-140px)]`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-800/80 px-3.5 py-2.5 sm:px-4 sm:py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: object.colorHex }}
              aria-hidden="true"
            />
            <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-50 truncate">
              {object.name}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400 truncate">
            <span>{object.designation}</span>
            {object.constellation && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{object.constellation}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleBookmark(object.id)}
            aria-label={isBookmarked ? `Remove ${object.name} bookmark` : `Bookmark ${object.name}`}
            className={`inline-flex min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center rounded-lg p-1.5 transition-colors cursor-pointer ${
              isBookmarked
                ? 'text-amber-400 bg-amber-500/15'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
            }`}
          >
            <Bookmark className="h-4 w-4" fill={isBookmarked ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand telemetry card' : 'Collapse telemetry card'}
            className="inline-flex min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          >
            {collapsed ? (
              <ChevronUp className="h-4 w-4 sm:rotate-180" />
            ) : (
              <ChevronDown className="h-4 w-4 sm:rotate-180" />
            )}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Dismiss telemetry card"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer sm:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {collapsed ? (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
          <div className="font-mono text-[11px] text-slate-300 tabular-nums truncate">
            <span>{telemetry.diameter.primaryText}</span>
            <span aria-hidden="true"> · </span>
            <span className="text-amber-300">{telemetry.lightTravelTimeText}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onFlyTo(object.id)}
              aria-label={`Fly to ${object.name}`}
              className="min-h-[40px] rounded-md bg-cyan-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 cursor-pointer"
            >
              Warp
            </button>
            {supportsInterior && (
              <button
                type="button"
                onClick={onToggleInterior}
                aria-label={interiorMode ? `Show outside of ${object.name}` : `Inspect inside 3D structure of ${object.name}`}
                className={`min-h-[40px] rounded-md border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  interiorMode
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                    : 'border-slate-700 bg-slate-900 text-cyan-300'
                }`}
              >
                Inside 3D
              </button>
            )}
            <button
              type="button"
              onClick={() => onCompareWithEarth(object)}
              aria-label={`Compare ${object.name} size with Earth`}
              className="min-h-[40px] rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-300 cursor-pointer"
            >
              Compare
            </button>
          </div>
        </div>
      ) : (
        <div className="p-3.5 sm:p-4 space-y-3.5">
          {previewImg && !imgFailed && (
            <div className="overflow-hidden rounded-lg border border-slate-800/90 bg-slate-950">
              <img
                src={previewImg}
                alt={`${object.name} observatory view`}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-24 w-full object-cover object-center"
              />
            </div>
          )}

          <p className="text-xs leading-relaxed text-slate-300">{object.summary}</p>

          {/* Primary Actions */}
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onFlyTo(object.id)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 focus-visible:outline-2 focus-visible:outline-cyan-400 whitespace-nowrap cursor-pointer"
              >
                <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{isWarping ? 'Warping...' : 'Fly To / Warp'}</span>
              </button>

              {supportsInterior ? (
                <button
                  type="button"
                  onClick={onToggleInterior}
                  aria-pressed={interiorMode}
                  className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    interiorMode
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30'
                      : 'border-cyan-500/45 bg-slate-900 text-cyan-300 hover:border-cyan-400 hover:text-white'
                  }`}
                >
                  <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{interiorMode ? 'Outside Surface' : 'Inside 3D Structure'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onCompareWithEarth(object)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/12 px-3 py-2 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap cursor-pointer"
                >
                  <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Compare Earth</span>
                </button>
              )}
            </div>

            {supportsInterior && (
              <button
                type="button"
                onClick={() => onCompareWithEarth(object)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/12 px-4 py-2 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap cursor-pointer"
              >
                <Globe className="h-4 w-4" aria-hidden="true" />
                <span>Compare Size with Earth</span>
              </button>
            )}
          </div>

          {/* 3D Internal Cutaway Layers Legend (appears automatically when zoomed inside/under or toggled) */}
          {supportsInterior && (
            <div
              className={`rounded-lg border p-2.5 transition-colors ${
                interiorMode
                  ? 'border-cyan-500/55 bg-cyan-950/30'
                  : 'border-slate-800/90 bg-slate-900/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                  {interiorMode ? '3D Cutaway Active · Real Core Layers' : 'Real Internal 3D Layers'}
                </span>
                {!interiorMode && (
                  <button
                    type="button"
                    onClick={() => setLayersExpanded((v) => !v)}
                    className="text-[11px] font-medium text-slate-300 hover:text-cyan-300 cursor-pointer"
                  >
                    {layersExpanded ? 'Hide Layers' : 'View Layers'}
                  </button>
                )}
              </div>

              {showLayersList && object.internalLayers && (
                <div className="mt-2 space-y-1.5 border-t border-slate-800/80 pt-2">
                  {object.internalLayers.map((layer) => (
                    <div
                      key={layer.name}
                      className="flex items-start justify-between gap-2 text-[11px]"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <span
                          className="mt-1 h-2.5 w-2.5 rounded-sm shrink-0 border border-white/20"
                          style={{ backgroundColor: layer.colorHex }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-100 leading-tight">{layer.name}</div>
                          <div className="text-[10px] text-slate-400 leading-tight">
                            {layer.stateOrMaterial}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-amber-300 tabular-nums shrink-0">
                        {layer.temperatureNote}
                      </span>
                    </div>
                  ))}
                  <p className="pt-1 text-[10px] text-slate-400">
                    Tip: Orbit around the cut wedge or zoom in/out with scroll or pinch to inspect each shell.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Real-Time Distance, Diameter, Weightage & Metals Grid */}
          <div className="grid grid-cols-2 gap-2.5 border-y border-slate-800/80 py-3">
            <div>
              <div className="text-[11px] font-medium text-slate-400">Exact Diameter</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                {telemetry.diameter.primaryText}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                {telemetry.diameter.kmText}
              </div>
              {object.id !== 'earth' && (
                <div className="font-mono text-[11px] text-cyan-400/90 tabular-nums truncate">
                  {telemetry.earthComparison.detailText}
                </div>
              )}
            </div>

            <div>
              <div className="text-[11px] font-medium text-slate-400">Light-Travel Time</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-amber-300 tabular-nums">
                {telemetry.lightTravelTimeText}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                {object.temperatureK ? `${object.temperatureK.toLocaleString('en-US')} K` : object.spectralClass}
              </div>
            </div>

            <div className="col-span-2 pt-2 border-t border-slate-800/60">
              <div className="text-[11px] font-medium text-slate-400">Real Distance from Earth</div>
              <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-xs tabular-nums">
                <div className="text-slate-100">{telemetry.distanceFromEarth.kmText}</div>
                <div className="text-cyan-300">{telemetry.distanceFromEarth.auText}</div>
                <div className="text-slate-300">{telemetry.distanceFromEarth.lyText}</div>
                <div className="text-slate-400">{telemetry.distanceFromEarth.pcText}</div>
              </div>
            </div>

            <div className="col-span-2 pt-2 border-t border-slate-800/60 space-y-1.5">
              <div className="text-[11px] font-medium text-slate-400">Weightage (Mass) & Gravity</div>
              <div className="font-mono text-xs font-medium text-slate-100 tabular-nums">
                {object.massDescription}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-300 tabular-nums">
                <span className="text-amber-300">{object.gravityText}</span>
                <span className="text-slate-400">{object.metallicityOrDensity}</span>
              </div>
            </div>
          </div>

          {/* Elements & Metals Composition */}
          {object.composition.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-400">Elements & Metal Composition</span>
                <span className="font-mono text-[10px] text-slate-400 tabular-nums">100% total</span>
              </div>

              <div
                className="flex h-2 w-full overflow-hidden rounded-full bg-slate-900"
                role="img"
                aria-label={`Composition of ${object.name}`}
              >
                {object.composition.map((item) => (
                  <div
                    key={item.element}
                    style={{
                      width: `${Math.max(item.percentage, 2)}%`,
                      backgroundColor: item.colorHex,
                    }}
                    title={`${item.element}: ${item.percentage}%`}
                  />
                ))}
              </div>

              <div className="space-y-1">
                {object.composition.map((item) => (
                  <div
                    key={item.element}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="flex items-center gap-1.5 text-slate-300 truncate">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: item.colorHex }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.element}</span>
                    </span>
                    <span className="font-mono text-slate-200 tabular-nums shrink-0">
                      {item.percentage}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Student Space Explorer Key Fact */}
          <div className="rounded-r-lg border-l-2 border-cyan-400 bg-slate-900/75 py-2 pl-3 pr-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
              <GraduationCap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Student Space Guide</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-200">{object.studentFact}</p>
          </div>
        </div>
      )}
    </aside>
  );
};
