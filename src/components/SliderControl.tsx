import React from 'react';

interface SliderControlProps {
  label: React.ReactNode;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  accent?: 'world' | 'camera' | 'image' | 'intrinsics' | 'translation' | 'sky' | 'amber' | 'emerald' | 'violet' | 'rose';
  onChange: (v: number) => void;
  quickButtons?: { label: string; value: number }[];
  decimals?: number;
}

const ACCENT_MAP: Record<string, { slider: string; badge: string }> = {
  world: { slider: 'slider-world', badge: 'text-[#15803d] bg-[#dcfce7] border-[#86efac]' },
  emerald: { slider: 'slider-emerald', badge: 'text-[#15803d] bg-[#dcfce7] border-[#86efac]' },
  camera: { slider: 'slider-camera', badge: 'text-[#1d4ed8] bg-[#dbeafe] border-[#93c5fd]' },
  sky: { slider: 'slider-camera', badge: 'text-[#1d4ed8] bg-[#dbeafe] border-[#93c5fd]' },
  image: { slider: 'slider-image', badge: 'text-[#7e22ce] bg-[#f3e8ff] border-[#d8b4fe]' },
  violet: { slider: 'slider-violet', badge: 'text-[#7e22ce] bg-[#f3e8ff] border-[#d8b4fe]' },
  intrinsics: { slider: 'slider-intrinsics', badge: 'text-[#b45309] bg-[#fef3c7] border-[#fcd34d]' },
  amber: { slider: 'slider-amber', badge: 'text-[#b45309] bg-[#fef3c7] border-[#fcd34d]' },
  translation: { slider: 'slider-translation', badge: 'text-[#c2410c] bg-[#ffedd5] border-[#fdba74]' },
  rose: { slider: 'slider-rose', badge: 'text-[#be123c] bg-[#ffe4e6] border-[#fda4af]' },
};

export function SliderControl({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  accent = 'camera',
  onChange,
  quickButtons,
  decimals = 0,
}: SliderControlProps) {
  const style = ACCENT_MAP[accent] ?? ACCENT_MAP.camera;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-stone-700 flex items-center gap-1.5">{label}</span>
        <span className={`font-mono px-2 py-0.5 rounded-md border text-[11px] font-bold ${style.badge}`}>
          {value.toFixed(decimals)}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className={`w-full ${style.slider}`}
      />
      {quickButtons && quickButtons.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {quickButtons.map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={() => onChange(btn.value)}
              className="px-2 py-0.5 text-[10px] font-mono font-semibold rounded-md bg-[#f5efe2] hover:bg-[#ebe2cf] text-stone-700 border border-[#ded5c3] transition cursor-pointer"
            >
              {btn.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
