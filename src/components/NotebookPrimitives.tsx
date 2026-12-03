import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Eye, EyeOff, SkipForward } from 'lucide-react';

/**
 * Shared Semantic Palette — matches the user's Goodnotes scheme across ALL formulas,
 * numerical substitutions, SVGs, and 3D canvases.
 */
export const NOTE_COLORS = {
  world: '#15803d',       // Green: P_W, board corners, world axes, input 3D coordinates
  worldBg: '#dcfce7',
  camera: '#1d4ed8',      // Blue: P_C, camera axes, forward depth Z_C, camera-space directions
  cameraBg: '#dbeafe',
  image: '#7e22ce',       // Purple: measured/projected pixels (u, v)
  imageNorm: '#9333ea',   // Lighter purple shade for normalized coords (u_bar, v_bar)
  imageBg: '#f3e8ff',
  intrinsics: '#b45309',  // Gold/Amber: K, focal lengths, principal point
  intrinsicsBg: '#fef3c7',
  translation: '#c2410c', // Orange: origin-to-origin arrow, translation column, residual arrow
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
    { label: 'Image (norm ū,v̄ / px u,v)', shape: '●', color: 'text-[#7e22ce] bg-[#f3e8ff] border-[#d8b4fe]' },
    { label: 'Intrinsics (K)', shape: '◆', color: 'text-[#b45309] bg-[#fef3c7] border-[#fcd34d]' },
    { label: 'Translation (t) / Residual (r)', shape: '→', color: 'text-[#c2410c] bg-[#ffedd5] border-[#fdba74]' },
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

/**
 * Reusable Knowns -> Formula -> Substitute & Calculate -> Check card for worked examples.
 * Supports step-by-step practice reveal so you can try each next step before revealing it!
 */
export function WorkedExampleBox({
  title,
  knowns,
  formula,
  substitution,
  check,
  defaultStepByStep = false,
}: {
  title: string;
  knowns: React.ReactNode;
  formula: React.ReactNode;
  substitution: React.ReactNode;
  check: React.ReactNode;
  defaultStepByStep?: boolean;
}) {
  const [revealedCount, setRevealedCount] = useState<number>(defaultStepByStep ? 1 : 4);

  const steps: { id: number; label: string; content: React.ReactNode; isCheck?: boolean }[] = [
    { id: 1, label: '1. Knowns', content: knowns },
    { id: 2, label: '2. Formula', content: formula },
    { id: 3, label: '3. Substitute & Calculate', content: substitution },
    { id: 4, label: '4. Check', content: check, isCheck: true },
  ];

  const isStepping = revealedCount < 4;

  return (
    <div className="paper-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-base font-bold text-stone-900">{title}</h4>
        <div className="flex items-center gap-1.5">
          {isStepping ? (
            <>
              <button
                type="button"
                onClick={() => setRevealedCount((c) => Math.min(4, c + 1))}
                className="px-2.5 py-1 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <SkipForward className="w-3 h-3" /> Reveal Step {revealedCount + 1}/4
              </button>
              <button
                type="button"
                onClick={() => setRevealedCount(4)}
                className="px-2.5 py-1 rounded-lg bg-[#f8f4ea] hover:bg-[#eee7d8] border border-[#dcd2bc] text-stone-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Eye className="w-3 h-3" /> Show All
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setRevealedCount(1)}
              className="px-2.5 py-1 rounded-lg bg-[#f8f4ea] hover:bg-[#eee7d8] border border-[#dcd2bc] text-stone-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <EyeOff className="w-3 h-3" /> Practice Step-by-Step
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {steps.map((st) => {
          const visible = st.id <= revealedCount;
          return (
            <div
              key={st.id}
              className={`rounded-xl border p-3.5 space-y-1.5 transition ${
                st.isCheck
                  ? 'bg-[#eef8f0] border-[#bbf7d0]'
                  : 'bg-[#f8f4ea] border-[#e5decb]'
              }`}
            >
              <div
                className={`text-[11px] font-bold uppercase tracking-wider ${
                  st.isCheck ? 'text-[#15803d]' : 'text-stone-500'
                }`}
              >
                {st.label}
              </div>
              {visible ? (
                <div className="text-stone-800">{st.content}</div>
              ) : (
                <button
                  type="button"
                  onClick={() => setRevealedCount(st.id)}
                  className="w-full py-3 rounded-lg border border-dashed border-[#c7bca5] bg-[#fffefb]/70 hover:bg-[#fffefb] text-stone-600 font-semibold text-xs transition cursor-pointer"
                >
                  Try this step on paper first, then click to reveal →
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
