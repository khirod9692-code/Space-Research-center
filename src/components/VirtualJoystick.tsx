import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { FlightInput } from '../types/astronomy';

interface VirtualJoystickProps {
  onChange: (input: FlightInput) => void;
}

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({ onChange }) => {
  const padRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [vertical, setVertical] = useState(0);
  const activePointer = useRef<number | null>(null);
  const maxRadius = 38;

  const emit = (nx: number, ny: number, vert: number) => {
    onChange({
      right: nx,
      forward: -ny,
      up: vert,
    });
  };

  const updateFromPointer = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy });
    emit(dx / maxRadius, dy / maxRadius, vertical);
  };

  const resetStick = () => {
    activePointer.current = null;
    setKnob({ x: 0, y: 0 });
    emit(0, 0, vertical);
  };

  const handleVert = (dir: number) => {
    setVertical(dir);
    emit(knob.x / maxRadius, knob.y / maxRadius, dir);
  };

  return (
    <div
      aria-label="Spacecraft flight controls"
      className="pointer-events-auto fixed bottom-36 left-4 z-20 flex items-end gap-2.5 rounded-xl border border-slate-800/90 bg-[#0B0F19]/92 p-3 shadow-2xl sm:bottom-32"
    >
      <div className="flex flex-col items-center gap-1.5">
        <div
          ref={padRef}
          role="slider"
          aria-label="Flight direction stick"
          aria-valuetext="Directional thruster control"
          tabIndex={0}
          onPointerDown={(e) => {
            activePointer.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (activePointer.current === e.pointerId) {
              updateFromPointer(e.clientX, e.clientY);
            }
          }}
          onPointerUp={resetStick}
          onPointerCancel={resetStick}
          className="relative h-24 w-24 rounded-full border border-slate-700/90 bg-slate-950/90 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          {/* Crosshair guides */}
          <div className="pointer-events-none absolute inset-x-3 top-1/2 h-px bg-slate-800" />
          <div className="pointer-events-none absolute inset-y-3 left-1/2 w-px bg-slate-800" />

          {/* Movable thumbstick */}
          <div
            style={{
              transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
            }}
            className="pointer-events-none absolute left-1/2 top-1/2 h-9 w-9 rounded-full border border-cyan-400/70 bg-cyan-500/25 shadow-md"
          />
        </div>
        <span className="font-mono text-[10px] text-slate-400">WASD / Drag</span>
      </div>

      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          aria-label="Ascend camera (E)"
          onPointerDown={() => handleVert(1)}
          onPointerUp={() => handleVert(0)}
          onPointerLeave={() => handleVert(0)}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900 text-slate-200 hover:border-cyan-500/60 hover:text-cyan-300 active:bg-cyan-500/20 cursor-pointer"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Descend camera (Q)"
          onPointerDown={() => handleVert(-1)}
          onPointerUp={() => handleVert(0)}
          onPointerLeave={() => handleVert(0)}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900 text-slate-200 hover:border-cyan-500/60 hover:text-cyan-300 active:bg-cyan-500/20 cursor-pointer"
        >
          <ArrowDown className="h-4 w-4" />
        </button>
        <span className="text-center font-mono text-[10px] text-slate-400">Q / E</span>
      </div>
    </div>
  );
};
