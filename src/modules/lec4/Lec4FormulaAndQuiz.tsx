import { useState } from 'react';
import { BookOpen, GraduationCap, CheckCircle2, ArrowUpRight, Star } from 'lucide-react';
import { MathTex } from '../../components/MathTex';

export type Lec4ModuleId = 'l4_playground' | 'l4_linear' | 'l4_nonlinear' | 'l4_edges' | 'l4_medical3d' | 'l4_summary';

interface L4Formula {
  title: string;
  slides: string;
  examHot?: boolean;
  tex: string;
  note: string;
  target: Lec4ModuleId;
}

const L4_FORMULAS: L4Formula[] = [
  {
    title: '2D Convolution vs. Cross-Correlation',
    slides: 'Slides 15–16',
    examHot: true,
    tex: '(I * H)[x,y] = \\sum_{u=-k}^{k}\\sum_{v=-k}^{k} I[x-u, y-v]H[u,v], \\qquad (I \\otimes H)[x,y] = \\sum_{u=-k}^{k}\\sum_{v=-k}^{k} I[x+u, y+v]H[u,v]',
    note: 'Convolution flips H by 180° → linear, associative, and commutative. Cross-correlation does NOT flip → linear only (NOT associative/commutative). Outputs match iff H is symmetric (e.g. Box, Gaussian)!',
    target: 'l4_linear',
  },
  {
    title: '2D Gaussian Kernel & Separability Speedup',
    slides: 'Slides 24, 27–30',
    examHot: true,
    tex: 'G_\\sigma[u,v] = \\frac{1}{2\\pi\\sigma^2}e^{-\\frac{u^2+v^2}{2\\sigma^2}}, \\qquad I * (v\\cdot h^T) = (I * h^T) * v \\quad (w^2 \\to 2w \\text{ ops/px})',
    note: 'Scale σ controls smoothing amount. Kernel width must be large enough (~6σ) so tails taper near 0 without abrupt truncation, and finite weights must be normalized to sum to 1.',
    target: 'l4_linear',
  },
  {
    title: 'Bilateral Filter (Edge-Preserving Non-Linear Smoothing)',
    slides: 'Slides 44–47',
    examHot: true,
    tex: "I'[x,y] = \\frac{1}{W_p[x,y]}\\sum_{u=-k}^{k}\\sum_{v=-k}^{k} I[x-u,y-v]\\,G_{\\sigma_r}\\!\\left(I[x-u,y-v]-I[x,y]\\right)\\,G_{\\sigma_s}[u,v]",
    note: 'Adapts locally to patch content: G_σs weights spatial closeness, G_σr weights brightness similarity, and W_p normalizes weights to sum to 1. As σ_r → ∞, reduces to standard Gaussian blur!',
    target: 'l4_nonlinear',
  },
  {
    title: 'Finite Differences, Prewitt & Sobel Derivative Kernels',
    slides: 'Slides 52–54, 67',
    examHot: true,
    tex: 'G_x^{\\text{Sobel}} = \\begin{bmatrix}-1&0&1\\\\-2&0&2\\\\-1&0&1\\end{bmatrix} = \\begin{bmatrix}1\\\\2\\\\1\\end{bmatrix}\\begin{bmatrix}-1&0&1\\end{bmatrix}, \\qquad \\sum_{u,v} G[u,v] = 0',
    note: 'Derivative (high-pass) filters have opposite signs and MUST sum to 0 so flat constant regions give 0 response. Smoothing (low-pass) filters are positive and sum to 1.',
    target: 'l4_edges',
  },
  {
    title: 'Image Gradient Magnitude & Orientation',
    slides: 'Slide 55',
    examHot: true,
    tex: '\\nabla I = \\left[\\frac{\\partial I}{\\partial x},\\; \\frac{\\partial I}{\\partial y}\\right], \\qquad \\|\\nabla I\\| = \\sqrt{\\left(\\frac{\\partial I}{\\partial x}\\right)^2 + \\left(\\frac{\\partial I}{\\partial y}\\right)^2}, \\qquad \\theta = \\mathrm{atan2}\\!\\left(\\frac{\\partial I}{\\partial y},\\;\\frac{\\partial I}{\\partial x}\\right)',
    note: '∇I points in the direction of steepest intensity ascent (perpendicular to the edge). ‖∇I‖ gives edge strength.',
    target: 'l4_edges',
  },
  {
    title: 'Differentiation Property of Convolution (Derivative of Gaussian)',
    slides: 'Slides 57–60',
    examHot: true,
    tex: '\\frac{\\partial}{\\partial x}(I * G_\\sigma) = I * \\frac{\\partial G_\\sigma}{\\partial x}, \\qquad \\frac{\\partial}{\\partial y}(I * G_\\sigma) = I * \\frac{\\partial G_\\sigma}{\\partial y}',
    note: 'Because convolution is associative, smoothing then differentiating equals ONE single convolution with the precomputed Derivative-of-Gaussian kernel! Edges correspond to local peaks of ‖∇I‖.',
    target: 'l4_edges',
  },
  {
    title: 'Laplacian of Gaussian (LoG) & Zero-Crossings',
    slides: 'Slides 61–66',
    examHot: true,
    tex: '\\nabla^2 G_\\sigma = \\frac{\\partial^2 G_\\sigma}{\\partial x^2} + \\frac{\\partial^2 G_\\sigma}{\\partial y^2}, \\qquad \\begin{bmatrix}0&1&0\\\\1&-4&1\\\\0&1&0\\end{bmatrix} \\;\\text{or}\\; \\begin{bmatrix}1&1&1\\\\1&-8&1\\\\1&1&1\\end{bmatrix}',
    note: 'Circularly symmetric (isotropic) 2nd-derivative operator — detects edges in all orientations at once! Edges occur at ZERO-CROSSINGS of I * ∇²G_σ.',
    target: 'l4_edges',
  },
  {
    title: 'Canny Edge Detector (4 Stages)',
    slides: 'Slides 69–75',
    examHot: true,
    tex: '\\text{1. Grayscale} \\;\\to\\; \\text{2. DoG } \\|\\nabla I\\|,\\,\\theta \\;\\to\\; \\text{3. Threshold } \\|\\nabla I\\| \\;\\to\\; \\text{4. Non-Maxima Suppression (NMS)}',
    note: 'NMS checks each pixel against its 2 neighbors along the gradient direction θ and keeps only local maxima (= 1), thinning thick gradient bands into crisp 1-pixel edges. Increase σ or threshold T to remove high-frequency detail.',
    target: 'l4_edges',
  },
];

