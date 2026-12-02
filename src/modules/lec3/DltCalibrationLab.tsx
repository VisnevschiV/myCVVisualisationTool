import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Grid3x3,
  Box,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Trash2,
  Play,
  Pause,
  AlertCircle,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import { NOTE_COLORS, WorkedExampleBox } from '../../components/NotebookPrimitives';
import {
  OrbitCamera,
  Vec3,
  drawCanvasArrow,
  fmt,
  mat3ToLatex,
  projectOrbit,
} from '../../utils/math3d';
import { solveDltTsai } from '../../utils/dltSolver';

type MainTab = 'tsai' | 'zhang_k' | 'zhang_rt';
type ActiveRow = 'a' | 'b' | 'c';
type CornerId = 'A' | 'B' | 'C' | 'D';

// ============================================================================
// Exact Goodnotes Page 42 & 43 Data for Zhang (A–D, H1, H2, H3, K, R2, t2!)
// ============================================================================
const CORNERS_AD: { id: CornerId; board: [number, number]; photo1: [number, number]; color: string; bg: string }[] = [
  { id: 'A', board: [0, 0], photo1: [100, 80], color: '#b45309', bg: '#fef3c7' },
  { id: 'B', board: [1, 0], photo1: [140, 80], color: '#15803d', bg: '#dcfce7' },
  { id: 'C', board: [0, 1], photo1: [100, 120], color: '#1d4ed8', bg: '#dbeafe' },
  { id: 'D', board: [1, 1], photo1: [140, 120], color: '#7e22ce', bg: '#f3e8ff' },
];

// H2 = [[44, 0, 100], [9.6, 40, 80], [0.12, 0, 1]]
function evalH2(X: number, Y: number) {
  const numU = 44 * X + 100;
  const numV = 9.6 * X + 40 * Y + 80;
  const denom = 1 + 0.12 * X;
  return { numU, numV, denom, u: numU / denom, v: numV / denom };
}

// ============================================================================
// Tsai 3D Coplanarity Playground Helpers
// ============================================================================
const TRUE_ALPHA = 420;
const TRUE_U0 = 320;
const TRUE_V0 = 240;
const CAM_POS_TSAI: Vec3 = [3.8, 3.8, 1.4];

function projectTsaiCamera(pt: Vec3): { u: number; v: number } {
  const target: Vec3 = [0.7, 0.7, 0.95];
  const fz = [target[0] - CAM_POS_TSAI[0], target[1] - CAM_POS_TSAI[1], target[2] - CAM_POS_TSAI[2]];
  const fl = Math.hypot(fz[0], fz[1], fz[2]);
  const zAxis: Vec3 = [fz[0] / fl, fz[1] / fl, fz[2] / fl];
  const rl = Math.hypot(zAxis[1], -zAxis[0]) || 1;
  const xAxis: Vec3 = [zAxis[1] / rl, -zAxis[0] / rl, 0];
  const yAxis: Vec3 = [
    zAxis[1] * xAxis[2] - zAxis[2] * xAxis[1],
    zAxis[2] * xAxis[0] - zAxis[0] * xAxis[2],
    zAxis[0] * xAxis[1] - zAxis[1] * xAxis[0],
  ];
  const rel: Vec3 = [pt[0] - CAM_POS_TSAI[0], pt[1] - CAM_POS_TSAI[1], pt[2] - CAM_POS_TSAI[2]];
  const xc = rel[0] * xAxis[0] + rel[1] * xAxis[1] + rel[2] * xAxis[2];
  const yc = rel[0] * yAxis[0] + rel[1] * yAxis[1] + rel[2] * yAxis[2];
  const zc = Math.max(0.25, rel[0] * zAxis[0] + rel[1] * zAxis[1] + rel[2] * zAxis[2]);
  return { u: TRUE_U0 + (TRUE_ALPHA * xc) / zc, v: TRUE_V0 + (TRUE_ALPHA * yc) / zc };
}

const TSAI_PRESETS: { id: string; label: string; good: boolean; points: Vec3[] }[] = [
  {
    id: 'good6',
    label: '6 Non-Coplanar pts (Rank 11 ✓)',
    good: true,
    points: [
      [0, 0.4, 0.4], [0, 1.6, 0.5], [0, 1.1, 1.7],
      [0.5, 0, 1.6], [1.6, 0, 0.4], [1.7, 0, 1.5],
    ],
  },
  {
    id: 'flat',
    label: '6 Flat pts on X=0 (12 eqs, Rank 8 ✗)',
    good: false,
    points: [
      [0, 0.3, 0.4], [0, 1.0, 0.4], [0, 1.7, 0.4],
      [0, 0.3, 1.6], [0, 1.0, 1.6], [0, 1.7, 1.6],
    ],
  },
  {
    id: 'few4',
    label: '4 Non-Coplanar pts (8 eqs, Rank 8 ✗)',
    good: false,
    points: [
      [0, 0.4, 0.4], [0, 1.6, 1.6], [0.5, 0, 1.5], [1.6, 0, 0.4],
    ],
  },
];

const COL_HEADERS = ['m₁₁', 'm₁₂', 'm₁₃', 'm₁₄', 'm₂₁', 'm₂₂', 'm₂₃', 'm₂₄', 'm₃₁', 'm₃₂', 'm₃₃', 'm₃₄'];

