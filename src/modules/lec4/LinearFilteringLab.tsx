import { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Pause,
  Grid3x3,
  Layers,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import {
  ExpandableDerivation,
  WorkedExampleBox,
} from '../../components/NotebookPrimitives';

type LinearTab = 'conv_grid' | 'gaussian_sep';
type KernelType = 'box' | 'gaussian' | 'asym_x';
type OpMode = 'conv' | 'corr';
type PadMode = 'zero' | 'wrap' | 'copy' | 'reflect';

// Exact 10x10 input image from Lecture 04 Slides 17-24!
const SLIDE17_GRID: number[][] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 90, 90, 90, 90, 90, 0, 0],
  [0, 0, 0, 90, 90, 90, 90, 90, 0, 0],
  [0, 0, 0, 90, 90, 90, 90, 90, 0, 0],
  [0, 0, 0, 90, 0, 90, 90, 90, 0, 0],
  [0, 0, 0, 90, 90, 90, 90, 90, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 90, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
];

const KERNELS: Record<
  KernelType,
  { name: string; divisor: number; raw: number[][]; symmetric: boolean; desc: string }
> = {
  box: {
    name: '3×3 Box Filter (Slide 17)',
    divisor: 9,
    raw: [
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ],
    symmetric: true,
    desc: 'Uniform weights (sum = 1). Symmetric ⇒ Convolution = Cross-correlation!',
  },
  gaussian: {
    name: '3×3 Gaussian Approx (Slide 24)',
    divisor: 16,
    raw: [
      [1, 2, 1],
      [2, 4, 2],
      [1, 2, 1],
    ],
    symmetric: true,
    desc: 'Center pixel weighted 4× corners (sum = 1). Symmetric ⇒ Convolution = Cross-correlation!',
  },
  asym_x: {
    name: 'Asymmetric Edge Kernel (Shows 180° Flip!)',
    divisor: 1,
    raw: [
      [-1, 0, 1],
      [-2, 0, 2],
      [-1, 0, 1],
    ],
    symmetric: false,
    desc: 'NOT symmetric! Flipping 180° (Convolution) reverses the sign compared to Cross-correlation!',
  },
};

function samplePadded(grid: number[][], r: number, c: number, mode: PadMode): number {
  const H = grid.length;
  const W = grid[0].length;
  if (r >= 0 && r < H && c >= 0 && c < W) return grid[r][c];
  if (mode === 'zero') return 0;
  if (mode === 'wrap') {
    const rr = ((r % H) + H) % H;
    const cc = ((c % W) + W) % W;
    return grid[rr][cc];
  }
  if (mode === 'copy') {
    const rr = Math.max(0, Math.min(H - 1, r));
    const cc = Math.max(0, Math.min(W - 1, c));
    return grid[rr][cc];
  }
  // reflect across edge
  const reflectIdx = (i: number, n: number) => {
    let idx = i;
    while (idx < 0 || idx >= n) {
      if (idx < 0) idx = -idx - 1;
      if (idx >= n) idx = 2 * n - 1 - idx;
    }
    return idx;
  };
  return grid[reflectIdx(r, H)][reflectIdx(c, W)];
}

// Small 4x4 colored-number tile to clearly illustrate the 4 boundary padding methods (Slides 33-37)
const BORDER_TILE: { val: string; bg: string }[][] = [
  [
    { val: 'A', bg: '#fecaca' },
    { val: 'B', bg: '#fed7aa' },
    { val: 'C', bg: '#fef08a' },
    { val: 'D', bg: '#bbf7d0' },
  ],
  [
    { val: 'E', bg: '#fca5a5' },
    { val: 'F', bg: '#fdba74' },
    { val: 'G', bg: '#fde047' },
    { val: 'H', bg: '#86efac' },
  ],
  [
    { val: 'I', bg: '#bfdbfe' },
    { val: 'J', bg: '#c7d2fe' },
    { val: 'K', bg: '#ddd6fe' },
    { val: 'L', bg: '#fbcfe8' },
  ],
  [
    { val: 'M', bg: '#93c5fd' },
    { val: 'N', bg: '#a5b4fc' },
    { val: 'O', bg: '#c4b5fd' },
    { val: 'P', bg: '#f9a8d4' },
  ],
];

