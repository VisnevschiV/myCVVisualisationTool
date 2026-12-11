import { useEffect, useMemo, useState } from 'react';
import {
  ScanSearch,
  Binary,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RotateCcw,
  Play,
  Pause,
  Zap,
  StepForward,
  Sliders,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import { ExpandableDerivation, WorkedExampleBox } from '../../components/NotebookPrimitives';

type SimTab = 'template_filter' | 'metrics_cost' | 'census_hamming';
type SceneDistortion = 'clean' | 'brighter' | 'rotated' | 'clutter';

// ============================================================================
// TAB 1 DATA: 5x5 Template H (a crisp 'L / Arrow' shape) & 12x12 Scene I
// Matches Slides 5-9: finding a feature with a cross-correlation filter!
// ============================================================================
const TEMPLATE_5X5: number[][] = [
  [0, 1, 0, 0, 0],
  [0, 1, 0, 0, 0],
  [0, 1, 0, 0, 0],
  [0, 1, 1, 1, 0],
  [0, 0, 0, 0, 0],
];

// Build 12x12 scene with:
// - True matching 'L' centered at (r=3, c=3) (rows 1..5, cols 1..5)
// - A distraction solid bright square on bottom-right (shows why raw dot product gets tricked by bright blobs!)
// - Or distorted versions of the L to show Slide 9 limitations!
function buildTemplateScene(mode: SceneDistortion): number[][] {
  const S = Array.from({ length: 12 }, () => Array<number>(12).fill(15));

  // Place target 'L' around center (r=3, c=3) -> rows 1..5, cols 1..5
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      let val = TEMPLATE_5X5[dr + 2][dc + 2];
      if (mode === 'rotated') {
        // Rotate template 90 deg clockwise!
        val = TEMPLATE_5X5[2 - dc][dr + 2];
      }
      if (val === 1) {
        S[3 + dr][3 + dc] = mode === 'brighter' ? 95 : 100;
      } else if (mode === 'clutter') {
        // Cluttered bright background around the object!
        S[3 + dr][3 + dc] = (dr + dc) % 2 === 0 ? 70 : 35;
      }
    }
  }

  // Place a big bright blob at bottom-right (rows 7..10, cols 7..10)
  // Notice: RAW cross-correlation I⊗H scores HIGHER on a solid bright wall than on the actual 'L' shape!
  for (let r = 7; r <= 10; r++) {
    for (let c = 7; c <= 10; c++) {
      S[r][c] = mode === 'brighter' ? 140 : 95;
    }
  }

  // Place a second distractor horizontal bar at bottom-left
  for (let c = 1; c <= 4; c++) {
    S[9][c] = 85;
  }

  return S;
}

// Evaluate cross-correlation vs ZNCC of TEMPLATE_5X5 at center (r, c) in scene S
function evalTemplateMap(scene: number[][], useZncc: boolean) {
  const H = TEMPLATE_5X5.map((row) => row.map((v) => v * 100));
  const hFlat = H.flat();
  const muH = hFlat.reduce((a, b) => a + b, 0) / 25;
  const normH = Math.sqrt(hFlat.reduce((a, v) => a + (v - muH) * (v - muH), 0)) || 1;

  const map: number[][] = Array.from({ length: 12 }, () => Array<number>(12).fill(0));
  let bestR = 2;
  let bestC = 2;
  let bestVal = -Infinity;

  for (let r = 2; r <= 9; r++) {
    for (let c = 2; c <= 9; c++) {
      const fFlat: number[] = [];
      let rawCorr = 0;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const sv = scene[r + dr][c + dc];
          const hv = H[dr + 2][dc + 2];
          fFlat.push(sv);
          rawCorr += sv * hv;
        }
      }
      let score = rawCorr / 1000; // scaled nicely for display
      if (useZncc) {
        const muF = fFlat.reduce((a, b) => a + b, 0) / 25;
        let dot = 0;
        let normF2 = 0;
        for (let i = 0; i < 25; i++) {
          dot += (hFlat[i] - muH) * (fFlat[i] - muF);
          normF2 += (fFlat[i] - muF) * (fFlat[i] - muF);
        }
        const normF = Math.sqrt(normF2);
        score = normF > 1e-4 ? dot / (normH * normF) : 0;
      }
      map[r][c] = score;
      if (score > bestVal) {
        bestVal = score;
        bestR = r;
        bestC = c;
      }
    }
  }
  return { map, bestR, bestC, bestVal };
}

// ============================================================================
// TAB 2 DATA: 3x3 Patch for Similarity Metrics & Cost Comparison (Slides 10-12)
// ============================================================================
const BASE_PATCH_H = [
  [30, 50, 140],
  [40, 90, 160],
  [35, 110, 175],
];

function computeMetrics(H: number[][], F: number[][]) {
  const h = H.flat();
  const f = F.flat();
  const n = h.length;
  const muH = h.reduce((a, b) => a + b, 0) / n;
  const muF = f.reduce((a, b) => a + b, 0) / n;

  let dot = 0;
  let normH2 = 0;
  let normF2 = 0;
  let ssd = 0;
  let sad = 0;

  let zDot = 0;
  let zNormH2 = 0;
  let zNormF2 = 0;
  let zssd = 0;
  let zsad = 0;

  for (let i = 0; i < n; i++) {
    dot += h[i] * f[i];
    normH2 += h[i] * h[i];
    normF2 += f[i] * f[i];
    const d = h[i] - f[i];
    ssd += d * d;
    sad += Math.abs(d);

    const zh = h[i] - muH;
    const zf = f[i] - muF;
    zDot += zh * zf;
    zNormH2 += zh * zh;
    zNormF2 += zf * zf;
    const zd = zh - zf;
    zssd += zd * zd;
    zsad += Math.abs(zd);
  }

  const ncc = normH2 > 0 && normF2 > 0 ? dot / Math.sqrt(normH2 * normF2) : 0;
  const zncc = zNormH2 > 0 && zNormF2 > 0 ? zDot / Math.sqrt(zNormH2 * zNormF2) : 0;
  const angleDeg = (Math.acos(Math.max(-1, Math.min(1, ncc))) * 180) / Math.PI;
  return { muH, muF, ncc, zncc, ssd, sad, zssd, zsad, angleDeg };
}

// ============================================================================
// TAB 3 DATA: Exact Slide 13 Patch (Center = 80 -> Bit String 10101101!)
// ============================================================================
const SLIDE13_PATCH: number[][] = [
  [150, 35, 85],
  [120, 80, 90],
  [70, 80, 50],
];

// Clockwise neighbor order starting at top-left (matching Slide 13's yellow ring!)
// Writing each bit right-to-left (as shown by Slide 13's yellow arrow above the string) produces: 10101101!
const CW_RING: { r: number; c: number; name: string }[] = [
  { r: 0, c: 0, name: 'Top-Left' },
  { r: 0, c: 1, name: 'Top' },
  { r: 0, c: 2, name: 'Top-Right' },
  { r: 1, c: 2, name: 'Right' },
  { r: 2, c: 2, name: 'Bottom-Right' },
  { r: 2, c: 1, name: 'Bottom' },
  { r: 2, c: 0, name: 'Bottom-Left' },
  { r: 1, c: 0, name: 'Left' },
];

