import { useMemo, useState } from 'react';
import { Crosshair, Zap, TrendingUp, CheckCircle2 } from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import { DEG2RAD, RAD2DEG } from '../../utils/math3d';

type PnpTab = 'points' | 'compare' | 'uncertainty';

export function PnpLocalizationLab() {
  const [tab, setTab] = useState<PnpTab>('points');

  // --- Tab 1: 1 / 2 / 3 / 4 Points Explorer ---
  const [numPts, setNumPts] = useState<1 | 2 | 3 | 4>(2);
  const [p2pAngleDeg, setP2pAngleDeg] = useState(50); // position of C along the inscribed circle!
  const [p3pDepthScale, setP3pDepthScale] = useState(1.0);

  // --- Tab 3: Drone Racing Quadratic Uncertainty (Slide 72 & Slide 89!) ---
  const [droneDistM, setDroneDistM] = useState(5.0);     // Z in meters
  const [gateWidthM, setGateWidthM] = useState(1.5);     // Known gate width W in meters
  const [focalPx, setFocalPx] = useState(400);           // Camera focal length alpha in pixels
  const [pixelNoisePx, setPixelNoisePx] = useState(1.0); // Corner detection error Delta w in px

  // P2P Circle geometry (Slide 43): Circle passing through A & B with constant inscribed angle theta!
  const p2pGeom = useMemo(() => {
    const cx = 210;
    const cy = 125;
    const R = 90;
    // Chord AB at bottom of circle: angles +40° and +140° (in SVG y-down)
    const angA = 140 * DEG2RAD;
    const angB = 40 * DEG2RAD;
    const Ax = cx + R * Math.cos(angA);
    const Ay = cy + R * Math.sin(angA);
    const Bx = cx + R * Math.cos(angB);
    const By = cy + R * Math.sin(angB);

    // Camera C moves along the upper major arc (-190° to +10° -> mapped from slider 0..100)
    const angC = (-185 + (p2pAngleDeg / 100) * 190) * DEG2RAD;
    const Cx = cx + R * Math.cos(angC);
    const Cy = cy + R * Math.sin(angC);

    // Compute exact angle ACB via dot product (MUST stay constant = 50° everywhere on the arc!)
    const vAx = Ax - Cx;
    const vAy = Ay - Cy;
    const vBx = Bx - Cx;
    const vBy = By - Cy;
    const dot = vAx * vBx + vAy * vBy;
    const mag = Math.hypot(vAx, vAy) * Math.hypot(vBx, vBy);
    const thetaDeg = Math.acos(Math.max(-1, Math.min(1, dot / mag))) * RAD2DEG;

    return { cx, cy, R, Ax, Ay, Bx, By, Cx, Cy, thetaDeg };
  }, [p2pAngleDeg]);

  // Quadratic Uncertainty computation (Slide 72 proof!)
  const unc = useMemo(() => {
    // Projected width in pixels: w = (alpha * W) / Z  =>  Z = (alpha * W) / w
    // |dZ / dw| = (alpha * W) / w^2 = Z^2 / (alpha * W)
    // Delta Z ≈ (Z^2 / (alpha * W)) * Delta w
    const wPx = (focalPx * gateWidthM) / droneDistM;
    const deltaZ = ((droneDistM * droneDistM) / (focalPx * gateWidthM)) * pixelNoisePx;
    const deltaX = (droneDistM / focalPx) * pixelNoisePx; // lateral uncertainty grows linearly (~ Z)
    return { wPx, deltaZ, deltaX };
  }, [droneDistM, gateWidthM, focalPx, pixelNoisePx]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#7e22ce]">
          <Crosshair className="w-4 h-4" />
          Camera Localization — Perspective-n-Point (PnP) (Slides 40–58, 72)
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
          PnP Pose Estimation: P3P, EPnP vs DLT &amp; Quadratic Uncertainty
        </h2>
        <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
          When the camera is <strong>already calibrated</strong> (<MathTex tex="K" /> is known), how many 3D-2D point
          correspondences do we need to recover its 6-DoF pose <MathTex tex="(R, T)" />?
        </p>
      </div>

      {/* Clean 3-Tab Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { id: 'points', title: '1. P1P / P2P / P3P / P4P', sub: 'How many points are enough?' },
          { id: 'compare', title: '2. EPnP vs DLT vs RANSAC', sub: 'Accuracy, noise & speed' },
          { id: 'uncertainty', title: '3. Quadratic Depth Uncertainty', sub: 'Slide 72 & Slide 89 proof!' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as PnpTab)}
            className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
              tab === t.id
                ? 'bg-violet-500/15 border-violet-400/60 text-stone-900'
                : 'paper-card border-[#e4dccb] text-stone-700 hover:border-[#d6ccb6]'
            }`}
          >
            <div className="text-sm font-bold">{t.title}</div>
            <div className="text-xs text-stone-500 mt-0.5">{t.sub}</div>
          </button>
        ))}
      </div>

      {/* =====================================================================
          TAB 1: 1, 2, 3, 4 POINTS (P1P / P2P / P3P / P4P)
         ===================================================================== */}
      {tab === 'points' && (
        <div className="space-y-5">
          {/* Number of points selector */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { n: 1 as const, badge: 'Infinite', color: 'text-[#be123c]', desc: 'Unbounded 3D poses' },
              { n: 2 as const, badge: 'Infinite (Bounded)', color: 'text-[#b45309]', desc: 'Inscribed-angle circle' },
              { n: 3 as const, badge: 'Up to 4 Solutions', color: 'text-[#1d4ed8]', desc: 'P3P Law of Cosines' },
              { n: 4 as const, badge: 'Unique Solution', color: 'text-[#15803d]', desc: 'Disambiguates P3P!' },
            ].map((item) => (
              <button
                key={item.n}
                type="button"
                onClick={() => setNumPts(item.n)}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                  numPts === item.n
                    ? 'bg-[#f2ece0] border-sky-400/70 text-stone-900'
                    : 'paper-card border-[#e4dccb] text-stone-700 hover:border-[#d6ccb6]'
                }`}
              >
                <div className="text-base font-extrabold">{item.n} Point{item.n > 1 ? 's' : ''}</div>
                <div className={`text-xs font-bold mt-0.5 ${item.color}`}>{item.badge}</div>
                <div className="text-[11px] text-stone-500 mt-0.5">{item.desc}</div>
              </button>
            ))}
          </div>

          {/* Interactive Visualization per Point Count */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
              {numPts === 1 && (
                <>
                  <h3 className="text-base font-bold text-stone-900">1 Point (P1P): Infinite Unbounded Solutions (Slide 42)</h3>
                  <svg viewBox="0 0 420 210" className="w-full h-auto rounded-xl bg-[#fdfbf5] border border-[#e4dccb]">
                    <line x1={50} y1={140} x2={380} y2={65} stroke="#1d4ed8" strokeWidth={2} strokeDasharray="5 4" />
                    <circle cx={50} cy={140} r={6} fill="#38bdf8" />
                    <text x={35} y={160} fill="#1d4ed8" fontSize={12} fontWeight={700}>Camera C</text>
                    {[150, 230, 310, 360].map((x, idx) => {
                      const y = 140 - ((x - 50) / 330) * 75;
                      return (
                        <g key={x}>
                          <circle cx={x} cy={y} r={5.5} fill={idx === 2 ? '#f59e0b' : '#475569'} stroke="#fff" strokeWidth={1.2} />
                          {idx === 2 && (
                            <text x={x - 10} y={y - 12} fill="#b45309" fontSize={11} fontWeight={700}>
                              A (any depth!)
                            </text>
                          )}
                        </g>
                      );
                    })}
                    <text x={18} y={24} fill="#94a3b8" fontSize={12}>
                      1 bearing ray gives only 2 constraints for 6 DoF → depth &amp; rotation completely free!
                    </text>
                  </svg>
                </>
              )}

              {numPts === 2 && (
                <>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-stone-900">2 Points (P2P): Constant Angle on a Circle! (Slide 43)</h3>
                    <span className="font-mono text-xs font-bold text-[#b45309]">
                      ∠ACB = {p2pGeom.thetaDeg.toFixed(1)}° (Constant!)
                    </span>
                  </div>
                  <svg viewBox="0 0 420 250" className="w-full h-auto rounded-xl bg-[#fdfbf5] border border-[#e4dccb]">
                    {/* Inscribed-angle circle */}
                    <circle
                      cx={p2pGeom.cx}
                      cy={p2pGeom.cy}
                      r={p2pGeom.R}
                      fill="none"
                      stroke="#cbd5e1"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                    />
                    {/* Known 3D segment AB */}
                    <line x1={p2pGeom.Ax} y1={p2pGeom.Ay} x2={p2pGeom.Bx} y2={p2pGeom.By} stroke="#f59e0b" strokeWidth={4} />
                    {/* Bearing rays C->A and C->B */}
                    <line x1={p2pGeom.Cx} y1={p2pGeom.Cy} x2={p2pGeom.Ax} y2={p2pGeom.Ay} stroke="#1d4ed8" strokeWidth={2} />
                    <line x1={p2pGeom.Cx} y1={p2pGeom.Cy} x2={p2pGeom.Bx} y2={p2pGeom.By} stroke="#1d4ed8" strokeWidth={2} />

                    <circle cx={p2pGeom.Ax} cy={p2pGeom.Ay} r={6} fill="#f59e0b" />
                    <text x={p2pGeom.Ax - 18} y={p2pGeom.Ay + 16} fill="#b45309" fontSize={12} fontWeight={700}>A</text>
                    <circle cx={p2pGeom.Bx} cy={p2pGeom.By} r={6} fill="#f59e0b" />
                    <text x={p2pGeom.Bx + 8} y={p2pGeom.By + 16} fill="#b45309" fontSize={12} fontWeight={700}>B</text>

                    <circle cx={p2pGeom.Cx} cy={p2pGeom.Cy} r={8} fill="#38bdf8" stroke="#ffffff" strokeWidth={2} />
                    <text x={p2pGeom.Cx + 11} y={p2pGeom.Cy - 6} fill="#1d4ed8" fontSize={12} fontWeight={700}>
                      Camera C (θ={p2pGeom.thetaDeg.toFixed(0)}°)
                    </text>
                  </svg>
                  <SliderControl
                    label="Slide Camera C along the circle (watch angle θ stay identical!)"
                    value={p2pAngleDeg}
                    min={5}
                    max={95}
                    step={1}
                    accent="amber"
                    onChange={setP2pAngleDeg}
                  />
                </>
              )}

              {(numPts === 3 || numPts === 4) && (
                <>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-stone-900">
                      {numPts === 3 ? '3 Points (P3P): Law of Cosines Tetrahedron (Slides 44–46)' : '4 Points (P4P): 4th Point Picks the 1 True Pose!'}
                    </h3>
                  </div>
                  <svg viewBox="0 0 420 230" className="w-full h-auto rounded-xl bg-[#fdfbf5] border border-[#e4dccb]">
                    {(() => {
                      const cx = 46;
                      const cy = 120;
                      const Ax = cx + 255 * p3pDepthScale;
                      const Ay = 65;
                      const Bx = cx + 285 * p3pDepthScale;
                      const By = 185;
                      const Cx3 = cx + 195 * p3pDepthScale;
                      const Cy3 = 38;
                      const Dx = cx + 335 * p3pDepthScale;
                      const Dy = 115;
                      return (
                        <>
                          {/* Rays from camera center */}
                          <line x1={cx} y1={cy} x2={Ax} y2={Ay} stroke="#1d4ed8" strokeWidth={1.8} />
                          <line x1={cx} y1={cy} x2={Bx} y2={By} stroke="#1d4ed8" strokeWidth={1.8} />
                          <line x1={cx} y1={cy} x2={Cx3} y2={Cy3} stroke="#1d4ed8" strokeWidth={1.8} />

                          {/* Known 3D triangle sides s1, s2, s3 */}
                          <polygon points={`${Ax},${Ay} ${Bx},${By} ${Cx3},${Cy3}`} fill="rgba(167,139,250,0.14)" stroke="#7e22ce" strokeWidth={2.5} />

                          {/* 4th disambiguation point D */}
                          {numPts === 4 && (
                            <>
                              <line x1={cx} y1={cy} x2={Dx} y2={Dy} stroke="#15803d" strokeWidth={2.2} strokeDasharray="5 3" />
                              <circle cx={Dx} cy={Dy} r={6.5} fill="#10b981" stroke="#fff" strokeWidth={1.5} />
                              <text x={Dx + 9} y={Dy + 4} fill="#15803d" fontSize={12} fontWeight={700}>D (4th pt!)</text>
                            </>
                          )}

                          <circle cx={cx} cy={cy} r={6} fill="#ffffff" />
                          <text x={cx - 12} y={cy + 20} fill="#292524" fontSize={12} fontWeight={700}>C</text>
                          <circle cx={Ax} cy={Ay} r={5.5} fill="#c084fc" />
                          <text x={Ax + 8} y={Ay + 4} fill="#7e22ce" fontSize={12} fontWeight={700}>A</text>
                          <circle cx={Bx} cy={By} r={5.5} fill="#c084fc" />
                          <text x={Bx + 8} y={By + 4} fill="#7e22ce" fontSize={12} fontWeight={700}>B</text>
                          <circle cx={Cx3} cy={Cy3} r={5.5} fill="#c084fc" />
                          <text x={Cx3 + 8} y={Cy3 - 4} fill="#7e22ce" fontSize={12} fontWeight={700}>C_3D</text>

                          {/* Labels L_A, L_B, L_C and s1, s2, s3 */}
                          <text x={(cx + Ax) / 2} y={(cy + Ay) / 2 - 4} fill="#1d4ed8" fontSize={11} fontFamily="JetBrains Mono">L_A</text>
                          <text x={(cx + Bx) / 2} y={(cy + By) / 2 + 14} fill="#1d4ed8" fontSize={11} fontFamily="JetBrains Mono">L_B</text>
                          <text x={(cx + Cx3) / 2 - 14} y={(cy + Cy3) / 2 - 6} fill="#1d4ed8" fontSize={11} fontFamily="JetBrains Mono">L_C</text>
                          <text x={(Ax + Bx) / 2 + 6} y={(Ay + By) / 2} fill="#7e22ce" fontSize={11} fontFamily="JetBrains Mono">s₁</text>
                          <text x={(Ax + Cx3) / 2} y={(Ay + Cy3) / 2 - 8} fill="#7e22ce" fontSize={11} fontFamily="JetBrains Mono">s₂</text>
                          <text x={(Bx + Cx3) / 2 - 18} y={(By + Cy3) / 2} fill="#7e22ce" fontSize={11} fontFamily="JetBrains Mono">s₃</text>
                        </>
                      );
                    })()}
                  </svg>
                  <SliderControl
                    label="Adjust Camera-to-Triangle Depth Scale"
                    value={p3pDepthScale}
                    min={0.65}
                    max={1.15}
                    step={0.05}
                    decimals={2}
                    accent="violet"
                    onChange={setP3pDepthScale}
                  />
                </>
              )}
            </div>

            {/* Right: P3P Algebraic Equations & Why ≤ 4 Solutions (Slides 44-46) */}
            <div className="lg:col-span-5 rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
              <div className="text-xs font-bold text-[#7e22ce] uppercase">P3P Law of Cosines System (Slides 44–46)</div>
              <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-3.5">
                <MathTex
                  tex="\begin{aligned} s_1^2 &= L_B^2 + L_A^2 - 2 L_B L_A \cos\theta_{AB} \\ s_2^2 &= L_A^2 + L_C^2 - 2 L_A L_C \cos\theta_{AC} \\ s_3^2 &= L_B^2 + L_C^2 - 2 L_B L_C \cos\theta_{BC} \end{aligned}"
                  display
                />
              </div>

              <div className="space-y-2.5 text-xs text-stone-700 leading-relaxed">
                <p>
                  <strong>Why at most 4 positive solutions? (Exam Favorite!)</strong>
                </p>
                <ol className="list-decimal pl-4 space-y-1.5">
                  <li>
                    We have 3 quadratic (degree-2) equations in 3 unknowns (<MathTex tex="L_A, L_B, L_C" />). By
                    Bézout&apos;s theorem, max solutions = <MathTex tex="2 \times 2 \times 2 = 8" />.
                  </li>
                  <li>
                    Every term is either constant or degree 2, so if <MathTex tex="(L_A, L_B, L_C)" /> is a solution,
                    then <MathTex tex="(-L_A, -L_B, -L_C)" /> is also a solution!
                  </li>
                  <li>
                    Only <strong>positive</strong> depths are physically valid → at most{' '}
                    <strong className="text-[#1d4ed8]">8 / 2 = 4 valid solutions</strong>! Substituting{' '}
                    <MathTex tex="x = L_B / L_A" /> reduces it to a <strong>4th-order (quartic) polynomial</strong>:
                  </li>
                </ol>
                <MathTex tex="G_0 + G_1 x + G_2 x^2 + G_3 x^3 + G_4 x^4 = 0" display />
                <p className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-3 text-[#15803d]">
                  <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />
                  <strong>How to disambiguate?</strong> Project a <strong>4th point</strong> using each of the ≤ 4
                  candidate poses <MathTex tex="(R, T)" /> and pick the pose with minimum reprojection error!
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: EPnP vs DLT vs RANSAC COMPARISON (Slides 48, 53-58)
         ===================================================================== */}
      {tab === 'compare' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-[#93c5fd] paper-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-stone-900">DLT (Direct Linear Transform)</h3>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-sky-500/15 text-[#1d4ed8]">Calibrated or Uncalibrated</span>
              </div>
              <ul className="text-xs text-stone-700 space-y-2 list-disc pl-4 leading-relaxed">
                <li><strong>When you MUST use DLT:</strong> Camera is <strong>uncalibrated</strong> (<MathTex tex="K" /> unknown).</li>
                <li><strong>Minimum points:</strong> <strong>6</strong> (non-coplanar) or <strong>4</strong> (coplanar homography).</li>
                <li><strong>Weakness:</strong> Treats 12 entries of <MathTex tex="M" /> as independent (ignores <MathTex tex="R R^T = I" />), so it is noisy and suboptimal for localization.</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-[#86efac] paper-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-stone-900 flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-[#15803d]" /> EPnP (Efficient PnP, Lepetit 2009)
                </h3>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-[#15803d]">Calibrated Only</span>
              </div>
              <ul className="text-xs text-stone-700 space-y-2 list-disc pl-4 leading-relaxed">
                <li><strong>How it works:</strong> Expresses all <MathTex tex="n" /> 3D points as a weighted sum of just <strong>4 virtual control points</strong> → runs in <strong><MathTex tex="O(n)" /> time</strong>!</li>
                <li><strong>Minimum points:</strong> <strong>3 (P3P) + 1</strong> for disambiguation = 4 points.</li>
                <li><strong>Benchmarks (Slides 55–57):</strong> Up to <strong>10× more robust to noise</strong>, <strong>10× more accurate</strong>, and <strong>10× faster</strong> than DLT!</li>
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

            <svg viewBox="0 0 500 220" className="w-full h-auto rounded-xl bg-[#fdfbf5] border border-[#e4dccb]">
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
                    <circle cx={droneX} cy={cy} r={6} fill="#fb7185" stroke="#ffffff" strokeWidth={2} />
                    <text x={droneX - 30} y={cy - ellipRy - 10} fill="#be123c" fontSize={11} fontWeight={700} fontFamily="JetBrains Mono">
                      Drone (Z={droneDistM.toFixed(1)}m)
                    </text>
                    <text x={Math.max(120, droneX - 45)} y={cy + ellipRy + 18} fill="#b45309" fontSize={11} fontFamily="JetBrains Mono">
                      ±ΔZ = ±{unc.deltaZ.toFixed(2)} m
                    </text>

                    <text x={16} y={205} fill="#94a3b8" fontSize={11} fontFamily="JetBrains Mono">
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
              Exam Proof: Why Depth Uncertainty Scales as <MathTex tex="Z^2" />
            </div>
            <p className="text-xs text-stone-700 leading-relaxed">
              A known object (e.g. a racing gate of width <MathTex tex="W" />) at depth <MathTex tex="Z" /> projects
              to pixel width <MathTex tex="w" />:
            </p>
            <MathTex tex="w = \frac{\alpha W}{Z} \iff Z = \frac{\alpha W}{w}" display />
            <p className="text-xs text-stone-700">
              Differentiate <MathTex tex="Z" /> with respect to pixel measurement <MathTex tex="w" />:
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
            <p className="text-xs text-stone-500 leading-relaxed">
              <strong>Key insight:</strong> Doubling the distance (<MathTex tex="Z \to 2Z" />) makes the depth error{' '}
              <strong>4× larger</strong>! Meanwhile, lateral uncertainty grows only linearly (<MathTex tex="\Delta X \approx \frac{Z}{\alpha}\Delta u" />),
              which is why the uncertainty region is an elongated ellipsoid pointing along the optical axis (Slide 72)!
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
