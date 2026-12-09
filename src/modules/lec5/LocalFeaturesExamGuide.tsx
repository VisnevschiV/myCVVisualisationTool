import { useState } from 'react';
import {
  Brain,
  CheckCircle2,
  XCircle,
  Sparkles,
  Crosshair,
  CircleDot,
  Cpu,
  ArrowRight,
  GraduationCap,
  ShieldCheck,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { ExpandableDerivation } from '../../components/NotebookPrimitives';

type FeatureFamily = 'corner' | 'blob' | 'learned';

interface ExamScenario {
  id: number;
  prompt: string;
  options: { id: FeatureFamily; label: string }[];
  correct: FeatureFamily;
  explanation: string;
}

const EXAM_SCENARIOS: ExamScenario[] = [
  {
    id: 1,
    prompt:
      'A lightweight racing drone runs Visual Odometry at 100 Hz on a low-power CPU with small frame-to-frame motion and almost no zoom change. You need pinpoint pixel localization.',
    options: [
      { id: 'corner', label: 'Handcrafted Corners (FAST / Shi-Tomasi / Harris)' },
      { id: 'blob', label: 'Handcrafted Blobs (SIFT / DoG)' },
      { id: 'learned', label: 'Learned Features (Deep CNN / Transformer)' },
    ],
    correct: 'corner',
    explanation:
      'Corners give the highest pixel-exact localization accuracy and run ultra-fast on a CPU without a GPU! Because consecutive 100 Hz frames have tiny scale/viewpoint changes, Harris/Shi-Tomasi/FAST work great.',
  },
  {
    id: 2,
    prompt:
      'You must stitch two mountain photos taken with different zoom levels (2× scale change) on a standard laptop CPU with no deep-learning GPU.',
    options: [
      { id: 'corner', label: 'Handcrafted Corners (Harris)' },
      { id: 'blob', label: 'Handcrafted Blobs (LoG / DoG / SIFT / SURF)' },
      { id: 'learned', label: 'Raw Template Matching (SSD)' },
    ],
    correct: 'blob',
    explanation:
      'Harris corners drop to ~18% repeatability at 2× scale! Multi-scale Blob detectors (LoG, DoG/SIFT, SURF) explicitly search across scale pyramids, giving strong scale invariance on CPU.',
  },
  {
    id: 3,
    prompt:
      'An autonomous car with an onboard GPU must match street landmarks between a sunny summer afternoon and a rainy winter night (extreme illumination + appearance shift).',
    options: [
      { id: 'corner', label: 'Handcrafted Corners (Harris / FAST)' },
      { id: 'blob', label: 'Handcrafted Blobs (DoG / SIFT)' },
      { id: 'learned', label: 'Learned Features (e.g., SuperPoint / LIFT / DISK)' },
    ],
    correct: 'learned',
    explanation:
      'Handcrafted gradient patterns break under extreme day-vs-night, seasonal, and severe viewpoint shifts. Learned features trained end-to-end on diverse conditions maintain far higher repeatability & matching accuracy when GPU compute is available!',
  },
  {
    id: 4,
    prompt:
      'Exam comparison: Between handcrafted Corners and handcrafted Blobs, which generally achieves higher exact pixel localization accuracy — and why?',
    options: [
      { id: 'corner', label: 'Corners — pinned to a sharp intersection of ≥ 2 edges' },
      { id: 'blob', label: 'Blobs — centered inside a broad bright/dark region' },
      { id: 'learned', label: 'Neither — flat sky patches localize best' },
    ],
    correct: 'corner',
    explanation:
      'Corners localize more accurately because shifting a corner patch by even 1 pixel in ANY direction triggers a sharp intensity change. A blob is a broader region (higher repeatability across scale, but its exact center can drift slightly under viewpoint change).',
  },
];

export function LocalFeaturesExamGuide() {
  const [selectedFamily, setSelectedFamily] = useState<FeatureFamily>('corner');
  const [answers, setAnswers] = useState<Record<number, FeatureFamily>>({});

  const correctCount = EXAM_SCENARIOS.filter((s) => answers[s.id] === s.correct).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f3e8ff] border border-[#d8b4fe] text-[#7e22ce] text-xs font-bold">
          <Brain className="w-3.5 h-3.5" />
          Week 5 · Slides 14–33 • Exam Theory Guide: Keypoints, Handcrafted &amp; Learned Features
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
          Good Features to Track: Handcrafted (Corners &amp; Blobs) vs. Learned Features
        </h2>
        <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
          Everything you need to answer Lecture 05’s core conceptual exam questions: why robots use keypoints,{' '}
          <strong>Repeatability vs. Distinctiveness</strong>, the exact pros/cons &amp; localization accuracy of{' '}
          <strong>Corners vs. Blobs vs. Learned Features</strong>, and interactive exam-style decision drills!
        </p>
      </div>

      {/* =====================================================================
          SECTION 1: WHY KEYPOINTS? + VO PIPELINE + APPLICATIONS (SLIDES 16–25)
         ===================================================================== */}
      <div className="paper-card rounded-2xl p-5 space-y-4">
        <div className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8]">
          1. Why Do We Need Keypoints? (Slides 16–25)
        </div>

        {/* Visual Odometry Flowchart (Slides 16–17) */}
        <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-4 space-y-2.5">
          <div className="text-xs font-bold text-stone-800">
            Visual Odometry (VO) Pipeline — Where Lecture 05 Fits:
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="px-3 py-1.5 rounded-lg bg-[#fffefb] border border-[#dcd2bc] text-stone-700">
              1. Image Sequence
            </span>
            <ArrowRight className="w-4 h-4 text-stone-400" />
            <span className="px-3 py-1.5 rounded-lg bg-[#dbeafe] border-2 border-[#1d4ed8] text-[#1d4ed8]">
              2. Feature Detection ★ (Today)
            </span>
            <ArrowRight className="w-4 h-4 text-stone-400" />
            <span className="px-3 py-1.5 rounded-lg bg-[#f3e8ff] border-2 border-[#7e22ce] text-[#7e22ce]">
              3. Feature Matching / Tracking ★
            </span>
            <ArrowRight className="w-4 h-4 text-stone-400" />
            <span className="px-3 py-1.5 rounded-lg bg-[#fffefb] border border-[#dcd2bc] text-stone-700">
              4. Motion Estimation (<MathTex tex="T_{k,k-1}" />)
            </span>
            <ArrowRight className="w-4 h-4 text-stone-400" />
            <span className="px-3 py-1.5 rounded-lg bg-[#fffefb] border border-[#dcd2bc] text-stone-700">
              5. Local Optimization
            </span>
          </div>
          <p className="text-xs text-stone-600 leading-relaxed">
            <strong>Goal of feature extraction (Slide 4):</strong> dramatically reduce data to process in later stages by
            discarding redundant flat pixels and keeping only informative points → lower bandwidth, memory, and compute!
          </p>
        </div>

        {/* Applications + Slide 25 Question */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-[#fbf8f1] border border-[#e5decb] p-3.5 space-y-1.5">
            <div className="font-extrabold text-stone-900">Other Major Keypoint Applications (Slide 18)</div>
            <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
              <li><strong>Visual Odometry &amp; SLAM:</strong> track robot motion <MathTex tex="T_{k,k-1}" /> across frames</li>
              <li><strong>Panorama stitching</strong> (e.g., AutoStitch) &amp; image alignment</li>
              <li><strong>3D reconstruction</strong> (Structure from Motion / triangulation)</li>
              <li><strong>Object recognition, place recognition &amp; database retrieval</strong> (Google Images, TinEye)</li>
            </ul>
          </div>
          <div className="rounded-xl bg-[#fef3c7]/60 border border-[#fcd34d] p-3.5 space-y-1.5">
            <div className="font-extrabold text-[#b45309]">Slide 25 Quick Exam Check!</div>
            <p className="text-stone-800 leading-relaxed">
              <em>“Once you match keypoints between two overlapping panorama photos, what image transformation aligns them?”</em>
            </p>
            <p className="text-stone-700 leading-relaxed">
              <strong>Answer:</strong> A <strong><MathTex tex="3\times 3" /> Homography <MathTex tex="H" /></strong>! Because a
              panorama is captured by a <strong>pure camera rotation</strong> (or viewing a distant/planar scene), corresponding
              pixels are related by <MathTex tex="p_2 \sim H p_1" /> with <MathTex tex="H = K_2 R_{21} K_1^{-1}" /> (remember Week 2!).
            </p>
          </div>
        </div>
      </div>

      {/* =====================================================================
          SECTION 2: REPEATABILITY vs DISTINCTIVENESS & CHALLENGES (SLIDES 26–30)
         ===================================================================== */}
      <div className="paper-card rounded-2xl p-5 space-y-4">
        <div className="text-xs font-extrabold uppercase tracking-wider text-[#15803d] flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4" /> 2. The Two Golden Exam Properties + What They Must Survive (Slides 26–30)
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
          <div className="rounded-xl bg-[#eef8f0] border-2 border-[#86efac] p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-[#15803d]">1. Repeatability</span>
              <span className="px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#15803d] text-[10px] font-bold">
                Property of the DETECTOR
              </span>
            </div>
            <p className="text-stone-700 leading-relaxed">
              Can the detector independently re-detect the <strong>exact same physical 3D point</strong> in both Image 1 and
              Image 2? If Image 1 picks points A, B, C and Image 2 picks totally different points D, E, F → <strong>no chance to match!</strong>
            </p>
          </div>

          <div className="rounded-xl bg-[#eff6ff] border-2 border-[#93c5fd] p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-[#1d4ed8]">2. Distinctiveness</span>
              <span className="px-2 py-0.5 rounded-full bg-[#dbeafe] text-[#1d4ed8] text-[10px] font-bold">
                Property of the DESCRIPTOR
              </span>
            </div>
            <p className="text-stone-700 leading-relaxed">
              A descriptor summarizes the pixel/gradient patch around a keypoint. <strong>Distinctive</strong> means that summary
              uniquely identifies the point from all other keypoints <strong>without ambiguity</strong> (unlike repetitive windows or flat sky!).
            </p>
          </div>
        </div>

        {/* Geometric vs Photometric Challenges (Slides 28–29) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3.5 space-y-1">
            <div className="font-extrabold text-stone-900">Geometric Changes (Slide 28)</div>
            <p className="text-stone-700 leading-relaxed">
              • <strong>Rotation</strong> (in-plane camera roll)<br />
              • <strong>Scale</strong> (zooming in/out or moving closer/farther)<br />
              • <strong>Viewpoint</strong> (3D perspective foreshortening / tilt)
            </p>
          </div>
          <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3.5 space-y-1">
            <div className="font-extrabold text-stone-900">Photometric Changes (Slide 29)</div>
            <p className="text-stone-700 leading-relaxed">
              • Small illumination changes are modeled as an <strong>affine intensity change</strong>:{' '}
              <MathTex tex="I'(x,y) = \alpha I(x,y) + \beta" /> (contrast gain <MathTex tex="\alpha" /> + brightness offset <MathTex tex="\beta" />).<br />
              • Larger real-world changes include shadows, nonlinear gamma, and day/night shifts.
            </p>
          </div>
        </div>
      </div>

      {/* =====================================================================
          SECTION 3: HANDCRAFTED (CORNERS & BLOBS) vs LEARNED FEATURES (SLIDE 33!)
         ===================================================================== */}
      <div className="paper-card rounded-2xl p-5 space-y-5">
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#7e22ce]">
            3. Slide 33 &amp; Slide 62 Q5 · Local Feature Detection Taxonomy
          </div>
          <h3 className="text-lg font-extrabold text-stone-900 mt-0.5">
            Handcrafted Features (Corners &amp; Blobs) vs. Learned Features
          </h3>
          <p className="text-xs text-stone-600 mt-0.5">
            Click any of the three categories below to inspect its visual signature, examples, localization accuracy, pros, cons, and exam takeaway.
          </p>
        </div>

        {/* 3 Interactive Family Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'corner' as FeatureFamily,
                badge: 'Handcrafted #1',
                title: 'Corner Features',
                examples: 'Harris, Shi-Tomasi, SUSAN, FAST',
                icon: Crosshair,
                activeCls: 'border-[#15803d] bg-[#eef8f0] ring-2 ring-[#15803d]/15',
                iconCls: 'text-[#15803d]',
              },
              {
                id: 'blob' as FeatureFamily,
                badge: 'Handcrafted #2',
                title: 'Blob Features',
                examples: 'LoG, DoG (SIFT), SURF, MSER, CenSurE, KAZE, AKAZE',
                icon: CircleDot,
                activeCls: 'border-[#1d4ed8] bg-[#eff6ff] ring-2 ring-[#1d4ed8]/15',
                iconCls: 'text-[#1d4ed8]',
              },
              {
                id: 'learned' as FeatureFamily,
                badge: 'Deep Learning',
                title: 'Learned Features',
                examples: 'LIFT, SuperPoint, D2-Net, R2D2, DISK, ALIKED',
                icon: Cpu,
                activeCls: 'border-[#7e22ce] bg-[#faf5ff] ring-2 ring-[#7e22ce]/15',
                iconCls: 'text-[#7e22ce]',
              },
            ]
          ).map((card) => {
            const Icon = card.icon;
            const isAct = selectedFamily === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setSelectedFamily(card.id)}
                className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer space-y-1.5 ${
                  isAct ? card.activeCls : 'border-[#e5decb] bg-[#fbf8f1] hover:bg-[#fffefb]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
                    {card.badge}
                  </span>
                  <Icon className={`w-4 h-4 ${card.iconCls}`} />
                </div>
                <div className="text-sm font-extrabold text-stone-900">{card.title}</div>
                <div className="text-[11px] text-stone-600 leading-snug">{card.examples}</div>
              </button>
            );
          })}
        </div>

        {/* Detailed Visual + Exam Breakdown for Selected Family */}
        <div className="rounded-2xl border border-[#dfd7c6] bg-[#fdfbf5] p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Clean SVG Sketch of What It Detects */}
          <div className="lg:col-span-4 flex flex-col items-center gap-2">
            <svg viewBox="0 0 180 140" className="w-full max-w-[220px] rounded-xl border border-[#e5decb]" style={{ backgroundColor: '#fdfbf5' }}>
              <rect x={0} y={0} width={180} height={140} fill="#fdfbf5" />
              {selectedFamily === 'corner' && (
                <>
                  {/* Sharp 90-deg building corner + shifts in all directions */}
                  <rect x={78} y={58} width={80} height={66} fill="#1e293b" rx={2} />
                  <rect x={54} y={34} width={48} height={48} fill="rgba(21,128,61,0.14)" stroke="#15803d" strokeWidth={2} />
                  <circle cx={78} cy={58} r={5} fill="#15803d" stroke="#fffefb" strokeWidth={2} />
                  {/* 4 shift arrows */}
                  <line x1={78} y1={46} x2={78} y2={24} stroke="#c2410c" strokeWidth={1.8} />
                  <line x1={90} y1={58} x2={112} y2={58} stroke="#c2410c" strokeWidth={1.8} />
                  <line x1={78} y1={70} x2={78} y2={92} stroke="#c2410c" strokeWidth={1.8} />
                  <line x1={66} y1={58} x2={44} y2={58} stroke="#c2410c" strokeWidth={1.8} />
                  <text x={90} y={132} textAnchor="middle" fontSize={9.5} fill="#15803d" fontWeight={800}>
                    Sharp intersection: changes in ALL directions!
                  </text>
                </>
              )}
              {selectedFamily === 'blob' && (
                <>
                  {/* Localized dark/bright contrasting circular regions of different scales */}
                  <circle cx={56} cy={66} r={22} fill="#1e293b" />
                  <circle cx={56} cy={66} r={28} fill="none" stroke="#1d4ed8" strokeWidth={2} strokeDasharray="4 3" />
                  <circle cx={56} cy={66} r={3.5} fill="#1d4ed8" />

                  <circle cx={126} cy={54} r={12} fill="#1e293b" />
                  <circle cx={126} cy={54} r={17} fill="none" stroke="#1d4ed8" strokeWidth={2} strokeDasharray="4 3" />
                  <circle cx={126} cy={54} r={3} fill="#1d4ed8" />

                  <circle cx={116} cy={96} r={8} fill="#1e293b" />
                  <circle cx={116} cy={96} r={12} fill="none" stroke="#1d4ed8" strokeWidth={2} strokeDasharray="4 3" />
                  <text x={90} y={132} textAnchor="middle" fontSize={9.5} fill="#1d4ed8" fontWeight={800}>
                    Contrasting regions detected across SCALES!
                  </text>
                </>
              )}
              {selectedFamily === 'learned' && (
                <>
                  {/* Neural network heatmap firing on semantic repeatable structures */}
                  <rect x={16} y={24} width={54} height={84} rx={6} fill="#f1f5f9" stroke="#94a3b8" strokeWidth={1.5} />
                  <path d="M 24 94 L 38 44 L 54 66 L 64 52" fill="none" stroke="#334155" strokeWidth={2.2} />
                  <circle cx={38} cy={44} r={4} fill="#7e22ce" />
                  <circle cx={54} cy={66} r={4} fill="#7e22ce" />

                  {/* CNN/Transformer block */}
                  <rect x={82} y={42} width={38} height={48} rx={6} fill="#f3e8ff" stroke="#7e22ce" strokeWidth={2} />
                  <text x={101} y={63} textAnchor="middle" fontSize={9} fill="#7e22ce" fontWeight={800}>Trained</text>
                  <text x={101} y={76} textAnchor="middle" fontSize={9} fill="#7e22ce" fontWeight={800}>Model</text>

                  {/* Output repeatable keypoints + learned descriptors */}
                  <rect x={132} y={28} width={36} height={76} rx={6} fill="#eef8f0" stroke="#15803d" strokeWidth={1.6} />
                  <circle cx={146} cy={48} r={4.5} fill="#15803d" />
                  <circle cx={158} cy={70} r={4.5} fill="#15803d" />
                  <circle cx={144} cy={88} r={4.5} fill="#15803d" />
                  <text x={90} y={132} textAnchor="middle" fontSize={9.5} fill="#7e22ce" fontWeight={800}>
                    Learns corners, blobs OR custom patterns end-to-end!
                  </text>
                </>
              )}
            </svg>
          </div>

          {/* Structured Exam Details */}
          <div className="lg:col-span-8 space-y-3 text-xs">
            {selectedFamily === 'corner' && (
              <>
                <div className="font-extrabold text-sm text-[#15803d]">
                  Handcrafted Corner Features (Harris, Shi-Tomasi, SUSAN, FAST)
                </div>
                <p className="text-stone-700 leading-relaxed">
                  <strong>Definition (Slide 33):</strong> A patch that <strong>changes strongly under small shifts in every direction</strong>{' '}
                  (intersection of two or more edges).
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-3 space-y-1">
                    <div className="font-extrabold text-[#15803d] flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Pros &amp; Localization
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                      <li><strong>Very high localization accuracy</strong> (pinpoint corner vertex!)</li>
                      <li>Fast to compute on CPU (no GPU or training data needed)</li>
                      <li>Rotation invariant &amp; mathematically transparent</li>
                    </ul>
                  </div>
                  <div className="rounded-xl bg-[#fff1f2] border border-[#fda4af] p-3 space-y-1">
                    <div className="font-extrabold text-[#be123c] flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" /> Cons
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                      <li><strong>NOT scale invariant</strong> (Harris drops to ~18% at 2× zoom!)</li>
                      <li>Lower distinctiveness on repetitive man-made grids</li>
                      <li>Breaks under extreme viewpoint or day/night lighting shifts</li>
                    </ul>
                  </div>
                </div>
              </>
            )}

            {selectedFamily === 'blob' && (
              <>
                <div className="font-extrabold text-sm text-[#1d4ed8]">
                  Handcrafted Blob Features (LoG, DoG / SIFT, SURF, MSER, CenSurE, KAZE, AKAZE)
                </div>
                <p className="text-stone-700 leading-relaxed">
                  <strong>Definition (Slide 33):</strong> A <strong>localized bright or dark region</strong> contrasting
                  with its surroundings (detected across multiple smoothing scales via image pyramids, covered in depth in Lecture 06!).
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#eff6ff] border border-[#93c5fd] p-3 space-y-1">
                    <div className="font-extrabold text-[#1d4ed8] flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Pros
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                      <li><strong>Scale invariant!</strong> Finds the same blob even after large zoom changes</li>
                      <li>Higher repeatability across scale &amp; moderate viewpoint shifts than corners</li>
                      <li>Very distinctive when paired with gradient histograms (e.g., SIFT)</li>
                    </ul>
                  </div>
                  <div className="rounded-xl bg-[#fff1f2] border border-[#fda4af] p-3 space-y-1">
                    <div className="font-extrabold text-[#be123c] flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" /> Cons &amp; Localization
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                      <li><strong>Lower exact localization accuracy</strong> than sharp corners (center of a fuzzy blob can drift slightly)</li>
                      <li>Heavier computation than FAST/Harris (multi-scale pyramids)</li>
                      <li>Still relies on fixed handcrafted gradients (struggles day vs. night)</li>
                    </ul>
                  </div>
                </div>
              </>
            )}

            {selectedFamily === 'learned' && (
              <>
                <div className="font-extrabold text-sm text-[#7e22ce]">
                  Learned Features (LIFT, SuperPoint, D2-Net, R2D2, DISK, ALIKED)
                </div>
                <p className="text-stone-700 leading-relaxed">
                  <strong>Definition (Slide 33):</strong> Image locations (and descriptors) selected by a{' '}
                  <strong>trained machine-learning model</strong> directly optimized for repeatable detection and reliable
                  matching. A learned detector may fire on corners, blobs, <em>or</em> semantic/textured patterns that handcrafted formulas miss!
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#faf5ff] border border-[#d8b4fe] p-3 space-y-1">
                    <div className="font-extrabold text-[#7e22ce] flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Pros
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                      <li>Far superior repeatability &amp; matching under <strong>extreme lighting (day/night), weather, and viewpoint changes</strong></li>
                      <li>Jointly optimizes detector + descriptor for end-to-end matching accuracy</li>
                      <li>High localization accuracy (sub-pixel heatmap heads) even in low-texture scenes</li>
                    </ul>
                  </div>
                  <div className="rounded-xl bg-[#fff1f2] border border-[#fda4af] p-3 space-y-1">
                    <div className="font-extrabold text-[#be123c] flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" /> Cons
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                      <li>Needs a <strong>GPU / neural accelerator</strong> for real-time frame rates (heavy on tiny CPUs)</li>
                      <li>Requires large training datasets (or self-supervised homographic adaptation)</li>
                      <li>Can degrade under <strong>domain shift</strong> (e.g., thermal/medical/underwater images unlike training data) &amp; less interpretable</li>
                    </ul>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Master Side-by-Side Exam Comparison Table! */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#dfd7c6] text-stone-500">
                <th className="py-2 pr-3">Feature Type</th>
                <th className="py-2 pr-3">How It Works</th>
                <th className="py-2 pr-3">Localization Accuracy</th>
                <th className="py-2 pr-3">Scale &amp; Lighting Robustness</th>
                <th className="py-2 pr-3">Speed / Hardware</th>
                <th className="py-2">Key Examples</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efe9dc]">
              <tr
                onClick={() => setSelectedFamily('corner')}
                className={`cursor-pointer ${selectedFamily === 'corner' ? 'bg-[#eef8f0]' : 'hover:bg-[#f8f4ea]'}`}
              >
                <td className="py-2 pr-3 font-extrabold text-[#15803d]">Handcrafted: Corners</td>
                <td className="py-2 pr-3">Strong intensity change in all shift directions</td>
                <td className="py-2 pr-3 font-bold text-[#15803d]">★★★ Very High</td>
                <td className="py-2 pr-3 text-[#be123c]">Rot ✓ · Scale ✗ · Extreme light ✗</td>
                <td className="py-2 pr-3 font-semibold">Very Fast (CPU)</td>
                <td className="py-2 font-mono text-[11px]">Harris, Shi-Tomasi, SUSAN, FAST</td>
              </tr>
              <tr
                onClick={() => setSelectedFamily('blob')}
                className={`cursor-pointer ${selectedFamily === 'blob' ? 'bg-[#eff6ff]' : 'hover:bg-[#f8f4ea]'}`}
              >
                <td className="py-2 pr-3 font-extrabold text-[#1d4ed8]">Handcrafted: Blobs</td>
                <td className="py-2 pr-3">Contrasting bright/dark region across scales</td>
                <td className="py-2 pr-3 font-bold text-[#b45309]">★★ Moderate–High</td>
                <td className="py-2 pr-3 text-[#15803d]">Rot ✓ · Scale ✓ · Extreme light ✗</td>
                <td className="py-2 pr-3">Medium (CPU pyramid)</td>
                <td className="py-2 font-mono text-[11px]">LoG, DoG (SIFT), SURF, MSER, AKAZE</td>
              </tr>
              <tr
                onClick={() => setSelectedFamily('learned')}
                className={`cursor-pointer ${selectedFamily === 'learned' ? 'bg-[#faf5ff]' : 'hover:bg-[#f8f4ea]'}`}
              >
                <td className="py-2 pr-3 font-extrabold text-[#7e22ce]">Learned Features</td>
                <td className="py-2 pr-3">Trained neural net selects repeatable locations + descriptors</td>
                <td className="py-2 pr-3 font-bold text-[#15803d]">★★★ High</td>
                <td className="py-2 pr-3 text-[#15803d]">Rot/Scale/Day-Night/Viewpoint ✓✓</td>
                <td className="py-2 pr-3 text-[#c2410c]">Needs GPU for real-time</td>
                <td className="py-2 font-mono text-[11px]">LIFT, SuperPoint, R2D2, DISK</td>
              </tr>
            </tbody>
          </table>
        </div>

        <ExpandableDerivation title="Exam Bonus Note: Handcrafted vs. Learned — When Should a Robotics Engineer Still Use Handcrafted Features?">
          <p>
            Exams love asking for engineering trade-offs rather than saying “deep learning always wins!” Even today,
            handcrafted detectors (like <strong>FAST / Shi-Tomasi</strong> in SVO or ORB-SLAM) are preferred when:
          </p>
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Compute &amp; power are tiny</strong> (e.g., micro-drones running 100+ Hz VO on an ARM CPU with no GPU).</li>
            <li><strong>Zero domain-shift risk is required</strong> (e.g., Mars rovers, underwater, or novel cameras where a neural network trained on Earth streets might hallucinate or fail).</li>
            <li><strong>High frame-rate tracking</strong> means consecutive frames barely change in scale or lighting, so simple corners already achieve &gt;95% repeatability!</li>
          </ul>
          <p className="pt-1">
            Conversely, <strong>Learned features</strong> shine in <strong>wide-baseline relocalization, loop closure, day-to-night matching, and severe viewpoint changes</strong> when GPU/NPU compute is available.
          </p>
        </ExpandableDerivation>
      </div>

      {/* =====================================================================
          SECTION 4: INTERACTIVE EXAM SCENARIO DRILL (SELF-TEST!)
         ===================================================================== */}
      <div className="paper-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#b45309] flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4" /> 4. Quick Exam Scenario Self-Test (Pick the Right Feature Family!)
            </div>
            <p className="text-xs text-stone-500 mt-0.5">
              Practice choosing between Handcrafted Corners, Handcrafted Blobs, and Learned Features like on the exam.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#dcfce7] border border-[#86efac] text-[#15803d] text-xs font-extrabold">
            Score: {correctCount} / {EXAM_SCENARIOS.length}
          </span>
        </div>

        <div className="space-y-3">
          {EXAM_SCENARIOS.map((sc) => {
            const picked = answers[sc.id];
            const isRight = picked === sc.correct;
            return (
              <div
                key={sc.id}
                className="rounded-xl border border-[#e5decb] bg-[#fbf8f1] p-4 space-y-2.5 text-xs"
              >
                <div className="font-extrabold text-stone-900 leading-snug">
                  <span className="text-[#b45309] mr-1.5">Scenario {sc.id}:</span>
                  {sc.prompt}
                </div>
                <div className="flex flex-wrap gap-2">
                  {sc.options.map((opt) => {
                    const isPicked = picked === opt.id;
                    const showCorrect = picked !== undefined && opt.id === sc.correct;
                    const showWrong = isPicked && opt.id !== sc.correct;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [sc.id]: opt.id }))}
                        className={`px-3 py-1.5 rounded-lg border font-bold transition cursor-pointer ${
                          showCorrect
                            ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]'
                            : showWrong
                              ? 'bg-[#ffe4e6] border-[#be123c] text-[#be123c]'
                              : 'bg-[#fffefb] border-[#dcd2bc] text-stone-700 hover:bg-[#f5efe2]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {picked !== undefined && (
                  <div
                    className={`rounded-lg p-2.5 leading-relaxed flex items-start gap-2 ${
                      isRight
                        ? 'bg-[#eef8f0] text-[#15803d] border border-[#86efac]'
                        : 'bg-[#fff7ed] text-[#c2410c] border border-[#fdba74]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      <strong>{isRight ? 'Correct! ' : 'Not quite — '}</strong>
                      {sc.explanation}
                    </span>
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
