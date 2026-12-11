import { useState } from 'react';
import {
  SlidersHorizontal,
  ScanSearch,
  Compass,
  RotateCw,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { TemplateAndSimilarityLab } from '../lec5/TemplateAndSimilarityLab';
import { InvarianceAndWarpingLab } from '../lec6/InvarianceAndWarpingLab';

type PrepTab = 'photometric' | 'foundations' | 'geometric';

const PIPELINE_STAGES = [
  { num: '1', label: 'Pre-Process', sub: 'Smooth, normalize, Census', active: true },
  { num: '2', label: 'Detect', sub: 'Corners / Blobs / CNN', active: false },
  { num: '3', label: 'Canonicalize', sub: 'Scale, derotate & warp', active: true },
  { num: '4', label: 'Describe', sub: 'Patch / HOG / Binary / DL', active: false },
  { num: '5', label: 'Match', sub: 'NN + Lowe 0.8 + RANSAC', active: false },
];

export function FeaturesPreprocessingSection() {
  const [tab, setTab] = useState<PrepTab>('photometric');

  return (
    <div className="space-y-6">
      {/* Unified Header + End-to-End Pipeline Strip */}
      <div className="paper-card rounded-2xl p-6 space-y-5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#92400e] text-[11px] font-bold mb-2">
            Part 1 (Slides 4–33) + Part 2 (Slides 4–7, 27–38) • Stage 1 &amp; Stage 3
          </div>
          <h2 className="text-2xl font-extrabold text-stone-900">
            1. Pre-Processing &amp; Feature Foundations
          </h2>
          <p className="text-sm text-stone-600 mt-1 max-w-3xl leading-relaxed">
            Before comparing pixels across two camera frames, we must handle <strong>noise, brightness/contrast shifts, rotation, and viewpoint tilt</strong>.
            This section walks through the exact <strong>pre-processing steps</strong> that make every corner, blob, or descriptor actually matchable!
          </p>
        </div>

        {/* 5-Stage Master Pipeline Banner */}
        <div className="rounded-xl bg-[#faf6ec] border border-[#e2d9c5] p-3.5">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-stone-500 mb-2">
            End-to-End Local Feature Pipeline (Highlighted = Covered Here!)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {PIPELINE_STAGES.map((st, idx) => (
              <div
                key={st.num}
                className={`rounded-xl border p-2.5 text-xs relative ${
                  st.active
                    ? 'bg-[#fef3c7] border-[#f59e0b] text-[#92400e] shadow-sm'
                    : 'bg-[#fffefb] border-[#e2d9c5] text-stone-500'
                }`}
              >
                <div className="font-extrabold flex items-center justify-between">
                  <span>
                    {st.num}. {st.label}
                  </span>
                  {idx < 4 && <ArrowRight className="w-3 h-3 opacity-50 hidden sm:inline" />}
                </div>
                <div className="text-[10.5px] opacity-85 mt-0.5">{st.sub}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Plain-English 4-Step Pre-Processing Checklist */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded-xl bg-[#f4fbf6] border border-[#bbf7d0] p-3 space-y-1">
            <div className="font-extrabold text-[#15803d]">A. Anti-Noise Smoothing</div>
            <p className="text-stone-700 leading-relaxed">
              Apply a <strong>Gaussian blur</strong> before taking derivatives (Harris, SIFT) or pixel comparisons (BRIEF) so sensor noise doesn’t explode gradients.
            </p>
          </div>
          <div className="rounded-xl bg-[#fffcf2] border border-[#fde68a] p-3 space-y-1">
            <div className="font-extrabold text-[#b45309]">B. Photometric Normalization</div>
            <p className="text-stone-700 leading-relaxed">
              Subtract patch mean (<MathTex tex="-\mu" />) to kill <MathTex tex="+\beta" />, divide by norm (ZNCC / <MathTex tex="L_2" />) to kill <MathTex tex="\alpha" />, or use <strong>Census</strong> for monotonic nonlinear light!
            </p>
          </div>
          <div className="rounded-xl bg-[#faf5ff] border border-[#e9d5ff] p-3 space-y-1">
            <div className="font-extrabold text-[#7e22ce]">C. Circular Window + Derotation</div>
            <p className="text-stone-700 leading-relaxed">
              Multiply patch by a circular Gaussian, find dominant gradient angle(s) from a 1×1 orientation histogram, and rotate to 0°.
            </p>
          </div>
          <div className="rounded-xl bg-[#f4f8ff] border border-[#bfdbfe] p-3 space-y-1">
            <div className="font-extrabold text-[#1d4ed8]">D. Inverse Bilinear Warping</div>
            <p className="text-stone-700 leading-relaxed">
              Loop over target pixels <MathTex tex="(x,y)" />, map back via <MathTex tex="W(x,y)" /> (no holes!), and read bilinearly interpolated intensities.
            </p>
          </div>
        </div>

        {/* Sub-tab Switcher */}
        <div className="subpage-tab-tray space-y-2">
          <div className="px-1 text-[10px] font-extrabold uppercase tracking-wider text-stone-600">
            Sub-Pages in This Section (Click a Tab to Switch):
          </div>
          <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('photometric')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'photometric'
                ? 'bg-[#b45309] text-white border-[#b45309] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <ScanSearch className="w-3.5 h-3.5" />
            Part A: Template Matching, ZNCC &amp; Census (Part 1, Slides 4–13)
          </button>
          <button
            type="button"
            onClick={() => setTab('foundations')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'foundations'
                ? 'bg-[#15803d] text-white border-[#15803d] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            Part B: Why Local Features? Repeatability vs. Distinctiveness (Part 1, Slides 14–33)
          </button>
          <button
            type="button"
            onClick={() => setTab('geometric')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'geometric'
                ? 'bg-[#7e22ce] text-white border-[#7e22ce] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            Part C: Derotation, Affine &amp; Inverse Bilinear Warping (Part 2, Slides 27–38)
          </button>
          </div>
        </div>
      </div>

      {/* TAB A: Template Matching, SSD/ZNCC & Census/Hamming */}
      {tab === 'photometric' && <TemplateAndSimilarityLab />}

      {/* TAB B: Why Local Features? Repeatability, Distinctiveness & 3 Families Roadmap */}
      {tab === 'foundations' && (
        <div className="space-y-6">
          {/* Why Local Features & VO Pipeline */}
          <div className="paper-card rounded-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-[#15803d]" />
              Why Local Features Instead of Raw Image Matching? (Part 1, Slides 14–25)
            </h3>
            <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">
              Comparing every pixel of a 640×480 image (307,200 pixels!) directly across views fails as soon as the robot moves, zooms, or lighting shifts.
              Instead, we extract a sparse set of <strong>~200–1,000 salient local keypoints</strong> (massive data reduction!) and match only those across images — powering{' '}
              <strong>Visual Odometry (VO), SLAM, Panorama Stitching (homography <MathTex tex="H" /> for pure rotation), Structure from Motion (SfM), and Place Recognition</strong>.
            </p>

            {/* The Two Golden Exam Definitions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl bg-[#f4fbf6] border-2 border-[#86efac] p-4 space-y-2">
                <div className="font-extrabold text-[#15803d] flex items-center gap-1.5 text-sm">
                  <ShieldCheck className="w-4 h-4" /> 1. Detector Goal → REPEATABILITY
                </div>
                <p className="text-stone-700 leading-relaxed">
                  The <strong>same physical 3D point</strong> must be independently re-detected in both images despite geometric and photometric changes:
                </p>
                <div className="rounded-lg bg-[#fffefb] border border-[#bbf7d0] px-3 py-2">
                  <MathTex display tex="\mathrm{Repeatability} = \frac{\#\text{ correspondences detected}}{\#\text{ correspondences present}}" />
                </div>
              </div>
              <div className="rounded-xl bg-[#faf5ff] border-2 border-[#d8b4fe] p-4 space-y-2">
                <div className="font-extrabold text-[#7e22ce] flex items-center gap-1.5 text-sm">
                  <CheckCircle2 className="w-4 h-4" /> 2. Descriptor Goal → DISTINCTIVENESS
                </div>
                <p className="text-stone-700 leading-relaxed">
                  The summary vector around each keypoint must be <strong>unique enough</strong> to distinguish the true match from thousands of other keypoints in the scene — yet still stay <strong>invariant</strong> to lighting and small viewpoint changes!
                </p>
                <div className="rounded-lg bg-[#fffefb] border border-[#e9d5ff] px-3 py-2 text-[11px] font-semibold text-stone-700">
                  3 Descriptor Representations (Part 2, Slides 5–7): <strong>Patch</strong> (raw ints) • <strong>Binary/Census</strong> (bits, Hamming XOR) • <strong>HOG</strong> (orientation float histograms, SIFT)
                </div>
              </div>
            </div>
          </div>

          {/* Geometric vs Photometric Changes + Bridge to the 3 Families */}
          <div className="paper-card rounded-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-stone-900">
              What Distortions Must Features Survive? → Why We Have 3 Feature Families!
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#f4f8ff] border border-[#bfdbfe] p-4 space-y-1.5">
                <div className="font-bold text-[#1d4ed8]">Geometric Transformations</div>
                <ul className="list-disc pl-4 space-y-1 text-stone-700">
                  <li><strong>Translation &amp; 2D Rotation</strong> (camera moves / rolls)</li>
                  <li><strong>Scale Change</strong> (robot approaches / zooms 2× → breaks Harris!)</li>
                  <li><strong>Viewpoint / Affine / Perspective Tilt</strong> (3D out-of-plane change)</li>
                </ul>
              </div>
              <div className="rounded-xl bg-[#fff8f1] border border-[#fed7aa] p-4 space-y-1.5">
                <div className="font-bold text-[#c2410c]">Photometric Transformations</div>
                <ul className="list-disc pl-4 space-y-1 text-stone-700">
                  <li><strong>Affine Illumination:</strong> <MathTex tex="I' = \alpha I + \beta" /> (exposure/gain &amp; brightness shift)</li>
                  <li><strong>Monotonic Nonlinear:</strong> gamma curves, auto-exposure (fixed by Census!)</li>
                  <li><strong>Extreme Non-Affine:</strong> shadows, specular reflections, day-to-night (fixed by Learned CNNs!)</li>
                </ul>
              </div>
            </div>

            {/* Clean roadmap to sections 2, 3, 4 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 text-xs">
              <div className="rounded-xl border border-[#86efac] bg-[#f4fbf6] p-3.5 space-y-1">
                <div className="font-extrabold text-[#15803d]">Section 2 → Corners</div>
                <p className="text-stone-700">
                  <strong>Harris, Shi-Tomasi, FAST + BRIEF/ORB/BRISK/FREAK.</strong> Sharpest pixel accuracy (++++) &amp; fastest on CPU; ideal for short-baseline VO tracking!
                </p>
              </div>
              <div className="rounded-xl border border-[#93c5fd] bg-[#f4f8ff] p-3.5 space-y-1">
                <div className="font-extrabold text-[#1d4ed8]">Section 3 → Blobs</div>
                <p className="text-stone-700">
                  <strong>LoG Scale Selection, SIFT (DoG + 128-D HOG), SURF.</strong> Scale &amp; rotation invariant, handles 50° tilt; gold standard handcrafted relocalization!
                </p>
              </div>
              <div className="rounded-xl border border-[#d8b4fe] bg-[#faf5ff] p-3.5 space-y-1">
                <div className="font-extrabold text-[#7e22ce]">Section 4 → Learned Features</div>
                <p className="text-stone-700">
                  <strong>LIFT (3 disjoint CNNs) &amp; SuperPoint (joint CNN).</strong> Self-supervised deep networks conquering extreme day/night &amp; viewpoint shifts!
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB C: Geometric Patch Pre-Processing — Derotation, Affine & Inverse Bilinear Warping */}
      {tab === 'geometric' && <InvarianceAndWarpingLab lockedTab="warp" />}
    </div>
  );
}
