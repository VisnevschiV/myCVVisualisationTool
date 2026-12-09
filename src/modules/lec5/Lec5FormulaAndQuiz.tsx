import { useState } from 'react';
import { BookOpen, GraduationCap, CheckCircle2, ArrowUpRight, Star } from 'lucide-react';
import { MathTex } from '../../components/MathTex';

export type Lec5ModuleId = 'l5_similarity' | 'l5_features' | 'l5_harris' | 'l5_summary';

interface L5Formula {
  title: string;
  slides: string;
  examHot?: boolean;
  tex: string;
  note: string;
  target: Lec5ModuleId;
}

const L5_FORMULAS: L5Formula[] = [
  {
    title: 'Template Matching via Cross-Correlation',
    slides: 'Slides 5–9',
    tex: "I'[x,y] = \\sum_{u=-k}^{k}\\sum_{v=-k}^{k} I[x+u, y+v]\\,H[u,v] = \\langle H, F \\rangle = \\|H\\|\\|F\\|\\cos\\theta",
    note: 'Uses cross-correlation (NO 180° flip!). Only works when scale, orientation, illumination, and background appearance match very closely.',
    target: 'l5_similarity',
  },
  {
    title: 'SSD, SAD, NCC & Zero-Mean ZNCC / ZSSD / ZSAD',
    slides: 'Slides 10–12',
    examHot: true,
    tex: '\\mathrm{SSD}=\\sum (H-F)^2,\\quad \\mathrm{SAD}=\\sum |H-F|,\\quad \\mathrm{ZNCC}=\\frac{\\sum (H-\\mu_H)(F-\\mu_F)}{\\sqrt{\\sum (H-\\mu_H)^2}\\sqrt{\\sum (F-\\mu_F)^2}}',
    note: 'ZNCC ∈ [−1, +1] is invariant to FULL affine illumination I′ = αI + β! ZSSD & ZSAD handle additive shifts (+β) ONLY — they break under multiplicative scaling (α ≠ 1)!',
    target: 'l5_similarity',
  },
  {
    title: 'Census Transform & Hamming Distance',
    slides: 'Slide 13',
    examHot: true,
    tex: 'b(u,v) = [I(u,v) \\ge I_{\\text{center}}] \\;\\in\\; \\{0,1\\}^{w^2-1}, \\qquad d_H(A,B) = \\mathrm{popcount}(A \\oplus B)',
    note: 'Zero square roots or divisions (ideal for GPUs/FPGAs!). Invariant to ANY strictly monotonic nonlinear illumination change.',
    target: 'l5_similarity',
  },
  {
    title: 'Moravec SSD → 1st-Order Taylor → 2nd Moment Matrix M',
    slides: 'Slides 36–39',
    examHot: true,
    tex: '\\mathrm{SSD}(\\Delta x,\\Delta y) \\approx \\begin{bmatrix}\\Delta x & \\Delta y\\end{bmatrix} \\underbrace{\\begin{bmatrix}\\sum I_x^2 & \\sum I_x I_y \\\\ \\sum I_x I_y & \\sum I_y^2\\end{bmatrix}}_{M\\text{ (pixel-wise products!)}} \\begin{bmatrix}\\Delta x \\\\ \\Delta y\\end{bmatrix}',
    note: 'Symmetric 2×2 matrix M = R⁻¹ diag(λ₁, λ₂) R defines a paraboloid whose horizontal slice is an ellipse with semi-axes 1/√λ_max (quickest SSD change) and 1/√λ_min (slowest SSD change).',
    target: 'l5_harris',
  },
  {
    title: '2×2 Eigenvalues of M',
    slides: 'Slide 42',
    tex: '\\lambda_{1,2} = \\frac{1}{2}\\left[(m_{11}+m_{22}) \\pm \\sqrt{4 m_{12}m_{21} + (m_{11}-m_{22})^2}\\right]',
    note: 'Flat: λ₁, λ₂ both small. Edge: one eigenvalue ≫ the other. Corner: BOTH λ₁ and λ₂ are large!',
    target: 'l5_harris',
  },
  {
    title: 'Shi-Tomasi vs. Harris Cornerness Response R',
    slides: 'Slides 45–46, 52–53',
    examHot: true,
    tex: 'R_{\\text{Shi-Tomasi}} = \\min(\\lambda_1, \\lambda_2), \\qquad R_{\\text{Harris}} = \\det(M) - k\\,\\mathrm{trace}^2(M) = \\lambda_1\\lambda_2 - k(\\lambda_1+\\lambda_2)^2',
    note: 'Harris avoids computing eigenvalues directly (faster); k ∈ [0.04, 0.15] controls edge rejection (larger k = stricter!). Shi-Tomasi is slightly more expensive but gives sharper, better-localized peaks.',
    target: 'l5_harris',
  },
  {
    title: 'Detector Repeatability Rate',
    slides: 'Slides 26, 57',
    examHot: true,
    tex: '\\mathrm{Repeatability} = \\frac{\\#\\text{ correspondences detected}}{\\#\\text{ correspondences present}} \\quad (\\text{Harris at } 2\\times\\text{ scale} \\approx 18\\%)',
    note: 'Harris is rotation invariant ✓ and generally illumination invariant ✓, but NOT scale invariant ✗ (~18% repeatability after 2× zoom!).',
    target: 'l5_harris',
  },
];

