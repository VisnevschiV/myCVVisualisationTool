import { useState } from 'react';
import { BookOpen, Search, ArrowUpRight, Star } from 'lucide-react';
import { MathTex } from '../components/MathTex';

export type ModuleId = 'extrinsics' | 'optics' | 'intrinsics' | 'perspective' | 'distortion' | 'digital' | 'formulas' | 'quiz';

interface FormulaEntry {
  id: string;
  title: string;
  category: 'Extrinsics' | 'Optics' | 'Intrinsics & Projection' | 'Perspective' | 'Distortion';
  slides: string;
  examHot?: boolean;
  tex: string;
  explanation: string;
  variables: string;
  labTarget: ModuleId;
}

const FORMULAS: FormulaEntry[] = [
  {
    id: 'extrinsic-transform',
    title: 'World-to-Camera Rigid Transformation',
    category: 'Extrinsics',
    slides: 'Slides 52, 64–65',
    examHot: true,
    tex: '{}_C P = R_{CW}\\,{}_W P + {}_C t_{CW} \\iff \\begin{bmatrix} X_c \\\\ Y_c \\\\ Z_c \\end{bmatrix} = \\begin{bmatrix} R_{CW} & {}_C t_{CW} \\end{bmatrix} \\begin{bmatrix} X_w \\\\ Y_w \\\\ Z_w \\\\ 1 \\end{bmatrix}',
    explanation:
      'Converts a 3D point from World coordinates {W} into Camera coordinates {C}. R_CW ∈ SO(3) is orthogonal (R^T R = I, det = +1).',
    variables: 'P_W = world point; P_C = camera point; R_CW = rotation from W to C; _C t_CW = translation vector.',
    labTarget: 'extrinsics',
  },
  {
    id: 'rcw-construction',
    title: 'Finding R_CW (Columns, Rows & Dot Products)',
    category: 'Extrinsics',
    slides: 'Slides 64–65 (VAMR Convention)',
    examHot: true,
    tex: 'R_{CW} = \\begin{bmatrix} {}_C\\hat{x}_W & {}_C\\hat{y}_W & {}_C\\hat{z}_W \\end{bmatrix} = R_{WC}^T, \\qquad (R_{CW})_{ij} = \\hat{e}_{C,i} \\cdot \\hat{e}_{W,j}',
    explanation:
      'Columns of R_CW are the World unit axes expressed in Camera frame {C}. Rows of R_CW are the Camera unit axes expressed in World frame {W}.',
    variables: 'ê_{C,i} = camera basis axes; ê_{W,j} = world basis axes; R_WC = camera orientation in world.',
    labTarget: 'extrinsics',
  },
  {
    id: 'ctcw-relation',
    title: 'How _C t_CW Is Taken (Inverse Pose Relation)',
    category: 'Extrinsics',
    slides: 'Slides 64–65 (VAMR Convention)',
    examHot: true,
    tex: '{}_C t_{CW} = -R_{CW}\\,{}_W t_{WC}, \\qquad T_{CW} = T_{WC}^{-1} = \\begin{bmatrix} R_{WC}^T & -R_{WC}^T\\,{}_W t_{WC} \\\\ \\mathbf{0}^T & 1 \\end{bmatrix}',
    explanation:
      '_C t_CW is the vector FROM Camera origin C TO World origin W, expressed in Camera axes. Negate the camera position in world (_W t_WC) and rotate it by R_CW!',
    variables: '_W t_WC = camera center position in World frame; _C t_CW = world origin position in Camera frame.',
    labTarget: 'extrinsics',
  },
  {
    id: 'thin-lens',
    title: 'Thin Lens Equation',
    category: 'Optics',
    slides: 'Slides 14–16',
    examHot: true,
    tex: '\\frac{1}{f} = \\frac{1}{Z} + \\frac{1}{e}, \\qquad \\frac{B}{A} = \\frac{e}{Z} = \\frac{e - f}{f}',
    explanation:
      'Derived from two pairs of similar triangles (central undeviated ray and focal-point ray). Any object point at distance Z satisfying this equation is sharply focused at distance e behind the lens.',
    variables: 'f = focal length; Z = object-to-lens distance; e = lens-to-sharp-image distance; A, B = object & image heights.',
    labTarget: 'optics',
  },
  {
    id: 'blur-circle',
    title: 'Blur Circle Radius & Sharpness Criterion',
    category: 'Optics',
    slides: 'Slides 18–19, 34',
    examHot: true,
    tex: 'R = \\frac{L\\delta}{2e}, \\qquad \\text{Sharp image iff } 2R < 1\\text{ pixel}',
    explanation:
      'Points not on the plane of sharp focus project to a disk of radius R on the sensor. Reducing aperture L or defocus offset δ shrinks R and increases Depth of Field.',
    variables: 'R = blur circle radius; L = aperture diameter; δ = |e_sensor − e| defocus distance; e = sharp focus distance.',
    labTarget: 'optics',
  },
  {
    id: 'pinhole-approx',
    title: 'Pinhole Approximation & Perspective Projection',
    category: 'Optics',
    slides: 'Slides 20–23, 53',
    examHot: true,
    tex: 'Z \\gg f \\implies e \\approx f \\implies x = -f\\frac{X}{Z} \\quad (\\text{virtual front plane: } x = f\\frac{X_c}{Z_c},\\; y = f\\frac{Y_c}{Z_c})',
    explanation:
      'When objects are far compared to focal length, 1/Z ≈ 0 so the focal plane approaches the focal point (e ≈ f). Placing the virtual image plane in front of C removes the minus sign (no flip).',
    variables: '(x, y) = continuous metric image-plane coordinates centered at principal point O.',
    labTarget: 'optics',
  },
  {
    id: 'fov',
    title: 'Field of View (FOV) & Focal Length Relation',
    category: 'Intrinsics & Projection',
    slides: 'Slides 35–36, 59',
    examHot: true,
    tex: '\\tan\\frac{\\theta}{2} = \\frac{W}{2f} \\iff f = \\frac{W}{2}\\left[\\tan\\frac{\\theta}{2}\\right]^{-1}, \\qquad \\theta_V = 2\\tan^{-1}\\frac{H}{2\\alpha_v}',
    explanation:
      'Smaller focal length gives a wider Field of View (wide-angle lens); larger focal length narrows FOV (telephoto lens). Same formula applies in pixels using W, H and α_u, α_v.',
    variables: 'θ = horizontal FOV; θ_V = vertical FOV; W, H = sensor width & height (in mm or pixels).',
    labTarget: 'intrinsics',
  },
  {
    id: 'pixel-conversion',
    title: 'Image Plane (x, y) to Pixel Coordinates (u, v)',
    category: 'Intrinsics & Projection',
    slides: 'Slides 54–55',
    tex: 'u = u_0 + k_u x = u_0 + \\frac{\\alpha_u X_c}{Z_c}, \\qquad v = v_0 + k_v y = v_0 + \\frac{\\alpha_v Y_c}{Z_c}',
    explanation:
      'Shifts the origin from the principal point O=(u₀, v₀) to the top-left corner (0,0) and converts metric units to pixels via α_u = k_u f and α_v = k_v f.',
    variables: '(u₀, v₀) = principal point in px; k_u, k_v = inverse pixel sizes (px/mm); α_u, α_v = focal lengths in pixels.',
    labTarget: 'intrinsics',
  },
  {
    id: 'full-projection',
    title: 'Full Perspective Projection Equation (Homogeneous Form)',
    category: 'Intrinsics & Projection',
    slides: 'Slides 56–57, 65, 73',
    examHot: true,
    tex: '\\lambda\\begin{bmatrix} u \\\\ v \\\\ 1 \\end{bmatrix} = K\\,[R \\mid T]\\begin{bmatrix} X_w \\\\ Y_w \\\\ Z_w \\\\ 1 \\end{bmatrix} = M\\begin{bmatrix} X_w \\\\ Y_w \\\\ Z_w \\\\ 1 \\end{bmatrix}, \\qquad K = \\begin{bmatrix} \\alpha_u & 0 & u_0 \\\\ 0 & \\alpha_v & v_0 \\\\ 0 & 0 & 1 \\end{bmatrix}',
    explanation:
      'Linearizes the nonlinear division by Z_c using homogeneous coordinates! Here λ = Z_c, K is the 3×3 intrinsic calibration matrix, [R|T] is 3×4 extrinsics, and M = K[R|T] is the 3×4 Projection Matrix.',
    variables: 'λ = Z_c (homogeneous depth scale); K = intrinsic matrix (modern sensors: skew K₁₂=0, α_u=α_v=α).',
    labTarget: 'intrinsics',
  },
  {
    id: 'normalized-coords',
    title: 'Unit-Plane Normalized Image Coordinates',
    category: 'Intrinsics & Projection',
    slides: 'Slides 66–68',
    examHot: true,
    tex: '\\begin{bmatrix} \\bar{u} \\\\ \\bar{v} \\\\ 1 \\end{bmatrix} = K^{-1}\\begin{bmatrix} u \\\\ v \\\\ 1 \\end{bmatrix} = \\begin{bmatrix} \\frac{u - u_0}{\\alpha} \\\\ \\frac{v - v_0}{\\alpha} \\\\ 1 \\end{bmatrix}, \\qquad \\lambda\\begin{bmatrix} \\bar{u} \\\\ \\bar{v} \\\\ 1 \\end{bmatrix} = \\begin{bmatrix} X_c \\\\ Y_c \\\\ Z_c \\end{bmatrix}',
    explanation:
      'Projects pixels onto a dimensionless virtual image plane with focal length = 1 and origin at principal point Ō=(0,0). Removes camera intrinsics so geometry depends only on 3D bearing rays.',
    variables: '(ū, v̄) = normalized image coordinates; K⁻¹ = inverse intrinsic matrix.',
    labTarget: 'intrinsics',
  },
  {
    id: 'reverse-backproj',
    title: 'Reverse Direction: Pixel → Ray → Camera → World (Needs R_CWᵀ!)',
    category: 'Intrinsics & Projection',
    slides: 'Goodnotes p. 2 • Slide 68',
    examHot: true,
    tex: '\\textcolor{#1d4ed8}{P_C} = \\textcolor{#1d4ed8}{Z_C}\\,\\textcolor{#b45309}{K^{-1}}\\textcolor{#7e22ce}{\\begin{bmatrix} u \\\\ v \\\\ 1 \\end{bmatrix}}, \\qquad \\textcolor{#15803d}{P_W} = R_{CW}^{\\mathbf{T}}(\\textcolor{#1d4ed8}{P_C} - \\textcolor{#c2410c}{t_{CW}})',
    explanation:
      'One pixel defines an infinite bearing ray K⁻¹[u,v,1]ᵀ; choosing depth Z_C picks a 3D point on that ray. Converting back to World coordinates requires the transpose R_CWᵀ (since R_CW⁻¹ = R_CWᵀ).',
    variables: 'Z_C = forward camera depth; R_CWᵀ = inverse rotation matrix.',
    labTarget: 'intrinsics',
  },
  {
    id: 'vanishing-point',
    title: 'Vanishing Point of Parallel 3D Lines',
    category: 'Perspective',
    slides: 'Slides 31, 61–63',
    examHot: true,
    tex: 'u_\\infty = u_0 + \\alpha\\frac{l}{n}, \\quad v_\\infty = v_0 + \\alpha\\frac{m}{n} \\iff \\lambda\\begin{bmatrix} u_\\infty \\\\ v_\\infty \\\\ 1 \\end{bmatrix} = K\\begin{bmatrix} l \\\\ m \\\\ n \\end{bmatrix}',
    explanation:
      'Taking s → ∞ along X=X₀+sl, Y=Y₀+sm, Z=Z₀+sn eliminates (X₀, Y₀, Z₀). All parallel lines with direction (l, m, n) intersect at the same vanishing point! If n=0, the vanishing point is at infinity.',
    variables: '(l, m, n) = 3D direction vector of the parallel lines (in camera frame).',
    labTarget: 'perspective',
  },
  {
    id: 'selfie-distortion',
    title: 'Selfie Nose Distortion Factor (2022 Exam)',
    category: 'Perspective',
    slides: 'Slides 25, 76',
    examHot: true,
    tex: '\\text{Distortion Factor} = \\frac{x_N / X_N}{x_E / X_E} = \\frac{f / Z_N}{f / Z_E} = \\frac{Z}{Z - \\Delta Z}',
    explanation:
      'Focal length f cancels out! Only increasing camera distance Z reduces perspective distortion. Increasing Z and f proportionally keeps subject size fixed while compressing background (Dolly Zoom).',
    variables: 'Z = distance to face/ears; ΔZ = nose protrusion toward camera; Z_N = Z − ΔZ.',
    labTarget: 'perspective',
  },
  {
    id: 'radial-distortion',
    title: 'Radial Lens Distortion (Pixel-Space 4-Step Model)',
    category: 'Distortion',
    slides: 'Goodnotes p. 3 • Slides 70–71',
    examHot: true,
    tex: 's = 1 + k_1 r^2 + k_2 r^4, \\qquad \\textcolor{#7e22ce}{\\begin{bmatrix} u_d \\\\ v_d \\end{bmatrix}} = \\textcolor{#b45309}{\\begin{bmatrix} u_0 \\\\ v_0 \\end{bmatrix}} + s\\begin{bmatrix} \\textcolor{#7e22ce}{u} - \\textcolor{#b45309}{u_0} \\\\ \\textcolor{#7e22ce}{v} - \\textcolor{#b45309}{v_0} \\end{bmatrix}',
    explanation:
      'Subtract center (u₀,v₀), compute r² = Δu² + Δv², scale the offset by s = 1 + k₁r² + k₂r⁴, and add (u₀,v₀) back. k₁ < 0 produces Barrel distortion; k₁ > 0 produces Pincushion distortion.',
    variables: '(u_d, v_d) = distorted pixel; k₁, k₂ = radial distortion coefficients; r = pixel radius from principal point.',
    labTarget: 'distortion',
  },
  {
    id: 'full-distortion',
    title: 'Complete Radial + Tangential Model & Compact Projection',
    category: 'Distortion',
    slides: 'Slides 72–73',
    tex: '\\begin{bmatrix} u_d \\\\ v_d \\end{bmatrix} = \\pi(P_W, K, k_1, R, T)',
    explanation:
      'Higher-order radial terms (k₂r⁴ + k₃r⁶) handle strong wide-angle distortion; tangential terms (k₄, k₅) model lens-sensor misalignment (typically tiny, < 0.2 px, and not memorized for exam).',
    variables: 'π(·) = shorthand notation for the complete world-to-distorted-pixel projection operator.',
    labTarget: 'distortion',
  },
];

