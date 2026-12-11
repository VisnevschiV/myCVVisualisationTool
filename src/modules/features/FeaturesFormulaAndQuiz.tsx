import { useState } from 'react';
import { BookOpen, GraduationCap, CheckCircle2, ArrowUpRight, Star } from 'lucide-react';
import { MathTex } from '../../components/MathTex';

export type FeaturesModuleId =
  | 'f_prep'
  | 'f_corners'
  | 'f_blobs'
  | 'f_learned'
  | 'f_matching'
  | 'f_summary';

type TopicFilter = 'all' | 'prep' | 'corners' | 'blobs' | 'learned' | 'matching';

interface FormulaEntry {
  title: string;
  source: string;
  topic: Exclude<TopicFilter, 'all'>;
  examHot?: boolean;
  tex: string;
  note: string;
  target: FeaturesModuleId;
}

const COMBINED_FORMULAS: FormulaEntry[] = [
  {
    title: 'Template Matching (Cross-Correlation — NO 180° Flip)',
    source: 'Part 1 • Slides 5–9',
    topic: 'prep',
    tex: "I'[x,y] = \\sum_{u=-k}^{k}\\sum_{v=-k}^{k} I[x+u, y+v]\\,H[u,v] = \\langle H, F \\rangle = \\|H\\|\\|F\\|\\cos\\theta",
    note: 'Breaks as soon as scale, orientation, illumination, or background clutter changes.',
    target: 'f_prep',
  },
  {
    title: 'SSD, SAD, NCC, ZNCC & Census + Hamming XOR',
    source: 'Part 1 • Slides 10–13',
    topic: 'prep',
    examHot: true,
    tex: '\\mathrm{ZNCC}=\\frac{\\sum (H-\\mu_H)(F-\\mu_F)}{\\sqrt{\\sum (H-\\mu_H)^2}\\sqrt{\\sum (F-\\mu_F)^2}}, \\quad b(u,v)=[I(u,v)\\ge I_c], \\quad d_H = \\mathrm{popcount}(A\\oplus B)',
    note: 'ZNCC survives affine I′ = αI + β. ZSSD/ZSAD survive +β only. Census + Hamming survives ANY strictly monotonic nonlinear lighting with zero divisions/roots!',
    target: 'f_prep',
  },
  {
    title: 'Similarity Inverse Warping & Bilinear Opposite-Area Interpolation',
    source: 'Part 2 • Slides 33–37',
    topic: 'prep',
    examHot: true,
    tex: '\\begin{bmatrix}x\'\\\\y\'\\end{bmatrix} = s\\begin{bmatrix}\\cos\\theta & -\\sin\\theta\\\\\\sin\\theta & \\cos\\theta\\end{bmatrix}\\begin{bmatrix}x\\\\y\\end{bmatrix}+\\begin{bmatrix}a\\\\b\\end{bmatrix}, \\quad I(x,y) = (1-x)(1-y)I_{00}+x(1-y)I_{10}+(1-x)yI_{01}+xyI_{11}',
    note: 'Inverse warping prevents holes in target patches. Bilinear is linear in x then y → quadratic overall.',
    target: 'f_prep',
  },
  {
    title: 'Moravec SSD → 2nd Moment Matrix M & Eigenvalues',
    source: 'Part 1 • Slides 36–42',
    topic: 'corners',
    examHot: true,
    tex: '\\mathrm{SSD}(\\Delta x,\\Delta y) \\approx \\begin{bmatrix}\\Delta x & \\Delta y\\end{bmatrix} \\underbrace{\\begin{bmatrix}\\sum I_x^2 & \\sum I_x I_y \\\\ \\sum I_x I_y & \\sum I_y^2\\end{bmatrix}}_{M} \\begin{bmatrix}\\Delta x \\\\ \\Delta y\\end{bmatrix}',
    note: 'Flat: λ₁, λ₂ both small. Edge: one large, one small. Corner: BOTH λ₁, λ₂ large! SSD ellipse axes = 1/√λ_max and 1/√λ_min.',
    target: 'f_corners',
  },
  {
    title: 'Shi-Tomasi vs. Harris Cornerness Response R',
    source: 'Part 1 • Slides 45–53',
    topic: 'corners',
    examHot: true,
    tex: 'R_{\\text{Shi-Tomasi}} = \\min(\\lambda_1, \\lambda_2), \\qquad R_{\\text{Harris}} = \\det(M) - k\\,\\mathrm{trace}^2(M) = \\lambda_1\\lambda_2 - k(\\lambda_1+\\lambda_2)^2',
    note: 'Harris avoids eigenvalues (faster, k ∈ [0.04, 0.15]). Shi-Tomasi gives sharper peaks. Harris at 2× scale drops to ~18% repeatability!',
    target: 'f_corners',
  },
  {
    title: 'FAST 16-Pixel Ring & BRIEF Binary Intensity Test',
    source: 'Part 2 • Slides 75, 77',
    topic: 'corners',
    tex: '\\text{FAST: } N\\text{ contiguous (typ. 12) of 16 ring px } > I(p)+t \\text{ or } < I(p)-t, \\qquad \\text{BRIEF: } b_i = [I(p_1^i) < I(p_2^i)]',
    note: 'FAST runs <3 ms VGA (noise-sensitive). BRIEF is NOT rotation/scale invariant; ORB rotates BRIEF; BRISK & FREAK add rotation + scale invariance.',
    target: 'f_corners',
  },
  {
    title: 'Automatic Scale Selection via Scale-Normalized LoG',
    source: 'Part 2 • Slides 18–26',
    topic: 'blobs',
    examHot: true,
    tex: '\\mathrm{LoG}(x,y,\\sigma) = \\nabla^2 G_\\sigma, \\qquad \\sigma^* = \\arg\\max_\\sigma \\big|\\sigma^2 \\nabla^2 G_\\sigma * I\\big| \\quad (\\text{disk of radius } r \\Rightarrow \\sigma^* = r/\\sqrt{2})',
    note: 'Cuts matching cost from N²·S to 2NS + N². Slide 25 red warning: edges = zero-crossings across (x,y); scale selection = local EXTREMA across σ!',
    target: 'f_blobs',
  },
  {
    title: 'SIFT DoG Approximation (Heat Equation) & 128-D L₂-Normalized HOG',
    source: 'Part 2 • Slides 41–57',
    topic: 'blobs',
    examHot: true,
    tex: '\\mathrm{DoG} = G_{k\\sigma} - G_\\sigma \\approx (k-1)\\,\\sigma^2\\nabla^2 G_\\sigma, \\qquad 4\\times 4\\times 8 = 128\\text{-D}, \\qquad \\bar{v} = \\frac{v}{\\|v\\|_2}',
    note: 'Pyramid uses σ₀ = 1.6, k = 2^(1/s) (optimal s = 3), downsampling 2× per octave (5 octaves); 26-neighbor extrema. Gradients kill +β; L₂ norm kills α!',
    target: 'f_blobs',
  },
  {
    title: 'Detector Repeatability & Lowe’s Distance Ratio Test',
    source: 'Part 1 Slide 26 • Part 2 Slides 69–72',
    topic: 'matching',
    examHot: true,
    tex: '\\mathrm{Repeatability} = \\frac{\\#\\text{ corr. detected}}{\\#\\text{ corr. present}}, \\qquad \\frac{d_1}{d_2} < 0.8',
    note: 'Lowe 0.8 on 40,000 keypoints rejects 90% of false matches while discarding <5% of true matches! Follow with 4-pt (planar) or 5-pt (3D) RANSAC.',
    target: 'f_matching',
  },
];

