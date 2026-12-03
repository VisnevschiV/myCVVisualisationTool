import { useMemo, useState } from 'react';
import { GraduationCap, CheckCircle2, Eye, EyeOff, RefreshCw, Sparkles } from 'lucide-react';
import { MathTex } from '../components/MathTex';
import { SliderControl } from '../components/SliderControl';
import { ExpandableDerivation } from '../components/NotebookPrimitives';
import { Mat3, Vec3, mat3ToLatex, mat3Vec, vec3ToLatex, vecScale } from '../utils/math3d';

interface DrillScenario {
  title: string;
  description: string;
  R_CW: Mat3;
  t_WC_in_W: Vec3;
  colHints: [string, string, string];
}

const DRILLS: DrillScenario[] = [
  {
    title: 'Drone Camera Facing +X_W (Classic VAMR Frame)',
    description:
      'World {W} has X_W forward, Y_W left, Z_W up. Camera {C} sits at _W t_WC = [2, 0, 3]ᵀ looking straight along +X_W (so Z_C = +X_W, X_C = -Y_W, Y_C = -Z_W).',
    R_CW: [
      [0, -1, 0],
      [0, 0, -1],
      [1, 0, 0],
    ],
    t_WC_in_W: [2, 0, 3],
    colHints: [
      'Col 1 (_C x̂_W): X_W points along +Z_C → [0, 0, 1]ᵀ',
      'Col 2 (_C ŷ_W): Y_W points along -X_C → [-1, 0, 0]ᵀ',
      'Col 3 (_C ẑ_W): Z_W points along -Y_C → [0, -1, 0]ᵀ',
    ],
  },
  {
    title: 'Overhead Downward Camera (Checkerboard Lab 1)',
    description:
      'World {W} sits on the floor with Z_W pointing UP. Camera {C} hovers at _W t_WC = [1, 2, 4]ᵀ looking straight DOWN (Z_C = -Z_W), with X_C = +X_W and Y_C = -Y_W.',
    R_CW: [
      [1, 0, 0],
      [0, -1, 0],
      [0, 0, -1],
    ],
    t_WC_in_W: [1, 2, 4],
    colHints: [
      'Col 1 (_C x̂_W): X_W aligns with +X_C → [1, 0, 0]ᵀ',
      'Col 2 (_C ŷ_W): Y_W aligns with -Y_C → [0, -1, 0]ᵀ',
      'Col 3 (_C ẑ_W): Z_W aligns with -Z_C → [0, 0, -1]ᵀ',
    ],
  },
  {
    title: 'Side-Mounted Car Camera Looking Along +Y_W',
    description:
      'World {W} has Z_W up. Camera {C} sits at _W t_WC = [0, -3, 1]ᵀ looking along +Y_W (Z_C = +Y_W), with X_C pointing along +X_W and Y_C pointing DOWN (-Z_W).',
    R_CW: [
      [1, 0, 0],
      [0, 0, -1],
      [0, 1, 0],
    ],
    t_WC_in_W: [0, -3, 1],
    colHints: [
      'Col 1 (_C x̂_W): X_W aligns with +X_C → [1, 0, 0]ᵀ',
      'Col 2 (_C ŷ_W): Y_W aligns with +Z_C → [0, 0, 1]ᵀ',
      'Col 3 (_C ẑ_W): Z_W aligns with -Y_C → [0, -1, 0]ᵀ',
    ],
  },
  {
    title: 'Camera Rotated +90° Around Z_W',
    description:
      'Camera {C} shares the same Z axis (Z_C = Z_W) and is rotated +90° CCW around Z relative to {W} (so X_C = +Y_W, Y_C = -X_W). Camera center is at _W t_WC = [4, 2, 0]ᵀ.',
    R_CW: [
      [0, 1, 0],
      [-1, 0, 0],
      [0, 0, 1],
    ],
    t_WC_in_W: [4, 2, 0],
    colHints: [
      'Col 1 (_C x̂_W): X_W points along -Y_C → [0, -1, 0]ᵀ',
      'Col 2 (_C ŷ_W): Y_W points along +X_C → [1, 0, 0]ᵀ',
      'Col 3 (_C ẑ_W): Z_W points along +Z_C → [0, 0, 1]ᵀ',
    ],
  },
];

