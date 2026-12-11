import { useMemo, useState } from 'react';
import {
  Layers,
  Grid3x3,
  Target,
  CheckCircle2,
  XCircle,
  Sparkles,
  Sliders,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import { ExpandableDerivation, WorkedExampleBox } from '../../components/NotebookPrimitives';

type SiftTab = 'descriptor' | 'dog' | 'matching';

// Deterministic realistic 8-bin gradient histograms for each of the 16 (4x4) SIFT cells
const BASE_SIFT_CELLS: number[][] = Array.from({ length: 16 }, (_, idx) => {
  const row = Math.floor(idx / 4);
  const col = idx % 4;
  // Smooth structured gradient field across the 4x4 grid (dominant edge near col 1-2, diagonal near row 2-3)
  const domBin = (col * 1 + row * 2 + 1) % 8;
  return Array.from({ length: 8 }, (_, b) => {
    const d = Math.min(Math.abs(b - domBin), 8 - Math.abs(b - domBin));
    const base = d === 0 ? 18 : d === 1 ? 9 : d === 2 ? 4 : 1.5;
    const mod = ((row * 3 + col * 5 + b * 7) % 5) * 0.6;
    return Number((base + mod).toFixed(1));
  });
});

// 3x3 neighbors in DoG layers s-1, s, s+1 for the 26-neighbor extrema lab (Slide 45)
const DOG_BELOW = [
  [12, 18, 14],
  [21, 31, 19],
  [15, 22, 11],
];
const DOG_CURR = [
  [16, 28, 17],
  [25, 0, 29], // center replaced dynamically
  [19, 24, 15],
];
const DOG_ABOVE = [
  [14, 21, 13],
  [19, 34, 20],
  [12, 18, 10],
];

// Gaussian PDF helper for Slide 72 Ratio Distribution
function gaussPdf(x: number, mu: number, sd: number): number {
  const z = (x - mu) / sd;
  return Math.exp(-0.5 * z * z) / (sd * Math.sqrt(2 * Math.PI));
}

export function SiftAndMatchingLab({ lockedTab }: { lockedTab?: SiftTab } = {}) {
  const [internalTab, setTab] = useState<SiftTab>(lockedTab ?? 'descriptor');
  const tab = lockedTab ?? internalTab;

  // --- Tab 1: SIFT 128-D Descriptor & Illumination (Slides 41-43) ---
  const [selectedCell, setSelectedCell] = useState(5); // row 1, col 1
  const [alpha, setAlpha] = useState(1.8); // multiplicative contrast
  const [beta, setBeta] = useState(40); // additive brightness

  const descMetrics = useMemo(() => {
    // Raw cell vector (gradients kill +beta, scale linearly by alpha!)
    const baseVec = BASE_SIFT_CELLS.flat();
    const scaledVec = baseVec.map((v) => v * alpha);

    const normBase = Math.sqrt(baseVec.reduce((acc, v) => acc + v * v, 0));
    const normScaled = Math.sqrt(scaledVec.reduce((acc, v) => acc + v * v, 0));

    const l2Base = baseVec.map((v) => v / normBase);
    const l2Scaled = scaledVec.map((v) => v / normScaled);

    const rawSsd = baseVec.reduce((acc, v, i) => acc + (v - scaledVec[i]) ** 2, 0);
    const l2Ssd = l2Base.reduce((acc, v, i) => acc + (v - l2Scaled[i]) ** 2, 0);

    return {
      cellRaw: BASE_SIFT_CELLS[selectedCell],
      cellScaled: BASE_SIFT_CELLS[selectedCell].map((v) => v * alpha),
      cellL2Base: BASE_SIFT_CELLS[selectedCell].map((v) => v / normBase),
      cellL2Scaled: BASE_SIFT_CELLS[selectedCell].map((v) => (v * alpha) / normScaled),
      rawSsd,
      l2Ssd,
      normBase,
      normScaled,
    };
  }, [selectedCell, alpha]);

  // --- Tab 2: SIFT DoG Detector & 26-Neighbor Extrema (Slides 44-66) ---
  const [scalesPerOctave, setScalesPerOctave] = useState(3); // Slide 62 optimal s = 3
  const [centerDoG, setCenterDoG] = useState(42); // > all 26 neighbors (max neighbor is 34)

  const kFactor = Math.pow(2, 1 / scalesPerOctave);

  // 1D LoG vs DoG comparison curve (Slide 44)
  const dogVsLogCurves = useMemo(() => {
    const sigma = 1.6;
    const k = kFactor;
    const xs: number[] = [];
    const logVals: number[] = [];
    const dogVals: number[] = [];
    for (let i = -40; i <= 40; i++) {
      const x = (i / 40) * 6.5;
      xs.push(x);
      // Normalized 1D LoG: -sigma^2 * G''(x) = (1 - x^2/sigma^2) * exp(-x^2/(2 sigma^2))
      const g1 = Math.exp(-(x * x) / (2 * sigma * sigma)) / (sigma * Math.sqrt(2 * Math.PI));
      const g2 = Math.exp(-(x * x) / (2 * (k * sigma) ** 2)) / (k * sigma * Math.sqrt(2 * Math.PI));
      const logVal = (1 - (x * x) / (sigma * sigma)) * g1;
      // DoG = (G_sigma - G_{k*sigma}) / (k - 1) approximates -sigma^2 * G''(x)
      const dogVal = (g1 - g2) / (k - 1);
      logVals.push(logVal);
      dogVals.push(dogVal);
    }
    const maxLog = Math.max(...logVals.map(Math.abs));
    const maxDog = Math.max(...dogVals.map(Math.abs));
    return {
      xs,
      logNorm: logVals.map((v) => v / maxLog),
      dogNorm: dogVals.map((v) => v / maxDog),
    };
  }, [kFactor]);

  const extremaAnalysis = useMemo(() => {
    const all26: number[] = [
      ...DOG_BELOW.flat(),
      ...DOG_ABOVE.flat(),
      DOG_CURR[0][0],
      DOG_CURR[0][1],
      DOG_CURR[0][2],
      DOG_CURR[1][0],
      DOG_CURR[1][2],
      DOG_CURR[2][0],
      DOG_CURR[2][1],
      DOG_CURR[2][2],
    ];
    const maxN = Math.max(...all26);
    const minN = Math.min(...all26);
    const isMax = centerDoG > maxN;
    const isMin = centerDoG < minN;
    return { maxN, minN, isMax, isMin, isExtremum: isMax || isMin };
  }, [centerDoG]);

  // --- Tab 3: Feature Matching & Lowe's Ratio Test (Slides 67-72) ---
  const [d1, setD1] = useState(0.24);
  const [d2, setD2] = useState(0.72);
  const [ratioThresh, setRatioThresh] = useState(0.8);

  const safeD2 = Math.max(d2, d1 + 0.01);
  const ratio = d1 / safeD2;
  const matchAccepted = ratio < ratioThresh;

  // Approximate empirical cumulative fractions matching Slide 72 (0.8 => ~90% false rejected, <5% true lost)
  const slide72Stats = useMemo(() => {
    let falseRejected = 0;
    let falseTotal = 0;
    let trueDiscarded = 0;
    let trueTotal = 0;
    const steps = 200;
    for (let i = 0; i <= steps; i++) {
      const r = i / steps;
      const pTrue = gaussPdf(r, 0.46, 0.16);
      const pFalse = gaussPdf(r, 0.91, 0.085);
      trueTotal += pTrue;
      falseTotal += pFalse;
      if (r >= ratioThresh) {
        falseRejected += pFalse;
        trueDiscarded += pTrue;
      }
    }
    return {
      falseRejectedPct: (falseRejected / falseTotal) * 100,
      trueDiscardedPct: (trueDiscarded / trueTotal) * 100,
    };
  }, [ratioThresh]);

  return (
    <div className="space-y-6">
      {/* Header (hidden when embedded with lockedTab inside a thematic section) */}
      {!lockedTab && <div className="paper-card rounded-2xl p-6 space-y-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#f3e8ff] border border-[#d8b4fe] text-[#7e22ce] text-[11px] font-bold mb-2">
            Lecture 06 • Slides 39–72 (David Lowe, IJCV 2004)
          </div>
          <h2 className="text-2xl font-extrabold text-stone-900">
            2. SIFT Descriptor, DoG Scale-Space Detector &amp; Lowe’s Ratio Test
          </h2>
          <p className="text-sm text-stone-600 mt-1 max-w-3xl leading-relaxed">
            <strong>SIFT (Scale-Invariant Feature Transform)</strong> is BOTH a <strong>128-D HOG-based descriptor</strong> (Slides 41–43)
            and a <strong>Difference-of-Gaussians (DoG) blob detector</strong> (Slides 44–58) — followed by{' '}
            <strong>Lowe’s Distance Ratio Test</strong> (<MathTex tex="d_1 / d_2 < 0.8" />, Slides 67–72) to reject ambiguous and false matches.
          </p>
        </div>

        {/* Sub-tab switcher following EXACT slide order */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#e8e0cf]">
          <button
            type="button"
            onClick={() => setTab('descriptor')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'descriptor'
                ? 'bg-[#7e22ce] text-white border-[#7e22ce] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <Grid3x3 className="w-3.5 h-3.5" />
            Part A: 128-D SIFT Descriptor &amp; L₂ Norm (Slides 41–43)
          </button>
          <button
            type="button"
            onClick={() => setTab('dog')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'dog'
                ? 'bg-[#1d4ed8] text-white border-[#1d4ed8] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Part B: DoG Pyramid &amp; 26-Neighbor Extrema (Slides 44–66)
          </button>
          <button
            type="button"
            onClick={() => setTab('matching')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'matching'
                ? 'bg-[#c2410c] text-white border-[#c2410c] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            Part C: Feature Matching &amp; Lowe 0.8 Ratio (Slides 67–72)
          </button>
        </div>
      </div>}

      {/* ================================================================= */}
      {/* PART A: 128-D SIFT DESCRIPTOR & L2 NORMALIZATION (Slides 41-43)   */}
      {/* ================================================================= */}
      {tab === 'descriptor' && (
        <div className="space-y-6">
          <div className="paper-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  Interactive 16×16 Patch → 4×4 Cells × 8 Orientation Bins = 128-D Vector
                </h3>
                <p className="text-xs text-stone-600 mt-0.5 max-w-2xl">
                  Click any of the <strong>16 spatial cells</strong> below to inspect its 8-bin gradient histogram and see where it sits in the 128-D SIFT vector.
                  Then drag the <strong>affine illumination sliders</strong> <MathTex tex="I' = \alpha I + \beta" /> to verify Slide 42!
                </p>
              </div>
              <span className="px-3 py-1 rounded-xl bg-[#f3e8ff] border border-[#d8b4fe] text-[#7e22ce] text-xs font-mono font-bold">
                4 × 4 × 8 = 128 floats
              </span>
            </div>

            {/* Illumination controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#faf6ec] border border-[#e5decb] rounded-xl p-4">
              <SliderControl
                label={<>Contrast Scale <MathTex tex="\alpha" /> (Multiplicative)</>}
                value={alpha}
                min={0.3}
                max={3.0}
                step={0.1}
                decimals={1}
                unit="×"
                accent="intrinsics"
                onChange={setAlpha}
                quickButtons={[
                  { label: '0.5× (Dark)', value: 0.5 },
                  { label: '1.0× (Same)', value: 1.0 },
                  { label: '2.0× (Bright)', value: 2.0 },
                ]}
              />
              <SliderControl
                label={<>Brightness Shift <MathTex tex="+\beta" /> (Additive)</>}
                value={beta}
                min={-60}
                max={80}
                step={5}
                accent="translation"
                onChange={setBeta}
                quickButtons={[
                  { label: '-40', value: -40 },
                  { label: '0', value: 0 },
                  { label: '+50', value: 50 },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5 items-start">
              {/* Clickable 4x4 SIFT Spatial Grid */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-stone-700 text-center">
                  Derotated 16×16 Patch (4×4 Cells — Click a Cell!)
                </div>
                <div className="grid grid-cols-4 gap-1.5 p-2.5 rounded-xl bg-[#f5efe2] border border-[#dcd2bc]">
                  {BASE_SIFT_CELLS.map((bins, idx) => {
                    const isSel = idx === selectedCell;
                    const maxBin = bins.indexOf(Math.max(...bins));
                    const angleDeg = maxBin * 45;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedCell(idx)}
                        className={`aspect-square rounded-lg border flex flex-col items-center justify-center transition cursor-pointer relative ${
                          isSel
                            ? 'bg-[#f3e8ff] border-[#7e22ce] ring-2 ring-[#7e22ce]/30 shadow-sm'
                            : 'bg-[#fffefb] border-[#dcd2bc] hover:bg-[#faf5ff]'
                        }`}
                      >
                        <span className="text-[9px] font-mono font-bold text-stone-400 absolute top-1 left-1.5">
                          C{idx + 1}
                        </span>
                        {/* Mini orientation compass star inside cell */}
                        <svg viewBox="0 0 36 36" className="w-9 h-9">
                          <circle cx="18" cy="18" r="13" fill="none" stroke="#e2d9c5" strokeWidth="1" />
                          {bins.map((mag, b) => {
                            const rad = (b * 45 * Math.PI) / 180;
                            const len = (mag / 21) * 12;
                            return (
                              <line
                                key={b}
                                x1="18"
                                y1="18"
                                x2={18 + Math.cos(rad) * len}
                                y2={18 - Math.sin(rad) * len}
                                stroke={b === maxBin ? '#7e22ce' : '#94a3b8'}
                                strokeWidth={b === maxBin ? 2.2 : 1.1}
                                strokeLinecap="round"
                              />
                            );
                          })}
                        </svg>
                        <span className="text-[8.5px] font-mono text-stone-500">{angleDeg}°</span>
                      </button>
                    );
                  })}
                </div>
                <div className="text-[11px] text-stone-600 text-center">
                  Cell <strong>C{selectedCell + 1}</strong> → indices{' '}
                  <code className="bg-[#f3e8ff] text-[#7e22ce] px-1 rounded font-bold">
                    [{selectedCell * 8}..{selectedCell * 8 + 7}]
                  </code>{' '}
                  in the 128-D vector.
                </div>
              </div>

              {/* Selected Cell Histogram + L2 Normalization Proof */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Unnormalized HOG */}
                  <div className="rounded-xl border border-[#fed7aa] bg-[#fff8f1] p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#c2410c]">Before L₂ Norm (Cell C{selectedCell + 1})</span>
                      <span className="font-mono text-[11px] font-bold text-[#c2410c]">
                        SSD = {descMetrics.rawSsd.toFixed(0)}
                      </span>
                    </div>
                    <svg viewBox="0 0 220 105" className="w-full h-24 rounded-lg border border-[#fed7aa]" style={{ backgroundColor: '#fdfbf5' }}>
                      <rect width="220" height="105" fill="#fdfbf5" />
                      <line x1="10" y1="88" x2="210" y2="88" stroke="#94a3b8" strokeWidth="1" />
                      {descMetrics.cellRaw.map((v, i) => {
                        const hBase = Math.min(74, (v / 55) * 74);
                        const hNew = Math.min(74, (descMetrics.cellScaled[i] / 55) * 74);
                        const x = 16 + i * 24;
                        return (
                          <g key={i}>
                            <rect x={x} y={88 - hBase} width="8" height={hBase} fill="#15803d" rx="1.5" />
                            <rect x={x + 9} y={88 - hNew} width="8" height={hNew} fill="#c2410c" rx="1.5" />
                            <text x={x + 8} y="100" textAnchor="middle" fontSize="7.5" fill="#64748b">
                              {i * 45}°
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                    <p className="text-[11px] text-stone-700 leading-relaxed">
                      <strong className="text-[#15803d]">+β ({beta >= 0 ? `+${beta}` : beta}) vanished already</strong> (gradients subtract neighbors!),
                      but <strong className="text-[#c2410c]">α = {alpha.toFixed(1)}×</strong> scales every bin height!
                    </p>
                  </div>

                  {/* L2 Normalized SIFT */}
                  <div className="rounded-xl border border-[#86efac] bg-[#f4fbf6] p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#15803d]">After L₂ Norm: v̄ = v / ‖v‖₂</span>
                      <span className="font-mono text-[11px] font-bold text-[#15803d]">
                        SSD = {descMetrics.l2Ssd.toFixed(4)} ✓
                      </span>
                    </div>
                    <svg viewBox="0 0 220 105" className="w-full h-24 rounded-lg border border-[#bbf7d0]" style={{ backgroundColor: '#fdfbf5' }}>
                      <rect width="220" height="105" fill="#fdfbf5" />
                      <line x1="10" y1="88" x2="210" y2="88" stroke="#94a3b8" strokeWidth="1" />
                      {descMetrics.cellL2Base.map((v, i) => {
                        const hBase = Math.min(74, (v / 0.25) * 74);
                        const hNew = Math.min(74, (descMetrics.cellL2Scaled[i] / 0.25) * 74);
                        const x = 16 + i * 24;
                        return (
                          <g key={i}>
                            <rect x={x} y={88 - hBase} width="8" height={hBase} fill="#15803d" rx="1.5" />
                            <rect x={x + 9} y={88 - hNew} width="8" height={hNew} fill="#1d4ed8" rx="1.5" />
                            <text x={x + 8} y="100" textAnchor="middle" fontSize="7.5" fill="#64748b">
                              {i * 45}°
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                    <p className="text-[11px] text-stone-700 leading-relaxed">
                      Dividing by <MathTex tex="\|v\|_2" /> cancels <MathTex tex="\alpha" /> completely! Green (original) and blue (illuminated) bars are{' '}
                      <strong>100% identical!</strong>
                    </p>
                  </div>
                </div>

                {/* Why 4x4 & 8 bins + Viewpoint robustness (Slides 42, 61, 63) */}
                <div className="rounded-xl bg-[#faf6ec] border border-[#e5decb] p-4 text-xs space-y-2">
                  <div className="font-bold text-stone-900">Why SIFT Uses 4×4 Cells &amp; 8 Bins (Slides 42 &amp; 63 — Exam Favorite!)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-stone-700">
                    <div className="bg-[#fffefb] rounded-lg border border-[#e2d9c5] p-2.5">
                      <strong className="text-[#7e22ce]">Spatial Tolerance:</strong> Pooling gradients inside each 4×4 pixel cell lets features shift slightly without breaking the histogram → handles up to <strong>50° out-of-plane viewpoint rotation</strong>!
                    </div>
                    <div className="bg-[#fffefb] rounded-lg border border-[#e2d9c5] p-2.5">
                      <strong className="text-[#b45309]">Sweet Spot (Slide 63):</strong> <MathTex tex="1\times 1" /> single histogram has terrible distinctiveness. Matching accuracy peaks/plateaus right around <strong>4×4 cells × 8 orientations (128-D)</strong>!
                    </div>
                    <div className="bg-[#fffefb] rounded-lg border border-[#e2d9c5] p-2.5">
                      <strong className="text-[#15803d]">Non-Affine Lighting:</strong> SIFT even clamps normalized entries at 0.2 and re-normalizes, making it resilient to harsh saturation/specularities too!
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* PART B: DoG SCALE-SPACE PYRAMID & 26-NEIGHBOR EXTREMA (Slides 44-66) */}
      {/* ================================================================= */}
      {tab === 'dog' && (
        <div className="space-y-6">
          {/* 1. DoG approximates LoG + Scale-Space Pyramid */}
          <div className="paper-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  SIFT Detector: Difference of Gaussians (DoG) &amp; Scale-Space Pyramid (Slides 44–58)
                </h3>
                <p className="text-xs text-stone-600 mt-1 max-w-3xl leading-relaxed">
                  Computing exact <MathTex tex="\mathrm{LoG} = \nabla^2 G_\sigma" /> at every scale is slow. Lowe’s trick:
                  just subtract two adjacent Gaussian-blurred images! By the <strong>Heat Diffusion Equation</strong>,{' '}
                  <MathTex tex="\mathrm{DoG}(x,y) = G_{k\sigma} - G_\sigma \approx (k-1)\sigma^2 \nabla^2 G_\sigma" />!
                </p>
              </div>
              <span className="px-3 py-1 rounded-xl bg-[#dbeafe] border border-[#93c5fd] text-[#1d4ed8] text-xs font-mono font-bold">
                k = 2^(1/{scalesPerOctave}) = {kFactor.toFixed(3)}
              </span>
            </div>

            <div className="bg-[#faf6ec] border border-[#e5decb] rounded-xl p-4">
              <SliderControl
                label={<>Intervals per Octave <MathTex tex="s" /> (Slide 62: optimal is s = 3!)</>}
                value={scalesPerOctave}
                min={1}
                max={6}
                step={1}
                accent="camera"
                onChange={setScalesPerOctave}
                quickButtons={[
                  { label: 's = 1 (Coarse)', value: 1 },
                  { label: 's = 3 (Lowe Optimal!)', value: 3 },
                  { label: 's = 5 (Fine)', value: 5 },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* LoG vs DoG curve overlay */}
              <div className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-stone-900">1D LoG vs. DoG Approximation (Slide 44)</span>
                  <div className="flex items-center gap-3 text-[11px] font-bold">
                    <span className="text-[#15803d]">— Exact LoG</span>
                    <span className="text-[#1d4ed8]">- - DoG (k={kFactor.toFixed(2)})</span>
                  </div>
                </div>
                <svg viewBox="0 0 320 155" className="w-full rounded-lg border border-[#e2d9c5]" style={{ backgroundColor: '#fdfbf5' }}>
                  <rect width="320" height="155" fill="#fdfbf5" />
                  <line x1="16" y1="108" x2="304" y2="108" stroke="#94a3b8" strokeWidth="1" />
                  <line x1="160" y1="14" x2="160" y2="140" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="3 3" />
                  {/* Exact LoG */}
                  <path
                    d={dogVsLogCurves.logNorm
                      .map((v, i) => {
                        const px = 16 + (i / (dogVsLogCurves.logNorm.length - 1)) * 288;
                        const py = 108 - v * 82;
                        return `${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
                      })
                      .join(' ')}
                    fill="none"
                    stroke="#15803d"
                    strokeWidth="2.6"
                  />
                  {/* DoG */}
                  <path
                    d={dogVsLogCurves.dogNorm
                      .map((v, i) => {
                        const px = 16 + (i / (dogVsLogCurves.dogNorm.length - 1)) * 288;
                        const py = 108 - v * 82;
                        return `${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
                      })
                      .join(' ')}
                    fill="none"
                    stroke="#1d4ed8"
                    strokeWidth="2.4"
                    strokeDasharray="6 4"
                  />
                  <text x="160" y="149" textAnchor="middle" fontSize="9" fill="#475569" fontWeight="600">
                    Larger s → k closer to 1 → DoG hugs exact LoG even tighter!
                  </text>
                </svg>
              </div>

              {/* Scale-Space Pyramid visual (Slide 57) */}
              <div className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-stone-900">Octave Pyramid: Downsample 2× When kⁱ = 2 (Slide 57)</span>
                  <span className="font-mono text-[10px] font-bold text-[#b45309] bg-[#fef3c7] px-2 py-0.5 rounded">
                    σ₀ = 1.6, 5 octaves
                  </span>
                </div>
                <svg viewBox="0 0 320 155" className="w-full rounded-lg border border-[#e2d9c5]" style={{ backgroundColor: '#fdfbf5' }}>
                  <rect width="320" height="155" fill="#fdfbf5" />
                  {/* Octave 1 (Full Res) */}
                  <g transform="translate(14, 18)">
                    <text x="42" y="-5" textAnchor="middle" fontSize="9" fontWeight="800" fill="#15803d">Octave 1 (1×)</text>
                    {Array.from({ length: Math.min(scalesPerOctave + 2, 6) }).map((_, i) => (
                      <rect
                        key={i}
                        x={i * 4}
                        y={8 + i * 16}
                        width="72"
                        height="22"
                        rx="3"
                        fill={i === 0 || i === Math.min(scalesPerOctave + 2, 6) - 1 ? '#e2e8f0' : '#dcfce7'}
                        stroke="#15803d"
                        strokeWidth="1.2"
                      />
                    ))}
                    <text x="44" y="128" textAnchor="middle" fontSize="8" fill="#475569">
                      {scalesPerOctave + 3} Gauss → {scalesPerOctave + 2} DoG
                    </text>
                  </g>
                  {/* Arrow downsample 2x */}
                  <text x="112" y="72" fontSize="10" fontWeight="800" fill="#c2410c">÷2 →</text>
                  {/* Octave 2 (Half Res) */}
                  <g transform="translate(144, 34)">
                    <text x="30" y="-5" textAnchor="middle" fontSize="9" fontWeight="800" fill="#1d4ed8">Octave 2 (½×)</text>
                    {Array.from({ length: Math.min(scalesPerOctave + 2, 6) }).map((_, i) => (
                      <rect
                        key={i}
                        x={i * 3}
                        y={6 + i * 13}
                        width="50"
                        height="17"
                        rx="3"
                        fill={i === 0 || i === Math.min(scalesPerOctave + 2, 6) - 1 ? '#e2e8f0' : '#dbeafe'}
                        stroke="#1d4ed8"
                        strokeWidth="1.2"
                      />
                    ))}
                  </g>
                  {/* Arrow downsample 2x */}
                  <text x="214" y="72" fontSize="10" fontWeight="800" fill="#c2410c">÷2 →</text>
                  {/* Octave 3 (Quarter Res) */}
                  <g transform="translate(245, 50)">
                    <text x="24" y="-5" textAnchor="middle" fontSize="9" fontWeight="800" fill="#7e22ce">Octave 3 (¼×)</text>
                    {Array.from({ length: Math.min(scalesPerOctave + 2, 6) }).map((_, i) => (
                      <rect
                        key={i}
                        x={i * 2.5}
                        y={4 + i * 10}
                        width="36"
                        height="13"
                        rx="2"
                        fill={i === 0 || i === Math.min(scalesPerOctave + 2, 6) - 1 ? '#e2e8f0' : '#f3e8ff'}
                        stroke="#7e22ce"
                        strokeWidth="1.2"
                      />
                    ))}
                  </g>
                  <text x="160" y="148" textAnchor="middle" fontSize="8.5" fill="#475569" fontWeight="600">
                    Why downsample 2×? Convolving a tiny image with a small kernel beats a huge kernel!
                  </text>
                </svg>
              </div>
            </div>

            <ExpandableDerivation title="Heat Equation Proof: Why Does DoG Approximate LoG? (Slide 44)">
              <p>
                A 2D Gaussian <MathTex tex="G_\sigma(x,y)" /> satisfies the <strong>Heat Diffusion Equation</strong>:
              </p>
              <MathTex display tex="\frac{\partial G_\sigma}{\partial \sigma} = \sigma \nabla^2 G_\sigma" />
              <p>
                Approximating the derivative with a finite difference between scale <MathTex tex="\sigma" /> and{' '}
                <MathTex tex="k\sigma" /> gives:
              </p>
              <MathTex
                display
                tex="\sigma \nabla^2 G_\sigma \approx \frac{G_{k\sigma} - G_\sigma}{k\sigma - \sigma} \implies G_{k\sigma} - G_\sigma \approx (k - 1)\,\sigma^2 \nabla^2 G_\sigma"
              />
              <p>
                The constant factor <MathTex tex="(k-1)" /> doesn’t change where extrema occur, AND notice the{' '}
                <MathTex tex="\sigma^2" /> factor for <strong>scale normalization comes out FOR FREE!</strong>
              </p>
            </ExpandableDerivation>
          </div>

          {/* 2. Interactive 26-Neighbor Scale-Space Extrema Checker (Slide 45) */}
          <div className="paper-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  Interactive 26-Neighbor Scale-Space Extrema Detector (Slide 45)
                </h3>
                <p className="text-xs text-stone-600 mt-0.5 max-w-2xl">
                  To detect a SIFT keypoint <MathTex tex="(x, y, s)" />, compare the center DoG pixel <MathTex tex="\mathbf{X}" /> to{' '}
                  <strong>8 neighbors in the same scale + 9 in scale below + 9 in scale above = 26 neighbors</strong>. It is a keypoint ONLY if it is strictly greater than ALL 26 (local max) or strictly less than ALL 26 (local min)!
                </p>
              </div>
              <div
                className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 ${
                  extremaAnalysis.isExtremum
                    ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]'
                    : 'bg-[#fff1f2] border-[#f43f5e] text-[#be123c]'
                }`}
              >
                {extremaAnalysis.isExtremum ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    {extremaAnalysis.isMax ? 'LOCAL MAX → SIFT KEYPOINT ✓' : 'LOCAL MIN → SIFT KEYPOINT ✓'}
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4" /> NOT AN EXTREMUM (Discard)
                  </>
                )}
              </div>
            </div>

            <div className="bg-[#faf6ec] border border-[#e5decb] rounded-xl p-4">
              <SliderControl
                label={<>Center Pixel Value <MathTex tex="\mathrm{DoG}(x, y, s)" /> (Neighbors span [{extremaAnalysis.minN} .. {extremaAnalysis.maxN}])</>}
                value={centerDoG}
                min={0}
                max={50}
                step={1}
                accent="image"
                onChange={setCenterDoG}
                quickButtons={[
                  { label: '42 (Local Max ✓)', value: 42 },
                  { label: '32 (Blocked by 34 above!)', value: 32 },
                  { label: '5 (Local Min ✓)', value: 5 },
                ]}
              />
            </div>

            {/* 3 Side-by-Side 3x3 Scale Slices */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { title: 'Scale s − 1 (9 neighbors)', grid: DOG_BELOW, isCenterSlice: false },
                { title: 'Current Scale s (8 neighbors + X)', grid: DOG_CURR, isCenterSlice: true },
                { title: 'Scale s + 1 (9 neighbors)', grid: DOG_ABOVE, isCenterSlice: false },
              ].map((slice) => (
                <div key={slice.title} className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-3.5 space-y-2">
                  <div className="text-xs font-bold text-stone-800 text-center">{slice.title}</div>
                  <div className="grid grid-cols-3 gap-1.5 max-w-[190px] mx-auto">
                    {slice.grid.flatMap((row, r) =>
                      row.map((val, c) => {
                        const isX = slice.isCenterSlice && r === 1 && c === 1;
                        if (isX) {
                          return (
                            <div
                              key={`${r}-${c}`}
                              className="aspect-square rounded-lg bg-[#7e22ce] text-white font-mono font-extrabold text-sm flex flex-col items-center justify-center shadow-sm ring-2 ring-[#7e22ce]/30"
                            >
                              <span className="text-[9px] opacity-80">X</span>
                              <span>{centerDoG}</span>
                            </div>
                          );
                        }
                        const beatsMax = val >= centerDoG;
                        const beatsMin = val <= centerDoG;
                        const blocks = !extremaAnalysis.isMax && !extremaAnalysis.isMin && ((centerDoG >= 22 && beatsMax) || (centerDoG < 22 && beatsMin));
                        return (
                          <div
                            key={`${r}-${c}`}
                            className={`aspect-square rounded-lg border font-mono font-bold text-xs flex items-center justify-center ${
                              extremaAnalysis.isExtremum
                                ? 'bg-[#dcfce7] border-[#86efac] text-[#15803d]'
                                : blocks
                                  ? 'bg-[#ffe4e6] border-[#f43f5e] text-[#be123c] ring-1 ring-[#f43f5e]'
                                  : 'bg-[#f8f5ec] border-[#e2d9c5] text-stone-600'
                            }`}
                          >
                            {val}
                          </div>
                        );
                      }),
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3. Slide 60-66 Exam Facts: Output, Repeatability & SIFT vs Harris Params */}
          <div className="paper-card rounded-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
              <Sliders className="w-5 h-5 text-[#b45309]" />
              SIFT Output, Repeatability Benchmarks &amp; Tunable Parameters (Slides 60–66)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#faf6ec] border border-[#e2d9c5] p-3.5 space-y-1.5">
                <div className="font-bold text-[#7e22ce]">SIFT Output per Feature (Slide 60)</div>
                <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                  <li><strong>128-D Descriptor</strong> (float vector)</li>
                  <li><strong>Location</strong> <MathTex tex="(x, y)" /> (2 values)</li>
                  <li><strong>Scale</strong> <MathTex tex="s" /> (1 scalar)</li>
                  <li><strong>Orientation</strong> <MathTex tex="\theta" /> (1 scalar)</li>
                </ul>
                <div className="text-[11px] font-semibold text-stone-500 pt-1">
                  Speed (VGA 640×480): ~30 FPS CPU / ~200 FPS GPU
                </div>
              </div>

              <div className="rounded-xl bg-[#f4fbf6] border border-[#bbf7d0] p-3.5 space-y-1.5">
                <div className="font-bold text-[#15803d]">Repeatability Benchmarks (Slides 61–62)</div>
                <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                  <li><strong>At 50° viewpoint change:</strong> ~75% keypoint location, ~65% loc+orientation, ~50% nearest descriptor!</li>
                  <li><strong>At 2× image zoom:</strong> SIFT stays <strong>~80–90%</strong> with <MathTex tex="s=3" /> scales/octave (vs. Harris ~18%!).</li>
                  <li><strong>Object Recognition (Slide 64):</strong> 4-pt RANSAC (planar) or 5-pt RANSAC (rigid 3D).</li>
                </ul>
              </div>

              <div className="rounded-xl bg-[#fffcf2] border border-[#fde68a] p-3.5 space-y-1.5">
                <div className="font-bold text-[#b45309]">Tunable Parameters (Slide 66)</div>
                <div className="text-stone-700 space-y-1">
                  <p>
                    <strong>SIFT (9 params):</strong> patch size (16×16), Gaussian <MathTex tex="\sigma" />, subpatches (4×4), bins (8), orientation threshold, octaves (5), scales/octave (3), <MathTex tex="\sigma_0=1.6" />, distance ratio (0.8).
                  </p>
                  <p>
                    <strong>Harris (6 params):</strong> patch size, Gaussian <MathTex tex="\sigma" />, magic <MathTex tex="k" />, response threshold, NMS window size, grid bucketing.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* PART C: FEATURE MATCHING & LOWE'S 0.8 DISTANCE RATIO (Slides 67-72) */}
      {/* ================================================================= */}
      {tab === 'matching' && (
        <div className="space-y-6">
          <div className="paper-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  Interactive Lowe’s Distance Ratio Test: <MathTex tex="d_1 / d_2 < 0.8" /> (Slides 67–72)
                </h3>
                <p className="text-xs text-stone-600 mt-1 max-w-3xl leading-relaxed">
                  Simply picking the closest descriptor (<MathTex tex="d_1" />) fails when the true match is occluded/absent OR when repetitive textures (windows, tiles) create ambiguous twins.
                  <strong> Ratio Test</strong> compares the closest distance <MathTex tex="d_1" /> to the 2nd-closest <MathTex tex="d_2" /> (which estimates the local density of false matches!).
                </p>
              </div>
              <div
                className={`px-3.5 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 ${
                  matchAccepted
                    ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]'
                    : 'bg-[#fff1f2] border-[#f43f5e] text-[#be123c]'
                }`}
              >
                {matchAccepted ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    ACCEPT MATCH (d₁/d₂ = {ratio.toFixed(2)} &lt; {ratioThresh.toFixed(2)})
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4" />
                    REJECT MATCH (d₁/d₂ = {ratio.toFixed(2)} ≥ {ratioThresh.toFixed(2)})
                  </>
                )}
              </div>
            </div>

            {/* Scenario Presets */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setD1(0.22);
                  setD2(0.74);
                  setRatioThresh(0.8);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#dcfce7] border border-[#86efac] text-[#15803d] hover:bg-[#bbf7d0] cursor-pointer"
              >
                Preset 1: Distinct True Match (r = 0.30 ✓)
              </button>
              <button
                type="button"
                onClick={() => {
                  setD1(0.28);
                  setD2(0.31);
                  setRatioThresh(0.8);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#ffedd5] border border-[#fdba74] text-[#c2410c] hover:bg-[#fed7aa] cursor-pointer"
              >
                Preset 2: Repetitive Windows — Ambiguous! (r = 0.90 ✗)
              </button>
              <button
                type="button"
                onClick={() => {
                  setD1(0.68);
                  setD2(0.75);
                  setRatioThresh(0.8);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#ffe4e6] border border-[#fda4af] text-[#be123c] hover:bg-[#fecdd3] cursor-pointer"
              >
                Preset 3: Occluded / Background Clutter (r = 0.91 ✗)
              </button>
            </div>

            {/* Sliders */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#faf6ec] border border-[#e5decb] rounded-xl p-4">
              <SliderControl
                label={<>Closest Match Distance <MathTex tex="d_1" /></>}
                value={d1}
                min={0.05}
                max={0.9}
                step={0.01}
                decimals={2}
                accent="world"
                onChange={(v) => {
                  setD1(v);
                  if (v >= d2) setD2(Math.min(1.0, Number((v + 0.05).toFixed(2))));
                }}
              />
              <SliderControl
                label={<>2nd-Closest Distance <MathTex tex="d_2" /></>}
                value={safeD2}
                min={Math.min(0.95, Number((d1 + 0.02).toFixed(2)))}
                max={1.0}
                step={0.01}
                decimals={2}
                accent="translation"
                onChange={setD2}
              />
              <SliderControl
                label={<>Lowe Ratio Threshold <MathTex tex="\tau" /></>}
                value={ratioThresh}
                min={0.4}
                max={0.98}
                step={0.02}
                decimals={2}
                accent="image"
                onChange={setRatioThresh}
                quickButtons={[
                  { label: '0.60 (Strict)', value: 0.6 },
                  { label: '0.80 (Lowe Default!)', value: 0.8 },
                  { label: '0.90 (Loose)', value: 0.9 },
                ]}
              />
            </div>

            {/* Visual Row: Descriptor Space + Slide 72 Empirical PDF */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Descriptor Space Visual */}
              <div className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-4 space-y-2">
                <div className="text-xs font-bold text-stone-900">
                  Descriptor Space Around Query Keypoint <MathTex tex="q" />
                </div>
                <svg viewBox="0 0 280 185" className="w-full rounded-lg border border-[#e2d9c5]" style={{ backgroundColor: '#fdfbf5' }}>
                  <rect width="280" height="185" fill="#fdfbf5" />
                  {/* Center query q at (140, 95) */}
                  {/* d2 outer circle */}
                  <circle cx="140" cy="95" r={safeD2 * 80} fill="none" stroke="#c2410c" strokeWidth="1.6" strokeDasharray="4 3" />
                  {/* Acceptance threshold circle tau * d2 */}
                  <circle
                    cx="140"
                    cy="95"
                    r={ratioThresh * safeD2 * 80}
                    fill={matchAccepted ? '#dcfce7' : '#ffe4e6'}
                    opacity="0.45"
                    stroke="#7e22ce"
                    strokeWidth="1.4"
                  />
                  {/* Background clutter dots outside d2 */}
                  {[
                    [42, 42],
                    [232, 48],
                    [50, 152],
                    [236, 148],
                    [198, 28],
                  ].map(([cx, cy], idx) => (
                    <circle key={idx} cx={cx} cy={cy} r="3.5" fill="#94a3b8" />
                  ))}
                  {/* 2nd closest dot */}
                  <line x1="140" y1="95" x2={140 + safeD2 * 80 * Math.cos(-0.45)} y2={95 + safeD2 * 80 * Math.sin(-0.45)} stroke="#c2410c" strokeWidth="1.8" />
                  <circle cx={140 + safeD2 * 80 * Math.cos(-0.45)} cy={95 + safeD2 * 80 * Math.sin(-0.45)} r="5.5" fill="#c2410c" stroke="#fff" strokeWidth="1.4" />
                  <text
                    x={Math.min(242, 148 + safeD2 * 80 * Math.cos(-0.45))}
                    y={Math.max(18, 92 + safeD2 * 80 * Math.sin(-0.45))}
                    fontSize="9.5"
                    fontWeight="800"
                    fill="#c2410c"
                  >
                    d₂={safeD2.toFixed(2)}
                  </text>
                  {/* Closest dot */}
                  <line x1="140" y1="95" x2={140 - d1 * 80 * Math.cos(0.35)} y2={95 - d1 * 80 * Math.sin(0.35)} stroke="#15803d" strokeWidth="2.2" />
                  <circle cx={140 - d1 * 80 * Math.cos(0.35)} cy={95 - d1 * 80 * Math.sin(0.35)} r="6" fill="#15803d" stroke="#fff" strokeWidth="1.5" />
                  <text
                    x={Math.max(8, 102 - d1 * 80 * Math.cos(0.35))}
                    y={Math.max(18, 88 - d1 * 80 * Math.sin(0.35))}
                    fontSize="9.5"
                    fontWeight="800"
                    fill="#15803d"
                  >
                    d₁={d1.toFixed(2)}
                  </text>
                  {/* Query q */}
                  <circle cx="140" cy="95" r="6.5" fill="#1d4ed8" stroke="#fff" strokeWidth="2" />
                  <text x="140" y="114" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#1d4ed8">
                    Query q
                  </text>
                  <text x="140" y="177" textAnchor="middle" fontSize="8.5" fill="#475569" fontWeight="600">
                    Shaded ring = τ·d₂ = {(ratioThresh * safeD2).toFixed(2)} (d₁ must sit inside!)
                  </text>
                </svg>
              </div>

              {/* Slide 72 Empirical PDF Plot */}
              <div className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-stone-900">Slide 72: Where Does 0.8 Come From?</span>
                  <span className="text-[10px] font-mono text-stone-500">40,000 keypoints test</span>
                </div>
                <svg viewBox="0 0 280 185" className="w-full rounded-lg border border-[#e2d9c5]" style={{ backgroundColor: '#fdfbf5' }}>
                  <rect width="280" height="185" fill="#fdfbf5" />
                  <line x1="28" y1="150" x2="266" y2="150" stroke="#94a3b8" strokeWidth="1.2" />
                  <line x1="28" y1="18" x2="28" y2="150" stroke="#94a3b8" strokeWidth="1.2" />

                  {/* True match PDF (green) */}
                  <path
                    d={Array.from({ length: 81 }, (_, i) => {
                      const r = i / 80;
                      const px = 28 + r * 234;
                      const py = 150 - Math.min(122, gaussPdf(r, 0.46, 0.16) * 44);
                      return `${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
                    }).join(' ')}
                    fill="none"
                    stroke="#15803d"
                    strokeWidth="2.4"
                  />
                  {/* False match PDF (red/orange) */}
                  <path
                    d={Array.from({ length: 81 }, (_, i) => {
                      const r = i / 80;
                      const px = 28 + r * 234;
                      const py = 150 - Math.min(122, gaussPdf(r, 0.91, 0.085) * 26);
                      return `${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
                    }).join(' ')}
                    fill="none"
                    stroke="#be123c"
                    strokeWidth="2.4"
                  />

                  {/* Current threshold vertical line */}
                  {(() => {
                    const tx = 28 + ratioThresh * 234;
                    const rx = 28 + Math.min(1, ratio) * 234;
                    return (
                      <g>
                        <rect x={tx} y="18" width={262 - tx} height="132" fill="#ffe4e6" opacity="0.35" />
                        <line x1={tx} y1="18" x2={tx} y2="150" stroke="#be123c" strokeWidth="2" strokeDasharray="4 3" />
                        <text x={Math.min(tx - 4, 215)} y="30" textAnchor="end" fontSize="9" fontWeight="800" fill="#be123c">
                          τ={ratioThresh.toFixed(2)}
                        </text>
                        {/* Current query ratio marker */}
                        <circle cx={rx} cy="150" r="5" fill="#7e22ce" stroke="#fff" strokeWidth="1.5" />
                        <text x={rx} y="166" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#7e22ce">
                          r={ratio.toFixed(2)}
                        </text>
                      </g>
                    );
                  })()}

                  <text x="95" y="42" fontSize="9" fontWeight="800" fill="#15803d">Correct matches</text>
                  <text x="200" y="54" fontSize="9" fontWeight="800" fill="#be123c">Incorrect</text>
                  <text x="28" y="178" fontSize="8" fill="#64748b">0.0</text>
                  <text x="145" y="178" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#475569">Distance Ratio d₁ / d₂</text>
                  <text x="262" y="178" textAnchor="end" fontSize="8" fill="#64748b">1.0</text>
                </svg>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg bg-[#dcfce7] border border-[#86efac] px-2.5 py-1.5 text-[#15803d] font-bold">
                    False Matches Rejected: ~{slide72Stats.falseRejectedPct.toFixed(0)}%
                  </div>
                  <div className="rounded-lg bg-[#fef3c7] border border-[#fcd34d] px-2.5 py-1.5 text-[#92400e] font-bold">
                    True Matches Lost: ~{slide72Stats.trueDiscardedPct.toFixed(1)}%
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#f4f8ff] border border-[#bfdbfe] p-4 text-xs text-stone-800 space-y-1.5 leading-relaxed">
              <div className="font-bold text-[#1d4ed8] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" /> Exam Must-Know (Slides 70–72): Why 0.8 &amp; Curse of Dimensionality
              </div>
              <p>
                <strong>1. Where does 0.8 come from?</strong> Lowe measured 40,000 keypoints (random scale/orientation, 30° viewpoint, 2% noise):{' '}
                <strong><MathTex tex="d_1 / d_2 < 0.8" /> eliminates 90% of incorrect matches while discarding &lt; 5% of correct matches!</strong>
              </p>
              <p>
                <strong>2. Why not a fixed threshold <MathTex tex="d_1 < T" />?</strong> In <strong>128-D space (Curse of Dimensionality)</strong>,
                some regions of descriptor space are dense and others sparse — <MathTex tex="d_2" /> automatically estimates the local density of background false matches!
              </p>
            </div>
          </div>

          <WorkedExampleBox
            title="Worked Check (Slides 69–72): Applying Lowe’s Ratio Test on an Exam"
            knowns={
              <p>
                Query SIFT feature <MathTex tex="q" /> is compared against all features in Image 2.
                Its 3 smallest Euclidean distances are <MathTex tex="d_1 = 0.34" />, <MathTex tex="d_2 = 0.40" />, <MathTex tex="d_3 = 0.82" />.
              </p>
            }
            formula={
              <p>
                Accept the match with <MathTex tex="d_1" /> if and only if{' '}
                <MathTex tex="\frac{d_1}{d_2} < 0.8" />.
              </p>
            }
            substitution={
              <p>
                <MathTex tex="\frac{d_1}{d_2} = \frac{0.34}{0.40} = 0.85" />.
              </p>
            }
            check={
              <p>
                Since <MathTex tex="0.85 \ge 0.80" />, <strong>REJECT this match!</strong> Even though <MathTex tex="d_1 = 0.34" /> looks fairly small,
                the runner-up <MathTex tex="d_2 = 0.40" /> is almost equally close (classic repetitive-texture ambiguity).
              </p>
            }
          />
        </div>
      )}
    </div>
  );
}
