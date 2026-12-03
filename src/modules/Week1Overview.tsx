import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Compass,
  Crosshair,
  Grid3x3,
  Map,
  Play,
  Pause,
  Sun,
  Aperture,
} from 'lucide-react';
import { MathTex } from '../components/MathTex';
import { SliderControl } from '../components/SliderControl';
import { NOTE_COLORS } from '../components/NotebookPrimitives';

interface Week1OverviewProps {
  onJump: (lecture: 'lec2' | 'lec3', moduleId: string) => void;
}

// 35mm full-frame sensor width = 36 mm for familiar photographic focal lengths (18mm..135mm)
const SENSOR_W_MM = 36;
const Z_NEAR_M = 1.5;
const Z_MID_M = 3.5;
const Z_FAR_M = 9.0;

/** Thin-lens blur circle radius in mm on a 36mm sensor for an object at Z_m when focused at Z_focus_m */
function blurPxForDepth(fMm: number, fNumber: number, zFocusM: number, zObjM: number): number {
  const f = fMm / 1000; // meters
  const L = f / fNumber; // aperture diameter in meters
  const eSensor = (f * zFocusM) / Math.max(1e-4, zFocusM - f);
  const eObj = (f * zObjM) / Math.max(1e-4, zObjM - f);
  const delta = Math.abs(eSensor - eObj);
  const R_meters = (L * delta) / (2 * eObj);
  // Convert blur radius (mm on 36mm sensor) to SVG Gaussian blur stdDev (scaled for clear visual intuition)
  const R_mm = R_meters * 1000;
  return Math.min(14, R_mm * 24);
}

