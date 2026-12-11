import { useMemo, useState } from 'react';
import {
  Zap,
  Cpu,
  CheckCircle2,
  XCircle,
  Sparkles,
  Brain,
  Table2,
  AlertTriangle,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';

type ZooTab = 'fast' | 'zoo';
type PatternId = 'surf' | 'brief' | 'orb' | 'brisk' | 'freak';

// Exact 16-pixel Bresenham circle of radius 3 on a 7x7 grid (center at r=3, c=3), clockwise 1..16
const FAST_RING: { id: number; r: number; c: number }[] = [
  { id: 1, r: 0, c: 3 },
  { id: 2, r: 0, c: 4 },
  { id: 3, r: 1, c: 5 },
  { id: 4, r: 2, c: 6 },
  { id: 5, r: 3, c: 6 },
  { id: 6, r: 4, c: 6 },
  { id: 7, r: 5, c: 5 },
  { id: 8, r: 6, c: 4 },
  { id: 9, r: 6, c: 3 },
  { id: 10, r: 6, c: 2 },
  { id: 11, r: 5, c: 1 },
  { id: 12, r: 4, c: 0 },
  { id: 13, r: 3, c: 0 },
  { id: 14, r: 2, c: 0 },
  { id: 15, r: 1, c: 1 },
  { id: 16, r: 0, c: 2 },
];

const FAST_PRESETS: Record<string, { label: string; center: number; ring: number[]; desc: string }> = {
  corner: {
    label: 'Sharp Dark Corner (12 contiguous brighter ✓)',
    center: 90,
    // Pixels 1..12 are bright (165..185), pixels 13..16 belong to the dark wedge (~85)
    ring: [175, 180, 178, 172, 182, 176, 170, 168, 175, 184, 179, 171, 88, 84, 92, 86],
    desc: '12 consecutive ring pixels exceed I(p) + t → FAST triggers a corner in microseconds!',
  },
  edge: {
    label: 'Straight Edge (Only 8 contiguous ✗)',
    center: 100,
    ring: [175, 178, 180, 172, 176, 174, 170, 168, 95, 92, 98, 94, 90, 96, 102, 99],
    desc: 'A straight boundary lights up only half the circle (8 pixels < 12) → rejected as an edge!',
  },
  flat: {
    label: 'Flat Patch (0 pass ✗)',
    center: 120,
    ring: [122, 118, 125, 119, 121, 124, 117, 120, 123, 118, 122, 121, 119, 124, 116, 120],
    desc: 'All neighbors stay within I(p) ± t → zero pixels pass → immediately rejected after checking just pixels 1, 5, 9, 13!',
  },
  noisy: {
    label: 'Noisy Low-Light Corner (Arc broken ✗)',
    center: 90,
    // Pixel 6 drops due to sensor noise, splitting the 12-arc into 5 + 6!
    ring: [152, 158, 150, 154, 148, 108, 151, 155, 149, 156, 153, 147, 88, 85, 91, 87],
    desc: 'Single noisy pixel (#6) breaks the contiguous arc into 5 + 6 (< 12) → shows FAST’s Slide 75 noise sensitivity!',
  },
};

function longestContiguousRun(flags: boolean[]): { bestLen: number; bestSet: Set<number> } {
  const n = flags.length;
  if (flags.every(Boolean)) {
    return { bestLen: n, bestSet: new Set(flags.map((_, i) => i)) };
  }
  let bestLen = 0;
  let bestStart = -1;
  // Double array to handle wrap-around across 16 -> 1
  const doubled = [...flags, ...flags];
  let curLen = 0;
  let curStart = 0;
  for (let i = 0; i < doubled.length; i++) {
    if (doubled[i]) {
      if (curLen === 0) curStart = i;
      curLen++;
      if (curLen > bestLen && curLen <= n) {
        bestLen = curLen;
        bestStart = curStart;
      }
    } else {
      curLen = 0;
    }
  }
  const bestSet = new Set<number>();
  if (bestStart >= 0) {
    for (let k = 0; k < bestLen; k++) {
      bestSet.add((bestStart + k) % n);
    }
  }
  return { bestLen, bestSet };
}

// Slide 84 Master Recap Table — exact ratings from Lecture 06 Slide 84!
const SLIDE84_TABLE = [
  {
    detector: 'Harris',
    type: 'Corner',
    locAcc: '++++',
    descriptors: 'Patch, ZNCC, Census, BRIEF, ORB, SIFT',
    efficiency: '+++',
    reloc: '++ (with patch)',
    highlight: false,
  },
  {
    detector: 'Shi-Tomasi',
    type: 'Corner',
    locAcc: '++++',
    descriptors: 'Patch, ZNCC, Census, BRIEF, ORB, SIFT',
    efficiency: '+++',
    reloc: '++ (with patch)',
    highlight: false,
  },
  {
    detector: 'FAST',
    type: 'Corner',
    locAcc: '++++',
    descriptors: 'Patch, BRIEF, ORB, BRISK, FREAK',
    efficiency: '+++++ (<3 ms!)',
    reloc: '+++ (with ORB/BRISK)',
    highlight: false,
  },
  {
    detector: 'SIFT',
    type: 'Blob (DoG)',
    locAcc: '+++',
    descriptors: 'SIFT (128-D HOG), LIFT',
    efficiency: '++ (30 FPS CPU)',
    reloc: '+++++',
    highlight: true,
  },
  {
    detector: 'SURF',
    type: 'Blob (Box)',
    locAcc: '+++',
    descriptors: 'SURF (64-D / 128-D)',
    efficiency: '+++',
    reloc: '++++',
    highlight: false,
  },
  {
    detector: 'SuperPoint',
    type: 'Learned CNN',
    locAcc: '++',
    descriptors: 'SuperPoint (256-D learned)',
    efficiency: '+ (needs GPU)',
    reloc: '+++++ (best day/night!)',
    highlight: true,
  },
];

const EXAM_SCENARIOS = [
  {
    q: 'Micro-drone with NO GPU doing fast frame-to-frame Visual Odometry in bright daylight (tiny viewpoint change).',
    choices: ['FAST + ORB (or Harris + Patch)', 'SuperPoint (GPU CNN)', 'Exhaustive N²S Multi-Scale Patch'],
    answer: 0,
    why: 'FAST / Harris gives highest localization accuracy (++++) and ultra-high CPU efficiency (<3 ms for FAST!), while tiny frame-to-frame motion does not need heavy scale/viewpoint invariance.',
  },
  {
    q: 'Loop closure & relocalization from a 45° rotated viewpoint at 2× different distance on CPU.',
    choices: ['Harris + BRIEF', 'SIFT (or BRISK / FREAK)', 'FAST + Raw Patch SSD'],
    answer: 1,
    why: 'BRIEF is NOT scale or rotation invariant, and Harris collapses (~18%) at 2× zoom. SIFT (and BRISK/FREAK) are BOTH rotation & scale invariant with +++++ relocalization power!',
  },
  {
    q: 'Place recognition across extreme day-to-night illumination & season changes on a robot with an onboard GPU.',
    choices: ['FAST + BRIEF', 'SURF', 'SuperPoint (or LIFT)'],
    answer: 2,
    why: 'Learned descriptors (LIFT, SuperPoint) trained with severe lighting/homography augmentation dramatically outperform handcrafted gradients under extreme day-night changes (LIFT: 98.5 vs SIFT 34.1 matches on DTU!).',
  },
];

export function DetectorsDescriptorsZooLab({ lockedTab }: { lockedTab?: ZooTab } = {}) {
  const [internalTab, setTab] = useState<ZooTab>(lockedTab ?? 'fast');
  const tab = lockedTab ?? internalTab;

  // --- Tab 1: FAST 16-pixel Ring Simulator ---
  const [centerVal, setCenterVal] = useState(FAST_PRESETS.corner.center);
  const [ringVals, setRingVals] = useState<number[]>(FAST_PRESETS.corner.ring);
  const [thresholdT, setThresholdT] = useState(30);
  const [requiredN, setRequiredN] = useState(12);
  const [presetNote, setPresetNote] = useState(FAST_PRESETS.corner.desc);

  const fastEval = useMemo(() => {
    const brighter = ringVals.map((v) => v > centerVal + thresholdT);
    const darker = ringVals.map((v) => v < centerVal - thresholdT);
    const bRun = longestContiguousRun(brighter);
    const dRun = longestContiguousRun(darker);
    const isBrightCorner = bRun.bestLen >= requiredN;
    const isDarkCorner = dRun.bestLen >= requiredN;
    return {
      brighter,
      darker,
      bRun,
      dRun,
      isCorner: isBrightCorner || isDarkCorner,
      winningType: isBrightCorner ? 'brighter' : isDarkCorner ? 'darker' : 'none',
      bestLen: Math.max(bRun.bestLen, dRun.bestLen),
      bestSet: bRun.bestLen >= dRun.bestLen ? bRun.bestSet : dRun.bestSet,
    };
  }, [centerVal, ringVals, thresholdT, requiredN]);

  const applyFastPreset = (key: keyof typeof FAST_PRESETS) => {
    const p = FAST_PRESETS[key];
    setCenterVal(p.center);
    setRingVals([...p.ring]);
    setPresetNote(p.desc);
  };

  const toggleRingPixel = (idx: number) => {
    setRingVals((prev) => {
      const next = [...prev];
      const cur = next[idx];
      // Toggle between bright (> center+t), same (center), and dark (< center-t)
      if (cur > centerVal + thresholdT) {
        next[idx] = centerVal;
      } else if (cur < centerVal - thresholdT) {
        next[idx] = Math.min(255, centerVal + thresholdT + 45);
      } else {
        next[idx] = Math.max(0, centerVal - thresholdT - 45);
      }
      return next;
    });
    setPresetNote('Custom ring edited — click any numbered circle pixel to cycle Bright → Neutral → Dark!');
  };

  // --- Tab 2: Binary & Box Pattern Visualizer + Exam Scenarios ---
  const [pattern, setPattern] = useState<PatternId>('brisk');
  const [scenarioPicked, setScenarioPicked] = useState<Record<number, number>>({});

  return (
    <div className="space-y-6">
      {/* Header (hidden when embedded with lockedTab inside a thematic section) */}
      {!lockedTab && <div className="paper-card rounded-2xl p-6 space-y-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#dcfce7] border border-[#86efac] text-[#15803d] text-[11px] font-bold mb-2">
            Lecture 06 • Slides 74–84 (Classic, Binary &amp; Deep-Learned Features)
          </div>
          <h2 className="text-2xl font-extrabold text-stone-900">
            3. FAST, SURF, BRIEF, ORB, BRISK, FREAK, LIFT &amp; SuperPoint
          </h2>
          <p className="text-sm text-stone-600 mt-1 max-w-3xl leading-relaxed">
            SIFT is accurate and invariant, but float 128-D histograms and DoG pyramids take ~30 FPS on CPU.
            Slides 74–84 tour how mobile robotics sped up detection &amp; description by <strong>10×–100×</strong> (FAST + binary descriptors),
            how deep learning (LIFT, SuperPoint) pushed extreme lighting robustness, and ends with the <strong>Slide 84 Master Recap Table</strong>!
          </p>
        </div>

        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#e8e0cf]">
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
            Part A: Interactive FAST 16-Pixel Ring Lab (Slide 75)
          </button>
          <button
            type="button"
            onClick={() => setTab('zoo')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'zoo'
                ? 'bg-[#7e22ce] text-white border-[#7e22ce] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Part B: SURF, BRIEF, ORB, BRISK, FREAK, LIFT, SuperPoint &amp; Slide 84 Table
          </button>
        </div>
      </div>}

      {/* ================================================================= */}
      {/* PART A: INTERACTIVE FAST 16-PIXEL RING SIMULATOR (Slide 75)       */}
      {/* ================================================================= */}
      {tab === 'fast' && (
        <div className="paper-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-stone-900">
                FAST — Features from Accelerated Segment Test (Rosten &amp; Drummond, 2005/2010)
              </h3>
              <p className="text-xs text-stone-600 mt-1 max-w-2xl leading-relaxed">
                Inspect a circle of <strong>16 pixels</strong> around candidate pixel <MathTex tex="p" />.
                <MathTex tex="p" /> is a corner if there exist <strong><MathTex tex="N" /> contiguous pixels</strong> (typically{' '}
                <MathTex tex="N = 12" />) on the ring that are ALL brighter than <MathTex tex="I(p) + t" /> OR ALL darker than{' '}
                <MathTex tex="I(p) - t" />!
              </p>
            </div>
            <div
              className={`px-3.5 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 ${
                fastEval.isCorner
                  ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]'
                  : 'bg-[#fff1f2] border-[#f43f5e] text-[#be123c]'
              }`}
            >
              {fastEval.isCorner ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  FAST CORNER ✓ ({fastEval.bestLen} ≥ {requiredN} contiguous {fastEval.winningType})
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4" />
                  NOT A CORNER ({fastEval.bestLen} &lt; {requiredN} contiguous)
                </>
              )}
            </div>
          </div>

          {/* Presets */}
          <div className="flex flex-wrap gap-2">
            {(Object.keys(FAST_PRESETS) as (keyof typeof FAST_PRESETS)[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => applyFastPreset(k)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#faf6ec] hover:bg-[#efe7d6] border border-[#dcd2bc] text-stone-800 cursor-pointer"
              >
                {FAST_PRESETS[k].label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-6 items-start">
            {/* Interactive 7x7 Bresenham Circle Grid */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-stone-700 text-center">
                Click any numbered ring pixel (1–16) to flip it!
              </div>
              <div className="grid grid-cols-7 gap-1 p-2.5 rounded-xl bg-[#f5efe2] border border-[#dcd2bc] max-w-[300px] mx-auto">
                {Array.from({ length: 49 }, (_, flatIdx) => {
                  const r = Math.floor(flatIdx / 7);
                  const c = flatIdx % 7;
                  if (r === 3 && c === 3) {
                    return (
                      <div
                        key={flatIdx}
                        className="aspect-square rounded-lg bg-[#7e22ce] text-white flex flex-col items-center justify-center font-mono text-[10px] font-extrabold shadow-sm"
                        title={`Center p: I(p) = ${centerVal}`}
                      >
                        <span>p</span>
                        <span>{centerVal}</span>
                      </div>
                    );
                  }
                  const ringIdx = FAST_RING.findIndex((pt) => pt.r === r && pt.c === c);
                  if (ringIdx === -1) {
                    return (
                      <div
                        key={flatIdx}
                        className="aspect-square rounded-md bg-[#ede6d6]/50 border border-[#e2d9c5]/50"
                      />
                    );
                  }
                  const val = ringVals[ringIdx];
                  const isBright = fastEval.brighter[ringIdx];
                  const isDark = fastEval.darker[ringIdx];
                  const inBestArc = fastEval.bestSet.has(ringIdx);
                  return (
                    <button
                      key={flatIdx}
                      type="button"
                      onClick={() => toggleRingPixel(ringIdx)}
                      title={`Ring #${ringIdx + 1}: I = ${val} (click to flip)`}
                      className={`aspect-square rounded-lg border flex flex-col items-center justify-center font-mono leading-tight transition cursor-pointer ${
                        isBright
                          ? inBestArc
                            ? 'bg-[#15803d] text-white border-[#14532d] ring-2 ring-[#86efac]'
                            : 'bg-[#dcfce7] text-[#15803d] border-[#86efac]'
                          : isDark
                            ? inBestArc
                              ? 'bg-[#1d4ed8] text-white border-[#1e3a8a] ring-2 ring-[#93c5fd]'
                              : 'bg-[#dbeafe] text-[#1d4ed8] border-[#93c5fd]'
                            : 'bg-[#fffefb] text-stone-600 border-[#d6c9ae] hover:bg-[#f5efe2]'
                      }`}
                    >
                      <span className="text-[8px] font-bold opacity-80">#{ringIdx + 1}</span>
                      <span className="text-[10px] font-extrabold">{val}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-center gap-3 text-[10px] font-bold">
                <span className="text-[#15803d]">■ &gt; I(p)+t ({centerVal + thresholdT})</span>
                <span className="text-[#1d4ed8]">■ &lt; I(p)−t ({centerVal - thresholdT})</span>
                <span className="text-stone-500">□ Similar</span>
              </div>
            </div>

            {/* Sliders + Slide 75 Exam Takeaways */}
            <div className="space-y-4">
              <div className="rounded-xl bg-[#faf6ec] border border-[#e5decb] p-4 space-y-3">
                <SliderControl
                  label={<>Center Pixel Intensity <MathTex tex="I(p)" /></>}
                  value={centerVal}
                  min={20}
                  max={220}
                  step={5}
                  accent="image"
                  onChange={setCenterVal}
                />
                <SliderControl
                  label={<>Threshold <MathTex tex="t" /></>}
                  value={thresholdT}
                  min={5}
                  max={80}
                  step={5}
                  accent="intrinsics"
                  onChange={setThresholdT}
                />
                <SliderControl
                  label={<>Required Contiguous Pixels <MathTex tex="N" /> (FAST-9 vs. FAST-12)</>}
                  value={requiredN}
                  min={9}
                  max={12}
                  step={1}
                  accent="world"
                  onChange={setRequiredN}
                  quickButtons={[
                    { label: 'FAST-9', value: 9 },
                    { label: 'FAST-12 (Slide 75)', value: 12 },
                  ]}
                />
              </div>

              <div className="rounded-xl bg-[#fffefb] border border-[#dfd7c6] p-3.5 text-xs text-stone-700 leading-relaxed">
                <strong>Current State:</strong> {presetNote}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#f4fbf6] border border-[#86efac] p-3.5 space-y-1">
                  <div className="font-bold text-[#15803d]">Why FAST Is the Fastest Detector Ever</div>
                  <p className="text-stone-700 leading-relaxed">
                    Runs at <strong>100M pixels/sec (&lt; 3 ms for VGA 640×480)</strong>! High-speed rejection test checks just pixels{' '}
                    <strong>#1, #5, #9, #13</strong> first: for <MathTex tex="N=12" />, at least 3 of those 4 MUST pass — rejecting ~95% of non-corners in 4 integer comparisons!
                  </p>
                </div>
                <div className="rounded-xl bg-[#fff1f2] border border-[#fda4af] p-3.5 space-y-1">
                  <div className="font-bold text-[#be123c] flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> Main Weakness &amp; Origin (Slide 75)
                  </div>
                  <p className="text-stone-700 leading-relaxed">
                    <strong>Very sensitive to image noise</strong> (e.g., low-light cameras — click “Noisy Low-Light” above!).
                    Originally proposed to quickly <em>scout candidate corners</em> and then score/filter them with Harris!
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* PART B: SURF, BINARY DESCRIPTORS, LIFT, SUPERPOINT & SLIDE 84     */}
      {/* ================================================================= */}
      {tab === 'zoo' && (
        <div className="space-y-6">
          {/* 1. Interactive Sampling Pattern Explorer (Slides 76-80) */}
          <div className="paper-card rounded-2xl p-6 space-y-5">
            <div>
              <h3 className="text-lg font-bold text-stone-900">
                Interactive Pattern Explorer: SURF, BRIEF, ORB, BRISK &amp; FREAK (Slides 76–80)
              </h3>
              <p className="text-xs text-stone-600 mt-0.5">
                Click each classical method to compare its <strong>sampling pattern, invariances, speed, and exam pros/cons</strong>!
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'surf', label: 'SURF (2006) — Box Filters' },
                  { id: 'brief', label: 'BRIEF (2010) — Random Pairs' },
                  { id: 'orb', label: 'ORB (2011) — FAST + Rotated BRIEF' },
                  { id: 'brisk', label: 'BRISK (2011) — Concentric Rings' },
                  { id: 'freak', label: 'FREAK (2012) — Human Retina' },
                ] as { id: PatternId; label: string }[]
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPattern(p.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    pattern === p.id
                      ? 'bg-[#1d4ed8] text-white border-[#1d4ed8] shadow-sm'
                      : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[230px_1fr] gap-5 items-center">
              {/* Pattern SVG Diagram */}
              <svg
                viewBox="0 0 180 180"
                className="w-48 h-48 mx-auto rounded-xl border border-[#dfd7c6]"
                style={{ backgroundColor: '#fdfbf5' }}
              >
                <rect width="180" height="180" fill="#fdfbf5" />
                {pattern === 'surf' && (
                  <g>
                    {/* Box filter approximation of Dyy (Slide 76!) */}
                    <rect x="30" y="24" width="120" height="132" fill="#e2e8f0" stroke="#334155" strokeWidth="1.5" />
                    <rect x="44" y="34" width="92" height="32" fill="#ffffff" stroke="#1d4ed8" strokeWidth="1.5" />
                    <rect x="44" y="74" width="92" height="32" fill="#1e293b" stroke="#1d4ed8" strokeWidth="1.5" />
                    <rect x="44" y="114" width="92" height="32" fill="#ffffff" stroke="#1d4ed8" strokeWidth="1.5" />
                    <text x="90" y="54" textAnchor="middle" fontSize="11" fontWeight="800" fill="#15803d">+1</text>
                    <text x="90" y="94" textAnchor="middle" fontSize="11" fontWeight="800" fill="#ffffff">−2</text>
                    <text x="90" y="134" textAnchor="middle" fontSize="11" fontWeight="800" fill="#15803d">+1</text>
                    <text x="90" y="172" textAnchor="middle" fontSize="9" fontWeight="700" fill="#475569">
                      Integral-Image Box Filter ≈ Dyy
                    </text>
                  </g>
                )}

                {(pattern === 'brief' || pattern === 'orb') && (
                  <g transform={pattern === 'orb' ? 'rotate(35 90 90)' : undefined}>
                    <rect x="26" y="26" width="128" height="128" rx="6" fill="#faf6ec" stroke="#94a3b8" strokeDasharray="4 3" />
                    {/* Fixed random comparison pairs */}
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
                        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={pattern === 'orb' ? '#15803d' : '#7e22ce'} strokeWidth="1.6" />
                        <circle cx={x1} cy={y1} r="3" fill="#1d4ed8" />
                        <circle cx={x2} cy={y2} r="3" fill="#c2410c" />
                      </g>
                    ))}
                    {pattern === 'orb' && (
                      <g>
                        <line x1="90" y1="90" x2="146" y2="90" stroke="#c2410c" strokeWidth="2.8" />
                        <polygon points="150,90 140,84 140,96" fill="#c2410c" />
                      </g>
                    )}
                    <text x="90" y="172" textAnchor="middle" fontSize="9" fontWeight="700" fill="#475569">
                      {pattern === 'brief' ? 'Fixed random pairs (NOT rotated!)' : 'Rotated pairs along orientation θ!'}
                    </text>
                  </g>
                )}

                {pattern === 'brisk' && (
                  <g>
                    {/* Concentric radial rings: red = Gaussian smoothing circles, blue = sample points (Slide 79!) */}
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

                {pattern === 'freak' && (
                  <g>
                    {/* Human retina log-polar overlapping receptive fields (denser near fovea center!) */}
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
                      Retinal log-polar + coarse-to-fine cascade
                    </text>
                  </g>
                )}
              </svg>

              {/* Detailed Exam Card for selected pattern */}
              <div className="rounded-xl bg-[#faf6ec] border border-[#e5decb] p-4 space-y-2.5 text-xs">
                {pattern === 'surf' && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[#1d4ed8]">SURF — Speeded Up Robust Features (Bay et al. 2006 • Slide 76)</span>
                      <span className="px-2 py-0.5 rounded bg-[#dbeafe] text-[#1d4ed8] font-bold">Scale ✓ • Rotation ✓</span>
                    </div>
                    <p className="text-stone-700 leading-relaxed">
                      <strong>Core Idea:</strong> Approximates Gaussian 2nd-order derivatives (Hessian/LoG) with simple <strong>rectangular box filters</strong> evaluated in <MathTex tex="O(1)" /> time using <strong>Integral Images</strong>!
                    </p>
                    <p className="text-stone-700">
                      <strong>Advantage over SIFT:</strong> Much faster to compute AND uses a shorter float descriptor (typically 64-D instead of 128-D), while remaining rotation &amp; scale invariant.
                    </p>
                  </>
                )}

                {pattern === 'brief' && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[#7e22ce]">BRIEF — Binary Robust Independent Elementary Features (Calonder et al. 2010 • Slide 77)</span>
                      <span className="px-2 py-0.5 rounded bg-[#ffe4e6] text-[#be123c] font-bold">Scale ✗ • Rotation ✗</span>
                    </div>
                    <p className="text-stone-700 leading-relaxed">
                      <strong>Core Idea:</strong> Smooth the patch, then run <strong>128 (or 256) fixed random intensity tests</strong>{' '}
                      <MathTex tex="b_i = [I(p_1^i) < I(p_2^i)]" /> → pure binary bit string matched via <strong>Hamming distance (XOR)</strong>!
                    </p>
                    <p className="text-stone-700">
                      <strong>Exam Trap:</strong> Blazing fast and tiny memory, <strong>BUT NOT rotation or scale invariant!</strong> Only works if camera roll/scale stays nearly constant.
                    </p>
                  </>
                )}

                {pattern === 'orb' && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[#15803d]">ORB — Oriented FAST and Rotated BRIEF (Rublee et al. 2011 • Slide 78)</span>
                      <span className="px-2 py-0.5 rounded bg-[#dcfce7] text-[#15803d] font-bold">Rotation ✓ • Binary Fast ✓</span>
                    </div>
                    <p className="text-stone-700 leading-relaxed">
                      <strong>Core Idea:</strong> Combines the ultra-fast <strong>FAST</strong> detector (with an intensity-centroid orientation angle <MathTex tex="\theta" /> + image pyramid for multi-scale) with <strong>Rotated BRIEF</strong> (steers the binary test pairs by <MathTex tex="\theta" />)!
                    </p>
                    <p className="text-stone-700">
                      <strong>Why famous in robotics (ORB-SLAM!):</strong> Patent-free, real-time on CPU, rotation invariant, binary Hamming matching!
                    </p>
                  </>
                )}

                {pattern === 'brisk' && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[#1d4ed8]">BRISK — Binary Robust Invariant Scalable Keypoints (Leutenegger et al. 2011 • Slide 79)</span>
                      <span className="px-2 py-0.5 rounded bg-[#dcfce7] text-[#15803d] font-bold">Scale ✓ • Rotation ✓ • 10× &gt; SURF</span>
                    </div>
                    <p className="text-stone-700 leading-relaxed">
                      <strong>Core Idea:</strong> FAST-based scale-space detector + binary descriptor sampled on <strong>radially symmetric concentric rings</strong> (blue = sample points, red = Gaussian smoothing circles growing with radius). Uses long-distance pairs for orientation and short-distance pairs for the binary descriptor!
                    </p>
                    <p className="text-stone-700">
                      <strong>Key Stat (Slide 79):</strong> Rotation &amp; scale invariant, binary Hamming matching, and <strong>10× faster than SURF</strong>!
                    </p>
                  </>
                )}

                {pattern === 'freak' && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[#7e22ce]">FREAK — Fast Retina Keypoint (Alahi et al. 2012 • Slide 80)</span>
                      <span className="px-2 py-0.5 rounded bg-[#dcfce7] text-[#15803d] font-bold">Scale ✓ • Rotation ✓ • Cascade ✓</span>
                    </div>
                    <p className="text-stone-700 leading-relaxed">
                      <strong>Core Idea:</strong> Inspired by the <strong>human retina</strong> — log-polar sampling grid with overlapping receptive fields (denser near center, coarser outside) + learned most-discriminative pairs.
                    </p>
                    <p className="text-stone-700">
                      <strong>Coarse-to-Fine Cascaded Matching:</strong> Compares the first half of the bits (coarse peripheral structure) first — rejects &gt;90% of bad candidates before even reading the fine bits! Faster &amp; lower memory than SIFT, SURF, and BRISK!
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 2. Deep-Learned Features: LIFT vs. SuperPoint (Slides 81-83) */}
          <div className="paper-card rounded-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
              <Brain className="w-5 h-5 text-[#7e22ce]" />
              Deep-Learned Features: LIFT vs. SuperPoint (Slides 81–83)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* LIFT */}
              <div className="rounded-xl border border-[#d8b4fe] bg-[#faf5ff] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-[#7e22ce]">LIFT (Yi et al. 2016 • Slides 81–82)</span>
                  <span className="px-2 py-0.5 rounded bg-[#f3e8ff] text-[#7e22ce] font-mono font-bold text-[10px]">
                    3 Disjoint CNNs
                  </span>
                </div>
                <p className="text-stone-700 leading-relaxed">
                  <strong>Learned Invariant Feature Transform:</strong> Replaces the entire SIFT pipeline with <strong>3 separate (disjoint) neural networks</strong> trained self-supervised from SfM tracks:
                </p>
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold py-1.5 px-2 rounded-lg bg-[#fffefb] border border-[#e9d5ff]">
                  <span className="px-2 py-0.5 rounded bg-[#dcfce7] text-[#15803d]">1. Detector CNN</span>
                  <span>→</span>
                  <span className="px-2 py-0.5 rounded bg-[#dbeafe] text-[#1d4ed8]">2. Orientation CNN</span>
                  <span>→</span>
                  <span className="px-2 py-0.5 rounded bg-[#f3e8ff] text-[#7e22ce]">3. 128-D Descriptor CNN</span>
                </div>
                <p className="text-stone-700 leading-relaxed">
                  <strong>Exam Stat (Slide 82):</strong> Illumination is randomized during training → dramatically outperforms SIFT under harsh lighting changes (<strong>avg 98.5 matches vs. SIFT’s 34.1</strong> on DTU dataset!).
                </p>
              </div>

              {/* SuperPoint */}
              <div className="rounded-xl border border-[#93c5fd] bg-[#f4f8ff] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-[#1d4ed8]">SuperPoint (DeTone et al. 2018 • Slide 83)</span>
                  <span className="px-2 py-0.5 rounded bg-[#dbeafe] text-[#1d4ed8] font-mono font-bold text-[10px]">
                    1 Joint Shared CNN
                  </span>
                </div>
                <p className="text-stone-700 leading-relaxed">
                  <strong>Self-Supervised Joint Architecture:</strong> ONE shared convolutional encoder splits into two heads — an <strong>Interest Point Decoder</strong> and a <strong>Descriptor Decoder</strong> — pre-trained on synthetic shapes (MagicPoint) then fine-tuned on real images via homographic adaptation.
                </p>
                <div className="rounded-lg bg-[#fffefb] border border-[#bfdbfe] p-2.5 text-[11px] text-stone-700">
                  <strong className="text-[#c2410c]">Slide 83 Exact Trade-Off (Exam Must-Know!):</strong>
                  <ul className="list-disc pl-4 mt-1 space-y-0.5">
                    <li>Detector localization is <strong>slightly LESS accurate</strong> than SIFT/LIFT (<code className="font-mono font-bold">++</code> vs. <code className="font-mono font-bold">+++</code>/<code className="font-mono font-bold">++++</code>).</li>
                    <li>Descriptor <strong>OUTPERFORMS both SIFT and LIFT</strong>!</li>
                    <li><strong>Slower</strong> than SIFT/LIFT on CPU (needs GPU for real-time).</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Slide 84 Master Recap Table */}
          <div className="paper-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
                <Table2 className="w-5 h-5 text-[#b45309]" />
                Slide 84 Master Recap Table — Memorize for the Exam!
              </h3>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#92400e]">
                Exact Slide 84 Ratings
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#dfd7c6]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f5efe2] border-b border-[#dcd2bc] text-stone-700">
                    <th className="py-2.5 px-3 font-extrabold">Detector</th>
                    <th className="py-2.5 px-3 font-extrabold">Type</th>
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
                      <td className="py-2.5 px-3 text-stone-600">{row.type}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#15803d]">{row.locAcc}</td>
                      <td className="py-2.5 px-3 text-stone-700">{row.descriptors}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#1d4ed8]">{row.efficiency}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#7e22ce]">{row.reloc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="text-[11px] text-stone-600 bg-[#faf6ec] border border-[#e5decb] rounded-xl p-3">
              <strong>Big Takeaway Pattern:</strong> Corners (<strong>Harris, Shi-Tomasi, FAST</strong>) win on{' '}
              <strong>Localization Accuracy (++++) &amp; Speed</strong> (best for short-baseline VO tracking!). Blobs &amp; Learned (<strong>SIFT, SURF, LIFT, SuperPoint</strong>) win on{' '}
              <strong>Relocalization &amp; Loop Closing (+++++)</strong> across big scale, viewpoint, and lighting jumps!
            </div>
          </div>

          {/* 4. Interactive Exam Scenario Picker */}
          <div className="paper-card rounded-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#15803d]" />
              Quick Exam Drill: Pick the Right Feature Family
            </h3>
            <div className="space-y-3">
              {EXAM_SCENARIOS.map((sc, idx) => {
                const picked = scenarioPicked[idx];
                const isDone = picked !== undefined;
                const isCorrect = picked === sc.answer;
                return (
                  <div key={idx} className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-4 space-y-2.5 text-xs">
                    <div className="font-bold text-stone-900">
                      Q{idx + 1}. {sc.q}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {sc.choices.map((ch, cIdx) => {
                        const selected = picked === cIdx;
                        const correctChoice = cIdx === sc.answer;
                        return (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => setScenarioPicked((prev) => ({ ...prev, [idx]: cIdx }))}
                            className={`px-3 py-1.5 rounded-lg font-semibold border transition cursor-pointer ${
                              !isDone
                                ? 'bg-[#faf6ec] border-[#dcd2bc] text-stone-800 hover:bg-[#efe8d8]'
                                : correctChoice
                                  ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]'
                                  : selected
                                    ? 'bg-[#ffe4e6] border-[#f43f5e] text-[#be123c]'
                                    : 'bg-[#f8f5ec] border-[#e5decb] text-stone-400'
                            }`}
                          >
                            {ch}
                          </button>
                        );
                      })}
                    </div>
                    {isDone && (
                      <div
                        className={`rounded-lg p-2.5 border ${
                          isCorrect
                            ? 'bg-[#f4fbf6] border-[#bbf7d0] text-[#15803d]'
                            : 'bg-[#fff8f1] border-[#fed7aa] text-[#c2410c]'
                        }`}
                      >
                        <strong>{isCorrect ? 'Correct! ✓ ' : 'Not quite — '}</strong>
                        <span className="text-stone-700">{sc.why}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