export function DltCalibrationLab() {
  const [mainTab, setMainTab] = useState<MainTab>('tsai');

  // --- Tsai Tab State ---
  const [activeRow, setActiveRow] = useState<ActiveRow>('c');
  const [tsaiPlaying, setTsaiPlaying] = useState(false);
  const [points3D, setPoints3D] = useState<Vec3[]>(TSAI_PRESETS[0].points);
  const [selPtIdx, setSelPtIdx] = useState(0);

  // --- Zhang Part 1 State (A–D, H1, H2, H3 -> K) ---
  const [selectedCorner, setSelectedCorner] = useState<CornerId>('A');
  const [h1TermHL, setH1TermHL] = useState<'scale' | 'origin'>('scale');
  const [h2TestX, setH2TestX] = useState(1.0);
  const [h2TestY, setH2TestY] = useState(1.0);

  // --- Zhang Part 2 State (H2 -> K^-1 H2 -> *5 -> R2, t2 + animated r1 x r2) ---
  const [scaleApplied, setScaleApplied] = useState(true);
  const [crossProgress, setCrossProgress] = useState(1.0); // 0..1 animation of r3 = r1 x r2
  const [animatingCross, setAnimatingCross] = useState(false);
  const [zhangSeqPlaying, setZhangSeqPlaying] = useState(false);
  const [zhangSeqStep, setZhangSeqStep] = useState<null | 1 | 2 | 3>(null);
  const zhangSeqTimersRef = useRef<number[]>([]);
  const [r3Orbit, setR3Orbit] = useState<OrbitCamera>({
    azimuth: 0.72,
    elevation: 0.38,
    distance: 4.8,
    target: [0, 0, 0.5],
    fovDeg: 40,
  });
  const r3CanvasRef = useRef<HTMLCanvasElement | null>(null);
  const r3DragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  // Tsai real DLT solver
  const projected2D = useMemo(() => points3D.map(projectTsaiCamera), [points3D]);
  const dlt = useMemo(() => solveDltTsai(points3D, projected2D), [points3D, projected2D]);
  const safeIdx = Math.min(selPtIdx, Math.max(0, points3D.length - 1));
  const selPt = points3D[safeIdx] ?? [0, 1, 1];

  // H2 live evaluation
  const h2Eval = useMemo(() => evalH2(h2TestX, h2TestY), [h2TestX, h2TestY]);

  // Animate Cross Product r3 = r1 x r2 = (-0.6, 0, 0.8)^T
  useEffect(() => {
    if (!animatingCross) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 1400);
      setCrossProgress(t);
      if (t < 1) raf = requestAnimationFrame(tick);
      else setAnimatingCross(false);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animatingCross]);

  // Tsai row cycling animation: a -> b -> c
  useEffect(() => {
    if (!tsaiPlaying || mainTab !== 'tsai') {
      if (tsaiPlaying && mainTab !== 'tsai') setTsaiPlaying(false);
      return;
    }
    const order: ActiveRow[] = ['a', 'b', 'c'];
    const id = window.setInterval(() => {
      setActiveRow((cur) => order[(order.indexOf(cur) + 1) % order.length]);
    }, 1400);
    return () => window.clearInterval(id);
  }, [tsaiPlaying, mainTab]);

  // Clear Zhang sequence timers on tab change or unmount
  const clearZhangSeqTimers = () => {
    zhangSeqTimersRef.current.forEach((id) => window.clearTimeout(id));
    zhangSeqTimersRef.current = [];
  };

  useEffect(() => {
    if (mainTab !== 'zhang_rt' && zhangSeqPlaying) {
      clearZhangSeqTimers();
      setZhangSeqPlaying(false);
      setZhangSeqStep(null);
    }
    return () => clearZhangSeqTimers();
  }, [mainTab, zhangSeqPlaying]);

  const toggleZhangSequence = () => {
    if (zhangSeqPlaying) {
      clearZhangSeqTimers();
      setZhangSeqPlaying(false);
      setZhangSeqStep(null);
      setAnimatingCross(false);
      return;
    }
    clearZhangSeqTimers();
    setZhangSeqPlaying(true);
    setZhangSeqStep(1);
    setScaleApplied(false);
    setAnimatingCross(false);
    setCrossProgress(0);

    const t1 = window.setTimeout(() => {
      setZhangSeqStep(2);
      setScaleApplied(true);
    }, 1600);
    const t2 = window.setTimeout(() => {
      setZhangSeqStep(3);
      setAnimatingCross(true);
    }, 3100);
    const t3 = window.setTimeout(() => {
      setZhangSeqPlaying(false);
      setZhangSeqStep(null);
    }, 4800);
    zhangSeqTimersRef.current = [t1, t2, t3];
  };

  // Draw 3D Cross-Product Canvas for Zhang Part 2: r1=(0.8,0,0.6), r2=(0,1,0), r3=r1 x r2=(-0.6,0,0.8), t2=(0,0,5)
  useEffect(() => {
    if (mainTab !== 'zhang_rt') return;
    const canvas = r3CanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(260, Math.floor(rect.width));
    const h = Math.max(250, Math.floor(rect.height));
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#fdfbf5';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ddd5c4';
    for (let gx = 16; gx < w; gx += 20) {
      for (let gy = 16; gy < h; gy += 20) ctx.fillRect(gx, gy, 1.5, 1.5);
    }

    const proj = (pt: Vec3) => projectOrbit(pt, r3Orbit, w, h);
    const O: Vec3 = [0, 0, 0];
    const pO = proj(O);

    // Vectors (in Camera coords: X right, Y into screen, Z up for clear 3D visual)
    const r1: Vec3 = [0.8, 0, 0.6];
    const r2: Vec3 = [0, 1.0, 0];
    const r3: Vec3 = [-0.6, 0, 0.8];
    const t2Dir: Vec3 = [0, 0, 1.65]; // scaled down visually so (0,0,5) fits nicely

    // Draw parallelogram spanned by r1 and r2 (shows plane perpendicular to r3!)
    const pR1 = proj([r1[0] * 1.35, r1[1] * 1.35, r1[2] * 1.35]);
    const pR2 = proj([r2[0] * 1.35, r2[1] * 1.35, r2[2] * 1.35]);
    const pR12 = proj([(r1[0] + r2[0]) * 1.35, (r1[1] + r2[1]) * 1.35, (r1[2] + r2[2]) * 1.35]);
    if (pO.visible && pR1.visible && pR2.visible && pR12.visible) {
      ctx.fillStyle = 'rgba(29, 78, 216, 0.10)';
      ctx.strokeStyle = 'rgba(29, 78, 216, 0.30)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pO.x, pO.y); ctx.lineTo(pR1.x, pR1.y); ctx.lineTo(pR12.x, pR12.y); ctx.lineTo(pR2.x, pR2.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Orange translation vector t2 = (0, 0, 5)^T
    const pT2 = proj(t2Dir);
    if (pO.visible && pT2.visible) {
      drawCanvasArrow(ctx, pO.x, pO.y, pT2.x, pT2.y, NOTE_COLORS.translation, 3.0, 9, true);
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = NOTE_COLORS.translation;
      ctx.fillText('→ t₂=(0,0,5)ᵀ', pT2.x + 6, pT2.y + 4);
    }

    // Blue rotation columns r1 & r2
    if (pO.visible && pR1.visible) {
      drawCanvasArrow(ctx, pO.x, pO.y, pR1.x, pR1.y, NOTE_COLORS.camera, 3.2, 10);
      ctx.font = '700 11.5px "JetBrains Mono", monospace';
      ctx.fillStyle = NOTE_COLORS.camera;
      ctx.fillText('r₁=(0.8, 0, 0.6)', pR1.x + 6, pR1.y + 4);
    }
    if (pO.visible && pR2.visible) {
      drawCanvasArrow(ctx, pO.x, pO.y, pR2.x, pR2.y, NOTE_COLORS.camera, 3.2, 10);
      ctx.font = '700 11.5px "JetBrains Mono", monospace';
      ctx.fillStyle = NOTE_COLORS.camera;
      ctx.fillText('r₂=(0, 1, 0)', pR2.x + 6, pR2.y + 4);
    }

    // Animated r3 = r1 x r2 = (-0.6, 0, 0.8)^T growing smoothly!
    const len3 = 1.35 * crossProgress;
    if (len3 > 0.05 && pO.visible) {
      const pR3 = proj([r3[0] * len3, r3[1] * len3, r3[2] * len3]);
      if (pR3.visible) {
        drawCanvasArrow(ctx, pO.x, pO.y, pR3.x, pR3.y, '#1e40af', 4.2, 12);
        ctx.font = '800 12px "JetBrains Mono", monospace';
        ctx.fillStyle = '#1e3a8a';
        ctx.fillText('r₃ = r₁ × r₂ = (-0.6, 0, 0.8)', Math.max(8, pR3.x - 135), Math.max(20, pR3.y - 10));
      }
    }

    // Origin dot
    if (pO.visible) {
      ctx.fillStyle = NOTE_COLORS.camera;
      ctx.beginPath();
      ctx.arc(pO.x, pO.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }, [mainTab, crossProgress, r3Orbit]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-[#15803d]">
          <Grid3x3 className="w-4 h-4" />
          Goodnotes p. 41–43 • Camera Calibration via DLT (Tsai &amp; Zhang)
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
          Finding <MathTex tex="\textcolor{#b45309}{K}" />, <MathTex tex="\textcolor{#1d4ed8}{R}" /> &amp;{' '}
          <MathTex tex="\textcolor{#c2410c}{t}" /> — Tsai (3D) &amp; Zhang (Planar Checkerboard)
        </h2>
        <p className="text-sm text-stone-600 max-w-3xl leading-relaxed">
          <strong>Tsai</strong> uses a <strong>3D target + 1 photo</strong> (solves <MathTex tex="M \in \mathbb{R}^{3\times 4}" />).{' '}
          <strong>Zhang</strong> uses a <strong>2D flat board (<MathTex tex="Z_W=0" />) + multiple tilted photos</strong> (solves{' '}
          <MathTex tex="H_1, H_2, H_3 \to \textcolor{#b45309}{K} \to \textcolor{#1d4ed8}{R_2}, \textcolor{#c2410c}{t_2}" />).
        </p>
      </div>

      {/* Clean 3-Tab Switcher matching Goodnotes Pages 41, 42, 43! */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setMainTab('tsai')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            mainTab === 'tsai'
              ? 'bg-[#fffefb] border-[#15803d] shadow-sm ring-2 ring-[#15803d]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Box className="w-4 h-4 text-[#15803d]" /> 1. Tsai 3D DLT
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            (2,1,3) → (4,2), rows a, b, c &amp; coplanarity
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMainTab('zhang_k')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            mainTab === 'zhang_k'
              ? 'bg-[#fffefb] border-[#b45309] shadow-sm ring-2 ring-[#b45309]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Grid3x3 className="w-4 h-4 text-[#b45309]" /> 2. Zhang: A–D &amp; H₁, H₂, H₃ → K
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            40 px/sq, 1+0.12X, c_y=80, c_x=100, f=200
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMainTab('zhang_rt')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            mainTab === 'zhang_rt'
              ? 'bg-[#fffefb] border-[#1d4ed8] shadow-sm ring-2 ring-[#1d4ed8]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Play className="w-4 h-4 text-[#1d4ed8]" /> 3. Zhang: H₂ → R₂ &amp; t₂
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            K⁻¹H₂, scale ×5, t₂=(0,0,5)ᵀ, r₁×r₂
          </div>
        </button>
      </div>

      {/* =====================================================================
          TAB 1: TSAI / FULL 3D DLT — EXACT (2,1,3) -> (4,2) + COPLANARITY PLAYGROUND
         ===================================================================== */}
      {mainTab === 'tsai' && (
        <div className="space-y-6">
          {/* Worked Example: (2,1,3) -> (4,2) Fixing Missing Lambda + Highlighting Row c! */}
          <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  Worked Example (Goodnotes p. 41): <MathTex tex="\textcolor{#15803d}{(2, 1, 3)} \longmapsto \textcolor{#7e22ce}{(4, 2)}" />
                </h3>
                <p className="text-xs text-stone-600 mt-0.5">
                  Click row <strong>a</strong>, <strong>b</strong>, or <strong>c</strong> below to see where each term
                  comes from and why the 3rd row (<strong className="text-[#b45309]">c = λ</strong>) appears in BOTH equations!
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 items-center">
                <button
                  type="button"
                  onClick={() => {
                    if (!tsaiPlaying) {
                      setActiveRow('a');
                      setTsaiPlaying(true);
                    } else {
                      setTsaiPlaying(false);
                    }
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    tsaiPlaying
                      ? 'bg-[#b45309] text-white'
                      : 'bg-[#1d4ed8] hover:bg-[#1e40af] text-white'
                  }`}
                >
                  {tsaiPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                  {tsaiPlaying ? 'Pause' : 'Animate a → b → c'}
                </button>
                {(['a', 'b', 'c'] as ActiveRow[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setTsaiPlaying(false);
                      setActiveRow(r);
                    }}
                    className={`px-3 py-1 rounded-lg font-mono text-xs font-bold border transition cursor-pointer ${
                      activeRow === r
                        ? r === 'c'
                          ? 'bg-[#fef3c7] border-[#b45309] text-[#92400e] ring-2 ring-[#b45309]/25'
                          : 'bg-[#dbeafe] border-[#1d4ed8] text-[#1d4ed8] ring-2 ring-[#1d4ed8]/25'
                        : 'bg-[#f8f4ea] border-[#dfd7c6] text-stone-600'
                    }`}
                  >
                    Highlight row {r} {r === 'c' ? '(3rd row = λ!)' : ''}
                  </button>
                ))}
              </div>
            </div>

            {/* Correction Banner for Handwritten Note */}
            <div className="rounded-xl border border-[#fdba74] bg-[#fff7ed] p-3.5 flex items-start gap-2.5 text-xs text-stone-800">
              <AlertCircle className="w-4 h-4 text-[#c2410c] shrink-0 mt-0.5" />
              <div>
                <strong className="text-[#9a3412]">Important Fix From Handwritten Note:</strong> In homogeneous
                coordinates, the right-hand side MUST include the unknown depth scale <MathTex tex="\mathbf{\lambda}" />:{' '}
                <MathTex tex="M\textcolor{#15803d}{\begin{bmatrix}2\\1\\3\\1\end{bmatrix}} = \mathbf{\lambda}\textcolor{#7e22ce}{\begin{bmatrix}4\\2\\1\end{bmatrix}}" />!
                Writing <MathTex tex="a = 4" /> directly is wrong because <MathTex tex="a = 4\lambda" />, not <MathTex tex="4" />.
              </div>
            </div>

            {/* Side-by-side: Matrix product -> Row products a, b, c -> Final linear equations a-4c=0, b-2c=0 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl paper-inset p-4 space-y-2.5">
                <div className="text-xs font-bold text-stone-700 uppercase">Step 1: Three Row Products (a, b, c)</div>
                <div className="space-y-1.5 font-mono text-xs">
                  <div
                    onClick={() => setActiveRow('a')}
                    className={`p-2.5 rounded-lg border cursor-pointer transition ${
                      activeRow === 'a' ? 'bg-[#dbeafe] border-[#1d4ed8] ring-1 ring-[#1d4ed8]' : 'bg-[#fffefb] border-[#e5decb]'
                    }`}
                  >
                    <strong className="text-[#1d4ed8]">a</strong> ={' '}
                    <span className="text-[#15803d] font-bold">2</span>m₁₁ +{' '}
                    <span className="text-[#15803d] font-bold">1</span>m₁₂ +{' '}
                    <span className="text-[#15803d] font-bold">3</span>m₁₃ +{' '}
                    <span className="text-[#15803d] font-bold">1</span>m₁₄ ={' '}
                    <span className="text-[#7e22ce] font-bold">4</span>·λ
                  </div>
                  <div
                    onClick={() => setActiveRow('b')}
                    className={`p-2.5 rounded-lg border cursor-pointer transition ${
                      activeRow === 'b' ? 'bg-[#dbeafe] border-[#1d4ed8] ring-1 ring-[#1d4ed8]' : 'bg-[#fffefb] border-[#e5decb]'
                    }`}
                  >
                    <strong className="text-[#1d4ed8]">b</strong> ={' '}
                    <span className="text-[#15803d] font-bold">2</span>m₂₁ +{' '}
                    <span className="text-[#15803d] font-bold">1</span>m₂₂ +{' '}
                    <span className="text-[#15803d] font-bold">3</span>m₂₃ +{' '}
                    <span className="text-[#15803d] font-bold">1</span>m₂₄ ={' '}
                    <span className="text-[#7e22ce] font-bold">2</span>·λ
                  </div>
                  <div
                    onClick={() => setActiveRow('c')}
                    className={`p-2.5 rounded-lg border cursor-pointer transition ${
                      activeRow === 'c' ? 'bg-[#fef3c7] border-[#b45309] ring-2 ring-[#b45309]/40' : 'bg-[#fef3c7]/40 border-[#fcd34d]'
                    }`}
                  >
                    <strong className="text-[#b45309]">c (Row 3)</strong> ={' '}
                    <span className="text-[#15803d] font-bold">2</span>m₃₁ +{' '}
                    <span className="text-[#15803d] font-bold">1</span>m₃₂ +{' '}
                    <span className="text-[#15803d] font-bold">3</span>m₃₃ +{' '}
                    <span className="text-[#15803d] font-bold">1</span>m₃₄ = <strong className="text-[#b45309]">1·λ = λ</strong>
                  </div>
                </div>
              </div>

              <div className="rounded-xl paper-inset p-4 space-y-3">
                <div className="text-xs font-bold text-stone-700 uppercase">
                  Step 2: Substitute <span className="text-[#b45309]">λ = c</span> → Eliminate λ!
                </div>
                <div className="space-y-2.5 text-xs">
                  <div className="rounded-lg bg-[#fffefb] border border-[#e5decb] p-3 space-y-1">
                    <div className="font-bold text-stone-800">
                      Equation 1 (from <MathTex tex="\textcolor{#7e22ce}{u = 4}" />):{' '}
                      <MathTex tex="a = \textcolor{#7e22ce}{4}\lambda \implies a - \textcolor{#7e22ce}{4}\textcolor{#b45309}{c} = 0" />
                    </div>
                    <div className="font-mono text-[11px] leading-relaxed">
                      <span className={activeRow === 'a' ? 'bg-[#dbeafe] px-1 rounded font-bold' : ''}>
                        (2m₁₁ + 1m₁₂ + 3m₁₃ + 1m₁₄)
                      </span>{' '}
                      − <span className="text-[#7e22ce] font-bold">4</span>·
                      <span className={activeRow === 'c' ? 'bg-[#fef3c7] border border-[#b45309] px-1 rounded font-bold text-[#92400e]' : 'bg-[#fef3c7]/70 px-1 rounded text-[#92400e]'}>
                        (2m₃₁ + 1m₃₂ + 3m₃₃ + 1m₃₄)
                      </span>{' '}
                      = 0
                    </div>
                  </div>

                  <div className="rounded-lg bg-[#fffefb] border border-[#e5decb] p-3 space-y-1">
                    <div className="font-bold text-stone-800">
                      Equation 2 (from <MathTex tex="\textcolor{#7e22ce}{v = 2}" />):{' '}
                      <MathTex tex="b = \textcolor{#7e22ce}{2}\lambda \implies b - \textcolor{#7e22ce}{2}\textcolor{#b45309}{c} = 0" />
                    </div>
                    <div className="font-mono text-[11px] leading-relaxed">
                      <span className={activeRow === 'b' ? 'bg-[#dbeafe] px-1 rounded font-bold' : ''}>
                        (2m₂₁ + 1m₂₂ + 3m₂₃ + 1m₂₄)
                      </span>{' '}
                      − <span className="text-[#7e22ce] font-bold">2</span>·
                      <span className={activeRow === 'c' ? 'bg-[#fef3c7] border border-[#b45309] px-1 rounded font-bold text-[#92400e]' : 'bg-[#fef3c7]/70 px-1 rounded text-[#92400e]'}>
                        (2m₃₁ + 1m₃₂ + 3m₃₃ + 1m₃₄)
                      </span>{' '}
                      = 0
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-stone-600">
                  Notice how the highlighted amber <strong>Row 3 (<MathTex tex="c" />)</strong> shows up in BOTH rows of{' '}
                  <MathTex tex="Q" /> — multiplied by <MathTex tex="-u = -4" /> in row 1 and <MathTex tex="-v = -2" /> in row 2!
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Coplanarity Playground: Equation Count (2n) vs Independent Constraints (Rank) */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Why Equation Count (<MathTex tex="2n" />) ≠ Independent Constraints (Rank)
                </h3>
                <p className="text-xs text-stone-600">
                  Switch between 6 non-coplanar points vs 6 flat coplanar points (or move/add points!) and watch real SVD &amp; RQ solve <MathTex tex="\textcolor{#b45309}{K}" /> live.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TSAI_PRESETS.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => { setPoints3D(pr.points); setSelPtIdx(0); }}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      pr.good
                        ? 'bg-[#dcfce7] border-[#86efac] text-[#15803d]'
                        : 'bg-[#ffe4e6] border-[#fda4af] text-[#be123c]'
                    }`}
                  >
                    {pr.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Point Controls + Live Rank/K Readout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              <div className="lg:col-span-7 rounded-xl paper-inset p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {points3D.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelPtIdx(idx)}
                        className={`px-2 py-0.5 rounded-md font-mono text-xs font-bold cursor-pointer ${
                          idx === safeIdx ? 'bg-[#15803d] text-white' : 'bg-[#fffefb] border border-[#dfd7c6] text-stone-700'
                        }`}
                      >
                        P{idx + 1}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPoints3D((p) => [...p, [0, +(0.3 + (p.length * 0.37) % 1.4).toFixed(1), +(0.4 + (p.length * 0.51) % 1.3).toFixed(1)]])}
                      className="px-2 py-1 rounded-lg bg-[#fffefb] border border-[#dfd7c6] text-[11px] font-semibold text-stone-700 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Flat (X=0)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPoints3D((p) => [...p, [+(0.4 + (p.length * 0.41) % 1.4).toFixed(1), 0, +(0.4 + (p.length * 0.53) % 1.3).toFixed(1)]])}
                      className="px-2 py-1 rounded-lg bg-[#dcfce7] border border-[#86efac] text-[11px] font-bold text-[#15803d] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Off-Plane (X&gt;0)
                    </button>
                    <button
                      type="button"
                      onClick={() => points3D.length > 1 && setPoints3D((p) => p.filter((_, i) => i !== safeIdx))}
                      className="p-1 rounded-lg bg-[#fffefb] border border-[#dfd7c6] text-[#be123c] cursor-pointer"
                      title="Delete selected point"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {([0, 1, 2] as const).map((ax) => (
                    <SliderControl
                      key={ax}
                      label={<MathTex tex={`\\textcolor{#15803d}{${['X', 'Y', 'Z'][ax]}_W}`} />}
                      value={selPt[ax]}
                      min={0}
                      max={2}
                      step={0.1}
                      decimals={1}
                      accent="world"
                      onChange={(v) =>
                        setPoints3D((prev) =>
                          prev.map((pt, i) => (i === safeIdx ? (pt.map((c, k) => (k === ax ? v : c)) as Vec3) : pt)),
                        )
                      }
                    />
                  ))}
                </div>
              </div>

              <div
                className={`lg:col-span-5 rounded-xl border p-4 space-y-2 ${
                  dlt.K ? 'bg-[#eef8f0] border-[#86efac]' : 'bg-[#fff1f2] border-[#fda4af]'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="flex items-center gap-1.5 text-stone-900">
                    {dlt.K ? <CheckCircle2 className="w-4 h-4 text-[#15803d]" /> : <AlertTriangle className="w-4 h-4 text-[#be123c]" />}
                    Equations: {dlt.Q.length} • Independent (Rank): {dlt.rank} / 11
                  </span>
                </div>
                {dlt.K ? (
                  <div className="rounded-lg bg-[#fffefb] border border-[#bbf7d0] p-2">
                    <MathTex tex={`\\textcolor{#b45309}{K_{\\text{solved}}} = ${mat3ToLatex(dlt.K, 1)}`} display />
                  </div>
                ) : (
                  <p className="text-xs text-[#9f1239] leading-relaxed">
                    Even with {dlt.Q.length} equations, Rank is only <strong>{dlt.rank}</strong> (need 11).
                    {dlt.zeroColumns.length > 0 && ' Red columns below are ALL ZEROS because X_W = 0 for every point!'}
                  </p>
                )}
              </div>
            </div>

            {/* Compact Live Q Matrix Table */}
            <div className="overflow-x-auto max-h-[210px] overflow-y-auto rounded-xl border border-[#e5decb] bg-[#fffefb]">
              <table className="w-full text-center font-mono text-[11px] border-collapse">
                <thead className="sticky top-0 bg-[#f5efe2] z-10">
                  <tr className="border-b border-[#dfd7c6]">
                    <th className="py-1.5 px-2 text-left text-stone-600">Row</th>
                    {COL_HEADERS.map((h, ci) => {
                      const dead = dlt.zeroColumns.includes(ci);
                      return (
                        <th key={h} className={`py-1.5 px-1 ${dead ? 'bg-[#ffe4e6] text-[#be123c] font-extrabold' : ci >= 8 ? 'text-[#b45309]' : 'text-stone-700'}`}>
                          {h}
                          {dead && <div className="text-[9px]">ALL 0</div>}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {dlt.Q.map((row, rIdx) => (
                    <tr key={rIdx} className="border-b border-[#f0e9d8]">
                      <td className="py-1 px-2 text-left font-bold text-stone-600">
                        P{Math.floor(rIdx / 2) + 1}({rIdx % 2 === 0 ? 'u' : 'v'})
                      </td>
                      {row.map((val, ci) => {
                        const dead = dlt.zeroColumns.includes(ci);
                        return (
                          <td key={ci} className={`py-1 px-1 ${dead ? 'bg-[#fff1f2] text-[#be123c] font-bold' : Math.abs(val) < 1e-6 ? 'text-stone-400' : 'text-stone-800'}`}>
                            {Math.abs(val) >= 10 ? val.toFixed(0) : fmt(val, 1)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: ZHANG PART 1 — A–D CORNERS & H1, H2, H3 -> K (Goodnotes p. 42 & 43!)
         ===================================================================== */}
      {mainTab === 'zhang_k' && (
        <div className="space-y-6">
          {/* 1. Corner Matches A–D Visual (Board + Photo 1 + Table — all linked!) */}
          <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-5">
            <div>
              <h3 className="text-lg font-bold text-stone-900">
                1. Front-Facing Photo 1 (<MathTex tex="H_1" />): Corner Matches A–D (Goodnotes p. 42)
              </h3>
              <p className="text-xs text-stone-600 mt-0.5">
                Click any corner <strong>A, B, C, or D</strong> to highlight it simultaneously on the{' '}
                <span className="font-bold text-[#15803d]">■ Board (X, Y)</span>, in{' '}
                <span className="font-bold text-[#7e22ce]">● Photo 1 (u, v px)</span>, and in the table!
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              {/* Board Coordinates SVG (Green) */}
              <div className="lg:col-span-3 rounded-xl paper-inset p-3 text-center space-y-1.5">
                <div className="text-xs font-bold text-[#15803d]">■ Board Frame (X, Y)</div>
                <svg viewBox="0 0 180 165" className="w-full h-auto rounded-lg bg-[#fffefb] border border-[#e5decb]">
                  <rect x={40} y={35} width={95} height={95} fill="#f0fdf4" stroke={NOTE_COLORS.world} strokeWidth={2} />
                  <line x1={40} y1={82.5} x2={135} y2={82.5} stroke="#bbf7d0" />
                  <line x1={87.5} y1={35} x2={87.5} y2={130} stroke="#bbf7d0" />
                  {CORNERS_AD.map((c) => {
                    const sx = 40 + c.board[0] * 95;
                    const sy = 35 + c.board[1] * 95;
                    const active = selectedCorner === c.id;
                    return (
                      <g key={c.id} onClick={() => setSelectedCorner(c.id)} className="cursor-pointer">
                        <circle cx={sx} cy={sy} r={active ? 11 : 8} fill={c.bg} stroke={c.color} strokeWidth={active ? 3 : 2} />
                        <text x={sx - 4} y={sy + 4} fill={c.color} fontSize={11} fontWeight={800}>{c.id}</text>
                      </g>
                    );
                  })}
                  <text x={80} y={24} fill={NOTE_COLORS.world} fontSize={10} fontWeight={700}>X →</text>
                  <text x={14} y={88} fill={NOTE_COLORS.world} fontSize={10} fontWeight={700}>Y ↓</text>
                </svg>
              </div>

              {/* Photo 1 Pixel Coordinates SVG (Purple) */}
              <div className="lg:col-span-4 rounded-xl paper-inset p-3 text-center space-y-1.5">
                <div className="text-xs font-bold text-[#7e22ce]">● Photo 1 in Pixels (u, v px)</div>
                <svg viewBox="0 0 220 165" className="w-full h-auto rounded-lg bg-[#fffefb] border border-[#e5decb]">
                  {/* Pixel origin (0,0) */}
                  <circle cx={15} cy={15} r={3} fill="#64748b" />
                  <text x={22} y={18} fill="#64748b" fontSize={9.5} fontFamily="JetBrains Mono">(0,0) u→</text>
                  {/* Board projected at u∈[100,140], v∈[80,120] */}
                  <rect x={85} y={55} width={80} height={80} fill="#faf5ff" stroke={NOTE_COLORS.image} strokeWidth={2} />
                  {CORNERS_AD.map((c) => {
                    const sx = 85 + ((c.photo1[0] - 100) / 40) * 80;
                    const sy = 55 + ((c.photo1[1] - 80) / 40) * 80;
                    const active = selectedCorner === c.id;
                    return (
                      <g key={c.id} onClick={() => setSelectedCorner(c.id)} className="cursor-pointer">
                        <circle cx={sx} cy={sy} r={active ? 11 : 8} fill={c.bg} stroke={c.color} strokeWidth={active ? 3 : 2} />
                        <text x={sx - 4} y={sy + 4} fill={c.color} fontSize={11} fontWeight={800}>{c.id}</text>
                      </g>
                    );
                  })}
                  {/* Midpoint (0.5, 0.5) -> (120, 100) */}
                  <circle cx={125} cy={95} r={3.5} fill={NOTE_COLORS.image} />
                  <text x={94} y={152} fill={NOTE_COLORS.image} fontSize={9.5} fontFamily="JetBrains Mono">
                    (0.5,0.5) → (120,100) px
                  </text>
                </svg>
              </div>

              {/* Exact A–D Table from Goodnotes p. 42 */}
              <div className="lg:col-span-5">
                <table className="w-full text-xs font-mono border-collapse rounded-xl overflow-hidden border border-[#e5decb]">
                  <thead>
                    <tr className="bg-[#f5efe2] text-stone-700 border-b border-[#dfd7c6]">
                      <th className="py-2 px-2.5 text-left">Corner</th>
                      <th className="py-2 px-2.5 text-left text-[#15803d]">Board (X, Y)</th>
                      <th className="py-2 px-2.5 text-left text-[#7e22ce]">Photo (u, v) px</th>
                      <th className="py-2 px-2.5 text-left text-stone-500">Role</th>
                    </tr>
                  </thead>
                  <tbody>
                    {CORNERS_AD.map((c) => {
                      const active = selectedCorner === c.id;
                      return (
                        <tr
                          key={c.id}
                          onClick={() => setSelectedCorner(c.id)}
                          className={`border-b border-[#f0e9d8] cursor-pointer transition ${
                            active ? 'ring-2 ring-inset ring-stone-700/30 font-bold' : 'bg-[#fffefb] hover:bg-[#faf6ec]'
                          }`}
                          style={active ? { backgroundColor: c.bg } : undefined}
                        >
                          <td className="py-2 px-2.5 font-extrabold" style={{ color: c.color }}>{c.id}</td>
                          <td className="py-2 px-2.5 text-[#15803d]">({c.board[0]}, {c.board[1]})</td>
                          <td className="py-2 px-2.5 text-[#7e22ce]">({c.photo1[0]}, {c.photo1[1]})</td>
                          <td className="py-2 px-2.5 font-sans text-[11px] text-stone-600">
                            {c.id === 'A' ? 'Origin (100,80)' : c.id === 'B' ? '+40 px/sq (u)' : c.id === 'C' ? '+40 px/sq (v)' : 'Check (all 4 in DLT)'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Highlight Carry-Through in H1: 40 px/square & 100, 80 origin terms! */}
            <div className="rounded-xl paper-inset p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-800">
                  Carry Highlights Into <MathTex tex="H_1" /> &amp; Pixel Equations:
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setH1TermHL('scale')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                      h1TermHL === 'scale' ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]' : 'bg-[#fffefb] border-[#dfd7c6] text-stone-600'
                    }`}
                  >
                    Highlight 40 px/sq
                  </button>
                  <button
                    type="button"
                    onClick={() => setH1TermHL('origin')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                      h1TermHL === 'origin' ? 'bg-[#fef3c7] border-[#b45309] text-[#b45309]' : 'bg-[#fffefb] border-[#dfd7c6] text-stone-600'
                    }`}
                  >
                    Highlight Origin (100, 80)
                  </button>
                </div>
              </div>

              <MathTex
                tex={
                  h1TermHL === 'scale'
                    ? `H_1 \\textcolor{#15803d}{\\begin{bmatrix}X\\\\Y\\\\1\\end{bmatrix}} = \\begin{bmatrix} \\boxed{\\textcolor{#15803d}{40}} & 0 & \\textcolor{#b45309}{100} \\\\ 0 & \\boxed{\\textcolor{#15803d}{40}} & \\textcolor{#b45309}{80} \\\\ 0 & 0 & 1 \\end{bmatrix}\\textcolor{#15803d}{\\begin{bmatrix}X\\\\Y\\\\1\\end{bmatrix}} = \\begin{bmatrix} \\boxed{\\textcolor{#15803d}{40}}X + \\textcolor{#b45309}{100} \\\\ \\boxed{\\textcolor{#15803d}{40}}Y + \\textcolor{#b45309}{80} \\\\ 1 \\end{bmatrix}`
                    : `H_1 \\textcolor{#15803d}{\\begin{bmatrix}X\\\\Y\\\\1\\end{bmatrix}} = \\begin{bmatrix} \\textcolor{#15803d}{40} & 0 & \\boxed{\\textcolor{#b45309}{100}} \\\\ 0 & \\textcolor{#15803d}{40} & \\boxed{\\textcolor{#b45309}{80}} \\\\ 0 & 0 & 1 \\end{bmatrix}\\textcolor{#15803d}{\\begin{bmatrix}X\\\\Y\\\\1\\end{bmatrix}} = \\begin{bmatrix} \\textcolor{#15803d}{40}X + \\boxed{\\textcolor{#b45309}{100}} \\\\ \\textcolor{#15803d}{40}Y + \\boxed{\\textcolor{#b45309}{80}} \\\\ 1 \\end{bmatrix}`
                }
                display
              />
              <div className="text-xs text-stone-700 text-center">
                <strong>Check with Corner D (1, 1):</strong>{' '}
                <MathTex tex="u = 40(1)+100 = 140\,\text{px}\;\checkmark, \quad v = 40(1)+80 = 120\,\text{px}\;\checkmark" />{' '}
                <span className="text-stone-500">
                  (In general tilted DLT you still feed all 4 matches A–D to solve the 8 DoF!)
                </span>
              </div>
            </div>
          </div>

          {/* 2. Tilted Photo 2 (H2): Full Product BEFORE Division + Denominator 1 + 0.12X! */}
          <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-lg font-bold text-stone-900">
              2. Tilted Photo 2 (<MathTex tex="H_2" />): Homogeneous Product &amp; Denominator{' '}
              <MathTex tex="\mathbf{1 + 0.12X}" />
            </h3>
            <p className="text-xs text-stone-600">
              When the board tilts in depth, row 3 becomes <MathTex tex="[0.12,\; 0,\; 1]" /> instead of{' '}
              <MathTex tex="[0,\; 0,\; 1]" />. Always compute the full product <strong>before</strong> dividing by{' '}
              <strong className="text-[#c2410c]">1 + 0.12X</strong>!
            </p>

            <div className="rounded-xl paper-inset p-4 space-y-3">
              <MathTex
                tex="H_2 \textcolor{#15803d}{\begin{bmatrix}X\\Y\\1\end{bmatrix}} = \begin{bmatrix} 44 & 0 & 100 \\ 9.6 & 40 & 80 \\ \textcolor{#c2410c}{0.12} & 0 & \textcolor{#c2410c}{1} \end{bmatrix}\textcolor{#15803d}{\begin{bmatrix}X\\Y\\1\end{bmatrix}} = \begin{bmatrix} 44X + 100 \\ 9.6X + 40Y + 80 \\ \boxed{\textcolor{#c2410c}{1 + 0.12X}} \end{bmatrix} \implies \textcolor{#7e22ce}{u} = \frac{44X + 100}{\textcolor{#c2410c}{1 + 0.12X}},\; \textcolor{#7e22ce}{v} = \frac{9.6X + 40Y + 80}{\textcolor{#c2410c}{1 + 0.12X}}"
                display
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center pt-2 border-t border-[#e5decb]">
                <SliderControl label={<>■ Test <MathTex tex="\textcolor{#15803d}{X}" /></>} value={h2TestX} min={0} max={3} step={0.5} decimals={1} accent="world" onChange={setH2TestX} />
                <SliderControl label={<>■ Test <MathTex tex="\textcolor{#15803d}{Y}" /></>} value={h2TestY} min={0} max={3} step={0.5} decimals={1} accent="world" onChange={setH2TestY} />
                <div className="rounded-xl bg-[#fffefb] border border-[#e5decb] p-2.5 text-xs font-mono text-center">
                  <div>
                    Denom = <strong className="text-[#c2410c]">{h2Eval.denom.toFixed(2)}</strong>
                  </div>
                  <div className="text-[#7e22ce] font-bold">
                    (u, v) = ({h2Eval.u.toFixed(1)}, {h2Eval.v.toFixed(1)}) px
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Exact 3 Equations Recovering K: c_y=80, c_x=100, f=200 (Goodnotes p. 42-43) */}
          <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-lg font-bold text-stone-900">
              3. Solving <MathTex tex="\textcolor{#b45309}{K}" /> From <MathTex tex="H_2" /> &amp;{' '}
              <MathTex tex="H_3" /> (Perpendicularity <MathTex tex="\cdot" /> &amp; Equal Length)
            </h3>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
              {/* cy = 80 */}
              <div className="rounded-xl paper-inset p-4 space-y-2 border-t-4 border-t-[#b45309]">
                <div className="font-bold text-stone-900">Step A: H₂ Perpendicularity → c_y = 80</div>
                <p className="text-stone-600">
                  Camera-space board axes <MathTex tex="\textcolor{#1d4ed8}{d_x} = K^{-1}h_1" /> and{' '}
                  <MathTex tex="\textcolor{#1d4ed8}{d_y} = K^{-1}h_2" /> must be perpendicular (dot product{' '}
                  <MathTex tex="\cdot" /> = 0):
                </p>
                <MathTex
                  tex="\textcolor{#1d4ed8}{d_x} = \begin{bmatrix}(44-0.12\textcolor{#b45309}{c_x})/\textcolor{#b45309}{f} \\ (9.6-0.12\textcolor{#b45309}{c_y})/\textcolor{#b45309}{f} \\ 0.12\end{bmatrix}, \; \textcolor{#1d4ed8}{d_y} = \begin{bmatrix}0 \\ 40/\textcolor{#b45309}{f} \\ 0\end{bmatrix}"
                  display
                />
                <MathTex
                  tex="\textcolor{#1d4ed8}{d_x \cdot d_y} = 0 \implies 9.6 - 0.12\textcolor{#b45309}{c_y} = 0 \implies \boxed{\textcolor{#b45309}{c_y = 80}}"
                  display
                />
              </div>

              {/* cx = 100 */}
              <div className="rounded-xl paper-inset p-4 space-y-2 border-t-4 border-t-[#b45309]">
                <div className="font-bold text-stone-900">Step B: H₃ (Other Tilt) → c_x = 100</div>
                <p className="text-stone-600">
                  Tilt the board along the other axis (<MathTex tex="H_3" /> with{' '}
                  <MathTex tex="h_1^{(3)}=(40,0,0)^T" />, <MathTex tex="h_2^{(3)}=(12,41.6,0.12)^T" />):
                </p>
                <MathTex
                  tex="\textcolor{#1d4ed8}{d_x^{(3)} \cdot d_y^{(3)}} = 0 \implies 12 - 0.12\textcolor{#b45309}{c_x} = 0 \implies \boxed{\textcolor{#b45309}{c_x = 100}}"
                  display
                />
              </div>

              {/* f = 200 */}
              <div className="rounded-xl paper-inset p-4 space-y-2 border-t-4 border-t-[#b45309]">
                <div className="font-bold text-stone-900">Step C: H₂ Equal Length → f = 200</div>
                <p className="text-stone-600">
                  Plug <MathTex tex="\textcolor{#b45309}{c_x=100, c_y=80}" /> into <MathTex tex="d_x" /> (giving{' '}
                  <MathTex tex="44-12=32" />) and set <MathTex tex="\|\textcolor{#1d4ed8}{d_x}\|^2 = \|\textcolor{#1d4ed8}{d_y}\|^2" />:
                </p>
                <MathTex
                  tex="\left(\frac{32}{\textcolor{#b45309}{f}}\right)^2 + 0.12^2 = \left(\frac{40}{\textcolor{#b45309}{f}}\right)^2 \implies \frac{24}{\textcolor{#b45309}{f}} = 0.12 \implies \boxed{\textcolor{#b45309}{f = 200}}"
                  display
                />
              </div>
            </div>

            <div className="rounded-xl bg-[#fef3c7]/60 border border-[#f59e0b] p-4 flex flex-wrap items-center justify-around gap-4">
              <MathTex
                tex="\textcolor{#b45309}{K} = \begin{bmatrix}\textcolor{#b45309}{200} & 0 & \textcolor{#b45309}{100} \\ 0 & \textcolor{#b45309}{200} & \textcolor{#b45309}{80} \\ 0 & 0 & 1\end{bmatrix}"
                display
              />
              <button
                type="button"
                onClick={() => setMainTab('zhang_rt')}
                className="px-4 py-2.5 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs cursor-pointer"
              >
                Next: Recover R₂ &amp; t₂ From H₂ →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: ZHANG PART 2 — H2 -> K^-1 H2 -> SCALE *5 -> R2, t2 & ANIMATED r1 x r2!
         ===================================================================== */}
      {mainTab === 'zhang_rt' && (
        <div className="space-y-6">
          <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-5">
            <div>
              <h3 className="text-lg font-bold text-stone-900">
                Recovering Pose <MathTex tex="\textcolor{#1d4ed8}{R_2}" /> &amp;{' '}
                <MathTex tex="\textcolor{#c2410c}{t_2}" /> From <MathTex tex="H_2" /> (Goodnotes p. 43)
              </h3>
              <p className="text-xs text-stone-600 mt-0.5">
                Since <MathTex tex="H_2 = \frac{1}{s}\textcolor{#b45309}{K}[\textcolor{#1d4ed8}{r_1},\; \textcolor{#1d4ed8}{r_2},\; \textcolor{#c2410c}{t_2}]" />,
                multiply by <MathTex tex="\textcolor{#b45309}{K^{-1}}" />, measure ONLY the first two rotation column norms,
                scale ALL THREE columns together, and take the cross product <MathTex tex="\times" />!
              </p>
            </div>

            {/* Correction Banner for Page 43 Note */}
            <div className="rounded-xl border border-[#fdba74] bg-[#fff7ed] p-3.5 flex items-start gap-2.5 text-xs text-stone-800 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-[#c2410c] shrink-0 mt-0.5" />
              <div>
                <strong className="text-[#9a3412]">Two Key Fixes From Goodnotes p. 43:</strong>{' '}
                (1) Only the first two columns have norm <strong>0.20</strong> — the third column <MathTex tex="(0,0,1)^T" /> has
                norm <strong>1.00</strong> before scaling (it is translation, not a unit rotation vector!), yet we multiply{' '}
                <strong>all three columns by 5</strong> because <MathTex tex="H_2" /> carries one common scale!{' '}
                (2) Use the <strong>cross product <MathTex tex="\times" /></strong> (not dot product <MathTex tex="\cdot" />) to construct{' '}
                <MathTex tex="\textcolor{#1d4ed8}{r_3 = r_1 \times r_2}" />!
              </div>
            </div>

            {/* Interactive Toggle: Before Scaling (K^-1 H2) vs After Scaling (5 K^-1 H2) */}
            <div className="rounded-xl paper-inset p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleZhangSequence}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                      zhangSeqPlaying
                        ? 'bg-[#b45309] text-white'
                        : 'bg-[#1d4ed8] hover:bg-[#1e40af] text-white'
                    }`}
                  >
                    {zhangSeqPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                    {zhangSeqPlaying
                      ? zhangSeqStep === 1
                        ? 'Step 1/3: Measuring K⁻¹H₂...'
                        : zhangSeqStep === 2
                          ? 'Step 2/3: Scaling all 3 cols ×5...'
                          : 'Step 3/3: Sweeping r₁ × r₂...'
                      : 'Animate Full Sequence (K⁻¹H₂ → ×5 → r₁×r₂)'}
                  </button>
                  <span className="text-xs font-bold text-stone-800">
                    Toggle Scale (<MathTex tex="\times 5 = 1 / 0.20" />):
                  </span>
                </div>
                <div className="inline-flex p-1 rounded-xl bg-[#eae2d0] border border-[#dcd2bc]">
                  <button
                    type="button"
                    onClick={() => {
                      clearZhangSeqTimers();
                      setZhangSeqPlaying(false);
                      setZhangSeqStep(null);
                      setScaleApplied(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      !scaleApplied ? 'bg-[#fffefb] text-stone-900 shadow-sm' : 'text-stone-600'
                    }`}
                  >
                    Before Scaling: K⁻¹ H₂
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearZhangSeqTimers();
                      setZhangSeqPlaying(false);
                      setZhangSeqStep(null);
                      setScaleApplied(true);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      scaleApplied ? 'bg-[#fffefb] text-stone-900 shadow-sm' : 'text-stone-600'
                    }`}
                  >
                    After Scaling: 5 · K⁻¹ H₂
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                <div className="lg:col-span-7 bg-[#fffefb] rounded-xl border border-[#e5decb] p-4">
                  {!scaleApplied ? (
                    <MathTex
                      tex="\textcolor{#b45309}{K^{-1}} H_2 = \begin{bmatrix} \textcolor{#1d4ed8}{0.16} & \textcolor{#1d4ed8}{0} & \textcolor{#c2410c}{0} \\ \textcolor{#1d4ed8}{0} & \textcolor{#1d4ed8}{0.20} & \textcolor{#c2410c}{0} \\ \textcolor{#1d4ed8}{0.12} & \textcolor{#1d4ed8}{0} & \textcolor{#c2410c}{1} \end{bmatrix}"
                      display
                    />
                  ) : (
                    <MathTex
                      tex="5\,\textcolor{#b45309}{K^{-1}} H_2 = \begin{bmatrix} \textcolor{#1d4ed8}{0.8} & \textcolor{#1d4ed8}{0} & \textcolor{#c2410c}{0} \\ \textcolor{#1d4ed8}{0} & \textcolor{#1d4ed8}{1} & \textcolor{#c2410c}{0} \\ \textcolor{#1d4ed8}{0.6} & \textcolor{#1d4ed8}{0} & \textcolor{#c2410c}{5} \end{bmatrix} = \begin{bmatrix} \textcolor{#1d4ed8}{r_1} & \textcolor{#1d4ed8}{r_2} & \textcolor{#c2410c}{t_2} \end{bmatrix}"
                      display
                    />
                  )}
                </div>

                {/* Column Norm Badges */}
                <div className="lg:col-span-5 grid grid-cols-3 gap-2 text-center font-mono text-xs">
                  <div className="rounded-xl bg-[#dbeafe] border border-[#93c5fd] p-2.5">
                    <div className="text-[10px] font-bold text-[#1d4ed8]">Col 1 (r₁)</div>
                    <div className="text-base font-extrabold text-[#1e3a8a]">{scaleApplied ? '1.00' : '0.20'}</div>
                    <div className="text-[10px] text-[#1d4ed8]">{scaleApplied ? 'Unit ✓' : 'Measure!'}</div>
                  </div>
                  <div className="rounded-xl bg-[#dbeafe] border border-[#93c5fd] p-2.5">
                    <div className="text-[10px] font-bold text-[#1d4ed8]">Col 2 (r₂)</div>
                    <div className="text-base font-extrabold text-[#1e3a8a]">{scaleApplied ? '1.00' : '0.20'}</div>
                    <div className="text-[10px] text-[#1d4ed8]">{scaleApplied ? 'Unit ✓' : 'Measure!'}</div>
                  </div>
                  <div className="rounded-xl bg-[#ffedd5] border border-[#fdba74] p-2.5">
                    <div className="text-[10px] font-bold text-[#c2410c]">Col 3 (t₂)</div>
                    <div className="text-base font-extrabold text-[#9a3412]">{scaleApplied ? '5.00' : '1.00'}</div>
                    <div className="text-[10px] text-[#c2410c]">{scaleApplied ? '(0,0,5)ᵀ' : 'Not 0.20!'}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Animated 3D Cross Product r3 = r1 x r2 = (-0.6, 0, 0.8)^T */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-6 rounded-xl border border-[#e5decb] bg-[#fdfbf5] overflow-hidden">
                <div className="px-3.5 py-2 border-b border-[#e5decb] bg-[#f8f4ea] flex items-center justify-between text-xs">
                  <span className="font-bold text-stone-700">3D Cross Product: r₃ = r₁ × r₂ (drag to orbit)</span>
                  <button
                    type="button"
                    onClick={() => { setCrossProgress(0); setAnimatingCross(true); }}
                    className="px-2.5 py-1 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3" /> Animate r₁ × r₂
                  </button>
                </div>
                <div className="h-[260px] w-full select-none">
                  <canvas
                    ref={r3CanvasRef}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      r3DragRef.current = { active: true, x: e.clientX, y: e.clientY };
                    }}
                    onPointerMove={(e) => {
                      if (!r3DragRef.current.active) return;
                      const dx = e.clientX - r3DragRef.current.x;
                      const dy = e.clientY - r3DragRef.current.y;
                      r3DragRef.current.x = e.clientX;
                      r3DragRef.current.y = e.clientY;
                      setR3Orbit((p) => ({
                        ...p,
                        azimuth: p.azimuth - dx * 0.008,
                        elevation: Math.max(-1.2, Math.min(1.2, p.elevation + dy * 0.008)),
                      }));
                    }}
                    onPointerUp={() => { r3DragRef.current.active = false; }}
                    onPointerCancel={() => { r3DragRef.current.active = false; }}
                    className="w-full h-full cursor-grab active:cursor-grabbing block"
                  />
                </div>
              </div>

              <div className="lg:col-span-6 space-y-3 text-xs">
                <div className="rounded-xl paper-inset p-4 space-y-2">
                  <div className="font-bold text-[#1d4ed8]">
                    Dot (<MathTex tex="\cdot" />) = Check Perpendicularity • Cross (<MathTex tex="\times" />) = Build 3rd Axis
                  </div>
                  <MathTex
                    tex="\text{Check: } \textcolor{#1d4ed8}{r_1 \cdot r_2} = (0.8)(0) + (0)(1) + (0.6)(0) = 0\;\checkmark"
                    display
                  />
                  <MathTex
                    tex="\text{Build } r_3\text{: } \textcolor{#1d4ed8}{r_3 = r_1 \times r_2} = \begin{bmatrix}0.8\\0\\0.6\end{bmatrix} \times \begin{bmatrix}0\\1\\0\end{bmatrix} = \textcolor{#1d4ed8}{\begin{bmatrix}-0.6\\0\\0.8\end{bmatrix}}"
                    display
                  />
                </div>

                <div className="rounded-xl bg-[#fffefb] border border-[#e5decb] p-4">
                  <MathTex
                    tex="\textcolor{#1d4ed8}{R_2} = \begin{bmatrix}\textcolor{#1d4ed8}{0.8} & \textcolor{#1d4ed8}{0} & \textcolor{#1d4ed8}{-0.6} \\ \textcolor{#1d4ed8}{0} & \textcolor{#1d4ed8}{1} & \textcolor{#1d4ed8}{0} \\ \textcolor{#1d4ed8}{0.6} & \textcolor{#1d4ed8}{0} & \textcolor{#1d4ed8}{0.8}\end{bmatrix}, \qquad \textcolor{#c2410c}{t_2} = \textcolor{#c2410c}{\begin{bmatrix}0\\0\\5\end{bmatrix}}"
                    display
                  />
                </div>
              </div>
            </div>
          </div>

          <WorkedExampleBox
            title="Summary Check: Why Scale Applies to the Whole Matrix"
            knowns={<>Measured <MathTex tex="H_2" /> with last entry normalized to <MathTex tex="1" />, and known <MathTex tex="\textcolor{#b45309}{K}" />.</>}
            formula={<MathTex tex="H_2 = \lambda\,\textcolor{#b45309}{K}\,[\textcolor{#1d4ed8}{r_1},\; \textcolor{#1d4ed8}{r_2},\; \textcolor{#c2410c}{t_2}] \implies \frac{1}{\lambda}\textcolor{#b45309}{K^{-1}}H_2 = [\textcolor{#1d4ed8}{r_1},\; \textcolor{#1d4ed8}{r_2},\; \textcolor{#c2410c}{t_2}]" display />}
            substitution={<>Since <MathTex tex="\|\lambda r_1\| = \|\lambda r_2\| = 0.20" />, we have <MathTex tex="\lambda = 0.20 \implies 1/\lambda = 5" /> multiplying all 3 columns!</>}
            check={<><MathTex tex="\det(\textcolor{#1d4ed8}{R_2}) = (0.8)(0.8) - (-0.6)(0.6) = 1\;\checkmark" />, and <MathTex tex="\textcolor{#b45309}{K}[\textcolor{#1d4ed8}{r_1}, \textcolor{#1d4ed8}{r_2}, \textcolor{#c2410c}{t_2}] = 5 H_2\;\checkmark" /></>}
          />
        </div>
      )}
    </div>
  );
}
