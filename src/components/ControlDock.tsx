import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Gamepad2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { SCALE_REGIMES } from '../data/celestialCatalog';
import { SpectrumMode } from '../types/astronomy';
import { formatScaleSpan, logZoomToRegime } from '../utils/astronomyMath';

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  logZoom: number;
  onZoomChange: (zoom: number, recenterRegime?: boolean) => void;
  spectrumMode: SpectrumMode;
  onSpectrumChange: (mode: SpectrumMode) => void;
  isPaused: boolean;
  onTogglePause: () => void;
  timeSpeed: number;
  onTimeSpeedChange: (speed: number) => void;
  simulationYears: number;
  onEpochScrub: (years: number) => void;
  showFlightPad: boolean;
  onToggleFlightPad: () => void;
}

const SPECTRUM_OPTIONS: { id: SpectrumMode; label: string }[] = [
  { id: 'visible', label: 'Visible' },
  { id: 'infrared', label: 'Infrared (JWST)' },
  { id: 'xray', label: 'X-Ray' },
];

const SPEED_OPTIONS = [
  { label: '1×', value: 0.05 },
  { label: '100×', value: 1.5 },
  { label: '10k×', value: 18 },
];

export const ControlDock: React.FC<ControlDockProps> = ({
  collapsed,
  onToggleCollapse,
  logZoom,
  onZoomChange,
  spectrumMode,
  onSpectrumChange,
  isPaused,
  onTogglePause,
  timeSpeed,
  onTimeSpeedChange,
  simulationYears,
  onEpochScrub,
  showFlightPad,
  onToggleFlightPad,
}) => {
  const activeRegime = logZoomToRegime(logZoom);
  const scaleSpan = formatScaleSpan(logZoom);

  return (
    <div className="pointer-events-none fixed bottom-3 left-1/2 z-20 -translate-x-1/2 w-[min(940px,95vw)] flex flex-col items-center">
      {/* Collapse / Expand Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        className="pointer-events-auto mb-1 inline-flex min-h-[36px] sm:min-h-[30px] items-center gap-1.5 rounded-t-lg rounded-b-md border border-slate-800/90 bg-[#0B0F19]/92 px-3 py-1 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {!collapsed && (
        <section
          aria-label="Mission controls"
          className="pointer-events-auto w-full max-h-[58vh] overflow-y-auto rounded-xl border border-slate-800/90 bg-[#0B0F19]/95 px-3.5 py-3 shadow-2xl space-y-2.5"
        >
          {/* Row 1: Logarithmic Scale Regimes + Zoom Slider */}
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {SCALE_REGIMES.map((regime) => {
                const isActive = activeRegime.id === regime.id;
                return (
                  <button
                    key={regime.id}
                    type="button"
                    onClick={() => onZoomChange(regime.defaultZoom, true)}
                    className={`min-h-[38px] sm:min-h-[32px] rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/45'
                        : 'text-slate-400 hover:text-slate-100 border border-transparent hover:bg-slate-800/60'
                    }`}
                  >
                    {regime.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 min-w-[220px] lg:w-[300px]">
              <label htmlFor="log-zoom-slider" className="text-xs text-slate-400 whitespace-nowrap shrink-0">
                Scale
              </label>
              <input
                id="log-zoom-slider"
                type="range"
                min={0}
                max={100}
                step={0.2}
                value={logZoom}
                onChange={(e) => onZoomChange(Number(e.target.value))}
                className="telemetry-slider w-full"
              />
              <span className="font-mono text-xs font-semibold text-cyan-300 tabular-nums whitespace-nowrap shrink-0 w-16 text-right">
                {scaleSpan}
              </span>
            </div>
          </div>

          {/* Row 2: Spectrum Switcher + Cosmic Time + Flight Pad */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800/80 pt-2.5">
            {/* Spectrum Mode Switcher */}
            <div className="flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <div className="flex items-center rounded-lg bg-slate-900/90 p-0.5 border border-slate-800">
                {SPECTRUM_OPTIONS.map((spec) => (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => onSpectrumChange(spec.id)}
                    className={`min-h-[36px] sm:min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      spectrumMode === spec.id
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {spec.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Cosmic Time Slider */}
            <div className="flex flex-1 items-center gap-2 min-w-[220px]">
              <button
                type="button"
                onClick={onTogglePause}
                aria-label={isPaused ? 'Play cosmic simulation' : 'Pause cosmic simulation'}
                className="inline-flex min-h-[38px] min-w-[38px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900 p-1.5 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 cursor-pointer shrink-0"
              >
                {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              </button>

              <div className="flex items-center rounded-lg bg-slate-900/90 p-0.5 border border-slate-800 shrink-0">
                {SPEED_OPTIONS.map((sp) => (
                  <button
                    key={sp.label}
                    type="button"
                    onClick={() => onTimeSpeedChange(sp.value)}
                    className={`rounded px-2 py-1 font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                      Math.abs(timeSpeed - sp.value) < 0.01
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>

              <label htmlFor="cosmic-time-slider" className="sr-only">
                Cosmic Time Epoch
              </label>
              <input
                id="cosmic-time-slider"
                type="range"
                min={-100}
                max={1000}
                step={1}
                value={Math.max(-100, Math.min(1000, simulationYears))}
                onChange={(e) => onEpochScrub(Number(e.target.value))}
                className="telemetry-slider amber w-full"
              />

              <span className="font-mono text-xs text-amber-300 tabular-nums whitespace-nowrap shrink-0 w-20 text-right">
                {simulationYears >= 0 ? `+${simulationYears.toFixed(1)}` : simulationYears.toFixed(1)} yr
              </span>

              <button
                type="button"
                onClick={() => onEpochScrub(0)}
                aria-label="Reset cosmic epoch to J2000"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Flight Pilot Joystick Toggle */}
            <button
              type="button"
              onClick={onToggleFlightPad}
              aria-pressed={showFlightPad}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showFlightPad
                  ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300'
                  : 'border-slate-700/80 bg-slate-900 text-slate-300 hover:text-white'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Flight Stick</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
