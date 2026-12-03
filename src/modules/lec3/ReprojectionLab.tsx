import { useEffect, useMemo, useState } from 'react';
import {
  Target,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Sliders,
  Compass,
  ClipboardCheck,
  SkipForward,
  Info,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import { NOTE_COLORS, WorkedExampleBox } from '../../components/NotebookPrimitives';

type ReprojTab = 'concept' | 'live' | 'lm_theory';

interface CornerPt {
  id: string;
  X: number;
  Y: number;
  obsU: number;
  obsV: number;
}

// Generate a clean 4x4 grid of calibration corners with true intrinsics + realistic barrel distortion k1 = -0.18 + tiny sub-pixel noise
const TRUE_ALPHA = 320;
const TRUE_U0 = 260;
const TRUE_V0 = 180;
const TRUE_K1 = -0.18;
const R_NORM = 180;

function projectModel(X: number, Y: number, Z: number, alpha: number, k1: number, shiftU: number, shiftV: number) {
  const uIdeal = TRUE_U0 + shiftU + (alpha * X) / Z;
  const vIdeal = TRUE_V0 + shiftV + (alpha * Y) / Z;
  const du = (uIdeal - TRUE_U0) / R_NORM;
  const dv = (vIdeal - TRUE_V0) / R_NORM;
  const r2 = du * du + dv * dv;
  const fac = 1 + k1 * r2;
  return {
    u: TRUE_U0 + fac * (uIdeal - TRUE_U0),
    v: TRUE_V0 + fac * (vIdeal - TRUE_V0),
  };
}

// Deterministic tiny sub-pixel measurement noise (~0.4 px RMS, like Slide 18!)
const OBSERVED_CORNERS: CornerPt[] = (() => {
  const pts: CornerPt[] = [];
  let seed = 17;
  const noise = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return ((seed % 1000) / 1000 - 0.5) * 1.9;
  };
  let idx = 1;
  for (let r = -1.5; r <= 1.5; r += 1) {
    for (let c = -1.5; c <= 1.5; c += 1) {
      const X = c * 0.65;
      const Y = r * 0.55;
      const p = projectModel(X, Y, 2.2, TRUE_ALPHA, TRUE_K1, 0, 0);
      pts.push({ id: `C${idx++}`, X, Y, obsU: p.u + noise(), obsV: p.v + noise() });
    }
  }
  return pts;
})();

const LM_STEPS = [
  {
    step: 1,
    title: 'Initial estimate',
    short: 'Start from DLT / Zhang (k₁ = 0)',
    detail:
      'Begin with a reasonable initial guess θ₀ from linear DLT/Zhang (in calibration: K, {R_i, t_i}, k₁=0; in pose-only refinement: fixed K, initial R, t from PnP).',
    color: NOTE_COLORS.image,
    bg: '#f3e8ff',
    border: '#d8b4fe',
  },
  {
    step: 2,
    title: 'Project target points',
    short: 'Compute predicted pixels p̂_ij',
    detail:
      'Project every known 3D point P_j into photo i using the current parameter estimates to get moving open-circle predictions p̂_ij.',
    color: NOTE_COLORS.world,
    bg: '#dcfce7',
    border: '#86efac',
  },
  {
    step: 3,
    title: 'Compute residuals',
    short: 'r_ij = p_ij − p̂_ij,  cost = Σ ‖r_ij‖²',
    detail:
      'Measure the orange residual vector from prediction p̂_ij to fixed observation p_ij, then sum squared lengths Σ e_ij² (in px²).',
    color: NOTE_COLORS.translation,
    bg: '#ffedd5',
    border: '#fdba74',
  },
  {
    step: 4,
    title: 'Trial update (damped)',
    short: 'Solve (JᵀJ + μI) Δθ = Jᵀr',
    detail:
      'Use the Jacobian J and damping μ to propose θ_trial = θ + Δθ. Stronger damping μ makes the trial step smaller and more conservative (closer to gradient descent).',
    color: NOTE_COLORS.intrinsics,
    bg: '#fef3c7',
    border: '#fcd34d',
  },
  {
    step: 5,
    title: 'Recompute cost (Accept or Reject)',
    short: 'Lower cost → accept & μ↓ | Higher → reject & μ↑',
    detail:
      'Re-project and recompute Σ e² at θ_trial. If cost drops (e.g. 420 → 185 px²), accept and reduce μ. If cost rises (e.g. 420 → 510 px²), reject and raise μ for a safer step.',
    color: NOTE_COLORS.camera,
    bg: '#dbeafe',
    border: '#93c5fd',
  },
];

const EXAM_CHECKLIST_ITEMS = [
  {
    id: 'sketch',
    title: 'Define & sketch reprojection error',
    detail:
      'Draw observed pixel p (filled dot) and predicted pixel p̂ (open circle) for one corner, connect them with residual arrow r = p − p̂, draw right-triangle legs (Δu, Δv), and write e = √((u−û)² + (v−v̂)²) in px.',
  },
  {
    id: 'sources',
    title: 'Name 3 sources of reprojection error',
    detail:
      '1) Inaccurate corner detection (blur, lighting, low resolution). 2) Inaccurate 3D target geometry (warped board, wrong square spacing). 3) Inaccurate projection model (imperfect K, pose R,t, or unmodelled lens distortion).',
  },
  {
    id: 'lm_role',
    title: 'Explain where Levenberg–Marquardt fits',
    detail:
      'Start from DLT / Zhang initial estimates (K, {R_i, t_i}, k_1 = 0). Refine shared K, per-photo (R_i, t_i), and distortion k_1 by minimizing the nonlinear sum of squared pixel residuals Σ[(u−û)² + (v−v̂)²].',
  },
  {
    id: 'numerical',
    title: 'Practise the numerical calculation first',
    detail:
      'The 2024 calibration exam question tested the reprojection-error formula, sketch, and causes. Remember the units: r is a 2D vector (px), e = ‖r‖₂ is length (px), and e² is the objective contribution (px²). Treat the LM loop itself as theory.',
  },
];