interface CheckQuestion {
  id: number;
  question: string;
  answer: string;
  formula?: string;
}

const SLIDE80_QUESTIONS: CheckQuestion[] = [
  {
    id: 1,
    question: 'Explain what a blur circle is and how to make it smaller.',
    answer:
      'When an object point is not on the plane of sharp focus, the cone of rays passing through the lens aperture intersects the sensor as a disk of radius R = Lδ/(2e). Shrinking aperture L or defocus offset δ reduces R; the image looks sharp if 2R < 1 pixel.',
    formula: 'R = \\frac{L\\delta}{2e}',
  },
  {
    id: 2,
    question: 'Derive the thin lens equation and perform the pinhole approximation.',
    answer:
      'Using central undeviated ray triangles (B/A = e/Z) and focal-point triangles (B/A = (e−f)/f = e/f − 1), equate them and divide by e to get 1/f = 1/Z + 1/e. When Z ≫ f, 1/Z ≈ 0 so e ≈ f, yielding pinhole perspective projection x = −f(X/Z).',
    formula: '\\frac{1}{f} = \\frac{1}{Z} + \\frac{1}{e} \\xrightarrow{Z \\gg f} e \\approx f \\implies x = -f\\frac{X}{Z}',
  },
  {
    id: 3,
    question: 'Explain how to build an Ames room and why it fools both humans and learned depth estimators.',
    answer:
      'Build a trapezoidal room where one back corner is much farther from a fixed peephole than the other, while slanting the floor, ceiling, and distorted checkerboard tiles so the projection onto the peephole matches a normal rectangular room. Since image height scales as 1/Z, identical-height people at different depths appear dramatically different in size.',
  },
  {
    id: 4,
    question: 'Derive the relation between Field of View (θ) and focal length (f).',
    answer:
      'From the right triangle formed by the optical center, optical axis of length f, and half sensor width W/2: tan(θ/2) = (W/2)/f = W/(2f), so f = (W/2)[tan(θ/2)]⁻¹. Smaller f means wider FOV.',
    formula: '\\tan\\frac{\\theta}{2} = \\frac{W}{2f} \\implies f = \\frac{W}{2}\\left[\\tan\\frac{\\theta}{2}\\right]^{-1}',
  },
  {
    id: 5,
    question: 'Prove the perspective projection equation, including world-to-camera transform and radial distortion.',
    answer:
      '1) Transform world to camera: P_C = R_CW P_W + _C t_CW = [R|T] [P_W; 1]. 2) Project to image plane: x = f X_c/Z_c, y = f Y_c/Z_c. 3) Discretize to pixels: u = u₀ + α_u X_c/Z_c, v = v₀ + α_v Y_c/Z_c. In homogeneous form: λ[u, v, 1]ᵀ = K[R|T][X_w, Y_w, Z_w, 1]ᵀ. 4) Apply radial distortion: [u_d, v_d]ᵀ = (1 + k₁r²)[u−u₀, v−v₀]ᵀ + [u₀, v₀]ᵀ.',
    formula: '\\lambda\\begin{bmatrix}u\\\\v\\\\1\\end{bmatrix} = K[R\\mid T]\\begin{bmatrix}X_w\\\\Y_w\\\\Z_w\\\\1\\end{bmatrix}, \\quad \\begin{bmatrix}u_d\\\\v_d\\end{bmatrix} = (1+k_1 r^2)\\begin{bmatrix}u-u_0\\\\v-v_0\\end{bmatrix} + \\begin{bmatrix}u_0\\\\v_0\\end{bmatrix}',
  },
  {
    id: 6,
    question: 'Explain normalized image coordinates and their geometric meaning.',
    answer:
      'Pre-multiplying pixel coordinates by K⁻¹ gives [ū, v̄, 1]ᵀ = K⁻¹[u, v, 1]ᵀ = [(u−u₀)/α, (v−v₀)/α, 1]ᵀ. Geometrically, this projects points onto a dimensionless virtual image plane at unit focal length (Z_c = 1) with origin at the principal point Ō=(0,0).',
    formula: '\\begin{bmatrix}\\bar{u}\\\\\\bar{v}\\\\1\\end{bmatrix} = K^{-1}\\begin{bmatrix}u\\\\v\\\\1\\end{bmatrix}',
  },
  {
    id: 7,
    question: 'Define vanishing points & lines and prove that parallel 3D lines intersect at a vanishing point.',
    answer:
      'Parallel lines with direction (l, m, n) through (X₀, Y₀, Z₀) project to u = u₀ + α(X₀+sl)/(Z₀+sn). Taking s → ∞ eliminates (X₀, Y₀, Z₀), leaving u_∞ = u₀ + α(l/n) and v_∞ = v₀ + α(m/n), depending ONLY on direction! Parallel planes intersect at a vanishing line.',
    formula: '\\lambda\\begin{bmatrix}u_\\infty\\\\v_\\infty\\\\1\\end{bmatrix} = K\\begin{bmatrix}l\\\\m\\\\n\\end{bmatrix}',
  },
  {
    id: 8,
    question: 'How is camera projection used in Virtual Production LED Volumes (The Mandalorian)?',
    answer:
      'The real camera’s 6-DoF pose [R|T] is tracked in real time (via motion capture or V-SLAM) and fed into Unreal Engine, which renders the virtual 3D scene onto surrounding LED walls using the exact perspective projection for that camera viewpoint, producing true motion parallax and realistic ambient lighting.',
  },
  {
    id: 9,
    question: 'Explain why your nose looks bigger in a selfie (2022 Exam) and how the Dolly Zoom works in Jaws.',
    answer:
      'Because the nose is closer by ΔZ (Z_N = Z − ΔZ), the relative magnification factor is (f/Z_N)/(f/Z) = Z/(Z − ΔZ). Focal length f cancels out! Only increasing distance Z reduces distortion. The Dolly Zoom moves the camera farther (or closer) while zooming f proportionally so the foreground stays constant size while background perspective warps.',
    formula: '\\frac{x_N/X_N}{x_E/X_E} = \\frac{Z}{Z - \\Delta Z}',
  },
];

