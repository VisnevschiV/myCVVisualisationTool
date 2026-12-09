import { useState } from 'react';
import { BookOpen, GraduationCap, CheckCircle2, ArrowUpRight, Star } from 'lucide-react';
import { MathTex } from '../../components/MathTex';

export type Lec6ModuleId = 'l6_invariance' | 'l6_sift' | 'l6_zoo' | 'l6_summary';

interface L6Formula {
  title: string;
  slides: string;
  examHot?: boolean;
  tex: string;
  note: string;
  target: Lec6ModuleId;
}

const L6_FORMULAS: L6Formula[] = [
  {
    title: 'Brute-Force Feature Matching Cost vs. Scale Search',
    slides: 'Slides 4, 9–17',
    tex: '\\text{Fixed scale: } N^2 \\quad\\longrightarrow\\quad \\text{Naive } S\\text{ scales: } N^2 S \\quad\\longrightarrow\\quad \\text{Auto scale: } 2NS + N^2',
    note: 'Automatic scale selection finds characteristic scale independently in each image, avoiding the multiplicative S factor inside pairwise matching!',
    target: 'l6_invariance',
  },
  {
    title: 'Automatic Scale Selection via Laplacian of Gaussian (LoG)',
    slides: 'Slides 23–26',
    examHot: true,
    tex: '\\mathrm{LoG}(x,y,\\sigma) = \\nabla^2 G_\\sigma = \\frac{\\partial^2 G_\\sigma}{\\partial x^2} + \\frac{\\partial^2 G_\\sigma}{\\partial y^2}, \\qquad \\sigma^* = \\arg\\max_\\sigma \\big|\\sigma^2 \\nabla^2 G_\\sigma * I\\big|',
    note: 'CRITICAL Slide 25 distinction: Week 4 edges = zero-crossings across (x,y); Week 6 scale selection = local EXTREMA across scale σ! Optimal function (Lindeberg ’94) has a single sharp peak.',
    target: 'l6_invariance',
  },
  {
    title: 'Similarity Inverse Warping & Bilinear Interpolation',
    slides: 'Slides 33–37',
    examHot: true,
    tex: '\\begin{bmatrix}x\'\\\\y\'\\end{bmatrix} = s\\begin{bmatrix}\\cos\\theta & -\\sin\\theta\\\\\\sin\\theta & \\cos\\theta\\end{bmatrix}\\begin{bmatrix}x\\\\y\\end{bmatrix}+\\begin{bmatrix}a\\\\b\\end{bmatrix}, \\quad I(x,y) = (1-x)(1-y)I_{00}+x(1-y)I_{10}+(1-x)yI_{01}+xyI_{11}',
    note: 'Inverse warping avoids holes in the target patch. Bilinear interpolation is linear in x and linear in y → QUADRATIC overall (opposite-area weighting rule!).',
    target: 'l6_invariance',
  },
  {
    title: 'SIFT 128-D HOG Descriptor & L₂ Illumination Invariance',
    slides: 'Slides 41–43',
    examHot: true,
    tex: '16\\times 16\\text{ patch} \\to 4\\times 4\\text{ cells} \\times 8\\text{ bins} = 128\\text{-D}, \\qquad \\bar{v} = \\frac{v}{\\sqrt{\\sum_{i=1}^{128} v_i^2}}',
    note: 'Gradients automatically cancel additive brightness (+β); L₂ normalization cancels multiplicative contrast (α) → fully invariant to affine illumination I′ = αI + β (+ robust up to 50° viewpoint rotation)!',
    target: 'l6_sift',
  },
  {
    title: 'Difference of Gaussians (DoG) & Heat Equation Proof',
    slides: 'Slides 44–57',
    examHot: true,
    tex: '\\frac{\\partial G_\\sigma}{\\partial \\sigma} = \\sigma \\nabla^2 G_\\sigma \\;\\Longrightarrow\\; \\mathrm{DoG}(x,y,\\sigma) = G_{k\\sigma}(x,y) - G_\\sigma(x,y) \\approx (k-1)\\,\\sigma^2 \\nabla^2 G_\\sigma',
    note: 'Scale-space pyramid uses σ₀ = 1.6, k = 2^(1/s) (optimal s = 3 intervals/octave), downsampling 2× whenever kⁱ = 2 (up to 5 octaves). Compare each DoG pixel against 26 neighbors (8 + 9 + 9)!',
    target: 'l6_sift',
  },
  {
    title: 'Lowe’s Distance Ratio Test',
    slides: 'Slides 69–72',
    examHot: true,
    tex: '\\frac{d_1}{d_2} < 0.8 \\qquad (d_1 = \\text{closest},\\; d_2 = \\text{2nd closest})',
    note: 'Empirical result on 40,000 keypoints (Slide 72): 0.8 rejects 90% of false matches while discarding < 5% of true matches! d₂ estimates local density of false matches in high-D space.',
    target: 'l6_sift',
  },
  {
    title: 'FAST Corner Test & BRIEF Binary Test',
    slides: 'Slides 75, 77',
    tex: '\\text{FAST: } N\\text{ contiguous (typ. 12) of 16 ring px } > I(p)+t \\text{ or } < I(p)-t, \\qquad \\text{BRIEF: } b_i = [I(p_1^i) < I(p_2^i)]',
    note: 'FAST runs in <3 ms on VGA (100M px/s) but is noise-sensitive. BRIEF is NOT rotation/scale invariant; ORB rotates BRIEF, BRISK uses concentric rings, FREAK uses a log-polar retina cascade.',
    target: 'l6_zoo',
  },
];

