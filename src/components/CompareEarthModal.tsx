import React, { useEffect, useRef, useState } from 'react';
import { Globe, Scale, X } from 'lucide-react';
import { EarthComparisonScene } from '../engine/EarthComparisonScene';
import { CelestialObject, TelemetryReadout } from '../types/astronomy';

interface CompareEarthModalProps {
  target: CelestialObject;
  telemetry: TelemetryReadout;
  onClose: () => void;
}

export const CompareEarthModal: React.FC<CompareEarthModalProps> = ({
  target,
  telemetry,
  onClose,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<EarthComparisonScene | null>(null);
  const [trueScale, setTrueScale] = useState(true);

  useEffect(() => {
    if (!mountRef.current) return;
    const compScene = new EarthComparisonScene(mountRef.current, target);
    sceneRef.current = compScene;
    return () => {
      compScene.dispose();
      sceneRef.current = null;
    };
  }, [target]);

  useEffect(() => {
    sceneRef.current?.setTrueScaleMode(trueScale);
  }, [trueScale]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-earth-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 sm:p-6"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-y-auto rounded-2xl border border-slate-800 bg-[#0B0F19] shadow-2xl">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
              <h2
                id="compare-earth-title"
                className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-50"
              >
                Scale Comparison · Earth vs. {target.name}
              </h2>
            </div>
            <p className="mt-0.5 font-mono text-xs text-amber-300 tabular-nums">
              {telemetry.earthComparison.headlineRatioText} · {telemetry.earthComparison.detailText}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5">
              <button
                type="button"
                onClick={() => setTrueScale(true)}
                className={`inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  trueScale ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                <span>True Scale</span>
              </button>
              <button
                type="button"
                onClick={() => setTrueScale(false)}
                className={`min-h-[38px] sm:min-h-[32px] rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  !trueScale ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                Inspection Scale
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close scale comparison"
              className="inline-flex min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 3D Side-by-Side Viewport */}
        <div className="relative h-[260px] sm:h-[420px] w-full shrink-0 bg-[#070A12]">
          <div
            ref={mountRef}
            data-testid="earth-comparison-canvas"
            className="h-full w-full touch-none select-none"
          />

          {/* Side-by-Side Reference Callouts */}
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-end justify-between gap-4">
            <div className="rounded-lg border border-slate-800/90 bg-[#0B0F19]/92 px-3 py-2">
              <div className="text-[11px] font-medium text-cyan-400">Reference · Earth</div>
              <div className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
                12,742 km
              </div>
              <div className="font-mono text-[11px] text-slate-400 tabular-nums">1.00× Earth</div>
            </div>

            <div className="rounded-lg border border-slate-800/90 bg-[#0B0F19]/92 px-3 py-2 text-right">
              <div className="text-[11px] font-medium text-amber-400">Target · {target.name}</div>
              <div className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
                {telemetry.diameter.primaryText}
              </div>
              <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                {telemetry.diameter.kmText}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Note */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-5 py-3 text-xs text-slate-400">
          <span>Drag to orbit both 3D bodies · Scroll to zoom</span>
          {trueScale && telemetry.earthComparison.diameterRatio > 40 && (
            <span className="text-amber-300">
              Note: At true scale, Earth is marked by a cyan beacon beside {target.name}. Switch to Inspection Scale to examine surface detail.
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