interface FormulaSheetProps {
  onOpenLab: (id: ModuleId) => void;
}

export function FormulaSheet({ onOpenLab }: FormulaSheetProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [examOnly, setExamOnly] = useState(false);

  const categories = ['All', 'Extrinsics', 'Optics', 'Intrinsics & Projection', 'Perspective', 'Distortion'];

  const filtered = FORMULAS.filter((f) => {
    if (category !== 'All' && f.category !== category) return false;
    if (examOnly && !f.examHot) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return (
        f.title.toLowerCase().includes(q) ||
        f.explanation.toLowerCase().includes(q) ||
        f.variables.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#fcd34d] paper-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-amber-500/15 border border-[#fcd34d] text-[#b45309] text-xs font-semibold">
              <BookOpen className="w-3.5 h-3.5" />
              Lecture 02 Complete Cheat Sheet ({FORMULAS.length} Core Equations)
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              All Image Formation Formulas in One Place
            </h2>
            <p className="text-sm text-stone-700">
              Search, filter by exam-critical topics, or jump straight into the interactive visualization for any formula.
            </p>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search formulas (e.g. Rcw, blur circle, vanishing, FOV, distortion)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#f8f4ea] border border-[#e4dccb] text-sm text-stone-900 placeholder:text-stone-500 focus:outline-none focus:border-sky-500"
            />
          </div>
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#f8f4ea] border border-[#e4dccb] text-xs font-semibold text-[#b45309] cursor-pointer">
            <input
              type="checkbox"
              checked={examOnly}
              onChange={(e) => setExamOnly(e.target.checked)}
              className="accent-amber-400"
            />
            <Star className="w-3.5 h-3.5 fill-amber-400 text-[#b45309]" />
            Exam Must-Know Only
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                category === cat
                  ? 'bg-sky-500/20 text-[#1d4ed8] border border-[#93c5fd]'
                  : 'bg-[#f8f4ea] text-stone-500 border border-[#e4dccb] hover:text-stone-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Formula Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl border border-[#e4dccb] paper-card p-5 flex flex-col justify-between gap-3 hover:border-[#d6ccb6] transition"
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#f2ece0] text-[#1d4ed8]">
                    {item.category}
                  </span>
                  <span className="text-[11px] font-mono text-stone-500">{item.slides}</span>
                </div>
                {item.examHot && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 border border-[#fcd34d] text-[#b45309]">
                    <Star className="w-3 h-3 fill-amber-400" /> Exam Key
                  </span>
                )}
              </div>

              <h3 className="text-base font-bold text-stone-900">{item.title}</h3>

              <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] px-3 py-2.5">
                <MathTex tex={item.tex} display />
              </div>

              <p className="text-xs text-stone-700 leading-relaxed">{item.explanation}</p>
              <p className="text-[11px] text-stone-500 font-mono">{item.variables}</p>
            </div>

            <div className="pt-2 border-t border-[#e4dccb] flex justify-end">
              <button
                type="button"
                onClick={() => onOpenLab(item.labTarget)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1d4ed8] hover:text-[#1d4ed8] cursor-pointer"
              >
                Open Interactive Lab <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