export function ReprojectionLab() {
  const [activeTab, setActiveTab] = useState<ReprojTab>('concept');

  // --- Tab 1: Corner D Worked Sketch State ---
  const [cornerDu, setCornerDu] = useState(6); // u - u_hat (default Corner D: 146 - 140 = 6)
  const [cornerDv, setCornerDv] = useState(8); // v - v_hat (default Corner D: 128 - 120 = 8)
  const [sketchStep, setSketchStep] = useState<1 | 2 | 3 | 4>(4);
  const [sketchPlaying, setSketchPlaying] = useState(false);

  // --- Tab 2: Live 4x4 Calibration Plot + LM State ---
  const [estAlpha, setEstAlpha] = useState(302);
  const [estK1, setEstK1] = useState(0.0);
  const [estShiftU, setEstShiftU] = useState(8);
  const [estShiftV, setEstShiftV] = useState(-6);
  const [iterCount, setIterCount] = useState(0);
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [selectedCornerIdx, setSelectedCornerIdx] = useState<number>(15); // bottom-right corner ("D"-like edge corner)

  // --- Tab 3: LM Iteration Loop & Damping Visualizer State ---
  const [lmCycleStep, setLmCycleStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [lmCyclePlaying, setLmCyclePlaying] = useState(false);
  const [dampingLog, setDampingLog] = useState(0.45); // 0 = small damping (Gauss-Newton), 1 = large damping (Gradient Descent)
  const [trialOutcome, setTrialOutcome] = useState<'improved' | 'worsened'>('improved');
  const [checkedExam, setCheckedExam] = useState<Record<string, boolean>>({});

  // Corner D derived quantities (predicted base is always (140, 120))
  const predU = 140;
  const predV = 120;
  const obsU = +(predU + cornerDu).toFixed(1);
  const obsV = +(predV + cornerDv).toFixed(1);
  const cornerErr = Math.hypot(cornerDu, cornerDv);
  const cornerErrSq = cornerDu * cornerDu + cornerDv * cornerDv;

  // Sketch 4-step animation
  useEffect(() => {
    if (!sketchPlaying || activeTab !== 'concept') {
      if (sketchPlaying && activeTab !== 'concept') setSketchPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setSketchStep((s) => {
        if (s >= 4) {
          setSketchPlaying(false);
          return 4;
        }
        return (s + 1) as 1 | 2 | 3 | 4;
      });
    }, 1350);
    return () => window.clearInterval(timer);
  }, [sketchPlaying, activeTab]);

  // Multi-corner 4x4 reprojection calculations
  const reprojected = useMemo(() => {
    let sumSq = 0;
    let sumDist = 0;
    const items = OBSERVED_CORNERS.map((pt) => {
      const pred = projectModel(pt.X, pt.Y, 2.2, estAlpha, estK1, estShiftU, estShiftV);
      const du = pt.obsU - pred.u;
      const dv = pt.obsV - pred.v;
      const err = Math.hypot(du, dv);
      const errSq = du * du + dv * dv;
      sumSq += errSq;
      sumDist += err;
      return { ...pt, predU: pred.u, predV: pred.v, du, dv, err, errSq };
    });
    const n = items.length;
    return {
      items,
      totalCost: sumSq,
      meanError: sumDist / n,
      rmsError: Math.sqrt(sumSq / n),
    };
  }, [estAlpha, estK1, estShiftU, estShiftV]);

  const selCorner = reprojected.items[selectedCornerIdx] ?? reprojected.items[0];

  // One smooth Levenberg-Marquardt refinement step toward true parameters (Slides 21 -> 24)
  const runLmStep = () => {
    setEstAlpha((a) => +(a + (TRUE_ALPHA - a) * 0.58).toFixed(1));
    setEstK1((k) => +(k + (TRUE_K1 - k) * 0.58).toFixed(3));
    setEstShiftU((s) => +(s * 0.42).toFixed(2));
    setEstShiftV((s) => +(s * 0.42).toFixed(2));
    setIterCount((n) => n + 1);
  };

  const resetToDltInit = () => {
    setAutoPlaying(false);
    setEstAlpha(302);
    setEstK1(0.0);
    setEstShiftU(8);
    setEstShiftV(-6);
    setIterCount(0);
  };

  const applyDiagnosticPreset = (preset: 'dlt' | 'radial_only' | 'pose_only') => {
    setAutoPlaying(false);
    setIterCount(0);
    if (preset === 'dlt') {
      setEstAlpha(302);
      setEstK1(0.0);
      setEstShiftU(8);
      setEstShiftV(-6);
    } else if (preset === 'radial_only') {
      // Exact focal length & pose, ONLY k1 = 0 unmodelled -> edge arrows bloom outward!
      setEstAlpha(TRUE_ALPHA);
      setEstK1(0.0);
      setEstShiftU(0);
      setEstShiftV(0);
    } else {
      // Exact intrinsics & distortion, ONLY translation/pose offset -> uniform parallel arrows!
      setEstAlpha(TRUE_ALPHA);
      setEstK1(TRUE_K1);
      setEstShiftU(12);
      setEstShiftV(-9);
    }
  };

  useEffect(() => {
    if (!autoPlaying) return;
    const timer = window.setInterval(() => {
      setIterCount((prev) => {
        if (prev >= 6) {
          setAutoPlaying(false);
          return prev;
        }
        setEstAlpha((a) => +(a + (TRUE_ALPHA - a) * 0.58).toFixed(1));
        setEstK1((k) => +(k + (TRUE_K1 - k) * 0.58).toFixed(3));
        setEstShiftU((s) => +(s * 0.42).toFixed(2));
        setEstShiftV((s) => +(s * 0.42).toFixed(2));
        const next = prev + 1;
        if (next >= 6) setAutoPlaying(false);
        return next;
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [autoPlaying]);

  const toggleAutoPlay = () => {
    if (autoPlaying) {
      setAutoPlaying(false);
      return;
    }
    if (iterCount >= 6) {
      setEstAlpha(302);
      setEstK1(0.0);
      setEstShiftU(8);
      setEstShiftV(-6);
      setIterCount(0);
    }
    setAutoPlaying(true);
  };

  // LM 5-step theory cycle animation
  useEffect(() => {
    if (!lmCyclePlaying || activeTab !== 'lm_theory') {
      if (lmCyclePlaying && activeTab !== 'lm_theory') setLmCyclePlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setLmCycleStep((s) => ((s % 5) + 1) as 1 | 2 | 3 | 4 | 5);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [lmCyclePlaying, activeTab]);

  // SVG coordinates for Corner D right-triangle sketch (maps pixel offsets cleanly into 460x270 box)
  const sketchGeom = useMemo(() => {
    const W = 460;
    const H = 270;
    // Place predicted open circle near upper-left-center so positive (+du, +dv) goes right and down (image pixel axes u→ right, v↓ down!)
    const scale = 17; // px on SVG per 1 image px
    const px = 148;
    const py = 78;
    const ox = Math.max(55, Math.min(W - 65, px + cornerDu * scale));
    const oy = Math.max(48, Math.min(H - 46, py + cornerDv * scale));
    return { W, H, px, py, ox, oy };
  }, [cornerDu, cornerDv]);

  // Damping contour step interpolation for Tab 3
  const dampingGeom = useMemo(() => {
    // Current parameter point theta_0 in a 2D elongated quadratic cost valley
    const startX = 92;
    const startY = 176;
    const optX = 310;
    const optY = 78;
    // Gauss-Newton step (mu -> 0): aims directly toward minimum!
    const gnX = optX - 18;
    const gnY = optY + 8;
    // Gradient Descent step (mu -> large): short step perpendicular to elliptical contour!
    const gdX = startX + 34;
    const gdY = startY - 62;
    // Smooth LM trust-region curve between GN (dampingLog=0) and GD (dampingLog=1)
    const t = dampingLog;
    const lmX = (1 - t) * (1 - t) * gnX + 2 * (1 - t) * t * (startX + 108) + t * t * gdX;
    const lmY = (1 - t) * (1 - t) * gnY + 2 * (1 - t) * t * (startY - 96) + t * t * gdY;
    // Shorter magnitude when damping is very high
    const shrink = 1 - 0.35 * t * t;
    const endX = startX + (lmX - startX) * shrink;
    const endY = startY + (lmY - startY) * shrink;
    return { startX, startY, optX, optY, gnX, gnY, gdX, gdY, endX, endY };
  }, [dampingLog]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#ffedd5] border border-[#fdba74] text-[#c2410c] text-xs font-semibold">
              <Target className="w-3.5 h-3.5" />
              Reprojection Error &amp; Levenberg–Marquardt (Slides 18–24 • 2024 Exam Focus)
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              Reprojection Error &amp; Non-Linear Calibration Refinement
            </h2>
            <p className="text-sm text-stone-700 leading-relaxed">
              Reprojection error measures how far a <strong className="text-[#7e22ce]">predicted pixel (○)</strong>{' '}
              lands from the fixed <strong className="text-[#7e22ce]">observed pixel (●)</strong> for the same 3D
              checkerboard corner. <strong>Levenberg–Marquardt (LM)</strong> starts from DLT / Zhang and adjusts{' '}
              <MathTex tex="\textcolor{#b45309}{K},\; \{\textcolor{#1d4ed8}{R_i},\textcolor{#c2410c}{t_i}\},\; k_1" />{' '}
              to minimize the sum of squared pixel errors.
            </p>
          </div>
          <div className="rounded-xl paper-inset px-4 py-2.5 text-center">
            <MathTex
              tex="e = \sqrt{(\textcolor{#7e22ce}{u} - \textcolor{#7e22ce}{\hat{u}})^2 + (\textcolor{#7e22ce}{v} - \textcolor{#7e22ce}{\hat{v}})^2}"
              display
            />
            <div className="text-[11px] text-stone-600 font-medium">
              ● Observed &nbsp;•&nbsp; ○ Predicted &nbsp;•&nbsp; <span className="text-[#c2410c] font-bold">→ Residual</span>
            </div>
          </div>
        </div>

        {/* 3 Clear Study Section Tabs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setActiveTab('concept')}
            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
              activeTab === 'concept'
                ? 'bg-[#fffefb] border-[#7e22ce] shadow-sm ring-2 ring-[#7e22ce]/15'
                : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
            }`}
          >
            <div className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-[#7e22ce]" /> 1. Reprojection Error &amp; Corner D Sketch
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Formula, (6,8)→10 px / 100 px², Mean vs RMS, 3 causes
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
              activeTab === 'live'
                ? 'bg-[#fffefb] border-[#c2410c] shadow-sm ring-2 ring-[#c2410c]/15'
                : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
            }`}
          >
            <div className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Play className="w-4 h-4 text-[#c2410c]" /> 2. Live LM Calibration Refinement
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Watch ○ predictions move onto fixed ● corners
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('lm_theory')}
            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
              activeTab === 'lm_theory'
                ? 'bg-[#fffefb] border-[#1d4ed8] shadow-sm ring-2 ring-[#1d4ed8]/15'
                : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
            }`}
          >
            <div className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-[#1d4ed8]" /> 3. How LM Works &amp; Exam Checklist
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Knowns/outputs, 1-iteration loop, damping μ, 2024 checklist
            </div>
          </button>
        </div>
      </div>

      {/* =====================================================================
          TAB 1: REPROJECTION ERROR THEORY + ANIMATED CORNER D EXAM SKETCH
         ===================================================================== */}
      {activeTab === 'concept' && (
        <div className="space-y-6">
          {/* Interactive Corner D Sketch + Worked Example */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Left: Animated Exam Sketch */}
            <div className="xl:col-span-7 paper-card rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#e4dccb] bg-[#f8f4ea] flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-900">
                  Interactive Exam Sketch — Checkerboard Corner D
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!sketchPlaying) {
                        setSketchStep(1);
                        setSketchPlaying(true);
                      } else {
                        setSketchPlaying(false);
                      }
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                      sketchPlaying
                        ? 'bg-[#b45309] text-white'
                        : 'bg-[#c2410c] hover:bg-[#9a3412] text-white'
                    }`}
                  >
                    {sketchPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                    {sketchPlaying ? `Step ${sketchStep}/4` : 'Animate 4-Step Sketch'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSketchPlaying(false);
                      setSketchStep((s) => (s >= 4 ? 1 : ((s + 1) as 1 | 2 | 3 | 4)));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#fffefb] hover:bg-[#f2ece0] border border-[#dcd2bc] text-xs font-semibold text-stone-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" /> Step
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSketchPlaying(false);
                      setCornerDu(6);
                      setCornerDv(8);
                      setSketchStep(4);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#fffefb] hover:bg-[#f2ece0] border border-[#dcd2bc] text-xs font-semibold text-stone-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset (6, 8)
                  </button>
                </div>
              </div>

              {/* 4 Step Pills */}
              <div className="px-4 pt-3 flex flex-wrap gap-1.5 bg-[#faf6ec]">
                {[
                  { id: 1 as const, label: '1. Plot ● p & ○ p̂' },
                  { id: 2 as const, label: '2. Right-Triangle Legs (Δu, Δv)' },
                  { id: 3 as const, label: '3. Orange Residual Arrow r & e (px)' },
                  { id: 4 as const, label: '4. Squared Cost e² (px²)' },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSketchPlaying(false);
                      setSketchStep(s.id);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      sketchStep === s.id
                        ? 'bg-[#ffedd5] border-[#c2410c] text-[#9a3412] ring-2 ring-[#c2410c]/20'
                        : sketchStep > s.id
                          ? 'bg-[#dcfce7]/70 border-[#86efac] text-[#15803d]'
                          : 'bg-[#fffefb] border-[#e2d9c5] text-stone-500'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="p-4 bg-[#faf6ec] space-y-3">
                <svg
                  viewBox={`0 0 ${sketchGeom.W} ${sketchGeom.H}`}
                  style={{ backgroundColor: '#fdfbf5' }}
                  className="w-full h-auto rounded-xl border border-[#e4dccb]"
                >
                  <defs>
                    <pattern id="reproj-dot-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <circle cx="10" cy="10" r="1" fill="#d8cfc0" />
                    </pattern>
                    <marker
                      id="orange-arrow"
                      viewBox="0 0 10 10"
                      refX="8.5"
                      refY="5"
                      markerWidth="7"
                      markerHeight="7"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={NOTE_COLORS.translation} />
                    </marker>
                  </defs>

                  <rect x={0} y={0} width={sketchGeom.W} height={sketchGeom.H} fill="#fdfbf5" />
                  <rect x={0} y={0} width={sketchGeom.W} height={sketchGeom.H} fill="url(#reproj-dot-grid)" />

                  {/* Pixel axes guide in top-left */}
                  <g opacity={0.7}>
                    <line x1={22} y1={24} x2={68} y2={24} stroke="#78716c" strokeWidth={1.4} />
                    <polygon points="68,24 62,21 62,27" fill="#78716c" />
                    <text x={73} y={28} fill="#57534e" fontSize={10} fontWeight={700} fontFamily="JetBrains Mono">
                      u (px)
                    </text>
                    <line x1={22} y1={24} x2={22} y2={62} stroke="#78716c" strokeWidth={1.4} />
                    <polygon points="22,62 19,56 25,56" fill="#78716c" />
                    <text x={14} y={74} fill="#57534e" fontSize={10} fontWeight={700} fontFamily="JetBrains Mono">
                      v (px)
                    </text>
                  </g>

                  {/* Step 2+: Right Triangle Legs (Δu, Δv) */}
                  {sketchStep >= 2 && (Math.abs(cornerDu) > 0.05 || Math.abs(cornerDv) > 0.05) && (
                    <g>
                      {/* Shaded triangle */}
                      <polygon
                        points={`${sketchGeom.px},${sketchGeom.py} ${sketchGeom.ox},${sketchGeom.py} ${sketchGeom.ox},${sketchGeom.oy}`}
                        fill="rgba(194, 65, 12, 0.07)"
                      />
                      {/* Horizontal leg Δu */}
                      <line
                        x1={sketchGeom.px}
                        y1={sketchGeom.py}
                        x2={sketchGeom.ox}
                        y2={sketchGeom.py}
                        stroke="#78716c"
                        strokeWidth={1.8}
                        strokeDasharray="5 4"
                      />
                      {/* Vertical leg Δv */}
                      <line
                        x1={sketchGeom.ox}
                        y1={sketchGeom.py}
                        x2={sketchGeom.ox}
                        y2={sketchGeom.oy}
                        stroke="#78716c"
                        strokeWidth={1.8}
                        strokeDasharray="5 4"
                      />
                      {/* Right-angle corner square */}
                      {Math.abs(cornerDu) >= 1 && Math.abs(cornerDv) >= 1 && (
                        <polyline
                          points={`${sketchGeom.ox - Math.sign(cornerDu) * 11},${sketchGeom.py} ${sketchGeom.ox - Math.sign(cornerDu) * 11},${sketchGeom.py + Math.sign(cornerDv) * 11} ${sketchGeom.ox},${sketchGeom.py + Math.sign(cornerDv) * 11}`}
                          fill="none"
                          stroke="#78716c"
                          strokeWidth={1.3}
                        />
                      )}
                      {/* Leg labels */}
                      <text
                        x={(sketchGeom.px + sketchGeom.ox) / 2}
                        y={sketchGeom.py - (cornerDv >= 0 ? 10 : -18)}
                        textAnchor="middle"
                        fill="#44403c"
                        fontSize={12}
                        fontWeight={700}
                        fontFamily="JetBrains Mono"
                      >
                        Δu = {cornerDu >= 0 ? cornerDu : cornerDu} px
                      </text>
                      <text
                        x={sketchGeom.ox + (cornerDu >= 0 ? 12 : -12)}
                        y={(sketchGeom.py + sketchGeom.oy) / 2 + 4}
                        textAnchor={cornerDu >= 0 ? 'start' : 'end'}
                        fill="#44403c"
                        fontSize={12}
                        fontWeight={700}
                        fontFamily="JetBrains Mono"
                      >
                        Δv = {cornerDv} px
                      </text>
                    </g>
                  )}

                  {/* Step 3+: Orange Residual Arrow r = p - p̂ from Prediction ○ to Observation ● */}
                  {sketchStep >= 3 && cornerErr > 0.05 && (
                    <g>
                      <line
                        x1={sketchGeom.px}
                        y1={sketchGeom.py}
                        x2={
                          sketchGeom.ox -
                          ((sketchGeom.ox - sketchGeom.px) / Math.hypot(sketchGeom.ox - sketchGeom.px, sketchGeom.oy - sketchGeom.py)) *
                            10
                        }
                        y2={
                          sketchGeom.oy -
                          ((sketchGeom.oy - sketchGeom.py) / Math.hypot(sketchGeom.ox - sketchGeom.px, sketchGeom.oy - sketchGeom.py)) *
                            10
                        }
                        stroke={NOTE_COLORS.translation}
                        strokeWidth={3.2}
                        markerEnd="url(#orange-arrow)"
                      />
                      {/* Error pill label alongside hypotenuse */}
                      {(() => {
                        const mx = (sketchGeom.px + sketchGeom.ox) / 2 - (cornerDu >= 0 ? 54 : -54);
                        const my = (sketchGeom.py + sketchGeom.oy) / 2 + (cornerDv >= 0 ? 18 : -16);
                        return (
                          <g>
                            <rect
                              x={mx - 58}
                              y={my - 14}
                              width={116}
                              height={24}
                              rx={7}
                              fill="#ffedd5"
                              stroke={NOTE_COLORS.translation}
                              strokeWidth={1.3}
                            />
                            <text
                              x={mx}
                              y={my + 2}
                              textAnchor="middle"
                              fill="#9a3412"
                              fontSize={12}
                              fontWeight={800}
                              fontFamily="JetBrains Mono"
                            >
                              {Number.isInteger(cornerErr) ? cornerErr : cornerErr.toFixed(1)} px error
                            </text>
                          </g>
                        );
                      })()}
                    </g>
                  )}

                  {/* Predicted Pixel p̂ (Open Purple Circle) */}
                  <g>
                    <circle
                      cx={sketchGeom.px}
                      cy={sketchGeom.py}
                      r={7.5}
                      fill="#fffefb"
                      stroke={NOTE_COLORS.image}
                      strokeWidth={3}
                    />
                    <text
                      x={sketchGeom.px - 10}
                      y={sketchGeom.py - 15}
                      textAnchor="middle"
                      fill={NOTE_COLORS.image}
                      fontSize={11.5}
                      fontWeight={700}
                      fontFamily="JetBrains Mono"
                    >
                      ○ p̂ = ({predU}, {predV})
                    </text>
                    <text
                      x={sketchGeom.px - 10}
                      y={sketchGeom.py - 28}
                      textAnchor="middle"
                      fill="#6b21a8"
                      fontSize={10}
                      fontWeight={600}
                    >
                      Predicted (from K, R, t)
                    </text>
                  </g>

                  {/* Observed Pixel p (Filled Purple Dot) */}
                  <g>
                    <circle
                      cx={sketchGeom.ox}
                      cy={sketchGeom.oy}
                      r={7.5}
                      fill={NOTE_COLORS.image}
                      stroke="#fffefb"
                      strokeWidth={2}
                    />
                    <text
                      x={sketchGeom.ox}
                      y={sketchGeom.oy + 22}
                      textAnchor="middle"
                      fill={NOTE_COLORS.image}
                      fontSize={11.5}
                      fontWeight={800}
                      fontFamily="JetBrains Mono"
                    >
                      ● p = ({obsU}, {obsV})
                    </text>
                    <text
                      x={sketchGeom.ox}
                      y={sketchGeom.oy + 35}
                      textAnchor="middle"
                      fill="#57534e"
                      fontSize={10}
                      fontWeight={600}
                    >
                      Observed in photo (fixed)
                    </text>
                  </g>

                  {/* Step 4: Squared Error Contribution Badge next to Objective */}
                  {sketchStep >= 4 && (
                    <g>
                      <rect
                        x={sketchGeom.W - 182}
                        y={12}
                        width={170}
                        height={50}
                        rx={10}
                        fill="#fef3c7"
                        stroke="#b45309"
                        strokeWidth={1.4}
                      />
                      <text x={sketchGeom.W - 97} y={30} textAnchor="middle" fill="#92400e" fontSize={10} fontWeight={700}>
                        Objective term Σ e²
                      </text>
                      <text
                        x={sketchGeom.W - 97}
                        y={50}
                        textAnchor="middle"
                        fill="#9a3412"
                        fontSize={13.5}
                        fontWeight={800}
                        fontFamily="JetBrains Mono"
                      >
                        {Number.isInteger(cornerErrSq) ? cornerErrSq : cornerErrSq.toFixed(1)} px² contribution
                      </text>
                    </g>
                  )}
                </svg>

                {/* Quick Presets + Sliders to Compare 10 px vs 5 px (4x squaring effect!) */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-stone-600">Try examples:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSketchPlaying(false);
                      setCornerDu(6);
                      setCornerDv(8);
                      setSketchStep(4);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      cornerDu === 6 && cornerDv === 8
                        ? 'bg-[#f3e8ff] border-[#7e22ce] text-[#6b21a8]'
                        : 'bg-[#fffefb] border-[#dcd2bc] text-stone-700'
                    }`}
                  >
                    Corner D: (6, 8) → 10 px / 100 px²
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSketchPlaying(false);
                      setCornerDu(3);
                      setCornerDv(4);
                      setSketchStep(4);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      cornerDu === 3 && cornerDv === 4
                        ? 'bg-[#f3e8ff] border-[#7e22ce] text-[#6b21a8]'
                        : 'bg-[#fffefb] border-[#dcd2bc] text-stone-700'
                    }`}
                  >
                    Half Miss: (3, 4) → 5 px / 25 px² (4× smaller cost!)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSketchPlaying(false);
                      setCornerDu(0.6);
                      setCornerDv(0.8);
                      setSketchStep(4);
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#fffefb] border border-[#dcd2bc] text-stone-700 cursor-pointer"
                  >
                    Good Fit: (0.6, 0.8) → 1 px / 1 px²
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <SliderControl
                    label={<>Horizontal Residual <MathTex tex="\Delta u = u - \hat{u}" /></>}
                    value={cornerDu}
                    min={-8}
                    max={10}
                    step={0.5}
                    decimals={1}
                    unit=" px"
                    accent="translation"
                    onChange={(v) => {
                      setSketchPlaying(false);
                      setCornerDu(v);
                    }}
                  />
                  <SliderControl
                    label={<>Vertical Residual <MathTex tex="\Delta v = v - \hat{v}" /></>}
                    value={cornerDv}
                    min={-4}
                    max={9}
                    step={0.5}
                    decimals={1}
                    unit=" px"
                    accent="translation"
                    onChange={(v) => {
                      setSketchPlaying(false);
                      setCornerDv(v);
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Right: Quantity Definitions Table + Worked Example Box */}
            <div className="xl:col-span-5 space-y-4">
              {/* 4-Row Definitions Table */}
              <div className="paper-card rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-bold text-stone-900">Key Quantities &amp; Units</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#e2d9c5] text-left text-stone-500">
                        <th className="py-1.5 pr-3 font-bold">Quantity</th>
                        <th className="py-1.5 font-bold">Meaning</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eee7d8] text-stone-700">
                      <tr>
                        <td className="py-2 pr-3 font-mono whitespace-nowrap">
                          <MathTex tex="\textcolor{#7e22ce}{p = (u, v)}" />
                        </td>
                        <td className="py-2">
                          <strong className="text-[#7e22ce]">● Observed pixel</strong>, measured in the photo.
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-mono whitespace-nowrap">
                          <MathTex tex="\textcolor{#7e22ce}{\hat{p} = (\hat{u}, \hat{v})}" />
                        </td>
                        <td className="py-2">
                          <strong className="text-[#7e22ce]">○ Predicted pixel</strong>, projected from known 3D point
                          using <MathTex tex="\textcolor{#b45309}{K},\textcolor{#1d4ed8}{R},\textcolor{#c2410c}{t}" />{' '}
                          and any modeled lens distortion.
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-mono whitespace-nowrap">
                          <MathTex tex="\textcolor{#c2410c}{r = p - \hat{p}}" />
                        </td>
                        <td className="py-2">
                          <strong className="text-[#c2410c]">→ Residual vector</strong> (direction + magnitude), pointing
                          from prediction <MathTex tex="\hat{p}" /> to observation <MathTex tex="p" />.
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-mono whitespace-nowrap">
                          <MathTex tex="\textcolor{#c2410c}{e = \|r\|_2}" />
                        </td>
                        <td className="py-2">
                          <strong>Reprojection error</strong> — straight-line distance in <strong>px</strong>. Squaring
                          gives <MathTex tex="e^2" /> in <strong>px²</strong> for the LM objective.
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Worked Example in Knowns -> Formula -> Substitution -> Check format */}
              <WorkedExampleBox
                title="Worked Example — Checkerboard Corner D"
                knowns={
                  <>
                    Predicted <MathTex tex={`\\textcolor{#7e22ce}{\\hat{p} = (${predU},\\, ${predV})}`} /> px; Observed{' '}
                    <MathTex tex={`\\textcolor{#7e22ce}{p = (${obsU},\\, ${obsV})}`} /> px.
                  </>
                }
                formula={
                  <MathTex
                    tex="r = p - \hat{p}, \qquad e = \sqrt{(u - \hat{u})^2 + (v - \hat{v})^2}, \qquad \text{cost term} = e^2"
                    display
                  />
                }
                substitution={
                  <MathTex
                    tex={`\\textcolor{#c2410c}{r} = (${cornerDu},\\, ${cornerDv})\\text{ px}, \\quad e = \\sqrt{(${cornerDu})^2 + (${cornerDv})^2} = ${cornerErr.toFixed(
                      Number.isInteger(cornerErr) ? 0 : 2,
                    )}\\text{ px}, \\quad e^2 = ${cornerErrSq.toFixed(
                      Number.isInteger(cornerErrSq) ? 0 : 1,
                    )}\\text{ px}^2`}
                    display
                  />
                }
                check={
                  <>
                    Remember the three distinct objects: <MathTex tex="r" /> gives <strong>direction &amp; magnitude</strong>,{' '}
                    <MathTex tex="e" /> gives <strong>distance (px)</strong>, and <MathTex tex="e^2" /> is this
                    corner&apos;s <strong>contribution to the objective (px²)</strong>.
                  </>
                }
              />
            </div>
          </div>

          {/* Across Multiple Corners: Mean vs RMS + 4x Squaring Effect */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 paper-card rounded-2xl p-5 space-y-3">
              <div className="text-xs font-bold text-[#7e22ce] uppercase tracking-wider">
                Across Multiple Corners (N Observations)
              </div>
              <p className="text-xs text-stone-700 leading-relaxed">
                With <MathTex tex="N" /> observed corners across your calibration photos, each corner has its own error{' '}
                <MathTex tex="e_j" />. Two standard summary metrics (both in <strong>pixels</strong>):
              </p>
              <div className="rounded-xl paper-inset p-3">
                <MathTex
                  tex="\text{Mean error} = \frac{1}{N}\sum_{j=1}^{N} e_j, \qquad \text{RMS error} = \sqrt{\frac{1}{N}\sum_{j=1}^{N} e_j^2}"
                  display
                />
              </div>
              <div className="rounded-xl bg-[#fff7ed] border border-[#fdba74] p-3.5 space-y-2.5 text-xs text-stone-800">
                <div className="font-bold text-[#9a3412]">Why does LM minimize Σ e_j² instead of Σ e_j?</div>
                <p className="leading-relaxed">
                  Squaring makes the cost smooth/differentiable and gives larger misses much more influence. A{' '}
                  <strong>10 px</strong> miss contributes <strong>4× as much</strong> as a <strong>5 px</strong> miss:
                </p>
                <div className="space-y-1.5 font-mono text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="w-24 text-stone-600">5 px miss:</span>
                    <div className="h-3 rounded bg-[#fdba74] w-1/4" />
                    <span className="font-bold text-[#9a3412]">25 px² (1×)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-24 text-stone-600">10 px miss:</span>
                    <div className="h-3 rounded bg-[#c2410c] w-full max-w-[240px]" />
                    <span className="font-bold text-[#9a3412]">100 px² (4×!)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 3 Causes of Reprojection Error + Direct Jump to Interactive Diagnostics */}
            <div className="lg:col-span-6 paper-card rounded-2xl p-5 space-y-3">
              <div className="text-xs font-bold text-[#c2410c] uppercase tracking-wider">
                What Causes Reprojection Error? (Name 3 on the Exam!)
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="rounded-xl bg-[#f8f4ea] border border-[#e2d9c5] p-3 space-y-1">
                  <div className="font-bold text-stone-900">1. Inaccurate corner measurements (detection noise)</div>
                  <p className="text-stone-700 leading-relaxed">
                    Motion blur, poor lighting, or low resolution shift the detected pixel <MathTex tex="p" /> in the
                    photo (usually random small residuals across the board).
                  </p>
                </div>
                <div className="rounded-xl bg-[#f8f4ea] border border-[#e2d9c5] p-3 space-y-1">
                  <div className="font-bold text-stone-900">2. Inaccurate 3D target coordinates</div>
                  <p className="text-stone-700 leading-relaxed">
                    A warped/bent checkerboard or slightly mis-measured square spacing makes the assumed 3D points{' '}
                    <MathTex tex="\textcolor{#15803d}{P_j}" /> differ from the physical board.
                  </p>
                </div>
                <div className="rounded-xl bg-[#fff7ed] border border-[#fdba74] p-3 space-y-1.5">
                  <div className="font-bold text-stone-900">3. Inaccurate projection model (K, R, t, or lens distortion)</div>
                  <p className="text-stone-700 leading-relaxed">
                    Wrong intrinsics, pose, or unmodelled lens distortion shift <MathTex tex="\hat{p}" /> systematically.{' '}
                    <strong>Key diagnostic:</strong> residual arrows that <em>grow toward the image edges</em> reveal a{' '}
                    <strong>radial distortion mismatch</strong>!
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      applyDiagnosticPreset('radial_only');
                      setActiveTab('live');
                    }}
                    className="mt-1 px-2.5 py-1 rounded-lg bg-[#c2410c] hover:bg-[#9a3412] text-white text-[11px] font-bold cursor-pointer"
                  >
                    See radial edge-arrow pattern live →
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-stone-600 italic">
                A small average error means the model fits those observations well — but inspecting the residual arrows
                across the image reveals systematic patterns a single average hides.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: LIVE 4x4 CALIBRATION PLOT & LM REFINEMENT
         ===================================================================== */}
      {activeTab === 'live' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Visual Reprojection Plot */}
          <div className="lg:col-span-7 rounded-2xl border border-[#e4dccb] paper-card overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#e4dccb] bg-[#f8f4ea] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-stone-800 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[#7e22ce] font-bold">● Observed (fixed)</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-[#7e22ce] font-bold">○ Predicted (moves)</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-[#c2410c] font-bold">→ Residual r</span>
              </span>
              <span className="font-mono text-[#b45309] font-bold bg-[#fef3c7] border border-[#fcd34d] px-2 py-0.5 rounded-md">
                LM Iter: {iterCount}
              </span>
            </div>

            <div className="p-4 bg-[#faf6ec] space-y-4">
              {/* Diagnostic Pattern Presets */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-bold text-stone-600 mr-1">Inspect pattern:</span>
                <button
                  type="button"
                  onClick={() => applyDiagnosticPreset('dlt')}
                  className="px-2.5 py-1 rounded-lg bg-[#fffefb] hover:bg-[#f3e8ff] border border-[#dcd2bc] font-semibold text-stone-800 cursor-pointer"
                >
                  DLT Start (k₁=0 + pose offset)
                </button>
                <button
                  type="button"
                  onClick={() => applyDiagnosticPreset('radial_only')}
                  className="px-2.5 py-1 rounded-lg bg-[#fff7ed] hover:bg-[#ffedd5] border border-[#fdba74] font-semibold text-[#9a3412] cursor-pointer"
                >
                  Unmodelled Radial Distortion (edges grow!)
                </button>
                <button
                  type="button"
                  onClick={() => applyDiagnosticPreset('pose_only')}
                  className="px-2.5 py-1 rounded-lg bg-[#fffefb] hover:bg-[#dbeafe] border border-[#dcd2bc] font-semibold text-stone-800 cursor-pointer"
                >
                  Pure Pose Shift (uniform arrows)
                </button>
              </div>

              <svg
                viewBox="0 0 520 360"
                style={{ backgroundColor: '#fdfbf5' }}
                className="w-full h-auto rounded-xl bg-[#fdfbf5] border border-[#e4dccb]"
              >
                <defs>
                  <pattern id="live-dot-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                    <circle cx="10" cy="10" r="1" fill="#ded6c6" />
                  </pattern>
                  <marker
                    id="live-res-arrow"
                    viewBox="0 0 10 10"
                    refX="8.5"
                    refY="5"
                    markerWidth="5.5"
                    markerHeight="5.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={NOTE_COLORS.translation} />
                  </marker>
                </defs>
                <rect x={0} y={0} width={520} height={360} fill="#fdfbf5" />
                <rect x={0} y={0} width={520} height={360} fill="url(#live-dot-grid)" />

                {/* Image frame & principal axes */}
                <rect x={68} y={32} width={384} height={296} fill="rgba(248, 244, 234, 0.55)" stroke="#d6ccb6" strokeWidth={1.5} rx={10} />
                <line x1={260} y1={32} x2={260} y2={328} stroke="#dfd7c6" strokeDasharray="4 4" />
                <line x1={68} y1={180} x2={452} y2={180} stroke="#dfd7c6" strokeDasharray="4 4" />
                <text x={266} y={48} fill="#78716c" fontSize={10} fontFamily="JetBrains Mono">
                  (u₀, v₀) center
                </text>

                {/* Residual Arrows + Open Prediction Circles + Fixed Filled Observed Dots */}
                {reprojected.items.map((pt, idx) => {
                  const isSel = idx === selectedCornerIdx;
                  const dist = Math.hypot(pt.obsU - pt.predU, pt.obsV - pt.predV);
                  const ux = dist > 0.1 ? (pt.obsU - pt.predU) / dist : 0;
                  const uy = dist > 0.1 ? (pt.obsV - pt.predV) / dist : 0;
                  return (
                    <g
                      key={pt.id}
                      onClick={() => setSelectedCornerIdx(idx)}
                      className="cursor-pointer"
                    >
                      {/* Highlight ring for selected corner */}
                      {isSel && (
                        <circle
                          cx={pt.obsU}
                          cy={pt.obsV}
                          r={14}
                          fill="rgba(194, 65, 12, 0.10)"
                          stroke={NOTE_COLORS.translation}
                          strokeWidth={1.3}
                          strokeDasharray="3 2"
                        />
                      )}
                      {/* Orange residual arrow from predicted ○ -> observed ● */}
                      {dist > 2.2 && (
                        <line
                          x1={pt.predU + ux * 4.5}
                          y1={pt.predV + uy * 4.5}
                          x2={pt.obsU - ux * 6.5}
                          y2={pt.obsV - uy * 6.5}
                          stroke={NOTE_COLORS.translation}
                          strokeWidth={isSel ? 2.8 : 2.0}
                          markerEnd="url(#live-res-arrow)"
                        />
                      )}
                      {/* Open purple circle = Predicted pixel p̂ (moves!) */}
                      <circle
                        cx={pt.predU}
                        cy={pt.predV}
                        r={isSel ? 5.8 : 4.8}
                        fill="#fffefb"
                        stroke={NOTE_COLORS.image}
                        strokeWidth={isSel ? 2.6 : 2.1}
                      />
                      {/* Filled purple dot = Observed pixel p (fixed!) */}
                      <circle
                        cx={pt.obsU}
                        cy={pt.obsV}
                        r={isSel ? 5.6 : 4.6}
                        fill={NOTE_COLORS.image}
                        stroke="#fffefb"
                        strokeWidth={1.2}
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Selected Corner Micro-Inspector */}
              <div className="rounded-xl bg-[#fffefb] border border-[#e4dccb] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-stone-700">
                  <strong>Selected Corner ({selCorner.id})</strong> — click any dot on the plot:{' '}
                  <span className="font-mono text-[#c2410c] font-bold">
                    r = ({selCorner.du.toFixed(1)}, {selCorner.dv.toFixed(1)}) px
                  </span>
                </span>
                <div className="flex items-center gap-2 font-mono">
                  <span className="px-2 py-0.5 rounded bg-[#ffedd5] text-[#9a3412] font-bold">
                    {selCorner.err.toFixed(2)} px error
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#fef3c7] text-[#92400e] font-bold">
                    {selCorner.errSq.toFixed(1)} px² contribution
                  </span>
                </div>
              </div>

              {/* 4-Card Metric Strip: Mean, RMS, Objective Σe², k1 */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-2.5">
                  <div className="text-[10px] font-semibold text-stone-500">Mean Error</div>
                  <div
                    className={`text-base font-mono font-bold ${
                      reprojected.meanError < 1.0 ? 'text-[#15803d]' : 'text-[#b45309]'
                    }`}
                  >
                    {reprojected.meanError.toFixed(2)} px
                  </div>
                </div>
                <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-2.5">
                  <div className="text-[10px] font-semibold text-stone-500">RMS Error</div>
                  <div
                    className={`text-base font-mono font-bold ${
                      reprojected.rmsError < 1.0 ? 'text-[#15803d]' : 'text-[#b45309]'
                    }`}
                  >
                    {reprojected.rmsError.toFixed(2)} px
                  </div>
                </div>
                <div className="rounded-xl bg-[#fff7ed] border border-[#fdba74] p-2.5">
                  <div className="text-[10px] font-semibold text-[#9a3412]">LM Objective Σ e²</div>
                  <div className="text-base font-mono font-bold text-[#c2410c]">
                    {reprojected.totalCost.toFixed(1)} px²
                  </div>
                </div>
                <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-2.5">
                  <div className="text-[10px] font-semibold text-stone-500">Estimated k₁</div>
                  <div className="text-base font-mono font-bold text-[#1d4ed8]">
                    {estK1.toFixed(3)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: LM Optimizer Controls & Quick Notes */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-stone-900">Refine Parameters via LM</h3>
                <button
                  type="button"
                  onClick={resetToDltInit}
                  className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-900 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset to DLT Init
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={toggleAutoPlay}
                  className={`py-2.5 px-3 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    autoPlaying
                      ? 'bg-[#b45309] hover:bg-[#92400e] text-white'
                      : 'bg-[#c2410c] hover:bg-[#9a3412] text-white'
                  }`}
                >
                  {autoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
                  {autoPlaying ? `Pause (Iter ${iterCount}/6)` : 'Auto-Animate LM'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoPlaying(false);
                    runLmStep();
                  }}
                  className="py-2.5 px-3 rounded-xl bg-[#fff7ed] hover:bg-[#ffedd5] border border-[#fdba74] text-[#9a3412] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  +1 LM Step
                </button>
              </div>

              <div className="space-y-3 pt-1">
                <SliderControl
                  label={<>Estimated Focal <MathTex tex="\alpha" /></>}
                  value={estAlpha}
                  min={270}
                  max={360}
                  step={1}
                  unit=" px"
                  accent="amber"
                  onChange={(v) => {
                    setAutoPlaying(false);
                    setEstAlpha(v);
                  }}
                />
                <SliderControl
                  label={<>Radial Distortion <MathTex tex="k_1" /></>}
                  value={estK1}
                  min={-0.35}
                  max={0.15}
                  step={0.01}
                  decimals={2}
                  accent="violet"
                  onChange={(v) => {
                    setAutoPlaying(false);
                    setEstK1(v);
                  }}
                />
                <SliderControl
                  label="Pose Shift Δu"
                  value={estShiftU}
                  min={-20}
                  max={20}
                  step={0.5}
                  decimals={1}
                  unit=" px"
                  accent="translation"
                  onChange={(v) => {
                    setAutoPlaying(false);
                    setEstShiftU(v);
                  }}
                />
                <SliderControl
                  label="Pose Shift Δv"
                  value={estShiftV}
                  min={-20}
                  max={20}
                  step={0.5}
                  decimals={1}
                  unit=" px"
                  accent="translation"
                  onChange={(v) => {
                    setAutoPlaying(false);
                    setEstShiftV(v);
                  }}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-3">
              <div className="text-xs font-bold text-[#c2410c] uppercase">Calibration Objective (Slide 21)</div>
              <MathTex
                tex="\min_{\textcolor{#b45309}{K},\,\{\textcolor{#1d4ed8}{R_i},\textcolor{#c2410c}{t_i}\},\,k_1}\ \sum_{i,j} \left[(u_{ij}-\hat{u}_{ij})^2 + (v_{ij}-\hat{v}_{ij})^2\right]"
                display
              />
              <div className="text-xs text-stone-700 space-y-2 pt-2 border-t border-[#e4dccb] leading-relaxed">
                <p>
                  <Sparkles className="w-3.5 h-3.5 text-[#b45309] inline mr-1" />
                  <strong>Notice what moves:</strong> the measured corners (●) stay completely fixed in the photo while
                  the predicted circles (○) glide toward them as LM updates <MathTex tex="K, R, t, k_1" />.
                </p>
                <p>
                  <strong>Why isn&apos;t the final error 0.00 px?</strong> Sub-pixel corner detection noise (~0.1–0.5 px),
                  slight target flatness error, and unmodelled higher-order lens distortion always remain.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: LEVENBERG-MARQUARDT THEORY + ANIMATED LOOP + DAMPING + EXAM CHECKLIST
         ===================================================================== */}
      {activeTab === 'lm_theory' && (
        <div className="space-y-6">
          {/* Top Row: Knowns/Initial/Refined/Output Table + Why Refine After DLT */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-7 paper-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-bold text-stone-900">
                Levenberg–Marquardt in Camera Calibration: Knowns, Initial Estimates &amp; Outputs
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#e2d9c5] text-left text-stone-500">
                      <th className="py-2 pr-3 font-bold w-40">Stage</th>
                      <th className="py-2 font-bold">What it contains</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eee7d8] text-stone-700">
                    <tr>
                      <td className="py-2.5 pr-3 font-bold text-[#15803d] align-top">Fixed measurements</td>
                      <td className="py-2.5 leading-relaxed">
                        Known 3D target points <MathTex tex="\textcolor{#15803d}{P_j}" /> and their measured pixels{' '}
                        <MathTex tex="\textcolor{#7e22ce}{p_{ij} = (u_{ij}, v_{ij})}" /> in photo <MathTex tex="i" />.
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-bold text-[#b45309] align-top">Initial estimates</td>
                      <td className="py-2.5 leading-relaxed">
                        Intrinsics <MathTex tex="\textcolor{#b45309}{K}" /> and pose estimates{' '}
                        <MathTex tex="(\textcolor{#1d4ed8}{R_i}, \textcolor{#c2410c}{t_i})" /> from full 3D DLT
                        (Tsai) or Zhang&apos;s homographies. Distortion coefficients can start at <strong>zero</strong>{' '}
                        (<MathTex tex="k_1 = 0" />).
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-bold text-[#c2410c] align-top">Variables that can move</td>
                      <td className="py-2.5 leading-relaxed space-y-1">
                        <div>
                          • <strong>In Calibration:</strong> one shared <MathTex tex="\textcolor{#b45309}{K}" />, one{' '}
                          <MathTex tex="(\textcolor{#1d4ed8}{R_i}, \textcolor{#c2410c}{t_i})" /> per photo, and shared
                          distortion (<MathTex tex="k_1" />).
                        </div>
                        <div>
                          • <strong>In Pose-Only Refinement (Localization):</strong> <MathTex tex="\textcolor{#b45309}{K}" />{' '}
                          (and distortion) stay <strong>fixed</strong> — only the new camera pose{' '}
                          <MathTex tex="(\textcolor{#1d4ed8}{R}, \textcolor{#c2410c}{t})" /> moves!
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-bold text-[#1d4ed8] align-top">Output</td>
                      <td className="py-2.5 leading-relaxed">
                        Updated estimates of all refined parameters. Each{' '}
                        <MathTex tex="(\textcolor{#1d4ed8}{R_i}, \textcolor{#c2410c}{t_i})" /> still transforms target
                        coordinates into the camera frame for photo <MathTex tex="i" />.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="xl:col-span-5 paper-card rounded-2xl p-5 space-y-3.5">
              <h3 className="text-base font-bold text-stone-900">Why Refine After DLT?</h3>
              <div className="space-y-2.5 text-xs text-stone-700 leading-relaxed">
                <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-3">
                  <strong className="text-stone-900">1. Algebraic error vs. pixel error:</strong> DLT solves a linear
                  system built from correspondences; its residual is measured in the algebraic equations stacked into{' '}
                  <MathTex tex="Q" />, not in real image pixels.
                </div>
                <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-3">
                  <strong className="text-stone-900">2. Projection is nonlinear:</strong> Perspective division (
                  <MathTex tex="X_C/Z_C" />), 3D rotation constraints, and radial lens distortion (<MathTex tex="k_1" />)
                  make predicted pixels depend nonlinearly on the parameters.
                </div>
                <div className="rounded-xl bg-[#fff7ed] border border-[#fdba74] p-3">
                  <strong className="text-[#9a3412]">3. Starting estimate matters:</strong> LM is a{' '}
                  <strong>local optimizer</strong>. DLT or Zhang provides a strong starting guess, and the final result
                  depends on that starting point and the quality of the observations.
                </div>
              </div>
            </div>
          </div>

          {/* Middle Row: Animated 1-Iteration LM Loop + Interactive Damping Contour Visualizer */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Left: Animated 4-Step LM Iteration Loop */}
            <div className="xl:col-span-6 paper-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-stone-900">What Does LM Do in One Iteration?</h3>
                  <p className="text-xs text-stone-600">Step through the 4-stage loop or animate it automatically.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setLmCyclePlaying((p) => !p)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    lmCyclePlaying ? 'bg-[#b45309] text-white' : 'bg-[#1d4ed8] hover:bg-[#1e40af] text-white'
                  }`}
                >
                  {lmCyclePlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                  {lmCyclePlaying ? 'Pause Loop' : 'Animate 1 LM Iteration'}
                </button>
              </div>

              <div className="space-y-2.5">
                {LM_STEPS.map((item) => {
                  const active = lmCycleStep === item.step;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => {
                        setLmCyclePlaying(false);
                        setLmCycleStep(item.step as 1 | 2 | 3 | 4 | 5);
                      }}
                      className={`w-full text-left rounded-xl border p-3.5 transition cursor-pointer ${
                        active ? 'shadow-sm ring-2' : 'bg-[#faf6ec] border-[#e4dccb] opacity-80 hover:opacity-100'
                      }`}
                      style={
                        active
                          ? { backgroundColor: item.bg, borderColor: item.border, boxShadow: `0 0 0 2px ${item.color}22` }
                          : undefined
                      }
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-stone-900">
                          <span
                            className="inline-flex items-center justify-center w-5 h-5 rounded-full text-white text-[11px] font-bold mr-2"
                            style={{ backgroundColor: item.color }}
                          >
                            {item.step}
                          </span>
                          {item.title}
                        </span>
                        <span className="text-[11px] font-mono font-semibold" style={{ color: item.color }}>
                          {item.short}
                        </span>
                      </div>
                      <p className="text-xs text-stone-700 mt-1.5 leading-relaxed pl-7">{item.detail}</p>
                    </button>
                  );
                })}
              </div>

              {/* Interactive Step 5 Decision Simulator (Accepted vs Rejected Trial) */}
              <div className="rounded-xl paper-inset p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-stone-800">Step 5 Recompute Cost (Try Accepted vs Rejected Trial):</span>
                  <div className="inline-flex p-0.5 rounded-lg bg-[#eae2d0] border border-[#dcd2bc]">
                    <button
                      type="button"
                      onClick={() => {
                        setTrialOutcome('improved');
                        setLmCycleStep(5);
                        setDampingLog(0.18);
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        trialOutcome === 'improved' ? 'bg-[#dcfce7] text-[#15803d]' : 'text-stone-600'
                      }`}
                    >
                      Accepted (420 → 185 px² ✓)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTrialOutcome('worsened');
                        setLmCycleStep(5);
                        setDampingLog(0.86);
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        trialOutcome === 'worsened' ? 'bg-[#fff1f2] text-[#be123c]' : 'text-stone-600'
                      }`}
                    >
                      Rejected (420 → 510 px² ✗)
                    </button>
                  </div>
                </div>
                {trialOutcome === 'improved' ? (
                  <div className="text-xs text-[#15803d] flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>Accept update &amp; decrease damping (μ ↓):</strong> The local linear model was accurate,
                      so LM moves closer to fast <strong>Gauss–Newton</strong> on the next step.
                    </span>
                  </div>
                ) : (
                  <div className="text-xs text-[#be123c] flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>Reject update &amp; increase damping (μ ↑):</strong> The Gauss–Newton jump overshot the
                      valley, so LM switches toward a smaller, safer <strong>gradient-descent</strong> step.
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Interactive Damping μ Visualizer */}
            <div className="xl:col-span-6 paper-card rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  The Key Idea: Damping (<MathTex tex="\mu" />) Blends Gauss–Newton &amp; Gradient Descent
                </h3>
                <p className="text-xs text-stone-600 mt-0.5">
                  Drag the damping slider below to watch the LM parameter step morph smoothly from a direct Gauss–Newton
                  leap into a cautious gradient-descent step.
                </p>
              </div>

              <svg
                viewBox="0 0 400 220"
                style={{ backgroundColor: '#fdfbf5' }}
                className="w-full h-auto rounded-xl border border-[#e4dccb]"
              >
                <defs>
                  <pattern id="lm-dot-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                    <circle cx="10" cy="10" r="1" fill="#ded6c6" />
                  </pattern>
                  <marker id="lm-arrow-gn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#1d4ed8" />
                  </marker>
                  <marker id="lm-arrow-gd" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#15803d" />
                  </marker>
                  <marker id="lm-arrow-act" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#c2410c" />
                  </marker>
                </defs>
                <rect x={0} y={0} width={400} height={220} fill="#fdfbf5" />
                <rect x={0} y={0} width={400} height={220} fill="url(#lm-dot-grid)" />

                {/* Cost contours around optimum */}
                <g transform={`translate(${dampingGeom.optX}, ${dampingGeom.optY}) rotate(-24)`}>
                  <ellipse rx={185} ry={66} fill="none" stroke="#e4dccb" strokeWidth={1.4} />
                  <ellipse rx={135} ry={47} fill="none" stroke="#dfd5c0" strokeWidth={1.4} />
                  <ellipse rx={88} ry={30} fill="none" stroke="#d5c8ad" strokeWidth={1.5} />
                  <ellipse rx={44} ry={15} fill="rgba(21, 128, 61, 0.08)" stroke="#86efac" strokeWidth={1.5} />
                </g>

                {/* Optimum star/dot */}
                <circle cx={dampingGeom.optX} cy={dampingGeom.optY} r={5} fill="#15803d" stroke="#fffefb" strokeWidth={1.5} />
                <text x={dampingGeom.optX + 8} y={dampingGeom.optY - 8} fill="#15803d" fontSize={10.5} fontWeight={700}>
                  Min Σ e²
                </text>

                {/* Reference Gauss-Newton vector (dashed blue) */}
                <line
                  x1={dampingGeom.startX}
                  y1={dampingGeom.startY}
                  x2={dampingGeom.gnX}
                  y2={dampingGeom.gnY}
                  stroke="#1d4ed8"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                  opacity={0.75}
                  markerEnd="url(#lm-arrow-gn)"
                />
                <text x={215} y={138} fill="#1d4ed8" fontSize={10} fontWeight={700}>
                  Gauss–Newton (small μ)
                </text>

                {/* Reference Gradient Descent vector (dashed green) */}
                <line
                  x1={dampingGeom.startX}
                  y1={dampingGeom.startY}
                  x2={dampingGeom.gdX}
                  y2={dampingGeom.gdY}
                  stroke="#15803d"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                  opacity={0.75}
                  markerEnd="url(#lm-arrow-gd)"
                />
                <text x={22} y={106} fill="#15803d" fontSize={10} fontWeight={700}>
                  Gradient Descent (large μ)
                </text>

                {/* Active LM Step (solid bold orange) */}
                <line
                  x1={dampingGeom.startX}
                  y1={dampingGeom.startY}
                  x2={dampingGeom.endX}
                  y2={dampingGeom.endY}
                  stroke={NOTE_COLORS.translation}
                  strokeWidth={3.4}
                  markerEnd="url(#lm-arrow-act)"
                />

                {/* Current estimate θ */}
                <circle cx={dampingGeom.startX} cy={dampingGeom.startY} r={6} fill="#7e22ce" stroke="#fffefb" strokeWidth={2} />
                <text x={dampingGeom.startX - 38} y={dampingGeom.startY + 20} fill="#7e22ce" fontSize={10.5} fontWeight={700}>
                  Current θ
                </text>

                {/* Label for active LM step */}
                <rect x={14} y={12} width={224} height={24} rx={7} fill="#ffedd5" stroke="#fdba74" />
                <text x={24} y={28} fill="#9a3412" fontSize={10.5} fontWeight={700}>
                  {dampingLog < 0.33
                    ? 'LM Step ≈ Gauss–Newton (fast jump)'
                    : dampingLog > 0.67
                      ? 'LM Step ≈ Gradient Descent (cautious)'
                      : 'LM Step = Balanced blend of both'}
                </text>
              </svg>

              <SliderControl
                label={<>Damping Parameter <MathTex tex="\mu" /> (0 = Gauss–Newton &nbsp;↔&nbsp; 1 = Gradient Descent)</>}
                value={dampingLog}
                min={0}
                max={1}
                step={0.02}
                decimals={2}
                accent="translation"
                onChange={setDampingLog}
                quickButtons={[
                  { label: 'Small μ (Gauss–Newton)', value: 0.08 },
                  { label: 'Balanced μ', value: 0.45 },
                  { label: 'Large μ (Gradient Descent)', value: 0.92 },
                ]}
              />

              <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-3 text-xs text-stone-700 flex items-start gap-2">
                <Info className="w-4 h-4 text-[#1d4ed8] shrink-0 mt-0.5" />
                <span>
                  On the exam, focus on the intuition: <strong>small damping</strong> behaves like Gauss–Newton (fast
                  near the solution); <strong>large damping</strong> behaves like a small gradient-descent step (safe
                  when far from the solution or when a trial step worsens the cost).
                </span>
              </div>
            </div>
          </div>

          {/* Bottom: Exam Checklist (2024 Calibration Question Focus) */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-[#15803d]" />
                Exam Checklist — Reprojection Error &amp; LM (2024 Calibration Question Ready)
              </h3>
              <span className="text-xs font-mono font-bold text-[#15803d] bg-[#dcfce7] border border-[#86efac] px-2.5 py-0.5 rounded-full">
                {Object.values(checkedExam).filter(Boolean).length} / {EXAM_CHECKLIST_ITEMS.length} checked
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {EXAM_CHECKLIST_ITEMS.map((item) => {
                const done = !!checkedExam[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCheckedExam((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                    className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
                      done
                        ? 'bg-[#eef8f0] border-[#86efac]'
                        : 'bg-[#faf6ec] border-[#e4dccb] hover:bg-[#fffefb]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 mt-0.5 ${done ? 'text-[#15803d]' : 'text-stone-400'}`}
                      />
                      <div className="space-y-1">
                        <div className={`text-xs font-bold ${done ? 'text-[#15803d]' : 'text-stone-900'}`}>
                          {item.title}
                        </div>
                        <p className="text-xs text-stone-700 leading-relaxed">{item.detail}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
