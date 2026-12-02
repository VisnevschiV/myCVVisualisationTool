import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ArrowRight, ArrowLeft, AlertCircle, Sparkles, Play, Pause, SkipForward } from 'lucide-react';
import { MathTex } from '../components/MathTex';
import { SliderControl } from '../components/SliderControl';
import { ExpandableDerivation, NOTE_COLORS, WorkedExampleBox } from '../components/NotebookPrimitives';
import { Mat3, RAD2DEG, Vec3, fmt, mat3Transpose, mat3Vec, vecAdd, vecSub } from '../utils/math3d';

type MainTab = 'pipeline' | 'fov';
type DirectionMode = 'forward' | 'reverse';
type FovAxisMode = 'horizontal' | 'vertical';

const R_CW_EX: Mat3 = [
  [0, -1, 0],
  [0, 0, -1],
  [1, 0, 0],
];
const T_CW_EX: Vec3 = [0, 1, 4];

export function IntrinsicsLab() {
  const [mainTab, setMainTab] = useState<MainTab>('pipeline');
  const [direction, setDirection] = useState<DirectionMode>('forward');

  const [imgW, setImgW] = useState(640);
  const [imgH, setImgH] = useState(480);
  const [fx, setFx] = useState(320);
  const [fy, setFy] = useState(320);
  const [cx, setCx] = useState(320);
  const [cy, setCy] = useState(240);

  const [pw, setPw] = useState<Vec3>([-2, -1, 0]);
  const [revU, setRevU] = useState(480);
  const [revV, setRevV] = useState(400);
  const [revZc, setRevZc] = useState(2.0);

  // Animations for Forward (Steps 1 -> 2 -> 3) and Reverse (Depth Z_C ray sweep!)
  const [fwdStep, setFwdStep] = useState<1 | 2 | 3>(3);
  const [fwdPlaying, setFwdPlaying] = useState(false);
  const [raySweeping, setRaySweeping] = useState(false);

  // FOV interactive triangle state
  const [fovAxis, setFovAxis] = useState<FovAxisMode>('horizontal');
  const fovSvgRef = useRef<SVGSVGElement | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<'none' | 'focal' | 'size'>('none');

  // Forward 3-step auto-advance timer
  useEffect(() => {
    if (!fwdPlaying) return;
    const id = window.setInterval(() => {
      setFwdStep((s) => (s === 3 ? 1 : ((s + 1) as 1 | 2 | 3)));
    }, 1700);
    return () => window.clearInterval(id);
  }, [fwdPlaying]);

  // Reverse smooth depth Z_C sweep animation along the pixel ray!
  useEffect(() => {
    if (!raySweeping) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - t0) / 1000;
      const z = 2.75 + 1.85 * Math.sin(elapsed * 1.4 - Math.PI / 2); // smoothly oscillates 0.9 .. 4.6
      setRevZc(Number(z.toFixed(2)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [raySweeping]);

  const fwd = useMemo(() => {
    const pc = vecAdd(mat3Vec(R_CW_EX, pw), T_CW_EX);
    const validZ = pc[2] > 0.1;
    const uBar = validZ ? pc[0] / pc[2] : 0;
    const vBar = validZ ? pc[1] / pc[2] : 0;
    const u = cx + fx * uBar;
    const v = cy + fy * vBar;
    return { pc, validZ, uBar, vBar, u, v };
  }, [pw, fx, fy, cx, cy]);

  const rev = useMemo(() => {
    const uBar = (revU - cx) / fx;
    const vBar = (revV - cy) / fy;
    const pBar: Vec3 = [uBar, vBar, 1];
    const pc: Vec3 = [revZc * uBar, revZc * vBar, revZc];
    const R_WC = mat3Transpose(R_CW_EX);
    const pcMinusT = vecSub(pc, T_CW_EX);
    const pwRec = mat3Vec(R_WC, pcMinusT);
    return { uBar, vBar, pBar, pc, pcMinusT, pwRec };
  }, [revU, revV, revZc, fx, fy, cx, cy]);

  const fov = useMemo(() => {
    const fovXDeg = 2 * Math.atan(imgW / (2 * fx)) * RAD2DEG;
    const fovYDeg = 2 * Math.atan(imgH / (2 * fy)) * RAD2DEG;
    return { fovXDeg, fovYDeg };
  }, [imgW, imgH, fx, fy]);

  const activeDim = fovAxis === 'horizontal' ? imgW : imgH;
  const activeFocal = fovAxis === 'horizontal' ? fx : fy;
  const activeFovDeg = fovAxis === 'horizontal' ? fov.fovXDeg : fov.fovYDeg;

  const SVG_W = 540;
  const SVG_H = 270;
  const eyeX = 52;
  const eyeY = 135;
  const planeX = eyeX + 55 + ((activeFocal - 120) / (800 - 120)) * 235;
  const halfDimPx = 30 + ((activeDim - 240) / (1280 - 240)) * 88;
  const slope = halfDimPx / (planeX - eyeX);
  const farX = 490;

  const handleFovMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingHandle === 'none' || !fovSvgRef.current) return;
    const rect = fovSvgRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const y = ((e.clientY - rect.top) / rect.height) * SVG_H;
    if (draggingHandle === 'focal') {
      const clampedX = Math.max(eyeX + 55, Math.min(eyeX + 290, x));
      const newF = Math.round((120 + ((clampedX - (eyeX + 55)) / 235) * (800 - 120)) / 5) * 5;
      if (fovAxis === 'horizontal') setFx(newF);
      else setFy(newF);
    } else if (draggingHandle === 'size') {
      const dy = Math.max(30, Math.min(118, Math.abs(y - eyeY)));
      const newDim = Math.round((240 + ((dy - 30) / 88) * (1280 - 240)) / 20) * 20;
      if (fovAxis === 'horizontal') {
        setImgW(newDim);
        setCx(Math.round(newDim / 2));
      } else {
        setImgH(newDim);
        setCy(Math.round(newDim / 2));
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-[#b45309]">
          <Camera className="w-4 h-4" />
          Goodnotes p. 2–3 • Animated Forward / Reverse Transformations &amp; FOV
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
          World ↔ Camera ↔ Pixel, Back-Projection Ray &amp; FOV
        </h2>
      </div>

      {/* Notation Bridge */}
      <div className="paper-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-bold text-[#b45309]">◆ Notation Bridge:</div>
        <div className="text-xs">
          <MathTex tex="\textcolor{#b45309}{\alpha_u = f_x}, \quad \textcolor{#b45309}{\alpha_v = f_y}, \quad \textcolor{#b45309}{u_0 = c_x}, \quad \textcolor{#b45309}{v_0 = c_y} \quad \Longleftrightarrow \quad \textcolor{#b45309}{K} = \begin{bmatrix}\textcolor{#b45309}{f_x} & 0 & \textcolor{#b45309}{c_x}\\0 & \textcolor{#b45309}{f_y} & \textcolor{#b45309}{c_y}\\0 & 0 & 1\end{bmatrix}" />
        </div>
      </div>

      {/* Main Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setMainTab('pipeline')}
          className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
            mainTab === 'pipeline'
              ? 'bg-[#fffefb] border-[#1d4ed8] shadow-sm ring-2 ring-[#1d4ed8]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900">1. Forward &amp; Reverse Transformations</div>
          <div className="text-xs text-stone-500 mt-0.5">Animated World → Camera → Pixel &amp; Reverse Ray Sweep</div>
        </button>

        <button
          type="button"
          onClick={() => setMainTab('fov')}
          className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
            mainTab === 'fov'
              ? 'bg-[#fffefb] border-[#b45309] shadow-sm ring-2 ring-[#b45309]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900">2. Interactive Horizontal &amp; Vertical FOV</div>
          <div className="text-xs text-stone-500 mt-0.5">640×480 example separating W/f_x and H/f_y</div>
        </button>
      </div>

      {mainTab === 'pipeline' && (
        <div className="space-y-5">
          {/* Direction Toggle + Animation Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-[#eae2d0] border border-[#dcd2bc]">
              <button
                type="button"
                onClick={() => { setRaySweeping(false); setDirection('forward'); }}
                className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  direction === 'forward' ? 'bg-[#fffefb] text-stone-900 shadow-sm' : 'text-stone-600'
                }`}
              >
                Forward: World → Camera → Pixel <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFwdPlaying(false);
                  setRevU(Math.round(fwd.u));
                  setRevV(Math.round(fwd.v));
                  setRevZc(Number(Math.max(0.5, fwd.pc[2]).toFixed(1)));
                  setDirection('reverse');
                }}
                className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  direction === 'reverse' ? 'bg-[#fffefb] text-stone-900 shadow-sm' : 'text-stone-600'
                }`}
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Reverse: Pixel → Ray (Z_C) → World
              </button>
            </div>

            {direction === 'forward' ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFwdPlaying((p) => !p)}
                  className="px-3.5 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {fwdPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {fwdPlaying ? 'Pause' : 'Animate 3 Steps'}
                </button>
                <button
                  type="button"
                  onClick={() => { setFwdPlaying(false); setFwdStep((s) => (s === 3 ? 1 : ((s + 1) as 1 | 2 | 3))); }}
                  className="px-3 py-2 rounded-xl bg-[#fffefb] border border-[#dfd7c6] text-stone-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" /> Next Step
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setRaySweeping((p) => !p)}
                className="px-3.5 py-2 rounded-xl bg-[#7e22ce] hover:bg-[#6b21a8] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {raySweeping ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {raySweeping ? 'Pause Depth Sweep' : 'Animate Depth Z_C Along Ray'}
              </button>
            )}
          </div>

          {/* FORWARD MODE WITH LIVE STEP-BY-STEP VISUAL DIAGRAM */}
          {direction === 'forward' && (
            <div className="space-y-5">
              {/* Inputs + Animated Visual Flow Strip */}
              <div className="paper-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#15803d] uppercase">
                    ■ Input World Point <MathTex tex="\textcolor{#15803d}{P_W}" />
                  </div>
                  <button
                    type="button"
                    onClick={() => { setPw([-2, -1, 0]); setFx(320); setFy(320); setCx(320); setCy(240); }}
                    className="px-2.5 py-1 rounded-lg bg-[#fef3c7] border border-[#f59e0b] text-[#92400e] text-[11px] font-bold cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3 inline mr-1" /> Reset (P_C=[1,1,2]ᵀ → (480,400))
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <SliderControl label={<MathTex tex="\textcolor{#15803d}{X_W}" />} value={pw[0]} min={-3.5} max={2} step={0.2} decimals={1} accent="world" onChange={(v) => setPw([v, pw[1], pw[2]])} />
                  <SliderControl label={<MathTex tex="\textcolor{#15803d}{Y_W}" />} value={pw[1]} min={-3} max={3} step={0.2} decimals={1} accent="world" onChange={(v) => setPw([pw[0], v, pw[2]])} />
                  <SliderControl label={<MathTex tex="\textcolor{#15803d}{Z_W}" />} value={pw[2]} min={-2} max={3} step={0.2} decimals={1} accent="world" onChange={(v) => setPw([pw[0], pw[1], v])} />
                </div>

                {/* Live Animated Perspective Projection SVG showing Step 1 (P_C) -> Step 2 (Unit Plane Z=1) -> Step 3 (Pixel u,v) */}
                <svg viewBox="0 0 640 165" className="w-full h-auto rounded-xl bg-[#fdfbf5] border border-[#e5decb]">
                  {/* Stage 1 box: World -> Camera */}
                  <rect x={14} y={24} width={165} height={116} rx={10} fill={fwdStep === 1 ? '#dbeafe' : '#fffefb'} stroke={fwdStep === 1 ? NOTE_COLORS.camera : '#dfd7c6'} strokeWidth={fwdStep === 1 ? 2.5 : 1.2} />
                  <text x={26} y={46} fill={NOTE_COLORS.camera} fontSize={11} fontWeight={800}>1. World → Camera</text>
                  <text x={26} y={72} fill={NOTE_COLORS.world} fontSize={11} fontFamily="JetBrains Mono" fontWeight={700}>
                    ■ P_W=({fmt(pw[0], 1)},{fmt(pw[1], 1)},{fmt(pw[2], 1)})
                  </text>
                  <text x={26} y={96} fill="#64748b" fontSize={10.5} fontFamily="JetBrains Mono">R_CW · P_W + t_CW ↓</text>
                  <text x={26} y={122} fill={NOTE_COLORS.camera} fontSize={11.5} fontFamily="JetBrains Mono" fontWeight={800}>
                    ▲ P_C=({fmt(fwd.pc[0], 1)},{fmt(fwd.pc[1], 1)},{fmt(fwd.pc[2], 1)})
                  </text>

                  {/* Arrow 1 -> 2 */}
                  <line x1={182} y1={82} x2={216} y2={82} stroke={fwdStep >= 2 ? NOTE_COLORS.image : '#cbd5e1'} strokeWidth={2.5} />
                  <polygon points="220,82 211,77 211,87" fill={fwdStep >= 2 ? NOTE_COLORS.image : '#cbd5e1'} />

                  {/* Stage 2 box: Perspective Division (Z_C = 1 plane ray!) */}
                  <rect x={224} y={24} width={196} height={116} rx={10} fill={fwdStep === 2 ? '#f3e8ff' : '#fffefb'} stroke={fwdStep === 2 ? NOTE_COLORS.image : '#dfd7c6'} strokeWidth={fwdStep === 2 ? 2.5 : 1.2} opacity={fwdStep >= 2 ? 1 : 0.45} />
                  <text x={236} y={46} fill={NOTE_COLORS.image} fontSize={11} fontWeight={800}>2. Divide by Z_C (Norm, Z=1)</text>
                  {/* Mini ray collapsing from P_C onto Z=1 */}
                  <line x1={244} y1={95} x2={398} y2={95} stroke="#cbd5e1" strokeDasharray="3 3" />
                  <line x1={296} y1={58} x2={296} y2={125} stroke={NOTE_COLORS.image} strokeWidth={2} />
                  <line x1={244} y1={95} x2={382} y2={Math.max(60, Math.min(126, 95 + fwd.uBar * 24))} stroke={NOTE_COLORS.camera} strokeWidth={1.8} />
                  <circle cx={382} cy={Math.max(60, Math.min(126, 95 + fwd.uBar * 24))} r={5} fill={NOTE_COLORS.camera} />
                  <circle cx={296} cy={Math.max(60, Math.min(126, 95 + fwd.uBar * 24 * (52 / 138)))} r={5.5} fill={NOTE_COLORS.image} stroke="#fff" strokeWidth={1.5} />
                  <text x={236} y={133} fill={NOTE_COLORS.image} fontSize={10.5} fontFamily="JetBrains Mono" fontWeight={700}>
                    ● (ū,v̄) = ({fwd.uBar.toFixed(2)}, {fwd.vBar.toFixed(2)})
                  </text>

                  {/* Arrow 2 -> 3 */}
                  <line x1={424} y1={82} x2={456} y2={82} stroke={fwdStep >= 3 ? NOTE_COLORS.intrinsics : '#cbd5e1'} strokeWidth={2.5} />
                  <polygon points="460,82 451,77 451,87" fill={fwdStep >= 3 ? NOTE_COLORS.intrinsics : '#cbd5e1'} />

                  {/* Stage 3 box: Apply K -> Pixels */}
                  <rect x={464} y={24} width={162} height={116} rx={10} fill={fwdStep === 3 ? '#fef3c7' : '#fffefb'} stroke={fwdStep === 3 ? NOTE_COLORS.intrinsics : '#dfd7c6'} strokeWidth={fwdStep === 3 ? 2.5 : 1.2} opacity={fwdStep >= 3 ? 1 : 0.45} />
                  <text x={476} y={46} fill={NOTE_COLORS.intrinsics} fontSize={11} fontWeight={800}>3. Scale &amp; Shift (K)</text>
                  <text x={476} y={76} fill={NOTE_COLORS.intrinsics} fontSize={10.5} fontFamily="JetBrains Mono">
                    ◆ f=({fx},{fy})
                  </text>
                  <text x={476} y={96} fill={NOTE_COLORS.intrinsics} fontSize={10.5} fontFamily="JetBrains Mono">
                    ◆ c=({cx},{cy})
                  </text>
                  <text x={476} y={124} fill={NOTE_COLORS.image} fontSize={11.5} fontFamily="JetBrains Mono" fontWeight={800}>
                    ● ({fwd.u.toFixed(0)}, {fwd.v.toFixed(0)}) px
                  </text>
                </svg>
              </div>

              {/* 3 Clickable Formula Cards synced with fwdStep */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div
                  onClick={() => { setFwdPlaying(false); setFwdStep(1); }}
                  className={`paper-card rounded-2xl p-5 space-y-2.5 border-t-4 border-t-[#1d4ed8] cursor-pointer transition ${
                    fwdStep === 1 ? 'ring-2 ring-[#1d4ed8]/35' : ''
                  }`}
                >
                  <div className="text-xs font-bold text-[#1d4ed8]">Step 1: World → Camera</div>
                  <MathTex tex="\textcolor{#1d4ed8}{P_C} = R_{CW}\,\textcolor{#15803d}{P_W} + \textcolor{#c2410c}{t_{CW}}" display />
                  <div className="rounded-xl paper-inset p-2.5 text-xs">
                    <MathTex tex={`\\textcolor{#1d4ed8}{P_C} = \\textcolor{#1d4ed8}{\\begin{bmatrix}${fmt(fwd.pc[0], 2)}\\\\${fmt(fwd.pc[1], 2)}\\\\${fmt(fwd.pc[2], 2)}\\end{bmatrix}}`} display />
                  </div>
                </div>

                <div
                  onClick={() => { setFwdPlaying(false); setFwdStep(2); }}
                  className={`paper-card rounded-2xl p-5 space-y-2.5 border-t-4 border-t-[#7e22ce] cursor-pointer transition ${
                    fwdStep === 2 ? 'ring-2 ring-[#7e22ce]/35' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#7e22ce]">Step 2: Divide by Z_C</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#f3e8ff] text-[#7e22ce]">Normalized</span>
                  </div>
                  <MathTex tex="\textcolor{#7e22ce}{\bar{u}} = \frac{\textcolor{#1d4ed8}{X_C}}{\textcolor{#1d4ed8}{Z_C}}, \quad \textcolor{#7e22ce}{\bar{v}} = \frac{\textcolor{#1d4ed8}{Y_C}}{\textcolor{#1d4ed8}{Z_C}}" display />
                  <div className="rounded-xl paper-inset p-2.5 text-xs">
                    <MathTex tex={`\\textcolor{#7e22ce}{(\\bar{u}, \\bar{v})} = (\\mathbf{${fwd.uBar.toFixed(3)}},\\; \\mathbf{${fwd.vBar.toFixed(3)}})`} display />
                  </div>
                </div>

                <div
                  onClick={() => { setFwdPlaying(false); setFwdStep(3); }}
                  className={`paper-card rounded-2xl p-5 space-y-2.5 border-t-4 border-t-[#b45309] cursor-pointer transition ${
                    fwdStep === 3 ? 'ring-2 ring-[#b45309]/35' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#b45309]">Step 3: Pixels via K</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#f3e8ff] text-[#7e22ce]">Pixels (px)</span>
                  </div>
                  <MathTex tex="\textcolor{#7e22ce}{u} = \textcolor{#b45309}{c_x} + \textcolor{#b45309}{f_x}\textcolor{#7e22ce}{\bar{u}}, \quad \textcolor{#7e22ce}{v} = \textcolor{#b45309}{c_y} + \textcolor{#b45309}{f_y}\textcolor{#7e22ce}{\bar{v}}" display />
                  <div className="rounded-xl paper-inset p-2.5 text-xs">
                    <MathTex tex={`\\textcolor{#7e22ce}{(u, v)} = (\\mathbf{${fwd.u.toFixed(1)}},\\; \\mathbf{${fwd.v.toFixed(1)}})\\,\\text{px}`} display />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* REVERSE MODE WITH ANIMATED DEPTH SWEEP ALONG RAY */}
          {direction === 'reverse' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 paper-card rounded-2xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#e5decb] bg-[#f8f4ea] flex items-center justify-between text-xs">
                  <span className="font-bold text-stone-800">
                    One Pixel Picks a Ray — Sweeping <MathTex tex="\textcolor{#1d4ed8}{Z_C}" /> Picks a Point On It!
                  </span>
                  <span className="font-mono font-bold text-[#1d4ed8]">▲ Z_C = {revZc.toFixed(2)}</span>
                </div>
                <div className="p-4 bg-[#fdfbf5]">
                  <svg viewBox="0 0 500 245" className="w-full h-auto rounded-xl bg-[#fffefb] border border-[#e5decb]">
                    {(() => {
                      const camX = 48;
                      const camY = 122;
                      const z1X = 128;
                      const raySlopeY = Math.max(-0.85, Math.min(0.85, rev.uBar * 0.65));
                      const pBarY = camY + (z1X - camX) * raySlopeY;
                      const farRayX = 475;
                      const farRayY = camY + (farRayX - camX) * raySlopeY;
                      const ptX = Math.min(460, camX + revZc * 80);
                      const ptY = camY + (ptX - camX) * raySlopeY;
                      return (
                        <>
                          <line x1={25} y1={camY} x2={480} y2={camY} stroke="#cbd5e1" strokeWidth={1.5} strokeDasharray="5 4" />
                          <text x={432} y={camY - 8} fill={NOTE_COLORS.camera} fontSize={11} fontWeight={700} fontFamily="JetBrains Mono">▲ Z_C →</text>
                          <line x1={z1X} y1={24} x2={z1X} y2={220} stroke={NOTE_COLORS.image} strokeWidth={2} strokeDasharray="4 3" opacity={0.65} />
                          <text x={z1X - 42} y={18} fill={NOTE_COLORS.image} fontSize={10.5} fontWeight={700}>Z_C = 1 (Normalized)</text>
                          <line x1={camX} y1={camY} x2={farRayX} y2={farRayY} stroke={NOTE_COLORS.image} strokeWidth={2.6} opacity={0.85} />
                          <circle cx={z1X} cy={pBarY} r={5.5} fill={NOTE_COLORS.image} stroke="#fff" strokeWidth={1.5} />
                          <text x={z1X + 8} y={pBarY + (raySlopeY >= 0 ? 15 : -8)} fill={NOTE_COLORS.image} fontSize={10.5} fontWeight={700} fontFamily="JetBrains Mono">
                            ● p̄=({rev.uBar.toFixed(2)}, {rev.vBar.toFixed(2)}, 1)
                          </text>
                          <line x1={ptX} y1={camY} x2={ptX} y2={ptY} stroke={NOTE_COLORS.camera} strokeWidth={1.8} strokeDasharray="3 3" />
                          <circle cx={ptX} cy={ptY} r={8.5} fill={NOTE_COLORS.camera} stroke="#ffffff" strokeWidth={2.5} />
                          <text x={Math.min(340, ptX - 18)} y={ptY + (raySlopeY >= 0 ? 22 : -14)} fill={NOTE_COLORS.camera} fontSize={11.5} fontWeight={700} fontFamily="JetBrains Mono">
                            ▲ P_C=({fmt(rev.pc[0], 2)}, {fmt(rev.pc[1], 2)}, {fmt(rev.pc[2], 1)})
                          </text>
                          <polygon points={`${camX},${camY - 7} ${camX - 6.5},${camY + 5.5} ${camX + 6.5},${camY + 5.5}`} fill={NOTE_COLORS.camera} stroke="#fff" strokeWidth={1.5} />
                        </>
                      );
                    })()}
                  </svg>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
                    <SliderControl label={<>● Pixel <MathTex tex="\textcolor{#7e22ce}{u}" /></>} value={revU} min={40} max={imgW - 40} step={5} unit=" px" accent="image" onChange={setRevU} />
                    <SliderControl label={<>● Pixel <MathTex tex="\textcolor{#7e22ce}{v}" /></>} value={revV} min={40} max={imgH - 40} step={5} unit=" px" accent="image" onChange={setRevV} />
                    <SliderControl label={<>▲ Depth <MathTex tex="\textcolor{#1d4ed8}{Z_C}" /></>} value={revZc} min={0.5} max={5.0} step={0.1} decimals={1} accent="camera" onChange={(v) => { setRaySweeping(false); setRevZc(v); }} />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-4">
                <div className="paper-card rounded-2xl p-5 space-y-3">
                  <div>
                    <div className="text-xs font-bold text-[#7e22ce]">1. Pixel → Normalized Ray (Z=1)</div>
                    <MathTex tex={`\\textcolor{#7e22ce}{\\bar{p}} = \\textcolor{#b45309}{K^{-1}}\\textcolor{#7e22ce}{\\begin{bmatrix}${revU}\\\\${revV}\\\\1\\end{bmatrix}} = \\textcolor{#7e22ce}{\\begin{bmatrix}${rev.uBar.toFixed(2)}\\\\${rev.vBar.toFixed(2)}\\\\1\\end{bmatrix}}`} display />
                  </div>
                  <div className="pt-2 border-t border-[#e5decb]">
                    <div className="text-xs font-bold text-[#1d4ed8]">2. Pick Depth Z_C Along Ray</div>
                    <MathTex tex={`\\textcolor{#1d4ed8}{P_C} = \\textcolor{#1d4ed8}{Z_C}\\,\\textcolor{#b45309}{K^{-1}}\\textcolor{#7e22ce}{\\begin{bmatrix}u\\\\v\\\\1\\end{bmatrix}} = \\textcolor{#1d4ed8}{\\begin{bmatrix}${fmt(rev.pc[0], 2)}\\\\${fmt(rev.pc[1], 2)}\\\\${fmt(rev.pc[2], 2)}\\end{bmatrix}}`} display />
                  </div>
                  <div className="pt-2 border-t border-[#e5decb]">
                    <div className="text-xs font-bold text-[#15803d]">3. Camera → World (Transpose R_CWᵀ!)</div>
                    <MathTex tex={`\\textcolor{#15803d}{P_W} = R_{CW}^{\\mathbf{T}}\\,(\\textcolor{#1d4ed8}{P_C} - \\textcolor{#c2410c}{t_{CW}}) = \\textcolor{#15803d}{\\begin{bmatrix}${fmt(rev.pwRec[0], 2)}\\\\${fmt(rev.pwRec[1], 2)}\\\\${fmt(rev.pwRec[2], 2)}\\end{bmatrix}}`} display />
                  </div>
                </div>

                <div className="rounded-2xl border border-[#fdba74] bg-[#fff7ed] p-4 flex items-start gap-2.5 text-xs text-stone-800">
                  <AlertCircle className="w-4 h-4 text-[#c2410c] shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[#9a3412]">Transpose Required (Goodnotes p. 2):</strong> Inverting{' '}
                    <MathTex tex="R_{CW}" /> requires <MathTex tex="R_{CW}^{\mathbf{T}}" />!
                  </div>
                </div>
              </div>
            </div>
          )}

          <WorkedExampleBox
            title="Round-Trip Check: Forward → Reverse"
            knowns={<><MathTex tex="\textcolor{#15803d}{P_W=(-2,-1,0)^T}" />, Figure 8 pose, <MathTex tex="\textcolor{#b45309}{f_x=f_y=320, c_x=320, c_y=240}" />.</>}
            formula={<MathTex tex="\textcolor{#1d4ed8}{P_C} = R_{CW}\textcolor{#15803d}{P_W}+\textcolor{#c2410c}{t_{CW}}, \quad \textcolor{#15803d}{P_W} = R_{CW}^{\mathbf{T}}(\textcolor{#1d4ed8}{P_C}-\textcolor{#c2410c}{t_{CW}})" display />}
            substitution={<MathTex tex="\textcolor{#1d4ed8}{P_C=(1,1,2)^T} \to \textcolor{#7e22ce}{(\bar{u},\bar{v})=(0.5,0.5)} \to \textcolor{#7e22ce}{(u,v)=(480,400)\,\text{px}}" display />}
            check={<>Back-projecting <MathTex tex="(480,400)" /> at <MathTex tex="\textcolor{#1d4ed8}{Z_C=2}" /> recovers <MathTex tex="\textcolor{#15803d}{(-2,-1,0)^T}\;\checkmark" /></>}
          />
        </div>
      )}

      {/* TAB 2: SEPARATED HORIZONTAL & VERTICAL FOV */}
      {mainTab === 'fov' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-[#eae2d0] border border-[#dcd2bc]">
              <button type="button" onClick={() => setFovAxis('horizontal')} className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${fovAxis === 'horizontal' ? 'bg-[#fffefb] text-stone-900 shadow-sm' : 'text-stone-600'}`}>
                Horizontal FOV_x (W={imgW}, f_x={fx}) → {fov.fovXDeg.toFixed(1)}°
              </button>
              <button type="button" onClick={() => setFovAxis('vertical')} className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${fovAxis === 'vertical' ? 'bg-[#fffefb] text-stone-900 shadow-sm' : 'text-stone-600'}`}>
                Vertical FOV_y (H={imgH}, f_y={fy}) → {fov.fovYDeg.toFixed(1)}°
              </button>
            </div>
            <button type="button" onClick={() => { setImgW(640); setImgH(480); setFx(320); setFy(320); setCx(320); setCy(240); }} className="px-3 py-1.5 rounded-xl bg-[#fef3c7] border border-[#f59e0b] text-[#92400e] text-xs font-bold cursor-pointer">
              Reset 640×480 (90° H / 73.74° V)
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 paper-card rounded-2xl overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#e5decb] bg-[#f8f4ea] flex items-center justify-between text-xs">
                <span className="font-bold text-stone-700">
                  Drag <span className="text-[#b45309]">◆ {fovAxis === 'horizontal' ? 'f_x' : 'f_y'}</span> or{' '}
                  <span className="text-[#7e22ce]">● {fovAxis === 'horizontal' ? 'W/2' : 'H/2'}</span>
                </span>
                <span className="font-mono font-bold text-[#b45309]">FOV_{fovAxis === 'horizontal' ? 'x' : 'y'} = {activeFovDeg.toFixed(2)}°</span>
              </div>
              <div className="p-4 bg-[#fdfbf5] select-none">
                <svg ref={fovSvgRef} viewBox={`0 0 ${SVG_W} ${SVG_H}`} onPointerMove={handleFovMove} onPointerUp={() => setDraggingHandle('none')} onPointerLeave={() => setDraggingHandle('none')} className="w-full h-auto rounded-xl bg-[#fffefb] border border-[#e5decb] touch-none">
                  <polygon points={`${eyeX},${eyeY} ${farX},${eyeY - slope * (farX - eyeX)} ${farX},${eyeY + slope * (farX - eyeX)}`} fill="rgba(245, 158, 11, 0.08)" />
                  <line x1={eyeX} y1={eyeY} x2={farX} y2={eyeY - slope * (farX - eyeX)} stroke="#d97706" strokeWidth={1.6} strokeDasharray="5 4" />
                  <line x1={eyeX} y1={eyeY} x2={farX} y2={eyeY + slope * (farX - eyeX)} stroke="#d97706" strokeWidth={1.6} strokeDasharray="5 4" />
                  <polygon points={`${eyeX},${eyeY} ${planeX},${eyeY} ${planeX},${eyeY - halfDimPx}`} fill="rgba(180, 83, 9, 0.10)" />
                  <line x1={eyeX} y1={eyeY} x2={planeX} y2={eyeY} stroke={NOTE_COLORS.intrinsics} strokeWidth={4} />
                  <line x1={planeX} y1={eyeY} x2={planeX} y2={eyeY - halfDimPx} stroke={NOTE_COLORS.image} strokeWidth={4.5} />
                  <line x1={planeX} y1={eyeY} x2={planeX} y2={eyeY + halfDimPx} stroke="#c084fc" strokeWidth={2.5} strokeDasharray="4 3" />
                  <line x1={eyeX} y1={eyeY} x2={planeX} y2={eyeY - halfDimPx} stroke="#334155" strokeWidth={2} />
                  <rect x={planeX - 11} y={eyeY - 11} width={11} height={11} fill="none" stroke="#64748b" strokeWidth={1.4} />
                  <text x={eyeX + 32} y={eyeY - 12} fill="#334155" fontSize={12} fontWeight={700} fontFamily="JetBrains Mono">FOV/2 = {(activeFovDeg / 2).toFixed(1)}°</text>
                  <g onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDraggingHandle('focal'); }} className="cursor-ew-resize">
                    <circle cx={planeX} cy={eyeY} r={9.5} fill={NOTE_COLORS.intrinsics} stroke="#fff" strokeWidth={2.5} />
                    <text x={(eyeX + planeX) / 2 - 22} y={eyeY + 20} fill={NOTE_COLORS.intrinsics} fontSize={12.5} fontWeight={700} fontFamily="JetBrains Mono">◆ {fovAxis === 'horizontal' ? 'f_x' : 'f_y'} = {activeFocal}</text>
                  </g>
                  <g onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDraggingHandle('size'); }} className="cursor-ns-resize">
                    <circle cx={planeX} cy={eyeY - halfDimPx} r={9.5} fill={NOTE_COLORS.image} stroke="#fff" strokeWidth={2.5} />
                    <text x={planeX + 12} y={eyeY - halfDimPx / 2 + 4} fill={NOTE_COLORS.image} fontSize={12.5} fontWeight={700} fontFamily="JetBrains Mono">● {fovAxis === 'horizontal' ? 'W/2' : 'H/2'} = {activeDim / 2}</text>
                  </g>
                  <circle cx={eyeX} cy={eyeY} r={6} fill={NOTE_COLORS.camera} stroke="#fff" strokeWidth={2} />
                </svg>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div className="paper-card rounded-2xl p-5 space-y-3">
                <div className={`rounded-xl p-3 border ${fovAxis === 'horizontal' ? 'bg-[#fef3c7]/50 border-[#b45309]' : 'bg-[#f8f4ea] border-[#e5decb]'}`}>
                  <MathTex tex={`\\text{FOV}_x = 2\\arctan\\!\\left(\\frac{\\textcolor{#7e22ce}{${imgW}}}{2\\cdot\\textcolor{#b45309}{${fx}}}\\right) = \\mathbf{${fov.fovXDeg.toFixed(2)}^\\circ}`} display />
                </div>
                <div className={`rounded-xl p-3 border ${fovAxis === 'vertical' ? 'bg-[#fef3c7]/50 border-[#b45309]' : 'bg-[#f8f4ea] border-[#e5decb]'}`}>
                  <MathTex tex={`\\text{FOV}_y = 2\\arctan\\!\\left(\\frac{\\textcolor{#7e22ce}{${imgH}}}{2\\cdot\\textcolor{#b45309}{${fy}}}\\right) = \\mathbf{${fov.fovYDeg.toFixed(2)}^\\circ}`} display />
                </div>
              </div>
              <div className="paper-card rounded-2xl p-5 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <SliderControl label={<>● <MathTex tex="\textcolor{#7e22ce}{W}" /></>} value={imgW} min={240} max={1280} step={20} unit=" px" accent="image" onChange={(v) => { setImgW(v); setCx(Math.round(v / 2)); }} />
                  <SliderControl label={<>● <MathTex tex="\textcolor{#7e22ce}{H}" /></>} value={imgH} min={240} max={960} step={20} unit=" px" accent="image" onChange={(v) => { setImgH(v); setCy(Math.round(v / 2)); }} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <SliderControl label={<>◆ <MathTex tex="\textcolor{#b45309}{f_x}" /></>} value={fx} min={120} max={800} step={10} unit=" px" accent="intrinsics" onChange={setFx} />
                  <SliderControl label={<>◆ <MathTex tex="\textcolor{#b45309}{f_y}" /></>} value={fy} min={120} max={800} step={10} unit=" px" accent="intrinsics" onChange={setFy} />
                </div>
              </div>
            </div>
          </div>

          <ExpandableDerivation title="Expand: Why does 640×480 with 90° HFOV give 73.74° VFOV?">
            <p>
              With square pixels (<MathTex tex="f_x=f_y=320" />), <MathTex tex="W/2 = 320 \Rightarrow \text{FOV}_x = 90^\circ" />, while{' '}
              <MathTex tex="H/2 = 240 \Rightarrow \text{FOV}_y = 2\arctan(240/320) = 73.74^\circ" />.
            </p>
          </ExpandableDerivation>
        </div>
      )}
    </div>
  );
}
