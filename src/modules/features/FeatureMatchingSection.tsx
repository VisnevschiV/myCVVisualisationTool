import { Target, ArrowRight, ShieldCheck } from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SiftAndMatchingLab } from '../lec6/SiftAndMatchingLab';

const MATCHING_STEPS = [
  {
    n: '1',
    title: 'Pick Distance Metric',
    desc: 'Euclidean / SSD for floats (SIFT, SURF, SuperPoint); Hamming XOR for binary (ORB, BRISK, FREAK)',
  },
  {
    n: '2',
    title: 'Find Top-2 Neighbors',
    desc: 'Brute-force N² (or KD-tree) gives closest d₁ and runner-up d₂',
  },
  {
    n: '3',
    title: 'Lowe Ratio Test',
    desc: 'Accept match iff d₁ / d₂ < 0.8 (rejects 90% false, loses <5% true)',
  },
  {
    n: '4',
    title: 'Geometric RANSAC',
    desc: '4-pt RANSAC (planar H) or 5-pt RANSAC (3D rigid pose) cleans remaining outliers',
  },
];

export function FeatureMatchingSection() {
  return (
    <div className="space-y-6">
      {/* Header + 4-Step Matching Process */}
      <div className="paper-card rounded-2xl p-6 space-y-5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#ffedd5] border border-[#fdba74] text-[#c2410c] text-[11px] font-bold mb-2">
            Part 2 (Slides 4, 64, 67–72) • Final Stage (Works for Corners, Blobs &amp; Learned!)
          </div>
          <h2 className="text-2xl font-extrabold text-stone-900 flex items-center gap-2">
            <Target className="w-6 h-6 text-[#c2410c]" />
            5. Feature Matching &amp; Lowe’s Distance Ratio Test
          </h2>
          <p className="text-sm text-stone-600 mt-1 max-w-3xl leading-relaxed">
            Once <strong>Corners, Blobs, or Learned CNNs</strong> have given you descriptors in Image 1 and Image 2,
            how do you pair them reliably without falling for repetitive textures or occluded background clutter?
            Follow this universal 4-step matching pipeline!
          </p>
        </div>

        {/* 4-Step Process Strip */}
        <div className="rounded-xl bg-[#fff8f1] border border-[#fed7aa] p-3.5">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#c2410c] mb-2">
            Universal 4-Step Feature Matching Pipeline
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            {MATCHING_STEPS.map((st, idx) => (
              <div key={st.n} className="rounded-xl bg-[#fffefb] border border-[#fed7aa] p-2.5 text-xs">
                <div className="font-extrabold text-[#c2410c] flex items-center justify-between">
                  <span>
                    {st.n}. {st.title}
                  </span>
                  {idx < 3 && <ArrowRight className="w-3 h-3 text-[#fdba74] hidden sm:inline" />}
                </div>
                <div className="text-[10.5px] text-stone-600 mt-0.5 leading-snug">{st.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Float vs Binary Matching Distance Quick Table */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-[#faf5ff] border border-[#e9d5ff] p-3.5 space-y-1">
            <div className="font-extrabold text-[#7e22ce]">Float Descriptors (SIFT, SURF, LIFT, SuperPoint)</div>
            <p className="text-stone-700 leading-relaxed">
              Match via <strong>Euclidean Distance / SSD</strong> <MathTex tex="\|v_A - v_B\|_2" /> (for unit <MathTex tex="L_2" />-normalized descriptors, minimizing Euclidean distance is equivalent to maximizing dot product / cosine similarity!).
            </p>
          </div>
          <div className="rounded-xl bg-[#f4fbf6] border border-[#bbf7d0] p-3.5 space-y-1">
            <div className="font-extrabold text-[#15803d]">Binary Descriptors (Census, BRIEF, ORB, BRISK, FREAK)</div>
            <p className="text-stone-700 leading-relaxed">
              Match via <strong>Hamming Distance</strong> <MathTex tex="d_H(A,B) = \mathrm{popcount}(A \oplus B)" /> — a single CPU hardware instruction! (FREAK further accelerates this with a coarse-to-fine bit cascade!)
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Lowe 0.8 Ratio Test & Slide 72 Empirical PDF */}
      <SiftAndMatchingLab lockedTab="matching" />

      {/* Bridge to Geometric Verification (Slide 64) */}
      <div className="paper-card rounded-2xl p-5 flex items-start gap-3 text-xs">
        <ShieldCheck className="w-5 h-5 text-[#15803d] shrink-0 mt-0.5" />
        <div className="space-y-1 text-stone-700 leading-relaxed">
          <div className="font-extrabold text-stone-900">
            Step 4 Bridge — What Happens Right After Lowe’s Ratio Test? (Part 2, Slide 64)
          </div>
          <p>
            Even after <MathTex tex="d_1 / d_2 < 0.8" />, a few mismatched outliers survive. In Visual Odometry &amp; Object Recognition,
            we feed the surviving tentative matches into <strong>RANSAC</strong>:
            use <strong>4-point RANSAC</strong> to fit a planar homography <MathTex tex="H" />, or{' '}
            <strong>5-point RANSAC</strong> (essential matrix / relative pose) for general 3D rigid motion!
          </p>
        </div>
      </div>
    </div>
  );
}