function censusBitsCW(patch: number[][]): number[] {
  const center = patch[1][1];
  return CW_RING.map(({ r, c }) => (patch[r][c] >= center ? 1 : 0));
}

export function TemplateAndSimilarityLab() {
  const [tab, setTab] = useState<SimTab>('template_filter');

  // --- Tab 1: Template Matching with a Filter (Slides 5-9) ---
  const [sceneMode, setSceneMode] = useState<SceneDistortion>('clean');
  const [useZnccMap, setUseZnccMap] = useState<boolean>(false); // Start on RAW correlation to show why bright wall fools it!
  const [scanR, setScanR] = useState<number>(3);
  const [scanC, setScanC] = useState<number>(3);
  const [scanning, setScanning] = useState<boolean>(false);

  // --- Tab 2: Similarity Metrics & Cost Comparison (Slides 10-12) ---
  const [alpha, setAlpha] = useState<number>(1.35);
  const [beta, setBeta] = useState<number>(35);
  const [patchNoise, setPatchNoise] = useState<number>(0);
  const [costPatchW, setCostPatchW] = useState<number>(9);

  // --- Tab 3: Step-by-Step Census Transform & Hamming Distance (Slide 13) ---
  const [censusStep, setCensusStep] = useState<number>(8); // 1..8 bits revealed step by step!
  const [playingCensus, setPlayingCensus] = useState<boolean>(false);
  const [gamma, setGamma] = useState<number>(1.0);
  const [offsetB, setOffsetB] = useState<number>(0);
  const [customDeltas, setCustomDeltas] = useState<number[][]>([
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ]);

  // Tab 1 auto-scan animation
  useEffect(() => {
    if (!scanning || tab !== 'template_filter') return;
    const id = window.setInterval(() => {
      setScanC((prevC) => {
        if (prevC < 9) return prevC + 1;
        setScanR((prevR) => (prevR < 9 ? prevR + 1 : 2));
        return 2;
      });
    }, 260);
    return () => window.clearInterval(id);
  }, [scanning, tab]);

  // Tab 3 step-by-step bit building animation
  useEffect(() => {
    if (!playingCensus || tab !== 'census_hamming') return;
    const id = window.setInterval(() => {
      setCensusStep((prev) => {
        if (prev >= 8) {
          setPlayingCensus(false);
          return 8;
        }
        return prev + 1;
      });
    }, 650);
    return () => window.clearInterval(id);
  }, [playingCensus, tab]);

  // Tab 1 computed scene & correlation map
  const scene12 = useMemo(() => buildTemplateScene(sceneMode), [sceneMode]);
  const tmplRes = useMemo(() => evalTemplateMap(scene12, useZnccMap), [scene12, useZnccMap]);

  // Tab 2 computed patches & metrics
  const patchF = useMemo(() => {
    const noisePattern = [
      [1, -0.7, 0.4],
      [-0.5, 0.8, -0.9],
      [0.6, -0.4, 0.7],
    ];
    return BASE_PATCH_H.map((row, r) =>
      row.map((v, c) =>
        Math.max(0, Math.min(255, Math.round(alpha * v + beta + patchNoise * noisePattern[r][c]))),
      ),
    );
  }, [alpha, beta, patchNoise]);

  const metrics = useMemo(() => computeMetrics(BASE_PATCH_H, patchF), [patchF]);

  // Tab 3 Census patches & Hamming
  const censusPatchB = useMemo(() => {
    return SLIDE13_PATCH.map((row, r) =>
      row.map((v, c) => {
        const nl = 255 * Math.pow(v / 255, gamma) + offsetB + customDeltas[r][c];
        return Math.max(0, Math.min(255, Math.round(nl)));
      }),
    );
  }, [gamma, offsetB, customDeltas]);

  const bitsACW = useMemo(() => censusBitsCW(SLIDE13_PATCH), []);
  const bitsBCW = useMemo(() => censusBitsCW(censusPatchB), [censusPatchB]);
  const bitsARev = useMemo(() => [...bitsACW].reverse(), [bitsACW]);
  const bitsBRev = useMemo(() => [...bitsBCW].reverse(), [bitsBCW]);
  const xorBits: number[] = bitsARev.map((b, i) => (b !== bitsBRev[i] ? 1 : 0));
  const hamming = xorBits.reduce((a, b) => a + b, 0);

  const activeRingIdx = Math.max(0, Math.min(7, censusStep - 1));
  const activeCell = CW_RING[activeRingIdx];
  const activeValA = SLIDE13_PATCH[activeCell.r][activeCell.c];

  // Cost per candidate patch for Tab 2 & 3 comparison
  const nPix = costPatchW * costPatchW;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#92400e] text-xs font-bold">
          <ScanSearch className="w-3.5 h-3.5" />
          Week 5 · Slides 4–13 • Follow the Exact Story: Filter → Costly Metrics → Census + Hamming
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
          Template Matching, Similarity Cost &amp; Why Census + Hamming Exists
        </h2>
        <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
          Follow the exact progression from the slides: <strong>(1)</strong> first find a feature by sliding a filter
          template over an image, <strong>(2)</strong> see why robust floating-point metrics like ZNCC are slow &amp;
          expensive, and <strong>(3)</strong> see how <strong>Census Transform + Hamming Distance</strong> solves BOTH
          speed and lighting changes using tiny bit strings!
        </p>
      </div>

      {/* 3-Step Course Progression Tabs */}
      <div className="subpage-tab-tray space-y-2">
        <div className="px-1 text-[10px] font-extrabold uppercase tracking-wider text-stone-600">
          3-Step Lab Tabs (Click Any Step to Open):
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setTab('template_filter')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'template_filter'
              ? 'bg-[#fffefb] border-[#15803d] shadow-sm ring-2 ring-[#15803d]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <ScanSearch className="w-4 h-4 text-[#15803d]" /> 1. Find Feature With Filter
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Slides 5–9: slide template H over image I &amp; see where it breaks!
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('metrics_cost')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'metrics_cost'
              ? 'bg-[#fffefb] border-[#c2410c] shadow-sm ring-2 ring-[#c2410c]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Sliders className="w-4 h-4 text-[#c2410c]" /> 2. SSD / ZNCC &amp; Why It’s Costly
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Slides 10–12: affine lighting test + floating-point cost explosion!
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('census_hamming')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'census_hamming'
              ? 'bg-[#fffefb] border-[#7e22ce] shadow-sm ring-2 ring-[#7e22ce]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Binary className="w-4 h-4 text-[#7e22ce]" /> 3. How Census + Hamming Fixes It!
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Slide 13 step-by-step: bits, XOR, zero divisions &amp; nonlinear lighting!
          </div>
        </button>
        </div>
      </div>

      {/* =====================================================================
          STEP 1: FEATURE FINDING WITH A FILTER (SLIDES 5–9)
         ===================================================================== */}
      {tab === 'template_filter' && (
        <div className="space-y-6">
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803d]">
                  Slides 5–9 · Step 1: Finding a Feature by Sliding a Filter Template H
                </div>
                <h3 className="text-base font-extrabold text-stone-900">
                  Slide the 5×5 “L-Shape” Template Across the 12×12 Scene!
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-0.5 rounded-lg bg-[#efe8d8] border border-[#dcd2bc]">
                  <button
                    type="button"
                    onClick={() => setUseZnccMap(false)}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                      !useZnccMap ? 'bg-[#fffefb] text-[#c2410c] shadow-sm' : 'text-stone-600'
                    }`}
                  >
                    Raw Cross-Correlation (I ⊗ H)
                  </button>
                  <button
                    type="button"
                    onClick={() => setUseZnccMap(true)}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                      useZnccMap ? 'bg-[#fffefb] text-[#15803d] shadow-sm' : 'text-stone-600'
                    }`}
                  >
                    Zero-Mean ZNCC
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setScanning((s) => !s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    scanning ? 'bg-[#c2410c] text-white' : 'bg-[#1d4ed8] text-white'
                  }`}
                >
                  {scanning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {scanning ? 'Pause Scan' : 'Scan Scene'}
                </button>
              </div>
            </div>

            {/* Scene Failure Mode Buttons */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mr-1">
                Scene Challenge (Slide 9):
              </span>
              {(
                [
                  { id: 'clean', label: '1. Clean Target + Bright Wall Distractor' },
                  { id: 'brighter', label: '2. Brighter Distractor Wall' },
                  { id: 'rotated', label: '3. Target Rotated 90° (Breaks!)' },
                  { id: 'clutter', label: '4. Cluttered Background (Breaks!)' },
                ] as { id: SceneDistortion; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSceneMode(m.id)}
                  className={`px-2.5 py-1 rounded-lg font-bold border transition cursor-pointer ${
                    sceneMode === m.id
                      ? 'bg-[#fef3c7] border-[#b45309] text-[#b45309]'
                      : 'bg-[#f8f4ea] border-[#dcd2bc] text-stone-700 hover:bg-[#eee7d8]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Live Verdict Banner */}
            <div
              className={`rounded-xl border p-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
                tmplRes.bestR === 3 && tmplRes.bestC === 3
                  ? 'bg-[#eef8f0] border-[#86efac] text-[#15803d]'
                  : 'bg-[#fff7ed] border-[#fdba74] text-[#c2410c]'
              }`}
            >
              <div>
                {tmplRes.bestR === 3 && tmplRes.bestC === 3 ? (
                  <span>
                    <strong>✓ FOUND THE L-SHAPE at (3, 3)!</strong> Peak score ={' '}
                    <code className="font-bold">{tmplRes.bestVal.toFixed(2)}</code>.
                  </span>
                ) : (
                  <span>
                    <strong>✗ FOOLED! Highest peak landed at ({tmplRes.bestR}, {tmplRes.bestC}) instead of (3, 3)!</strong>{' '}
                    {!useZnccMap
                      ? 'Why? Raw cross-correlation just multiplies & sums — so a plain bright white wall scores HIGHER than the real L-shape! Try switching to Zero-Mean ZNCC!'
                      : sceneMode === 'rotated'
                        ? 'Even ZNCC fails completely when the target is rotated 90° — template matching is NOT rotation invariant!'
                        : 'Cluttered background pixels inside the template box confuse matching (Slide 9 object-background problem)!'}
                  </span>
                )}
              </div>
            </div>

            {/* 3-Column Visual: Template H | 12x12 Scene I | 12x12 Match Score Map */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              {/* Template 5x5 */}
              <div className="lg:col-span-2 flex flex-col items-center gap-2">
                <div className="text-xs font-extrabold text-stone-900">Template H (5×5)</div>
                <div className="grid grid-cols-5 gap-0.5 p-1.5 rounded-xl bg-[#fef3c7] border-2 border-[#f59e0b]">
                  {TEMPLATE_5X5.flat().map((v, i) => (
                    <div
                      key={i}
                      className="w-6 h-6 rounded-[2px] flex items-center justify-center font-mono text-[9px] font-bold"
                      style={{
                        backgroundColor: v === 1 ? '#fffefb' : '#1e293b',
                        color: v === 1 ? '#0f172a' : '#64748b',
                      }}
                    >
                      {v === 1 ? '100' : '0'}
                    </div>
                  ))}
                </div>
                <div className="text-[10.5px] text-stone-500 text-center">
                  Slid WITHOUT flipping (Cross-Correlation!)
                </div>
              </div>

              {/* Scene 12x12 */}
              <div className="lg:col-span-5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-stone-800">
                  <span>Scene Image I (Click any interior pixel!)</span>
                  <span className="font-mono text-[10.5px] text-stone-500">True L @ (3,3)</span>
                </div>
                <div className="grid grid-cols-12 gap-0.5 p-1.5 rounded-xl bg-[#dfd7c6] border border-[#cfc4ae]">
                  {scene12.map((row, r) =>
                    row.map((val, c) => {
                      const inWin = Math.abs(r - scanR) <= 2 && Math.abs(c - scanC) <= 2;
                      const isCtr = r === scanR && c === scanC;
                      const g = Math.round(25 + Math.min(1, val / 120) * 225);
                      return (
                        <button
                          key={`sc-${r}-${c}`}
                          type="button"
                          onClick={() => {
                            setScanning(false);
                            setScanR(Math.max(2, Math.min(9, r)));
                            setScanC(Math.max(2, Math.min(9, c)));
                          }}
                          className={`aspect-square rounded-[2px] text-[8px] font-mono font-bold flex items-center justify-center cursor-pointer ${
                            isCtr
                              ? 'ring-2 ring-[#dc2626] z-10'
                              : inWin
                                ? 'ring-1 ring-[#f97316]'
                                : ''
                          }`}
                          style={{
                            backgroundColor: `rgb(${g},${g},${g})`,
                            color: g > 140 ? '#0f172a' : '#94a3b8',
                          }}
                        >
                          {val >= 70 ? val : ''}
                        </button>
                      );
                    }),
                  )}
                </div>
                <div className="text-[10.5px] text-stone-500">
                  Top-left = our L-shape; bottom-right = solid bright distractor wall!
                </div>
              </div>

              {/* Response Map 12x12 */}
              <div className="lg:col-span-5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-stone-800">
                  <span>{useZnccMap ? 'ZNCC Match Map' : 'Raw Correlation Map I′'}</span>
                  <span className="font-mono text-[10.5px] text-[#15803d]">
                    Best Peak @ ({tmplRes.bestR}, {tmplRes.bestC})
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-0.5 p-1.5 rounded-xl bg-[#1e293b] border border-stone-700">
                  {tmplRes.map.map((row, r) =>
                    row.map((val, c) => {
                      const isBorder = r < 2 || r > 9 || c < 2 || c > 9;
                      const isBest = r === tmplRes.bestR && c === tmplRes.bestC;
                      const isCur = r === scanR && c === scanC;
                      const norm = isBorder
                        ? 0
                        : useZnccMap
                          ? Math.max(0, val)
                          : Math.max(0, val / Math.max(1, tmplRes.bestVal));
                      const g = Math.round(18 + norm * 232);
                      return (
                        <button
                          key={`mp-${r}-${c}`}
                          type="button"
                          onClick={() => {
                            if (isBorder) return;
                            setScanning(false);
                            setScanR(r);
                            setScanC(c);
                          }}
                          className={`aspect-square rounded-[2px] text-[7.5px] font-mono font-bold flex items-center justify-center ${
                            isBest
                              ? 'ring-2 ring-[#22c55e] z-10'
                              : isCur
                                ? 'ring-2 ring-[#f97316] z-10'
                                : ''
                          } ${isBorder ? 'opacity-25' : 'cursor-pointer'}`}
                          style={{ backgroundColor: `rgb(${g},${g},${g})`, color: g > 140 ? '#0f172a' : '#cbd5e1' }}
                        >
                          {isBest ? '★' : ''}
                        </button>
                      );
                    }),
                  )}
                </div>
                <div className="text-[10.5px] text-stone-500">
                  Green ★ = highest response pixel. At ({scanR}, {scanC}), score ={' '}
                  <strong>{tmplRes.map[scanR][scanC].toFixed(2)}</strong>.
                </div>
              </div>
            </div>

            {/* Bridge to Step 2 */}
            <div className="rounded-xl bg-[#fff8f1] border border-[#fdba74] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="max-w-2xl text-stone-700">
                <strong className="text-[#c2410c]">The Catch:</strong> Raw cross-correlation gets fooled by bright walls,
                so we upgrade to <strong>SSD / SAD / NCC / ZNCC</strong> — but wait: <em>how fast are they, and what happens under real lighting?</em>
              </div>
              <button
                type="button"
                onClick={() => setTab('metrics_cost')}
                className="px-3 py-1.5 rounded-lg bg-[#c2410c] text-white font-bold cursor-pointer shrink-0"
              >
                Next: See Cost &amp; Lighting Problem →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          STEP 2: SIMILARITY METRICS & WHY FLOATING-POINT ZNCC IS COSTLY (SLIDES 10–12)
         ===================================================================== */}
      {tab === 'metrics_cost' && (
        <div className="space-y-6">
          {/* Why It's Costly & Inefficient Card! */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#c2410c]">
                  Step 2A · Why Sliding Floating-Point Metrics Over Every Pixel Is So Costly!
                </div>
                <h3 className="text-base font-extrabold text-stone-900">
                  What Your CPU / Drone Has to Compute for Just ONE Patch Match!
                </h3>
              </div>
              <div className="w-56">
                <SliderControl
                  label={`Patch Size (${costPatchW}×${costPatchW} = ${nPix} px)`}
                  value={costPatchW}
                  min={3}
                  max={15}
                  step={2}
                  unit=" px"
                  accent="translation"
                  onChange={setCostPatchW}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#fff1f2] border border-[#fda4af] p-3.5 space-y-1.5">
                <div className="font-extrabold text-[#be123c] flex items-center justify-between">
                  <span>ZNCC (Most Robust Float Metric)</span>
                  <span className="px-1.5 py-0.5 rounded bg-[#ffe4e6] text-[10px]">SLOW ✗</span>
                </div>
                <div className="font-mono text-stone-800 space-y-0.5 text-[11px]">
                  <div>• <strong>{3 * nPix}</strong> float multiplications</div>
                  <div>• <strong>{4 * nPix}</strong> float additions/subtractions</div>
                  <div>• <strong>2 square roots (√)</strong> + <strong>1 division (/)</strong></div>
                </div>
                <p className="text-stone-600 pt-0.5">
                  Multiply that by <strong>300,000 pixels × 60 fps</strong> → brutal bottleneck on drones, CPUs, and FPGAs!
                </p>
              </div>

              <div className="rounded-xl bg-[#fff7ed] border border-[#fdba74] p-3.5 space-y-1.5">
                <div className="font-extrabold text-[#c2410c] flex items-center justify-between">
                  <span>SSD / SAD (Faster, Still Per-Pixel)</span>
                  <span className="px-1.5 py-0.5 rounded bg-[#ffedd5] text-[10px]">BREAKS ON LIGHT ✗</span>
                </div>
                <div className="font-mono text-stone-800 space-y-0.5 text-[11px]">
                  <div>• SSD: <strong>{nPix}</strong> multiplies + <strong>{2 * nPix}</strong> add/sub</div>
                  <div>• SAD: <strong>{nPix}</strong> abs + <strong>{2 * nPix}</strong> add/sub</div>
                  <div>• Still fails as soon as α ≠ 1 or β ≠ 0!</div>
                </div>
                <p className="text-stone-600 pt-0.5">
                  Fast (SAD is used in optical mice where the LED light is constant!), but breaks outdoors when clouds change brightness!
                </p>
              </div>

              <div className="rounded-xl bg-[#eef8f0] border-2 border-[#15803d] p-3.5 space-y-1.5">
                <div className="font-extrabold text-[#15803d] flex items-center justify-between">
                  <span>Census + Hamming (Slide 13 Fix!)</span>
                  <span className="px-1.5 py-0.5 rounded bg-[#dcfce7] text-[10px]">ULTRA FAST ✓</span>
                </div>
                <div className="font-mono text-[#15803d] space-y-0.5 text-[11px]">
                  <div>• <strong>0</strong> multiplications, <strong>0</strong> square roots, <strong>0</strong> divisions!</div>
                  <div>• Precompute 1 bit string per pixel ({nPix - 1} bits)</div>
                  <div>• Match cost = <strong>1 XOR + 1 bit-count!</strong></div>
                </div>
                <p className="text-stone-700 pt-0.5">
                  <strong>AND</strong> survives even <em>nonlinear</em> lighting changes — click Step 3 to see how!
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Affine Illumination Stress Test (Slides 10-12) */}
          <div className="paper-card rounded-2xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
                Step 2B · Interactive Affine Lighting Test (Slides 10–12: I′ = αI + β)
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAlpha(1.0);
                    setBeta(0);
                    setPatchNoise(0);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#dcfce7] border border-[#86efac] text-[#15803d] text-xs font-bold cursor-pointer"
                >
                  Identical (α=1, β=0)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAlpha(1.0);
                    setBeta(50);
                    setPatchNoise(0);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#dbeafe] border border-[#93c5fd] text-[#1d4ed8] text-xs font-bold cursor-pointer"
                >
                  Additive Only (β=+50)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAlpha(1.35);
                    setBeta(35);
                    setPatchNoise(0);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#ffedd5] border border-[#fdba74] text-[#c2410c] text-xs font-bold cursor-pointer"
                >
                  Full Affine (α=1.35, β=+35 ★)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <SliderControl
                label={<span>Contrast Scale <MathTex tex="\alpha" /></span>}
                value={alpha}
                min={0.5}
                max={1.6}
                step={0.05}
                decimals={2}
                accent="translation"
                onChange={setAlpha}
              />
              <SliderControl
                label={<span>Brightness Shift <MathTex tex="\beta" /></span>}
                value={beta}
                min={-30}
                max={70}
                step={5}
                accent="camera"
                onChange={setBeta}
              />
              <SliderControl
                label="Random Noise"
                value={patchNoise}
                min={0}
                max={40}
                step={2}
                accent="image"
                onChange={setPatchNoise}
              />
            </div>

            {/* 6 Live Score Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {[
                { name: 'SSD (Raw)', val: metrics.ssd.toFixed(0), ok: metrics.ssd < 1, inv: 'Not invariant to α or β' },
                { name: 'SAD (Optical Mice)', val: metrics.sad.toFixed(0), ok: metrics.sad < 1, inv: 'Not invariant to α or β' },
                { name: 'NCC (cos θ)', val: metrics.ncc.toFixed(4), ok: metrics.ncc > 0.9995, inv: 'Invariant to α only (breaks on β!)' },
                { name: 'ZSSD (Zero-Mean)', val: metrics.zssd.toFixed(0), ok: metrics.zssd < 1, inv: 'Invariant to β ONLY — breaks on α!' },
                { name: 'ZSAD (Zero-Mean)', val: metrics.zsad.toFixed(0), ok: metrics.zsad < 1, inv: 'Invariant to β ONLY — breaks on α!' },
                { name: 'ZNCC (Zero-Mean NCC) ★', val: metrics.zncc.toFixed(4), ok: metrics.zncc > 0.9995, inv: 'Invariant to BOTH α & β — but expensive!' },
              ].map((m) => (
                <div
                  key={m.name}
                  className={`rounded-xl border p-3 space-y-1 ${
                    m.ok ? 'bg-[#eef8f0] border-[#86efac]' : 'bg-[#fff7ed] border-[#fdba74]'
                  }`}
                >
                  <div className="flex items-center justify-between font-extrabold text-stone-900">
                    <span>{m.name}</span>
                    {m.ok ? <CheckCircle2 className="w-4 h-4 text-[#15803d]" /> : <XCircle className="w-4 h-4 text-[#c2410c]" />}
                  </div>
                  <div className="text-lg font-extrabold font-mono text-stone-900">{m.val}</div>
                  <div className="text-[10.5px] text-stone-600">{m.inv}</div>
                </div>
              ))}
            </div>

            {/* ================================================================= */}
            {/* PROFESSOR'S EXAM DEEP DIVE: EVERYTHING IMPORTANT ABOUT SSD & ZNCC */}
            {/* ================================================================= */}
            <div className="rounded-2xl border-2 border-[#93c5fd] bg-[#f4f8ff] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1d4ed8]">
                    Exam Deep Dive • Why the Professor Emphasizes SSD &amp; ZNCC Throughout VAMR
                  </div>
                  <h4 className="text-base font-extrabold text-stone-900 mt-0.5">
                    Algebraic Link, Geometric Meaning, Edge Cases &amp; Where They Return Later
                  </h4>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#dbeafe] border border-[#93c5fd] text-[#1d4ed8] text-[10.5px] font-bold">
                  Slides 10–12 + Slide 62 Q3 &amp; Q4
                </span>
              </div>

              {/* 1. Algebraic Bridge: SSD <-> Cross-Correlation */}
              <div className="rounded-xl bg-[#fffefb] border border-[#bfdbfe] p-4 space-y-2 text-xs">
                <div className="font-extrabold text-[#1d4ed8]">
                  1. The Exact Algebraic Identity Linking SSD and Cross-Correlation!
                </div>
                <div className="overflow-x-auto py-1">
                  <MathTex
                    display
                    tex="\mathrm{SSD}(H, F) = \sum (H - F)^2 = \underbrace{\sum H^2}_{\|H\|^2\text{ (constant)}} + \underbrace{\sum F^2}_{\|F\|^2\text{ (local brightness energy!)}} - \;2\,\underbrace{\sum H \cdot F}_{\text{Cross-Correlation }\langle H, F\rangle}"
                  />
                </div>
                <p className="text-stone-700 leading-relaxed">
                  <strong>Why this identity matters on the exam:</strong> Raw cross-correlation only maximizes{' '}
                  <MathTex tex="\langle H, F\rangle" />, completely ignoring <MathTex tex="\|F\|^2" /> — so a bright white wall scores higher than the real template!{' '}
                  <strong>SSD</strong> fixes this by including <MathTex tex="\|F\|^2" /> (penalizing overly bright regions), while{' '}
                  <strong>NCC / ZNCC</strong> fixes it by dividing by <MathTex tex="\|H\|\|F\|" /> (measuring only the angle <MathTex tex="\cos\theta" />)!
                </p>
              </div>

              {/* 2. Complete Invariance & Trap Comparison Table */}
              <div className="overflow-x-auto rounded-xl border border-[#bfdbfe]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#dbeafe] border-b border-[#93c5fd] text-[#1e3a8a]">
                      <th className="py-2 px-3 font-extrabold">Metric</th>
                      <th className="py-2 px-2.5 font-extrabold">Range (Best)</th>
                      <th className="py-2 px-2.5 font-extrabold text-center">Shift (+β)</th>
                      <th className="py-2 px-2.5 font-extrabold text-center">Scale (α&gt;0)</th>
                      <th className="py-2 px-2.5 font-extrabold text-center">Invert (α&lt;0)</th>
                      <th className="py-2 px-3 font-extrabold">Key Exam Property / Trap</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e2e8f0] bg-[#fffefb] text-stone-800">
                    <tr>
                      <td className="py-2 px-3 font-extrabold">SSD</td>
                      <td className="py-2 px-2.5 font-mono">[0, ∞) → 0</td>
                      <td className="py-2 px-2.5 text-center font-bold text-[#be123c]">✗</td>
                      <td className="py-2 px-2.5 text-center font-bold text-[#be123c]">✗</td>
                      <td className="py-2 px-2.5 text-center font-bold text-[#be123c]">✗</td>
                      <td className="py-2 px-3">Squared Euclidean distance ‖H−F‖²; smooth &amp; differentiable → powers <strong>Harris, Lucas-Kanade VO &amp; Stereo</strong>!</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-extrabold">ZSSD</td>
                      <td className="py-2 px-2.5 font-mono">[0, ∞) → 0</td>
                      <td className="py-2 px-2.5 text-center font-bold text-[#15803d]">✓</td>
                      <td className="py-2 px-2.5 text-center font-bold text-[#be123c]">✗</td>
                      <td className="py-2 px-2.5 text-center font-bold text-[#be123c]">✗</td>
                      <td className="py-2 px-3">Mean subtraction kills +β, <strong>but contrast α still scales error by (1−α)²</strong>!</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-extrabold">NCC</td>
                      <td className="py-2 px-2.5 font-mono">[−1, +1] → +1</td>
                      <td className="py-2 px-2.5 text-center font-bold text-[#be123c]">✗</td>
                      <td className="py-2 px-2.5 text-center font-bold text-[#15803d]">✓</td>
                      <td className="py-2 px-2.5 text-center font-bold text-[#b45309]">Flips −1</td>
                      <td className="py-2 px-3">Cosine of angle cos θ = ⟨H,F⟩/(‖H‖‖F‖); +β tilts the vector so NCC ≠ 1!</td>
                    </tr>
                    <tr className="bg-[#dcfce7]/45">
                      <td className="py-2 px-3 font-extrabold text-[#15803d]">ZNCC ★</td>
                      <td className="py-2 px-2.5 font-mono font-bold">[−1, +1] → +1</td>
                      <td className="py-2 px-2.5 text-center font-bold text-[#15803d]">✓</td>
                      <td className="py-2 px-2.5 text-center font-bold text-[#15803d]">✓</td>
                      <td className="py-2 px-2.5 text-center font-bold text-[#b45309]">Flips −1</td>
                      <td className="py-2 px-3"><strong>Full affine invariant</strong> I′=αI+β (α&gt;0)! <strong>Trap:</strong> divides by 0 on flat patches (σ=0) &amp; costly (2 passes + sqrt + div)!</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 3. Critical Edge Cases + Where SSD/ZNCC Return in VAMR */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-[#fff1f2] border border-[#fda4af] p-3 space-y-1">
                  <div className="font-extrabold text-[#be123c]">Trap 1: ZNCC Flat-Patch 0/0!</div>
                  <p className="text-stone-700 leading-relaxed">
                    On a constant patch (e.g. uniform sky), <MathTex tex="F - \mu_F = 0" /> everywhere → denominator{' '}
                    <MathTex tex="\|\tilde{F}\| = 0" /> → <strong>division by zero!</strong> Always add a tiny <MathTex tex="\epsilon" /> or reject low-variance patches.
                  </p>
                </div>
                <div className="rounded-xl bg-[#fffcf2] border border-[#fcd34d] p-3 space-y-1">
                  <div className="font-extrabold text-[#b45309]">Trap 2: Contrast Inversion (α &lt; 0)</div>
                  <p className="text-stone-700 leading-relaxed">
                    If <MathTex tex="F = -\alpha H + \beta" /> (photo negative, e.g. thermal/IR),{' '}
                    <MathTex tex="\mathrm{ZNCC} = \frac{-\alpha}{|\alpha|} = \mathbf{-1.0}" /> (perfect anti-correlation!). Taking <MathTex tex="|\mathrm{ZNCC}|" /> catches inverted contrast too.
                  </p>
                </div>
                <div className="rounded-xl bg-[#f4fbf6] border border-[#86efac] p-3 space-y-1">
                  <div className="font-extrabold text-[#15803d]">Why SSD Keeps Coming Back!</div>
                  <p className="text-stone-700 leading-relaxed">
                    Even though ZNCC handles lighting better, <strong>SSD is a clean quadratic</strong>: its 1st-order Taylor expansion gives{' '}
                    <strong>Harris’s matrix M</strong>, <strong>Lucas-Kanade optical flow</strong>, and <strong>Direct SLAM</strong>!
                  </p>
                </div>
              </div>

              {/* Expandable Exact Proof */}
              <ExpandableDerivation title="Algebraic Proof: Why ZNCC = +1 Under I′ = αI + β (α > 0) While ZSSD Fails">
                <p>
                  Suppose <MathTex tex="F = \alpha H + \beta" /> with <MathTex tex="\alpha > 0" />. Its patch mean is{' '}
                  <MathTex tex="\mu_F = \alpha \mu_H + \beta" />. Subtracting the mean cancels <MathTex tex="+\beta" />:
                </p>
                <MathTex display tex="\tilde{F} = F - \mu_F = (\alpha H + \beta) - (\alpha \mu_H + \beta) = \alpha (H - \mu_H) = \alpha \tilde{H}" />
                <p>
                  Now plug <MathTex tex="\tilde{F} = \alpha\tilde{H}" /> into <strong>ZSSD</strong> vs. <strong>ZNCC</strong>:
                </p>
                <MathTex
                  display
                  tex="\mathrm{ZSSD} = \sum (\tilde{H} - \alpha \tilde{H})^2 = (1 - \alpha)^2 \|\tilde{H}\|^2 \neq 0 \quad (\text{fails whenever } \alpha \neq 1!)"
                />
                <MathTex
                  display
                  tex="\mathrm{ZNCC} = \frac{\langle \tilde{H}, \alpha\tilde{H}\rangle}{\|\tilde{H}\| \cdot \|\alpha\tilde{H}\|} = \frac{\alpha \|\tilde{H}\|^2}{|\alpha|\,\|\tilde{H}\|^2} = \frac{\alpha}{|\alpha|} = \begin{cases}+1 & \alpha > 0 \\ -1 & \alpha < 0\end{cases}"
                />
              </ExpandableDerivation>
            </div>

            {/* Worked Hand-Calculation Example for Exam Practice */}
            <WorkedExampleBox
              title="Exam Hand-Calculation Practice: SSD vs. ZSSD vs. NCC vs. ZNCC"
              defaultStepByStep
              knowns={
                <p>
                  4-pixel template <MathTex tex="H = [10, 20, 30, 40]" /> and illuminated patch{' '}
                  <MathTex tex="F = 2H + 15 = [35, 55, 75, 95]" /> (so <MathTex tex="\alpha = 2,\; \beta = 15" />).
                  Means: <MathTex tex="\mu_H = 25,\; \mu_F = 65" />. Centered vectors:{' '}
                  <MathTex tex="\tilde{H} = [-15,-5,5,15]" /> and <MathTex tex="\tilde{F} = [-30,-10,10,30] = 2\tilde{H}" />.
                </p>
              }
              formula={
                <p>
                  <MathTex tex="\mathrm{SSD}=\sum(H-F)^2" />,{' '}
                  <MathTex tex="\mathrm{ZSSD}=\sum(\tilde{H}-\tilde{F})^2" />,{' '}
                  <MathTex tex="\mathrm{NCC}=\frac{\langle H,F\rangle}{\|H\|\|F\|}" />,{' '}
                  <MathTex tex="\mathrm{ZNCC}=\frac{\langle \tilde{H},\tilde{F}\rangle}{\|\tilde{H}\|\|\tilde{F}\|}" />.
                </p>
              }
              substitution={
                <div className="space-y-1">
                  <div>
                    • <MathTex tex="\mathrm{SSD} = 25^2 + 35^2 + 45^2 + 55^2 = 625 + 1225 + 2025 + 3025 = \mathbf{6900}" />
                  </div>
                  <div>
                    • <MathTex tex="\mathrm{ZSSD} = 15^2 + 5^2 + (-5)^2 + (-15)^2 = \mathbf{500}" /> (notice <MathTex tex="(1-2)^2 \cdot 500 = 500" />!)
                  </div>
                  <div>
                    • <MathTex tex="\mathrm{NCC} = \frac{350+1100+2250+3800}{\sqrt{3000}\sqrt{18900}} = \frac{7500}{7529.94} \approx \mathbf{0.996}" /> (NOT 1.0!)
                  </div>
                  <div>
                    • <MathTex tex="\mathrm{ZNCC} = \frac{450+50+50+450}{\sqrt{500}\sqrt{2000}} = \frac{1000}{1000} = \mathbf{+1.000}" /> ✓
                  </div>
                </div>
              }
              check={
                <p>
                  <strong>Exam Takeaway:</strong> Under affine lighting <MathTex tex="F = 2H + 15" />, SSD explodes (6900), ZSSD STILL fails (500 because{' '}
                  <MathTex tex="\alpha \neq 1" />), NCC slips below 1.0 (0.996 because <MathTex tex="\beta \neq 0" />), and ONLY{' '}
                  <strong>ZNCC</strong> hits the exact <strong>+1.000</strong> match!
                </p>
              }
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setTab('census_hamming');
                  setCensusStep(1);
                  setPlayingCensus(true);
                }}
                className="px-4 py-2 rounded-xl bg-[#7e22ce] hover:bg-[#6b21a8] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" /> Now Watch How Census + Hamming Solves This! →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          STEP 3: CENSUS TRANSFORM & HAMMING DISTANCE — EXPLAINED SIMPLY! (SLIDE 13)
         ===================================================================== */}
      {tab === 'census_hamming' && (
        <div className="space-y-6">
          {/* Plain-English "What Is It & Why?" Hero Box */}
          <div className="rounded-2xl border-2 border-[#d8b4fe] bg-[#faf5ff] p-5 space-y-3">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#7e22ce]">
              Step 3 · What Are Census Transform &amp; Hamming Distance — and Why Do They Fix Everything?
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#fffefb] border border-[#e9d5ff] p-3.5 space-y-1">
                <div className="font-extrabold text-[#7e22ce]">1. What is Census Transform?</div>
                <p className="text-stone-700 leading-relaxed">
                  Instead of storing exact pixel brightness numbers, just ask every neighbor around the center:{' '}
                  <strong>“Are you ≥ the center pixel?”</strong> YES → <code className="font-bold text-[#0284c7]">1</code>,
                  NO → <code className="font-bold text-[#ea580c]">0</code>. That turns the whole patch into a tiny{' '}
                  <strong>bit string</strong> (<MathTex tex="w^2 - 1" /> bits)!
                </p>
              </div>
              <div className="rounded-xl bg-[#fffefb] border border-[#e9d5ff] p-3.5 space-y-1">
                <div className="font-extrabold text-[#1d4ed8]">2. What is Hamming Distance?</div>
                <p className="text-stone-700 leading-relaxed">
                  It’s just <strong>“count how many bits are different”</strong> between two bit strings! On a computer,
                  you literally do <code className="font-bold">A XOR B</code> (gives 1 where bits differ) and count the 1s.
                  <strong> 0 = identical match!</strong>
                </p>
              </div>
              <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-3.5 space-y-1">
                <div className="font-extrabold text-[#15803d]">3. Why does it beat ZNCC?</div>
                <p className="text-stone-700 leading-relaxed">
                  <strong>Speed:</strong> ZERO floats, ZERO square roots, ZERO divisions (lightning-fast on GPUs &amp; FPGAs!).
                  <br />
                  <strong>Lighting:</strong> Even if a camera darkens or applies a nonlinear gamma curve, “brighter than center” stays brighter → bit string doesn’t change!
                </p>
              </div>
            </div>
          </div>

          {/* PART A: Animated Step-by-Step Builder for Slide 13's Exact Patch! */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#b45309]">
                  Part A · Watch Slide 13’s Bit String “10101101” Get Built One Neighbor at a Time!
                </div>
                <h3 className="text-base font-extrabold text-stone-900">
                  Center Pixel = 80 → Walk Clockwise Around the 8 Neighbors
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (censusStep >= 8) setCensusStep(1);
                    setPlayingCensus((p) => !p);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    playingCensus ? 'bg-[#c2410c] text-white' : 'bg-[#7e22ce] text-white'
                  }`}
                >
                  {playingCensus ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {playingCensus ? 'Pause' : 'Animate 1→8'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlayingCensus(false);
                    setCensusStep((s) => (s >= 8 ? 1 : s + 1));
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#f8f4ea] hover:bg-[#eee7d8] border border-[#dcd2bc] text-xs font-bold text-stone-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <StepForward className="w-3.5 h-3.5" /> Step ({censusStep}/8)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              {/* Slide 13 3x3 Patch with Step Highlight */}
              <div className="lg:col-span-4 flex flex-col items-center gap-2">
                <div className="grid grid-cols-3 gap-1.5">
                  {SLIDE13_PATCH.map((row, r) =>
                    row.map((val, c) => {
                      const isCenter = r === 1 && c === 1;
                      const ringIdx = CW_RING.findIndex((p) => p.r === r && p.c === c);
                      const revealed = !isCenter && ringIdx < censusStep;
                      const isCurrent = !isCenter && ringIdx === activeRingIdx;
                      const bit = val >= 80 ? 1 : 0;
                      return (
                        <button
                          key={`step-${r}-${c}`}
                          type="button"
                          onClick={() => {
                            if (isCenter) return;
                            setPlayingCensus(false);
                            setCensusStep(ringIdx + 1);
                          }}
                          className={`w-16 h-16 rounded-xl flex flex-col items-center justify-center font-mono border-2 transition ${
                            isCenter
                              ? 'bg-[#fffefb] border-stone-900 text-stone-900 cursor-default'
                              : isCurrent
                                ? 'ring-4 ring-[#facc15] scale-105 z-10 cursor-pointer'
                                : 'cursor-pointer'
                          } ${
                            !isCenter && revealed
                              ? bit === 1
                                ? 'bg-[#bae6fd] border-[#0284c7] text-[#0c4a6e]'
                                : 'bg-[#fed7aa] border-[#ea580c] text-[#7c2d12]'
                              : !isCenter
                                ? 'bg-[#f1f5f9] border-[#cbd5e1] text-stone-400'
                                : ''
                          }`}
                        >
                          <span className="text-sm font-extrabold">{val}</span>
                          <span className="text-[9.5px] font-bold">
                            {isCenter ? 'CTR=80' : revealed ? `#${ringIdx + 1} → ${bit}` : `#${ringIdx + 1} ?`}
                          </span>
                        </button>
                      );
                    }),
                  )}
                </div>
                <div className="text-[10.5px] text-stone-500 text-center">
                  Click any neighbor (#1–#8) to inspect its comparison!
                </div>
              </div>

              {/* Live Bit-by-Bit Readout */}
              <div className="lg:col-span-8 space-y-3">
                <div className="rounded-xl bg-[#fef9c3] border border-[#facc15] p-3.5 text-xs text-stone-800">
                  <strong>
                    Step {censusStep}/8 ({activeCell.name} neighbor):
                  </strong>{' '}
                  Is <code className="font-extrabold text-sm">{activeValA}</code> ≥ center{' '}
                  <code className="font-extrabold text-sm">80</code>?{' '}
                  {activeValA >= 80 ? (
                    <strong className="text-[#0284c7]">YES! Write bit 1 (blue).</strong>
                  ) : (
                    <strong className="text-[#ea580c]">NO! Write bit 0 (orange).</strong>
                  )}
                </div>

                {/* Visual 8-bit Register (matching Slide 13's right-to-left yellow arrow!) */}
                <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-stone-600">
                    <span>Bit String (filled ← right-to-left just like Slide 13’s yellow arrow!)</span>
                    <span className="font-mono text-[#7e22ce]">8 bits = 3² − 1</span>
                  </div>
                  <div className="grid grid-cols-8 gap-1.5">
                    {[7, 6, 5, 4, 3, 2, 1, 0].map((ringIdx) => {
                      const shown = ringIdx < censusStep;
                      const isCur = ringIdx === activeRingIdx;
                      const b = bitsACW[ringIdx];
                      return (
                        <div
                          key={ringIdx}
                          className={`rounded-lg py-2 text-center font-mono border-2 transition ${
                            isCur
                              ? 'ring-2 ring-[#facc15] scale-105'
                              : ''
                          } ${
                            shown
                              ? b === 1
                                ? 'bg-[#bae6fd] border-[#0284c7] text-[#0c4a6e]'
                                : 'bg-[#fed7aa] border-[#ea580c] text-[#7c2d12]'
                              : 'bg-[#fffefb] border-dashed border-stone-300 text-stone-300'
                          }`}
                        >
                          <div className="text-base font-extrabold">{shown ? b : '·'}</div>
                          <div className="text-[9px] font-bold">#{ringIdx + 1}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* PART B: Compare Patch A vs Patch B Using Hamming Distance (XOR!) */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803d]">
                  Part B · Now Compare Two Patches With Hamming Distance (XOR) Under Crazy Lighting!
                </div>
                <h3 className="text-base font-extrabold text-stone-900">
                  Drag Nonlinear Gamma γ — Numbers Change Wildly, Yet Bits Stay Identical (Hamming = 0)!
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setGamma(1.0);
                  setOffsetB(0);
                  setCustomDeltas([
                    [0, 0, 0],
                    [0, 0, 0],
                    [0, 0, 0],
                  ]);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#f8f4ea] border border-[#dcd2bc] text-xs font-bold text-stone-700 hover:bg-[#eee7d8] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Patch B
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SliderControl
                label={<span>Nonlinear Gamma Curve <MathTex tex="I' = 255(I/255)^\gamma" /></span>}
                value={gamma}
                min={0.35}
                max={2.4}
                step={0.05}
                decimals={2}
                accent="image"
                onChange={setGamma}
                quickButtons={[
                  { label: 'γ = 0.5 (Washed out)', value: 0.5 },
                  { label: 'γ = 1.0 (Original)', value: 1.0 },
                  { label: 'γ = 2.0 (Dark shadows)', value: 2.0 },
                ]}
              />
              <SliderControl
                label={<span>Brightness Shift <MathTex tex="+\beta" /></span>}
                value={offsetB}
                min={-30}
                max={45}
                step={5}
                accent="camera"
                onChange={setOffsetB}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              {/* Clickable Patch B */}
              <div className="lg:col-span-4 flex flex-col items-center gap-2">
                <div className="text-xs font-extrabold text-[#7e22ce]">
                  Patch B (Click any neighbor to flip its bit!)
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {censusPatchB.map((row, r) =>
                    row.map((val, c) => {
                      const isCenter = r === 1 && c === 1;
                      const ctr = censusPatchB[1][1];
                      const bit = val >= ctr ? 1 : 0;
                      return (
                        <button
                          key={`cb2-${r}-${c}`}
                          type="button"
                          onClick={() => {
                            if (isCenter) return;
                            setCustomDeltas((prev) =>
                              prev.map((dr, rr) =>
                                dr.map((dv, cc) =>
                                  rr === r && cc === c ? (dv === 0 ? (bit === 1 ? -75 : 75) : 0) : dv,
                                ),
                              ),
                            );
                          }}
                          className={`w-16 h-16 rounded-xl flex flex-col items-center justify-center font-mono border-2 transition ${
                            isCenter
                              ? 'bg-[#fffefb] border-stone-900 text-stone-900 cursor-default'
                              : bit === 1
                                ? 'bg-[#bae6fd] border-[#0284c7] text-[#0c4a6e] cursor-pointer hover:scale-105'
                                : 'bg-[#fed7aa] border-[#ea580c] text-[#7c2d12] cursor-pointer hover:scale-105'
                          }`}
                        >
                          <span className="text-sm font-extrabold">{val}</span>
                          <span className="text-[9.5px] font-bold">
                            {isCenter ? `CTR=${ctr}` : bit === 1 ? `≥${ctr}→1` : `<${ctr}→0`}
                          </span>
                        </button>
                      );
                    }),
                  )}
                </div>
              </div>

              {/* Column-by-Column XOR & Hamming Counter */}
              <div className="lg:col-span-8 space-y-3">
                <div className="rounded-xl border border-[#e5decb] bg-[#fbf8f1] p-4 space-y-2.5">
                  <div className="grid grid-cols-9 gap-1.5 items-center text-center font-mono text-xs">
                    <div className="text-left font-bold text-stone-500">Patch A</div>
                    {bitsARev.map((b, i) => (
                      <div key={`ra-${i}`} className="py-1 rounded bg-[#fffefb] border border-[#dcd2bc] font-extrabold">
                        {b}
                      </div>
                    ))}

                    <div className="text-left font-bold text-[#7e22ce]">Patch B</div>
                    {bitsBRev.map((b, i) => (
                      <div key={`rb-${i}`} className="py-1 rounded bg-[#faf5ff] border border-[#d8b4fe] font-extrabold text-[#7e22ce]">
                        {b}
                      </div>
                    ))}

                    <div className="text-left font-extrabold text-stone-900">A XOR B</div>
                    {xorBits.map((b, i) => (
                      <div
                        key={`rx-${i}`}
                        className={`py-1 rounded font-extrabold border-2 ${
                          b === 1
                            ? 'bg-[#ffe4e6] border-[#be123c] text-[#be123c]'
                            : 'bg-[#dcfce7] border-[#86efac] text-[#15803d]'
                        }`}
                      >
                        {b}
                      </div>
                    ))}
                  </div>

                  <div
                    className={`rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 ${
                      hamming === 0 ? 'bg-[#dcfce7] text-[#15803d]' : 'bg-[#ffedd5] text-[#c2410c]'
                    }`}
                  >
                    <div className="text-xs font-bold">
                      {hamming === 0
                        ? '✓ 0 columns disagree → PERFECT MATCH! Notice gamma changed all pixel numbers yet Hamming stayed 0!'
                        : `⚠ ${hamming} red column(s) disagree → Hamming Distance = ${hamming}`}
                    </div>
                    <div className="font-mono text-xl font-extrabold">
                      Hamming = {hamming} / 8
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <WorkedExampleBox
            title="Plain-English Summary: Why Census + Hamming Exists (Slide 13)"
            knowns={
              <>
                Sliding ZNCC over every pixel requires hundreds of floating-point multiplications, divisions, and square roots — AND still breaks under nonlinear camera gamma curves.
              </>
            }
            formula={
              <MathTex
                tex="\text{Census: } b_i = [I_i \ge I_{\text{center}}] \in \{0,1\}^{w^2-1}, \qquad \text{Hamming}(A,B) = \mathrm{popcount}(A \oplus B)"
                display
              />
            }
            substitution={
              <>
                Precompute one <MathTex tex="(w^2-1)" />-bit integer per pixel. Comparing ANY two patches anywhere in the image costs just <strong>1 bitwise XOR + 1 bit-count</strong>!
              </>
            }
            check={
              <>
                <span className="inline-flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#15803d]" />
                  No square roots, no divisions, fast on GPUs/FPGAs, AND invariant to any monotonic nonlinear lighting change <MathTex tex="\checkmark" />!
                </span>
              </>
            }
          />
        </div>
      )}
    </div>
  );
}
