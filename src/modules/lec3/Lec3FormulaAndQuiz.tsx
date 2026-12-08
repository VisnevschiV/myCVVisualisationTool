import { useState } from 'react';
import { BookOpen, GraduationCap, CheckCircle2, ArrowUpRight, Star } from 'lucide-react';
import { MathTex } from '../../components/MathTex';

export type Lec3ModuleId = 'l3_dlt' | 'l3_reproj' | 'l3_pnp' | 'l3_omni' | 'l3_summary';

interface L3Formula {
  title: string;
  slides: string;
  examHot?: boolean;
  tex: string;
  note: string;
  target: Lec3ModuleId;
}

const L3_FORMULAS: L3Formula[] = [
  {
    title: 'Tsai 3D DLT Linear System (Q · M = 0)',
    slides: 'Slides 8–14',
    examHot: true,
    tex: '\\begin{pmatrix} P_i^T & \\mathbf{0}^T & -u_i P_i^T \\\\ \\mathbf{0}^T & P_i^T & -v_i P_i^T \\end{pmatrix} \\begin{pmatrix} m_1 \\\\ m_2 \\\\ m_3 \\end{pmatrix} = \\mathbf{0}, \\quad Q_{(2n\\times 12)} M = 0',
    note: 'Requires rank(Q) = 11 ⇒ minimum 6 non-coplanar 3D-2D correspondences. Solved via SVD: M = V(:, 12). Recover K, R via RQ factorization of M = K[R|T].',
    target: 'l3_dlt',
  },
  {
    title: 'Zhang Planar Homography DLT (Q · H = 0)',
    slides: 'Slides 28–34',
    examHot: true,
    tex: '\\lambda\\begin{bmatrix} u \\\\ v \\\\ 1 \\end{bmatrix} = \\underbrace{K\\begin{bmatrix} r_1 & r_2 & t \\end{bmatrix}}_{H \\;\\in\\; \\mathbb{R}^{3\\times 3}} \\begin{bmatrix} X_w \\\\ Y_w \\\\ 1 \\end{bmatrix}, \\qquad Q_{(2n\\times 9)} H = 0',
    note: 'Since Z_w = 0 on a planar checkerboard, H has 8 DoF ⇒ minimum 4 non-collinear points per view. Need ≥ 2 views if α_u ≠ α_v (1 view if α_u = α_v).',
    target: 'l3_dlt',
  },
  {
    title: 'Projective 2D Transformation (Homography)',
    slides: 'Slides 35–36',
    tex: "x' = \\frac{a_1 x + a_2 y + a_3}{a_7 x + a_8 y + 1}, \\qquad y' = \\frac{a_4 x + a_5 y + a_6}{a_7 x + a_8 y + 1}",
    note: '8 DoF. Preserves straight lines only (unlike Translation 2, Euclidean 3, Similarity 4, Affine 6).',
    target: 'l3_dlt',
  },
  {
    title: 'Reprojection Error, Mean/RMS & Non-Linear LM Refinement',
    slides: 'Slides 19–24 • 2024 Exam',
    examHot: true,
    tex: 'e_{ij} = \\sqrt{(u_{ij}-\\hat{u}_{ij})^2 + (v_{ij}-\\hat{v}_{ij})^2}, \\qquad \\min_{K,\\{R_i,t_i\\},k_1}\\sum_{i,j} e_{ij}^2',
    note: 'Residual r = p − p̂ (px vector), error e = ‖r‖₂ (px length), objective term e² (px²). Mean = (1/N)Σe_j, RMS = √((1/N)Σe_j²). Minimized via Levenberg–Marquardt (blends Gauss–Newton for small damping μ and gradient descent for large μ) starting from DLT/Zhang with k₁ = 0.',
    target: 'l3_reproj',
  },
  {
    title: 'P3P Law of Cosines & Quartic Reduction',
    slides: 'Slides 44–46',
    examHot: true,
    tex: '\\begin{aligned} s_1^2 &= L_B^2 + L_A^2 - 2 L_B L_A \\cos\\theta_{AB} \\\\ s_2^2 &= L_A^2 + L_C^2 - 2 L_A L_C \\cos\\theta_{AC} \\\\ s_3^2 &= L_B^2 + L_C^2 - 2 L_B L_C \\cos\\theta_{BC} \\end{aligned} \\implies \\sum_{k=0}^{4} G_k x^k = 0 \\;\\left(x = \\frac{L_B}{L_A}\\right)',
    note: '3 degree-2 equations ⇒ max 8 roots; symmetry ±(L_A, L_B, L_C) leaves ≤ 4 positive solutions. A 4th suitable point usually resolves the ambiguity!',
    target: 'l3_pnp',
  },
  {
    title: 'Quadratic Depth Uncertainty of PnP (Drone Racing)',
    slides: 'Slides 72, 89',
    examHot: true,
    tex: 'w = \\frac{\\alpha W}{Z} \\implies \\left|\\frac{dZ}{dw}\\right| = \\frac{\\alpha W}{w^2} = \\frac{Z^2}{\\alpha W} \\implies \\Delta Z \\approx \\frac{Z^2}{\\alpha W}\\,\\Delta w \\propto Z^2',
    note: 'Depth estimation error grows quadratically with distance Z (doubling Z quadruples ΔZ!).',
    target: 'l3_pnp',
  },
  {
    title: 'Unified Omnidirectional Camera Model (OCamCalib)',
    slides: 'Slides 81–82',
    examHot: true,
    tex: '\\lambda\\begin{bmatrix} (u - u_0)/\\alpha \\\\ (v - v_0)/\\alpha \\\\ g(\\rho) \\end{bmatrix} = \\begin{bmatrix} X_c \\\\ Y_c \\\\ Z_c \\end{bmatrix}, \\quad g(\\rho) = 1 + a_1\\rho + a_2\\rho^2 + \\dots + a_N\\rho^N',
    note: 'Where ρ = √((u−u₀)² + (v−v₀)²). When a₁=…=a_N=0 we recover the pinhole model. Negative g(ρ) models 3D points behind the camera (Z_c < 0)!',
    target: 'l3_omni',
  },
];

