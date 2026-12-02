import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

/**
 * Shared Semantic Palette — matches the user's Goodnotes scheme across ALL formulas,
 * numerical substitutions, SVGs, and 3D canvases.
 */
export const NOTE_COLORS = {
  world: '#15803d',       // Green: P_W, board corners, world axes, input 3D coordinates
  worldBg: '#dcfce7',
  camera: '#1d4ed8',      // Blue: P_C, camera axes, forward depth Z_C, camera-space directions
  cameraBg: '#dbeafe',
  image: '#7e22ce',       // Purple: normalized coords, measured pixels, projected pixels
  imageBg: '#f3e8ff',
  intrinsics: '#b45309',  // Amber: K, focal lengths, principal point
  intrinsicsBg: '#fef3c7',
  translation: '#c2410c', // Orange: origin-to-origin arrow, translation column
  translationBg: '#ffedd5',
  neutral: '#334155',     // Operators & inactive terms
  muted: '#64748b',
  paperBg: '#fbf8f1',
  paperCard: '#fffefb',
  paperGrid: '#dfd7c6',
} as const;

/** Compact color + shape legend so math is readable with or without color alone */
export function SemanticColorLegend() {
  const items = [
    { label: 'World / Board (W)', shape: '■', color: 'text-[#15803d] bg-[#dcfce7] border-[#86efac]' },
    { label: 'Camera (C, Zc)', shape: '▲', color: 'text-[#1d4ed8] bg-[#dbeafe] border-[#93c5fd]' },
    { label: 'Image (px / norm)', shape: '●', color: 'text-[#7e22ce] bg-[#f3e8ff] border-[#d8b4fe]' },
    { label: 'Intrinsics (K)', shape: '◆', color: 'text-[#b45309] bg-[#fef3c7] border-[#fcd34d]' },
    { label: 'Translation (t)', shape: '→', color: 'text-[#c2410c] bg-[#ffedd5] border-[#fdba74]' },
  ];
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
      <span className="text-stone-500 mr-0.5 uppercase tracking-wide text-[10px]">Color Key:</span>
      {items.map((it) => (
        <span
          key={it.label}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${it.color}`}
        >
          <span aria-hidden="true">{it.shape}</span>
          {it.label}
        </span>
      ))}
    </div>
  );
}

/** Expandable Derivation block — keeps pages calm & notebook-readable */
export function ExpandableDerivation({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-[#dfd7c6] bg-[#faf6ec] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-2.5 flex items-center justify-between text-left text-xs font-bold text-stone-700 hover:bg-[#f3ecdd] transition cursor-pointer"
      >
        <span>{title}</span>
        {open ? <ChevronDown className="w-4 h-4 text-stone-500" /> : <ChevronRight className="w-4 h-4 text-stone-500" />}
      </button>
      {open && <div className="px-4 pb-4 pt-2 border-t border-[#e5decb] space-y-2.5 text-xs text-stone-700">{children}</div>}
    </div>
  );
}

/** Reusable Knowns -> Formula -> Substitution -> Check card for worked examples */
export function WorkedExampleBox({
  title,
  knowns,
  formula,
  substitution,
  check,
}: {
  title: string;
  knowns: React.ReactNode;
  formula: React.ReactNode;
  substitution: React.ReactNode;
  check: React.ReactNode;
}) {
  return (
    <div className="paper-card rounded-2xl p-5 space-y-4">
      <h4 className="text-base font-bold text-stone-900">{title}</h4>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3.5 space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">1. Knowns</div>
          <div className="text-stone-800">{knowns}</div>
        </div>
        <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3.5 space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">2. Formula</div>
          <div className="text-stone-800">{formula}</div>
        </div>
        <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3.5 space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">3. Substitution</div>
          <div className="text-stone-800">{substitution}</div>
        </div>
        <div className="rounded-xl bg-[#eef8f0] border border-[#bbf7d0] p-3.5 space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#15803d]">4. Check</div>
          <div className="text-stone-800">{check}</div>
        </div>
      </div>
    </div>
  );
}