// All 13 official Slide 80 Understanding Check Questions!
const SLIDE80_QUESTIONS = [
  {
    id: 1,
    q: 'Explain the differences between convolution and cross-correlation.',
    a: 'Convolution flips the kernel H by 180° (both horizontally and vertically: I[x−u, y−v]·H[u,v]) before sliding, making it linear, associative, and commutative. Cross-correlation slides H without flipping (I[x+u, y+v]·H[u,v]), so it is linear only (NOT associative or commutative). If H is symmetric (e.g., Box or Gaussian), both produce the exact same output.',
  },
  {
    id: 2,
    q: 'Explain the differences between a box filter and a Gaussian filter.',
    a: 'A box filter gives equal weight (1/w²) to every pixel in the square window; its sharp rectangular drop-off introduces high-frequency "web-like" aliasing artifacts. A Gaussian filter weights center pixels highest and smoothly tapers outward according to exp(−(u²+v²)/(2σ²)), avoiding aliasing while still being separable.',
  },
  {
    id: 3,
    q: 'Explain why one should increase the size of the kernel of a Gaussian filter if 2σ is close to the size of the kernel.',
    a: 'An ideal Gaussian has infinite support. If the finite kernel width is close to 2σ (e.g., 10×10 for σ=5), the bell curve gets abruptly chopped off while its weights are still large — turning the kernel box-like and causing aliasing/ringing. Use a kernel width of roughly 6σ (e.g., 30×30 for σ=5) so the tails decay near zero, then normalize weights to sum to 1.',
  },
  {
    id: 4,
    q: 'Explain when we would need a median & bilateral filter.',
    a: 'Use a Median filter (non-linear) for salt-and-pepper or impulse noise spikes — sorting ignores extreme outliers and preserves strong edges (though it blurs fine textures and is less effective than Gaussian on Gaussian noise). Use a Bilateral filter when you want to smooth Gaussian noise while preserving sharp edges/discontinuities: it multiplies spatial closeness G_σs by brightness similarity G_σr.',
  },
  {
    id: 5,
    q: 'Explain how to handle boundary issues.',
    a: 'When the filter window overhangs the image border, pad the border using one of 4 methods: (1) Zero padding (fill with black = 0, can cause dark borders), (2) Wrap around (periodic tiling from opposite edge), (3) Copy edge (clamp/repeat outermost border pixel), or (4) Reflect across edge (mirror pixels across the border for the smoothest continuation).',
  },
  {
    id: 6,
    q: 'Explain the working principle of edge detection with a 1D signal.',
    a: 'An edge is a sudden intensity jump (steep cliff) in I(x). Taking the first derivative ∂I/∂x turns a step jump into a sharp local extremum (positive peak for dark→bright, negative trough for bright→dark). Equivalently, the second derivative ∂²I/∂x² crosses zero right at the edge.',
  },
  {
    id: 7,
    q: 'Explain how noise affects this procedure.',
    a: 'Differentiation acts as a high-pass amplifier: small high-frequency noise ripples in I(x) produce huge positive/negative spikes in ∂I/∂x that completely drown out the true edge peak. The fix is to smooth with a Gaussian low-pass filter FIRST, then differentiate.',
  },
  {
    id: 8,
    q: 'Explain the differential property of convolution.',
    a: 'Because convolution is associative and linear, smoothing an image and then differentiating equals convolving the image ONCE with the pre-differentiated smoothing kernel: ∂/∂x (I * G_σ) = I * (∂G_σ/∂x). This saves one full pass over the image!',
  },
  {
    id: 9,
    q: 'Show how to compute the first derivative of an image intensity function along x and y.',
    a: 'Approximate ∂I/∂x and ∂I/∂y using finite differences: adjacent ([−1, 1] or [−1, 1]ᵀ) or central differences ([−½, 0, ½]), or combined smoothing+derivative filters like Prewitt, Sobel (G_x = [1,2,1]ᵀ[−1,0,1]), or Derivative of Gaussian (I * ∂G_σ/∂x and I * ∂G_σ/∂y). Then ‖∇I‖ = √(I_x² + I_y²) and θ = atan2(I_y, I_x).',
  },
  {
    id: 10,
    q: 'Explain why the Laplacian of Gaussian operator is useful.',
    a: 'LoG (∇²G_σ = ∂²G_σ/∂x² + ∂²G_σ/∂y²) is circularly symmetric (isotropic), so a SINGLE convolution detects edges in all orientations simultaneously (no separate x and y passes needed), with edges located precisely at zero-crossings.',
  },
  {
    id: 11,
    q: 'List the properties of smoothing and derivative filters.',
    a: 'Smoothing (low-pass) filters remove high frequencies, have all POSITIVE coefficients, and SUM TO 1 (preserving brightness in constant regions). Derivative (high-pass) filters highlight high-frequency contrast, have OPPOSITE SIGNS (+ and −), and SUM TO 0 (producing zero response in flat constant regions).',
  },
  {
    id: 12,
    q: 'Illustrate the Canny edge detection algorithm.',
    a: '(1) Convert to grayscale. (2) Convolve with x and y Derivatives of Gaussian (∂G_σ/∂x, ∂G_σ/∂y) and compute edge strength ‖∇I‖ and gradient direction θ. (3) Threshold ‖∇I‖ to zero out weak gradients. (4) Edge thinning via Non-Maxima Suppression (NMS) along the gradient direction θ to obtain 1-pixel-wide edges.',
  },
  {
    id: 13,
    q: 'Explain what non-maxima suppression is and how it is implemented.',
    a: 'After smoothing + thresholding, edges are still thick multi-pixel bands. NMS thins them to 1-pixel contours: at every pixel, follow its gradient direction θ (perpendicular to the edge), compare ‖∇I‖ against the two neighboring pixels along +θ and −θ, and keep the pixel (= 1) ONLY if it is a local maximum (greater than or equal to both neighbors); otherwise set it to 0.',
  },
];