// All Official Slide 62 Understanding Check Questions (every bullet & sub-bullet!)
const SLIDE62_QUESTIONS = [
  {
    id: 1,
    q: 'Explain what template matching is and how it is implemented.',
    a: 'Template matching searches an image I for regions that look similar to a small template patch H. It is implemented by sliding H across I using cross-correlation (NO 180° flip) or a similarity metric (SSD, SAD, NCC, ZNCC, Census) and locating the peak (for NCC/ZNCC) or minimum (for SSD/SAD/Hamming).',
  },
  {
    id: 2,
    q: 'Explain the limitations of template matching. Can you use it to recognize cars?',
    a: 'Template matching only works when scale, orientation, illumination, shape, AND background pixels in the template match the scene almost identically. You CANNOT reliably recognize arbitrary cars with it because cars vary in model, color, viewpoint, scale, lighting, and background clutter.',
  },
  {
    id: 3,
    q: 'Illustrate the similarity measures: SSD, SAD, NCC, and Census transform.',
    a: 'SSD sums squared pixel differences (≥0, 0=match). SAD sums absolute differences (fast, used in optical mice). NCC treats patches as vectors and takes cos θ = ⟨H,F⟩/(‖H‖‖F‖) ∈ [−1,1] (ZNCC subtracts means first → invariant to I′=αI+β). Census compares each of w²−1 neighbors to the center pixel (1 if ≥ center, else 0) and compares bit strings via Hamming distance (XOR bit count) — invariant to monotonic nonlinear lighting and needs no divisions/square roots.',
  },
  {
    id: 4,
    q: 'What is the intuitive explanation behind SSD and NCC?',
    a: 'Flatten each patch of n pixels into an n-dimensional vector. SSD is the squared Euclidean distance ‖H − F‖² between the two vector tips (sensitive to length/brightness changes). NCC is the cosine of the angle θ between the two unit-normalized vectors (measures pattern alignment regardless of vector length/scale).',
  },
  {
    id: 5,
    q: 'Explain what good features to track are: handcrafted corners vs. blobs vs. learned features, their pros/cons, and localization accuracy.',
    a: 'Good features are REPEATABLE (re-detected across geometric/photometric changes) and DISTINCTIVE (uniquely identifiable by their descriptor). (1) Handcrafted Corners (Harris, Shi-Tomasi, SUSAN, FAST): strong change in all shift directions → highest pixel localization accuracy & fast on CPU, but NOT scale invariant. (2) Handcrafted Blobs (LoG, DoG/SIFT, SURF, MSER, AKAZE): contrasting bright/dark regions across scales → strong scale invariance & repeatability across zoom, but slightly lower pixel-exact localization than sharp corners. (3) Learned Features (LIFT, SuperPoint, R2D2, DISK): trained neural nets selecting repeatable locations & descriptors end-to-end → best robustness to extreme lighting (day/night) and viewpoint shifts, at the cost of GPU compute, training data, and potential domain shift.',
  },
  {
    id: 6,
    q: 'Use the Moravec definition of corner, edge, and flat region.',
    a: 'Look through a small window and shift it slightly in every direction: (1) Flat region: SSD ≈ 0 in all directions. (2) Edge: SSD ≈ 0 along the edge, large perpendicular to the edge. (3) Corner: SSD ≫ 0 in ALL shift directions!',
  },
  {
    id: 7,
    q: 'Show how to get the second moment matrix M from SSD via 1st-order Taylor expansion, and explain its paraboloid & ellipse interpretation.',
    a: 'Substitute I(x+Δx, y+Δy) ≈ I(x,y) + I_x Δx + I_y Δy into SSD(Δx, Δy) = Σ(I − I_shifted)². This yields the quadratic form [Δx, Δy] M [Δx, Δy]ᵀ with M = [[ΣI_x², ΣI_xI_y], [ΣI_xI_y, ΣI_y²]] (pixel-wise products!). This quadratic function is a paraboloid; slicing it at SSD = const yields an ellipse whose axes align with M’s eigenvectors and have semi-lengths 1/√λ_max (quickest SSD change) and 1/√λ_min (slowest SSD change).',
  },
  {
    id: 8,
    q: 'What is the M matrix like for an edge, a flat region, an axis-aligned 90° corner, and a non-axis-aligned corner?',
    a: 'Flat region: M ≈ [[0, 0], [0, 0]]. Horizontal edge (I_x=0): M = [[0, 0], [0, λ₂]] (diagonal, rank 1). Axis-aligned 90° corner (Slide 41): M = R(π/4) diag(λ₁, λ₂) R(π/4)ᵀ — both eigenvalues large, eigenvectors at 45°! Non-axis-aligned corner: M = R(θ) diag(λ₁, λ₂) R(θ)ᵀ — same large eigenvalues λ₁, λ₂, just rotated by θ!',
  },
  {
    id: 9,
    q: 'What do the eigenvalues λ₁, λ₂ of M reveal?',
    a: 'They measure the curvature (rate of SSD increase) along the two principal orthogonal directions: both small → flat region; one large & one small → edge; BOTH large → corner!',
  },
  {
    id: 10,
    q: 'Compare Harris detection with Shi-Tomasi detection.',
    a: 'Shi-Tomasi uses R = min(λ₁, λ₂) > T (requires computing eigenvalues — slightly slower, but produces sharper, cleaner corner peaks with a clean rectangular threshold in (λ₁, λ₂) space). Harris avoids square-root eigenvalues via R = det(M) − k·trace²(M) (faster; k ∈ [0.04, 0.15] tunes edge-rejection strictness).',
  },
  {
    id: 11,
    q: 'Is the Harris detector invariant to rotation, illumination, scale, and viewpoint changes?',
    a: 'Rotation: YES (ellipse rotates, eigenvalues stay identical). Illumination (affine & monotonic nonlinear): GENERALLY YES (additive +β vanishes in derivatives; multiplicative α and monotonic changes scale/preserve local maxima of R, though a fixed threshold T can still drop dim corners!). Scale: NO (a fixed window turns a zoomed-in corner into an edge!). Viewpoint: DEPENDS (small tilt OK; strong perspective can deform corner angles/scale enough to break detection).',
  },
  {
    id: 12,
    q: 'What is the repeatability of the Harris detector after rescaling by a factor of 2?',
    a: 'Only about ~18% of correspondences get matched when the image is scaled by ×2 (Slide 57)! That severe drop is why scale-invariant detectors (like DoG / SIFT in Lecture 06) were invented.',
  },
];

