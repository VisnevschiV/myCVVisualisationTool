import { useEffect, useMemo, useState } from 'react';
import {
  Globe,
  CheckCircle2,
  AlertTriangle,
  Play,
  Pause,
  Compass,
  Layers,
  Eye,
  Sparkles,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import { NOTE_COLORS, WorkedExampleBox } from '../../components/NotebookPrimitives';
import { DEG2RAD, RAD2DEG } from '../../utils/math3d';

type OmniTab = 'mirrors' | 'unified' | 'sphere';
type MirrorType = 'hyperbola' | 'parabola' | 'noncentral';

export function OmnidirectionalLab() {
  const [tab, setTab] = useState<OmniTab>('mirrors');

  // --- Tab 1: Central vs Non-Central Mirrors ---
  const [mirrorType, setMirrorType] = useState<MirrorType>('hyperbola');
  const [raySweepT, setRaySweepT] = useState(0.5); // 0..1 active probe ray along mirror
  const [sweepingMirror, setSweepingMirror] = useState(false);

  // --- Tab 2: Unified Omnidirectional Model g(rho) (Scaramuzza OCamCalib, Slide 82) ---
  const [a1, setA1] = useState(0.0);
  const [a2, setA2] = useState(-0.75);
  const [probeRho, setProbeRho] = useState(1.35);
  const [sweepingRho, setSweepingRho] = useState(false);

  // --- Tab 3: Unit Sphere & Virtual Perspective Unwarping ---
  const [virtualTiltDeg, setVirtualTiltDeg] = useState(42); // -85 to +85 deg around optical axis
  const [sweepingSphere, setSweepingSphere] = useState(false);
  const [compareAngleDeg, setCompareAngleDeg] = useState(75); // probe theta on r(theta) comparison plot

  // Tab 1 animation: smoothly sweeps an incoming 3D ray across the mirror surface
  useEffect(() => {
    if (!sweepingMirror || tab !== 'mirrors') {
      if (sweepingMirror && tab !== 'mirrors') setSweepingMirror(false);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      setRaySweepT(0.5 + 0.48 * Math.sin(t * 1.25));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sweepingMirror, tab]);

  // Tab 2 animation: sweeps pixel radius rho from 0.1 -> 1.75 so ray crosses Z_c = 0 horizon into behind-camera zone!
  useEffect(() => {
    if (!sweepingRho || tab !== 'unified') {
      if (sweepingRho && tab !== 'unified') setSweepingRho(false);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      const rhoVal = 0.92 + 0.78 * Math.sin(t * 1.15 - Math.PI / 2);
      setProbeRho(+Math.max(0.1, Math.min(1.75, rhoVal)).toFixed(2));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sweepingRho, tab]);

  // Tab 3 animation: rotates the virtual perspective tangent plane around the unit sphere!
  useEffect(() => {
    if (!sweepingSphere || tab !== 'sphere') {
      if (sweepingSphere && tab !== 'sphere') setSweepingSphere(false);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      setVirtualTiltDeg(Math.round(75 * Math.sin(t * 0.95)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sweepingSphere, tab]);

  // Tab 2 derived values for Scaramuzza g(rho)
  const gProbe = 1 + a1 * probeRho + a2 * probeRho * probeRho;
  const rayNorm = Math.hypot(probeRho, gProbe) || 1;
  const unitX = probeRho / rayNorm;
  const unitZ = gProbe / rayNorm;
  const viewAngleDeg = Math.atan2(probeRho, gProbe) * RAD2DEG; // 0° = straight ahead (+Z_c), 90° = horizon (Z_c=0), >90° = behind!
  const isBehindCamera = gProbe < -0.01;
  const isAtHorizon = Math.abs(gProbe) <= 0.01;

  // Compute curve points for g(rho) in side-view diagram (Slide 82 style)
  const curvePath = useMemo(() => {
    const pts: string[] = [];
    const cx = 120;
    const cy = 152; // Z_c = 0 horizontal line
    const scaleX = 132;
    const scaleZ = 74;
    for (let i = 0; i <= 50; i++) {
      const r = (i / 50) * 1.85;
      const z = 1 + a1 * r + a2 * r * r;
      const sx = cx + r * scaleX;
      const sy = cy - z * scaleZ;
      if (sy > 12 && sy < 252) {
        pts.push(`${pts.length === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`);
      }
    }
    return pts.join(' ');
  }, [a1, a2]);

  // Tab 3 projection model curves: r(theta) / f for theta in [0, 115 deg]
  const projCurves = useMemo(() => {
    const padL = 48;
    const padR = 20;
    const padT = 18;
    const padB = 34;
    const W = 440;
    const H = 225;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxDeg = 115;
    const maxR = 3.2;

    const toX = (deg: number) => padL + (deg / maxDeg) * plotW;
    const toY = (r: number) => padT + plotH - (Math.min(maxR, r) / maxR) * plotH;

    const buildPath = (fn: (rad: number) => number | null) => {
      const pts: string[] = [];
      for (let d = 0; d <= maxDeg; d += 1) {
        const val = fn(d * DEG2RAD);
        if (val === null || val > maxR) continue;
        pts.push(`${pts.length === 0 ? 'M' : 'L'} ${toX(d).toFixed(1)} ${toY(val).toFixed(1)}`);
      }
      return pts.join(' ');
    };

    const radProbe = compareAngleDeg * DEG2RAD;
    const probeVals = {
      pinhole: compareAngleDeg < 89 ? Math.tan(radProbe) : Infinity,
      equidistant: radProbe,
      equisolid: 2 * Math.sin(radProbe / 2),
      stereographic: 2 * Math.tan(radProbe / 2),
    };

    return {
      W,
      H,
      padL,
      padT,
      plotW,
      plotH,
      toX,
      toY,
      pinhole: buildPath((rad) => (rad < 1.32 ? Math.tan(rad) : null)),
      equidistant: buildPath((rad) => rad),
      equisolid: buildPath((rad) => 2 * Math.sin(rad / 2)),
      stereographic: buildPath((rad) => 2 * Math.tan(rad / 2)),
      probeVals,
    };
  }, [compareAngleDeg]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#f3e8ff] border border-[#d8b4fe] text-[#7e22ce] text-xs font-semibold">
              <Globe className="w-3.5 h-3.5" />
              Non-Conventional Camera Models (Slides 74–88 • Slide 89 Q8 &amp; Q9)
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              Omnidirectional Cameras: Central Mirrors, <MathTex tex="g(\rho)" /> &amp; Unit Sphere
            </h2>
            <p className="text-sm text-stone-700 leading-relaxed">
              Standard pinhole cameras break as FOV approaches <MathTex tex="180^\circ" /> (
              <MathTex tex="\tan(90^\circ) \to \infty" />) and can never image points behind the camera (
              <MathTex tex="\textcolor{#1d4ed8}{Z_C \le 0}" />). Fisheye (dioptric) and lens+mirror (catadioptric)
              systems capture <strong>180°–360°</strong> views so mobile robots keep visual landmarks in sight much
              longer.
            </p>
          </div>
          <div className="rounded-xl paper-inset px-4 py-2.5 text-center">
            <MathTex
              tex="\lambda\begin{bmatrix}\bar{u}\\\bar{v}\\\textcolor{#c2410c}{g(\rho)}\end{bmatrix} = \textcolor{#1d4ed8}{\begin{bmatrix}X_C\\Y_C\\Z_C\end{bmatrix}}"
              display
            />
            <div className="text-[11px] text-stone-600 font-medium">
              Unified Central Camera Model (OCamCalib)
            </div>
          </div>
        </div>

        {/* 3 Clear Section Tabs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setTab('mirrors')}
            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
              tab === 'mirrors'
                ? 'bg-[#fffefb] border-[#15803d] shadow-sm ring-2 ring-[#15803d]/15'
                : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
            }`}
          >
            <div className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-[#15803d]" /> 1. Camera Families &amp; Central Mirrors
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Dioptric vs Catadioptric, Hyperbola/Parabola vs Non-Central
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('unified')}
            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
              tab === 'unified'
                ? 'bg-[#fffefb] border-[#c2410c] shadow-sm ring-2 ring-[#c2410c]/15'
                : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
            }`}
          >
            <div className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-[#c2410c]" /> 2. Scaramuzza Unified Model g(ρ)
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Why a₁ = 0, crossing Z_C = 0, live worked ray example
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('sphere')}
            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
              tab === 'sphere'
                ? 'bg-[#fffefb] border-[#7e22ce] shadow-sm ring-2 ring-[#7e22ce]/15'
                : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
            }`}
          >
            <div className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#7e22ce]" /> 3. Unit Sphere, Unwarping &amp; Fisheye Laws
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Virtual perspective plane, r(θ) curves, Unified Sphere ξ
            </div>
          </button>
        </div>
      </div>

      {/* =====================================================================
          TAB 1: CAMERA FAMILIES & CENTRAL VS NON-CENTRAL MIRRORS
         ===================================================================== */}
      {tab === 'mirrors' && (
        <div className="space-y-6">
          {/* The 3 Hardware Families */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="paper-card rounded-2xl p-4 space-y-1.5 border-l-4 border-l-[#7e22ce]">
              <div className="font-bold text-stone-900 flex items-center justify-between">
                <span>Dioptric (Fisheye Lens)</span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#f3e8ff] text-[#7e22ce]">130°–220°</span>
              </div>
              <p className="text-stone-700 leading-relaxed">
                Purely refractive multi-element wide-angle glass lens. Compact, no center blind spot, high sharpness —
                very common on drones and autonomous cars.
              </p>
            </div>
            <div className="paper-card rounded-2xl p-4 space-y-1.5 border-l-4 border-l-[#15803d]">
              <div className="font-bold text-stone-900 flex items-center justify-between">
                <span>Catadioptric (Lens + Mirror)</span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#15803d]">360° Horiz.</span>
              </div>
              <p className="text-stone-700 leading-relaxed">
                Combines a camera with a curved reflective mirror (<strong>hyperbolic</strong> or{' '}
                <strong>parabolic</strong>) for full 360° surround vision in one image. Has a small center self-occlusion
                where the camera sees itself.
              </p>
            </div>
            <div className="paper-card rounded-2xl p-4 space-y-1.5 border-l-4 border-l-[#b45309]">
              <div className="font-bold text-stone-900 flex items-center justify-between">
                <span>Polydioptric (Multi-Camera Rig)</span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#92400e]">360° Sphere</span>
              </div>
              <p className="text-stone-700 leading-relaxed">
                Multiple cameras pointing outward in a ring/sphere (e.g. StreetView, surround rigs). High resolution, but{' '}
                <strong>non-central</strong> because each camera has its own optical center.
              </p>
            </div>
          </div>

          {/* Interactive Central vs Non-Central Mirror Ray Tracer */}
          <div className="rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Central vs. Non-Central Projection Systems (Slides 77–79)
                </h3>
                <p className="text-xs text-stone-600">
                  A <strong>central camera</strong> has a <em>single effective viewpoint</em> (<MathTex tex="F_1" />)
                  where all extended incoming rays intersect!
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSweepingMirror((s) => !s)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    sweepingMirror ? 'bg-[#b45309] text-white' : 'bg-[#1d4ed8] hover:bg-[#1e40af] text-white'
                  }`}
                >
                  {sweepingMirror ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                  {sweepingMirror ? 'Pause Ray' : 'Animate Ray Sweep'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'hyperbola', label: 'Hyperbola + Perspective (Central ✓)' },
                { id: 'parabola', label: 'Parabola + Orthographic (Central ✓)' },
                { id: 'noncentral', label: 'Spherical / Generic Mirror (Non-Central ✗)' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMirrorType(m.id as MirrorType)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    mirrorType === m.id
                      ? m.id === 'noncentral'
                        ? 'bg-[#fff1f2] border-[#be123c] text-[#be123c] ring-2 ring-[#be123c]/15'
                        : 'bg-[#dcfce7] border-[#15803d] text-[#15803d] ring-2 ring-[#15803d]/15'
                      : 'bg-[#f8f4ea] border-[#e4dccb] text-stone-600 hover:bg-[#fffefb]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-7 space-y-3">
                <svg
                  viewBox="0 0 460 250"
                  style={{ backgroundColor: '#fdfbf5' }}
                  className="w-full h-auto rounded-xl border border-[#e4dccb]"
                >
                  <defs>
                    <pattern id="omni-mirror-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <circle cx="10" cy="10" r="1" fill="#ded6c6" />
                    </pattern>
                  </defs>
                  <rect x={0} y={0} width={460} height={250} fill="#fdfbf5" />
                  <rect x={0} y={0} width={460} height={250} fill="url(#omni-mirror-grid)" />

                  {/* Vertical Optical Axis */}
                  <line x1={170} y1={14} x2={170} y2={236} stroke="#78716c" strokeDasharray="5 4" />

                  {/* Curved Mirror Surface */}
                  <path d="M 85 52 Q 170 112 255 52" fill="none" stroke="#44403c" strokeWidth={4} strokeLinecap="round" />
                  <text x={52} y={42} fill="#57534e" fontSize={11} fontWeight={700}>Curved Mirror</text>

                  {/* Sensor Plane */}
                  <line x1={118} y1={178} x2={222} y2={178} stroke={NOTE_COLORS.image} strokeWidth={3} />
                  <text x={44} y={182} fill={NOTE_COLORS.image} fontSize={10.5} fontWeight={700}>Image Sensor</text>

                  {/* Camera Pinhole F2 */}
                  <circle cx={170} cy={222} r={6} fill={NOTE_COLORS.camera} stroke="#fffefb" strokeWidth={2} />
                  <text x={182} y={226} fill={NOTE_COLORS.camera} fontSize={11} fontWeight={800}>
                    {mirrorType === 'hyperbola'
                      ? 'F₂ (Perspective Camera Center)'
                      : mirrorType === 'parabola'
                        ? 'Telecentric / Orthographic Lens'
                        : 'Camera Center'}
                  </text>

                  {/* Static Reference Rays + Active Sweeping Ray */}
                  {[
                    { t: 0.16, isProbe: false },
                    { t: 0.52, isProbe: false },
                    { t: 0.86, isProbe: false },
                    { t: raySweepT, isProbe: true },
                  ].map((item, i) => {
                    // Point on right half of quadratic mirror curve M 85 52 Q 170 112 255 52 for u in [0.58, 0.96]
                    const u = 0.58 + item.t * 0.36;
                    const mx = (1 - u) * (1 - u) * 85 + 2 * (1 - u) * u * 170 + u * u * 255;
                    const my = (1 - u) * (1 - u) * 52 + 2 * (1 - u) * u * 112 + u * u * 52;

                    // Virtual intersection on optical axis: exact F1 (y=52) for central, drifting caustic for non-central!
                    const targetF1y = mirrorType === 'noncentral' ? 58 - item.t * 42 : 52;

                    // Extend incoming ray outward from (170, targetF1y) through (mx, my) into the world!
                    const dx = mx - 170;
                    const dy = my - targetF1y;
                    const len = Math.hypot(dx, dy) || 1;
                    const wx = mx + (dx / len) * 165;
                    const wy = Math.max(18, Math.min(220, my + (dy / len) * 165));

                    const botX = mirrorType === 'parabola' ? mx : 170;
                    const botY = mirrorType === 'parabola' ? 178 : 222;
                    const op = item.isProbe ? 1 : 0.48;

                    return (
                      <g key={i} opacity={op}>
                        {/* World Point */}
                        <rect x={wx - 4.5} y={wy - 4.5} width={9} height={9} rx={2} fill={NOTE_COLORS.world} stroke="#fffefb" strokeWidth={1.2} />
                        {/* Incoming ray from world to mirror */}
                        <line x1={wx} y1={wy} x2={mx} y2={my} stroke={NOTE_COLORS.world} strokeWidth={item.isProbe ? 2.6 : 1.5} />
                        {/* Dashed virtual extension to optical axis */}
                        <line
                          x1={mx}
                          y1={my}
                          x2={170}
                          y2={targetF1y}
                          stroke={mirrorType === 'noncentral' ? '#be123c' : NOTE_COLORS.translation}
                          strokeWidth={item.isProbe ? 2.2 : 1.4}
                          strokeDasharray="4 3"
                        />
                        {mirrorType === 'noncentral' && (
                          <circle cx={170} cy={targetF1y} r={3.5} fill="#be123c" />
                        )}
                        {/* Reflected ray down to sensor / camera */}
                        <line x1={mx} y1={my} x2={botX} y2={botY} stroke={NOTE_COLORS.camera} strokeWidth={item.isProbe ? 2.6 : 1.5} />
                        {/* Mirror hit dot */}
                        <circle cx={mx} cy={my} r={item.isProbe ? 4 : 2.8} fill="#1c1917" />
                      </g>
                    );
                  })}

                  {/* Single Effective Viewpoint Marker F1 */}
                  {mirrorType !== 'noncentral' ? (
                    <g>
                      <circle cx={170} cy={52} r={7.5} fill={NOTE_COLORS.translation} stroke="#fffefb" strokeWidth={2} />
                      <rect x={36} y={62} width={122} height={22} rx={6} fill="#ffedd5" stroke="#fdba74" />
                      <text x={97} y={77} textAnchor="middle" fill="#9a3412" fontSize={10.5} fontWeight={800}>
                        F₁ = Single Viewpoint!
                      </text>
                    </g>
                  ) : (
                    <g>
                      <rect x={16} y={14} width={144} height={36} rx={7} fill="#fff1f2" stroke="#fda4af" />
                      <text x={88} y={29} textAnchor="middle" fill="#be123c" fontSize={10.5} fontWeight={800}>
                        ✗ No single viewpoint!
                      </text>
                      <text x={88} y={43} textAnchor="middle" fill="#9f1239" fontSize={9.5}>
                        Rays drift along a caustic
                      </text>
                    </g>
                  )}
                </svg>

                <SliderControl
                  label="Sweep Incoming World Ray Across Mirror"
                  value={raySweepT}
                  min={0.05}
                  max={0.95}
                  step={0.02}
                  decimals={2}
                  accent="world"
                  onChange={(v) => {
                    setSweepingMirror(false);
                    setRaySweepT(v);
                  }}
                />
              </div>

              <div className="lg:col-span-5 space-y-3 text-xs text-stone-700 leading-relaxed">
                {mirrorType === 'hyperbola' && (
                  <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-4 space-y-2">
                    <div className="font-bold text-[#15803d] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Hyperbolic Mirror + Perspective Camera (Central ✓)
                    </div>
                    <p>
                      Place the perspective camera&apos;s optical center at focus <MathTex tex="F_2" /> of the
                      hyperboloid. By the optical reflection law of a hyperbola, <strong>every</strong> incoming ray
                      aimed at virtual focus <MathTex tex="F_1" /> reflects straight into <MathTex tex="F_2" />!
                    </p>
                  </div>
                )}
                {mirrorType === 'parabola' && (
                  <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-4 space-y-2">
                    <div className="font-bold text-[#15803d] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Parabolic Mirror + Orthographic Lens (Central ✓)
                    </div>
                    <p>
                      A parabola has its second focus at infinity. Every incoming ray aimed at focus{' '}
                      <MathTex tex="F_1" /> reflects <strong>strictly parallel</strong> to the optical axis — so pairing
                      it with a telecentric (orthographic) lens gives exact central projection (and is easier to align
                      along <MathTex tex="Z" /> because distance to mirror doesn&apos;t break centrality!).
                    </p>
                  </div>
                )}
                {mirrorType === 'noncentral' && (
                  <div className="rounded-xl bg-[#fff1f2] border border-[#fda4af] p-4 space-y-2">
                    <div className="font-bold text-[#be123c] flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4" /> Spherical / Conical / Generic Mirror (Non-Central ✗)
                    </div>
                    <p>
                      Watch the red dots as you sweep the ray: extended rays hit the optical axis at{' '}
                      <strong>different heights</strong> (forming a 3D caustic surface instead of one point{' '}
                      <MathTex tex="F_1" />). Standard perspective geometry and single-viewpoint unwarping break down.
                    </p>
                  </div>
                )}

                <div className="rounded-xl bg-[#eff6ff] border border-[#93c5fd] p-4 space-y-1.5">
                  <div className="font-bold text-[#1d4ed8]">Why Do We Prefer Central Cameras? (Slide 79 • Exam Q8)</div>
                  <ul className="list-disc pl-4 space-y-1 text-stone-700">
                    <li>Standard perspective multi-view geometry (epipolar geometry, PnP, SLAM) still applies via unit bearing rays!</li>
                    <li>We can <strong>unwarp</strong> any patch into a distortion-free perspective image (straight lines become straight again!).</li>
                    <li>Every pixel maps uniquely to a <strong>unit vector on the Unit Sphere</strong> (Slide 84).</li>
                  </ul>
                </div>

                <div className="rounded-xl bg-[#fef9e7] border border-[#fcd34d] p-3.5 text-stone-800">
                  <strong className="text-[#92400e]">Exam Q9 Shortcut (Slide 89):</strong> Only <strong>2 mirror+lens pairs</strong>{' '}
                  guarantee central projection: <strong>(1) Hyperbolic mirror + Perspective camera</strong> (at{' '}
                  <MathTex tex="F_2" />), or <strong>(2) Parabolic mirror + Orthographic (telecentric) lens</strong>.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: SCARAMUZZA'S UNIFIED OMNIDIRECTIONAL MODEL g(rho) (Slides 80-83)
         ===================================================================== */}
      {tab === 'unified' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Scaramuzza&apos;s Unified Omnidirectional Model (OCamCalib, Slides 81–83)
                </h3>
                <p className="text-xs text-stone-600">
                  Instead of a flat pinhole plane at <MathTex tex="z = 1" />, represent the imaging surface by a smooth
                  radial polynomial <MathTex tex="\textcolor{#c2410c}{g(\rho)}" /> so rays can bend past{' '}
                  <MathTex tex="90^\circ" /> (<MathTex tex="\textcolor{#1d4ed8}{Z_C < 0}" />)!
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSweepingRho((s) => !s)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    sweepingRho ? 'bg-[#b45309] text-white' : 'bg-[#c2410c] hover:bg-[#9a3412] text-white'
                  }`}
                >
                  {sweepingRho ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                  {sweepingRho ? 'Pause ρ Sweep' : 'Animate ρ Across Horizon'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSweepingRho(false);
                    setA1(0);
                    setA2(0);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#f2ece0] hover:bg-[#e5dcc9] text-xs font-semibold text-stone-800 cursor-pointer"
                >
                  Pinhole (a₁=a₂=0)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSweepingRho(false);
                    setA1(0);
                    setA2(-0.75);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#dbeafe] hover:bg-[#bfdbfe] border border-[#93c5fd] text-xs font-semibold text-[#1d4ed8] cursor-pointer"
                >
                  Fisheye example (a₂ = -0.75)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Side-View g(rho) Plot */}
              <div className="lg:col-span-7 space-y-3">
                <svg
                  viewBox="0 0 430 268"
                  style={{ backgroundColor: '#fdfbf5' }}
                  className="w-full h-auto rounded-xl border border-[#e4dccb]"
                >
                  <defs>
                    <pattern id="omni-grho-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <circle cx="10" cy="10" r="1" fill="#ded6c6" />
                    </pattern>
                    <marker id="omni-ray-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={NOTE_COLORS.camera} />
                    </marker>
                  </defs>
                  <rect x={0} y={0} width={430} height={268} fill="#fdfbf5" />
                  <rect x={0} y={0} width={430} height={268} fill="url(#omni-grho-grid)" />

                  {/* Shaded "Behind Camera (Z_c < 0)" zone */}
                  <rect x={28} y={152} width={384} height={100} fill="rgba(190, 18, 60, 0.045)" />
                  <text x={295} y={244} fill="#be123c" fontSize={10} fontWeight={700}>
                    Behind Camera (Z_C &lt; 0)
                  </text>

                  {/* Axes: C at (120, 152), +Z_c UP, +rho RIGHT (exact Slide 82 orientation!) */}
                  <line x1={120} y1={18} x2={120} y2={252} stroke="#78716c" strokeWidth={1.5} />
                  <line x1={28} y1={152} x2={412} y2={152} stroke="#be123c" strokeWidth={1.6} strokeDasharray="5 4" />
                  <text x={126} y={30} fill="#57534e" fontSize={11.5} fontWeight={800} fontFamily="JetBrains Mono">
                    +Z_C ↑ (forward)
                  </text>
                  <text x={324} y={145} fill="#be123c" fontSize={10.5} fontWeight={800}>
                    Z_C = 0 (90° horizon)
                  </text>

                  {/* Standard Pinhole Plane Z = 1 (flat dashed blue line) */}
                  <line x1={52} y1={78} x2={400} y2={78} stroke={NOTE_COLORS.camera} strokeWidth={1.8} strokeDasharray="4 3" opacity={0.55} />
                  <text x={274} y={70} fill={NOTE_COLORS.camera} fontSize={10} fontWeight={700}>
                    Flat pinhole plane (g = 1)
                  </text>

                  {/* Curved Polynomial Surface g(rho) (bold orange) */}
                  <path d={curvePath} fill="none" stroke={NOTE_COLORS.translation} strokeWidth={3.2} />
                  <text x={132} y={262} fill={NOTE_COLORS.translation} fontSize={10.5} fontWeight={800} fontFamily="JetBrains Mono">
                    g(ρ) = 1 + ({a1.toFixed(2)})ρ + ({a2.toFixed(2)})ρ²
                  </text>

                  {/* Probe Ray from C through (probeRho, gProbe) */}
                  {(() => {
                    const cx = 120;
                    const cy = 152;
                    const px = cx + probeRho * 132;
                    const py = cy - gProbe * 74;
                    const clampedPy = Math.max(18, Math.min(250, py));
                    const dx = px - cx;
                    const dy = py - cy;
                    const len = Math.hypot(dx, dy) || 1;
                    const ex = cx + (dx / len) * 235;
                    const ey = Math.max(18, Math.min(250, cy + (dy / len) * 235));
                    return (
                      <>
                        {/* Unit circle (radius = 74 px = 1 unit) centered at C */}
                        <circle cx={cx} cy={cy} r={74} fill="none" stroke="#a8a29e" strokeWidth={1.1} strokeDasharray="3 3" />
                        {/* Viewing ray */}
                        <line x1={cx} y1={cy} x2={ex} y2={ey} stroke={NOTE_COLORS.camera} strokeWidth={2.5} markerEnd="url(#omni-ray-arrow)" />
                        {/* Point on curved surface (rho, g(rho)) */}
                        <circle cx={px} cy={clampedPy} r={6} fill={NOTE_COLORS.image} stroke="#fffefb" strokeWidth={2} />
                        {/* 3D Point along ray */}
                        <rect x={ex - 5} y={ey - 5} width={10} height={10} rx={2} fill={NOTE_COLORS.world} stroke="#fffefb" strokeWidth={1.5} />
                        <text
                          x={Math.min(305, Math.max(132, ex - 22))}
                          y={ey > 235 ? ey - 10 : ey - 10}
                          fill={isBehindCamera ? '#be123c' : NOTE_COLORS.world}
                          fontSize={10.5}
                          fontWeight={800}
                        >
                          3D Pt {isBehindCamera ? '(BEHIND C!)' : isAtHorizon ? '(90° Horizon!)' : '(In front)'}
                        </text>
                      </>
                    );
                  })()}

                  {/* Camera Center C (fixed dark ink text!) */}
                  <circle cx={120} cy={152} r={6} fill="#1c1917" stroke="#fffefb" strokeWidth={2} />
                  <text x={96} y={168} fill="#1c1917" fontSize={12} fontWeight={800}>
                    C
                  </text>
                </svg>

                {/* Live Pixel-to-Ray Highlighted Strip: Radius rho -> OCamCalib g(rho) -> Normalized Bearing f_hat */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-xl bg-[#faf5ff] border border-[#d8b4fe] p-2.5">
                    <div className="text-[10px] font-bold text-[#7e22ce]">1. Image Radius ρ</div>
                    <div className="text-base font-mono font-bold text-[#7e22ce]">
                      ρ = {probeRho.toFixed(2)}
                    </div>
                    <div className="text-[10px] text-stone-500">Angle θ = {viewAngleDeg.toFixed(1)}°</div>
                  </div>
                  <div className="rounded-xl bg-[#fff7ed] border border-[#fdba74] p-2.5">
                    <div className="text-[10px] font-bold text-[#c2410c]">2. OCamCalib Poly g(ρ)</div>
                    <div className={`text-base font-mono font-bold ${isBehindCamera ? 'text-[#be123c]' : 'text-[#c2410c]'}`}>
                      g(ρ) = {gProbe.toFixed(2)}
                    </div>
                    <div className="text-[10px] text-stone-500">
                      {isBehindCamera ? 'Z_C < 0 (behind C)' : 'Z_C ≥ 0 (in front)'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#eff6ff] border border-[#93c5fd] p-2.5">
                    <div className="text-[10px] font-bold text-[#1d4ed8]">3. Normalized Bearing f̂</div>
                    <div className="text-sm font-mono font-bold text-[#1d4ed8]">
                      ({unitX.toFixed(2)}, 0, {unitZ.toFixed(2)})ᵀ
                    </div>
                    <div className="text-[10px] text-stone-500">Coverage at ρ: 2θ = {(2 * viewAngleDeg).toFixed(0)}°</div>
                  </div>
                </div>
              </div>

              {/* Right: Sliders + Worked Example + Why a1 = 0 */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-xl paper-inset p-3.5 space-y-2">
                  <MathTex
                    tex="\lambda \begin{bmatrix} \textcolor{#7e22ce}{(u - u_0)/\alpha} \\ \textcolor{#7e22ce}{(v - v_0)/\alpha} \\ \textcolor{#c2410c}{g(\rho)} \end{bmatrix} = \textcolor{#1d4ed8}{\begin{bmatrix} X_C \\ Y_C \\ Z_C \end{bmatrix}}, \quad \rho = \sqrt{\bar{u}^2 + \bar{v}^2}"
                    display
                  />
                  <div className="text-[11px] text-stone-700 leading-relaxed">
                    In full OCamCalib (Scaramuzza 2006), <MathTex tex="g(\rho) = a_0 + a_1\rho + a_2\rho^2 + a_3\rho^3 + a_4\rho^4" />{' '}
                    with <strong><MathTex tex="a_1 = 0" /></strong> enforced so the surface is smooth (zero slope{' '}
                    <MathTex tex="g'(0)=0" />, no sharp cusp at the optical axis!), plus a 2×2 affine sensor matrix{' '}
                    <MathTex tex="\begin{bmatrix}c & d\\e & 1\end{bmatrix}" /> to handle slight pixel non-squareness or
                    mirror-axis tilt.
                  </div>
                </div>

                <div className="space-y-3">
                  <SliderControl
                    label={<>Normalized Pixel Radius <MathTex tex="\rho" /></>}
                    value={probeRho}
                    min={0.1}
                    max={1.75}
                    step={0.05}
                    decimals={2}
                    accent="image"
                    onChange={(v) => {
                      setSweepingRho(false);
                      setProbeRho(v);
                    }}
                  />
                  <SliderControl
                    label={<>Quadratic Curvature <MathTex tex="a_2" /> (negative bends rays past 90°!)</>}
                    value={a2}
                    min={-1.2}
                    max={0.2}
                    step={0.05}
                    decimals={2}
                    accent="translation"
                    onChange={setA2}
                  />
                  <SliderControl
                    label={<>Linear Term <MathTex tex="a_1" /> (usually 0 for smoothness at ρ=0)</>}
                    value={a1}
                    min={-0.6}
                    max={0.6}
                    step={0.05}
                    decimals={2}
                    accent="camera"
                    onChange={setA1}
                  />
                </div>

                <WorkedExampleBox
                  title="Live Back-Projection to Unit Sphere (Updates With ρ!)"
                  knowns={
                    <>
                      Pixel along u-axis at <MathTex tex={`\\textcolor{#7e22ce}{(\\bar{u},\\bar{v}) = (${probeRho.toFixed(2)},\\, 0)}`} />,{' '}
                      <MathTex tex={`a_1=${a1.toFixed(2)},\\; a_2=${a2.toFixed(2)}`} />.
                    </>
                  }
                  formula={
                    <MathTex tex="g(\rho) = 1 + a_1\rho + a_2\rho^2, \qquad \hat{f} = \frac{[\bar{u},\, \bar{v},\, g(\rho)]^T}{\sqrt{\rho^2 + g(\rho)^2}}" display />
                  }
                  substitution={
                    <MathTex
                      tex={`g(${probeRho.toFixed(2)}) = ${gProbe.toFixed(2)} \\implies \\textcolor{#1d4ed8}{\\hat{f}} = \\begin{bmatrix}${unitX.toFixed(2)}\\\\0\\\\${unitZ.toFixed(2)}\\end{bmatrix},\\; \\theta = ${viewAngleDeg.toFixed(1)}^\\circ`}
                      display
                    />
                  }
                  check={
                    <>
                      <MathTex tex={`\\|\\hat{f}\\|_2 = \\sqrt{${unitX.toFixed(2)}^2 + (${unitZ.toFixed(2)})^2} = 1.00\\;\\checkmark`} />{' '}
                      — {isBehindCamera ? 'Negative Z_C means this pixel sees BEHIND the camera!' : 'Positive Z_C means in front of the camera.'}
                    </>
                  }
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: UNIT SPHERE, PERSPECTIVE UNWARPING & FISHEYE MODEL COMPARISON
         ===================================================================== */}
      {tab === 'sphere' && (
        <div className="space-y-6">
          {/* Interactive Unit Sphere -> Virtual Perspective Plane Unwarping */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-6 paper-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-stone-900">
                    Unit Sphere Equivalence &amp; Virtual Perspective Unwarping (Slide 84)
                  </h3>
                  <p className="text-xs text-stone-600 mt-0.5">
                    Every central omnidirectional camera maps pixels to rays on the unit sphere <MathTex tex="\mathbb{S}^2" />.
                    Place a virtual tangent plane anywhere on <MathTex tex="\mathbb{S}^2" /> to unwarp a distortion-free
                    perspective patch!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSweepingSphere((s) => !s)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    sweepingSphere ? 'bg-[#b45309] text-white' : 'bg-[#7e22ce] hover:bg-[#6b21a8] text-white'
                  }`}
                >
                  {sweepingSphere ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                  {sweepingSphere ? 'Pause Pan' : 'Animate Virtual Camera'}
                </button>
              </div>

              <svg
                viewBox="0 0 420 245"
                style={{ backgroundColor: '#fdfbf5' }}
                className="w-full h-auto rounded-xl border border-[#e4dccb]"
              >
                <defs>
                  <pattern id="sphere-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                    <circle cx="10" cy="10" r="1" fill="#ded6c6" />
                  </pattern>
                </defs>
                <rect x={0} y={0} width={420} height={245} fill="#fdfbf5" />
                <rect x={0} y={0} width={420} height={245} fill="url(#sphere-grid)" />

                {(() => {
                  const cx = 210;
                  const cy = 138;
                  const R = 72;
                  const rad = (virtualTiltDeg - 90) * DEG2RAD; // 0° -> straight up (+Z_c)
                  const nx = Math.cos(rad);
                  const ny = Math.sin(rad);
                  // Tangent vector perpendicular to normal
                  const tx = -ny;
                  const ty = nx;
                  // Tangent point on unit sphere
                  const px = cx + R * nx;
                  const py = cy + R * ny;
                  const halfPlane = 54;
                  const p1x = px - tx * halfPlane;
                  const p1y = py - ty * halfPlane;
                  const p2x = px + tx * halfPlane;
                  const p2y = py + ty * halfPlane;

                  return (
                    <>
                      {/* Unit Sphere S^2 */}
                      <circle cx={cx} cy={cy} r={R} fill="rgba(29, 78, 216, 0.06)" stroke={NOTE_COLORS.camera} strokeWidth={2.2} />
                      <text x={cx + R + 8} y={cy + 4} fill={NOTE_COLORS.camera} fontSize={10.5} fontWeight={700}>
                        Unit Sphere (r = 1)
                      </text>

                      {/* Virtual Perspective FOV Cone */}
                      <polygon
                        points={`${cx},${cy} ${p1x},${p1y} ${p2x},${p2y}`}
                        fill="rgba(126, 34, 206, 0.13)"
                        stroke={NOTE_COLORS.image}
                        strokeWidth={1.6}
                        strokeDasharray="4 3"
                      />

                      {/* Sample 3D rays extending out through the tangent plane */}
                      {[-0.75, 0, 0.75].map((s, idx) => {
                        const hitX = px + tx * halfPlane * s;
                        const hitY = py + ty * halfPlane * s;
                        const rx = hitX - cx;
                        const ry = hitY - cy;
                        const rLen = Math.hypot(rx, ry) || 1;
                        const sx = cx + (rx / rLen) * R;
                        const sy = cy + (ry / rLen) * R;
                        const wx = cx + (rx / rLen) * 124;
                        const wy = cy + (ry / rLen) * 124;
                        return (
                          <g key={idx}>
                            <line x1={cx} y1={cy} x2={wx} y2={wy} stroke={NOTE_COLORS.world} strokeWidth={1.3} opacity={0.7} />
                            <circle cx={sx} cy={sy} r={3.5} fill={NOTE_COLORS.camera} />
                            <circle cx={hitX} cy={hitY} r={4} fill={NOTE_COLORS.image} stroke="#fffefb" strokeWidth={1.2} />
                          </g>
                        );
                      })}

                      {/* Virtual Tangent Pinhole Image Plane */}
                      <line x1={p1x} y1={p1y} x2={p2x} y2={p2y} stroke={NOTE_COLORS.image} strokeWidth={3.8} strokeLinecap="round" />
                      <text
                        x={Math.min(300, Math.max(16, px + nx * 24 - 55))}
                        y={Math.min(232, Math.max(20, py + ny * 24))}
                        fill={NOTE_COLORS.image}
                        fontSize={10.5}
                        fontWeight={800}
                      >
                        Virtual Pinhole Plane ({virtualTiltDeg}°)
                      </text>

                      {/* Single Viewpoint Center C */}
                      <circle cx={cx} cy={cy} r={6} fill={NOTE_COLORS.translation} stroke="#fffefb" strokeWidth={2} />
                      <text x={cx - 10} y={cy + 20} fill="#9a3412" fontSize={11} fontWeight={800}>
                        C (F₁)
                      </text>
                    </>
                  );
                })()}
              </svg>

              <SliderControl
                label="Steer Virtual Perspective Camera Direction"
                value={virtualTiltDeg}
                min={-85}
                max={85}
                step={1}
                unit="°"
                accent="image"
                onChange={(v) => {
                  setSweepingSphere(false);
                  setVirtualTiltDeg(v);
                }}
              />

              <div className="rounded-xl bg-[#faf5ff] border border-[#d8b4fe] p-3 text-xs text-stone-700 leading-relaxed">
                <Sparkles className="w-3.5 h-3.5 text-[#7e22ce] inline mr-1" />
                <strong>Why do straight lines curve in fisheye photos?</strong> A 3D straight line + optical center{' '}
                <MathTex tex="C" /> form a plane, which slices the unit sphere in a <strong>great circle</strong>. That
                great circle looks curved on the circular fisheye image — but projecting onto any flat tangent plane
                turns it right back into a straight line!
              </div>
            </div>

            {/* Right: Radial Projection Law Comparison r(theta)/f */}
            <div className="xl:col-span-6 paper-card rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Why Pinhole Explodes at 90° vs. Fisheye Projection Models
                </h3>
                <p className="text-xs text-stone-600 mt-0.5">
                  Compare normalized image radius <MathTex tex="r(\theta) / f" /> as incoming ray angle{' '}
                  <MathTex tex="\theta" /> grows from <MathTex tex="0^\circ" /> past <MathTex tex="90^\circ" />:
                </p>
              </div>

              <svg
                viewBox={`0 0 ${projCurves.W} ${projCurves.H}`}
                style={{ backgroundColor: '#fdfbf5' }}
                className="w-full h-auto rounded-xl border border-[#e4dccb]"
              >
                <defs>
                  <pattern id="rtheta-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                    <circle cx="10" cy="10" r="1" fill="#ded6c6" />
                  </pattern>
                </defs>
                <rect x={0} y={0} width={projCurves.W} height={projCurves.H} fill="#fdfbf5" />
                <rect x={0} y={0} width={projCurves.W} height={projCurves.H} fill="url(#rtheta-grid)" />

                {/* Axes */}
                <line x1={projCurves.padL} y1={projCurves.padT} x2={projCurves.padL} y2={projCurves.padT + projCurves.plotH} stroke="#78716c" strokeWidth={1.4} />
                <line x1={projCurves.padL} y1={projCurves.padT + projCurves.plotH} x2={projCurves.padL + projCurves.plotW} y2={projCurves.padT + projCurves.plotH} stroke="#78716c" strokeWidth={1.4} />

                {/* Vertical 90° Asymptote line */}
                <line
                  x1={projCurves.toX(90)}
                  y1={projCurves.padT}
                  x2={projCurves.toX(90)}
                  y2={projCurves.padT + projCurves.plotH}
                  stroke="#be123c"
                  strokeWidth={1.4}
                  strokeDasharray="4 4"
                />
                <text x={projCurves.toX(90) + 4} y={projCurves.padT + 14} fill="#be123c" fontSize={10} fontWeight={800}>
                  90° (Pinhole → ∞!)
                </text>

                {/* Active theta vertical probe */}
                <line
                  x1={projCurves.toX(compareAngleDeg)}
                  y1={projCurves.padT}
                  x2={projCurves.toX(compareAngleDeg)}
                  y2={projCurves.padT + projCurves.plotH}
                  stroke="#78716c"
                  strokeWidth={1.2}
                  strokeDasharray="2 2"
                />

                {/* Curves */}
                <path d={projCurves.pinhole} fill="none" stroke="#be123c" strokeWidth={2.5} />
                <path d={projCurves.stereographic} fill="none" stroke="#7e22ce" strokeWidth={2.2} />
                <path d={projCurves.equidistant} fill="none" stroke="#1d4ed8" strokeWidth={2.5} />
                <path d={projCurves.equisolid} fill="none" stroke="#15803d" strokeWidth={2.5} />

                {/* Probe dots */}
                {projCurves.probeVals.pinhole <= 3.2 && (
                  <circle cx={projCurves.toX(compareAngleDeg)} cy={projCurves.toY(projCurves.probeVals.pinhole)} r={4.5} fill="#be123c" stroke="#fffefb" strokeWidth={1.5} />
                )}
                <circle cx={projCurves.toX(compareAngleDeg)} cy={projCurves.toY(projCurves.probeVals.stereographic)} r={4.5} fill="#7e22ce" stroke="#fffefb" strokeWidth={1.5} />
                <circle cx={projCurves.toX(compareAngleDeg)} cy={projCurves.toY(projCurves.probeVals.equidistant)} r={4.5} fill="#1d4ed8" stroke="#fffefb" strokeWidth={1.5} />
                <circle cx={projCurves.toX(compareAngleDeg)} cy={projCurves.toY(projCurves.probeVals.equisolid)} r={4.5} fill="#15803d" stroke="#fffefb" strokeWidth={1.5} />

                {/* Axis labels */}
                {[0, 30, 60, 90, 110].map((d) => (
                  <text key={d} x={projCurves.toX(d)} y={projCurves.H - 16} textAnchor="middle" fill="#57534e" fontSize={10} fontFamily="JetBrains Mono">
                    {d}°
                  </text>
                ))}
                <text x={projCurves.padL + projCurves.plotW / 2} y={projCurves.H - 3} textAnchor="middle" fill="#57534e" fontSize={10} fontWeight={700}>
                  Incoming Ray Angle θ (from optical axis)
                </text>
                <text x={15} y={projCurves.padT + projCurves.plotH / 2} textAnchor="middle" fill="#57534e" fontSize={10} fontWeight={700} transform={`rotate(-90 15 ${projCurves.padT + projCurves.plotH / 2})`}>
                  r(θ) / f
                </text>
              </svg>

              <SliderControl
                label={<>Inspect Incoming Ray Angle <MathTex tex="\theta" /></>}
                value={compareAngleDeg}
                min={10}
                max={110}
                step={1}
                unit="°"
                accent="camera"
                onChange={setCompareAngleDeg}
                quickButtons={[
                  { label: '45°', value: 45 },
                  { label: '80°', value: 80 },
                  { label: '100° (Past 90°!)', value: 100 },
                ]}
              />

              {/* Compact Model Reference Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#e2d9c5] text-left text-stone-500">
                      <th className="py-1.5 pr-2 font-bold">Model</th>
                      <th className="py-1.5 pr-2 font-bold">Formula</th>
                      <th className="py-1.5 pr-2 font-bold">At θ={compareAngleDeg}°</th>
                      <th className="py-1.5 font-bold">Property</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eee7d8] text-stone-700">
                    <tr>
                      <td className="py-1.5 pr-2 font-bold text-[#be123c]">Pinhole</td>
                      <td className="py-1.5 pr-2"><MathTex tex="r = f\tan\theta" /></td>
                      <td className="py-1.5 pr-2 font-mono">{isFinite(projCurves.probeVals.pinhole) ? projCurves.probeVals.pinhole.toFixed(2) : '∞ (fails!)'}</td>
                      <td className="py-1.5">Straight lines stay straight; FOV &lt; 180°</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-2 font-bold text-[#7e22ce]">Stereographic</td>
                      <td className="py-1.5 pr-2"><MathTex tex="r = 2f\tan(\theta/2)" /></td>
                      <td className="py-1.5 pr-2 font-mono">{projCurves.probeVals.stereographic.toFixed(2)}</td>
                      <td className="py-1.5">Conformal (preserves local angles)</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-2 font-bold text-[#1d4ed8]">Equidistant</td>
                      <td className="py-1.5 pr-2"><MathTex tex="r = f\theta" /></td>
                      <td className="py-1.5 pr-2 font-mono">{projCurves.probeVals.equidistant.toFixed(2)}</td>
                      <td className="py-1.5">Standard fisheye (linear in θ; Kannala–Brandt)</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-2 font-bold text-[#15803d]">Equisolid</td>
                      <td className="py-1.5 pr-2"><MathTex tex="r = 2f\sin(\theta/2)" /></td>
                      <td className="py-1.5 pr-2 font-mono">{projCurves.probeVals.equisolid.toFixed(2)}</td>
                      <td className="py-1.5">Preserves solid-angle area</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-2 font-bold text-[#b45309]">Unified Sphere (Mei)</td>
                      <td className="py-1.5 pr-2"><MathTex tex="r = f\frac{\sin\theta}{\cos\theta + \xi}" /></td>
                      <td className="py-1.5 pr-2 font-mono">ξ∈[0,1]</td>
                      <td className="py-1.5">ξ=0 pinhole, ξ=1 parabola, 0&lt;ξ&lt;1 hyperbola</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-2 font-bold text-[#c2410c]">OCamCalib (UZH)</td>
                      <td className="py-1.5 pr-2"><MathTex tex="[u',v',g(\rho)]^T" /></td>
                      <td className="py-1.5 pr-2 font-mono">poly g(ρ)</td>
                      <td className="py-1.5">Model-free; works for fisheye &amp; mirrors alike!</td>
                    </tr>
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
