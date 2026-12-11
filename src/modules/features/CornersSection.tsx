import { useState } from 'react';
import {
  Crosshair,
  Zap,
  Binary,
  ArrowRight,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { HarrisCornerLab } from '../lec5/HarrisCornerLab';
import { DetectorsDescriptorsZooLab } from '../lec6/DetectorsDescriptorsZooLab';

type CornerTab = 'harris' | 'fast' | 'binary';
type BinaryId = 'brief' | 'orb' | 'brisk' | 'freak';

const CORNER_STEPS = [
  { n: '1', title: 'Gaussian Smooth', desc: 'Tame pixel noise before derivatives / tests' },
  { n: '2', title: 'Compute Response', desc: 'Harris M eigenvalues OR FAST 16-px ring' },
  { n: '3', title: 'Threshold & NMS', desc: 'Keep only sharp local peaks (grid bucket)' },
  { n: '4', title: 'Assign Angle (opt.)', desc: 'Centroid / gradient angle for rotation inv.' },
  { n: '5', title: 'Describe Patch', desc: 'Patch / ZNCC or fast binary ORB/BRISK/FREAK' },
];

const BINARY_COMPARISON: {
  id: BinaryId;
  name: string;
  year: string;
  slide: string;
  rotInv: boolean;
  scaleInv: boolean;
  keyIdea: string;
  speedNote: string;
}[] = [
  {
    id: 'brief',
    name: 'BRIEF',
    year: 'Calonder et al. 2010',
    slide: 'Slide 77',
    rotInv: false,
    scaleInv: false,
    keyIdea: 'Smooth patch → 128 fixed random intensity tests bᵢ = [I(p₁ⁱ) < I(p₂ⁱ)] → Hamming XOR.',
    speedNote: 'Blazing fast & tiny memory, BUT breaks as soon as camera rolls or zooms!',
  },
  {
    id: 'orb',
    name: 'ORB',
    year: 'Rublee et al. 2011',
    slide: 'Slide 78',
    rotInv: true,
    scaleInv: false,
    keyIdea: 'Oriented FAST + Rotated BRIEF: steers the binary comparison pairs by the keypoint orientation θ (pyramid adds coarse scale).',
    speedNote: 'Real-time patent-free robotics favorite (powers ORB-SLAM!).',
  },
  {
    id: 'brisk',
    name: 'BRISK',
    year: 'Leutenegger et al. 2011',
    slide: 'Slide 79',
    rotInv: true,
    scaleInv: true,
    keyIdea: 'FAST scale-space detector + concentric radial rings (blue sample pts, red Gaussian smoothing growing outward). Long pairs = orientation; short pairs = descriptor.',
    speedNote: 'Both rotation & scale invariant — 10× faster than SURF!',
  },
  {
    id: 'freak',
    name: 'FREAK',
    year: 'Alahi et al. 2012',
    slide: 'Slide 80',
    rotInv: true,
    scaleInv: true,
    keyIdea: 'Human retina log-polar overlapping fields (denser near fovea center) + learned pairs + coarse-to-fine cascaded matching.',
    speedNote: 'Checks coarse outer bits first → rejects >90% early; faster & less memory than SIFT/SURF/BRISK!',
  },
];

export function CornersSection() {
  const [tab, setTab] = useState<CornerTab>('harris');
  const [binaryId, setBinaryId] = useState<BinaryId>('brisk');

  return (
    <div className="space-y-6">
      {/* Unified Corners Header + Clear 5-Step Process */}
      <div className="paper-card rounded-2xl p-6 space-y-5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#dcfce7] border border-[#86efac] text-[#15803d] text-[11px] font-bold mb-2">
            Part 1 (Slides 34–58) + Part 2 (Slides 75, 77–80) • Feature Family #1
          </div>
          <h2 className="text-2xl font-extrabold text-stone-900">
            2. Corners — Harris, Shi-Tomasi, FAST &amp; Binary Descriptors
          </h2>
          <p className="text-sm text-stone-600 mt-1 max-w-3xl leading-relaxed">
            A <strong>corner</strong> is a point where image intensity changes sharply in <strong>ALL shift directions</strong> (intersection of two edges).
            Corners give the <strong>highest pixel localization accuracy (++++)</strong> and fastest CPU speeds — making them the workhorse of{' '}
            <strong>short-baseline Visual Odometry</strong> — though plain corners are <strong>NOT scale invariant</strong> (~18% repeatability at 2× zoom) unless paired with a scale pyramid!
          </p>
        </div>

        {/* Clear Step-by-Step Corner Pipeline */}
        <div className="rounded-xl bg-[#f4fbf6] border border-[#bbf7d0] p-3.5">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#15803d] mb-2">
            Step-by-Step Corner Detection &amp; Description Process
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            {CORNER_STEPS.map((st, idx) => (
              <div key={st.n} className="rounded-xl bg-[#fffefb] border border-[#bbf7d0] p-2.5 text-xs">
                <div className="font-extrabold text-[#15803d] flex items-center justify-between">
                  <span>
                    {st.n}. {st.title}
                  </span>
                  {idx < 4 && <ArrowRight className="w-3 h-3 text-[#86efac] hidden sm:inline" />}
                </div>
                <div className="text-[10.5px] text-stone-600 mt-0.5 leading-snug">{st.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Sub-tab switcher */}
        <div className="subpage-tab-tray space-y-2">
          <div className="px-1 text-[10px] font-extrabold uppercase tracking-wider text-stone-600">
            Sub-Pages in This Section (Click a Tab to Switch):
          </div>
          <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('harris')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'harris'
                ? 'bg-[#1d4ed8] text-white border-[#1d4ed8] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            Part A: Harris &amp; Shi-Tomasi (Part 1, Slides 34–58)
          </button>
          <button
            type="button"
            onClick={() => setTab('fast')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'fast'
                ? 'bg-[#15803d] text-white border-[#15803d] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            Part B: FAST 16-Pixel Ring Detector (Part 2, Slide 75)
          </button>
          <button
            type="button"
            onClick={() => setTab('binary')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'binary'
                ? 'bg-[#7e22ce] text-white border-[#7e22ce] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <Binary className="w-3.5 h-3.5" />
            Part C: Corner-Paired Binary Descriptors — BRIEF → ORB → BRISK → FREAK (Part 2, Slides 77–80)
          </button>
          </div>
        </div>
      </div>

      {/* TAB A: Harris & Shi-Tomasi full interactive lab */}
      {tab === 'harris' && <HarrisCornerLab />}

      {/* TAB B: FAST 16-Pixel Ring full interactive lab */}
      {tab === 'fast' && <DetectorsDescriptorsZooLab lockedTab="fast" />}

      {/* TAB C: Binary Descriptors Evolution (BRIEF -> ORB -> BRISK -> FREAK) */}
      {tab === 'binary' && (
        <div className="space-y-6">
          <div className="paper-card rounded-2xl p-6 space-y-5">
            <div>
              <h3 className="text-lg font-bold text-stone-900">
                Why Pair Corners (FAST / Harris) with Binary Descriptors? (Slides 77–80)
              </h3>
              <p className="text-xs text-stone-600 mt-1 max-w-3xl leading-relaxed">
                FAST finds corners in <strong>&lt; 3 ms</strong>, so computing a heavy 128-D float SIFT descriptor around each FAST corner would waste all that speed!
                Instead, <strong>BRIEF, ORB, BRISK, and FREAK</strong> describe the patch around each corner with <strong>binary intensity tests</strong>{' '}
                <MathTex tex="b_i = [I(p_1^i) < I(p_2^i)]" /> and match them in nanoseconds using CPU <strong>XOR + popcount (Hamming distance)</strong>!
              </p>
            </div>

            {/* Interactive Selector + SVG Pattern */}
            <div className="flex flex-wrap gap-2">
              {BINARY_COMPARISON.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setBinaryId(item.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    binaryId === item.id
                      ? 'bg-[#7e22ce] text-white border-[#7e22ce] shadow-sm'
                      : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
                  }`}
                >
                  {item.name} ({item.slide})
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-5 items-center">
              <svg
                viewBox="0 0 180 180"
                className="w-48 h-48 mx-auto rounded-xl border border-[#dfd7c6]"
                style={{ backgroundColor: '#fdfbf5' }}
              >
                <rect width="180" height="180" fill="#fdfbf5" />
                {(binaryId === 'brief' || binaryId === 'orb') && (
                  <g transform={binaryId === 'orb' ? 'rotate(35 90 90)' : undefined}>
                    <rect x="26" y="26" width="128" height="128" rx="6" fill="#faf6ec" stroke="#94a3b8" strokeDasharray="4 3" />
                    {[
                      [45, 50, 128, 72],
                      [62, 132, 118, 46],
                      [42, 96, 134, 118],
                      [80, 42, 95, 136],
                      [55, 74, 108, 122],
                      [72, 105, 136, 56],
                      [48, 124, 92, 68],
                      [105, 42, 62, 116],
                    ].map(([x1, y1, x2, y2], idx) => (
                      <g key={idx}>
                        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={binaryId === 'orb' ? '#15803d' : '#7e22ce'} strokeWidth="1.6" />
                        <circle cx={x1} cy={y1} r="3" fill="#1d4ed8" />
                        <circle cx={x2} cy={y2} r="3" fill="#c2410c" />
                      </g>
                    ))}
                    {binaryId === 'orb' && (
                      <g>
                        <line x1="90" y1="90" x2="146" y2="90" stroke="#c2410c" strokeWidth="2.8" />
                        <polygon points="150,90 140,84 140,96" fill="#c2410c" />
                      </g>
                    )}
                    <text x="90" y="172" textAnchor="middle" fontSize="9" fontWeight="700" fill="#475569">
                      {binaryId === 'brief' ? 'Fixed random pairs (no rotation!)' : 'Pairs steered by corner angle θ!'}
                    </text>
                  </g>
                )}

                {binaryId === 'brisk' && (
                  <g>
                    {[
                      { rad: 0, count: 1, gRad: 5 },
                      { rad: 22, count: 10, gRad: 7 },
                      { rad: 44, count: 14, gRad: 10 },
                      { rad: 68, count: 16, gRad: 13 },
                    ].map((ring, rIdx) =>
                      Array.from({ length: ring.count }, (_, k) => {
                        const a = (k / ring.count) * Math.PI * 2;
                        const cx = 90 + ring.rad * Math.cos(a);
                        const cy = 88 + ring.rad * Math.sin(a);
                        return (
                          <g key={`${rIdx}-${k}`}>
                            <circle cx={cx} cy={cy} r={ring.gRad} fill="none" stroke="#be123c" strokeWidth="0.9" opacity="0.55" />
                            <circle cx={cx} cy={cy} r="2.1" fill="#1d4ed8" />
                          </g>
                        );
                      }),
                    )}
                    <text x="90" y="174" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#475569">
                      Blue = sample pts • Red = Gaussian σ
                    </text>
                  </g>
                )}

                {binaryId === 'freak' && (
                  <g>
                    {[
                      { rad: 0, count: 1, gRad: 6 },
                      { rad: 14, count: 6, gRad: 8 },
                      { rad: 28, count: 6, gRad: 11 },
                      { rad: 46, count: 6, gRad: 15 },
                      { rad: 66, count: 6, gRad: 20 },
                    ].map((ring, rIdx) =>
                      Array.from({ length: ring.count }, (_, k) => {
                        const a = (k / ring.count) * Math.PI * 2 + (rIdx % 2 === 1 ? Math.PI / 6 : 0);
                        const cx = 90 + ring.rad * Math.cos(a);
                        const cy = 86 + ring.rad * Math.sin(a);
                        return (
                          <circle
                            key={`${rIdx}-${k}`}
                            cx={cx}
                            cy={cy}
                            r={ring.gRad}
                            fill="#7e22ce"
                            fillOpacity="0.07"
                            stroke="#7e22ce"
                            strokeWidth="1.1"
                          />
                        );
                      }),
                    )}
                    <text x="90" y="174" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#475569">
                      Retina log-polar + cascaded bits
                    </text>
                  </g>
                )}
              </svg>

              {/* Evolution Table */}
              <div className="overflow-x-auto rounded-xl border border-[#dfd7c6]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f5efe2] border-b border-[#dcd2bc] text-stone-700">
                      <th className="py-2 px-3 font-extrabold">Descriptor</th>
                      <th className="py-2 px-2.5 font-extrabold text-center">Rot. Inv.</th>
                      <th className="py-2 px-2.5 font-extrabold text-center">Scale Inv.</th>
                      <th className="py-2 px-3 font-extrabold">Exact Upgrade Over Previous</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ece5d5] bg-[#fffefb]">
                    {BINARY_COMPARISON.map((row) => (
                      <tr
                        key={row.id}
                        onClick={() => setBinaryId(row.id)}
                        className={`cursor-pointer transition ${
                          binaryId === row.id ? 'bg-[#f3e8ff]/60' : 'hover:bg-[#faf6ec]'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-extrabold text-stone-900">{row.name}</div>
                          <div className="text-[10px] text-stone-500">{row.year}</div>
                        </td>
                        <td className="py-2.5 px-2.5 text-center">
                          {row.rotInv ? (
                            <CheckCircle2 className="w-4 h-4 text-[#15803d] mx-auto" />
                          ) : (
                            <XCircle className="w-4 h-4 text-[#be123c] mx-auto" />
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 text-center">
                          {row.scaleInv ? (
                            <CheckCircle2 className="w-4 h-4 text-[#15803d] mx-auto" />
                          ) : (
                            <XCircle className="w-4 h-4 text-[#be123c] mx-auto" />
                          )}
                        </td>
                        <td className="py-2.5 px-3 space-y-0.5">
                          <div className="text-stone-800 leading-snug">{row.keyIdea}</div>
                          <div className="text-[11px] font-semibold text-[#7e22ce]">{row.speedNote}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