// All 10 Official Slide 87 Understanding Check Questions!
const SLIDE87_QUESTIONS = [
  {
    id: 1,
    q: 'How can we achieve scale invariance in feature detection and description? What is the naive cost, and how does Automatic Scale Selection fix it?',
    a: 'Naive brute-force matching across S scales costs N²·S comparisons. Automatic Scale Selection instead evaluates a scale-invariant signature function f(patch, σ) independently in EACH image to find local extrema across scale σ (cost 2NS + N²). Each feature extracts a patch proportional to its characteristic scale σ*, which is then warped to a canonical size before matching.',
  },
  {
    id: 2,
    q: 'What properties make a good scale-selection function, which function is optimal, and how does its use here differ from Week 4 edge detection?',
    a: 'A good function has a single, sharp extremum (a flat plateau is bad because noise shifts the peak; multiple sharp peaks are OK — just assign multiple scales). Lindeberg (1994) proved the Laplacian of Gaussian (LoG = ∇²G_σ) is optimal. Crucial Slide 25 difference: in Week 4 edge detection we looked for ZERO-CROSSINGS across space (x,y); here we look for LOCAL EXTREMA across scale σ!',
  },
  {
    id: 3,
    q: 'How do we make descriptors invariant to rotation (derotation) and small viewpoint changes (affine warping)?',
    a: 'For rotation (Slides 27–29): (1) multiply the patch by a circular Gaussian window, (2) compute pixel gradients, (3) build a 1×1 gradient-orientation histogram weighted by magnitude, (4) take ALL local maxima above threshold (typically 80% of max — creating a separate descriptor for each dominant orientation), and (5) derotate the patch to canonical 0°. For small viewpoint tilt (Slides 30–31), use the eigenvectors of Harris matrix M to extract an elliptic patch and affine-warp it into a canonical circle.',
  },
  {
    id: 4,
    q: 'How does inverse patch warping work, how is bilinear interpolation computed, and what are the two main disadvantages of raw patch descriptors?',
    a: 'Inverse warping loops over every integer pixel (x,y) of the empty target patch, applies the inverse transform W(x,y) → (x′,y′) into the source image (avoiding holes), and interpolates from the 4 nearest pixels. Bilinear interpolation computes I(x,y) = (1−x)(1−y)I₀₀ + x(1−y)I₁₀ + (1−x)yI₀₁ + xyI₁₁ (linear in x then y → quadratic overall, opposite-area weighting). Slide 38 disadvantages of raw patch descriptors: (1) tiny warp/alignment errors sharply ruin matching scores, and (2) warping every patch is computationally expensive.',
  },
  {
    id: 5,
    q: 'Explain how the 128-D SIFT descriptor is built and prove why it is invariant to affine illumination changes I′ = αI + β.',
    a: 'Take a scale-normalized, derotated 16×16 Gaussian-weighted patch and split it into 4×4 spatial cells (4×4 px each). In each cell build an 8-bin gradient orientation histogram weighted by magnitude → 4×4×8 = 128 floats (Slide 63: accuracy plateaus right around 4×4 × 8 bins, and spatial pooling tolerates up to 50° viewpoint rotation!). Illumination invariance (Slide 42): taking image gradients cancels additive brightness (+β) automatically; dividing the 128-D vector by its L₂ norm v̄ = v / ‖v‖₂ cancels multiplicative contrast (α)!',
  },
  {
    id: 6,
    q: 'Explain the SIFT DoG detector: why does DoG approximate LoG, how is the scale-space pyramid built, and how are keypoints found?',
    a: 'By the Heat Equation ∂G_σ/∂σ = σ∇²G_σ, subtracting adjacent Gaussians yields DoG = G_{kσ} − G_σ ≈ (k−1)σ²∇²G_σ cheaply (with scale-normalization σ² included!). SIFT starts at σ₀ = 1.6 with k = 2^(1/s) (optimal s = 3 intervals/octave); whenever kⁱ = 2 it downsamples the image by 2× (much faster than giant kernels) across ~5 octaves. Keypoints (x, y, s) are strict local maxima or minima compared against ALL 26 neighbors (8 in current DoG slice + 9 above + 9 below). Output per keypoint: 128-D vector + (x,y) + scale + orientation.',
  },
  {
    id: 7,
    q: 'Why does picking the closest descriptor (min d₁) fail in feature matching, and how does Lowe’s Distance Ratio Test fix it? Where does 0.8 come from?',
    a: 'Min distance alone fails when (1) the true feature is occluded/absent in the other image, or (2) repetitive patterns create ambiguous near-twins, amplified by the curse of dimensionality in 128-D space. Lowe’s ratio test accepts a match only if d₁/d₂ < 0.8, where d₂ (2nd closest) estimates the local density of false matches. Slide 72 empirical benchmark (40,000 keypoints): 0.8 eliminates 90% of incorrect matches while discarding < 5% of correct matches!',
  },
  {
    id: 8,
    q: 'How does the FAST corner detector work, why is it so fast, and what is its main weakness?',
    a: 'FAST checks a ring of 16 pixels around center p and flags a corner if N contiguous ring pixels (typically N=12) are all > I(p)+t or all < I(p)−t. High-speed rejection checks just pixels 1, 5, 9, 13 first (rejecting ~95% of non-corners in 4 comparisons → 100M px/s, <3 ms VGA!). Main weakness: very sensitive to image noise (e.g. low light); originally proposed to scout corner candidates for Harris.',
  },
  {
    id: 9,
    q: 'Compare SURF, BRIEF, ORB, BRISK, and FREAK: what is the core trick and invariance of each?',
    a: 'SURF: approximates Gaussian 2nd derivatives via O(1) integral-image box filters (faster & shorter float descriptor than SIFT; scale & rotation invariant). BRIEF: 128 random binary pair tests matched via XOR Hamming (ultra-fast, but NOT scale or rotation invariant!). ORB: Oriented FAST + Rotated BRIEF (rotation invariant + binary fast). BRISK: FAST-based + concentric radial rings with Gaussian smoothing growing outward (scale & rotation invariant, 10× faster than SURF). FREAK: log-polar human-retina sampling + coarse-to-fine cascaded binary matching (faster & less memory than SIFT/SURF/BRISK, scale & rotation invariant).',
  },
  {
    id: 10,
    q: 'Compare LIFT and SuperPoint, and summarize the Slide 84 trade-off between corners (Harris/Shi-Tomasi/FAST), blobs (SIFT/SURF), and learned features (SuperPoint).',
    a: 'LIFT uses 3 disjoint CNNs (Detector → Orientation → 128-D Descriptor) trained via SfM with randomized lighting (beats SIFT 98.5 vs 34.1 avg matches on DTU). SuperPoint uses 1 joint shared encoder with two decoders (Interest Point + Descriptor); its detector localization is slightly less accurate than SIFT/LIFT (++ vs +++), its descriptor outperforms both, and it is slower (needs GPU). Slide 84 rule: Harris/Shi-Tomasi/FAST win localization accuracy (++++) & speed (best for short-baseline VO), whereas SIFT/LIFT/SuperPoint win relocalization & loop closing (+++++) across large viewpoint, scale, and lighting changes.',
  },
];

