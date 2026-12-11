import { useState } from 'react';
import {
  Maximize2,
  Layers,
  Grid3x3,
  ArrowRight,
  Zap,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { InvarianceAndWarpingLab } from '../lec6/InvarianceAndWarpingLab';
import { SiftAndMatchingLab } from '../lec6/SiftAndMatchingLab';

type BlobTab = 'scale_log' | 'dog_pyramid' | 'desc_surf';

const BLOB_STEPS = [
  { n: '1', title: 'Scale Pyramid', desc: 'Blur with k=2^(1/s); ÷2 res per octave' },
  { n: '2', title: 'DoG ≈ LoG', desc: 'Subtract adjacent Gaussians (G_{kσ}−G_σ)' },
  { n: '3', title: '26-Nbr Extrema', desc: 'Strict max/min across (x, y, scale s)' },
  { n: '4', title: 'Derotate Patch', desc: '1×1 orientation histogram (all peaks)' },
  { n: '5', title: '4×4×8 HOG', desc: '128-D float vector (or SURF 64-D boxes)' },
  { n: '6', title: 'L₂ Normalize', desc: 'Kills α in I′=αI+β (+clamp 0.2!)' },
];

export function BlobsSection() {
  const [tab, setTab] = useState<BlobTab>('scale_log');

  return (
    <div className="space-y-6">
      {/* Unified Blobs Header + 6-Step Process */}
      <div className="paper-card rounded-2xl p-6 space-y-5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#dbeafe] border border-[#93c5fd] text-[#1d4ed8] text-[11px] font-bold mb-2">
            Part 2 (Slides 8–26, 39–66, 76) • Feature Family #2
          </div>
          <h2 className="text-2xl font-extrabold text-stone-900">
            3. Blobs — LoG Scale Selection, SIFT (DoG + 128-D) &amp; SURF
          </h2>
          <p className="text-sm text-stone-600 mt-1 max-w-3xl leading-relaxed">
            A <strong>blob</strong> is a bright or dark region distinct from its surroundings that has a natural{' '}
            <strong>characteristic size (scale <MathTex tex="\sigma^*" />)</strong>.
            Unlike corners (which break at ~18% repeatability under 2× zoom), blob detectors search{' '}
            <strong>jointly over space <MathTex tex="(x,y)" /> AND scale <MathTex tex="\sigma" /></strong> — giving{' '}
            <strong>~80–90% repeatability at 2× zoom</strong> and <strong>+++++ relocalization power</strong> (trade-off: slightly softer{' '}
            <code className="font-mono font-bold text-stone-800">+++</code> pixel localization than sharp corners).
          </p>
        </div>

        {/* Clear 6-Step Blob/SIFT Pipeline */}
        <div className="rounded-xl bg-[#f4f8ff] border border-[#bfdbfe] p-3.5">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#1d4ed8] mb-2">
            Complete 6-Step Blob Detection &amp; SIFT Description Process
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {BLOB_STEPS.map((st, idx) => (
              <div key={st.n} className="rounded-xl bg-[#fffefb] border border-[#bfdbfe] p-2.5 text-xs">
                <div className="font-extrabold text-[#1d4ed8] flex items-center justify-between">
                  <span>
                    {st.n}. {st.title}
                  </span>
                  {idx < 5 && <ArrowRight className="w-3 h-3 text-[#93c5fd] hidden lg:inline" />}
                </div>
                <div className="text-[10.5px] text-stone-600 mt-0.5 leading-snug">{st.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Sub-tab Switcher (Exact Learning Order: LoG -> DoG Pyramid -> 128-D Descriptor & SURF) */}
        <div className="subpage-tab-tray space-y-2">
          <div className="px-1 text-[10px] font-extrabold uppercase tracking-wider text-stone-600">
            Sub-Pages in This Section (Click a Tab to Switch):
          </div>
          <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('scale_log')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'scale_log'
                ? 'bg-[#1d4ed8] text-white border-[#1d4ed8] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Part A: How LoG(σ) Works &amp; Automatic Scale Selection (Slides 8–26)
          </button>
          <button
            type="button"
            onClick={() => setTab('dog_pyramid')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'dog_pyramid'
                ? 'bg-[#15803d] text-white border-[#15803d] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Part B: SIFT DoG Pyramid &amp; 26-Neighbor Extrema (Slides 44–66)
          </button>
          <button
            type="button"
            onClick={() => setTab('desc_surf')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'desc_surf'
                ? 'bg-[#7e22ce] text-white border-[#7e22ce] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <Grid3x3 className="w-3.5 h-3.5" />
            Part C: SIFT 128-D Descriptor &amp; SURF Box Speedup (Slides 41–43, 76)
          </button>
          </div>
        </div>
      </div>

      {/* TAB A: Automatic Scale Selection & 3-Step Mexican Hat LoG(σ) Visualizer */}
      {tab === 'scale_log' && <InvarianceAndWarpingLab lockedTab="scale" />}

      {/* TAB B: SIFT DoG Pyramid & 26-Neighbor Extrema */}
      {tab === 'dog_pyramid' && <SiftAndMatchingLab lockedTab="dog" />}

      {/* TAB C: SIFT 128-D Descriptor + SURF Speedup Comparison */}
      {tab === 'desc_surf' && (
        <div className="space-y-6">
          <SiftAndMatchingLab lockedTab="descriptor" />

          {/* Dedicated SURF (Bay et al. 2006, Slide 76) Blob Speedup Card */}
          <div className="paper-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
                <Zap className="w-5 h-5 text-[#1d4ed8]" />
                Faster Blob Alternative: SURF — Speeded Up Robust Features (Bay et al. 2006 • Slide 76)
              </h3>
              <span className="px-2.5 py-1 rounded-full bg-[#dbeafe] border border-[#93c5fd] text-[#1d4ed8] text-[11px] font-bold">
                Scale ✓ • Rotation ✓ • Faster than SIFT
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-5 items-center">
              <svg
                viewBox="0 0 180 180"
                className="w-44 h-44 mx-auto rounded-xl border border-[#dfd7c6]"
                style={{ backgroundColor: '#fdfbf5' }}
              >
                <rect width="180" height="180" fill="#fdfbf5" />
                <rect x="30" y="20" width="120" height="132" fill="#e2e8f0" stroke="#334155" strokeWidth="1.5" />
                <rect x="44" y="30" width="92" height="32" fill="#ffffff" stroke="#1d4ed8" strokeWidth="1.5" />
                <rect x="44" y="70" width="92" height="32" fill="#1e293b" stroke="#1d4ed8" strokeWidth="1.5" />
                <rect x="44" y="110" width="92" height="32" fill="#ffffff" stroke="#1d4ed8" strokeWidth="1.5" />
                <text x="90" y="50" textAnchor="middle" fontSize="11" fontWeight="800" fill="#15803d">+1</text>
                <text x="90" y="90" textAnchor="middle" fontSize="11" fontWeight="800" fill="#ffffff">−2</text>
                <text x="90" y="130" textAnchor="middle" fontSize="11" fontWeight="800" fill="#15803d">+1</text>
                <text x="90" y="169" textAnchor="middle" fontSize="9" fontWeight="700" fill="#475569">
                  O(1) Integral-Image Box ≈ Dyy
                </text>
              </svg>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#faf6ec] border border-[#e5decb] p-3.5 space-y-1.5">
                  <div className="font-bold text-[#1d4ed8]">1. Box-Filter Detector (Integral Images)</div>
                  <p className="text-stone-700 leading-relaxed">
                    Instead of blurring with Gaussians and subtracting (DoG), SURF approximates 2nd-order Gaussian derivatives (<MathTex tex="D_{xx}, D_{yy}, D_{xy}" />)
                    using simple <strong>black-and-white rectangular box filters</strong>! Thanks to <strong>Integral Images</strong>, any box size evaluates in{' '}
                    <strong>constant <MathTex tex="O(1)" /> time</strong> — so SURF scales the <em>filter</em> instead of downsampling the image!
                  </p>
                </div>
                <div className="rounded-xl bg-[#faf6ec] border border-[#e5decb] p-3.5 space-y-1.5">
                  <div className="font-bold text-[#7e22ce]">2. Shorter 64-D Descriptor &amp; Exam Trade-Off</div>
                  <p className="text-stone-700 leading-relaxed">
                    Each of the 4×4 subregions stores 4 Haar-wavelet sums (<MathTex tex="\sum d_x, \sum d_y, \sum|d_x|, \sum|d_y|" />) →{' '}
                    <strong>64-D float vector</strong> (half of SIFT’s 128-D!). Much faster than SIFT (<code className="font-mono font-bold">+++</code> vs. <code className="font-mono font-bold">++</code> efficiency), same <code className="font-mono font-bold">+++</code> localization, slightly lower relocalization (<code className="font-mono font-bold">++++</code> vs. SIFT <code className="font-mono font-bold">+++++</code>).
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