interface CheckQuestion {
  id: number;
  source: string;
  topic: Exclude<TopicFilter, 'all'>;
  q: string;
  a: string;
}

const ALL_22_QUESTIONS: CheckQuestion[] = [
  // Part 1 — Slide 62 (12 Questions)
  {
    id: 1,
    source: 'Part 1 • Slide 62',
    topic: 'prep',
    q: 'Explain what template matching is and how it is implemented.',
    a: 'Template matching searches image I for regions matching a small template H by sliding H via cross-correlation (NO 180° flip) or a similarity metric (SSD, SAD, NCC, ZNCC, Census) and finding the peak (NCC/ZNCC) or minimum (SSD/SAD/Hamming).',
  },
  {
    id: 2,
    source: 'Part 1 • Slide 62',
    topic: 'prep',
    q: 'Explain the limitations of template matching. Can you use it to recognize cars?',
    a: 'Only works when scale, orientation, illumination, shape, AND background pixels match almost identically. You CANNOT recognize arbitrary cars because cars vary in model, color, viewpoint, scale, lighting, and background clutter.',
  },
  {
    id: 3,
    source: 'Part 1 • Slide 62',
    topic: 'prep',
    q: 'Illustrate the similarity measures: SSD, SAD, NCC, and Census transform.',
    a: 'SSD = Σ(H−F)² (≥0). SAD = Σ|H−F| (fast, optical mice). NCC = cos θ = ⟨H,F⟩/(‖H‖‖F‖) ∈ [−1,1] (ZNCC subtracts means → survives affine I′=αI+β; ZSSD/ZSAD survive +β only). Census encodes [I(neighbor) ≥ I_center] as a bit string matched via Hamming XOR — survives monotonic nonlinear lighting with zero divisions/roots.',
  },
  {
    id: 4,
    source: 'Part 1 • Slide 62',
    topic: 'prep',
    q: 'What is the intuitive explanation behind SSD and NCC?',
    a: 'Flatten each patch of n pixels into an n-D vector. SSD is squared Euclidean distance ‖H−F‖² between vector tips (sensitive to brightness/contrast). NCC is cos θ between unit-normalized vectors (measures pattern alignment regardless of vector length).',
  },
  {
    id: 5,
    source: 'Part 1 • Slide 62',
    topic: 'learned',
    q: 'Explain good features to track: handcrafted corners vs. blobs vs. learned features, their pros/cons, and localization accuracy.',
    a: 'Good features are REPEATABLE (detector) and DISTINCTIVE (descriptor). Corners (Harris, Shi-Tomasi, FAST): highest pixel localization (++++) & CPU speed, NOT scale invariant. Blobs (LoG, SIFT, SURF): scale invariant & strong relocalization, slightly softer localization (+++). Learned (LIFT, SuperPoint, R2D2, DISK): best extreme day/night & viewpoint robustness, require GPU & training data (SuperPoint detector localization is ++).',
  },
  {
    id: 6,
    source: 'Part 1 • Slide 62',
    topic: 'corners',
    q: 'Use the Moravec definition of corner, edge, and flat region.',
    a: 'Shift a small window in every direction: Flat → SSD ≈ 0 everywhere. Edge → SSD ≈ 0 along the edge, large perpendicular to it. Corner → SSD ≫ 0 in ALL shift directions!',
  },
  {
    id: 7,
    source: 'Part 1 • Slide 62',
    topic: 'corners',
    q: 'Derive the second moment matrix M from SSD via 1st-order Taylor expansion, and explain its paraboloid & ellipse.',
    a: 'Substitute I(x+Δx, y+Δy) ≈ I + I_x Δx + I_y Δy into Σ(I − I_shifted)² → [Δx, Δy] M [Δx, Δy]ᵀ with M = [[ΣI_x², ΣI_xI_y], [ΣI_xI_y, ΣI_y²]]. Slicing this paraboloid at SSD = const gives an ellipse aligned with M’s eigenvectors with semi-axes 1/√λ_max (fastest SSD change) and 1/√λ_min (slowest change).',
  },
  {
    id: 8,
    source: 'Part 1 • Slide 62',
    topic: 'corners',
    q: 'What does M look like for a flat region, an edge, an axis-aligned 90° corner, and a rotated corner?',
    a: 'Flat: M ≈ 0. Horizontal edge: M = [[0,0],[0,λ₂]] (rank 1). Axis-aligned 90° corner: M = R(π/4) diag(λ₁,λ₂) R(π/4)ᵀ (both eigenvalues large, eigenvectors at 45°). Rotated corner: M = R(θ) diag(λ₁,λ₂) R(θ)ᵀ (identical eigenvalues, rotated axes).',
  },
  {
    id: 9,
    source: 'Part 1 • Slide 62',
    topic: 'corners',
    q: 'What do the eigenvalues λ₁, λ₂ of M reveal?',
    a: 'Curvature of SSD along principal orthogonal directions: both small → flat; one large, one small → edge; BOTH large → corner.',
  },
  {
    id: 10,
    source: 'Part 1 • Slide 62',
    topic: 'corners',
    q: 'Compare Harris detection with Shi-Tomasi detection.',
    a: 'Shi-Tomasi uses R = min(λ₁, λ₂) > T (slightly slower because it computes eigenvalues, but sharper peaks & clean rectangular threshold). Harris uses R = det(M) − k·trace²(M) with k ∈ [0.04, 0.15] (faster, avoids square roots).',
  },
  {
    id: 11,
    source: 'Part 1 • Slide 62',
    topic: 'corners',
    q: 'Is Harris invariant to rotation, illumination, scale, and viewpoint?',
    a: 'Rotation: YES. Illumination: GENERALLY YES (+β vanishes in gradients; α scales R, though fixed threshold T can miss dim corners). Scale: NO! Viewpoint: DEPENDS (small tilt OK, large perspective breaks it).',
  },
  {
    id: 12,
    source: 'Part 1 • Slide 62',
    topic: 'corners',
    q: 'What is the repeatability of Harris after rescaling by a factor of 2?',
    a: 'Only ~18% (Part 1, Slide 57)! A fixed window turns a zoomed-in corner into an edge — directly motivating Automatic Scale Selection & SIFT.',
  },
  // Part 2 — Slide 87 (10 Questions)
  {
    id: 13,
    source: 'Part 2 • Slide 87',
    topic: 'blobs',
    q: 'How can we achieve scale invariance? What is the naive cost, and how does Automatic Scale Selection fix it?',
    a: 'Naive brute-force across S scales costs N²·S. Automatic Scale Selection evaluates a scale-invariant function f(patch, σ) independently in EACH image (cost 2NS + N²) to find characteristic scale σ*, then warps each patch to canonical size.',
  },
  {
    id: 14,
    source: 'Part 2 • Slide 87',
    topic: 'blobs',
    q: 'What makes a good scale-selection function, which function is optimal, and how does it differ from Week 4 edge detection?',
    a: 'Good function = single sharp peak (flat plateau = bad; multiple sharp peaks = OK, assign multiple scales). Optimal function (Lindeberg ’94) = Laplacian of Gaussian (LoG = ∇²G_σ). Slide 25 red warning: Week 4 edges = ZERO-CROSSINGS across (x,y); Week 6 scale selection = LOCAL EXTREMA across scale σ!',
  },
  {
    id: 15,
    source: 'Part 2 • Slide 87',
    topic: 'prep',
    q: 'How do we make descriptors invariant to rotation (derotation) and small viewpoint changes (affine warping)?',
    a: 'Rotation: (1) circular Gaussian window, (2) gradients, (3) 1×1 orientation histogram weighted by magnitude, (4) keep ALL local peaks above threshold (80% of max → separate descriptor per peak!), (5) derotate to 0°. Small viewpoint: use Harris M eigenvectors to extract an elliptic patch and affine-warp to a canonical circle.',
  },
  {
    id: 16,
    source: 'Part 2 • Slide 87',
    topic: 'prep',
    q: 'How do inverse patch warping and bilinear interpolation work, and what are the 2 disadvantages of raw patch descriptors?',
    a: 'Inverse warping maps each target integer pixel (x,y) back via W(x,y) → (x′,y′) (no holes!) and bilinearly blends the 4 surrounding pixels (opposite-area rule; linear in x then y → quadratic overall). Slide 38 flaws of raw patches: (1) tiny warp errors ruin SSD/ZNCC, (2) warping every patch is expensive.',
  },
  {
    id: 17,
    source: 'Part 2 • Slide 87',
    topic: 'blobs',
    q: 'How is the 128-D SIFT descriptor built, and why is it invariant to affine illumination I′ = αI + β?',
    a: 'Derotated 16×16 Gaussian-weighted patch → 4×4 cells × 8 orientation bins = 128 floats (Slide 63: accuracy peaks around 4×4×8; spatial pooling handles up to 50° viewpoint rotation!). Illumination (Slide 42): gradients kill +β automatically; L₂ normalization v̄ = v/‖v‖₂ kills α!',
  },
  {
    id: 18,
    source: 'Part 2 • Slide 87',
    topic: 'blobs',
    q: 'Explain the SIFT DoG detector: Heat Equation proof, octave pyramid, and 26-neighbor extrema check.',
    a: 'By the Heat Equation ∂G_σ/∂σ = σ∇²G_σ, DoG = G_{kσ} − G_σ ≈ (k−1)σ²∇²G_σ (giving scale normalization σ² for free!). Pyramid starts at σ₀=1.6 with k=2^(1/s) (optimal s=3), downsampling 2× whenever kⁱ=2 across 5 octaves. Keypoints are strict max/min against all 26 neighbors (8 same + 9 above + 9 below).',
  },
  {
    id: 19,
    source: 'Part 2 • Slide 87',
    topic: 'matching',
    q: 'Why does min d₁ fail in feature matching, how does Lowe’s Distance Ratio Test fix it, and where does 0.8 come from?',
    a: 'Min d₁ fails on occluded/absent features, repetitive textures, and curse of dimensionality in 128-D space. Ratio test checks d₁/d₂ < 0.8 (d₂ measures local false-match density). On 40,000 keypoints (Slide 72), 0.8 eliminates 90% of false matches while discarding <5% of true matches!',
  },
  {
    id: 20,
    source: 'Part 2 • Slide 87',
    topic: 'corners',
    q: 'How does the FAST corner detector work, why is it so fast, and what is its main weakness?',
    a: 'Checks a 16-pixel circle around p: corner if N contiguous pixels (typ. 12) are all > I(p)+t or all < I(p)−t. High-speed test checks pixels 1, 5, 9, 13 first → <3 ms VGA (100M px/s). Weakness: very noise-sensitive (low light); originally proposed to scout candidates for Harris.',
  },
  {
    id: 21,
    source: 'Part 2 • Slide 87',
    topic: 'corners',
    q: 'Compare SURF, BRIEF, ORB, BRISK, and FREAK.',
    a: 'SURF: O(1) integral-image box filters ≈ Gaussian 2nd derivs (64-D float, scale+rot). BRIEF: 128 random binary pairs (fast XOR, NOT scale/rot invariant!). ORB: Oriented FAST + Rotated BRIEF (rot inv + binary). BRISK: concentric radial rings with growing Gaussian smoothing (rot+scale inv, 10× > SURF). FREAK: log-polar human retina + coarse-to-fine cascaded bit matching (faster & less memory).',
  },
  {
    id: 22,
    source: 'Part 2 • Slide 87',
    topic: 'learned',
    q: 'Compare LIFT and SuperPoint, and summarize the Slide 84 trade-off across Corners, Blobs, and Learned features.',
    a: 'LIFT = 3 disjoint CNNs (Detector → Orientation → 128-D Descriptor) trained via SfM with randomized lighting (98.5 vs SIFT 34.1 on DTU). SuperPoint = 1 joint shared encoder + 2 decoders trained via Homographic Adaptation (detector slightly less sharp ++, descriptor beats SIFT & LIFT, slower/needs GPU). Slide 84: Corners win localization (++++) & CPU speed; Blobs & Learned win relocalization/loop closing (+++++).',
  },
];

