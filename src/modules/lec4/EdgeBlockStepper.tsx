import { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Grid3x3,
  Paintbrush,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import { WorkedExampleBox } from '../../components/NotebookPrimitives';

type EdgeOp = 'sobel' | 'prewitt' | 'laplacian';
type GridPreset = 'square' | 'diagonal' | 'noisy_square';
type OutputView = 'mag' | 'gx' | 'gy' | 'binary';

const PRESET_GRIDS: Record<GridPreset, { label: string; grid: number[][] }> = {
  square: {
    label: 'Bright Square (Vertical + Horizontal Edges)',
    grid: [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 100, 100, 100, 100, 0, 0, 0],
      [0, 0, 0, 100, 100, 100, 100, 0, 0, 0],
      [0, 0, 0, 100, 100, 100, 100, 0, 0, 0],
      [0, 0, 0, 100, 100, 100, 100, 0, 0, 0],
      [0, 0, 0, 100, 100, 100, 100, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    ],
  },
  diagonal: {
    label: 'Diagonal Triangle (45° Edge + Corners)',
    grid: [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 100, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 100, 100, 0, 0, 0, 0, 0, 0],
      [0, 0, 100, 100, 100, 0, 0, 0, 0, 0],
      [0, 0, 100, 100, 100, 100, 0, 0, 0, 0],
      [0, 0, 100, 100, 100, 100, 100, 0, 0, 0],
      [0, 0, 100, 100, 100, 100, 100, 100, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    ],
  },
  noisy_square: {
    label: 'Square + Noise Spike (Shows Threshold Role!)',
    grid: [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 60, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 100, 100, 100, 100, 0, 0, 0],
      [0, 0, 0, 100, 100, 100, 100, 0, 0, 0],
      [0, 0, 0, 100, 100, 100, 100, 0, 0, 0],
      [0, 0, 0, 100, 40, 100, 100, 0, 0, 0],
      [0, 0, 0, 100, 100, 100, 100, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 70, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    ],
  },
};

const KERNEL_SETS: Record<
  EdgeOp,
  { name: string; gx: number[][]; gy?: number[][]; isLaplacian?: boolean }
> = {
  sobel: {
    name: 'Sobel (3×3)',
    gx: [
      [-1, 0, 1],
      [-2, 0, 2],
      [-1, 0, 1],
    ],
    gy: [
      [-1, -2, -1],
      [0, 0, 0],
      [1, 2, 1],
    ],
  },
  prewitt: {
    name: 'Prewitt (3×3)',
    gx: [
      [-1, 0, 1],
      [-1, 0, 1],
      [-1, 0, 1],
    ],
    gy: [
      [-1, -1, -1],
      [0, 0, 0],
      [1, 1, 1],
    ],
  },
  laplacian: {
    name: 'Laplacian (2nd Deriv)',
    gx: [
      [0, 1, 0],
      [1, -4, 1],
      [0, 1, 0],
    ],
    isLaplacian: true,
  },
};

function sampleClamp(grid: number[][], r: number, c: number): number {
  const rr = Math.max(0, Math.min(grid.length - 1, r));
  const cc = Math.max(0, Math.min(grid[0].length - 1, c));
  return grid[rr][cc];
}

function evalKernel(grid: number[][], r: number, c: number, k: number[][]): number {
  let acc = 0;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      acc += sampleClamp(grid, r + dr, c + dc) * k[dr + 1][dc + 1];
    }
  }
  return acc;
}

/**
 * Block-by-block 10x10 edge detection visualizer matching the Box/Gaussian stepper:
 * click or animate a 3x3 block across every pixel, see Gx, Gy, ||∇I||, angle θ,
 * and watch the detected edge map fill up cell by cell!
 */