export function Lec5FormulaAndQuiz({ onOpenLab }: { onOpenLab: (id: Lec5ModuleId) => void }) {
  const [openQ, setOpenQ] = useState<Record<number, boolean>>({ 1: true });
  const [mastered, setMastered] = useState<Record<number, boolean>>({});
  const masteredCount = Object.values(mastered).filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#92400e] text-xs font-bold">
          <BookOpen className="w-3.5 h-3.5" />
          Week 5 · Formula Sheet &amp; Slide 62 Understanding Check
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
          Lecture 05 Cheat Sheet &amp; All 12 “I Can…” Exam Checks
        </h2>
        <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
          Every core equation from Lecture 05 (Slides 1–62) followed by all <strong>12 Understanding Check prompts</strong>{' '}
          from Slide 62 — test yourself before revealing each answer!
        </p>
      </div>

      {/* Formula Cards */}
      <div className="space-y-3">
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-stone-700 px-1">
          Core Equations (Click any card to jump to its interactive lab)
        </h3>
        <div className="grid grid-cols-1 gap-3.5">
          {L5_FORMULAS.map((f) => (
            <div key={f.title} className="paper-card rounded-2xl p-4 sm:p-5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-sm text-stone-900">{f.title}</span>
                  {f.examHot && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#b45309] text-[10px] font-bold">
                      <Star className="w-2.5 h-2.5 fill-current" /> Core
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-stone-500">{f.slides}</span>
                  <button
                    type="button"
                    onClick={() => onOpenLab(f.target)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#f8f4ea] hover:bg-[#eee7d8] border border-[#dcd2bc] text-[11px] font-bold text-[#1d4ed8] cursor-pointer"
                  >
                    Open Lab <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] px-3 py-2.5 overflow-x-auto">
                <MathTex tex={f.tex} display />
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">{f.note}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Slide 62 Understanding Check */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#15803d] flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4" /> Slide 62 · Official Understanding Check (12 Questions)
            </div>
            <p className="text-xs text-stone-500 mt-0.5">
              Try answering each question out loud first, then click to verify and mark “I can ✓”.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#dcfce7] border border-[#86efac] text-[#15803d] text-xs font-extrabold">
            Mastered: {masteredCount} / {SLIDE62_QUESTIONS.length}
          </span>
        </div>

        <div className="space-y-2.5">
          {SLIDE62_QUESTIONS.map((item) => {
            const isOpen = !!openQ[item.id];
            const isDone = !!mastered[item.id];
            return (
              <div
                key={item.id}
                className={`rounded-xl border transition ${
                  isDone ? 'bg-[#eef8f0] border-[#86efac]' : 'bg-[#fbf8f1] border-[#e5decb]'
                }`}
              >
                <div className="p-3.5 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setOpenQ((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                    className="text-left flex-1 cursor-pointer"
                  >
                    <div className="text-xs font-extrabold text-stone-900">
                      <span className="text-[#b45309] mr-1.5">Q{item.id}.</span>
                      Are you able to: {item.q}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMastered((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                    className={`shrink-0 px-2.5 py-1 rounded-lg text-[10.5px] font-bold border inline-flex items-center gap-1 cursor-pointer transition ${
                      isDone
                        ? 'bg-[#15803d] text-white border-[#15803d]'
                        : 'bg-[#fffefb] text-stone-600 border-[#dcd2bc] hover:bg-[#f5efe2]'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" /> {isDone ? 'I can ✓' : 'Mark I can'}
                  </button>
                </div>
                {isOpen && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-[#e5decb] text-xs text-stone-700 leading-relaxed">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