export function FeaturesFormulaAndQuiz({ onOpenLab }: { onOpenLab: (id: FeaturesModuleId) => void }) {
  const [filter, setFilter] = useState<TopicFilter>('all');
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [mastered, setMastered] = useState<Record<number, boolean>>({});

  const visibleFormulas =
    filter === 'all' ? COMBINED_FORMULAS : COMBINED_FORMULAS.filter((f) => f.topic === filter);
  const visibleQuestions =
    filter === 'all' ? ALL_22_QUESTIONS : ALL_22_QUESTIONS.filter((q) => q.topic === filter);
  const masteredCount = Object.values(mastered).filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#92400e] text-[11px] font-bold mb-2">
              Weeks 5–6 Combined • Part 1 Slide 62 + Part 2 Slide 87
            </div>
            <h2 className="text-2xl font-extrabold text-stone-900">
              6. Combined Formula Sheet &amp; All 22 Exam Checks
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              Filter equations and official Understanding Check questions by <strong>Pre-Processing, Corners, Blobs, Learned, or Matching</strong>!
            </p>
          </div>
          <div className="px-4 py-2.5 rounded-xl bg-[#f4fbf6] border border-[#86efac] text-right">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#15803d]">Exam Mastery</div>
            <div className="text-xl font-extrabold font-mono text-[#15803d]">
              {masteredCount} / {ALL_22_QUESTIONS.length} “I can ✓”
            </div>
          </div>
        </div>

        {/* Topic Filter Pills */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#e8e0cf]">
          {(
            [
              { id: 'all', label: `All (${ALL_22_QUESTIONS.length})` },
              { id: 'prep', label: 'Pre-Processing & Warping' },
              { id: 'corners', label: 'Corners (Harris, FAST, Binary)' },
              { id: 'blobs', label: 'Blobs (LoG, SIFT, SURF)' },
              { id: 'learned', label: 'Learned (LIFT, SuperPoint)' },
              { id: 'matching', label: 'Matching (Lowe 0.8)' },
            ] as { id: TopicFilter; label: string }[]
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                filter === pill.id
                  ? 'bg-[#1d4ed8] text-white border-[#1d4ed8] shadow-sm'
                  : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Formula Sheet */}
      {visibleFormulas.length > 0 && (
        <div className="paper-card rounded-2xl p-6 space-y-4">
          <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#b45309]" />
            Core Equations ({visibleFormulas.length})
          </h3>
          <div className="space-y-3">
            {visibleFormulas.map((f) => (
              <div
                key={f.title}
                className={`rounded-xl border p-4 space-y-2 ${
                  f.examHot ? 'bg-[#fffcf2] border-[#fcd34d]' : 'bg-[#faf6ec] border-[#e2d9c5]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {f.examHot && <Star className="w-4 h-4 text-[#b45309] fill-[#fcd34d]" />}
                    <span className="font-bold text-sm text-stone-900">{f.title}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#f2ece0] text-stone-600">
                      {f.source}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenLab(f.target)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#fffefb] hover:bg-[#f5efe2] border border-[#dcd2bc] text-[11px] font-bold text-[#1d4ed8] cursor-pointer"
                  >
                    Open Section <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>
                <div className="overflow-x-auto py-1">
                  <MathTex display tex={f.tex} />
                </div>
                <p className="text-xs text-stone-700 leading-relaxed">{f.note}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* All 22 Understanding Checks */}
      <div className="paper-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-[#15803d]" />
            Official Understanding Checks ({visibleQuestions.length} Shown)
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const all: Record<number, boolean> = { ...revealed };
                visibleQuestions.forEach((q) => (all[q.id] = true));
                setRevealed(all);
              }}
              className="px-3 py-1 rounded-lg bg-[#faf6ec] hover:bg-[#efe7d6] border border-[#dcd2bc] text-xs font-semibold text-stone-700 cursor-pointer"
            >
              Reveal Shown
            </button>
            <button
              type="button"
              onClick={() => setRevealed({})}
              className="px-3 py-1 rounded-lg bg-[#faf6ec] hover:bg-[#efe7d6] border border-[#dcd2bc] text-xs font-semibold text-stone-700 cursor-pointer"
            >
              Hide All
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {visibleQuestions.map((item) => {
            const isOpen = !!revealed[item.id];
            const isMastered = !!mastered[item.id];
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 space-y-2.5 transition ${
                  isMastered ? 'bg-[#f4fbf6] border-[#86efac]' : 'bg-[#fffefb] border-[#dfd7c6]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="inline-block text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#f5efe2] text-stone-600">
                      {item.source}
                    </span>
                    <div className="text-xs sm:text-sm font-bold text-stone-900 leading-snug">
                      <span className="inline-block font-mono text-[#7e22ce] mr-2">Q{item.id}.</span>
                      {item.q}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setRevealed((p) => ({ ...p, [item.id]: !p[item.id] }))}
                      className="px-2.5 py-1 rounded-lg bg-[#f5efe2] hover:bg-[#eae1ce] border border-[#dcd2bc] text-[11px] font-bold text-stone-700 cursor-pointer"
                    >
                      {isOpen ? 'Hide' : 'Answer'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMastered((p) => ({ ...p, [item.id]: !p[item.id] }))}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                        isMastered
                          ? 'bg-[#15803d] border-[#15803d] text-white'
                          : 'bg-[#fffefb] border-[#dcd2bc] text-stone-600 hover:bg-[#f4fbf6] hover:text-[#15803d]'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" /> I can
                    </button>
                  </div>
                </div>
                {isOpen && (
                  <div className="rounded-lg bg-[#faf6ec] border border-[#e5decb] p-3 text-xs text-stone-800 leading-relaxed">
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