export function Week1Overview({ onJump }: Week1OverviewProps) {
  // Interactive Camera Viewfinder State
  const [focalMm, setFocalMm] = useState(50);       // 18 .. 135 mm
  const [fNumber, setFNumber] = useState(2.8);      // f/1.4 .. f/16
  const [focusDistM, setFocusDistM] = useState(Z_MID_M); // 1.5 .. 9.0 m
  const [autoExposure, setAutoExposure] = useState(true);
  const [animMode, setAnimMode] = useState<'none' | 'focal' | 'aperture'>('none');

  useEffect(() => {
    if (animMode === 'none') return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      if (animMode === 'focal') {
        // Smoothly zoom 20mm <-> 120mm
        const f = 70 + 50 * Math.sin(t * 1.15 - Math.PI / 2);
        setFocalMm(Math.round(f));
      } else if (animMode === 'aperture') {
        // Smoothly sweep f/1.4 <-> f/16 on a log-like curve so shallow DoF changes are clearly visible
        const s = 0.5 + 0.5 * Math.sin(t * 1.1 - Math.PI / 2);
        const fn = 1.4 * Math.pow(16 / 1.4, s);
        setFNumber(Number(fn.toFixed(1)));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animMode]);

  const cam = useMemo(() => {
    const fovDeg = 2 * Math.atan(SENSOR_W_MM / (2 * focalMm)) * (180 / Math.PI);
    const apertureDiamMm = focalMm / fNumber;
    // Zoom scale relative to 50mm normal lens
    const zoom = focalMm / 50;
    const blurNear = blurPxForDepth(focalMm, fNumber, focusDistM, Z_NEAR_M);
    const blurMid = blurPxForDepth(focalMm, fNumber, focusDistM, Z_MID_M);
    const blurFar = blurPxForDepth(focalMm, fNumber, focusDistM, Z_FAR_M);

    // Relative light entering lens proportional to (1 / N)^2 (normalized so f/4 = 1.0x)
    const relLight = (4.0 / fNumber) * (4.0 / fNumber);
    // Brightness factor when Auto-Exposure is OFF (clamped cleanly so image stays visible)
    const exposureBrightness = autoExposure
      ? 1.0
      : Math.max(0.36, Math.min(1.38, 0.45 + 0.55 * Math.sqrt(relLight)));

    return {
      fovDeg,
      apertureDiamMm,
      zoom,
      blurNear,
      blurMid,
      blurFar,
      relLight,
      exposureBrightness,
    };
  }, [focalMm, fNumber, focusDistM, autoExposure]);

  // Iris opening radius for the live lens aperture icon (in SVG coords, max 22)
  const irisOpening = Math.max(4, Math.min(22, (2.2 / fNumber) * 16 + 2.5));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#92400e] text-xs font-semibold">
          <Map className="w-3.5 h-3.5" />
          Week 1 Orientation • Camera Intuition &amp; Course Roadmap (Weeks 1–3)
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
          How Cameras See the World: Focal Length, Aperture &amp; Course Roadmap
        </h2>
        <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
          Start with hands-on camera intuition below — see how changing <strong>focal length (<MathTex tex="f" />)</strong>{' '}
          and <strong>aperture (<MathTex tex="L = f / N" />)</strong> transforms the actual photo — then follow the
          Weeks 1–3 study path underneath.
        </p>
      </div>

      {/* =====================================================================
          NEW: LIVE SIMULATED CAMERA VIEWFINDER (FOCAL LENGTH & APERTURE)
         ===================================================================== */}
      <div className="paper-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#e4dccb] bg-[#f8f4ea] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
              <Aperture className="w-4 h-4 text-[#b45309]" />
              Live Camera Viewfinder: How Focal Length &amp; Aperture Change the Image
            </h3>
            <p className="text-xs text-stone-600 mt-0.5">
              Drag <strong>Focal Length</strong> (zoom &amp; FOV) and <strong>Aperture</strong> (blur / depth of field &amp; light) to watch all 3 depth layers react live!
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setAnimMode((m) => (m === 'focal' ? 'none' : 'focal'))}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                animMode === 'focal' ? 'bg-[#b45309] text-white' : 'bg-[#fef3c7] hover:bg-[#fde68a] border border-[#f59e0b] text-[#92400e]'
              }`}
            >
              {animMode === 'focal' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {animMode === 'focal' ? 'Pause Zoom' : 'Animate Focal Length'}
            </button>
            <button
              type="button"
              onClick={() => setAnimMode((m) => (m === 'aperture' ? 'none' : 'aperture'))}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                animMode === 'aperture' ? 'bg-[#1d4ed8] text-white' : 'bg-[#dbeafe] hover:bg-[#bfdbfe] border border-[#93c5fd] text-[#1d4ed8]'
              }`}
            >
              {animMode === 'aperture' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {animMode === 'aperture' ? 'Pause Aperture' : 'Animate Aperture'}
            </button>
          </div>
        </div>

        <div className="p-5 bg-[#faf6ec] grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left: Simulated Camera Photo */}
          <div className="xl:col-span-7 space-y-3">
            <div className="relative rounded-2xl overflow-hidden border-2 border-[#d6ccb6] shadow-sm bg-[#fdfbf5]">
              <svg
                viewBox="0 0 560 330"
                className="w-full h-auto block"
                style={{
                  backgroundColor: '#e8eef5',
                  filter: `brightness(${cam.exposureBrightness.toFixed(2)})`,
                  transition: 'filter 120ms ease-out',
                }}
              >
                <defs>
                  {/* Real per-depth Gaussian blur filters driven by thin-lens blur circle radius! */}
                  <filter id="w1-blur-far" x="-25%" y="-25%" width="150%" height="150%">
                    <feGaussianBlur stdDeviation={cam.blurFar.toFixed(2)} />
                  </filter>
                  <filter id="w1-blur-mid" x="-25%" y="-25%" width="150%" height="150%">
                    <feGaussianBlur stdDeviation={cam.blurMid.toFixed(2)} />
                  </filter>
                  <filter id="w1-blur-near" x="-25%" y="-25%" width="150%" height="150%">
                    <feGaussianBlur stdDeviation={cam.blurNear.toFixed(2)} />
                  </filter>
                  <linearGradient id="w1-sky" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#cfe3f7" />
                    <stop offset="68%" stopColor="#f5efe2" />
                    <stop offset="100%" stopColor="#ebe1cc" />
                  </linearGradient>
                  <clipPath id="w1-frame-clip">
                    <rect x={0} y={0} width={560} height={330} />
                  </clipPath>
                </defs>

                {/* Sky backdrop */}
                <rect x={0} y={0} width={560} height={330} fill="url(#w1-sky)" />

                {/* Zoomable Multi-Depth 3D Scene centered at image center (280, 175) */}
                <g clipPath="url(#w1-frame-clip)">
                  <g transform={`translate(280 175) scale(${cam.zoom.toFixed(3)}) translate(-280 -175)`}>
                    {/* LAYER 1: BACKGROUND (Z = 9.0 m) — Mountains, Trees, Sun / Bokeh Lights */}
                    <g filter={cam.blurFar > 0.15 ? 'url(#w1-blur-far)' : undefined}>
                      {/* Horizon ground */}
                      <rect x={-350} y={195} width={1260} height={320} fill="#dce6cf" />
                      {/* Distant Alpine mountains */}
                      <polygon points="-140,198 40,88 185,198" fill="#8ea4be" />
                      <polygon points="95,198 255,68 410,198" fill="#7790ae" />
                      <polygon points="325,198 470,92 650,198" fill="#8ea4be" />
                      {/* Snow caps */}
                      <polygon points="255,68 218,100 245,95 262,106 289,98" fill="#fffefb" opacity={0.9} />
                      {/* Bright sun & distant lamp bokeh circles */}
                      <circle cx={425} cy={78} r={22} fill="#fde68a" />
                      <circle cx={425} cy={78} r={14} fill="#fef3c7" />
                      <circle cx={125} cy={128} r={8} fill="#fed7aa" />
                      <circle cx={468} cy={146} r={9} fill="#bfdbfe" />
                      {/* Background trees */}
                      {[85, 165, 395, 452].map((tx, idx) => (
                        <g key={idx}>
                          <rect x={tx - 3} y={178} width={6} height={22} fill="#78583e" />
                          <polygon points={`${tx},142 ${tx - 16},182 ${tx + 16},182`} fill="#4d7c57" />
                        </g>
                      ))}
                      {/* Subtle road perspective lines */}
                      <polygon points="245,195 315,195 450,360 110,360" fill="#e5dec9" />
                      <line x1={280} y1={195} x2={280} y2={350} stroke="#c8beaa" strokeWidth={2} strokeDasharray="8 6" />
                    </g>

                    {/* LAYER 2: MIDGROUND SUBJECT (Z = 3.5 m) — Calibration Target & Subject Stand */}
                    <g filter={cam.blurMid > 0.15 ? 'url(#w1-blur-mid)' : undefined}>
                      {/* Stand legs */}
                      <line x1={280} y1={212} x2={252} y2={265} stroke="#44403c" strokeWidth={4} strokeLinecap="round" />
                      <line x1={280} y1={212} x2={308} y2={265} stroke="#44403c" strokeWidth={4} strokeLinecap="round" />
                      {/* Crisp checkerboard frame */}
                      <rect x={236} y={128} width={88} height={88} rx={4} fill="#fffefb" stroke="#292524" strokeWidth={3} />
                      {[0, 1, 2, 3].map((r) =>
                        [0, 1, 2, 3].map((c) =>
                          (r + c) % 2 === 0 ? (
                            <rect
                              key={`${r}-${c}`}
                              x={244 + c * 18}
                              y={136 + r * 18}
                              width={18}
                              height={18}
                              fill="#292524"
                            />
                          ) : null,
                        ),
                      )}
                      {/* Subject accent dot */}
                      <circle cx={280} cy={112} r={10} fill={NOTE_COLORS.translation} stroke="#fffefb" strokeWidth={2} />
                    </g>

                    {/* LAYER 3: FOREGROUND (Z = 1.5 m) — Close Marker Post on Left */}
                    <g filter={cam.blurNear > 0.15 ? 'url(#w1-blur-near)' : undefined}>
                      <rect x={118} y={145} width={28} height={190} rx={5} fill="#b45309" stroke="#78350f" strokeWidth={2} />
                      <rect x={118} y={175} width={28} height={18} fill="#fef3c7" />
                      <rect x={118} y={215} width={28} height={18} fill="#fef3c7" />
                      {/* Green leaves peeking at top of foreground marker */}
                      <ellipse cx={132} cy={136} rx={26} ry={16} fill="#15803d" />
                      <ellipse cx={114} cy={144} rx={18} ry={12} fill="#16a34a" />
                      <ellipse cx={150} cy={144} rx={18} ry={12} fill="#15803d" />
                    </g>
                  </g>
                </g>

                {/* Crisp Viewfinder HUD Overlay (never blurred or zoomed!) */}
                <g opacity={0.92}>
                  {/* Rule-of-thirds corner brackets */}
                  <polyline points="18,34 18,18 34,18" fill="none" stroke="#1c1917" strokeWidth={2} opacity={0.45} />
                  <polyline points="526,18 542,18 542,34" fill="none" stroke="#1c1917" strokeWidth={2} opacity={0.45} />
                  <polyline points="18,296 18,312 34,312" fill="none" stroke="#1c1917" strokeWidth={2} opacity={0.45} />
                  <polyline points="526,312 542,312 542,296" fill="none" stroke="#1c1917" strokeWidth={2} opacity={0.45} />

                  {/* Bottom camera telemetry pill */}
                  <rect x={14} y={288} width={532} height={30} rx={8} fill="#fffefb" fillOpacity={0.92} stroke="#d6ccb6" />
                  <text x={26} y={307} fill="#b45309" fontSize={11.5} fontWeight={800} fontFamily="JetBrains Mono">
                    f = {focalMm}mm (FOV {cam.fovDeg.toFixed(0)}°)
                  </text>
                  <text x={210} y={307} fill="#1d4ed8" fontSize={11.5} fontWeight={800} fontFamily="JetBrains Mono">
                    f/{fNumber.toFixed(1)} (L={cam.apertureDiamMm.toFixed(1)}mm)
                  </text>
                  <text x={392} y={307} fill="#15803d" fontSize={11.5} fontWeight={800} fontFamily="JetBrains Mono">
                    Focus Z = {focusDistM.toFixed(1)}m
                  </text>
                </g>
              </svg>
            </div>

            {/* Per-Layer Sharpness Readout Strip */}
            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              {[
                { label: 'Foreground (1.5 m)', blur: cam.blurNear, z: Z_NEAR_M },
                { label: 'Subject Board (3.5 m)', blur: cam.blurMid, z: Z_MID_M },
                { label: 'Mountains (9.0 m)', blur: cam.blurFar, z: Z_FAR_M },
              ].map((layer) => {
                const sharp = layer.blur < 0.7;
                return (
                  <button
                    key={layer.label}
                    type="button"
                    onClick={() => setFocusDistM(layer.z)}
                    className={`rounded-xl border p-2.5 transition cursor-pointer ${
                      Math.abs(focusDistM - layer.z) < 0.25
                        ? 'bg-[#dcfce7] border-[#15803d] ring-2 ring-[#15803d]/15'
                        : 'bg-[#fffefb] border-[#e4dccb] hover:bg-[#f8f4ea]'
                    }`}
                  >
                    <div className="text-[10.5px] font-bold text-stone-700">{layer.label}</div>
                    <div className={`font-mono text-xs font-extrabold mt-0.5 ${sharp ? 'text-[#15803d]' : 'text-[#c2410c]'}`}>
                      {sharp ? 'SHARP ✓' : `Blur ${layer.blur.toFixed(1)} px`}
                    </div>
                    <div className="text-[9.5px] text-stone-500">Click to focus here</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Sliders, Live Lens Iris Graphic & Quick Presets */}
          <div className="xl:col-span-5 space-y-4">
            <div className="paper-card rounded-2xl p-4 space-y-4">
              {/* Quick Presets */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => { setAnimMode('none'); setFocalMm(22); setFNumber(11); setFocusDistM(Z_MID_M); }}
                  className="px-2.5 py-1 rounded-lg bg-[#f8f4ea] hover:bg-[#eee7d8] border border-[#dcd2bc] text-[11px] font-bold text-stone-800 cursor-pointer"
                >
                  Wide + Deep DoF (22mm, f/11)
                </button>
                <button
                  type="button"
                  onClick={() => { setAnimMode('none'); setFocalMm(85); setFNumber(1.6); setFocusDistM(Z_MID_M); }}
                  className="px-2.5 py-1 rounded-lg bg-[#ffedd5] hover:bg-[#fed7aa] border border-[#fdba74] text-[11px] font-bold text-[#9a3412] cursor-pointer"
                >
                  Telephoto Bokeh (85mm, f/1.6)
                </button>
                <button
                  type="button"
                  onClick={() => { setAnimMode('none'); setFocalMm(50); setFNumber(4.0); setFocusDistM(Z_MID_M); }}
                  className="px-2.5 py-1 rounded-lg bg-[#f8f4ea] hover:bg-[#eee7d8] border border-[#dcd2bc] text-[11px] font-bold text-stone-700 cursor-pointer"
                >
                  Normal (50mm, f/4)
                </button>
              </div>

              <SliderControl
                label={<>◆ Focal Length <MathTex tex="\textcolor{#b45309}{f}" /> (Zoom &amp; FOV)</>}
                value={focalMm}
                min={18}
                max={135}
                step={1}
                unit=" mm"
                accent="intrinsics"
                onChange={(v) => {
                  setAnimMode('none');
                  setFocalMm(v);
                }}
              />

              {/* Aperture Slider + Live Animated Lens Iris Diagram */}
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <SliderControl
                    label={<>▲ Aperture f-stop <MathTex tex="N = f/L" /> (Smaller N = wider hole!)</>}
                    value={fNumber}
                    min={1.4}
                    max={16}
                    step={0.2}
                    decimals={1}
                    accent="camera"
                    onChange={(v) => {
                      setAnimMode('none');
                      setFNumber(v);
                    }}
                  />
                </div>
                <svg viewBox="0 0 60 60" className="w-14 h-14 shrink-0">
                  <circle cx={30} cy={30} r={27} fill="#292524" stroke="#78716c" strokeWidth={2} />
                  <circle cx={30} cy={30} r={irisOpening} fill="#dbeafe" stroke="#1d4ed8" strokeWidth={1.6} />
                  <text x={30} y={33} textAnchor="middle" fill="#1e3a8a" fontSize={8.5} fontWeight={800} fontFamily="JetBrains Mono">
                    f/{fNumber.toFixed(1)}
                  </text>
                </svg>
              </div>

              <SliderControl
                label={<>■ Focus Distance <MathTex tex="\textcolor{#15803d}{Z_{\text{focus}}}" /></>}
                value={focusDistM}
                min={1.5}
                max={9.0}
                step={0.1}
                decimals={1}
                unit=" m"
                accent="world"
                onChange={setFocusDistM}
                quickButtons={[
                  { label: 'Near (1.5m)', value: Z_NEAR_M },
                  { label: 'Board (3.5m)', value: Z_MID_M },
                  { label: 'Far (9.0m)', value: Z_FAR_M },
                ]}
              />

              {/* Auto-Exposure Toggle so user can see raw light intake vs pure DoF */}
              <div className="rounded-xl paper-inset p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-2 font-bold text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoExposure}
                    onChange={(e) => setAutoExposure(e.target.checked)}
                    className="accent-amber-600"
                  />
                  Auto-Exposure (keep brightness balanced)
                </label>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#b45309]">
                  <Sun className="w-3.5 h-3.5" /> Light: {cam.relLight.toFixed(2)}×
                </span>
              </div>
            </div>

            {/* Key Intuition Takeaways */}
            <div className="paper-card rounded-2xl p-4 space-y-2 text-xs text-stone-700 leading-relaxed">
              <div className="font-bold text-stone-900">What Just Happened? (2 Core Camera Tradeoffs)</div>
              <p>
                • <strong className="text-[#b45309]">Larger focal length <MathTex tex="f" /></strong> → <strong>narrower FOV</strong>,
                bigger magnification (<MathTex tex="x = f X/Z" />), and shallower depth of field.
              </p>
              <p>
                • <strong className="text-[#1d4ed8]">Wider aperture (smaller f-stop, larger <MathTex tex="L" />)</strong> →{' '}
                <strong>more light</strong> (<MathTex tex="\propto L^2" />) for fast low-noise capture, but{' '}
                <strong>larger blur circles</strong> (<MathTex tex="R = \frac{L\delta}{2e}" />) away from the focus plane!
                Uncheck <em>Auto-Exposure</em> above to see how closing the aperture darkens the raw image while sharpening everything.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          COURSE ROADMAP: HOW WEEKS 1–3 FIT TOGETHER
         ===================================================================== */}
      <div className="paper-card rounded-2xl p-5 space-y-3">
        <div className="text-xs font-bold text-stone-800 uppercase tracking-wider">
          One Equation Connects Weeks 1–3 — Only the Knowns &amp; Unknowns Change
        </div>
        <div className="rounded-xl paper-inset p-3 text-center">
          <MathTex
            tex="\lambda\,\textcolor{#7e22ce}{\begin{bmatrix}u\\v\\1\end{bmatrix}} = \textcolor{#b45309}{K}\,\big[\textcolor{#1d4ed8}{R_{CW}} \;\big|\; \textcolor{#c2410c}{t_{CW}}\big]\,\textcolor{#15803d}{\begin{bmatrix}X_W\\Y_W\\Z_W\\1\end{bmatrix}}"
            display
          />
        </div>
      </div>

      {/* 3 Connected Pillars */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Pillar 1: Week 2 Image Formation */}
        <div className="paper-card rounded-2xl p-5 border-t-4 border-t-[#b45309] flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#b45309]">Week 2</span>
              <Camera className="w-4 h-4 text-[#b45309]" />
            </div>
            <h3 className="text-lg font-bold text-stone-900">1. Image Formation (Forward &amp; Reverse)</h3>
            <div className="text-xs text-stone-700 space-y-1.5 leading-relaxed">
              <p><strong>Known:</strong> 3D world point <MathTex tex="\textcolor{#15803d}{P_W}" />, pose <MathTex tex="(\textcolor{#1d4ed8}{R_{CW}}, \textcolor{#c2410c}{t_{CW}})" />, and intrinsics <MathTex tex="\textcolor{#b45309}{K}" />.</p>
              <p><strong>Solve for:</strong> Pixel <MathTex tex="\textcolor{#7e22ce}{(u,v)}" /> (or back-project a pixel into a 3D ray and pick depth <MathTex tex="\textcolor{#1d4ed8}{Z_C}" />).</p>
              <p className="text-stone-600">Also covers thin-lens blur circles, radial distortion, FOV, and Camera A → B transforms.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onJump('lec2', 'extrinsics')}
              className="px-3 py-1.5 rounded-lg bg-[#ffedd5] hover:bg-[#fed7aa] text-[#9a3412] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" /> Figure 8 Builder <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onJump('lec2', 'optics')}
              className="px-3 py-1.5 rounded-lg bg-[#dcfce7] hover:bg-[#bbf7d0] text-[#15803d] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              Optics Bench <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Pillar 2: Week 3 Calibration */}
        <div className="paper-card rounded-2xl p-5 border-t-4 border-t-[#15803d] flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#15803d]">Week 3 · Part A</span>
              <Grid3x3 className="w-4 h-4 text-[#15803d]" />
            </div>
            <h3 className="text-lg font-bold text-stone-900">2. Camera Calibration (Finding K)</h3>
            <div className="text-xs text-stone-700 space-y-1.5 leading-relaxed">
              <p><strong>Known:</strong> Known 3D target or planar checkerboard <MathTex tex="\textcolor{#15803d}{P_W}" /> + measured pixels <MathTex tex="\textcolor{#7e22ce}{(u,v)}" />.</p>
              <p><strong>Solve for:</strong> Unknown intrinsics <MathTex tex="\textcolor{#b45309}{K}" /> (plus target poses <MathTex tex="R_i, t_i" /> and distortion <MathTex tex="k_1" />).</p>
              <p className="text-stone-600">Solved linearly with <strong>Tsai (3D DLT)</strong> or <strong>Zhang (Planar Homographies)</strong>, then refined with <strong>Levenberg–Marquardt</strong>.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onJump('lec3', 'l3_dlt')}
              className="px-3 py-1.5 rounded-lg bg-[#dcfce7] hover:bg-[#bbf7d0] text-[#15803d] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              Tsai &amp; Zhang Calibration <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onJump('lec3', 'l3_reproj')}
              className="px-3 py-1.5 rounded-lg bg-[#ffedd5] hover:bg-[#fed7aa] text-[#9a3412] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              Reprojection &amp; LM <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Pillar 3: Week 3 Localization */}
        <div className="paper-card rounded-2xl p-5 border-t-4 border-t-[#1d4ed8] flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#1d4ed8]">Week 3 · Part B</span>
              <Crosshair className="w-4 h-4 text-[#1d4ed8]" />
            </div>
            <h3 className="text-lg font-bold text-stone-900">3. Localization / PnP (Finding R, t)</h3>
            <div className="text-xs text-stone-700 space-y-1.5 leading-relaxed">
              <p><strong>Known:</strong> Calibrated <MathTex tex="\textcolor{#b45309}{K}" />, known 3D landmarks <MathTex tex="\textcolor{#15803d}{P_W}" />, and observed pixels <MathTex tex="\textcolor{#7e22ce}{(u,v)}" />.</p>
              <p><strong>Solve for:</strong> New camera pose <MathTex tex="(\textcolor{#1d4ed8}{R}, \textcolor{#c2410c}{t})" /> (6 DoF).</p>
              <p className="text-stone-600">Solved via <strong>P3P</strong> (3 pts → ≤4 poses; a 4th point usually resolves ambiguity) or <strong>EPnP</strong> (≥4 suitable pts in <MathTex tex="O(n)" />), plus omnidirectional models.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onJump('lec3', 'l3_pnp')}
              className="px-3 py-1.5 rounded-lg bg-[#dbeafe] hover:bg-[#bfdbfe] text-[#1d4ed8] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              PnP, P3P &amp; EPnP <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onJump('lec3', 'l3_omni')}
              className="px-3 py-1.5 rounded-lg bg-[#f3e8ff] hover:bg-[#e9d5ff] text-[#7e22ce] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              Omnidirectional <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