export function ExamPractice() {
  const [drillIdx, setDrillIdx] = useState(0);
  const [showDrillSolution, setShowDrillSolution] = useState(false);

  const [revealedIds, setRevealedIds] = useState<Record<number, boolean>>({});
  const [masteredIds, setMasteredIds] = useState<Record<number, boolean>>({});

  // Homework drills state: Homogeneous A & C, Vanishing +-45 deg, Weak Perspective
  const [homChoice, setHomChoice] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const [vpAngleSign, setVpAngleSign] = useState<'plus' | 'minus' | 'both'>('both');
  const [weakSceneZ0, setWeakSceneZ0] = useState(10.0);
  const [weakDeltaZ, setWeakDeltaZ] = useState(1.0);

  const drill = DRILLS[drillIdx];
  const drillTcw = useMemo(
    () => mat3Vec(drill.R_CW, vecScale(drill.t_WC_in_W, -1)),
    [drill],
  );

  const masteredCount = Object.values(masteredIds).filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-[#86efac] paper-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-[#86efac] text-[#15803d] text-xs font-semibold">
              <GraduationCap className="w-3.5 h-3.5" />
              Active Recall &amp; Slide 80 Understanding Check
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              Exam Practice — <MathTex tex="R_{CW}" /> / <MathTex tex="{}_C t_{CW}" /> Drills &amp; Self-Check
            </h2>
          </div>
          <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] px-4 py-3 text-right">
            <div className="text-[11px] text-stone-500 uppercase font-semibold">Understanding Progress</div>
            <div className="text-xl font-bold font-mono text-[#15803d]">
              {masteredCount} / {SLIDE80_QUESTIONS.length} Mastered
            </div>
          </div>
        </div>
      </div>

      {/* PART 1: Interactive R_CW & _C t_CW Exam Drill */}
      <div className="rounded-2xl border border-[#93c5fd] paper-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#1d4ed8] uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#b45309]" />
              Practice Drill {drillIdx + 1} of {DRILLS.length} — Work it out on paper first!
            </div>
            <h3 className="text-lg font-bold text-stone-900 mt-0.5">{drill.title}</h3>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setDrillIdx((i) => (i + 1) % DRILLS.length);
                setShowDrillSolution(false);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#f2ece0] hover:bg-[#e5dcc9] border border-[#d6ccb6] text-xs font-semibold text-stone-800 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Next Scenario
            </button>
            <button
              type="button"
              onClick={() => setShowDrillSolution((v) => !v)}
              className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-xs font-semibold text-[#1d4ed8] flex items-center gap-1.5 cursor-pointer"
            >
              {showDrillSolution ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showDrillSolution ? 'Hide Solution' : 'Reveal R_CW & _C t_CW Solution'}
            </button>
          </div>
        </div>

        <p className="text-sm text-stone-800 bg-[#f8f4ea] border border-[#e4dccb] rounded-xl p-4 leading-relaxed">
          <strong>Problem:</strong> {drill.description}
          <br />
          <span className="text-[#1d4ed8] font-medium">
            Find <MathTex tex="R_{CW}" /> and <MathTex tex="{}_C t_{CW}" /> using the Column Trick and{' '}
            <MathTex tex="{}_C t_{CW} = -R_{CW}\,{}_W t_{WC}" />.
          </span>
        </p>

        {showDrillSolution && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
            <div className="rounded-xl bg-[#f8f4ea] border border-[#86efac] p-4 space-y-2">
              <div className="text-xs font-bold text-[#15803d] uppercase">Step 1: Find R_CW via Columns</div>
              <ul className="text-xs text-stone-700 space-y-1 font-mono">
                {drill.colHints.map((h, i) => (
                  <li key={i}>• {h}</li>
                ))}
              </ul>
              <MathTex tex={`R_{CW} = ${mat3ToLatex(drill.R_CW, 0)}`} display />
            </div>
            <div className="rounded-xl bg-[#f8f4ea] border border-[#fcd34d] p-4 space-y-2">
              <div className="text-xs font-bold text-[#b45309] uppercase">Step 2: Compute _C t_CW = −R_CW · _W t_WC</div>
              <MathTex
                tex={`{}_C t_{CW} = -${mat3ToLatex(drill.R_CW, 0)}${vec3ToLatex(drill.t_WC_in_W, 0)} = ${vec3ToLatex(
                  drillTcw,
                  0,
                )}`}
                display
              />
              <p className="text-xs text-stone-500">
                Verify: Plug in camera center <MathTex tex="{}_W P = {}_W t_{WC}" /> →{' '}
                <MathTex tex="R_{CW}\,{}_W t_{WC} + {}_C t_{CW} = \mathbf{0}" />!
              </p>
            </div>
          </div>
        )}
      </div>

      {/* PART 1.5: Homework Drills — Homogeneous [6,3,2]ᵀ (A & C), Vanishing ±45° XZ, Weak Perspective */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Drill A: Homogeneous Coordinates [6, 3, 2]^T */}
        <div className="paper-card rounded-2xl p-5 space-y-3">
          <div className="text-xs font-bold text-[#7e22ce] uppercase">HW Drill: Homogeneous Scale ([6, 3, 2]ᵀ)</div>
          <p className="text-xs text-stone-700 leading-relaxed">
            Which homogeneous vectors represent the <strong>same 2D point</strong> as{' '}
            <MathTex tex="[6, 3, 2]^T \mapsto (3,\; 1.5)" />? Click to test each:
          </p>
          <div className="grid grid-cols-2 gap-1.5 font-mono text-xs">
            {[
              { id: 'A' as const, vec: '[6, 3, 2]ᵀ', ok: true, note: 'λ=1 → (3, 1.5) ✓' },
              { id: 'B' as const, vec: '[6, 3, 1]ᵀ', ok: false, note: '÷1 → (6, 3) ≠ (3, 1.5) ✗' },
              { id: 'C' as const, vec: '[12, 6, 4]ᵀ', ok: true, note: 'λ=2 → (3, 1.5) ✓' },
              { id: 'D' as const, vec: '[3, 3, 2]ᵀ', ok: false, note: '÷2 → (1.5, 1.5) ✗' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setHomChoice(opt.id)}
                className={`p-2 rounded-lg border text-left cursor-pointer ${
                  homChoice === opt.id
                    ? opt.ok
                      ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d] font-bold'
                      : 'bg-[#ffe4e6] border-[#be123c] text-[#be123c] font-bold'
                    : 'bg-[#f8f4ea] border-[#e4dccb] text-stone-800'
                }`}
              >
                <div><strong>{opt.id}:</strong> {opt.vec}</div>
                {homChoice === opt.id && <div className="text-[10px] mt-0.5">{opt.note}</div>}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-stone-600 leading-relaxed">
            <strong>Both A and C</strong> represent <MathTex tex="[6,3,2]^T" /> up to scale (<MathTex tex="\lambda=1" /> and <MathTex tex="\lambda=2" />):
            dividing by the 3rd entry gives <MathTex tex="(6/2, 3/2) = (12/4, 6/4) = (3, 1.5)" />!
          </p>
        </div>

        {/* Drill B: Vanishing Point ±45° in XZ Plane */}
        <div className="paper-card rounded-2xl p-5 space-y-3">
          <div className="text-xs font-bold text-[#b45309] uppercase">HW Drill: ±45° Vanishing Points (XZ Plane)</div>
          <p className="text-xs text-stone-700 leading-relaxed">
            In the horizontal <MathTex tex="XZ" /> plane (<MathTex tex="m=0" />), both <MathTex tex="+45^\circ" /> and{' '}
            <MathTex tex="-45^\circ" /> directions (<MathTex tex="l/n = \pm 1" />) land on the horizon (<MathTex tex="v_\infty = c_y" />):
          </p>
          <div className="flex gap-1">
            {(['plus', 'minus', 'both'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setVpAngleSign(mode)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                  vpAngleSign === mode ? 'bg-[#fef3c7] border-[#b45309] text-[#92400e]' : 'bg-[#f8f4ea] border-[#e4dccb] text-stone-600'
                }`}
              >
                {mode === 'plus' ? '+45°' : mode === 'minus' ? '−45°' : 'Both ±45°'}
              </button>
            ))}
          </div>
          <div className="rounded-xl paper-inset p-2.5 text-xs space-y-1">
            {(vpAngleSign === 'plus' || vpAngleSign === 'both') && (
              <div>
                <strong className="text-[#15803d]">+45°</strong> <MathTex tex="d=(1,0,1)^T \implies u_\infty = c_x + f_x = 640,\; v_\infty = 240" />
              </div>
            )}
            {(vpAngleSign === 'minus' || vpAngleSign === 'both') && (
              <div>
                <strong className="text-[#1d4ed8]">−45°</strong> <MathTex tex="d=(-1,0,1)^T \implies u_\infty = c_x - f_x = 0,\; v_\infty = 240" />
              </div>
            )}
          </div>
          <p className="text-[11px] text-stone-600">
            For the <MathTex tex="640\times480" /> FOV camera (<MathTex tex="f_x=c_x=320" />), <MathTex tex="\pm 45^\circ" /> hits the exact right/left edges!
          </p>
        </div>

        {/* Drill C: Weak-Perspective Depth Slider */}
        <div className="paper-card rounded-2xl p-5 space-y-3">
          <div className="text-xs font-bold text-[#1d4ed8] uppercase">HW Drill: Weak-Perspective Approximation</div>
          <p className="text-xs text-stone-700 leading-relaxed">
            When object depth variation <MathTex tex="\Delta Z \ll Z_0" />, replacing <MathTex tex="Z_0+\Delta Z" /> with constant{' '}
            <MathTex tex="Z_0" /> approximates perspective as scaled orthographic:
          </p>
          <SliderControl label={<>Mean Depth <MathTex tex="Z_0" /></>} value={weakSceneZ0} min={2} max={25} step={1} unit=" m" accent="camera" onChange={setWeakSceneZ0} />
          <SliderControl label={<>Depth Relief <MathTex tex="\Delta Z" /></>} value={weakDeltaZ} min={0.2} max={3} step={0.2} decimals={1} unit=" m" accent="world" onChange={setWeakDeltaZ} />
          <div className="rounded-xl paper-inset p-2.5 font-mono text-[11px] space-y-0.5">
            <div>Ratio ΔZ / Z₀ = <strong>{((weakDeltaZ / weakSceneZ0) * 100).toFixed(1)}%</strong></div>
            <div className={weakDeltaZ / weakSceneZ0 <= 0.1 ? 'text-[#15803d] font-bold' : 'text-[#b45309] font-bold'}>
              {weakDeltaZ / weakSceneZ0 <= 0.1 ? '✓ Valid weak-perspective (error ≤ 10%)' : '⚠ Strong perspective foreshortening!'}
            </div>
          </div>
        </div>
      </div>

      <ExpandableDerivation title="Expand: Pure Rotation-Only Camera Transform Derivation (p_B ~ K_B R_BA K_A⁻¹ p_A)">
        <p>
          For a camera rotating about its optical center (<MathTex tex="t_{BA} = 0" />), back-projecting{' '}
          <MathTex tex="p_A" /> at depth <MathTex tex="Z_A" /> yields <MathTex tex="P_B = R_{BA}(Z_A K_A^{-1} p_A)" />.
          Projecting into Camera B gives <MathTex tex="\lambda_B p_B = Z_A (K_B R_{BA} K_A^{-1}) p_A" />, so the scalar depth{' '}
          <MathTex tex="Z_A" /> cancels out completely in homogeneous coordinates!
        </p>
      </ExpandableDerivation>

      {/* PART 2: Slide 80 Understanding Check Cards ("I can..." framing) */}
      <div className="space-y-3">
        <h3 className="text-base font-bold text-stone-900">Slide 80 — “I can…” Exam Self-Check Cards</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SLIDE80_QUESTIONS.map((q) => {
            const revealed = !!revealedIds[q.id];
            const mastered = !!masteredIds[q.id];
            return (
              <div
                key={q.id}
                className={`rounded-2xl border p-4 space-y-3 transition ${
                  mastered
                    ? 'border-[#86efac] bg-[#eef8f0]'
                    : 'border-[#e4dccb] paper-card'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-mono text-stone-500">I can… #{q.id}</span>
                  <button
                    type="button"
                    onClick={() => setMasteredIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
                      mastered
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-[#15803d]'
                        : 'bg-[#f2ece0] border-[#d6ccb6] text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {mastered ? 'I can do this ✓' : 'Mark “I can…”'}
                  </button>
                </div>

                <h4 className="text-sm font-bold text-stone-900 leading-snug">{q.question}</h4>

                {revealed ? (
                  <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-3 space-y-2">
                    <p className="text-xs text-stone-800 leading-relaxed">{q.answer}</p>
                    {q.formula && <MathTex tex={q.formula} display />}
                    <button
                      type="button"
                      onClick={() => setRevealedIds((prev) => ({ ...prev, [q.id]: false }))}
                      className="text-[11px] text-stone-500 hover:text-stone-800 cursor-pointer"
                    >
                      Hide Answer
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRevealedIds((prev) => ({ ...prev, [q.id]: true }))}
                    className="w-full py-2 rounded-xl bg-[#f8f4ea] hover:bg-[#f2ece0] border border-[#e4dccb] text-xs font-semibold text-[#1d4ed8] transition cursor-pointer"
                  >
                    Reveal Exam-Ready Answer
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