function sampleTile(r: number, c: number, mode: PadMode): { val: string; bg: string; isPad: boolean } {
  const N = 4;
  if (r >= 0 && r < N && c >= 0 && c < N) {
    return { ...BORDER_TILE[r][c], isPad: false };
  }
  if (mode === 'zero') {
    return { val: '0', bg: '#1e293b', isPad: true };
  }
  if (mode === 'wrap') {
    return { ...BORDER_TILE[((r % N) + N) % N][((c % N) + N) % N], isPad: true };
  }
  if (mode === 'copy') {
    return {
      ...BORDER_TILE[Math.max(0, Math.min(N - 1, r))][Math.max(0, Math.min(N - 1, c))],
      isPad: true,
    };
  }
  const ref = (i: number) => (i < 0 ? -i - 1 : i >= N ? 2 * N - 1 - i : i);
  return { ...BORDER_TILE[ref(r)][ref(c)], isPad: true };
}

export function LinearFilteringLab() {
  const [tab, setTab] = useState<LinearTab>('conv_grid');

  // --- Tab 1: Interactive 2D Convolution Stepper (Slides 15-24 & 33-37) ---
  const [kernelType, setKernelType] = useState<KernelType>('box');
  const [opMode, setOpMode] = useState<OpMode>('conv');
  const [padMode, setPadMode] = useState<PadMode>('zero');
  const [selR, setSelR] = useState<number>(1);
  const [selC, setSelC] = useState<number>(2); // Starts at Slide 18 (output = 10!)
  const [stepping, setStepping] = useState<boolean>(false);

  // --- Tab 2: Gaussian sigma, kernel width, and separability (Slides 27-31) ---
  const [sigma, setSigma] = useState<number>(5.0);
  const [kernelSize, setKernelSize] = useState<number>(11); // Starts near Slide 29 left (chopped!) so user can drag to 30!
  const [sepW, setSepW] = useState<number>(15);

  // Auto-step red window across interior (rows 1..8, cols 1..8) like Slides 17-22
  useEffect(() => {
    if (!stepping) return;
    const timer = window.setInterval(() => {
      setSelC((prevC) => {
        if (prevC < 8) return prevC + 1;
        setSelR((prevR) => (prevR < 8 ? prevR + 1 : 1));
        return 1;
      });
    }, 520);
    return () => window.clearInterval(timer);
  }, [stepping]);

  const kSpec = KERNELS[kernelType];

  // Effective 3x3 weights applied to image patch [r-1..r+1][c-1..c+1]:
  // Convolution: I[r-u, c-v]*H[u,v] => weight at patch offset (dr, dc) is H[-dr, -dc] (180 deg flip!)
  // Correlation: I[r+u, c+v]*H[u,v] => weight at patch offset (dr, dc) is H[dr, dc] (no flip!)
  const appliedWeights = useMemo(() => {
    const out: number[][] = [];
    for (let dr = -1; dr <= 1; dr++) {
      const row: number[] = [];
      for (let dc = -1; dc <= 1; dc++) {
        const kr = opMode === 'conv' ? 1 - dr : 1 + dr;
        const kc = opMode === 'conv' ? 1 - dc : 1 + dc;
        row.push(kSpec.raw[kr][kc]);
      }
      out.push(row);
    }
    return out;
  }, [kSpec, opMode]);

  // Compute full 10x10 filtered output
  const outputGrid = useMemo(() => {
    const res: number[][] = [];
    for (let r = 0; r < 10; r++) {
      const row: number[] = [];
      for (let c = 0; c < 10; c++) {
        let acc = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const pix = samplePadded(SLIDE17_GRID, r + dr, c + dc, padMode);
            acc += pix * appliedWeights[dr + 1][dc + 1];
          }
        }
        row.push(acc / kSpec.divisor);
      }
      res.push(row);
    }
    return res;
  }, [appliedWeights, kSpec.divisor, padMode]);

  // Detailed product terms for the currently selected cell (selR, selC)
  const cellDetail = useMemo(() => {
    const terms: { pix: number; w: number; prod: number }[] = [];
    let sum = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const pix = samplePadded(SLIDE17_GRID, selR + dr, selC + dc, padMode);
        const w = appliedWeights[dr + 1][dc + 1];
        const prod = pix * w;
        sum += prod;
        terms.push({ pix, w, prod });
      }
    }
    return { terms, sum, out: sum / kSpec.divisor };
  }, [selR, selC, padMode, appliedWeights, kSpec.divisor]);

  // --- Tab 2: 1D & 2D Gaussian mass captured inside kernelSize ---
  const gaussStats = useMemo(() => {
    const half = (kernelSize - 1) / 2;
    const pts: { x: number; ideal: number; inKernel: boolean }[] = [];
    const xMax = 16;
    for (let i = -80; i <= 80; i++) {
      const x = (i / 80) * xMax;
      const val = Math.exp(-(x * x) / (2 * sigma * sigma));
      pts.push({ x, ideal: val, inKernel: Math.abs(x) <= half });
    }
    // Discrete 2D unnormalized sum vs theoretical 2*pi*sigma^2
    let discreteSum = 0;
    const rMax = Math.floor(kernelSize / 2);
    for (let u = -rMax; u <= rMax; u++) {
      for (let v = -rMax; v <= rMax; v++) {
        discreteSum += Math.exp(-(u * u + v * v) / (2 * sigma * sigma));
      }
    }
    const idealIntegral = 2 * Math.PI * sigma * sigma;
    const capturedPct = Math.min(100, (discreteSum / idealIntegral) * 100);
    const edgeDrop = Math.exp(-(half * half) / (2 * sigma * sigma)); // height at kernel boundary!
    const isTruncated = kernelSize < 5 * sigma;
    return { pts, half, capturedPct, edgeDrop, isTruncated };
  }, [sigma, kernelSize]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#dcfce7] border border-[#86efac] text-[#15803d] text-xs font-bold">
          <Grid3x3 className="w-3.5 h-3.5" />
          Week 4 · Slides 4–38 • Linear Low-Pass Filtering
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
          2D Convolution, Box vs. Gaussian, Padding &amp; Separability
        </h2>
        <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
          Slide a kernel over the exact <strong>10×10 image from Slides 17–24</strong>, see why{' '}
          <strong>Convolution flips 180°</strong> while Cross-Correlation does not, test all 4{' '}
          <strong>boundary padding</strong> modes, and see why a tiny Gaussian kernel truncates the bell curve!
        </p>
      </div>

      {/* 2-Tab Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setTab('conv_grid')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'conv_grid'
              ? 'bg-[#fffefb] border-[#15803d] shadow-sm ring-2 ring-[#15803d]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Grid3x3 className="w-4 h-4 text-[#15803d]" /> 1. 2D Convolution Stepper &amp; Padding
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Exact Slide 17–24 10×10 grid, Conv vs. Correlation &amp; 4 border modes
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('gaussian_sep')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'gaussian_sep'
              ? 'bg-[#fffefb] border-[#1d4ed8] shadow-sm ring-2 ring-[#1d4ed8]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#1d4ed8]" /> 2. Gaussian Size vs. σ &amp; Separability
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Slide 29 truncation trap (10×10 vs 30×30) &amp; w² → 2w speedup
          </div>
        </button>
      </div>

      {/* =====================================================================
          TAB 1: 2D CONVOLUTION STEPPER + CONV VS CORR + BOUNDARY PADDING
         ===================================================================== */}
      {tab === 'conv_grid' && (
        <div className="space-y-6">
          <div className="paper-card rounded-2xl p-5 space-y-4">
            {/* Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['box', 'gaussian', 'asym_x'] as KernelType[]).map((kt) => (
                  <button
                    key={kt}
                    type="button"
                    onClick={() => setKernelType(kt)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      kernelType === kt
                        ? 'bg-[#fef3c7] border-[#b45309] text-[#b45309]'
                        : 'bg-[#f8f4ea] border-[#dcd2bc] text-stone-700 hover:bg-[#eee7d8]'
                    }`}
                  >
                    {kt === 'box' ? 'Box (1/9)' : kt === 'gaussian' ? 'Gaussian (1/16)' : 'Asymmetric Sobel-X'}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-0.5 rounded-lg bg-[#efe8d8] border border-[#dcd2bc]">
                  <button
                    type="button"
                    onClick={() => setOpMode('conv')}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer transition ${
                      opMode === 'conv' ? 'bg-[#fffefb] text-[#c2410c] shadow-sm' : 'text-stone-600'
                    }`}
                  >
                    Convolution (*, 180° flip)
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpMode('corr')}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer transition ${
                      opMode === 'corr' ? 'bg-[#fffefb] text-[#1d4ed8] shadow-sm' : 'text-stone-600'
                    }`}
                  >
                    Cross-Correlation (⊗, no flip)
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setStepping((s) => !s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    stepping ? 'bg-[#c2410c] text-white' : 'bg-[#1d4ed8] text-white'
                  }`}
                >
                  {stepping ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {stepping ? 'Pause Slide' : 'Slide Window'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStepping(false);
                    setSelR(1);
                    setSelC(2);
                  }}
                  className="px-2 py-1.5 rounded-lg text-xs font-semibold bg-[#f8f4ea] border border-[#dcd2bc] text-stone-700 hover:bg-[#eee7d8] cursor-pointer"
                  title="Jump to Slide 18 position"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Conv vs Correlation callout */}
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                kSpec.symmetric
                  ? 'bg-[#eef8f0] border-[#86efac] text-[#15803d]'
                  : 'bg-[#fff7ed] border-[#fdba74] text-[#c2410c]'
              }`}
            >
              <span className="font-semibold">
                {kSpec.symmetric ? '✓ Symmetric Kernel: ' : '⚠ Asymmetric Kernel: '}
                {kSpec.desc}
              </span>
              <span className="font-mono text-[11px] font-bold">
                {opMode === 'conv' ? 'I[x−u, y−v] · H[u,v]' : 'I[x+u, y+v] · H[u,v]'}
              </span>
            </div>

            {/* Side-by-Side 10x10 Input Grid, Kernel Box, and 10x10 Output Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              {/* Input 10x10 Grid */}
              <div className="lg:col-span-5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-stone-800">
                  <span>Input Image <MathTex tex="I[x, y]" /> (Click any cell!)</span>
                  <span className="font-mono text-[10.5px] text-stone-500">Center: ({selR}, {selC})</span>
                </div>
                <div className="grid grid-cols-10 gap-0.5 p-1.5 rounded-xl bg-[#dfd7c6] border border-[#cfc4ae]">
                  {SLIDE17_GRID.map((row, r) =>
                    row.map((val, c) => {
                      const inWin = Math.abs(r - selR) <= 1 && Math.abs(c - selC) <= 1;
                      const isCenter = r === selR && c === selC;
                      return (
                        <button
                          key={`in-${r}-${c}`}
                          type="button"
                          onClick={() => {
                            setStepping(false);
                            setSelR(r);
                            setSelC(c);
                          }}
                          className={`aspect-square flex items-center justify-center text-[10px] font-mono font-bold rounded-[3px] transition cursor-pointer ${
                            isCenter
                              ? 'ring-2 ring-[#c2410c] z-10'
                              : inWin
                                ? 'ring-2 ring-[#f97316]/80'
                                : ''
                          }`}
                          style={{
                            backgroundColor: val > 0 ? '#fffefb' : '#334155',
                            color: val > 0 ? '#0f172a' : '#cbd5e1',
                          }}
                        >
                          {val}
                        </button>
                      );
                    }),
                  )}
                </div>
                <div className="text-[10.5px] text-stone-500">
                  Notice the dark hole <code className="font-bold">0</code> inside the white square at (5,4) and the white spike <code className="font-bold">90</code> at (8,2) — click them to see how linear smoothing smears spikes instead of erasing them!
                </div>
              </div>

              {/* Middle: Kernel H vs Applied (Flipped) Mask + Live Sum */}
              <div className="lg:col-span-2 flex flex-col items-center gap-2.5">
                <div className="text-[11px] font-bold text-stone-700 text-center">
                  {opMode === 'conv' ? 'Flipped Kernel (180°)' : 'Kernel H (No Flip)'}
                </div>
                <div className="inline-flex items-center gap-1.5">
                  {kSpec.divisor !== 1 && (
                    <span className="font-mono text-xs font-extrabold text-[#b45309]">1/{kSpec.divisor}</span>
                  )}
                  <div className="grid grid-cols-3 gap-1 p-1.5 rounded-xl bg-[#fef3c7] border-2 border-[#f59e0b]">
                    {appliedWeights.flat().map((w, idx) => (
                      <div
                        key={idx}
                        className="w-7 h-7 rounded bg-[#fffefb] border border-[#fcd34d] flex items-center justify-center font-mono text-xs font-extrabold text-stone-900"
                      >
                        {w}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="w-full rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-2.5 text-center space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                    Sum of Products
                  </div>
                  <div className="font-mono text-xs text-stone-800">
                    {cellDetail.sum} {kSpec.divisor !== 1 ? `/ ${kSpec.divisor}` : ''}
                  </div>
                  <div className="text-base font-extrabold font-mono text-[#c2410c]">
                    = {Number.isInteger(cellDetail.out) ? cellDetail.out : cellDetail.out.toFixed(1)}
                  </div>
                </div>
              </div>

              {/* Output 10x10 Grid */}
              <div className="lg:col-span-5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-stone-800">
                  <span>Filtered Output <MathTex tex="I'[x, y]" /></span>
                  <span className="font-mono text-[10.5px] text-[#c2410c]">
                    Pad: {padMode}
                  </span>
                </div>
                <div className="grid grid-cols-10 gap-0.5 p-1.5 rounded-xl bg-[#dfd7c6] border border-[#cfc4ae]">
                  {outputGrid.map((row, r) =>
                    row.map((val, c) => {
                      const isSel = r === selR && c === selC;
                      const isBorder = r === 0 || r === 9 || c === 0 || c === 9;
                      // Map intensity to crisp light/dark grayscale
                      const norm =
                        kernelType === 'asym_x'
                          ? Math.max(0, Math.min(1, 0.5 + val / 400))
                          : Math.max(0, Math.min(1, val / 90));
                      const gray = Math.round(45 + norm * 210);
                      return (
                        <button
                          key={`out-${r}-${c}`}
                          type="button"
                          onClick={() => {
                            setStepping(false);
                            setSelR(r);
                            setSelC(c);
                          }}
                          className={`aspect-square flex items-center justify-center text-[9.5px] font-mono font-bold rounded-[3px] transition cursor-pointer ${
                            isSel ? 'ring-2 ring-[#c2410c] scale-105 z-10' : ''
                          } ${isBorder ? 'opacity-85' : ''}`}
                          style={{
                            backgroundColor: `rgb(${gray}, ${gray}, ${gray})`,
                            color: gray > 145 ? '#0f172a' : '#f8fafc',
                          }}
                        >
                          {Math.abs(val) < 0.05 ? '0' : Number.isInteger(val) ? val : val.toFixed(0)}
                        </button>
                      );
                    }),
                  )}
                </div>
                <div className="text-[10.5px] text-stone-500">
                  Try clicking (1,1)→(1,2)→(1,3)→(1,4) with <strong>Box (1/9)</strong> to verify Slide 17–21’s exact row: <code className="font-bold">0, 10, 20, 30, 30</code>!
                </div>
              </div>
            </div>
          </div>

          {/* Boundary Issues Visualizer (Slides 33-37) */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#b45309]">
                  Slides 33–37 · Boundary Issues
                </div>
                <h3 className="text-base font-extrabold text-stone-900">
                  What Happens When the Kernel Falls Off the Image Edge?
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'zero', label: '1. Zero Padding (black)' },
                    { id: 'wrap', label: '2. Wrap Around' },
                    { id: 'copy', label: '3. Copy Edge' },
                    { id: 'reflect', label: '4. Reflect Across Edge' },
                  ] as { id: PadMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPadMode(m.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      padMode === m.id
                        ? 'bg-[#fef3c7] border-[#b45309] text-[#b45309]'
                        : 'bg-[#f8f4ea] border-[#dcd2bc] text-stone-700 hover:bg-[#eee7d8]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-5 flex justify-center">
                <div className="grid grid-cols-6 gap-1 p-2 rounded-xl bg-[#f5efe2] border border-[#dcd2bc]">
                  {Array.from({ length: 6 }, (_, rr) =>
                    Array.from({ length: 6 }, (_, cc) => {
                      const cell = sampleTile(rr - 1, cc - 1, padMode);
                      const inTopLeftKernel = rr <= 2 && cc <= 2;
                      return (
                        <div
                          key={`${rr}-${cc}`}
                          className={`w-9 h-9 rounded-md flex items-center justify-center font-mono text-xs font-extrabold transition ${
                            cell.isPad ? 'opacity-70 border border-dashed border-stone-500' : 'border-2 border-stone-800'
                          } ${inTopLeftKernel ? 'ring-2 ring-[#c2410c]' : ''}`}
                          style={{
                            backgroundColor: cell.bg,
                            color: cell.val === '0' ? '#f8fafc' : '#0f172a',
                          }}
                        >
                          {cell.val}
                        </div>
                      );
                    }),
                  )}
                </div>
              </div>

              <div className="md:col-span-7 space-y-2 text-xs text-stone-700 leading-relaxed">
                <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3.5 space-y-1.5">
                  <div className="font-bold text-stone-900">
                    Active Mode:{' '}
                    <span className="text-[#b45309]">
                      {padMode === 'zero'
                        ? 'Zero Padding (black border)'
                        : padMode === 'wrap'
                          ? 'Wrap Around (periodic tile)'
                          : padMode === 'copy'
                            ? 'Copy Edge (clamp nearest border pixel)'
                            : 'Reflect Across Edge (mirror)'}
                    </span>
                  </div>
                  <p>
                    {padMode === 'zero' &&
                      'Fills missing pixels outside the frame with 0 (black). Fast & simple, but introduces a dark artificial border/edge when smoothing bright scenes!'}
                    {padMode === 'wrap' &&
                      'Treats the image as repeating forever — the left border wraps to the right border (D wraps next to A). Natural for FFT/frequency-domain convolution, but causes artifacts if opposite edges have different colors.'}
                    {padMode === 'copy' &&
                      'Repeats the outermost border pixel (A, B, C, D) outward. Avoids dark borders while keeping flat backgrounds flat!'}
                    {padMode === 'reflect' &&
                      'Mirrors pixels across the border line (like putting a mirror on the frame edge). Produces the smoothest, most natural continuation for real photos!'}
                  </p>
                </div>
                <p className="text-[11px] text-stone-500">
                  The dashed outer ring shows the padded border pixels; the red outline shows a 3×3 kernel centered on corner pixel <strong>A</strong>. Changing this mode also updates the border ring of the 10×10 output grid above!
                </p>
              </div>
            </div>
          </div>

          <WorkedExampleBox
            title="Worked Check (Slide 18): Box Filter at Pixel (1, 2)"
            knowns={
              <>
                <MathTex tex="3\times 3" /> box filter <MathTex tex="H = \frac{1}{9}\mathbf{1}_{3\times 3}" /> centered at row 1, col 2 of the Slide 17 image.
              </>
            }
            formula={
              <MathTex
                tex="I'[x,y] = \sum_{u=-1}^{1}\sum_{v=-1}^{1} I[x-u, y-v]\,H[u,v]"
                display
              />
            }
            substitution={
              <>
                The <MathTex tex="3\times 3" /> patch contains eight <MathTex tex="0" />s and one <MathTex tex="90" /> (bottom-right corner):{' '}
                <MathTex tex="I'[1,2] = \frac{1}{9}(8\cdot 0 + 1\cdot 90) = 10" />.
              </>
            }
            check={
              <>
                Sum of weights <MathTex tex="= 9 \times \frac{1}{9} = 1" /> (brightness preserved in constant regions!). Click cell (1,2) above to confirm output <MathTex tex="= 10\;\checkmark" />.
              </>
            }
          />
        </div>
      )}

      {/* =====================================================================
          TAB 2: GAUSSIAN SIGMA VS KERNEL SIZE + SEPARABILITY SPEEDUP
         ===================================================================== */}
      {tab === 'gaussian_sep' && (
        <div className="space-y-6">
          {/* Gaussian Kernel Size vs Sigma (Slides 29-31) */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1d4ed8]">
                  Slides 29–31 · Gaussian Parameters (Size vs. σ)
                </div>
                <h3 className="text-base font-extrabold text-stone-900">
                  Why Must Kernel Size Grow With σ? (Understanding Check #3!)
                </h3>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 ${
                  gaussStats.isTruncated
                    ? 'bg-[#ffedd5] text-[#c2410c] border-[#fdba74]'
                    : 'bg-[#dcfce7] text-[#15803d] border-[#86efac]'
                }`}
              >
                {gaussStats.isTruncated ? (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5" /> Truncated! Bell gets chopped off!
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Clean Gaussian ({gaussStats.capturedPct.toFixed(1)}% mass)
                  </>
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              {/* 1D Cross-section SVG */}
              <div className="lg:col-span-7 rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-3">
                <svg
                  viewBox="0 0 460 220"
                  className="w-full h-auto rounded-lg border border-[#e5decb]"
                  style={{ backgroundColor: '#fdfbf5' }}
                >
                  <defs>
                    <pattern id="l4-g-dots" width="16" height="16" patternUnits="userSpaceOnUse">
                      <circle cx="8" cy="8" r="0.8" fill="#d6cbb4" />
                    </pattern>
                  </defs>
                  <rect x={0} y={0} width={460} height={220} fill="#fdfbf5" />
                  <rect x={0} y={0} width={460} height={220} fill="url(#l4-g-dots)" />

                  {/* Baseline */}
                  <line x1={24} y1={184} x2={436} y2={184} stroke="#94a3b8" strokeWidth={1.2} />
                  <line x1={230} y1={24} x2={230} y2={190} stroke="#cbd5e1" strokeWidth={1} strokeDasharray="3 3" />

                  {/* Shaded Kernel Window [-half, +half] */}
                  {(() => {
                    const xToPx = (x: number) => 230 + (x / 16) * 200;
                    const yToPx = (v: number) => 184 - v * 140;
                    const xL = xToPx(-gaussStats.half);
                    const xR = xToPx(gaussStats.half);
                    const idealPath = gaussStats.pts
                      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xToPx(p.x).toFixed(1)} ${yToPx(p.ideal).toFixed(1)}`)
                      .join(' ');
                    const insidePts = gaussStats.pts.filter((p) => p.inKernel);
                    const fillPath =
                      insidePts.length > 1
                        ? `M ${xToPx(insidePts[0].x).toFixed(1)} 184 ` +
                          insidePts.map((p) => `L ${xToPx(p.x).toFixed(1)} ${yToPx(p.ideal).toFixed(1)}`).join(' ') +
                          ` L ${xToPx(insidePts[insidePts.length - 1].x).toFixed(1)} 184 Z`
                        : '';
                    return (
                      <>
                        <rect
                          x={xL}
                          y={26}
                          width={Math.max(2, xR - xL)}
                          height={158}
                          fill={gaussStats.isTruncated ? '#ffedd5' : '#dcfce7'}
                          opacity={0.45}
                        />
                        {fillPath && (
                          <path
                            d={fillPath}
                            fill={gaussStats.isTruncated ? '#fb923c' : '#22c55e'}
                            opacity={0.32}
                          />
                        )}
                        {/* Full ideal Gaussian dashed */}
                        <path d={idealPath} fill="none" stroke="#94a3b8" strokeWidth={2} strokeDasharray="5 4" />
                        {/* Truncated actual discrete kernel solid */}
                        <path
                          d={
                            insidePts.length > 1
                              ? insidePts
                                  .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xToPx(p.x).toFixed(1)} ${yToPx(p.ideal).toFixed(1)}`)
                                  .join(' ')
                              : ''
                          }
                          fill="none"
                          stroke={gaussStats.isTruncated ? '#c2410c' : '#15803d'}
                          strokeWidth={3}
                        />
                        {/* Cliff walls showing abrupt cut-off! */}
                        <line
                          x1={xL}
                          y1={yToPx(gaussStats.edgeDrop)}
                          x2={xL}
                          y2={184}
                          stroke={gaussStats.isTruncated ? '#c2410c' : '#15803d'}
                          strokeWidth={2.5}
                        />
                        <line
                          x1={xR}
                          y1={yToPx(gaussStats.edgeDrop)}
                          x2={xR}
                          y2={184}
                          stroke={gaussStats.isTruncated ? '#c2410c' : '#15803d'}
                          strokeWidth={2.5}
                        />
                        <text x={xL} y={202} fontSize={10} fill="#475569" textAnchor="middle" fontWeight={700}>
                          -{gaussStats.half.toFixed(0)}
                        </text>
                        <text x={xR} y={202} fontSize={10} fill="#475569" textAnchor="middle" fontWeight={700}>
                          +{gaussStats.half.toFixed(0)}
                        </text>
                        <text x={230} y={202} fontSize={10} fill="#475569" textAnchor="middle" fontWeight={700}>
                          0 (center)
                        </text>
                      </>
                    );
                  })()}
                  <text x={14} y={20} fontSize={10.5} fill="#475569" fontWeight={700}>
                    Dashed = ideal infinite Gaussian · Solid = {kernelSize}×{kernelSize} finite kernel
                  </text>
                </svg>
              </div>

              {/* Sliders + Slide 29 Preset Buttons */}
              <div className="lg:col-span-5 space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSigma(5);
                      setKernelSize(11);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#ffedd5] border border-[#fdba74] text-[#c2410c] text-xs font-bold cursor-pointer"
                  >
                    Slide 29 Left (σ=5, 11×11 — Chopped!)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSigma(5);
                      setKernelSize(31);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#dcfce7] border border-[#86efac] text-[#15803d] text-xs font-bold cursor-pointer"
                  >
                    Slide 29 Right (σ=5, 31×31 — Good ✓)
                  </button>
                </div>

                <SliderControl
                  label={<span>Scale <MathTex tex="\sigma" /> (amount of smoothing)</span>}
                  value={sigma}
                  min={0.8}
                  max={6.0}
                  step={0.2}
                  decimals={1}
                  unit=" px"
                  accent="camera"
                  onChange={setSigma}
                />

                <SliderControl
                  label="Kernel width w (odd pixels)"
                  value={kernelSize}
                  min={3}
                  max={31}
                  step={2}
                  unit=" px"
                  accent={gaussStats.isTruncated ? 'translation' : 'world'}
                  onChange={setKernelSize}
                />

                <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3 text-xs text-stone-700 space-y-1">
                  <div>
                    Rule of thumb: choose <strong><MathTex tex="w \ge 6\sigma" /></strong> (covers <MathTex tex="\pm 3\sigma" />, ~99% of the bell!).
                  </div>
                  <div>
                    Right now <MathTex tex={`2\\sigma = ${(2 * sigma).toFixed(1)}`} /> vs. kernel width <MathTex tex={`w = ${kernelSize}`} /> →{' '}
                    {gaussStats.isTruncated ? (
                      <strong className="text-[#c2410c]">
                        abrupt cut-off at {(gaussStats.edgeDrop * 100).toFixed(0)}% of peak! Acts like a box filter → causes aliasing!
                      </strong>
                    ) : (
                      <strong className="text-[#15803d]">
                        smooth taper to ~{(gaussStats.edgeDrop * 100).toFixed(1)}% at border — clean Gaussian!
                      </strong>
                    )}
                  </div>
                  <div className="text-[11px] text-stone-500">
                    Always <strong>normalize</strong> the finite kernel weights so they sum to <strong>1</strong>!
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Separable Filters Speedup (Slides 27-28) */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803d]">
                  Slides 27–28 · Separable Filters
                </div>
                <h3 className="text-base font-extrabold text-stone-900">
                  Split One 2D Filter (<MathTex tex="w^2" />) Into Two 1D Passes (<MathTex tex="2w" />)
                </h3>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#dcfce7] border border-[#86efac] text-[#15803d] text-xs font-extrabold font-mono">
                {(sepW / 2).toFixed(1)}× Faster!
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3">
                <div className="font-bold text-stone-800 mb-1">Box Filter</div>
                <MathTex tex="\frac{1}{9}\begin{bmatrix}1&1&1\\1&1&1\\1&1&1\end{bmatrix} = \frac{1}{3}\begin{bmatrix}1\\1\\1\end{bmatrix}\cdot \frac{1}{3}\begin{bmatrix}1&1&1\end{bmatrix}" />
              </div>
              <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3">
                <div className="font-bold text-stone-800 mb-1">Gaussian Filter</div>
                <MathTex tex="\frac{1}{16}\begin{bmatrix}1&2&1\\2&4&2\\1&2&1\end{bmatrix} = \frac{1}{4}\begin{bmatrix}1\\2\\1\end{bmatrix}\cdot \frac{1}{4}\begin{bmatrix}1&2&1\end{bmatrix}" />
              </div>
              <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3">
                <div className="font-bold text-stone-800 mb-1">Sobel Filter</div>
                <MathTex tex="\begin{bmatrix}-1&0&1\\-2&0&2\\-1&0&1\end{bmatrix} = \begin{bmatrix}1\\2\\1\end{bmatrix}\cdot \begin{bmatrix}-1&0&1\end{bmatrix}" />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-5">
                <SliderControl
                  label={<span>Kernel size <MathTex tex="w \times w" /></span>}
                  value={sepW}
                  min={3}
                  max={31}
                  step={2}
                  unit=" px"
                  accent="world"
                  onChange={setSepW}
                  quickButtons={[
                    { label: '3×3', value: 3 },
                    { label: '9×9', value: 9 },
                    { label: '15×15', value: 15 },
                    { label: '31×31', value: 31 },
                  ]}
                />
              </div>
              <div className="md:col-span-7 grid grid-cols-2 gap-3 text-center">
                <div className="rounded-xl bg-[#fff7ed] border border-[#fdba74] p-3">
                  <div className="text-[11px] font-bold text-[#c2410c]">Direct 2D Convolution (<MathTex tex="w^2" />)</div>
                  <div className="text-2xl font-extrabold font-mono text-stone-900 mt-0.5">{sepW * sepW}</div>
                  <div className="text-[10.5px] text-stone-500">multiply-adds per pixel</div>
                </div>
                <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-3">
                  <div className="text-[11px] font-bold text-[#15803d]">Separable 1D + 1D (<MathTex tex="2w" />)</div>
                  <div className="text-2xl font-extrabold font-mono text-[#15803d] mt-0.5">{2 * sepW}</div>
                  <div className="text-[10.5px] text-stone-500">multiply-adds per pixel</div>
                </div>
              </div>
            </div>

            <ExpandableDerivation title="Why Does Separability Work? (Associativity of Convolution!)">
              <p>
                Because <strong>convolution is associative</strong> (unlike cross-correlation!), if a 2D kernel factors as an outer product{' '}
                <MathTex tex="H = v \cdot h^T" /> (equivalently <MathTex tex="H = h^T * v" />), then:
              </p>
              <MathTex tex="I' = I * H = I * (h^T * v) = (I * h^T) * v" display />
              <p>
                First convolve every row with the 1D horizontal filter <MathTex tex="h^T" /> (<MathTex tex="w" /> ops/pixel), then convolve every column of the intermediate result with the 1D vertical filter <MathTex tex="v" /> (<MathTex tex="w" /> ops/pixel) → total <MathTex tex="2w" /> ops/pixel with the <strong>exact same mathematical output</strong>!
              </p>
            </ExpandableDerivation>
          </div>
        </div>
      )}
    </div>
  );
}