export function Lec6FormulaAndQuiz({ onOpenLab }: { onOpenLab: (id: Lec6ModuleId) => void }) {
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [mastered, setMastered] = useState<Record<number, boolean>>({});

  const masteredCount = Object.values(mastered).filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#92400e] text-[11px] font-bold mb-2">
            Lecture 06 • Slides 85–87 Exam Reference
          </div>
          <h2 className="text-2xl font-extrabold text-stone-900">
            4. Week 6 Formula Sheet &amp; Slide 87 Understanding Check
          </h2>
          <p className="text-sm text-stone-600 mt-1">
            All essential scale-selection, warping, SIFT, Lowe ratio, and FAST/binary equations + all{' '}
            <strong>10 official Slide 87 Understanding Check questions</strong>.
          </p>
        </div>
        <div className="px-4 py-2.5 rounded-xl bg-[#f4fbf6] border border-[#86efac] text-right">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[#15803d]">Exam Readiness</div>
          <div className="text-xl font-extrabold font-mono text-[#15803d]">
            {masteredCount} / {SLIDE87_QUESTIONS.length} “I can ✓”
          </div>
        </div>
      </div>

      {/* Formula Sheet */}
      <div className="paper-card rounded-2xl p-6 space-y-4">
        <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[#b45309]" />
          Week 6 Core Equations (Click “Open Lab” to Experiment)
        </h3>
        <div className="space-y-3">
          {L6_FORMULAS.map((f) => (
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
                    {f.slides}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenLab(f.target)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#fffefb] hover:bg-[#f5efe2] border border-[#dcd2bc] text-[11px] font-bold text-[#1d4ed8] cursor-pointer"
                >
                  Open Lab <ArrowUpRight className="w-3 h-3" />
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

      {/* Slide 87 Understanding Check (All 10 Questions) */}
      <div className="paper-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-[#15803d]" />
            Slide 87 Understanding Check (All 10 Questions)
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const all: Record<number, boolean> = {};
                SLIDE87_QUESTIONS.forEach((q) => (all[q.id] = true));
                setRevealed(all);
              }}
              className="px-3 py-1 rounded-lg bg-[#faf6ec] hover:bg-[#efe7d6] border border-[#dcd2bc] text-xs font-semibold text-stone-700 cursor-pointer"
            >
              Reveal All Answers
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
          {SLIDE87_QUESTIONS.map((item) => {
            const isOpen = !!revealed[item.id];
            const isMastered = !!mastered[item.id];
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 space-y-2.5 transition ${
                  isMastered
                    ? 'bg-[#f4fbf6] border-[#86efac]'
                    : 'bg-[#fffefb] border-[#dfd7c6]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="text-xs sm:text-sm font-bold text-stone-900 leading-snug">
                    <span className="inline-block font-mono text-[#7e22ce] mr-2">Q{item.id}.</span>
                    {item.q}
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