export function Lec4FormulaAndQuiz({ onOpenLab }: { onOpenLab: (id: Lec4ModuleId) => void }) {
  const [openQ, setOpenQ] = useState<Record<number, boolean>>({ 1: true });
  const [mastered, setMastered] = useState<Record<number, boolean>>({});

  const masteredCount = Object.values(mastered).filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#92400e] text-xs font-bold">
          <BookOpen className="w-3.5 h-3.5" />
          Week 4 · Formula Sheet &amp; Slide 80 Understanding Check
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
          Lecture 04 Cheat Sheet &amp; All 13 “I Can…” Exam Checks
        </h2>
        <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
          Every core equation from Lecture 04 (Slides 1–80) followed by all <strong>13 Understanding Check questions</strong>{' '}
          from Slide 80 — test yourself before revealing each answer!
        </p>
      </div>

      {/* Formula Cards */}
      <div className="space-y-3">
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-stone-700 px-1">
          Core Equations (Click any card to jump to its interactive lab)
        </h3>
        <div className="grid grid-cols-1 gap-3.5">
          {L4_FORMULAS.map((f) => (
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

      {/* Slide 80 Understanding Check (All 13 Questions!) */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#15803d] flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4" /> Slide 80 · Official Understanding Check (13 Questions)
            </div>
            <p className="text-xs text-stone-500 mt-0.5">
              Try answering each question out loud first, then click to check your answer and mark “I can do this”.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#dcfce7] border border-[#86efac] text-[#15803d] text-xs font-extrabold">
            Mastered: {masteredCount} / {SLIDE80_QUESTIONS.length}
          </span>
        </div>

        <div className="space-y-2.5">
          {SLIDE80_QUESTIONS.map((item) => {
            const isOpen = !!openQ[item.id];
            const isDone = !!mastered[item.id];
            return (
              <div
                key={item.id}
                className={`rounded-xl border transition ${
                  isDone
                    ? 'bg-[#eef8f0] border-[#86efac]'
                    : 'bg-[#fbf8f1] border-[#e5decb]'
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