const SLIDE89_QUESTIONS = [
  {
    id: 1,
    q: 'Describe the differences between Tsai’s and Zhang’s calibration methods.',
    a: 'Tsai (1987) calibrates from a single image of a known 3D non-coplanar target (≥ 6 points) using a 3×4 projection matrix M (11 DoF) decomposed by RQ factorization. Zhang (2000) uses multiple views (≥ 2 if α_u ≠ α_v, 20–50 in practice) of an easy-to-print planar checkerboard (Z_w = 0), computing a 3×3 homography H (8 DoF, ≥ 4 points) per view while sharing the same K across views.',
  },
  {
    id: 2,
    q: 'Explain and derive the DLT in both Tsai’s and Zhang’s methods. What is the minimum number of point correspondences?',
    a: 'Start from λ[u,v,1]ᵀ = M·P (Tsai, P=[Xw,Yw,Zw,1]ᵀ) or λ[u,v,1]ᵀ = H·P (Zhang, P=[Xw,Yw,1]ᵀ). Divide row 1 and row 2 by row 3 (λ) to eliminate λ, obtaining 2 linear equations per point: (m₁ᵀ − u m₃ᵀ)P = 0 and (m₂ᵀ − v m₃ᵀ)P = 0. Stack into Q·x = 0 and solve via SVD (last column of V). Minimum points: Tsai needs rank 11 ⇒ 6 non-coplanar points; Zhang needs rank 8 ⇒ 4 non-collinear points.',
  },
  {
    id: 3,
    q: 'Describe the general PnP problem and the behavior of its solutions for 1, 2, 3, and 4 points.',
    a: 'PnP estimates the 6-DoF pose (R, T) of an ALREADY CALIBRATED camera (K known) from n 3D–2D correspondences. 1 point: infinite unbounded solutions. 2 points: infinite but bounded (camera lies on the constant-inscribed-angle toroid around AB). 3 non-collinear points (P3P): up to 4 positive candidate poses. A 4th point usually resolves the P3P ambiguity by checking reprojection error.',
  },
  {
    id: 4,
    q: 'Explain the working principle of P3P, why we use a 4th point, and the key difference between P3P and EPnP.',
    a: 'P3P writes 3 Law-of-Cosines equations relating known triangle sides (s₁,s₂,s₃) and ray angles to unknown ray lengths (L_A,L_B,L_C). Three quadratic equations have ≤ 8 roots; sign symmetry cuts this to ≤ 4 positive roots via a quartic polynomial. A 4th point usually resolves the ambiguity by picking the candidate with minimum reprojection error. Key difference: P3P uses 3 (+1) points, whereas EPnP handles arbitrary n ≥ 4 suitable correspondences (including planar configurations) in O(n) time via 4 virtual control points.',
  },
  {
    id: 5,
    q: 'What is the reprojection error and how is it used for refining calibration?',
    a: 'Reprojection error e = √((u−û)² + (v−v̂)²) is the straight-line pixel distance between a fixed observed pixel p = (u,v) and the predicted pixel p̂ = (û,v̂) projected from the known 3D corner. Residual r = p − p̂ gives direction & magnitude (px), e gives distance (px), and e² (px²) is the corner’s contribution to the LM objective. Causes: (1) inaccurate corner detection, (2) inaccurate 3D target geometry, (3) inaccurate projection model (K, R, t, or unmodelled lens distortion). Levenberg–Marquardt starts from DLT/Zhang (k₁=0) and refines shared K, per-photo (R_i, t_i), and distortion k₁ by minimizing Σ e_ij².',
  },
  {
    id: 6,
    q: 'What are the key differences between DLT and EPnP in terms of noise robustness, number of points, and speed?',
    a: 'DLT works for uncalibrated OR calibrated cameras (needs ≥ 6 non-coplanar points) but ignores R Rᵀ=I during linear solving. EPnP requires a calibrated camera (K known) and ≥ 4 points, and is up to 10× more robust to image noise, 10× more accurate for a given number of points, and 10× faster (O(n)) than DLT.',
  },
  {
    id: 7,
    q: 'Prove mathematically that the uncertainty of the distance estimated by PnP increases quadratically with distance.',
    a: 'A known target width W at distance Z projects to pixel width w = αW/Z ⇒ Z = αW/w. Differentiating: |dZ/dw| = αW/w² = αW/(αW/Z)² = Z²/(αW). Thus for a pixel noise Δw, the depth error is ΔZ ≈ (Z²/(αW))·Δw ∝ Z².',
  },
  {
    id: 8,
    q: 'Define central and non-central omnidirectional cameras, and why we prefer central ones.',
    a: 'A central camera has a single effective viewpoint where all incoming projection rays intersect; a non-central camera does not. Central cameras are preferred because standard perspective algorithms still apply, patches can be unwarped into perspective images, and every pixel maps cleanly to a unit vector on the unit sphere.',
  },
  {
    id: 9,
    q: 'What kind of mirrors ensure central projection?',
    a: '1) A hyperbolic mirror paired with a perspective camera (with the camera optical center placed at one focus F₂ of the hyperbola, making F₁ the single effective viewpoint), OR 2) a parabolic mirror paired with an orthographic (telecentric) lens.',
  },
];

