import { useEffect, useMemo, useState } from 'react';
import { Focus, Sparkles, CheckCircle2, AlertTriangle, Triangle, Play, Pause } from 'lucide-react';
import { MathTex } from '../components/MathTex';
import { SliderControl } from '../components/SliderControl';

export function OpticsLab() {
  // All distances in mm for intuitive optical bench feel
  const [f, setF] = useState(50);             // focal length (mm)
  const [Z, setZ] = useState(180);            // object distance (mm)
  const [A, setA] = useState(45);             // object height (mm)
  const [L, setL] = useState(32);             // aperture diameter (mm)
  const [eSensor, setESensor] = useState(69); // sensor plane distance from lens (mm)
  const [pixelPitchMm, setPixelPitchMm] = useState(0.5); // blur threshold (mm, scaled for demo)
  const [showTriangles, setShowTriangles] = useState<'none' | 'central' | 'focal' | 'both'>('both');
  const [pinholeMode, setPinholeMode] = useState(false);
  const [sweepingFocus, setSweepingFocus] = useState(false);

  const optics = useMemo(() => {
    const safeZ = Math.max(f + 8, Z);
    const eSharp = (f * safeZ) / (safeZ - f); // 1/f = 1/Z + 1/e => e = fZ/(Z-f)
    const B = (A * eSharp) / safeZ;           // sharp image height
    const actualSensor = pinholeMode ? f : eSensor;
    const delta = Math.abs(actualSensor - eSharp);
    const effectiveL = pinholeMode ? 1.5 : L;
    const R = (effectiveL * delta) / (2 * eSharp); // Blur circle radius: R = L*delta/(2e)
    const isSharp = 2 * R <= pixelPitchMm;

    // Pinhole approximation ratio
    const pinholeErrorPct = (Math.abs(eSharp - f) / f) * 100;
    const xPinhole = (-f * A) / safeZ;

    // Depth of Field bounds for given sensor plane eSensor and max blur diameter 2R = pixelPitchMm
    const c = pixelPitchMm;
    const eMin = (effectiveL * actualSensor) / (effectiveL + c);
    const eMax = effectiveL > c ? (effectiveL * actualSensor) / (effectiveL - c) : Infinity;
    const zNear = eMax > f && isFinite(eMax) ? (f * eMax) / (eMax - f) : f + 1;
    const zFar = eMin > f ? (f * eMin) / (eMin - f) : Infinity;

    // Separate labeled quantities: straight-line range, chosen focus distance Z_focus, and a 2nd object at Z2!
    const straightRange = Math.hypot(safeZ, A);
    const zFocus = actualSensor > f + 0.2 ? (f * actualSensor) / (actualSensor - f) : Infinity;
    const zObj2 = Math.min(360, Math.round(safeZ + 28));
    const eSharp2 = (f * zObj2) / (zObj2 - f);
    const R2 = (effectiveL * Math.abs(actualSensor - eSharp2)) / (2 * eSharp2);
    const isObj2Sharp = 2 * R2 <= pixelPitchMm;

    return {
      safeZ,
      eSharp,
      B,
      actualSensor,
      delta,
      effectiveL,
      R,
      isSharp,
      pinholeErrorPct,
      xPinhole,
      zNear,
      zFar,
      straightRange,
      zFocus,
      zObj2,
      R2,
      isObj2Sharp,
    };
  }, [f, Z, A, L, eSensor, pixelPitchMm, pinholeMode]);

  useEffect(() => {
    if (!sweepingFocus) return;
    let raf = 0;
    const start = performance.now();
    const eCenter = optics.eSharp;
    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      const offset = 26 * Math.sin(elapsed * 1.35);
      const next = Math.max(35, Math.min(180, +(eCenter + offset).toFixed(1)));
      setESensor(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sweepingFocus, optics.eSharp]);

  // SVG Coordinate Mapping (Optical center at x=360, optical axis at y=170)
  const W = 740;
  const H = 340;
  const lensX = 370;
  const axisY = 175;
  const scaleX = 1.15; // px per mm horizontally (clamped visually)
  const scaleY = 1.65; // px per mm vertically

  const objX = Math.max(45, lensX - Math.min(optics.safeZ * scaleX, 315));
  const objY = axisY - A * scaleY;
  const focalRightX = lensX + f * scaleX;
  const sharpX = Math.min(W - 35, lensX + optics.eSharp * scaleX);
  const sharpY = axisY + optics.B * scaleY;
  const sensorX = Math.min(W - 25, lensX + optics.actualSensor * scaleX);

  const halfAperturePx = Math.min(95, (optics.effectiveL * 0.5) * scaleY);

  // Marginal rays from object top through top & bottom of aperture to sharp focus point, extended to sensor plane
  const rayAtSensorY = (lensHitY: number) => {
    const dx = sharpX - lensX;
    if (Math.abs(dx) < 1e-3) return sharpY;
    const t = (sensorX - lensX) / dx;
    return lensHitY + t * (sharpY - lensHitY);
  };

  const topSensorY = rayAtSensorY(axisY - halfAperturePx);
  const botSensorY = rayAtSensorY(axisY + halfAperturePx);
  const centerSensorY = rayAtSensorY(axisY);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-[#86efac] paper-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-[#86efac] text-[#15803d] text-xs font-semibold">
              <Focus className="w-3.5 h-3.5" />
              Physical Optics &amp; Image Formation (Slides 5–23, 33–34)
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              Thin Lens Equation, Blur Circle &amp; Pinhole Approximation
            </h2>
            <p className="text-sm text-stone-700 leading-relaxed">
              Explore how a converging lens focuses light onto the plane of sharp focus, why out-of-focus points form
              a <strong>blur circle</strong> of radius <MathTex tex="R = \frac{L\delta}{2e}" />, and why{' '}
              <MathTex tex="Z \gg f" /> simplifies the lens to the <strong>pinhole perspective model</strong>.
            </p>
          </div>
          <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] px-4 py-3 text-center space-y-1">
            <MathTex tex="\frac{1}{f} = \frac{1}{Z} + \frac{1}{e}" display />
            <MathTex tex="R = \frac{L\delta}{2e}, \quad x = -f\frac{X}{Z}" />
          </div>
        </div>

        {/* Quick Presets */}
        <div className="mt-4 pt-4 border-t border-[#e4dccb] flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              if (!sweepingFocus) {
                setPinholeMode(false);
                setSweepingFocus(true);
              } else {
                setSweepingFocus(false);
              }
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
              sweepingFocus
                ? 'bg-[#b45309] text-white'
                : 'bg-[#15803d] hover:bg-[#166534] text-white'
            }`}
          >
            {sweepingFocus ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
            {sweepingFocus ? 'Pause Focus Sweep' : 'Animate Focus Sweep'}
          </button>
          <button
            type="button"
            onClick={() => {
              setSweepingFocus(false);
              setPinholeMode(false);
              setF(50);
              setZ(180);
              setL(34);
              setESensor(Math.round((50 * 180) / (180 - 50)));
            }}
            className="px-3 py-1.5 rounded-lg bg-[#fffefb] hover:bg-emerald-500/15 border border-[#d6ccb6] hover:border-emerald-400/50 text-xs font-semibold text-stone-900 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 inline mr-1 text-[#15803d]" />
            Snap Sensor to Sharp Focus (δ = 0)
          </button>
          <button
            type="button"
            onClick={() => {
              setSweepingFocus(false);
              setPinholeMode(false);
              setF(50);
              setZ(150);
              setL(54);
              setESensor(98);
            }}
            className="px-3 py-1.5 rounded-lg bg-[#fffefb] hover:bg-amber-500/15 border border-[#d6ccb6] hover:border-amber-400/50 text-xs font-semibold text-stone-900 cursor-pointer"
          >
            Large Aperture Blur Circle (Shallow DoF)
          </button>
          <button
            type="button"
            onClick={() => {
              setSweepingFocus(false);
              setPinholeMode(true);
              setF(50);
              setZ(260);
              setESensor(50);
            }}
            className="px-3 py-1.5 rounded-lg bg-[#fffefb] hover:bg-sky-500/15 border border-[#d6ccb6] hover:border-sky-400/50 text-xs font-semibold text-stone-900 cursor-pointer"
          >
            Pinhole Approximation (Z ≫ f ⇒ e ≈ f)
          </button>
        </div>
      </div>

      {/* Main Grid: SVG Optical Bench + Sliders */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Optical Bench Diagram */}
        <div className="xl:col-span-8 rounded-2xl border border-[#e4dccb] paper-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#e4dccb] bg-[#f8f4ea]">
            <span className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
              <Triangle className="w-4 h-4 text-[#15803d]" />
              Interactive Optical Bench (Live Ray Tracing)
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-stone-500 mr-1">Similar Triangles:</span>
              {(['both', 'central', 'focal', 'none'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setShowTriangles(m)}
                  className={`px-2 py-0.5 rounded text-[11px] capitalize cursor-pointer ${
                    showTriangles === m
                      ? 'bg-emerald-500/20 text-[#15803d] border border-[#86efac]'
                      : 'bg-[#f2ece0] text-stone-500 hover:text-stone-800'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 bg-[#f8f4ea]">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded-xl bg-[#fdfbf5] border border-[#e4dccb]">
              {/* Optical Axis */}
              <line x1={18} y1={axisY} x2={W - 18} y2={axisY} stroke="#475569" strokeWidth={1.3} strokeDasharray="6 4" />
              <text x={24} y={axisY - 8} fill="#64748b" fontSize={11} fontFamily="Inter">
                Optical Axis
              </text>

              {/* Similar Triangles Highlights (Slides 15–16) */}
              {(showTriangles === 'central' || showTriangles === 'both') && (
                <g opacity={0.22}>
                  <polygon points={`${objX},${axisY} ${objX},${objY} ${lensX},${axisY}`} fill="#fb923c" />
                  <polygon points={`${lensX},${axisY} ${sharpX},${axisY} ${sharpX},${sharpY}`} fill="#fb923c" />
                </g>
              )}
              {(showTriangles === 'focal' || showTriangles === 'both') && (
                <g opacity={0.22}>
                  <polygon points={`${lensX},${axisY} ${lensX},${objY} ${focalRightX},${axisY}`} fill="#e879f9" />
                  <polygon points={`${focalRightX},${axisY} ${sharpX},${axisY} ${sharpX},${sharpY}`} fill="#e879f9" />
                </g>
              )}

              {/* Light Cone (Aperture to Sharp Focus to Sensor Plane) */}
              {!pinholeMode && (
                <g>
                  <polygon
                    points={`${objX},${objY} ${lensX},${axisY - halfAperturePx} ${sharpX},${sharpY} ${lensX},${axisY + halfAperturePx}`}
                    fill="rgba(56, 189, 248, 0.10)"
                  />
                  {/* Cone from sharp focus to sensor (blur cone) */}
                  <polygon
                    points={`${sharpX},${sharpY} ${sensorX},${topSensorY} ${sensorX},${botSensorY}`}
                    fill="rgba(245, 158, 11, 0.25)"
                  />
                  {/* Marginal rays */}
                  <line x1={objX} y1={objY} x2={lensX} y2={axisY - halfAperturePx} stroke="#1d4ed8" strokeWidth={1.3} opacity={0.75} />
                  <line x1={lensX} y1={axisY - halfAperturePx} x2={sensorX} y2={topSensorY} stroke="#1d4ed8" strokeWidth={1.3} opacity={0.75} />
                  <line x1={objX} y1={objY} x2={lensX} y2={axisY + halfAperturePx} stroke="#1d4ed8" strokeWidth={1.3} opacity={0.75} />
                  <line x1={lensX} y1={axisY + halfAperturePx} x2={sensorX} y2={botSensorY} stroke="#1d4ed8" strokeWidth={1.3} opacity={0.75} />
                </g>
              )}

              {/* Principal Ray 1: Parallel to Optical Axis -> through Focal Point */}
              {!pinholeMode && (
                <g>
                  <line x1={objX} y1={objY} x2={lensX} y2={objY} stroke="#f472b6" strokeWidth={2} strokeDasharray="5 3" />
                  <line x1={lensX} y1={objY} x2={sharpX} y2={sharpY} stroke="#f472b6" strokeWidth={2} strokeDasharray="5 3" />
                </g>
              )}

              {/* Principal Ray 2: Through Optical Center (undeviated!) */}
              <line x1={objX} y1={objY} x2={sensorX} y2={centerSensorY} stroke="#fb923c" strokeWidth={2.2} />

              {/* Lens / Pinhole Barrier */}
              <line x1={lensX} y1={28} x2={lensX} y2={H - 28} stroke="#cbd5e1" strokeWidth={1.2} strokeDasharray="4 4" />
              {pinholeMode ? (
                <g>
                  <line x1={lensX} y1={40} x2={lensX} y2={axisY - 5} stroke="#cbd5e1" strokeWidth={5} strokeLinecap="round" />
                  <line x1={lensX} y1={axisY + 5} x2={lensX} y2={H - 40} stroke="#cbd5e1" strokeWidth={5} strokeLinecap="round" />
                  <circle cx={lensX} cy={axisY} r={4} fill="#38bdf8" />
                </g>
              ) : (
                <g>
                  {/* Aperture stops */}
                  <line x1={lensX} y1={40} x2={lensX} y2={axisY - halfAperturePx} stroke="#94a3b8" strokeWidth={4} />
                  <line x1={lensX} y1={axisY + halfAperturePx} x2={lensX} y2={H - 40} stroke="#94a3b8" strokeWidth={4} />
                  {/* Thin Lens ellipse */}
                  <ellipse
                    cx={lensX}
                    cy={axisY}
                    rx={9}
                    ry={Math.max(12, halfAperturePx)}
                    fill="rgba(56, 189, 248, 0.25)"
                    stroke="#1d4ed8"
                    strokeWidth={2}
                  />
                  <circle cx={lensX} cy={axisY} r={3.5} fill="#1c1917" />
                </g>
              )}
              <text x={lensX - 18} y={24} fill="#1d4ed8" fontSize={12} fontWeight={700}>
                {pinholeMode ? 'Pinhole' : 'Lens (L)'}
              </text>

              {/* Focal Point */}
              <circle cx={focalRightX} cy={axisY} r={4.5} fill="#be185d" stroke="#fffefb" strokeWidth={1.5} />
              <text x={focalRightX - 10} y={axisY - 12} fill="#be185d" fontSize={11} fontWeight={700}>
                F (f)
              </text>

              {/* Plane of Sharp Focus */}
              <line x1={sharpX} y1={42} x2={sharpX} y2={H - 42} stroke="#ef4444" strokeWidth={1.6} strokeDasharray="5 4" />
              <text x={sharpX - 38} y={36} fill="#be123c" fontSize={10.5} fontWeight={600}>
                Sharp Focus (e)
              </text>

              {/* Sharp Image Arrow B */}
              <line x1={sharpX} y1={axisY} x2={sharpX} y2={sharpY} stroke="#7e22ce" strokeWidth={3} />
              <circle cx={sharpX} cy={sharpY} r={4} fill="#c084fc" />
              <text x={sharpX + 7} y={(axisY + sharpY) / 2} fill="#7e22ce" fontSize={12} fontWeight={700}>
                B
              </text>

              {/* Image Sensor Plane */}
              <line x1={sensorX} y1={45} x2={sensorX} y2={H - 45} stroke="#1c1917" strokeWidth={3} />
              <text x={Math.min(W - 76, sensorX - 24)} y={H - 28} fill="#1c1917" fontSize={11} fontWeight={700}>
                Image Plane
              </text>

              {/* Blur Circle on Sensor */}
              {!pinholeMode && Math.abs(topSensorY - botSensorY) > 1.5 && (
                <g>
                  <line
                    x1={sensorX}
                    y1={topSensorY}
                    x2={sensorX}
                    y2={botSensorY}
                    stroke="#f59e0b"
                    strokeWidth={6}
                    strokeLinecap="round"
                  />
                  <text
                    x={Math.min(W - 88, sensorX + 8)}
                    y={(topSensorY + botSensorY) / 2 + 4}
                    fill="#b45309"
                    fontSize={11}
                    fontWeight={700}
                  >
                    2R = {(2 * optics.R).toFixed(2)}
                  </text>
                </g>
              )}

              {/* Object Arrow A */}
              <line x1={objX} y1={axisY} x2={objX} y2={objY} stroke="#15803d" strokeWidth={3.5} />
              <circle cx={objX} cy={objY} r={4.5} fill="#15803d" stroke="#ffffff" strokeWidth={1.5} />
              {/* Straight-line range diagonal from optical center to object tip */}
              <line x1={lensX} y1={axisY} x2={objX} y2={objY} stroke="#1d4ed8" strokeWidth={1.2} strokeDasharray="3 3" opacity={0.55} />
              <text x={objX - 18} y={(axisY + objY) / 2} fill="#15803d" fontSize={13} fontWeight={700}>
                A₁
              </text>
              <text x={objX - 24} y={axisY + 18} fill="#15803d" fontSize={10.5} fontWeight={700}>
                Obj 1 (Z={optics.safeZ.toFixed(0)})
              </text>

              {/* Second Object A2 at a different distance Z2 (shows 2 objects both sharp inside DoF!) */}
              {(() => {
                const obj2X = Math.max(28, lensX - Math.min(optics.zObj2 * scaleX, 336));
                const obj2Y = axisY - A * 0.78 * scaleY;
                return (
                  <g opacity={0.9}>
                    <line x1={obj2X} y1={axisY} x2={obj2X} y2={obj2Y} stroke={optics.isObj2Sharp ? '#0f766e' : '#be123c'} strokeWidth={2.5} strokeDasharray="4 2" />
                    <circle cx={obj2X} cy={obj2Y} r={4} fill={optics.isObj2Sharp ? '#0f766e' : '#be123c'} stroke="#fff" strokeWidth={1.2} />
                    <text x={obj2X - 18} y={obj2Y - 6} fill={optics.isObj2Sharp ? '#0f766e' : '#be123c'} fontSize={10} fontWeight={700}>
                      Obj 2 {optics.isObj2Sharp ? '(Sharp ✓)' : '(Blur)'}
                    </text>
                  </g>
                );
              })()}

              {/* Distance annotations Z, f, e, delta */}
              <g fontSize={11} fontFamily="JetBrains Mono" fill="#94a3b8">
                <line x1={objX} y1={H - 18} x2={lensX} y2={H - 18} stroke="#64748b" strokeWidth={1.2} />
                <text x={(objX + lensX) / 2 - 22} y={H - 22} fill="#334155">
                  Z = {optics.safeZ.toFixed(0)}
                </text>

                <line x1={lensX} y1={H - 18} x2={sharpX} y2={H - 18} stroke="#ef4444" strokeWidth={1.2} />
                <text x={(lensX + sharpX) / 2 - 22} y={H - 22} fill="#be123c">
                  e = {optics.eSharp.toFixed(1)}
                </text>

                {Math.abs(sensorX - sharpX) > 10 && (
                  <>
                    <line x1={sharpX} y1={H - 8} x2={sensorX} y2={H - 8} stroke="#f59e0b" strokeWidth={1.5} />
                    <text x={(sharpX + sensorX) / 2 - 14} y={H - 11} fill="#b45309" fontSize={10}>
                      δ={optics.delta.toFixed(1)}
                    </text>
                  </>
                )}
              </g>
            </svg>
          </div>

          {/* Live Readout Strip — Axial Depth, Straight-Line Range, Chosen Focus Distance & Blur Circle */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 px-4 pb-4">
            <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-2.5">
              <div className="text-[10px] font-semibold text-stone-500">Axial Depth Z_C</div>
              <div className="text-base font-mono font-bold text-[#1d4ed8]">{optics.safeZ.toFixed(0)} mm</div>
              <div className="text-[10px] text-stone-500">Range: {optics.straightRange.toFixed(1)} mm</div>
            </div>
            <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-2.5">
              <div className="text-[10px] font-semibold text-stone-500">Chosen Focus Dist.</div>
              <div className="text-base font-mono font-bold text-[#b45309]">
                {isFinite(optics.zFocus) ? `${optics.zFocus.toFixed(0)} mm` : '∞'}
              </div>
              <div className="text-[10px] text-stone-500">from e_sensor={optics.actualSensor.toFixed(0)}</div>
            </div>
            <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-2.5">
              <div className="text-[10px] font-semibold text-stone-500">Blur Circle (2R)</div>
              <div className="text-base font-mono font-bold text-[#7e22ce]">{(2 * optics.R).toFixed(2)} mm</div>
              <div className="text-[10px] text-stone-500">δ = {optics.delta.toFixed(1)} mm</div>
            </div>
            <div
              className={`rounded-xl border p-2.5 ${
                optics.isSharp ? 'bg-[#eef8f0] border-[#86efac]' : 'bg-[#fff1f2] border-[#fda4af]'
              }`}
            >
              <div className="text-[10px] text-stone-700 font-semibold">Obj 1 (Z={optics.safeZ.toFixed(0)})</div>
              <div className={`text-xs font-bold flex items-center gap-1 mt-0.5 ${optics.isSharp ? 'text-[#15803d]' : 'text-[#be123c]'}`}>
                {optics.isSharp ? <><CheckCircle2 className="w-3.5 h-3.5" /> SHARP</> : <><AlertTriangle className="w-3.5 h-3.5" /> BLUR</>}
              </div>
              <div className="text-[9.5px] text-stone-500">DoF [{optics.zNear.toFixed(0)}, {isFinite(optics.zFar) ? optics.zFar.toFixed(0) : '∞'}]</div>
            </div>
            <div
              className={`rounded-xl border p-2.5 ${
                optics.isObj2Sharp ? 'bg-[#eef8f0] border-[#86efac]' : 'bg-[#fff1f2] border-[#fda4af]'
              }`}
            >
              <div className="text-[10px] text-stone-700 font-semibold">Obj 2 (Z={optics.zObj2})</div>
              <div className={`text-xs font-bold flex items-center gap-1 mt-0.5 ${optics.isObj2Sharp ? 'text-[#15803d]' : 'text-[#be123c]'}`}>
                {optics.isObj2Sharp ? <><CheckCircle2 className="w-3.5 h-3.5" /> ALSO SHARP!</> : <><AlertTriangle className="w-3.5 h-3.5" /> BLUR</>}
              </div>
              <div className="text-[9.5px] text-stone-500">2R₂={(2 * optics.R2).toFixed(2)} mm</div>
            </div>
          </div>

          <div className="mx-4 mb-4 rounded-xl bg-[#eff6ff] border border-[#bfdbfe] px-3.5 py-2.5 text-xs text-stone-700 leading-relaxed">
            <strong className="text-[#1d4ed8]">Changing Focus vs. Changing Focal Length:</strong> Moving{' '}
            <MathTex tex="e_{\text{sensor}}" /> changes the <strong>chosen focus distance</strong> (which depth has{' '}
            <MathTex tex="\delta=0" />) while keeping <MathTex tex="f" /> fixed. Changing <strong>focal length</strong>{' '}
            <MathTex tex="f" /> changes lens optical power (magnification &amp; FOV) <em>and</em> shifts the sharp focus plane.
            Shrinking aperture <MathTex tex="L" /> widens Depth of Field so both Obj 1 &amp; Obj 2 look sharp together!
          </div>
        </div>

        {/* Sliders Panel */}
        <div className="xl:col-span-4 space-y-4">
          <div className="rounded-2xl border border-[#e4dccb] paper-card p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-stone-900">Optical Parameters</h3>
              <label className="inline-flex items-center gap-2 text-xs text-[#1d4ed8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pinholeMode}
                  onChange={(e) => {
                    setSweepingFocus(false);
                    setPinholeMode(e.target.checked);
                  }}
                  className="accent-sky-400 rounded"
                />
                Pinhole Mode
              </label>
            </div>

            <SliderControl
              label={<>Focal Length <MathTex tex="f" /></>}
              value={f}
              min={25}
              max={90}
              step={1}
              unit=" mm"
              accent="violet"
              onChange={(v) => setF(v)}
            />
            <SliderControl
              label={<>Object Distance <MathTex tex="Z" /></>}
              value={Z}
              min={f + 15}
              max={400}
              step={5}
              unit=" mm"
              accent="emerald"
              onChange={(v) => setZ(v)}
            />
            <SliderControl
              label={<>Object Height <MathTex tex="A" /></>}
              value={A}
              min={15}
              max={75}
              step={1}
              unit=" mm"
              accent="emerald"
              onChange={(v) => setA(v)}
            />
            {!pinholeMode && (
              <>
                <SliderControl
                  label={<>Aperture Diameter <MathTex tex="L" /></>}
                  value={L}
                  min={4}
                  max={80}
                  step={2}
                  unit=" mm"
                  accent="sky"
                  onChange={(v) => setL(v)}
                />
                <SliderControl
                  label={<>Image Plane Position <MathTex tex="e_{\text{sensor}}" /></>}
                  value={eSensor}
                  min={35}
                  max={180}
                  step={1}
                  unit=" mm"
                  accent="amber"
                  onChange={(v) => {
                    setSweepingFocus(false);
                    setESensor(v);
                  }}
                />
              </>
            )}
            <SliderControl
              label="Pixel Size Threshold"
              value={pixelPitchMm}
              min={0.1}
              max={4}
              step={0.1}
              decimals={1}
              unit=" mm"
              accent="rose"
              onChange={(v) => setPixelPitchMm(v)}
            />
          </div>

          {/* Exam Concept Card */}
          <div className="rounded-2xl border border-[#e4dccb] paper-card p-4 space-y-2.5 text-xs text-stone-700">
            <h4 className="font-bold text-stone-900 text-sm">Key Exam Takeaways (Slides 10, 19, 34)</h4>
            <ul className="space-y-1.5 list-disc pl-4">
              <li>
                <strong>Why not shrink the aperture to zero?</strong> Less light enters (requires longer exposure) and
                too-small apertures introduce <strong>diffraction</strong> blur!
              </li>
              <li>
                <strong>Ideal pinhole Depth of Field:</strong> <strong>Infinite!</strong> Because <MathTex tex="L \to 0 \implies R = \frac{L\delta}{2e} \to 0" /> for all depths <MathTex tex="Z" />.
              </li>
              <li>
                <strong>Smaller aperture (larger f-number, e.g. f/32):</strong> Smaller <MathTex tex="L" /> → smaller
                blur circle <MathTex tex="R" /> → <strong>larger Depth of Field</strong>.
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Step-by-Step Derivations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#e4dccb] paper-card p-4 space-y-2">
          <div className="text-xs font-bold text-[#c2410c] uppercase">1. Thin Lens Derivation (Slides 15–16)</div>
          <p className="text-xs text-stone-500">From the orange central triangles and pink focal triangles:</p>
          <MathTex
            tex="\frac{B}{A} = \frac{e}{Z} \quad\text{and}\quad \frac{B}{A} = \frac{e - f}{f} = \frac{e}{f} - 1"
            display
          />
          <MathTex
            tex="\Rightarrow \frac{e}{f} - 1 = \frac{e}{Z} \xrightarrow{\div e} \boxed{\frac{1}{f} = \frac{1}{Z} + \frac{1}{e}}"
            display
          />
          <div className="text-[11px] font-mono text-stone-500">
            Live check: 1/{f} = {(1 / f).toFixed(4)} ≈ 1/{optics.safeZ.toFixed(0)} + 1/{optics.eSharp.toFixed(1)} ={' '}
            {(1 / optics.safeZ + 1 / optics.eSharp).toFixed(4)}
          </div>
        </div>

        <div className="rounded-2xl border border-[#e4dccb] paper-card p-4 space-y-2">
          <div className="text-xs font-bold text-[#b45309] uppercase">2. Blur Circle Proof (Slide 19)</div>
          <p className="text-xs text-stone-500">
            By similar triangles between the aperture cone (base <MathTex tex="L" />, height <MathTex tex="e" />) and
            the defocus cone (base <MathTex tex="2R" />, height <MathTex tex="\delta" />):
          </p>
          <MathTex tex="\frac{2R}{\delta} = \frac{L}{e} \implies \boxed{R = \frac{L\delta}{2e}}" display />
          <div className="text-[11px] font-mono text-stone-500">
            Live: R = ({optics.effectiveL.toFixed(1)} × {optics.delta.toFixed(1)}) / (2 × {optics.eSharp.toFixed(1)}) ={' '}
            {optics.R.toFixed(2)} mm
          </div>
        </div>

        <div className="rounded-2xl border border-[#e4dccb] paper-card p-4 space-y-2">
          <div className="text-xs font-bold text-[#1d4ed8] uppercase">3. Pinhole Approximation (Slides 20–23)</div>
          <p className="text-xs text-stone-500">
            When the object is far compared to focal length (<MathTex tex="Z \gg f" />), <MathTex tex="1/Z \approx 0" />:
          </p>
          <MathTex
            tex="\frac{1}{f} = \underbrace{\frac{1}{Z}}_{\approx 0} + \frac{1}{e} \implies e \approx f \implies \boxed{x = -f\frac{X}{Z}}"
            display
          />
          <div className="text-[11px] font-mono text-stone-500">
            Live pinhole projection: x = -{f} × ({A}/{optics.safeZ.toFixed(0)}) = {optics.xPinhole.toFixed(2)} mm
          </div>
        </div>
      </div>
    </div>
  );
}
