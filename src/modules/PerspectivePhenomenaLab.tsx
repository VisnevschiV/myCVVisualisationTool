import { useEffect, useMemo, useState } from 'react';
import { Sparkles, Eye, Compass, Maximize2, Play, Pause } from 'lucide-react';
import { MathTex } from '../components/MathTex';
import { SliderControl } from '../components/SliderControl';
import { Vec3, eulerZYXToMat3, fmt, mat3Vec, vecNorm } from '../utils/math3d';

type SubTab = 'vanishing' | 'selfie' | 'ames';

export function PerspectivePhenomenaLab() {
  const [subTab, setSubTab] = useState<SubTab>('vanishing');

  // --- Vanishing Points State (Slides 31, 61-63) ---
  const [camPitch, setCamPitch] = useState(0); // tilting camera pulls vertical VP from infinity!
  const [camYaw, setCamYaw] = useState(22);
  const [dirL, setDirL] = useState(0.6);
  const [dirM, setDirM] = useState(0.0);
  const [dirN, setDirN] = useState(1.0);
  const [animatingVP, setAnimatingVP] = useState(false);

  useEffect(() => {
    if (!animatingVP || subTab !== 'vanishing') {
      if (animatingVP && subTab !== 'vanishing') setAnimatingVP(false);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      setCamPitch(Math.round(24 * Math.sin(t * 1.1)));
      setCamYaw(Math.round(26 * Math.cos(t * 0.7)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animatingVP, subTab]);

  // --- Selfie & Dolly Zoom State (Slides 25, 76 - 2022 Exam Question!) ---
  const [faceDistCm, setFaceDistCm] = useState(28); // Z to cheeks/ears in cm
  const [noseProtrusionCm, setNoseProtrusionCm] = useState(10); // Delta Z in cm
  const [focalMm, setFocalMm] = useState(24);
  const [dollyLock, setDollyLock] = useState(false);

  // --- Ames Room State (Slides 27-29) ---
  const [personADepth, setPersonADepth] = useState(6.0);
  const [personBDepth, setPersonBDepth] = useState(3.0);

  // Vanishing Points computation
  const vpData = useMemo(() => {
    const W = 640;
    const H = 400;
    const u0 = W / 2;
    const v0 = H / 2;
    const alpha = 320;

    // Rotation from world to camera (World: X right, Y down, Z forward for clean road/building view)
    const R_CW = eulerZYXToMat3(camPitch, camYaw, 0);

    const projectDir = (dWorld: Vec3) => {
      const dCam = mat3Vec(R_CW, dWorld);
      if (Math.abs(dCam[2]) < 1e-3) {
        return { atInfinity: true, u: Infinity, v: Infinity, dCam };
      }
      return {
        atInfinity: false,
        u: u0 + (alpha * dCam[0]) / dCam[2],
        v: v0 + (alpha * dCam[1]) / dCam[2],
        dCam,
      };
    };

    const projectPt = (pWorld: Vec3) => {
      const pCam = mat3Vec(R_CW, pWorld);
      if (pCam[2] <= 0.15) return null;
      return {
        u: u0 + (alpha * pCam[0]) / pCam[2],
        v: v0 + (alpha * pCam[1]) / pCam[2],
      };
    };

    // Custom family of 5 parallel lines with direction (l, m, n)
    const dCustom = vecNorm([dirL, dirM, dirN]);
    const customVP = projectDir(dCustom);
    const customStarts: Vec3[] = [
      [-2.2, 1.4, 2.5],
      [-1.0, 1.4, 2.5],
      [0.2, 1.4, 2.5],
      [-2.2, -0.5, 2.5],
      [1.4, 1.4, 2.5],
    ];
    const customLines = customStarts.map((start) => {
      const pts: { u: number; v: number }[] = [];
      for (const s of [0, 2, 5, 12, 30, 80]) {
        const p = projectPt([start[0] + s * dCustom[0], start[1] + s * dCustom[1], start[2] + s * dCustom[2]]);
        if (p) pts.push(p);
      }
      return pts;
    });

    // Vertical lines family (direction [0, -1, 0]) -> at infinity when pitch = 0!
    const vertVP = projectDir([0, -1, 0]);
    const vertStarts: Vec3[] = [
      [-2.0, 1.4, 4.5],
      [-0.8, 1.4, 4.5],
      [0.4, 1.4, 4.5],
      [1.6, 1.4, 4.5],
    ];
    const vertLines = vertStarts.map((start) => {
      const p0 = projectPt(start);
      const p1 = projectPt([start[0], start[1] - 3.0, start[2]]);
      return p0 && p1 ? [p0, p1] : [];
    });

    // Horizontal plane vanishing line (horizon): join two horizontal directions [1,0,0] and [0,0,1]
    const horizA = projectDir([0.5, 0, 1]);
    const horizB = projectDir([-0.5, 0, 1]);

    return {
      W,
      H,
      u0,
      v0,
      alpha,
      dCustom,
      customVP,
      customLines,
      vertVP,
      vertLines,
      horizA,
      horizB,
    };
  }, [camPitch, camYaw, dirL, dirM, dirN]);

  // Selfie / Dolly Zoom computation (2022 Exam Question!)
  const selfieData = useMemo(() => {
    const Z_ears = faceDistCm;
    const Z_nose = Math.max(5, faceDistCm - noseProtrusionCm);
    const effectiveFocal = dollyLock ? (faceDistCm / 28) * 24 : focalMm;

    const realFaceHalfW = 8.0; // cm
    const realNoseHalfW = 2.0; // cm (1/4 of face width in reality)
    const trueRatio = realNoseHalfW / realFaceHalfW; // 0.25

    // Projected sizes (arbitrary pixel scale = 12 * f_mm / Z_cm)
    const scale = 12;
    const projFaceHalfW = (scale * effectiveFocal * realFaceHalfW) / Z_ears;
    const projNoseHalfW = (scale * effectiveFocal * realNoseHalfW) / Z_nose;
    const apparentRatio = projNoseHalfW / projFaceHalfW;
    const distortionFactor = Z_ears / Z_nose; // f CANCELS OUT!

    // Background object at Z_bg = Z_ears + 200 cm (to visualize Dolly Zoom!)
    const Z_bg = Z_ears + 180;
    const projBgSize = (scale * effectiveFocal * 55) / Z_bg;

    return {
      Z_ears,
      Z_nose,
      effectiveFocal,
      trueRatio,
      apparentRatio,
      distortionFactor,
      projFaceHalfW,
      projNoseHalfW,
      projBgSize,
    };
  }, [faceDistCm, noseProtrusionCm, focalMm, dollyLock]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-[#d8b4fe] paper-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#f3e8ff] border border-[#d8b4fe] text-[#7e22ce] text-xs font-semibold">
              <Eye className="w-3.5 h-3.5" />
              Perspective Geometry &amp; 2022 Exam Questions (Slides 24–31, 61–63, 76)
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              Vanishing Points, Selfie Distortion, Dolly Zoom &amp; Ames Room
            </h2>
            <p className="text-sm text-stone-700 leading-relaxed">
              Interactive proofs and simulations of the exact perspective phenomena Davide Scaramuzza asks on VAMR exams.
            </p>
          </div>
          <div className="flex flex-wrap rounded-xl bg-[#f3ede0] p-1 border border-[#e4dccb] gap-1">
            {[
              { id: 'vanishing', label: 'Vanishing Points (Ex. 2)' },
              { id: 'selfie', label: 'Selfie Nose & Dolly Zoom (2022 Exam)' },
              { id: 'ames', label: 'Ames Room & Invariants' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as SubTab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  subTab === t.id
                    ? 'bg-[#fffefb] text-[#7e22ce] border border-[#d8b4fe] shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* TAB 1: VANISHING POINTS (EXERCISE 2) */}
      {subTab === 'vanishing' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-7 space-y-4">
            <div className="rounded-2xl border border-[#e4dccb] paper-card overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#e4dccb] bg-[#f8f4ea] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-stone-800 flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-[#7e22ce]" />
                  Projected 2D Image Plane — Parallel Lines Meet at Vanishing Point
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAnimatingVP((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                      animatingVP
                        ? 'bg-[#b45309] text-white'
                        : 'bg-[#7e22ce] hover:bg-[#6b21a8] text-white'
                    }`}
                  >
                    {animatingVP ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-white" />}
                    {animatingVP ? 'Pause Tilt/Pan' : 'Animate Tilt & Pan'}
                  </button>
                  <span className="font-mono font-bold text-[#7e22ce] bg-[#f3e8ff] border border-[#d8b4fe] px-2 py-0.5 rounded-md">
                    VP ={' '}
                    {vpData.customVP.atInfinity
                      ? '(∞, ∞)'
                      : `(${vpData.customVP.u.toFixed(0)}, ${vpData.customVP.v.toFixed(0)}) px`}
                  </span>
                </div>
              </div>
              <div className="p-3 bg-[#f8f4ea]">
                <svg
                  viewBox={`0 0 ${vpData.W} ${vpData.H}`}
                  style={{ backgroundColor: '#fdfbf5' }}
                  className="w-full h-auto rounded-xl bg-[#fdfbf5] border border-[#e4dccb]"
                >
                  <defs>
                    <pattern id="vp-dot-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <circle cx="10" cy="10" r="1" fill="#d8cfc0" />
                    </pattern>
                  </defs>
                  {/* Explicit warm cream notebook paper background */}
                  <rect x={0} y={0} width={vpData.W} height={vpData.H} fill="#fdfbf5" />
                  <rect x={0} y={0} width={vpData.W} height={vpData.H} fill="url(#vp-dot-grid)" />

                  {/* Horizon / Vanishing line for horizontal planes (Camera Blue) */}
                  {!vpData.horizA.atInfinity && !vpData.horizB.atInfinity && (
                    <line
                      x1={-500}
                      y1={
                        vpData.horizA.v +
                        ((-500 - vpData.horizA.u) * (vpData.horizB.v - vpData.horizA.v)) /
                          (vpData.horizB.u - vpData.horizA.u || 1)
                      }
                      x2={1200}
                      y2={
                        vpData.horizA.v +
                        ((1200 - vpData.horizA.u) * (vpData.horizB.v - vpData.horizA.v)) /
                          (vpData.horizB.u - vpData.horizA.u || 1)
                      }
                      stroke="#1d4ed8"
                      strokeWidth={1.8}
                      strokeDasharray="6 4"
                      opacity={0.75}
                    />
                  )}

                  {/* Vertical lines (World Green, like Slide 31) */}
                  {vpData.vertLines.map((pts, i) =>
                    pts.length === 2 ? (
                      <line
                        key={`v-${i}`}
                        x1={pts[0].u}
                        y1={pts[0].v}
                        x2={pts[1].u}
                        y2={pts[1].v}
                        stroke="#15803d"
                        strokeWidth={2.5}
                        opacity={0.9}
                      />
                    ) : null,
                  )}

                  {/* Vertical VP if finite */}
                  {!vpData.vertVP.atInfinity && (
                    <g>
                      {vpData.vertLines.map((pts, i) =>
                        pts.length === 2 ? (
                          <line
                            key={`vext-${i}`}
                            x1={pts[1].u}
                            y1={pts[1].v}
                            x2={vpData.vertVP.u}
                            y2={vpData.vertVP.v}
                            stroke="#15803d"
                            strokeWidth={1.2}
                            strokeDasharray="3 3"
                            opacity={0.55}
                          />
                        ) : null,
                      )}
                      <circle cx={vpData.vertVP.u} cy={vpData.vertVP.v} r={6} fill="#15803d" stroke="#fffefb" strokeWidth={2} />
                    </g>
                  )}

                  {/* Custom Parallel Lines Family (Amber/Orange notebook ink) */}
                  {vpData.customLines.map((pts, i) =>
                    pts.length >= 2 ? (
                      <g key={`c-${i}`}>
                        <polyline
                          points={pts.map((p) => `${p.u},${p.v}`).join(' ')}
                          fill="none"
                          stroke="#b45309"
                          strokeWidth={2.5}
                        />
                        {!vpData.customVP.atInfinity && (
                          <line
                            x1={pts[pts.length - 1].u}
                            y1={pts[pts.length - 1].v}
                            x2={vpData.customVP.u}
                            y2={vpData.customVP.v}
                            stroke="#d97706"
                            strokeWidth={1.4}
                            strokeDasharray="4 4"
                            opacity={0.75}
                          />
                        )}
                      </g>
                    ) : null,
                  )}

                  {/* Custom Vanishing Point (Image Purple) */}
                  {!vpData.customVP.atInfinity && (
                    <g>
                      <circle
                        cx={vpData.customVP.u}
                        cy={vpData.customVP.v}
                        r={8}
                        fill="#7e22ce"
                        stroke="#fffefb"
                        strokeWidth={2.2}
                      />
                      <text
                        x={Math.min(vpData.W - 155, Math.max(12, vpData.customVP.u + 12))}
                        y={Math.min(vpData.H - 12, Math.max(20, vpData.customVP.v - 10))}
                        fill="#7e22ce"
                        fontSize={13}
                        fontWeight={700}
                        fontFamily="JetBrains Mono"
                      >
                        VP ({vpData.customVP.u.toFixed(0)}, {vpData.customVP.v.toFixed(0)})
                      </text>
                    </g>
                  )}

                  {/* Principal point marker */}
                  <line x1={vpData.u0 - 6} y1={vpData.v0} x2={vpData.u0 + 6} y2={vpData.v0} stroke="#1d4ed8" strokeWidth={1.3} opacity={0.65} />
                  <line x1={vpData.u0} y1={vpData.v0 - 6} x2={vpData.u0} y2={vpData.v0 + 6} stroke="#1d4ed8" strokeWidth={1.3} opacity={0.65} />
                  <circle cx={vpData.u0} cy={vpData.v0} r={3.5} fill="#1d4ed8" stroke="#fffefb" strokeWidth={1} />
                  <text x={vpData.u0 + 8} y={vpData.v0 + 13} fill="#1d4ed8" fontSize={10} fontWeight={600} fontFamily="JetBrains Mono" opacity={0.85}>
                    (u₀, v₀)
                  </text>

                  {/* Crisp notebook legend pill */}
                  <rect x={10} y={8} width={356} height={42} rx={8} fill="#fffefb" fillOpacity={0.92} stroke="#e4dccb" strokeWidth={1} />
                  <text x={18} y={24} fill="#1d4ed8" fontSize={11} fontWeight={700}>
                    Blue dashed = Vanishing Line (Horizon)
                  </text>
                  <text x={18} y={40} fill="#15803d" fontSize={11} fontWeight={700}>
                    Green = Vertical lines ({vpData.vertVP.atInfinity ? 'VP at ∞ (camera level!)' : `VP at (${vpData.vertVP.u.toFixed(0)}, ${vpData.vertVP.v.toFixed(0)})`})
                  </text>
                </svg>
              </div>
            </div>
          </div>

          <div className="xl:col-span-5 space-y-4">
            <div className="rounded-2xl border border-[#e4dccb] paper-card p-4 space-y-3.5">
              <h3 className="text-sm font-bold text-stone-900">Line Direction &amp; Camera Orientation</h3>
              <div className="grid grid-cols-3 gap-2.5">
                <SliderControl label={<MathTex tex="l" />} value={dirL} min={-1.5} max={1.5} step={0.1} decimals={1} accent="amber" onChange={setDirL} />
                <SliderControl label={<MathTex tex="m" />} value={dirM} min={-1.0} max={1.0} step={0.1} decimals={1} accent="amber" onChange={setDirM} />
                <SliderControl label={<MathTex tex="n" />} value={dirN} min={0.1} max={1.5} step={0.1} decimals={1} accent="amber" onChange={setDirN} />
              </div>
              <SliderControl
                label="Camera Pitch (Tilt up/down → pulls vertical VP from ∞!)"
                value={camPitch}
                min={-35}
                max={35}
                step={1}
                unit="°"
                accent="emerald"
                onChange={(v) => {
                  setAnimatingVP(false);
                  setCamPitch(v);
                }}
                quickButtons={[
                  { label: 'Level (0°)', value: 0 },
                  { label: 'Tilt Up +20°', value: 20 },
                  { label: 'Tilt Down -20°', value: -20 },
                ]}
              />
              <SliderControl
                label="Camera Yaw (Pan left/right)"
                value={camYaw}
                min={-45}
                max={45}
                step={1}
                unit="°"
                accent="sky"
                onChange={(v) => {
                  setAnimatingVP(false);
                  setCamYaw(v);
                }}
              />
            </div>

            <div className="rounded-2xl border border-[#e4dccb] paper-card p-4 space-y-2">
              <div className="text-xs font-bold text-[#7e22ce] uppercase">Exercise 2 Proof (Slides 62–63)</div>
              <p className="text-xs text-stone-700">
                Parallel lines through <MathTex tex="(X_0, Y_0, Z_0)" /> with direction <MathTex tex="(l, m, n)" />:
                as <MathTex tex="s \to \infty" />, the starting point vanishes!
              </p>
              <MathTex
                tex="\lim_{s\to\infty}\left(u_0 + \alpha\frac{X_0 + sl}{Z_0 + sn}\right) = u_0 + \alpha\frac{l}{n}, \quad \lim_{s\to\infty}\left(v_0 + \alpha\frac{Y_0 + sm}{Z_0 + sn}\right) = v_0 + \alpha\frac{m}{n}"
                display
              />
              <MathTex
                tex={`\\lambda\\begin{bmatrix} u_\\infty \\\\ v_\\infty \\\\ 1 \\end{bmatrix} = K\\begin{bmatrix} l_c \\\\ m_c \\\\ n_c \\end{bmatrix} = K\\begin{bmatrix} ${fmt(
                  vpData.customVP.dCam[0],
                )} \\\\ ${fmt(vpData.customVP.dCam[1])} \\\\ ${fmt(vpData.customVP.dCam[2])} \\end{bmatrix}`}
                display
              />
              <p className="text-[11px] text-stone-500">
                <strong>Geometric intuition (Slide 63):</strong> The vanishing point is simply the intersection of the
                image plane with the ray through the optical center <MathTex tex="C" /> parallel to the line direction{' '}
                <MathTex tex="(l, m, n)" />!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SELFIE NOSE DISTORTION & DOLLY ZOOM (2022 EXAM) */}
      {subTab === 'selfie' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-7 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Front-view Simulated Camera Photo */}
              <div className="rounded-2xl border border-[#e4dccb] paper-card p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#1d4ed8]">Simulated Camera Photo</span>
                  <span className="font-mono text-[#b45309]">
                    Distortion = {selfieData.distortionFactor.toFixed(2)}×
                  </span>
                </div>
                <svg viewBox="0 0 300 280" style={{ backgroundColor: '#fdfbf5' }} className="w-full h-auto rounded-xl bg-[#fdfbf5] border border-[#e4dccb]">
                  <rect x={0} y={0} width={300} height={280} fill="#fdfbf5" />
                  {/* Background building/frame (shows Dolly Zoom effect!) */}
                  <rect
                    x={150 - Math.min(135, selfieData.projBgSize)}
                    y={140 - Math.min(120, selfieData.projBgSize * 0.85)}
                    width={Math.min(270, selfieData.projBgSize * 2)}
                    height={Math.min(240, selfieData.projBgSize * 1.7)}
                    fill="rgba(56, 189, 248, 0.08)"
                    stroke="#1d4ed8"
                    strokeWidth={1.5}
                    strokeDasharray="5 4"
                    rx={6}
                  />
                  <text x={12} y={20} fill="#1d4ed8" fontSize={10}>
                    Background frame (depth Z + 180 cm)
                  </text>

                  {/* Face oval (at depth Z_ears) */}
                  <ellipse
                    cx={150}
                    cy={145}
                    rx={Math.min(115, selfieData.projFaceHalfW)}
                    ry={Math.min(125, selfieData.projFaceHalfW * 1.28)}
                    fill="#e7e0d0"
                    stroke="#94a3b8"
                    strokeWidth={2}
                  />
                  {/* Eyes */}
                  <circle
                    cx={150 - Math.min(115, selfieData.projFaceHalfW) * 0.36}
                    cy={145 - Math.min(125, selfieData.projFaceHalfW * 1.28) * 0.18}
                    r={Math.max(3, selfieData.projFaceHalfW * 0.07)}
                    fill="#292524"
                  />
                  <circle
                    cx={150 + Math.min(115, selfieData.projFaceHalfW) * 0.36}
                    cy={145 - Math.min(125, selfieData.projFaceHalfW * 1.28) * 0.18}
                    r={Math.max(3, selfieData.projFaceHalfW * 0.07)}
                    fill="#292524"
                  />
                  {/* Nose (closer to camera at depth Z_nose = Z - DeltaZ!) */}
                  <ellipse
                    cx={150}
                    cy={152}
                    rx={Math.min(95, selfieData.projNoseHalfW)}
                    ry={Math.min(95, selfieData.projNoseHalfW * 1.25)}
                    fill="rgba(190, 18, 60, 0.16)"
                    stroke="#be123c"
                    strokeWidth={2.5}
                  />
                  <text x={150 - 15} y={156} fill="#9f1239" fontSize={11} fontWeight={700}>
                    Nose
                  </text>
                  <text x={12} y={268} fill="#57534e" fontSize={10} fontFamily="JetBrains Mono">
                    Nose/Face width: {(selfieData.apparentRatio * 100).toFixed(1)}% (true: 25.0%)
                  </text>
                </svg>
              </div>

              {/* Side-View Depth Geometry */}
              <div className="rounded-2xl border border-[#e4dccb] paper-card p-4 space-y-2">
                <div className="text-xs font-bold text-[#be123c]">Side-View Projection Rays</div>
                <svg viewBox="0 0 300 280" style={{ backgroundColor: '#fdfbf5' }} className="w-full h-auto rounded-xl bg-[#fdfbf5] border border-[#e4dccb]">
                  <rect x={0} y={0} width={300} height={280} fill="#fdfbf5" />
                  {(() => {
                    const camX = 36;
                    const cy = 140;
                    const earsX = Math.min(265, camX + 40 + (faceDistCm / 200) * 185);
                    const noseX = Math.max(camX + 24, earsX - (noseProtrusionCm / 200) * 185 * 2.2);
                    return (
                      <>
                        <line x1={15} y1={cy} x2={290} y2={cy} stroke="#cbd5e1" strokeDasharray="4 4" />
                        {/* Rays to face cheeks/ears */}
                        <line x1={camX} y1={cy} x2={earsX} y2={cy - 68} stroke="#94a3b8" strokeWidth={1.5} />
                        <line x1={camX} y1={cy} x2={earsX} y2={cy + 68} stroke="#94a3b8" strokeWidth={1.5} />
                        <line x1={earsX} y1={cy - 68} x2={earsX} y2={cy + 68} stroke="#475569" strokeWidth={4} />
                        {/* Rays to nose */}
                        <line x1={camX} y1={cy} x2={noseX} y2={cy - 18} stroke="#fb7185" strokeWidth={2} />
                        <line x1={camX} y1={cy} x2={noseX} y2={cy + 18} stroke="#fb7185" strokeWidth={2} />
                        <line x1={noseX} y1={cy - 18} x2={noseX} y2={cy + 18} stroke="#fb7185" strokeWidth={4.5} />
                        {/* Camera center */}
                        <circle cx={camX} cy={cy} r={6} fill="#38bdf8" />
                        <text x={camX - 8} y={cy + 20} fill="#1d4ed8" fontSize={11} fontWeight={700}>C</text>
                        <text x={noseX - 18} y={cy - 26} fill="#be123c" fontSize={10} fontFamily="JetBrains Mono">
                          Z_N={selfieData.Z_nose}cm
                        </text>
                        <text x={earsX - 30} y={cy - 76} fill="#334155" fontSize={10} fontFamily="JetBrains Mono">
                          Z_E={selfieData.Z_ears}cm
                        </text>
                        <text x={16} y={260} fill="#b45309" fontSize={10.5}>
                          Closer camera → larger angle subtended by nose!
                        </text>
                      </>
                    );
                  })()}
                </svg>
              </div>
            </div>

            {/* 2022 Exam Answer Card */}
            <div className="rounded-2xl border border-[#fcd34d] bg-[#fef9e7] p-5 space-y-2.5">
              <div className="text-xs font-bold text-[#b45309] uppercase tracking-wider">
                2022 VAMR Exam Solution (Slide 25) — Proof that Focal Length Cancels Out!
              </div>
              <MathTex
                tex={`\\text{Distortion Factor} = \\frac{x_N / X_N}{x_E / X_E} = \\frac{\\cancel{f} / Z_N}{\\cancel{f} / Z_E} = \\frac{Z_E}{Z_N} = \\frac{Z}{Z - \\Delta Z} = \\frac{${selfieData.Z_ears}}{${selfieData.Z_nose}} = ${selfieData.distortionFactor.toFixed(2)}\\times`}
                display
              />
              <ul className="text-xs text-stone-800 space-y-1.5 list-disc pl-4">
                <li>
                  <strong>Why does the nose look bigger?</strong> Because <MathTex tex="Z_N = Z - \Delta Z < Z_E" />,
                  and perspective projection scales inversely with depth (<MathTex tex="1/Z" />). At selfie distance (
                  <MathTex tex="Z \approx 25\text{–}30\text{ cm}" />), <MathTex tex="\Delta Z \approx 10\text{ cm}" />{' '}
                  is a huge fraction of <MathTex tex="Z" />!
                </li>
                <li>
                  <strong>Can acting on focal length <MathTex tex="f" /> reduce this distortion?</strong>{' '}
                  <strong className="text-[#be123c]">NO!</strong> Notice <MathTex tex="f" /> cancels out completely in
                  the ratio! Changing <MathTex tex="f" /> scales both nose and face identically. The <em>only</em> way to
                  reduce distortion is to <strong>increase camera distance <MathTex tex="Z" /></strong> (and optionally
                  increase <MathTex tex="f" /> to keep the face filling the frame — which creates the{' '}
                  <strong>Dolly Zoom</strong> effect from <em>Jaws</em>, Slide 76!).
                </li>
              </ul>
            </div>
          </div>

          <div className="xl:col-span-5 space-y-4">
            <div className="rounded-2xl border border-[#e4dccb] paper-card p-4 space-y-4">
              <h3 className="text-sm font-bold text-stone-900">Selfie &amp; Dolly Zoom Controls</h3>
              <SliderControl
                label={<>Camera Distance to Face <MathTex tex="Z" /></>}
                value={faceDistCm}
                min={18}
                max={200}
                step={2}
                unit=" cm"
                accent="amber"
                onChange={setFaceDistCm}
                quickButtons={[
                  { label: 'Close Selfie (25cm)', value: 25 },
                  { label: 'Arm Length (60cm)', value: 60 },
                  { label: 'Portrait (180cm)', value: 180 },
                ]}
              />
              <SliderControl
                label={<>Nose Protrusion <MathTex tex="\Delta Z" /></>}
                value={noseProtrusionCm}
                min={3}
                max={14}
                step={1}
                unit=" cm"
                accent="rose"
                onChange={setNoseProtrusionCm}
              />
              <div className="rounded-xl bg-[#eff6ff] border border-[#93c5fd] p-3 space-y-2">
                <label className="flex items-center gap-2 text-xs font-bold text-[#1d4ed8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dollyLock}
                    onChange={(e) => setDollyLock(e.target.checked)}
                    className="accent-sky-400"
                  />
                  <Sparkles className="w-3.5 h-3.5 text-[#b45309]" />
                  Enable Dolly Zoom Mode (Scale f ∝ Z to lock face width!)
                </label>
                <p className="text-[11px] text-stone-700">
                  Turn this on, then slide <MathTex tex="Z" /> from 25 cm to 200 cm: watch the face stay the exact same
                  size while the nose shrinks to normal and the background looms dramatically closer!
                </p>
              </div>
              {!dollyLock && (
                <SliderControl
                  label={<>Focal Length <MathTex tex="f" /> (notice Distortion Factor stays constant!)</>}
                  value={focalMm}
                  min={14}
                  max={100}
                  step={1}
                  unit=" mm"
                  accent="sky"
                  onChange={setFocalMm}
                />
              )}
              {dollyLock && (
                <div className="text-xs font-mono text-[#1d4ed8] bg-[#f8f4ea] border border-[#e4dccb] rounded-lg p-2.5">
                  Auto-adjusted f = {selfieData.effectiveFocal.toFixed(1)} mm (keeps f/Z constant!)
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: AMES ROOM & PROJECTIVE INVARIANTS */}
      {subTab === 'ames' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
            <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
              <Maximize2 className="w-4 h-4 text-[#7e22ce]" />
              Ames Room Simulator (Slides 27–29)
            </h3>
            <p className="text-xs text-stone-700">
              Two people of the <strong>exact same true height</strong> (<MathTex tex="H = 1.75\text{ m}" />) stand in
              a trapezoidal room viewed from a single peephole. Because the back wall is slanted and tiled with
              distorted checkers, our brain (and even learned models like Depth Anything 3!) assumes a rectangular room
              and perceives Person B as a giant!
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SliderControl
                label="Person A Depth (Far Corner)"
                value={personADepth}
                min={2.5}
                max={8.0}
                step={0.5}
                decimals={1}
                unit=" m"
                accent="rose"
                onChange={setPersonADepth}
              />
              <SliderControl
                label="Person B Depth (Near Corner)"
                value={personBDepth}
                min={2.5}
                max={8.0}
                step={0.5}
                decimals={1}
                unit=" m"
                accent="emerald"
                onChange={setPersonBDepth}
              />
            </div>

            <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-4">
              <svg viewBox="0 0 520 200" className="w-full h-auto">
                {/* Floor & Apparent Rectangular Room */}
                <rect x={20} y={15} width={480} height={170} fill="#f8f4ea" stroke="#cbd5e1" strokeWidth={2} />
                <line x1={20} y1={165} x2={500} y2={165} stroke="#475569" strokeWidth={2} />

                {/* Person A */}
                {(() => {
                  const hA = Math.min(135, (420 / personADepth));
                  const hB = Math.min(135, (420 / personBDepth));
                  return (
                    <>
                      <g>
                        <rect x={125} y={165 - hA} width={hA * 0.28} height={hA * 0.72} rx={6} fill="#fb7185" />
                        <circle cx={125 + hA * 0.14} cy={165 - hA * 0.85} r={hA * 0.14} fill="#be123c" />
                        <text x={92} y={182} fill="#be123c" fontSize={11} fontFamily="JetBrains Mono">
                          Person A (Z={personADepth.toFixed(1)}m)
                        </text>
                      </g>
                      <g>
                        <rect x={345} y={165 - hB} width={hB * 0.28} height={hB * 0.72} rx={6} fill="#34d399" />
                        <circle cx={345 + hB * 0.14} cy={165 - hB * 0.85} r={hB * 0.14} fill="#15803d" />
                        <text x={315} y={182} fill="#15803d" fontSize={11} fontFamily="JetBrains Mono">
                          Person B (Z={personBDepth.toFixed(1)}m)
                        </text>
                      </g>
                    </>
                  );
                })()}
              </svg>
              <div className="text-center text-xs font-mono text-[#b45309] mt-2">
                Apparent Height Ratio (B / A) = Z_A / Z_B = {personADepth.toFixed(1)} / {personBDepth.toFixed(1)} ={' '}
                {(personADepth / personBDepth).toFixed(2)}×
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
            <h3 className="text-base font-bold text-stone-900">What Is Preserved vs Lost? (Slide 30)</h3>
            <div className="space-y-3 text-xs">
              <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-3.5">
                <div className="font-bold text-[#15803d] mb-1">✓ Preserved by Perspective Projection</div>
                <ul className="list-disc pl-4 space-y-1 text-stone-800">
                  <li><strong>Straight lines</strong> remain straight lines (in an ideal distortion-free pinhole camera).</li>
                  <li><strong>Incidence / collinearity</strong> (points on a line stay on the projected line).</li>
                  <li><strong>Cross-ratio</strong> of 4 collinear points.</li>
                </ul>
              </div>
              <div className="rounded-xl bg-[#fff1f2] border border-[#fda4af] p-3.5">
                <div className="font-bold text-[#be123c] mb-1">✗ Lost by Perspective Projection</div>
                <ul className="list-disc pl-4 space-y-1 text-stone-800">
                  <li><strong>Absolute depth / distance</strong> (a camera is a <em>bearing / angle sensor</em>, Slide 50!).</li>
                  <li><strong>Lengths &amp; ratios of lengths</strong> (foreshortening: size <MathTex tex="\propto 1/Z" />).</li>
                  <li><strong>Angles &amp; perpendicularity</strong> (90° corners look acute/obtuse).</li>
                  <li><strong>Parallelism</strong> (parallel 3D lines converge at a vanishing point).</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