interface Props {
  onOpenLab: (id: Lec3ModuleId) => void;
}

export function Lec3FormulaAndQuiz({ onOpenLab }: Props) {
  const [view, setView] = useState<'formulas' | 'quiz'>('formulas');
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [mastered, setMastered] = useState<Record<number, boolean>>({});

  const masteredCount = Object.values(mastered).filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
            Lecture 03 — Formula Sheet &amp; Slide 89 Exam Check
          </h2>
          <p className="text-sm text-stone-700">
            All Week 3 calibration, homography, PnP, uncertainty, and omnidirectional equations + active recall cards.
          </p>
        </div>
        <div className="flex rounded-xl bg-[#f8f4ea] p-1 border border-[#e4dccb]">
          <button
            type="button"
            onClick={() => setView('formulas')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              view === 'formulas' ? 'bg-amber-500/20 text-[#b45309] border border-amber-400/40' : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" /> Formulas ({L3_FORMULAS.length})
          </button>
          <button
            type="button"
            onClick={() => setView('quiz')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              view === 'quiz' ? 'bg-emerald-500/20 text-[#15803d] border border-emerald-400/40' : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" /> Slide 89 Check ({masteredCount}/{SLIDE89_QUESTIONS.length})
          </button>
        </div>
      </div>

      {view === 'formulas' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {L3_FORMULAS.map((f, idx) => (
            <div key={idx} className="rounded-2xl border border-[#e4dccb] paper-card p-5 flex flex-col justify-between gap-3">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-stone-500">{f.slides}</span>
                  {f.examHot && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 border border-[#fcd34d] text-[#b45309]">
                      <Star className="w-3 h-3 fill-amber-400" /> Exam Key
                    </span>
                  )}
                </div>
                <h3 className="text-base font-bold text-stone-900">{f.title}</h3>
                <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] px-3 py-2.5">
                  <MathTex tex={f.tex} display />
                </div>
                <p className="text-xs text-stone-700 leading-relaxed">{f.note}</p>
              </div>
              <div className="pt-2 border-t border-[#e4dccb] flex justify-end">
                <button
                  type="button"
                  onClick={() => onOpenLab(f.target)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1d4ed8] hover:text-[#1d4ed8] cursor-pointer"
                >
                  Open Interactive Lab <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {view === 'quiz' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SLIDE89_QUESTIONS.map((item) => {
            const isRev = !!revealed[item.id];
            const isMas = !!mastered[item.id];
            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 space-y-3 transition ${
                  isMas ? 'border-[#86efac] bg-[#eef8f0]' : 'border-[#e4dccb] paper-card'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-stone-500">Q{item.id}</span>
                  <button
                    type="button"
                    onClick={() => setMastered((p) => ({ ...p, [item.id]: !p[item.id] }))}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border cursor-pointer ${
                      isMas
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-[#15803d]'
                        : 'bg-[#f2ece0] border-[#d6ccb6] text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> {isMas ? 'Mastered' : 'Mark Mastered'}
                  </button>
                </div>
                <h4 className="text-sm font-bold text-stone-900 leading-snug">{item.q}</h4>
                {isRev ? (
                  <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-3.5 space-y-2">
                    <p className="text-xs text-stone-800 leading-relaxed">{item.a}</p>
                    <button
                      type="button"
                      onClick={() => setRevealed((p) => ({ ...p, [item.id]: false }))}
                      className="text-[11px] text-stone-500 hover:text-stone-800 cursor-pointer"
                    >
                      Hide Answer
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRevealed((p) => ({ ...p, [item.id]: true }))}
                    className="w-full py-2 rounded-xl bg-[#f8f4ea] hover:bg-[#f2ece0] border border-[#e4dccb] text-xs font-semibold text-[#1d4ed8] cursor-pointer"
                  >
                    Reveal Exam-Ready Answer
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