export function EdgeBlockStepper() {
  const [preset, setPreset] = useState<GridPreset>('square');
  const [grid, setGrid] = useState<number[][]>(() =>
    PRESET_GRIDS.square.grid.map((row) => [...row]),
  );
  const [paintMode, setPaintMode] = useState<boolean>(false);
  const [edgeOp, setEdgeOp] = useState<EdgeOp>('sobel');
  const [outView, setOutView] = useState<OutputView>('mag');
  const [threshold, setThreshold] = useState<number>(180);

  // Active 3x3 block center (starts right on the vertical edge of the square so it immediately shows +400!)
  const [selR, setSelR] = useState<number>(4);
  const [selC, setSelC] = useState<number>(3);
  const [stepping, setStepping] = useState<boolean>(false);

  const loadPreset = (p: GridPreset) => {
    setStepping(false);
    setPreset(p);
    setGrid(PRESET_GRIDS[p].grid.map((row) => [...row]));
    if (p === 'diagonal') {
      setSelR(4);
      setSelC(4);
    } else {
      setSelR(4);
      setSelC(3);
    }
  };

  // Auto-slide red 3x3 block across interior rows 1..8, cols 1..8
  useEffect(() => {
    if (!stepping) return;
    const id = window.setInterval(() => {
      setSelC((prevC) => {
        if (prevC < 8) return prevC + 1;
        setSelR((prevR) => (prevR < 8 ? prevR + 1 : 1));
        return 1;
      });
    }, 520);
    return () => window.clearInterval(id);
  }, [stepping]);

  const opSpec = KERNEL_SETS[edgeOp];

  // Compute full 10x10 Gx, Gy, Magnitude, Angle, and Edge decision map
  const computed = useMemo(() => {
    const cells: {
      gx: number;
      gy: number;
      mag: number;
      angleDeg: number;
      isEdge: boolean;
    }[][] = [];
    for (let r = 0; r < 10; r++) {
      const row: {
        gx: number;
        gy: number;
        mag: number;
        angleDeg: number;
        isEdge: boolean;
      }[] = [];
      for (let c = 0; c < 10; c++) {
        const gx = evalKernel(grid, r, c, opSpec.gx);
        const gy = opSpec.gy ? evalKernel(grid, r, c, opSpec.gy) : 0;
        const mag = opSpec.isLaplacian ? Math.abs(gx) : Math.hypot(gx, gy);
        const angleDeg = opSpec.isLaplacian ? 0 : (Math.atan2(gy, gx) * 180) / Math.PI;
        row.push({
          gx,
          gy,
          mag,
          angleDeg,
          isEdge: mag >= threshold,
        });
      }
      cells.push(row);
    }
    return cells;
  }, [grid, opSpec, threshold]);

  const cur = computed[selR][selC];

  // Extract 3x3 patch and element-wise products for the active block
  const patchDetail = useMemo(() => {
    const patch: number[][] = [];
    const prodX: number[][] = [];
    const prodY: number[][] = [];
    for (let dr = -1; dr <= 1; dr++) {
      const pRow: number[] = [];
      const xRow: number[] = [];
      const yRow: number[] = [];
      for (let dc = -1; dc <= 1; dc++) {
        const pix = sampleClamp(grid, selR + dr, selC + dc);
        pRow.push(pix);
        xRow.push(pix * opSpec.gx[dr + 1][dc + 1]);
        yRow.push(opSpec.gy ? pix * opSpec.gy[dr + 1][dc + 1] : 0);
      }
      patch.push(pRow);
      prodX.push(xRow);
      prodY.push(yRow);
    }
    return { patch, prodX, prodY };
  }, [grid, selR, selC, opSpec]);

  // Human-readable plain-English diagnosis for the currently selected 3x3 block!
  const blockDiagnosis = useMemo(() => {
    if (!cur.isEdge) {
      if (cur.mag < 1) {
        return {
          badge: 'FLAT REGION → NO EDGE',
          reason:
            'All 9 pixels under the red block have the SAME brightness! Because edge kernels have opposite + and − weights summing to 0, everything cancels to 0.',
        };
      }
      return {
        badge: 'WEAK RESPONSE (< T) → IGNORED',
        reason: `Gradient strength ${cur.mag.toFixed(0)} is below your threshold T = ${threshold}, so this block is suppressed (helps ignore tiny noise!).`,
      };
    }
    if (opSpec.isLaplacian) {
      return {
        badge: cur.gx > 0 ? 'EDGE SIDE (+ Laplacian) ✓' : 'EDGE SIDE (− Laplacian) ✓',
        reason:
          'The 2nd derivative shoots positive on the dark side of a cliff and negative on the bright side — the exact edge sits at the zero-crossing between + and −!',
      };
    }
    const ax = Math.abs(cur.gx);
    const ay = Math.abs(cur.gy);
    if (ax > 2.2 * ay) {
      return {
        badge: 'VERTICAL EDGE DETECTED ✓',
        reason: `Huge left-vs-right brightness jump (G_x = ${cur.gx}) while top-vs-bottom is tiny (G_y = ${cur.gy}) → gradient points horizontally, so the edge runs VERTICALLY!`,
      };
    }
    if (ay > 2.2 * ax) {
      return {
        badge: 'HORIZONTAL EDGE DETECTED ✓',
        reason: `Huge top-vs-bottom brightness jump (G_y = ${cur.gy}) while left-vs-right is tiny (G_x = ${cur.gx}) → gradient points vertically, so the edge runs HORIZONTALLY!`,
      };
    }
    return {
      badge: 'CORNER / DIAGONAL EDGE DETECTED ✓',
      reason: `BOTH G_x = ${cur.gx} and G_y = ${cur.gy} are strong! The brightness jumps diagonally, so ∇I points at ${cur.angleDeg.toFixed(0)}° (perpendicular to the diagonal edge).`,
    };
  }, [cur, threshold, opSpec.isLaplacian]);

  const handleCellClick = (r: number, c: number) => {
    setStepping(false);
    if (paintMode) {
      setGrid((prev) =>
        prev.map((row, rr) =>
          row.map((val, cc) => (rr === r && cc === c ? (val >= 50 ? 0 : 100) : val)),
        ),
      );
    } else {
      setSelR(r);
      setSelC(c);
    }
  };

  return (
    <div className="space-y-6">
      {/* Main Block-by-Block Interactive Card */}
      <div className="paper-card rounded-2xl p-5 space-y-4">
        {/* Top Controls: Operator + Presets + Play */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['sobel', 'prewitt', 'laplacian'] as EdgeOp[]).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => {
                  setEdgeOp(op);
                  if (op === 'laplacian' && (outView === 'gx' || outView === 'gy')) {
                    setOutView('mag');
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  edgeOp === op
                    ? 'bg-[#dbeafe] border-[#1d4ed8] text-[#1d4ed8]'
                    : 'bg-[#f8f4ea] border-[#dcd2bc] text-stone-700 hover:bg-[#eee7d8]'
                }`}
              >
                {KERNEL_SETS[op].name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPaintMode((p) => !p)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer transition ${
                paintMode
                  ? 'bg-[#fef3c7] border-[#b45309] text-[#b45309]'
                  : 'bg-[#f8f4ea] border-[#dcd2bc] text-stone-700 hover:bg-[#eee7d8]'
              }`}
              title="Toggle between inspecting 3x3 blocks and painting white/black pixels!"
            >
              <Paintbrush className="w-3.5 h-3.5" />
              {paintMode ? 'Painting Pixels (Click to Toggle 0/100)' : 'Paint Own Shape'}
            </button>

            <button
              type="button"
              onClick={() => {
                setPaintMode(false);
                setStepping((s) => !s);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                stepping ? 'bg-[#c2410c] text-white' : 'bg-[#1d4ed8] text-white'
              }`}
            >
              {stepping ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {stepping ? 'Pause Scan' : 'Slide Block'}
            </button>

            <button
              type="button"
              onClick={() => loadPreset(preset)}
              className="px-2 py-1.5 rounded-lg text-xs font-semibold bg-[#f8f4ea] border border-[#dcd2bc] text-stone-700 hover:bg-[#eee7d8] cursor-pointer"
              title="Reset preset"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Scene Presets + Quick Jump Buttons + Threshold */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center pt-1">
          <div className="lg:col-span-7 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mr-1">
              Scene:
            </span>
            {(['square', 'diagonal', 'noisy_square'] as GridPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => loadPreset(p)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  preset === p
                    ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]'
                    : 'bg-[#f8f4ea] border-[#dcd2bc] text-stone-700 hover:bg-[#eee7d8]'
                }`}
              >
                {p === 'square' ? 'Square' : p === 'diagonal' ? 'Diagonal' : 'Square + Noise'}
              </button>
            ))}

            {/* Quick inspection jumps on the square */}
            {preset === 'square' && (
              <div className="flex flex-wrap items-center gap-1 ml-1">
                <span className="text-[10.5px] text-stone-400">| Jump to:</span>
                {[
                  { label: 'Flat Inside', r: 4, c: 5 },
                  { label: 'Vertical Edge', r: 4, c: 3 },
                  { label: 'Horizontal Edge', r: 2, c: 5 },
                  { label: 'Corner!', r: 2, c: 3 },
                ].map((j) => (
                  <button
                    key={j.label}
                    type="button"
                    onClick={() => {
                      setStepping(false);
                      setPaintMode(false);
                      setSelR(j.r);
                      setSelC(j.c);
                    }}
                    className="px-2 py-0.5 rounded bg-[#fffefb] border border-[#dcd2bc] hover:bg-[#fef3c7] text-[10.5px] font-bold text-stone-700 cursor-pointer"
                  >
                    {j.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <SliderControl
              label={<span>Edge Threshold <MathTex tex="T" /> (keep if <MathTex tex="\|\nabla I\| \ge T" />)</span>}
              value={threshold}
              min={40}
              max={420}
              step={10}
              accent="translation"
              onChange={setThreshold}
            />
          </div>
        </div>

        {/* Live Verdict Banner for Current 3x3 Block */}
        <div
          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
            cur.isEdge
              ? 'bg-[#eef8f0] border-[#86efac] text-[#15803d]'
              : 'bg-[#f8f4ea] border-[#dcd2bc] text-stone-700'
          }`}
        >
          <div className="space-y-0.5">
            <div className="font-extrabold flex items-center gap-1.5">
              {cur.isEdge ? (
                <CheckCircle2 className="w-4 h-4 text-[#15803d]" />
              ) : (
                <XCircle className="w-4 h-4 text-stone-400" />
              )}
              Block ({selR}, {selC}): {blockDiagnosis.badge}
            </div>
            <p className="text-stone-700 leading-relaxed">{blockDiagnosis.reason}</p>
          </div>
          <div className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#fffefb] border border-[#dcd2bc] text-stone-900 shrink-0">
            {opSpec.isLaplacian
              ? `|∇²I| = ${cur.mag.toFixed(0)} ${cur.isEdge ? '≥' : '<'} ${threshold}`
              : `‖∇I‖ = ${cur.mag.toFixed(0)} ${cur.isEdge ? '≥' : '<'} ${threshold}`}
          </div>
        </div>

        {/* ===================================================================
            MAIN 3-COLUMN LAYOUT: INPUT 10x10 | BLOCK MATH | OUTPUT 10x10
           =================================================================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT: Input 10x10 Pixel Grid */}
          <div className="lg:col-span-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-stone-800">
              <span className="flex items-center gap-1">
                <Grid3x3 className="w-3.5 h-3.5 text-[#15803d]" /> 1. Input Image <MathTex tex="I[x,y]" />
              </span>
              <span className="text-[10.5px] font-mono text-stone-500">
                {paintMode ? 'Click to paint 0/100' : `Red block @ (${selR},${selC})`}
              </span>
            </div>

            <div className="grid grid-cols-10 gap-0.5 p-1.5 rounded-xl bg-[#dfd7c6] border border-[#cfc4ae]">
              {grid.map((row, r) =>
                row.map((val, c) => {
                  const inWin = Math.abs(r - selR) <= 1 && Math.abs(c - selC) <= 1;
                  const isCenter = r === selR && c === selC;
                  const gray = Math.round(38 + (val / 100) * 214);
                  return (
                    <button
                      key={`ein-${r}-${c}`}
                      type="button"
                      onClick={() => handleCellClick(r, c)}
                      className={`aspect-square flex items-center justify-center text-[9.5px] font-mono font-bold rounded-[3px] transition cursor-pointer ${
                        isCenter
                          ? 'ring-2 ring-[#c2410c] z-10'
                          : inWin
                            ? 'ring-2 ring-[#f97316]/85'
                            : ''
                      }`}
                      style={{
                        backgroundColor: `rgb(${gray}, ${gray}, ${gray})`,
                        color: gray > 140 ? '#0f172a' : '#e2e8f0',
                      }}
                    >
                      {val}
                    </button>
                  );
                }),
              )}
            </div>
            <p className="text-[10.5px] text-stone-500">
              Click any pixel to move the red 3×3 block there, or click <strong>Paint Own Shape</strong> to draw your own bright/dark edges!
            </p>
          </div>

          {/* MIDDLE: Exact 3x3 Multiplication & Gradient Breakdown */}
          <div className="lg:col-span-4 rounded-xl bg-[#fbf8f1] border border-[#e5decb] p-3.5 space-y-3">
            <div className="text-xs font-extrabold text-stone-900 text-center">
              2. Inside the Red 3×3 Block ({selR}, {selC})
            </div>

            {/* G_x Calculation Box */}
            <div className="rounded-xl bg-[#eff6ff] border border-[#93c5fd] p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-[#1d4ed8]">
                <span>{opSpec.isLaplacian ? 'Laplacian Kernel (∇²I)' : 'Horizontal Diff Gₓ (Finds Vertical Edges)'}</span>
                <span className="font-mono text-sm">
                  = {cur.gx > 0 ? `+${cur.gx}` : cur.gx}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {patchDetail.patch.map((row, dr) =>
                  row.map((pix, dc) => {
                    const w = opSpec.gx[dr][dc];
                    const prod = patchDetail.prodX[dr][dc];
                    return (
                      <div
                        key={`gx-${dr}-${dc}`}
                        className={`rounded p-1 text-center font-mono text-[9.5px] border ${
                          prod > 0
                            ? 'bg-[#dcfce7] border-[#86efac] text-[#15803d]'
                            : prod < 0
                              ? 'bg-[#ffedd5] border-[#fdba74] text-[#c2410c]'
                              : 'bg-[#fffefb] border-[#e2e8f0] text-stone-400'
                        }`}
                      >
                        <div>
                          {pix}×<strong className="text-stone-900">{w >= 0 ? w : w}</strong>
                        </div>
                        <div className="font-extrabold">
                          {prod > 0 ? `+${prod}` : prod}
                        </div>
                      </div>
                    );
                  }),
                )}
              </div>
            </div>

            {/* G_y Calculation Box (for Sobel / Prewitt) */}
            {opSpec.gy && (
              <div className="rounded-xl bg-[#fff7ed] border border-[#fdba74] p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-extrabold text-[#c2410c]">
                  <span>Vertical Diff Gᵧ (Finds Horizontal Edges)</span>
                  <span className="font-mono text-sm">
                    = {cur.gy > 0 ? `+${cur.gy}` : cur.gy}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {patchDetail.patch.map((row, dr) =>
                    row.map((pix, dc) => {
                      const w = opSpec.gy![dr][dc];
                      const prod = patchDetail.prodY[dr][dc];
                      return (
                        <div
                          key={`gy-${dr}-${dc}`}
                          className={`rounded p-1 text-center font-mono text-[9.5px] border ${
                            prod > 0
                              ? 'bg-[#dcfce7] border-[#86efac] text-[#15803d]'
                              : prod < 0
                                ? 'bg-[#ffedd5] border-[#fdba74] text-[#c2410c]'
                                : 'bg-[#fffefb] border-[#e2e8f0] text-stone-400'
                          }`}
                        >
                          <div>
                            {pix}×<strong className="text-stone-900">{w}</strong>
                          </div>
                          <div className="font-extrabold">
                            {prod > 0 ? `+${prod}` : prod}
                          </div>
                        </div>
                      );
                    }),
                  )}
                </div>
              </div>
            )}

            {/* Combine Gx, Gy -> Strength ||∇I|| & Compass Arrow! */}
            <div className="rounded-xl bg-[#fffefb] border border-[#dcd2bc] p-2.5 flex items-center justify-between gap-2">
              <div className="text-[11px] space-y-1">
                {opSpec.isLaplacian ? (
                  <>
                    <div className="font-bold text-stone-800">2nd Derivative Strength:</div>
                    <div className="font-mono font-extrabold text-[#7e22ce]">
                      |∇²I| = |{cur.gx}| = {cur.mag.toFixed(0)}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="font-bold text-stone-800">Combine Gₓ &amp; Gᵧ:</div>
                    <div className="font-mono text-[10.5px] text-stone-700">
                      √(({cur.gx})² + ({cur.gy})²) ={' '}
                      <strong className="text-sm text-[#15803d]">{cur.mag.toFixed(0)}</strong>
                    </div>
                    <div className="text-[10.5px] text-stone-500">
                      Gradient θ = <strong>{cur.mag > 1 ? `${cur.angleDeg.toFixed(0)}°` : '—'}</strong> (⊥ to edge!)
                    </div>
                  </>
                )}
              </div>

              {/* Mini Edge Orientation Compass */}
              {!opSpec.isLaplacian && (
                <svg viewBox="0 0 60 60" className="w-14 h-14 shrink-0 rounded-lg border border-[#e5decb]" style={{ backgroundColor: '#fdfbf5' }}>
                  <rect x={0} y={0} width={60} height={60} fill="#fdfbf5" />
                  {cur.mag > 1 ? (
                    <>
                      {/* Detected Edge Line (perpendicular to gradient!) */}
                      <line
                        x1={30 - (cur.gy / cur.mag) * 22}
                        y1={30 + (cur.gx / cur.mag) * 22}
                        x2={30 + (cur.gy / cur.mag) * 22}
                        y2={30 - (cur.gx / cur.mag) * 22}
                        stroke="#15803d"
                        strokeWidth={2.6}
                        strokeDasharray="3 2"
                      />
                      {/* Gradient Arrow */}
                      <line
                        x1={30}
                        y1={30}
                        x2={30 + (cur.gx / cur.mag) * 20}
                        y2={30 + (cur.gy / cur.mag) * 20}
                        stroke="#c2410c"
                        strokeWidth={2.4}
                      />
                      <circle
                        cx={30 + (cur.gx / cur.mag) * 20}
                        cy={30 + (cur.gy / cur.mag) * 20}
                        r={2.8}
                        fill="#c2410c"
                      />
                    </>
                  ) : (
                    <text x={30} y={33} textAnchor="middle" fontSize={9} fill="#94a3b8" fontWeight={700}>
                      flat
                    </text>
                  )}
                  <circle cx={30} cy={30} r={2.2} fill="#0f172a" />
                </svg>
              )}
            </div>
          </div>

          {/* RIGHT: Output 10x10 Edge Grid */}
          <div className="lg:col-span-4 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-bold text-stone-800">
              <span>3. Edge Output Grid</span>
              <div className="inline-flex rounded-lg bg-[#efe8d8] p-0.5 border border-[#dcd2bc] text-[10px]">
                {(
                  [
                    { id: 'mag', label: opSpec.isLaplacian ? '∇²I' : '‖∇I‖' },
                    ...(!opSpec.isLaplacian
                      ? [
                          { id: 'gx' as OutputView, label: 'Gₓ' },
                          { id: 'gy' as OutputView, label: 'Gᵧ' },
                        ]
                      : []),
                    { id: 'binary', label: 'Edges ≥T' },
                  ] as { id: OutputView; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setOutView(m.id)}
                    className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                      outView === m.id ? 'bg-[#fffefb] text-[#c2410c] shadow-sm' : 'text-stone-600'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-10 gap-0.5 p-1.5 rounded-xl bg-[#dfd7c6] border border-[#cfc4ae]">
              {computed.map((row, r) =>
                row.map((cell, c) => {
                  const isSel = r === selR && c === selC;
                  let bg = '#1e293b';
                  let fg = '#94a3b8';
                  let txt = '0';

                  if (outView === 'binary') {
                    bg = cell.isEdge ? '#15803d' : '#1e293b';
                    fg = cell.isEdge ? '#ffffff' : '#475569';
                    txt = cell.isEdge ? '1' : '0';
                  } else if (outView === 'gx' || outView === 'gy' || opSpec.isLaplacian) {
                    const v = outView === 'gy' ? cell.gy : cell.gx;
                    txt = Math.abs(v) < 1 ? '0' : `${v > 0 ? '+' : ''}${Math.round(v)}`;
                    if (v > 20) {
                      const intensity = Math.min(1, v / 400);
                      bg = `rgba(21, 128, 61, ${0.22 + intensity * 0.78})`;
                      fg = intensity > 0.45 ? '#ffffff' : '#14532d';
                    } else if (v < -20) {
                      const intensity = Math.min(1, -v / 400);
                      bg = `rgba(194, 65, 12, ${0.22 + intensity * 0.78})`;
                      fg = intensity > 0.45 ? '#ffffff' : '#7c2d12';
                    } else {
                      bg = '#f8fafc';
                      fg = '#94a3b8';
                    }
                  } else {
                    const v = cell.mag;
                    txt = v < 1 ? '0' : `${Math.round(v)}`;
                    const norm = Math.min(1, v / 420);
                    const g = Math.round(28 + norm * 227);
                    bg = `rgb(${g}, ${g}, ${g})`;
                    fg = g > 140 ? '#0f172a' : '#cbd5e1';
                  }

                  return (
                    <button
                      key={`eout-${r}-${c}`}
                      type="button"
                      onClick={() => {
                        setStepping(false);
                        setPaintMode(false);
                        setSelR(r);
                        setSelC(c);
                      }}
                      className={`aspect-square flex items-center justify-center text-[8.5px] font-mono font-bold rounded-[3px] transition cursor-pointer ${
                        isSel ? 'ring-2 ring-[#f97316] scale-105 z-10' : ''
                      }`}
                      style={{ backgroundColor: bg, color: fg }}
                    >
                      {txt}
                    </button>
                  );
                }),
              )}
            </div>

            <p className="text-[10.5px] text-stone-500">
              Switch between <strong>‖∇I‖</strong>, <strong>Gₓ</strong> (only vertical edges!),{' '}
              <strong>Gᵧ</strong> (only horizontal edges!), and <strong>Edges ≥T</strong> (final glowing outline!).
            </p>
          </div>
        </div>
      </div>

      {/* Worked Block-by-Block Example */}
      <WorkedExampleBox
        title="How a Computer Detects an Edge in 1 Block (Sobel at Vertical Wall)"
        knowns={
          <>
            A <MathTex tex="3\times 3" /> block sitting on the left wall of the white square: left column = <MathTex tex="0" /> (dark), middle &amp; right columns = <MathTex tex="100" /> (bright).
          </>
        }
        formula={
          <MathTex
            tex="G_x = \sum I \cdot \begin{bmatrix}-1&0&1\\-2&0&2\\-1&0&1\end{bmatrix},\qquad G_y = \sum I \cdot \begin{bmatrix}-1&-2&-1\\0&0&0\\1&2&1\end{bmatrix}"
            display
          />
        }
        substitution={
          <>
            <MathTex tex="G_x = (-1\cdot 0 - 2\cdot 0 - 1\cdot 0) + (1\cdot 100 + 2\cdot 100 + 1\cdot 100) = +400" />.<br />
            <MathTex tex="G_y = (-1\cdot 0 - 2\cdot 100 - 1\cdot 100) + (1\cdot 0 + 2\cdot 100 + 1\cdot 100) = 0" />.<br />
            Strength: <MathTex tex="\|\nabla I\| = \sqrt{400^2 + 0^2} = 400" />.
          </>
        }
        check={
          <>
            Since <MathTex tex="400 \ge T" />, this block is flagged as a <strong>vertical edge</strong>! Inside the flat square (all 100s), <MathTex tex="G_x = -400 + 400 = 0" /> and <MathTex tex="G_y = 0" /> → cleanly ignored <MathTex tex="\checkmark" />.
          </>
        }
      />
    </div>
  );
}
