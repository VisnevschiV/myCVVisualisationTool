import { useEffect, useMemo, useState } from 'react';
import {
  Crosshair,
  Zap,
  TrendingUp,
  CheckCircle2,
  Play,
  Pause,
  Info,
  XCircle,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import { NOTE_COLORS, WorkedExampleBox } from '../../components/NotebookPrimitives';
import { DEG2RAD, RAD2DEG } from '../../utils/math3d';

type PnpTab = 'points' | 'compare' | 'uncertainty';

// Concrete candidate poses for P3P / P4P visual disambiguation demo
const P4P_CANDIDATES = [
  { id: 1, label: 'Pose #1 (True)', lA: 3.0, lB: 3.2, lC: 2.8, errPx: 0.3, predDx: 268, predDy: 108, isTrue: true },
  { id: 2, label: 'Pose #2 (Ghost)', lA: 2.1, lB: 3.9, lC: 2.4, errPx: 46.8, predDx: 226, predDy: 86, isTrue: false },
  { id: 3, label: 'Pose #3 (Ghost)', lA: 4.1, lB: 2.3, lC: 3.6, errPx: 89.4, predDx: 325, predDy: 158, isTrue: false },
  { id: 4, label: 'Pose #4 (Ghost)', lA: 1.8, lB: 2.2, lC: 4.2, errPx: 127.5, predDx: 205, predDy: 162, isTrue: false },
];

export function PnpLocalizationLab() {
  const [tab, setTab] = useState<PnpTab>('points');

  // --- Tab 1: 1 / 2 / 3 / 4 Points Explorer ---
  const [numPts, setNumPts] = useState<1 | 2 | 3 | 4>(1);

  // P1P state
  const [p1pLA, setP1pLA] = useState(3.0);         // unknown ray length L_A in meters!
  const [p1pOrbitDeg, setP1pOrbitDeg] = useState(18); // free rotation around landmark A
  const [p1pPlaying, setP1pPlaying] = useState(false);

  // P2P state
  const [p2pAngleDeg, setP2pAngleDeg] = useState(46); // position of C along the inscribed circle!
  const [p2pPlaying, setP2pPlaying] = useState(false);

  // P3P & P4P state
  const [p3pCandIdx, setP3pCandIdx] = useState(0); // 0..3 candidate pose from quartic
  const [p4pPlaying, setP4pPlaying] = useState(false);

  // --- Tab 3: Drone Racing Quadratic Uncertainty (Slide 72 & Slide 89!) ---
  const [droneDistM, setDroneDistM] = useState(5.0);     // Z in meters
  const [gateWidthM, setGateWidthM] = useState(1.5);     // Known gate width W in meters
  const [focalPx, setFocalPx] = useState(400);           // Camera focal length alpha in pixels
  const [pixelNoisePx, setPixelNoisePx] = useState(1.0); // Corner detection error Delta w in px

  // P1P animation: sweeps L_A and orbits camera around A while pixel stays pinned at (320, 240)!
  useEffect(() => {
    if (!p1pPlaying || numPts !== 1 || tab !== 'points') {
      if (p1pPlaying && (numPts !== 1 || tab !== 'points')) setP1pPlaying(false);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      setP1pLA(+(3.3 + 2.0 * Math.sin(t * 1.15)).toFixed(2));
      setP1pOrbitDeg(Math.round(42 * Math.sin(t * 0.72)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [p1pPlaying, numPts, tab]);

  // P2P animation: slides Camera C smoothly along the constant-inscribed-angle circle!
  useEffect(() => {
    if (!p2pPlaying || numPts !== 2 || tab !== 'points') {
      if (p2pPlaying && (numPts !== 2 || tab !== 'points')) setP2pPlaying(false);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      setP2pAngleDeg(Math.round(50 + 40 * Math.sin(t * 1.1)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [p2pPlaying, numPts, tab]);

  // P4P animation: steps through Candidate Poses 1 -> 4 to check reprojection of 4th point D!
  useEffect(() => {
    if (!p4pPlaying || (numPts !== 3 && numPts !== 4) || tab !== 'points') {
      if (p4pPlaying && (tab !== 'points' || (numPts !== 3 && numPts !== 4))) setP4pPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setP3pCandIdx((i) => (i + 1) % P4P_CANDIDATES.length);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [p4pPlaying, numPts, tab]);

  // P2P Circle geometry (Slide 43): Known segment s1 = 2.0 m, constant inscribed angle theta = 50°!
  const p2pGeom = useMemo(() => {
    const cx = 210;
    const cy = 128;
    const R = 86;
    // Chord AB at bottom of circle: angles +40° and +140° (in SVG y-down) -> central angle 100° -> inscribed angle 50°!
    const angA = 140 * DEG2RAD;
    const angB = 40 * DEG2RAD;
    const Ax = cx + R * Math.cos(angA);
    const Ay = cy + R * Math.sin(angA);
    const Bx = cx + R * Math.cos(angB);
    const By = cy + R * Math.sin(angB);

    // Camera C moves along the upper major arc
    const angC = (-185 + (p2pAngleDeg / 100) * 190) * DEG2RAD;
    const Cx = cx + R * Math.cos(angC);
    const Cy = cy + R * Math.sin(angC);

    // Real-world scaling: chord AB = s1 = 2.00 meters!
    const chordPx = Math.hypot(Bx - Ax, By - Ay);
    const metersPerPx = 2.0 / chordPx;

    const vAx = Ax - Cx;
    const vAy = Ay - Cy;
    const vBx = Bx - Cx;
    const vBy = By - Cy;
    const lenAPx = Math.hypot(vAx, vAy);
    const lenBPx = Math.hypot(vBx, vBy);
    const lAMeters = lenAPx * metersPerPx;
    const lBMeters = lenBPx * metersPerPx;

    const dot = vAx * vBx + vAy * vBy;
    const thetaRad = Math.acos(Math.max(-1, Math.min(1, dot / (lenAPx * lenBPx))));
    const thetaDeg = thetaRad * RAD2DEG;
    const lawOfCosRhs = lAMeters * lAMeters + lBMeters * lBMeters - 2 * lAMeters * lBMeters * Math.cos(thetaRad);
    const maxDiameterM = 2.0 / Math.sin(thetaRad);

    return {
      cx,
      cy,
      R,
      Ax,
      Ay,
      Bx,
      By,
      Cx,
      Cy,
      thetaDeg,
      lAMeters,
      lBMeters,
      lawOfCosRhs,
      maxDiameterM,
    };
  }, [p2pAngleDeg]);

  // Quadratic Uncertainty computation (Slide 72 proof!)
  const unc = useMemo(() => {
    const wPx = (focalPx * gateWidthM) / droneDistM;
    const deltaZ = ((droneDistM * droneDistM) / (focalPx * gateWidthM)) * pixelNoisePx;
    const deltaX = (droneDistM / focalPx) * pixelNoisePx;
    return { wPx, deltaZ, deltaX };
  }, [droneDistM, gateWidthM, focalPx, pixelNoisePx]);

  const activeCand = P4P_CANDIDATES[p3pCandIdx] ?? P4P_CANDIDATES[0];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#f3e8ff] border border-[#d8b4fe] text-[#7e22ce] text-xs font-semibold">
            <Crosshair className="w-3.5 h-3.5" />
            Camera Localization — Perspective-n-Point (PnP) (Slides 40–58, 72)
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
            PnP Pose Estimation: P1P → P4P, EPnP vs DLT &amp; Quadratic Uncertainty
          </h2>
          <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
            <strong>Inputs:</strong> known <strong className="text-[#15803d]">world 3D points</strong>,{' '}
            <strong className="text-[#7e22ce]">measured image pixels</strong>, and{' '}
            <strong className="text-[#b45309]">known intrinsics <MathTex tex="K" /></strong>. Each pixel gives a known
            camera ray, while camera-frame depth <MathTex tex="\textcolor{#1d4ed8}{L}" /> is unknown; each 3D–2D match
            contributes <strong>two image constraints</strong>. <strong>PnP</strong> names the problem,{' '}
            <strong>P3P</strong> is the 3-point case (up to 4 candidate poses), and <strong>EPnP</strong> is a solver
            for <strong>four or more suitable correspondences</strong> (including planar configurations).
          </p>
        </div>

        {/* Clean 3-Tab Switcher */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { id: 'points', title: '1. P1P / P2P / P3P / P4P', sub: 'What is L? Math & examples for each n' },
            { id: 'compare', title: '2. EPnP vs DLT vs RANSAC', sub: 'Accuracy, noise & speed' },
            { id: 'uncertainty', title: '3. Quadratic Depth Uncertainty', sub: 'Slide 72 & Slide 89 proof!' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as PnpTab)}
              className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                tab === t.id
                  ? 'bg-[#fffefb] border-[#7e22ce] shadow-sm ring-2 ring-[#7e22ce]/15 text-stone-900'
                  : 'bg-[#f8f4ea] border-[#e4dccb] text-stone-700 hover:bg-[#fffefb]'
              }`}
            >
              <div className="text-xs font-bold">{t.title}</div>
              <div className="text-[11px] text-stone-500 mt-0.5">{t.sub}</div>
            </button>
          ))}
        </div>
      </div>

      {/* =====================================================================
          TAB 1: 1, 2, 3, 4 POINTS (P1P / P2P / P3P / P4P)
         ===================================================================== */}
      {tab === 'points' && (
        <div className="space-y-5">
          {/* Crystal-Clear Symbol Legend: What is L, f_hat, s, theta?! */}
          <div className="rounded-2xl border border-[#93c5fd] bg-[#eff6ff] p-4 space-y-2">
            <div className="text-xs font-bold text-[#1d4ed8] flex items-center gap-1.5">
              <Info className="w-4 h-4 shrink-0" />
              First: What does every symbol mean in PnP? (Especially <MathTex tex="\textcolor{#1d4ed8}{L}" />!)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs text-stone-800">
              <div className="rounded-xl bg-[#fffefb] border border-[#bfdbfe] p-2.5">
                <div className="font-bold text-[#1d4ed8]">
                  <MathTex tex="L_A = \|C \to A\|_2" /> (UNKNOWN!)
                </div>
                <p className="text-[11px] text-stone-700 mt-0.5 leading-relaxed">
                  The <strong>straight-line distance (in meters)</strong> from the camera center{' '}
                  <MathTex tex="C" /> along the viewing ray to 3D point <MathTex tex="A" />. Finding{' '}
                  <MathTex tex="L" /> places <MathTex tex="A" /> in Camera coordinates:{' '}
                  <MathTex tex="{}_C P_A = L_A \hat{f}_A" />.
                </p>
              </div>
              <div className="rounded-xl bg-[#fffefb] border border-[#d8b4fe] p-2.5">
                <div className="font-bold text-[#7e22ce]">
                  <MathTex tex="\hat{f}_A, \; \theta_{AB}" /> (KNOWN from pixels + K!)
                </div>
                <p className="text-[11px] text-stone-700 mt-0.5 leading-relaxed">
                  Since <MathTex tex="\textcolor{#b45309}{K}" /> is known, each pixel gives unit ray{' '}
                  <MathTex tex="\hat{f}_A = \frac{K^{-1}[u,v,1]^T}{\|K^{-1}[u,v,1]^T\|}" />. The angle between any two
                  rays is known via <MathTex tex="\cos\theta_{AB} = \hat{f}_A \cdot \hat{f}_B" />.
                </p>
              </div>
              <div className="rounded-xl bg-[#fffefb] border border-[#86efac] p-2.5">
                <div className="font-bold text-[#15803d]">
                  <MathTex tex="s_1, s_2, s_3" /> (KNOWN 3D distances!)
                </div>
                <p className="text-[11px] text-stone-700 mt-0.5 leading-relaxed">
                  The real-world distances between the known 3D landmarks, e.g.{' '}
                  <MathTex tex="s_1 = \|P_A^W - P_B^W\|_2" />. (Needs at least 2 points to exist!)
                </p>
              </div>
            </div>
          </div>

          {/* Number of points selector */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { n: 1 as const, name: 'P1P (1 Point)', badge: 'Infinite (Unbounded)', eqs: '2 eqs / 6 DoF', color: 'text-[#be123c]' },
              { n: 2 as const, name: 'P2P (2 Points)', badge: 'Infinite (Bounded)', eqs: '4 eqs / 6 DoF', color: 'text-[#b45309]' },
              { n: 3 as const, name: 'P3P (3 Points)', badge: 'Up to 4 Poses', eqs: '6 eqs / 6 DoF', color: 'text-[#1d4ed8]' },
              { n: 4 as const, name: '3 + 1 Points (4th Check)', badge: 'Usually Resolves P3P', eqs: '8 eqs / 6 DoF', color: 'text-[#15803d]' },
            ].map((item) => (
              <button
                key={item.n}
                type="button"
                onClick={() => {
                  setP1pPlaying(false);
                  setP2pPlaying(false);
                  setP4pPlaying(false);
                  setNumPts(item.n);
                }}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                  numPts === item.n
                    ? 'bg-[#fffefb] border-[#1d4ed8] shadow-sm ring-2 ring-[#1d4ed8]/15 text-stone-900'
                    : 'bg-[#f8f4ea] border-[#e4dccb] text-stone-700 hover:bg-[#fffefb]'
                }`}
              >
                <div className="text-sm font-extrabold">{item.name}</div>
                <div className={`text-xs font-bold mt-0.5 ${item.color}`}>{item.badge}</div>
                <div className="text-[11px] font-mono text-stone-500 mt-0.5">{item.eqs}</div>
              </button>
            ))}
          </div>

          {/* =================================================================
              CASE 1: P1P (1 POINT) — INTERACTIVE VISUAL + DEDICATED MATH + EXAMPLE
             ================================================================= */}
          {numPts === 1 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: P1P Interactive Diagram */}
              <div className="lg:col-span-7 rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-stone-900">
                    1 Point (P1P): Infinite Unbounded Solutions (Slide 42)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setP1pPlaying((p) => !p)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      p1pPlaying ? 'bg-[#b45309] text-white' : 'bg-[#1d4ed8] hover:bg-[#1e40af] text-white'
                    }`}
                  >
                    {p1pPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                    {p1pPlaying ? 'Pause' : 'Animate Free L_A & Orbit'}
                  </button>
                </div>

                <svg
                  viewBox="0 0 460 250"
                  style={{ backgroundColor: '#fdfbf5' }}
                  className="w-full h-auto rounded-xl border border-[#e4dccb]"
                >
                  <defs>
                    <pattern id="p1p-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <circle cx="10" cy="10" r="1" fill="#ded6c6" />
                    </pattern>
                  </defs>
                  <rect x={0} y={0} width={460} height={250} fill="#fdfbf5" />
                  <rect x={0} y={0} width={460} height={250} fill="url(#p1p-grid)" />

                  {(() => {
                    // Fixed world landmark A on the right; camera C orbits on sphere of radius L_A around A!
                    const Ax = 310;
                    const Ay = 132;
                    const radiusPx = 30 + p1pLA * 30; // 1m -> 60px, 6m -> 210px
                    const ang = (180 + p1pOrbitDeg) * DEG2RAD;
                    const Cx = Ax + radiusPx * Math.cos(ang);
                    const Cy = Ay + radiusPx * Math.sin(ang);

                    // Unit vector from C toward A
                    const ux = (Ax - Cx) / (radiusPx || 1);
                    const uy = (Ay - Cy) / (radiusPx || 1);

                    return (
                      <>
                        {/* Sphere of radius L_A around fixed 3D point A (all cameras on this sphere see A at the same pixel!) */}
                        <circle
                          cx={Ax}
                          cy={Ay}
                          r={radiusPx}
                          fill="rgba(29, 78, 216, 0.05)"
                          stroke="#93c5fd"
                          strokeWidth={1.6}
                          strokeDasharray="5 4"
                        />

                        {/* Infinite ray line extending past C and A */}
                        <line
                          x1={Cx - ux * 28}
                          y1={Cy - uy * 28}
                          x2={Ax + ux * 26}
                          y2={Ay + uy * 26}
                          stroke="#cbd5e1"
                          strokeWidth={1.3}
                          strokeDasharray="4 4"
                        />

                        {/* Active ray length segment L_A from C to A */}
                        <line x1={Cx} y1={Cy} x2={Ax} y2={Ay} stroke={NOTE_COLORS.camera} strokeWidth={2.8} />

                        {/* Midpoint badge showing L_A */}
                        <rect
                          x={(Cx + Ax) / 2 - 42}
                          y={(Cy + Ay) / 2 - 22}
                          width={84}
                          height={20}
                          rx={6}
                          fill="#dbeafe"
                          stroke="#1d4ed8"
                          strokeWidth={1.2}
                        />
                        <text
                          x={(Cx + Ax) / 2}
                          y={(Cy + Ay) / 2 - 8}
                          textAnchor="middle"
                          fill="#1d4ed8"
                          fontSize={11}
                          fontWeight={800}
                          fontFamily="JetBrains Mono"
                        >
                          L_A = {p1pLA.toFixed(2)} m
                        </text>

                        {/* Small camera frustum wedge at C pointing toward A */}
                        <polygon
                          points={`${Cx},${Cy} ${Cx + ux * 22 - uy * 12},${Cy + uy * 22 + ux * 12} ${Cx + ux * 22 + uy * 12},${Cy + uy * 22 - ux * 12}`}
                          fill="rgba(29, 78, 216, 0.22)"
                          stroke="#1d4ed8"
                          strokeWidth={1.5}
                        />
                        <circle cx={Cx} cy={Cy} r={6} fill={NOTE_COLORS.camera} stroke="#fffefb" strokeWidth={2} />
                        <text x={Cx - 16} y={Cy + 20} fill="#1d4ed8" fontSize={11} fontWeight={800}>
                          Camera C
                        </text>

                        {/* Fixed Known 3D Landmark A */}
                        <rect x={Ax - 6} y={Ay - 6} width={12} height={12} rx={2} fill={NOTE_COLORS.world} stroke="#fffefb" strokeWidth={2} />
                        <text x={Ax + 11} y={Ay + 4} fill={NOTE_COLORS.world} fontSize={12} fontWeight={800}>
                          A_W = (0,0,0)
                        </text>

                        {/* Inset: "What the Camera Image Sees" — pixel NEVER MOVES! */}
                        <g>
                          <rect x={12} y={12} width={144} height={68} rx={9} fill="#fffefb" stroke="#d8b4fe" strokeWidth={1.5} />
                          <text x={20} y={28} fill="#7e22ce" fontSize={10} fontWeight={800}>
                            Camera Photo (unchanged!)
                          </text>
                          <line x1={22} y1={52} x2={146} y2={52} stroke="#eee7d8" strokeWidth={1} />
                          <line x1={84} y1={34} x2={84} y2={72} stroke="#eee7d8" strokeWidth={1} />
                          <circle cx={84} cy={52} r={5} fill={NOTE_COLORS.image} />
                          <text x={93} y={66} fill="#7e22ce" fontSize={9.5} fontWeight={700} fontFamily="JetBrains Mono">
                            (320, 240) px ✓
                          </text>
                        </g>

                        <text x={14} y={236} fill="#57534e" fontSize={10.5} fontWeight={600}>
                          Every camera on every sphere of any radius L_A ∈ (0, ∞) sees the exact same pixel!
                        </text>
                      </>
                    );
                  })()}
                </svg>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <SliderControl
                    label={<>Pick ANY ray distance <MathTex tex="L_A" /> (unbounded!)</>}
                    value={p1pLA}
                    min={1.0}
                    max={6.0}
                    step={0.1}
                    decimals={1}
                    unit=" m"
                    accent="camera"
                    onChange={(v) => {
                      setP1pPlaying(false);
                      setP1pLA(v);
                    }}
                  />
                  <SliderControl
                    label="Orbit Camera around A (still same pixel!)"
                    value={p1pOrbitDeg}
                    min={-55}
                    max={55}
                    step={1}
                    unit="°"
                    accent="translation"
                    onChange={(v) => {
                      setP1pPlaying(false);
                      setP1pOrbitDeg(v);
                    }}
                  />
                </div>
              </div>

              {/* Right: P1P Calculation & Worked Example */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-2xl border border-[#fda4af] paper-card p-5 space-y-3">
                  <div className="text-xs font-bold text-[#be123c] uppercase">
                    P1P Calculation — Why Infinitely Many Unbounded Solutions?
                  </div>
                  <p className="text-xs text-stone-700 leading-relaxed">
                    With only <strong>1 point</strong>, there is <strong>no second landmark</strong>, so there is{' '}
                    <strong>no Law of Cosines equation</strong> at all! You only have the single bearing-ray equation:
                  </p>
                  <div className="rounded-xl paper-inset p-3">
                    <MathTex
                      tex="\textcolor{#1d4ed8}{{}_C P_A} = \textcolor{#1d4ed8}{L_A}\,\textcolor{#7e22ce}{\hat{f}_A} = \textcolor{#1d4ed8}{R}\,\textcolor{#15803d}{P_A^W} + \textcolor{#c2410c}{t}"
                      display
                    />
                  </div>
                  <ul className="text-xs text-stone-700 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li>
                      <strong>Degree-of-freedom count:</strong> Camera pose <MathTex tex="(R, t)" /> has{' '}
                      <strong>6 unknowns</strong>, but 1 pixel <MathTex tex="(u_A, v_A)" /> gives only{' '}
                      <strong>2 constraints</strong> → <strong>4 free DoFs</strong>!
                    </li>
                    <li>
                      <strong>Why unbounded?</strong> Pick <em>literally any</em> positive distance{' '}
                      <MathTex tex="\textcolor{#1d4ed8}{L_A \in (0, \infty)}" /> and <em>any</em> 3D rotation{' '}
                      <MathTex tex="\textcolor{#1d4ed8}{R \in SO(3)}" />, then solve directly for translation:
                      <MathTex
                        tex="\textcolor{#c2410c}{t} = \textcolor{#1d4ed8}{L_A}\textcolor{#7e22ce}{\hat{f}_A} - \textcolor{#1d4ed8}{R}\textcolor{#15803d}{P_A^W}"
                        display
                      />
                      Every single choice gives an exact 0-pixel-error solution!
                    </li>
                  </ul>
                </div>

                <WorkedExampleBox
                  title="Concrete P1P Numerical Example (Updates With Slider!)"
                  knowns={
                    <>
                      Calibrated <MathTex tex="f=500,\; c_x=320,\; c_y=240" />. One landmark at{' '}
                      <MathTex tex="\textcolor{#15803d}{P_A^W = (0, 0, 0)^T}" /> observed at image center{' '}
                      <MathTex tex="\textcolor{#7e22ce}{(u_A, v_A) = (320, 240)}" />.
                    </>
                  }
                  formula={
                    <MathTex
                      tex="\hat{f}_A = \frac{K^{-1}[320,240,1]^T}{\|K^{-1}[320,240,1]^T\|} = \begin{bmatrix}0\\0\\1\end{bmatrix}, \quad t = L_A\hat{f}_A - R P_A^W"
                      display
                    />
                  }
                  substitution={
                    <MathTex
                      tex={`\\text{Pick } \\textcolor{#1d4ed8}{L_A = ${p1pLA.toFixed(1)}\\text{ m}},\\; R = I \\implies \\textcolor{#c2410c}{t} = \\begin{bmatrix}0\\\\0\\\\${p1pLA.toFixed(1)}\\end{bmatrix} \\implies \\textcolor{#1d4ed8}{P_A^C} = \\begin{bmatrix}0\\\\0\\\\${p1pLA.toFixed(1)}\\end{bmatrix}`}
                      display
                    />
                  }
                  check={
                    <>
                      Reproject <MathTex tex="P_A^C" />: <MathTex tex={`u = 320 + 500\\cdot\\frac{0}{${p1pLA.toFixed(1)}} = 320`} />,{' '}
                      <MathTex tex="v = 240" /> ✓! Change <MathTex tex="L_A" /> to <MathTex tex="2\text{ m}" />,{' '}
                      <MathTex tex="5\text{ m}" />, or <MathTex tex="1000\text{ m}" /> — the pixel is{' '}
                      <strong>always (320, 240)</strong>!
                    </>
                  }
                />
              </div>
            </div>
          )}

          {/* =================================================================
              CASE 2: P2P (2 POINTS) — CONSTANT INSCRIBED ANGLE + 1 LAW OF COSINES
             ================================================================= */}
          {numPts === 2 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-stone-900">
                    2 Points (P2P): Constant Angle on a Circle (Slide 43)
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setP2pPlaying((p) => !p)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        p2pPlaying ? 'bg-[#b45309] text-white' : 'bg-[#1d4ed8] hover:bg-[#1e40af] text-white'
                      }`}
                    >
                      {p2pPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                      {p2pPlaying ? 'Pause' : 'Slide C Along Circle'}
                    </button>
                    <span className="font-mono text-xs font-bold text-[#7e22ce] bg-[#f3e8ff] border border-[#d8b4fe] px-2 py-0.5 rounded-md">
                      θ = {p2pGeom.thetaDeg.toFixed(1)}°
                    </span>
                  </div>
                </div>

                <svg
                  viewBox="0 0 420 255"
                  style={{ backgroundColor: '#fdfbf5' }}
                  className="w-full h-auto rounded-xl border border-[#e4dccb]"
                >
                  <defs>
                    <pattern id="p2p-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <circle cx="10" cy="10" r="1" fill="#ded6c6" />
                    </pattern>
                  </defs>
                  <rect x={0} y={0} width={420} height={255} fill="#fdfbf5" />
                  <rect x={0} y={0} width={420} height={255} fill="url(#p2p-grid)" />

                  {/* Inscribed-angle circle */}
                  <circle
                    cx={p2pGeom.cx}
                    cy={p2pGeom.cy}
                    r={p2pGeom.R}
                    fill="rgba(180, 83, 9, 0.04)"
                    stroke="#b45309"
                    strokeWidth={1.8}
                    strokeDasharray="6 4"
                  />

                  {/* Known 3D segment AB (World Green) */}
                  <line x1={p2pGeom.Ax} y1={p2pGeom.Ay} x2={p2pGeom.Bx} y2={p2pGeom.By} stroke={NOTE_COLORS.world} strokeWidth={4} />
                  <text x={(p2pGeom.Ax + p2pGeom.Bx) / 2} y={p2pGeom.Ay + 19} textAnchor="middle" fill={NOTE_COLORS.world} fontSize={11.5} fontWeight={800} fontFamily="JetBrains Mono">
                    s₁ = 2.00 m (known)
                  </text>

                  {/* Bearing rays C->A (L_A) and C->B (L_B) */}
                  <line x1={p2pGeom.Cx} y1={p2pGeom.Cy} x2={p2pGeom.Ax} y2={p2pGeom.Ay} stroke={NOTE_COLORS.camera} strokeWidth={2.4} />
                  <line x1={p2pGeom.Cx} y1={p2pGeom.Cy} x2={p2pGeom.Bx} y2={p2pGeom.By} stroke={NOTE_COLORS.camera} strokeWidth={2.4} />

                  {/* Live L_A and L_B labels */}
                  <text x={(p2pGeom.Cx + p2pGeom.Ax) / 2 - 28} y={(p2pGeom.Cy + p2pGeom.Ay) / 2} fill={NOTE_COLORS.camera} fontSize={11} fontWeight={800} fontFamily="JetBrains Mono">
                    L_A={p2pGeom.lAMeters.toFixed(2)}m
                  </text>
                  <text x={(p2pGeom.Cx + p2pGeom.Bx) / 2 + 6} y={(p2pGeom.Cy + p2pGeom.By) / 2} fill={NOTE_COLORS.camera} fontSize={11} fontWeight={800} fontFamily="JetBrains Mono">
                    L_B={p2pGeom.lBMeters.toFixed(2)}m
                  </text>

                  {/* Landmarks A and B */}
                  <rect x={p2pGeom.Ax - 6} y={p2pGeom.Ay - 6} width={12} height={12} rx={2} fill={NOTE_COLORS.world} stroke="#fffefb" strokeWidth={1.5} />
                  <text x={p2pGeom.Ax - 20} y={p2pGeom.Ay + 5} fill={NOTE_COLORS.world} fontSize={12} fontWeight={800}>A</text>
                  <rect x={p2pGeom.Bx - 6} y={p2pGeom.By - 6} width={12} height={12} rx={2} fill={NOTE_COLORS.world} stroke="#fffefb" strokeWidth={1.5} />
                  <text x={p2pGeom.Bx + 11} y={p2pGeom.By + 5} fill={NOTE_COLORS.world} fontSize={12} fontWeight={800}>B</text>

                  {/* Camera C */}
                  <circle cx={p2pGeom.Cx} cy={p2pGeom.Cy} r={7.5} fill={NOTE_COLORS.camera} stroke="#fffefb" strokeWidth={2} />
                  <text x={Math.min(315, Math.max(12, p2pGeom.Cx + 10))} y={Math.max(22, p2pGeom.Cy - 9)} fill={NOTE_COLORS.camera} fontSize={11.5} fontWeight={800}>
                    C (∠ACB = {p2pGeom.thetaDeg.toFixed(0)}°)
                  </text>
                </svg>

                <SliderControl
                  label="Slide Camera C along the circle (watch L_A and L_B trade off while θ stays 50°!)"
                  value={p2pAngleDeg}
                  min={8}
                  max={92}
                  step={1}
                  accent="amber"
                  onChange={(v) => {
                    setP2pPlaying(false);
                    setP2pAngleDeg(v);
                  }}
                />
              </div>

              {/* Right: P2P Dedicated Math & Live Substitution */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-2xl border border-[#fcd34d] paper-card p-5 space-y-3">
                  <div className="text-xs font-bold text-[#b45309] uppercase">
                    P2P Calculation — 1 Equation in 2 Unknowns (<MathTex tex="L_A, L_B" />)
                  </div>
                  <p className="text-xs text-stone-700 leading-relaxed">
                    With <strong>2 points</strong>, we finally have one known 3D distance{' '}
                    <MathTex tex="\textcolor{#15803d}{s_1 = \|A_W - B_W\|}" /> and one known angle{' '}
                    <MathTex tex="\textcolor{#7e22ce}{\theta_{AB}}" /> between the two rays — giving{' '}
                    <strong>one</strong> Law of Cosines equation:
                  </p>
                  <div className="rounded-xl paper-inset p-3">
                    <MathTex
                      tex="\textcolor{#15803d}{s_1^2} = \textcolor{#1d4ed8}{L_A^2} + \textcolor{#1d4ed8}{L_B^2} - 2\,\textcolor{#1d4ed8}{L_A L_B}\cos\textcolor{#7e22ce}{\theta_{AB}}"
                      display
                    />
                  </div>
                  <ul className="text-xs text-stone-700 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li>
                      <strong>Why infinite?</strong> 1 equation cannot solve 2 unknowns (<MathTex tex="L_A, L_B" />) — and
                      in 3D you can also revolve this circle around chord <MathTex tex="AB" /> (forming a{' '}
                      <strong>toroid</strong>: 6 DoF − 4 eqs = <strong>2 free DoFs</strong>).
                    </li>
                    <li>
                      <strong>Why bounded (unlike P1P)?</strong> By the Inscribed Angle Theorem, the camera is trapped on
                      a circle of finite diameter{' '}
                      <MathTex tex={`D_{\\max} = \\frac{s_1}{\\sin\\theta_{AB}} = \\frac{2.00}{\\sin 50^\\circ} = ${p2pGeom.maxDiameterM.toFixed(2)}\\text{ m}`} />!
                    </li>
                  </ul>
                </div>

                <WorkedExampleBox
                  title="Live P2P Substitution (Watch It Hold Anywhere on the Circle!)"
                  knowns={
                    <>
                      <MathTex tex="\textcolor{#15803d}{s_1 = 2.00\text{ m}}" /> (<MathTex tex="s_1^2 = 4.00\text{ m}^2" />),{' '}
                      <MathTex tex="\textcolor{#7e22ce}{\theta_{AB} = 50^\circ}" />.
                    </>
                  }
                  formula={
                    <MathTex tex="L_A^2 + L_B^2 - 2 L_A L_B \cos 50^\circ \stackrel{?}{=} s_1^2" display />
                  }
                  substitution={
                    <MathTex
                      tex={`(${p2pGeom.lAMeters.toFixed(2)})^2 + (${p2pGeom.lBMeters.toFixed(2)})^2 - 2(${p2pGeom.lAMeters.toFixed(2)})(${p2pGeom.lBMeters.toFixed(2)})\\cos 50^\\circ = ${p2pGeom.lawOfCosRhs.toFixed(2)}\\text{ m}^2`}
                      display
                    />
                  }
                  check={
                    <>
                      Matches <MathTex tex="s_1^2 = 4.00\text{ m}^2" /> ✓ for <strong>every</strong> slider position! We
                      need a 3rd point to lock down <MathTex tex="(L_A, L_B)" /> to a finite set.
                    </>
                  }
                />
              </div>
            </div>
          )}

          {/* =================================================================
              CASE 3: P3P (3 POINTS) — 3 EQUATIONS, 3 UNKNOWNS -> UP TO 4 POSES
             ================================================================= */}
          {numPts === 3 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-stone-900">
                    3 Points (P3P): Law of Cosines Tetrahedron (Slides 44–46)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setP4pPlaying((p) => !p)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      p4pPlaying ? 'bg-[#b45309] text-white' : 'bg-[#1d4ed8] hover:bg-[#1e40af] text-white'
                    }`}
                  >
                    {p4pPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                    {p4pPlaying ? 'Pause' : 'Cycle 4 Valid Poses'}
                  </button>
                </div>

                {/* Candidate P3P solutions selector */}
                <div className="flex flex-wrap gap-1.5">
                  {P4P_CANDIDATES.map((c, idx) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setP4pPlaying(false);
                        setP3pCandIdx(idx);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border cursor-pointer ${
                        p3pCandIdx === idx
                          ? 'bg-[#dbeafe] border-[#1d4ed8] text-[#1d4ed8] ring-2 ring-[#1d4ed8]/20'
                          : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600'
                      }`}
                    >
                      Root #{c.id}: (L_A={c.lA}, L_B={c.lB}, L_C={c.lC})
                    </button>
                  ))}
                </div>

                <svg
                  viewBox="0 0 430 235"
                  style={{ backgroundColor: '#fdfbf5' }}
                  className="w-full h-auto rounded-xl border border-[#e4dccb]"
                >
                  <defs>
                    <pattern id="p3p-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <circle cx="10" cy="10" r="1" fill="#ded6c6" />
                    </pattern>
                  </defs>
                  <rect x={0} y={0} width={430} height={235} fill="#fdfbf5" />
                  <rect x={0} y={0} width={430} height={235} fill="url(#p3p-grid)" />

                  {(() => {
                    const cx = 44;
                    const cy = 122;
                    // Place A, B, C along fixed bearing rays at distances proportional to activeCand's (lA, lB, lC)!
                    const scale = 72;
                    const dirA = [Math.cos(-0.26), Math.sin(-0.26)];
                    const dirB = [Math.cos(0.32), Math.sin(0.32)];
                    const dirC = [Math.cos(-0.52), Math.sin(-0.52)];
                    const Ax = cx + activeCand.lA * scale * dirA[0];
                    const Ay = cy + activeCand.lA * scale * dirA[1];
                    const Bx = cx + activeCand.lB * scale * dirB[0];
                    const By = cy + activeCand.lB * scale * dirB[1];
                    const Cx3 = cx + activeCand.lC * scale * dirC[0];
                    const Cy3 = cy + activeCand.lC * scale * dirC[1];

                    return (
                      <>
                        {/* Bearing rays from C (with unknown lengths L_A, L_B, L_C) */}
                        <line x1={cx} y1={cy} x2={Ax} y2={Ay} stroke={NOTE_COLORS.camera} strokeWidth={2.2} />
                        <line x1={cx} y1={cy} x2={Bx} y2={By} stroke={NOTE_COLORS.camera} strokeWidth={2.2} />
                        <line x1={cx} y1={cy} x2={Cx3} y2={Cy3} stroke={NOTE_COLORS.camera} strokeWidth={2.2} />

                        {/* Known 3D triangle sides s1, s2, s3 (World Green) */}
                        <polygon
                          points={`${Ax},${Ay} ${Bx},${By} ${Cx3},${Cy3}`}
                          fill="rgba(21, 128, 61, 0.11)"
                          stroke={NOTE_COLORS.world}
                          strokeWidth={2.5}
                        />

                        {/* Angle arcs near camera C */}
                        <path d={`M ${cx + 38} ${cy - 22} A 44 44 0 0 1 ${cx + 42} ${cy + 15}`} fill="none" stroke={NOTE_COLORS.image} strokeWidth={1.6} />
                        <text x={cx + 46} y={cy + 3} fill={NOTE_COLORS.image} fontSize={10} fontWeight={700} fontFamily="JetBrains Mono">
                          θ_AB, θ_AC, θ_BC
                        </text>

                        {/* Camera C */}
                        <circle cx={cx} cy={cy} r={6.5} fill={NOTE_COLORS.camera} stroke="#fffefb" strokeWidth={2} />
                        <text x={cx - 10} y={cy + 22} fill={NOTE_COLORS.camera} fontSize={12} fontWeight={800}>C</text>

                        {/* Landmarks A, B, C */}
                        <rect x={Ax - 5} y={Ay - 5} width={10} height={10} rx={2} fill={NOTE_COLORS.world} stroke="#fffefb" strokeWidth={1.5} />
                        <text x={Ax + 9} y={Ay + 4} fill={NOTE_COLORS.world} fontSize={12} fontWeight={800}>A</text>
                        <rect x={Bx - 5} y={By - 5} width={10} height={10} rx={2} fill={NOTE_COLORS.world} stroke="#fffefb" strokeWidth={1.5} />
                        <text x={Bx + 9} y={By + 4} fill={NOTE_COLORS.world} fontSize={12} fontWeight={800}>B</text>
                        <rect x={Cx3 - 5} y={Cy3 - 5} width={10} height={10} rx={2} fill={NOTE_COLORS.world} stroke="#fffefb" strokeWidth={1.5} />
                        <text x={Cx3 + 9} y={Cy3 - 2} fill={NOTE_COLORS.world} fontSize={12} fontWeight={800}>C_3D</text>

                        {/* Ray length labels */}
                        <text x={(cx + Ax) / 2 + 8} y={(cy + Ay) / 2 + 12} fill={NOTE_COLORS.camera} fontSize={10.5} fontWeight={800} fontFamily="JetBrains Mono">
                          L_A={activeCand.lA}m
                        </text>
                        <text x={(cx + Bx) / 2 - 12} y={(cy + By) / 2 + 16} fill={NOTE_COLORS.camera} fontSize={10.5} fontWeight={800} fontFamily="JetBrains Mono">
                          L_B={activeCand.lB}m
                        </text>
                        <text x={(cx + Cx3) / 2 - 22} y={(cy + Cy3) / 2 - 8} fill={NOTE_COLORS.camera} fontSize={10.5} fontWeight={800} fontFamily="JetBrains Mono">
                          L_C={activeCand.lC}m
                        </text>

                        {/* Side labels */}
                        <text x={(Ax + Bx) / 2 + 7} y={(Ay + By) / 2} fill={NOTE_COLORS.world} fontSize={11} fontWeight={800} fontFamily="JetBrains Mono">s₁</text>
                        <text x={(Ax + Cx3) / 2 + 6} y={(Ay + Cy3) / 2} fill={NOTE_COLORS.world} fontSize={11} fontWeight={800} fontFamily="JetBrains Mono">s₂</text>
                        <text x={(Bx + Cx3) / 2 - 16} y={(By + Cy3) / 2} fill={NOTE_COLORS.world} fontSize={11} fontWeight={800} fontFamily="JetBrains Mono">s₃</text>

                        <text x={14} y={222} fill="#57534e" fontSize={10.5} fontWeight={600}>
                          Different combinations of (L_A, L_B, L_C) can fit the same 3D triangle onto the same 3 rays!
                        </text>
                      </>
                    );
                  })()}
                </svg>

                <div className="rounded-xl bg-[#eff6ff] border border-[#bfdbfe] p-3 text-xs text-stone-700 leading-relaxed">
                  <strong className="text-[#1d4ed8]">From <MathTex tex="(L_A, L_B, L_C)" /> to Pose <MathTex tex="(R, t)" />:</strong>{' '}
                  Once you solve for each candidate&apos;s ray lengths, compute the 3D points in Camera coordinates{' '}
                  <MathTex tex="{}_C P_i = L_i \hat{f}_i" />, then rigidly align{' '}
                  <MathTex tex="\{{}_C P_A, {}_C P_B, {}_C P_C\}" /> to the known world coordinates{' '}
                  <MathTex tex="\{{}_W P_A, {}_W P_B, {}_W P_C\}" /> (Kabsch/Procrustes) to obtain{' '}
                  <MathTex tex="(R, t)" />!
                </div>
              </div>

              {/* Right: P3P Law of Cosines System & Why <= 4 Solutions */}
              <div className="lg:col-span-5 rounded-2xl border border-[#93c5fd] paper-card p-5 space-y-4">
                <div className="text-xs font-bold text-[#1d4ed8] uppercase">
                  P3P Law of Cosines — 3 Equations, 3 Unknowns (<MathTex tex="L_A, L_B, L_C" />)
                </div>
                <div className="rounded-xl paper-inset p-3.5">
                  <MathTex
                    tex="\begin{aligned} \textcolor{#15803d}{s_1^2} &= \textcolor{#1d4ed8}{L_A^2} + \textcolor{#1d4ed8}{L_B^2} - 2 \textcolor{#1d4ed8}{L_A L_B} \cos\textcolor{#7e22ce}{\theta_{AB}} \\ \textcolor{#15803d}{s_2^2} &= \textcolor{#1d4ed8}{L_A^2} + \textcolor{#1d4ed8}{L_C^2} - 2 \textcolor{#1d4ed8}{L_A L_C} \cos\textcolor{#7e22ce}{\theta_{AC}} \\ \textcolor{#15803d}{s_3^2} &= \textcolor{#1d4ed8}{L_B^2} + \textcolor{#1d4ed8}{L_C^2} - 2 \textcolor{#1d4ed8}{L_B L_C} \cos\textcolor{#7e22ce}{\theta_{BC}} \end{aligned}"
                    display
                  />
                </div>

                <div className="space-y-2.5 text-xs text-stone-700 leading-relaxed">
                  <p>
                    <strong>Why at most 4 positive solutions? (Exam Favorite!)</strong>
                  </p>
                  <ol className="list-decimal pl-4 space-y-1.5">
                    <li>
                      3 quadratic (degree-2) equations in 3 unknowns (<MathTex tex="L_A, L_B, L_C" />) → by Bézout&apos;s
                      theorem, max solutions = <MathTex tex="2 \times 2 \times 2 = 8" />.
                    </li>
                    <li>
                      Every term is either constant or degree 2, so if <MathTex tex="(L_A, L_B, L_C)" /> works,{' '}
                      <MathTex tex="(-L_A, -L_B, -L_C)" /> also works!
                    </li>
                    <li>
                      Only <strong>positive</strong> ray lengths are in front of the camera → at most{' '}
                      <strong className="text-[#1d4ed8]">8 / 2 = 4 valid poses</strong>! Substituting{' '}
                      <MathTex tex="x = L_B / L_A" /> yields a <strong>quartic (degree-4) polynomial</strong>:
                    </li>
                  </ol>
                  <MathTex tex="G_0 + G_1 x + G_2 x^2 + G_3 x^3 + G_4 x^4 = 0" display />
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              CASE 4: P4P (4 POINTS) — DISAMBIGUATION BY REPROJECTION CHECK
             ================================================================= */}
          {numPts === 4 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-stone-900">
                    A Fourth Point Usually Resolves the P3P Ambiguity
                  </h3>
                  <button
                    type="button"
                    onClick={() => setP4pPlaying((p) => !p)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      p4pPlaying ? 'bg-[#b45309] text-white' : 'bg-[#15803d] hover:bg-[#166534] text-white'
                    }`}
                  >
                    {p4pPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                    {p4pPlaying ? 'Pause Check' : 'Animate Check All 4 Poses'}
                  </button>
                </div>

                {/* Clickable candidate poses to test against 4th point D */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {P4P_CANDIDATES.map((c, idx) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setP4pPlaying(false);
                        setP3pCandIdx(idx);
                      }}
                      className={`p-2 rounded-xl border text-left text-xs transition cursor-pointer ${
                        p3pCandIdx === idx
                          ? c.isTrue
                            ? 'bg-[#dcfce7] border-[#15803d] ring-2 ring-[#15803d]/20'
                            : 'bg-[#fff1f2] border-[#be123c] ring-2 ring-[#be123c]/20'
                          : 'bg-[#f8f4ea] border-[#e2d9c5] hover:bg-[#fffefb]'
                      }`}
                    >
                      <div className="font-bold text-stone-900">Candidate #{c.id}</div>
                      <div className={`font-mono text-[11px] font-bold ${c.isTrue ? 'text-[#15803d]' : 'text-[#be123c]'}`}>
                        e_D = {c.errPx} px {c.isTrue ? '✓' : '✗'}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Image-plane reprojection check visual for 4th point D */}
                <svg
                  viewBox="0 0 430 225"
                  style={{ backgroundColor: '#fdfbf5' }}
                  className="w-full h-auto rounded-xl border border-[#e4dccb]"
                >
                  <defs>
                    <pattern id="p4p-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <circle cx="10" cy="10" r="1" fill="#ded6c6" />
                    </pattern>
                    <marker id="p4p-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={NOTE_COLORS.translation} />
                    </marker>
                  </defs>
                  <rect x={0} y={0} width={430} height={225} fill="#fdfbf5" />
                  <rect x={0} y={0} width={430} height={225} fill="url(#p4p-grid)" />

                  <rect x={28} y={24} width={374} height={175} rx={10} fill="rgba(248, 244, 234, 0.55)" stroke="#d6ccb6" strokeWidth={1.5} />
                  <text x={38} y={42} fill="#57534e" fontSize={10.5} fontWeight={700}>
                    Image Plane — Reprojection Check of 4th Point D using Candidate #{activeCand.id}
                  </text>

                  {/* Points A, B, C always match for ALL 4 P3P candidates! */}
                  {[
                    { x: 105, y: 78, lbl: 'p_A ✓' },
                    { x: 118, y: 162, lbl: 'p_B ✓' },
                    { x: 210, y: 66, lbl: 'p_C ✓' },
                  ].map((pt) => (
                    <g key={pt.lbl}>
                      <circle cx={pt.x} cy={pt.y} r={5.5} fill={NOTE_COLORS.image} stroke="#fffefb" strokeWidth={1.5} />
                      <circle cx={pt.x} cy={pt.y} r={8.5} fill="none" stroke="#15803d" strokeWidth={1.4} />
                      <text x={pt.x + 11} y={pt.y + 4} fill="#15803d" fontSize={10.5} fontWeight={700} fontFamily="JetBrains Mono">
                        {pt.lbl}
                      </text>
                    </g>
                  ))}

                  {/* Fixed Observed 4th point D (filled purple dot) */}
                  <circle cx={268} cy={108} r={6.5} fill={NOTE_COLORS.image} stroke="#fffefb" strokeWidth={2} />
                  <text x={278} y={104} fill={NOTE_COLORS.image} fontSize={11} fontWeight={800} fontFamily="JetBrains Mono">
                    ● p_D (observed)
                  </text>

                  {/* Predicted 4th point D from active candidate pose (open purple circle) */}
                  {!activeCand.isTrue && (
                    <line
                      x1={activeCand.predDx}
                      y1={activeCand.predDy}
                      x2={268}
                      y2={108}
                      stroke={NOTE_COLORS.translation}
                      strokeWidth={2.5}
                      markerEnd="url(#p4p-arrow)"
                    />
                  )}
                  <circle
                    cx={activeCand.predDx}
                    cy={activeCand.predDy}
                    r={7}
                    fill="#fffefb"
                    stroke={activeCand.isTrue ? '#15803d' : '#be123c'}
                    strokeWidth={2.6}
                  />
                  <text
                    x={activeCand.predDx + (activeCand.isTrue ? 10 : -55)}
                    y={activeCand.predDy + (activeCand.isTrue ? 18 : 20)}
                    fill={activeCand.isTrue ? '#15803d' : '#be123c'}
                    fontSize={10.5}
                    fontWeight={800}
                    fontFamily="JetBrains Mono"
                  >
                    ○ p̂_D (Pose #{activeCand.id}: {activeCand.errPx} px)
                  </text>

                  {/* Verdict banner */}
                  <rect
                    x={38}
                    y={166}
                    width={354}
                    height={24}
                    rx={6}
                    fill={activeCand.isTrue ? '#dcfce7' : '#fff1f2'}
                    stroke={activeCand.isTrue ? '#86efac' : '#fda4af'}
                  />
                  <text
                    x={215}
                    y={182}
                    textAnchor="middle"
                    fill={activeCand.isTrue ? '#15803d' : '#be123c'}
                    fontSize={11}
                    fontWeight={800}
                  >
                    {activeCand.isTrue
                      ? '✓ Candidate #1 lands on p_D (0.3 px) → resolves the P3P ambiguity!'
                      : `✗ Candidate #${activeCand.id} fits A, B, C but misses D by ${activeCand.errPx} px → REJECTED!`}
                  </text>
                </svg>
              </div>

              {/* Right: P4P Math & Worked Comparison */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-2xl border border-[#86efac] paper-card p-5 space-y-3">
                  <div className="text-xs font-bold text-[#15803d] uppercase">
                    Disambiguation — A Fourth Point Usually Resolves P3P Ambiguity
                  </div>
                  <p className="text-xs text-stone-700 leading-relaxed">
                    With <strong>4 suitably arranged points</strong> we have <strong>8 pixel equations</strong> for{' '}
                    <strong>6 unknowns</strong>. Project the <strong>4th point <MathTex tex="D" /></strong> under each
                    of the ≤ 4 P3P candidate poses and compare residuals (in degenerate configurations, a 4th point can
                    rarely still fail to disambiguate, which is why we say <em>usually</em>):
                  </p>
                  <div className="rounded-xl paper-inset p-3">
                    <MathTex
                      tex="k^* = \arg\min_{k \in \{1,\dots,4\}} \left\| \textcolor{#7e22ce}{p_D} - \pi\big(\textcolor{#15803d}{P_D^W};\; \textcolor{#b45309}{K}, \textcolor{#1d4ed8}{R^{(k)}}, \textcolor{#c2410c}{t^{(k)}}\big) \right\|_2"
                      display
                    />
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {P4P_CANDIDATES.map((c) => (
                      <div
                        key={c.id}
                        className={`flex items-center justify-between px-3 py-1.5 rounded-lg border font-mono ${
                          c.isTrue
                            ? 'bg-[#eef8f0] border-[#86efac] text-[#15803d] font-bold'
                            : 'bg-[#f8f4ea] border-[#e4dccb] text-stone-600'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {c.isTrue ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#15803d]" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-[#be123c]" />
                          )}
                          {c.label}
                        </span>
                        <span>{c.errPx} px</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-stone-600 leading-relaxed">
                    <strong>Note:</strong> When <MathTex tex="n \ge 4" /> points are available in practice (with noise),
                    we use <strong>EPnP</strong> (handles all <MathTex tex="n" /> points in <MathTex tex="O(n)" />) +
                    Levenberg–Marquardt refinement!
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 2: EPnP vs DLT vs RANSAC COMPARISON (Slides 48, 53-58)
         ===================================================================== */}
      {tab === 'compare' && (
        <div className="space-y-5">
          {/* Direct Answer to Slide Point-Count Question + What Each Method Estimates Table */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="space-y-1">
              <div className="text-xs font-bold text-[#1d4ed8] uppercase tracking-wider">
                Why Are There Two DLT Point Counts (6 vs 4)? — What Each Method Estimates
              </div>
              <p className="text-xs text-stone-700 leading-relaxed">
                <strong>With known <MathTex tex="K" />, EPnP is designed to estimate pose and can start with 4 suitable matches</strong>{' '}
                (including planar configurations). General <MathTex tex="3\times 4" /> DLT needs{' '}
                <strong>at least 6 suitably arranged 3D points</strong>, <em>even if you first normalize pixels with known K</em>{' '}
                and fit an unconstrained projection matrix! Meanwhile, <strong>4 coplanar points</strong> in general
                position fit a <strong><MathTex tex="3\times 3" /> plane homography</strong>, and known <MathTex tex="K" />{' '}
                then lets you recover plane-to-camera pose!
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#e2d9c5] text-left text-stone-500">
                    <th className="py-2 pr-3 font-bold">Method</th>
                    <th className="py-2 pr-3 font-bold">Needs K?</th>
                    <th className="py-2 pr-3 font-bold">What It Estimates</th>
                    <th className="py-2 pr-3 font-bold">Min. Points</th>
                    <th className="py-2 font-bold">Complexity / Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eee7d8] text-stone-700">
                  <tr className="bg-[#eef8f0]/60">
                    <td className="py-2.5 pr-3 font-bold text-[#15803d]">EPnP (Lepetit ’09)</td>
                    <td className="py-2.5 pr-3">Yes (calibrated)</td>
                    <td className="py-2.5 pr-3">6-DoF Pose <MathTex tex="(R, t)" /> via 4 virtual control points</td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-[#15803d]">≥ 4 suitable (3D or planar)</td>
                    <td className="py-2.5"><MathTex tex="O(n)" /> complexity; outperforms unconstrained DLT on noisy poses in Lepetit ’09 &amp; lecture benchmarks (Slides 55–57).</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-bold text-[#1d4ed8]">P3P (+ 4th check)</td>
                    <td className="py-2.5 pr-3">Yes (calibrated)</td>
                    <td className="py-2.5 pr-3">Up to 4 candidate poses <MathTex tex="(R, t)" /></td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-[#1d4ed8]">3 (+1 to resolve)</td>
                    <td className="py-2.5">Closed-form quartic; ideal minimal solver inside RANSAC!</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-bold text-[#b45309]">General 3×4 DLT</td>
                    <td className="py-2.5 pr-3">No (or optional norm.)</td>
                    <td className="py-2.5 pr-3">Unconstrained <MathTex tex="3\times 4" /> matrix <MathTex tex="M" /> (11 DoF)</td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-[#b45309]">≥ 6 non-coplanar 3D</td>
                    <td className="py-2.5">Even with known <MathTex tex="K" />, fitting unconstrained <MathTex tex="[R\mid t]" /> has 11 DoF (ignores <MathTex tex="R^TR=I" />).</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-bold text-[#7e22ce]">Planar Homography DLT</td>
                    <td className="py-2.5 pr-3">No for H; Yes for pose</td>
                    <td className="py-2.5 pr-3"><MathTex tex="3\times 3" /> homography <MathTex tex="H" /> (8 DoF) → plane-to-cam pose via <MathTex tex="K^{-1}H" /></td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-[#7e22ce]">≥ 4 coplanar (general pos.)</td>
                    <td className="py-2.5">Only works when all points lie on a single plane (<MathTex tex="Z_W=0" />).</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-[#93c5fd] paper-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-stone-900">DLT (Direct Linear Transform)</h3>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#dbeafe] text-[#1d4ed8]">Calibrated or Uncalibrated</span>
              </div>
              <ul className="text-xs text-stone-700 space-y-2 list-disc pl-4 leading-relaxed">
                <li><strong>When you MUST use DLT:</strong> Camera is <strong>uncalibrated</strong> (<MathTex tex="K" /> unknown).</li>
                <li><strong>Weakness for localization:</strong> Treats 12 entries of <MathTex tex="M" /> as independent (ignores <MathTex tex="R R^T = I" />), making pose estimates noisier than EPnP.</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-[#86efac] paper-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-stone-900 flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-[#15803d]" /> EPnP (Efficient PnP, Lepetit 2009)
                </h3>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#dcfce7] text-[#15803d]">Calibrated Only</span>
              </div>
              <ul className="text-xs text-stone-700 space-y-2 list-disc pl-4 leading-relaxed">
                <li><strong>How it works:</strong> Expresses all <MathTex tex="n" /> 3D points as weighted sums of <strong>4 virtual control points</strong> → runs in <strong><MathTex tex="O(n)" /> time</strong>!</li>
                <li><strong>Lecture benchmarks (Slides 55–57):</strong> Substantially lower rotation/translation error and faster runtime than general DLT as <MathTex tex="n" /> grows.</li>
              </ul>
            </div>
          </div>

          {/* Exam Recap Box (Slide 53 & 58) */}
          <div className="rounded-2xl border border-[#fcd34d] bg-[#fef9e7] p-5 space-y-3 text-sm text-stone-800">
            <div className="text-xs font-bold text-[#b45309] uppercase">Important Exam Notes (Slides 53 &amp; 58)</div>
            <ul className="space-y-2 text-xs list-disc pl-4 leading-relaxed">
              <li>
                <strong>Outliers?</strong> All PnP solvers (DLT, P3P, EPnP) fail if correspondences contain outliers →
                wrap P3P/EPnP inside <strong>RANSAC</strong> (<code className="font-mono text-[#1d4ed8]">solvePnPRansac</code>)!
              </li>
              <li>
                <strong>Refinement &amp; Distortion:</strong> Neither DLT nor EPnP computes lens distortion <MathTex tex="k_1" />.
                Always refine <MathTex tex="(R, T)" /> (and <MathTex tex="k_1" /> during calibration) with{' '}
                <strong>non-linear reprojection error minimization</strong> (Levenberg–Marquardt)!
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: QUADRATIC DEPTH UNCERTAINTY PROOF (Slide 72 & Slide 89!)
         ===================================================================== */}
      {tab === 'uncertainty' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#be123c]" />
                Drone Racing Gate — Watch Uncertainty Ellipsoid Grow as <MathTex tex="Z^2" />!
              </h3>
              <span className="font-mono text-xs font-bold text-[#be123c]">
                ΔZ = ±{unc.deltaZ.toFixed(2)} m
              </span>
            </div>

            <svg
              viewBox="0 0 500 220"
              style={{ backgroundColor: '#fdfbf5' }}
              className="w-full h-auto rounded-xl bg-[#fdfbf5] border border-[#e4dccb]"
            >
              <rect x={0} y={0} width={500} height={220} fill="#fdfbf5" />
              {(() => {
                const gateX = 65;
                const cy = 110;
                const droneX = gateX + 32 + (droneDistM / 15) * 340;
                const ellipRx = Math.min(130, unc.deltaZ * 28);
                const ellipRy = Math.max(8, Math.min(48, unc.deltaX * 140));
                return (
                  <>
                    {/* Distance axis */}
                    <line x1={gateX} y1={cy} x2={475} y2={cy} stroke="#cbd5e1" strokeDasharray="4 4" />

                    {/* Known UZH Racing Gate (width W) */}
                    <line x1={gateX} y1={cy - 42} x2={gateX} y2={cy + 42} stroke="#1d4ed8" strokeWidth={5} strokeLinecap="round" />
                    <text x={gateX - 24} y={cy - 52} fill="#1d4ed8" fontSize={11} fontWeight={700}>
                      Gate (W={gateWidthM}m)
                    </text>

                    {/* Rays from drone to gate edges */}
                    <line x1={droneX} y1={cy} x2={gateX} y2={cy - 42} stroke="#475569" strokeWidth={1.2} />
                    <line x1={droneX} y1={cy} x2={gateX} y2={cy + 42} stroke="#475569" strokeWidth={1.2} />

                    {/* Uncertainty Ellipsoid around Drone (like Slide 72!) */}
                    <ellipse
                      cx={droneX}
                      cy={cy}
                      rx={ellipRx}
                      ry={ellipRy}
                      fill="rgba(245, 158, 11, 0.20)"
                      stroke="#f59e0b"
                      strokeWidth={2}
                    />

                    {/* Drone */}
                    <circle cx={droneX} cy={cy} r={6} fill="#be123c" stroke="#ffffff" strokeWidth={2} />
                    <text x={droneX - 30} y={cy - ellipRy - 10} fill="#be123c" fontSize={11} fontWeight={700} fontFamily="JetBrains Mono">
                      Drone (Z={droneDistM.toFixed(1)}m)
                    </text>
                    <text x={Math.max(120, droneX - 45)} y={cy + ellipRy + 18} fill="#b45309" fontSize={11} fontFamily="JetBrains Mono">
                      ±ΔZ = ±{unc.deltaZ.toFixed(2)} m
                    </text>

                    <text x={16} y={205} fill="#57534e" fontSize={11} fontFamily="JetBrains Mono">
                      Apparent gate width in image: w = {unc.wPx.toFixed(1)} px  (±{pixelNoisePx.toFixed(1)} px noise)
                    </text>
                  </>
                );
              })()}
            </svg>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SliderControl
                label={<>Drone Distance <MathTex tex="Z" /> (double Z → 4× error!)</>}
                value={droneDistM}
                min={1.5}
                max={15}
                step={0.5}
                decimals={1}
                unit=" m"
                accent="rose"
                onChange={setDroneDistM}
                quickButtons={[
                  { label: '2.5 m', value: 2.5 },
                  { label: '5 m', value: 5 },
                  { label: '10 m (4×!)', value: 10 },
                ]}
              />
              <SliderControl
                label={<>Pixel Error <MathTex tex="\Delta w" /></>}
                value={pixelNoisePx}
                min={0.5}
                max={4}
                step={0.5}
                decimals={1}
                unit=" px"
                accent="amber"
                onChange={setPixelNoisePx}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <SliderControl label={<>Gate Width <MathTex tex="W" /></>} value={gateWidthM} min={0.5} max={3.0} step={0.1} decimals={1} unit=" m" accent="sky" onChange={setGateWidthM} />
              <SliderControl label={<>Focal Length <MathTex tex="\alpha" /></>} value={focalPx} min={200} max={800} step={20} unit=" px" accent="sky" onChange={setFocalPx} />
            </div>
          </div>

          {/* Exact Exam Mathematical Proof (Slide 72 & 89!) */}
          <div className="lg:col-span-5 rounded-2xl border border-[#fda4af] paper-card p-5 space-y-3">
            <div className="text-xs font-bold text-[#be123c] uppercase">
              Quadratic Depth Uncertainty — Known-Width Model &amp; Stereo Depth Uncertainty
            </div>
            <p className="text-xs text-stone-700 leading-relaxed">
              For a known fronto-parallel target width <MathTex tex="W" /> at depth <MathTex tex="Z" />, apparent pixel width is{' '}
              <MathTex tex="w = \frac{\alpha W}{Z}" /> (analogous to <strong>stereo depth uncertainty</strong>{' '}
              <MathTex tex="Z = \frac{fB}{d}" /> with fixed baseline <MathTex tex="B" /> and small disparity error{' '}
              <MathTex tex="\Delta d" />):
            </p>
            <MathTex tex="w = \frac{\alpha W}{Z} \iff Z = \frac{\alpha W}{w} \qquad \Big(\text{Stereo: } Z = \frac{fB}{d} \implies |\Delta Z| \approx \frac{Z^2}{fB}\Delta d\Big)" display />
            <p className="text-xs text-stone-700">
              Under the small-error first-order approximation, differentiating <MathTex tex="Z" /> with respect to{' '}
              <MathTex tex="w" /> gives:
            </p>
            <MathTex
              tex="\left|\frac{dZ}{dw}\right| = \frac{\alpha W}{w^2} = \frac{\alpha W}{(\alpha W / Z)^2} = \frac{Z^2}{\alpha W}"
              display
            />
            <div className="rounded-xl bg-[#f8f4ea] border border-[#fda4af] p-3">
              <MathTex
                tex={`\\boxed{\\Delta Z \\approx \\frac{Z^2}{\\alpha W}\\,\\Delta w = \\frac{${droneDistM.toFixed(
                  1,
                )}^2}{${focalPx} \\cdot ${gateWidthM.toFixed(1)}} \\cdot ${pixelNoisePx.toFixed(
                  1,
                )} = ${unc.deltaZ.toFixed(2)}\\,\\text{m}}`}
                display
              />
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              <strong>Important distinction:</strong> Both this 1D known-width formula and{' '}
              <strong>stereo depth uncertainty</strong> (<MathTex tex="Z = fB/d" />, fixed baseline, small disparity
              error) explain why depth error scales as <MathTex tex="Z^2" /> — distinct from full 6-DoF PnP pose
              covariance, which also depends on 3D landmark spread, number of points, and viewing geometry.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
