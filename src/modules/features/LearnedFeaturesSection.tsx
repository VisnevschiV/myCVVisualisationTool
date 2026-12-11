import { useState } from 'react';
import {
  Brain,
  Cpu,
  Layers,
  Table2,
  Sparkles,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';

type ArchTab = 'lift' | 'superpoint';

// Exact Slide 84 Master Recap Table
const SLIDE84_TABLE = [
  {
    detector: 'Harris',
    family: 'Corner',
    locAcc: '++++',
    descriptors: 'Patch, ZNCC, Census, BRIEF, ORB, SIFT',
    efficiency: '+++',
    reloc: '++ (with patch)',
    highlight: false,
  },
  {
    detector: 'Shi-Tomasi',
    family: 'Corner',
    locAcc: '++++',
    descriptors: 'Patch, ZNCC, Census, BRIEF, ORB, SIFT',
    efficiency: '+++',
    reloc: '++ (with patch)',
    highlight: false,
  },
  {
    detector: 'FAST',
    family: 'Corner',
    locAcc: '++++',
    descriptors: 'Patch, BRIEF, ORB, BRISK, FREAK',
    efficiency: '+++++ (<3 ms!)',
    reloc: '+++ (with ORB/BRISK)',
    highlight: false,
  },
  {
    detector: 'SIFT',
    family: 'Blob (DoG)',
    locAcc: '+++',
    descriptors: 'SIFT (128-D HOG), LIFT',
    efficiency: '++ (30 FPS CPU)',
    reloc: '+++++',
    highlight: true,
  },
  {
    detector: 'SURF',
    family: 'Blob (Box)',
    locAcc: '+++',
    descriptors: 'SURF (64-D / 128-D)',
    efficiency: '+++',
    reloc: '++++',
    highlight: false,
  },
  {
    detector: 'SuperPoint',
    family: 'Learned CNN',
    locAcc: '++',
    descriptors: 'SuperPoint (256-D learned)',
    efficiency: '+ (needs GPU)',
    reloc: '+++++ (best day/night!)',
    highlight: true,
  },
];

const SUPERPOINT_STAGES = [
  {
    step: 1,
    title: 'Stage 1: Synthetic Pre-Training (MagicPoint)',
    desc: 'Train base detector on simple rendered 2D synthetic shapes (triangles, cubes, checkerboards, stars) where exact ground-truth corner coordinates are 100% known without any human labeling!',
  },
  {
    step: 2,
    title: 'Stage 2: Homographic Adaptation (Self-Supervised Real Labels)',
    desc: 'Take unlabeled real-world images, warp each image with K random homographies H₁…H_K, run MagicPoint on every warped copy, unwarp the detections back, and aggregate them into super-clean pseudo-ground-truth keypoints!',
  },
  {
    step: 3,
    title: 'Stage 3: Joint End-to-End Training (Shared Encoder + 2 Decoders)',
    desc: 'Train ONE shared VGG-style encoder feeding BOTH the Interest Point Decoder and the 256-D Descriptor Decoder simultaneously using known homography correspondences between warped image pairs!',
  },
];

const EXAM_SCENARIOS = [
  {
    q: 'Micro-drone with NO GPU doing fast frame-to-frame Visual Odometry in bright daylight (tiny viewpoint change).',
    choices: ['FAST + ORB (or Harris + Patch)', 'SuperPoint (GPU CNN)', 'Exhaustive N²S Multi-Scale Patch'],
    answer: 0,
    why: 'Corners (FAST / Harris) deliver the highest localization accuracy (++++) and ultra-high CPU efficiency (<3 ms for FAST!), while tiny frame-to-frame motion does not need heavy scale/viewpoint invariance.',
  },
  {
    q: 'Loop closure & relocalization from a 45° rotated viewpoint at 2× different distance on CPU.',
    choices: ['Harris + BRIEF', 'SIFT (or BRISK / FREAK)', 'FAST + Raw Patch SSD'],
    answer: 1,
    why: 'BRIEF is NOT scale or rotation invariant, and Harris collapses (~18%) at 2× zoom. SIFT (and BRISK/FREAK) are BOTH rotation & scale invariant with +++++ relocalization power!',
  },
  {
    q: 'Place recognition across extreme day-to-night illumination & winter-to-summer changes on a robot with an onboard GPU.',
    choices: ['FAST + BRIEF', 'SURF', 'SuperPoint (or LIFT)'],
    answer: 2,
    why: 'Learned descriptors (LIFT, SuperPoint) trained with severe lighting/homography augmentation dramatically outperform handcrafted gradients under extreme day-night changes (LIFT: 98.5 vs SIFT 34.1 matches on DTU!).',
  },
  {
    q: 'Exam theory check: How do LIFT and SuperPoint differ architecturally, and what is SuperPoint’s exact trade-off on Slide 83?',
    choices: [
      'LIFT = 3 disjoint CNNs; SuperPoint = 1 joint encoder + 2 decoders (detector slightly less accurate ++, descriptor outperforms both, slower)',
      'LIFT = 1 joint CNN; SuperPoint = 3 disjoint CNNs (faster than FAST on CPU)',
      'Both are supervised with manual human corner clicks on 1M photos',
    ],
    answer: 0,
    why: 'Exact Slide 81–83 distinction: LIFT trains 3 separate CNNs via SfM; SuperPoint uses 1 shared encoder + 2 decoders trained via Homographic Adaptation (self-supervised!). SuperPoint’s detector is slightly less sharp (++), its descriptor beats SIFT & LIFT, and it is slower without GPU.',
  },
];

export function LearnedFeaturesSection() {
  const [arch, setArch] = useState<ArchTab>('lift');
  const [spStage, setSpStage] = useState(1);
  const [picked, setPicked] = useState<Record<number, number>>({});

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-6 space-y-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#f3e8ff] border border-[#d8b4fe] text-[#7e22ce] text-[11px] font-bold mb-2">
            Part 1 (Slides 31–33) + Part 2 (Slides 81–84) • Feature Family #3
          </div>
          <h2 className="text-2xl font-extrabold text-stone-900">
            4. Learned Features — LIFT, SuperPoint &amp; The Master Comparison
          </h2>
          <p className="text-sm text-stone-600 mt-1 max-w-3xl leading-relaxed">
            Handcrafted gradients (Harris, SIFT, SURF) rely on fixed mathematical rules — they struggle under{' '}
            <strong>extreme day-to-night lighting, harsh shadows, seasonal changes, or drastic viewpoint jumps</strong>.
            <strong> Learned features</strong> replace hand-engineered filters with neural networks trained <strong>self-supervised</strong> (no manual corner clicking!) to pick repeatable points and maximally discriminative descriptors!
          </p>
        </div>

        {/* Why Learned vs When Handcrafted Still Wins */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-[#faf5ff] border border-[#d8b4fe] p-3.5 space-y-1">
            <div className="font-extrabold text-[#7e22ce]">Where Learned Features Dominate</div>
            <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
              <li><strong>Extreme illumination:</strong> day-to-night, backlight, indoor/outdoor glare (LIFT gets <strong>98.5 vs. SIFT’s 34.1</strong> avg matches on DTU!).</li>
              <li><strong>Wide-baseline loop closure &amp; relocalization (+++++):</strong> learns semantic context around keypoints, not just local 16×16 edges.</li>
              <li>Modern successors mentioned in Lecture 05 Slide 33: <strong>R2D2</strong> (joint repeatability + reliability) &amp; <strong>DISK</strong> (RL end-to-end matching).</li>
            </ul>
          </div>
          <div className="rounded-xl bg-[#fff8f1] border border-[#fed7aa] p-3.5 space-y-1">
            <div className="font-extrabold text-[#c2410c]">Where Handcrafted Features STILL Beat Learned</div>
            <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
              <li><strong>No GPU / Micro-drone CPU:</strong> FAST runs in &lt;3 ms on CPU; CNNs need a GPU for real-time speed.</li>
              <li><strong>Sub-pixel localization accuracy:</strong> Corners (<code className="font-mono font-bold">++++</code>) &amp; SIFT (<code className="font-mono font-bold">+++</code>) localize sharper than SuperPoint (<code className="font-mono font-bold">++</code>, 8× downsampled grid!).</li>
              <li><strong>Domain shift:</strong> Handcrafted math never fails just because an environment (e.g. underwater/Mars/thermal) wasn’t in training data!</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Interactive Deep Dive: LIFT vs. SuperPoint Architecture & Training Process */}
      <div className="paper-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <Brain className="w-5 h-5 text-[#7e22ce]" />
            Step-by-Step Architecture &amp; Training: LIFT vs. SuperPoint (Slides 81–83)
          </h3>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setArch('lift')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                arch === 'lift'
                  ? 'bg-[#7e22ce] text-white border-[#7e22ce] shadow-sm'
                  : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
              }`}
            >
              LIFT (2016) — 3 Disjoint CNNs
            </button>
            <button
              type="button"
              onClick={() => setArch('superpoint')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                arch === 'superpoint'
                  ? 'bg-[#1d4ed8] text-white border-[#1d4ed8] shadow-sm'
                  : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
              }`}
            >
              SuperPoint (2018) — 1 Joint Shared CNN
            </button>
          </div>
        </div>

        {/* LIFT VIEW */}
        {arch === 'lift' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#d8b4fe] bg-[#faf5ff] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-extrabold text-[#7e22ce]">
                  LIFT — Learned Invariant Feature Transform (Yi et al., ECCV 2016 • Slides 81–82)
                </div>
                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded bg-[#f3e8ff] text-[#7e22ce]">
                  Self-Supervised via SfM • 3 Separate Networks
                </span>
              </div>

              {/* Clean Pipeline Diagram */}
              <div className="grid grid-cols-1 md:grid-cols-5 gap-2 items-center text-xs">
                <div className="rounded-xl bg-[#fffefb] border border-[#d8b4fe] p-3 text-center">
                  <div className="font-extrabold text-stone-900">Input Patch</div>
                  <div className="text-[10.5px] text-stone-500 mt-0.5">Multi-scale image region</div>
                </div>
                <div className="rounded-xl bg-[#dcfce7] border border-[#86efac] p-3 text-center">
                  <div className="font-extrabold text-[#15803d]">1. Detector CNN</div>
                  <div className="text-[10.5px] text-stone-700 mt-0.5">Outputs score map → soft-argmax peak (x, y)</div>
                </div>
                <div className="rounded-xl bg-[#dbeafe] border border-[#93c5fd] p-3 text-center">
                  <div className="font-extrabold text-[#1d4ed8]">2. Orientation CNN</div>
                  <div className="text-[10.5px] text-stone-700 mt-0.5">Predicts angle θ → Spatial Transformer derotates</div>
                </div>
                <div className="rounded-xl bg-[#f3e8ff] border border-[#c084fc] p-3 text-center">
                  <div className="font-extrabold text-[#7e22ce]">3. Descriptor CNN</div>
                  <div className="text-[10.5px] text-stone-700 mt-0.5">Maps derotated patch → 128-D float vector!</div>
                </div>
                <div className="rounded-xl bg-[#fef3c7] border border-[#fcd34d] p-3 text-center">
                  <div className="font-extrabold text-[#b45309]">DTU Result</div>
                  <div className="text-[11px] font-mono font-bold text-[#92400e] mt-0.5">98.5 vs 34.1 SIFT!</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
                <div className="rounded-lg bg-[#fffefb] border border-[#e9d5ff] p-3 space-y-1">
                  <div className="font-bold text-stone-900">How LIFT Is Trained Without Manual Labels</div>
                  <p className="text-stone-700 leading-relaxed">
                    Run classical <strong>Structure from Motion (SfM)</strong> offline on tourist photo collections (same landmarks across different seasons/times of day!). Surviving 3D-verified SIFT tracks give positive/negative patch pairs with <strong>randomized illumination</strong> — then train Descriptor → Orientation → Detector sequentially (backwards) so all 3 stay differentiable!
                  </p>
                </div>
                <div className="rounded-lg bg-[#fffefb] border border-[#e9d5ff] p-3 space-y-1">
                  <div className="font-bold text-[#c2410c]">Main Limitation of LIFT (Motivates SuperPoint!)</div>
                  <p className="text-stone-700 leading-relaxed">
                    Because LIFT runs <strong>3 separate patch-based CNNs</strong> sequentially (still relying on a multi-scale pyramid and per-patch cropping), it cannot share feature maps across the whole image — making inference slower and still anchored to SfM/SIFT training biases.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SUPERPOINT VIEW */}
        {arch === 'superpoint' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#93c5fd] bg-[#f4f8ff] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-extrabold text-[#1d4ed8]">
                  SuperPoint — Self-Supervised Interest Point Detection &amp; Description (DeTone et al., CVPRW 2018 • Slide 83)
                </div>
                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded bg-[#dbeafe] text-[#1d4ed8]">
                  1 Shared Encoder • Full-Image Single Pass
                </span>
              </div>

              {/* Architecture Visual */}
              <div className="grid grid-cols-1 md:grid-cols-[1fr_1.2fr_1.4fr] gap-3 items-center text-xs">
                <div className="rounded-xl bg-[#fffefb] border border-[#bfdbfe] p-3.5 text-center space-y-1">
                  <div className="font-extrabold text-stone-900">Full Grayscale Image</div>
                  <div className="font-mono text-[11px] text-stone-500">H × W × 1</div>
                  <div className="text-[10.5px] text-stone-600">No patch cropping!</div>
                </div>
                <div className="rounded-xl bg-[#dbeafe] border-2 border-[#3b82f6] p-3.5 text-center space-y-1">
                  <div className="font-extrabold text-[#1d4ed8] flex items-center justify-center gap-1.5">
                    <Layers className="w-4 h-4" /> Shared VGG Encoder
                  </div>
                  <div className="font-mono text-[11px] text-[#1e40af]">Output: (H/8) × (W/8) × F</div>
                  <div className="text-[10.5px] text-stone-700">Computes features ONCE for both heads!</div>
                </div>
                <div className="space-y-2">
                  <div className="rounded-xl bg-[#dcfce7] border border-[#86efac] p-2.5">
                    <div className="font-extrabold text-[#15803d]">Head 1: Interest Point Decoder</div>
                    <div className="text-[10.5px] text-stone-700">
                      65 channels per 8×8 cell (64 pixel bins + 1 “no-corner” dustbin) → softmax heatmap!
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#f3e8ff] border border-[#c084fc] p-2.5">
                    <div className="font-extrabold text-[#7e22ce]">Head 2: Descriptor Decoder</div>
                    <div className="text-[10.5px] text-stone-700">
                      Dense <strong>256-D descriptor</strong> map, bicubic-interpolated &amp; <MathTex tex="L_2" />-normalized!
                    </div>
                  </div>
                </div>
              </div>

              {/* Interactive 3-Stage Self-Supervised Training Stepper */}
              <div className="space-y-2.5 pt-1">
                <div className="text-xs font-extrabold text-stone-800">
                  How SuperPoint Trains Self-Supervised (Click Each Stage 1 → 2 → 3):
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {SUPERPOINT_STAGES.map((s) => (
                    <button
                      key={s.step}
                      type="button"
                      onClick={() => setSpStage(s.step)}
                      className={`text-left rounded-xl border p-3 transition cursor-pointer ${
                        spStage === s.step
                          ? 'bg-[#1d4ed8] text-white border-[#1d4ed8] shadow-sm'
                          : 'bg-[#fffefb] text-stone-700 border-[#bfdbfe] hover:bg-[#eff6ff]'
                      }`}
                    >
                      <div className="text-xs font-extrabold flex items-center justify-between">
                        <span>{s.title}</span>
                        <ArrowRight className="w-3.5 h-3.5 opacity-70" />
                      </div>
                    </button>
                  ))}
                </div>
                <div className="rounded-xl bg-[#fffefb] border border-[#bfdbfe] p-3.5 text-xs text-stone-800 leading-relaxed">
                  <strong>{SUPERPOINT_STAGES[spStage - 1].title}:</strong> {SUPERPOINT_STAGES[spStage - 1].desc}
                </div>
              </div>

              {/* Slide 83 Exact Trade-Off Callout */}
              <div className="rounded-xl bg-[#fff8f1] border-2 border-[#fb923c] p-3.5 flex items-start gap-2.5 text-xs">
                <AlertTriangle className="w-4 h-4 text-[#c2410c] shrink-0 mt-0.5" />
                <div className="space-y-1 text-stone-800">
                  <div className="font-extrabold text-[#c2410c]">Slide 83 Exact Exam Trade-Off for SuperPoint:</div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    <span>• Detector localization: <strong>slightly LESS accurate than SIFT/LIFT (<code className="font-mono font-bold">++</code>)</strong></span>
                    <span>• Descriptor: <strong>OUTPERFORMS both SIFT &amp; LIFT!</strong></span>
                    <span>• Speed: <strong>Slower than SIFT/LIFT</strong> (needs GPU)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Slide 84 Master Comparison Table across ALL 3 Families */}
      <div className="paper-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <Table2 className="w-5 h-5 text-[#b45309]" />
            Master Comparison Across ALL 3 Families (Part 2, Slide 84 — Memorize!)
          </h3>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#92400e]">
            Corners vs. Blobs vs. Learned
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#dfd7c6]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f5efe2] border-b border-[#dcd2bc] text-stone-700">
                <th className="py-2.5 px-3 font-extrabold">Detector</th>
                <th className="py-2.5 px-3 font-extrabold">Family</th>
                <th className="py-2.5 px-3 font-extrabold">Localization Accuracy</th>
                <th className="py-2.5 px-3 font-extrabold">Compatible Descriptors</th>
                <th className="py-2.5 px-3 font-extrabold">Efficiency</th>
                <th className="py-2.5 px-3 font-extrabold">Relocalization &amp; Loop Closing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ece5d5] bg-[#fffefb]">
              {SLIDE84_TABLE.map((row) => (
                <tr key={row.detector} className={row.highlight ? 'bg-[#fef3c7]/35' : ''}>
                  <td className="py-2.5 px-3 font-extrabold text-stone-900">{row.detector}</td>
                  <td className="py-2.5 px-3 text-stone-600 font-semibold">{row.family}</td>
                  <td className="py-2.5 px-3 font-mono font-bold text-[#15803d]">{row.locAcc}</td>
                  <td className="py-2.5 px-3 text-stone-700">{row.descriptors}</td>
                  <td className="py-2.5 px-3 font-mono font-bold text-[#1d4ed8]">{row.efficiency}</td>
                  <td className="py-2.5 px-3 font-mono font-bold text-[#7e22ce]">{row.reloc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl bg-[#faf6ec] border border-[#e5decb] p-3 text-xs text-stone-700 flex items-start gap-2">
          <Cpu className="w-4 h-4 text-[#1d4ed8] shrink-0 mt-0.5" />
          <span>
            <strong>Golden Exam Summary:</strong> <strong>Corners</strong> (Harris, Shi-Tomasi, FAST) = sharpest pixel localization (<code className="font-mono font-bold">++++</code>) &amp; fastest CPU tracking.{' '}
            <strong>Blobs</strong> (SIFT, SURF) = handcrafted scale/viewpoint/lighting relocalization (<code className="font-mono font-bold">+++++</code>).{' '}
            <strong>Learned</strong> (LIFT, SuperPoint) = unbeatable descriptor robustness across extreme day/night shifts (<code className="font-mono font-bold">+++++</code>), trading away GPU cost &amp; slight localization sharpness (<code className="font-mono font-bold">++</code>).
          </span>
        </div>
      </div>

      {/* 4 Interactive Robotics Exam Scenario Drills */}
      <div className="paper-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#15803d]" />
            Exam Scenario Drills: Pick the Right Feature Family (Corners vs. Blobs vs. Learned)
          </h3>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-[#dcfce7] border border-[#86efac] text-[#15803d]">
            Score: {EXAM_SCENARIOS.filter((s, i) => picked[i] === s.answer).length} / {EXAM_SCENARIOS.length}
          </span>
        </div>

        <div className="space-y-3">
          {EXAM_SCENARIOS.map((sc, idx) => {
            const p = picked[idx];
            const done = p !== undefined;
            const correct = p === sc.answer;
            return (
              <div key={idx} className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-4 space-y-2.5 text-xs">
                <div className="font-bold text-stone-900">
                  Q{idx + 1}. {sc.q}
                </div>
                <div className="flex flex-wrap gap-2">
                  {sc.choices.map((ch, cIdx) => {
                    const isSel = p === cIdx;
                    const isAns = cIdx === sc.answer;
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => setPicked((prev) => ({ ...prev, [idx]: cIdx }))}
                        className={`px-3 py-1.5 rounded-lg font-semibold border transition text-left cursor-pointer ${
                          !done
                            ? 'bg-[#faf6ec] border-[#dcd2bc] text-stone-800 hover:bg-[#efe8d8]'
                            : isAns
                              ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]'
                              : isSel
                                ? 'bg-[#ffe4e6] border-[#f43f5e] text-[#be123c]'
                                : 'bg-[#f8f5ec] border-[#e5decb] text-stone-400'
                        }`}
                      >
                        {ch}
                      </button>
                    );
                  })}
                </div>
                {done && (
                  <div
                    className={`rounded-lg p-2.5 border flex items-start gap-1.5 ${
                      correct
                        ? 'bg-[#f4fbf6] border-[#bbf7d0] text-[#15803d]'
                        : 'bg-[#fff8f1] border-[#fed7aa] text-[#c2410c]'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <strong>{correct ? 'Spot on! ' : 'Review this — '}</strong>
                      <span className="text-stone-700">{sc.why}</span>
                    </div>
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
