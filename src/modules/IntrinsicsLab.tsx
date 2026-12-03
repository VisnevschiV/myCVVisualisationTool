import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Sparkles,
  Play,
  Pause,
  SkipForward,
  ArrowLeftRight,
  Monitor,
} from 'lucide-react';
import { MathTex } from '../components/MathTex';
import { SliderControl } from '../components/SliderControl';
import { ExpandableDerivation, NOTE_COLORS, WorkedExampleBox } from '../components/NotebookPrimitives';
import {
  Mat3,
  RAD2DEG,
  Vec3,
  eulerZYXToMat3,
  fmt,
  mat3Transpose,
  mat3Vec,
  vecAdd,
  vecScale,
  vecSub,
} from '../utils/math3d';

type MainTab = 'pipeline' | 'cam_ab' | 'fov';
type DirectionMode = 'forward' | 'reverse';
type FovAxisMode = 'horizontal' | 'vertical';
type ProjectionPreset = 'fov_cam' | 'hw_ex4';

const PRESET_POSES: Record<
  ProjectionPreset,
  {
    label: string;
    R: Mat3;
    t: Vec3;
    pw: Vec3;
    fx: number;
    fy: number;
    cx: number;
    cy: number;
    imgW: number;
    imgH: number;
  }
> = {
  fov_cam: {
    label: 'FOV Camera: P_C=(1,1,2)ᵀ → (480, 400)',
    R: [
      [0, -1, 0],
      [0, 0, -1],
      [1, 0, 0],
    ],
    t: [0, 1, 4],
    pw: [-2, -1, 0],
    fx: 320,
    fy: 320,
    cx: 320,
    cy: 240,
    imgW: 640,
    imgH: 480,
  },
  hw_ex4: {
    label: 'Homework Ex. 4: P_W=(2,5,5)ᵀ → P_C=(5,3,6)ᵀ → (705, 460)',
    R: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    t: [3, -2, 1],
    pw: [2, 5, 5],
    fx: 420,
    fy: 420,
    cx: 355,
    cy: 250,
    imgW: 800,
    imgH: 600,
  },
};

export function IntrinsicsLab() {
  const [mainTab, setMainTab] = useState<MainTab>('pipeline');
  const [direction, setDirection] = useState<DirectionMode>('forward');
  const [activePreset, setActivePreset] = useState<ProjectionPreset>('fov_cam');

  const [imgW, setImgW] = useState(640);
  const [imgH, setImgH] = useState(480);
  const [fx, setFx] = useState(320);
  const [fy, setFy] = useState(320);
  const [cx, setCx] = useState(320);
  const [cy, setCy] = useState(240);
  const [resScale, setResScale] = useState<1 | 2>(1);

  const [pw, setPw] = useState<Vec3>([-2, -1, 0]);
  const [revU, setRevU] = useState(480);
  const [revV, setRevV] = useState(400);
  const [revZc, setRevZc] = useState(2.0);
  const [draggingRayPt, setDraggingRayPt] = useState(false);
  const revSvgRef = useRef<SVGSVGElement | null>(null);

  // Animations for Forward (Steps 1 -> 2 -> 3 -> 4) and Reverse (Depth Z_C ray sweep)
  const [fwdStep, setFwdStep] = useState<1 | 2 | 3 | 4>(4);
  const [fwdPlaying, setFwdPlaying] = useState(false);
  const [raySweeping, setRaySweeping] = useState(false);

  // --- Camera A -> Camera B State ---
  const [abPixelU, setAbPixelU] = useState(420);
  const [abPixelV, setAbPixelV] = useState(210);
  const [abDepthA, setAbDepthA] = useState(2.5);
  const [abYawDeg, setAbYawDeg] = useState(18);
  const [abHasTranslation, setAbHasTranslation] = useState(true);
  const [abSweeping, setAbSweeping] = useState(false);

  // FOV interactive triangle state
  const [fovAxis, setFovAxis] = useState<FovAxisMode>('horizontal');
  const fovSvgRef = useRef<SVGSVGElement | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<'none' | 'focal' | 'size'>('none');

  const pose = PRESET_POSES[activePreset];

  const loadPreset = (key: ProjectionPreset) => {
    const p = PRESET_POSES[key];
    setActivePreset(key);
    setPw([...p.pw] as Vec3);
    setFx(p.fx);
    setFy(p.fy);
    setCx(p.cx);
    setCy(p.cy);
    setImgW(p.imgW);
    setImgH(p.imgH);
    setResScale(1);
    setFwdPlaying(false);
    setFwdStep(4);
  };

  // Forward 4-step auto-advance timer (World->Cam -> Homogeneous MP -> Divide/Normalized -> Pixels)
  useEffect(() => {
    if (!fwdPlaying) return;
    const id = window.setInterval(() => {
      setFwdStep((s) => (s === 4 ? 1 : ((s + 1) as 1 | 2 | 3 | 4)));
    }, 1650);
    return () => window.clearInterval(id);
  }, [fwdPlaying]);

  // Reverse smooth depth Z_C sweep animation along the pixel ray
  useEffect(() => {
    if (!raySweeping) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - t0) / 1000;
      const z = 2.75 + 1.85 * Math.sin(elapsed * 1.4 - Math.PI / 2);
      setRevZc(Number(z.toFixed(2)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [raySweeping]);

  // Camera A -> B depth Z_A sweep animation
  useEffect(() => {
    if (!abSweeping || mainTab !== 'cam_ab') {
      if (abSweeping && mainTab !== 'cam_ab') setAbSweeping(false);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - t0) / 1000;
      const z = 3.5 + 2.4 * Math.sin(elapsed * 1.4 - Math.PI / 2); // 1.1 .. 5.9 m
      setAbDepthA(Number(z.toFixed(2)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [abSweeping, mainTab]);

  // Camera center in World coordinates: t_CW = -R_CW C_W  <=>  C_W = -R_CW^T t_CW
  const camCenterW = useMemo(() => {
    const R_WC = mat3Transpose(pose.R);
    return vecScale(mat3Vec(R_WC, pose.t), -1);
  }, [pose]);

  const fwd = useMemo(() => {
    const pc = vecAdd(mat3Vec(pose.R, pw), pose.t);
    const validZ = pc[2] > 0.1;
    // Homogeneous pixel vector BEFORE perspective divide: K * P_C = M * P_W^h
    const homU = fx * pc[0] + cx * pc[2];
    const homV = fy * pc[1] + cy * pc[2];
    const homW = pc[2];
    const uBar = validZ ? pc[0] / pc[2] : 0;
    const vBar = validZ ? pc[1] / pc[2] : 0;
    const u = validZ ? homU / homW : 0;
    const v = validZ ? homV / homW : 0;
    return { pc, validZ, homU, homV, homW, uBar, vBar, u, v };
  }, [pose, pw, fx, fy, cx, cy]);

  const rev = useMemo(() => {
    const uBar = (revU - cx) / fx;
    const vBar = (revV - cy) / fy;
    const pBar: Vec3 = [uBar, vBar, 1];
    const pc: Vec3 = [revZc * uBar, revZc * vBar, revZc];
    const R_WC = mat3Transpose(pose.R);
    const pcMinusT = vecSub(pc, pose.t);
    const pwRec = mat3Vec(R_WC, pcMinusT);
    return { uBar, vBar, pBar, pc, pcMinusT, pwRec };
  }, [pose, revU, revV, revZc, fx, fy, cx, cy]);

  // Camera A -> Camera B calculation (K_A = K_B = 640x480 with f=320, c=(320,240))
  const camAB = useMemo(() => {
    const fA = 320;
    const cAx = 320;
    const cAy = 240;
    const uBarA = (abPixelU - cAx) / fA;
    const vBarA = (abPixelV - cAy) / fA;
    const PA: Vec3 = [abDepthA * uBarA, abDepthA * vBarA, abDepthA];
    const R_BA = eulerZYXToMat3(0, abYawDeg, 0);
    const t_BA: Vec3 = abHasTranslation ? [-0.9, 0.15, 0.25] : [0, 0, 0];
    const PB = vecAdd(mat3Vec(R_BA, PA), t_BA);
    const valid = PB[2] > 0.15;
    const uB = valid ? cAx + (fA * PB[0]) / PB[2] : 320;
    const vB = valid ? cAy + (fA * PB[1]) / PB[2] : 240;

    // Sample epipolar curve for depths Z_A in [1.0, 6.5] so user sees the motion path!
    const trail: { u: number; v: number; z: number }[] = [];
    for (let z = 1.0; z <= 6.51; z += 0.5) {
      const pA_s: Vec3 = [z * uBarA, z * vBarA, z];
      const pB_s = vecAdd(mat3Vec(R_BA, pA_s), t_BA);
      if (pB_s[2] > 0.15) {
        trail.push({ u: cAx + (fA * pB_s[0]) / pB_s[2], v: cAy + (fA * pB_s[1]) / pB_s[2], z });
      }
    }

    return { uBarA, vBarA, PA, R_BA, t_BA, PB, uB, vB, trail };
  }, [abPixelU, abPixelV, abDepthA, abYawDeg, abHasTranslation]);

  const fov = useMemo(() => {
    const fovXDeg = 2 * Math.atan(imgW / (2 * fx)) * RAD2DEG;
    const fovYDeg = 2 * Math.atan(imgH / (2 * fy)) * RAD2DEG;
    return { fovXDeg, fovYDeg };
  }, [imgW, imgH, fx, fy]);

  const applyResolutionScale = (scale: 1 | 2) => {
    setResScale(scale);
    setImgW(640 * scale);
    setImgH(480 * scale);
    setFx(320 * scale);
    setFy(320 * scale);
    setCx(320 * scale);
    setCy(240 * scale);
  };

  const activeDim = fovAxis === 'horizontal' ? imgW : imgH;
  const activeFocal = fovAxis === 'horizontal' ? fx : fy;
  const activeFovDeg = fovAxis === 'horizontal' ? fov.fovXDeg : fov.fovYDeg;

  const SVG_W = 540;
  const SVG_H = 260;
  const eyeX = 52;
  const eyeY = 130;
  const planeX = eyeX + 55 + ((Math.min(800, activeFocal) - 120) / (800 - 120)) * 235;
  const halfDimPx = 30 + ((Math.min(1280, activeDim) - 240) / (1280 - 240)) * 84;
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
      const dy = Math.max(30, Math.min(114, Math.abs(y - eyeY)));
      const newDim = Math.round((240 + ((dy - 30) / 84) * (1280 - 240)) / 20) * 20;
      if (fovAxis === 'horizontal') {
        setImgW(newDim);
        setCx(Math.round(newDim / 2));
      } else {
        setImgH(newDim);
        setCy(Math.round(newDim / 2));
      }
    }
  };

  const handleRayDrag = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRayPt || !revSvgRef.current) return;
    const rect = revSvgRef.current.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * 500;
    const newZ = Math.max(0.5, Math.min(5.0, +((svgX - 48) / 80).toFixed(2)));
    setRaySweeping(false);
    setRevZc(newZ);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-[#b45309]">
          <Camera className="w-4 h-4" />
          Goodnotes p. 2–3 • World ↔ Camera ↔ Pixel, Camera A → B &amp; FOV
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
          World ↔ Camera ↔ Pixel, Camera A → B &amp; Intrinsics / FOV
        </h2>
      </div>

      {/* Notation Bridge */}
      <div className="paper-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-bold text-[#b45309]">◆ Notation Bridge &amp; Camera Center:</div>
        <div className="text-xs flex flex-wrap items-center gap-4">
          <MathTex tex="\textcolor{#b45309}{\alpha_u = f_x}, \; \textcolor{#b45309}{\alpha_v = f_y}, \; \textcolor{#b45309}{u_0 = c_x}, \; \textcolor{#b45309}{v_0 = c_y}" />
          <MathTex tex="\textcolor{#c2410c}{t_{CW}} = -R_{CW}\,\textcolor{#15803d}{C_W}" />
        </div>
      </div>

      {/* 3 Main Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setMainTab('pipeline')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            mainTab === 'pipeline'
              ? 'bg-[#fffefb] border-[#1d4ed8] shadow-sm ring-2 ring-[#1d4ed8]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900">1. World ↔ Camera ↔ Pixel</div>
          <div className="text-xs text-stone-500 mt-0.5">FOV &amp; HW Ex. 4 presets, separate divide, ray drag</div>
        </button>

        <button
          type="button"
          onClick={() => setMainTab('cam_ab')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            mainTab === 'cam_ab'
              ? 'bg-[#fffefb] border-[#7e22ce] shadow-sm ring-2 ring-[#7e22ce]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <ArrowLeftRight className="w-4 h-4 text-[#7e22ce]" /> 2. Camera A → Camera B
          </div>
          <div className="text-xs text-stone-500 mt-0.5">Back-project Z_A, T_BA, Pure Rotation invariance</div>
        </button>

        <button
          type="button"
          onClick={() => setMainTab('fov')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            mainTab === 'fov'
              ? 'bg-[#fffefb] border-[#b45309] shadow-sm ring-2 ring-[#b45309]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900">3. Horizontal &amp; Vertical FOV</div>
          <div className="text-xs text-stone-500 mt-0.5">Separate W/H triangles, DEG mode, 1× vs 2× res</div>
        </button>
      </div>

      {/* =====================================================================
          TAB 1: FORWARD & REVERSE PIPELINE
         ===================================================================== */}
      {mainTab === 'pipeline' && (
        <div className="space-y-5">
          {/* Direction Toggle + Animation Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-[#eae2d0] border border-[#dcd2bc]">
              <button
                type="button"
                onClick={() => {
                  setRaySweeping(false);
                  setDirection('forward');
                }}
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
                  {fwdPlaying ? 'Pause' : 'Animate 4 Steps'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFwdPlaying(false);
                    setFwdStep((s) => (s === 4 ? 1 : ((s + 1) as 1 | 2 | 3 | 4)));
                  }}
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

          {/* Two Explicit Worked Presets Bar */}
          <div className="paper-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-stone-700">Numerical Projection Presets:</span>
            <div className="flex flex-wrap gap-2">
              {(['fov_cam', 'hw_ex4'] as ProjectionPreset[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => loadPreset(k)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition ${
                    activePreset === k
                      ? 'bg-[#fef3c7] border-[#b45309] text-[#92400e] ring-2 ring-[#b45309]/20'
                      : 'bg-[#f8f4ea] border-[#dfd7c6] text-stone-700 hover:bg-[#fffefb]'
                  }`}
                >
                  <Sparkles className="w-3 h-3 inline mr-1" />
                  {PRESET_POSES[k].label}
                </button>
              ))}
            </div>
          </div>

          {/* FORWARD MODE WITH SEPARATE HOMOGENEOUS PRODUCT & FINAL DIVIDE STEPS */}
          {direction === 'forward' && (
            <div className="space-y-5">
              <div className="paper-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#15803d] uppercase">
                    ■ Input World Point <MathTex tex="\textcolor{#15803d}{P_W}" />
                  </span>
                  <span className="font-mono text-stone-600">
                    Camera center in World: <strong className="text-[#15803d]">C_W = ({fmt(camCenterW[0], 1)}, {fmt(camCenterW[1], 1)}, {fmt(camCenterW[2], 1)})ᵀ</strong>{' '}
                    → <strong className="text-[#c2410c]">t_CW = −R_CW C_W = ({fmt(pose.t[0], 1)}, {fmt(pose.t[1], 1)}, {fmt(pose.t[2], 1)})ᵀ</strong>
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <SliderControl label={<MathTex tex="\textcolor{#15803d}{X_W}" />} value={pw[0]} min={-4} max={6} step={0.5} decimals={1} accent="world" onChange={(v) => setPw([v, pw[1], pw[2]])} />
                  <SliderControl label={<MathTex tex="\textcolor{#15803d}{Y_W}" />} value={pw[1]} min={-4} max={6} step={0.5} decimals={1} accent="world" onChange={(v) => setPw([pw[0], v, pw[2]])} />
                  <SliderControl label={<MathTex tex="\textcolor{#15803d}{Z_W}" />} value={pw[2]} min={-2} max={7} step={0.5} decimals={1} accent="world" onChange={(v) => setPw([pw[0], pw[1], v])} />
                </div>

                {/* Clickable 4-stage pipeline diagram */}
                <svg viewBox="0 0 680 150" style={{ backgroundColor: '#fdfbf5' }} className="w-full h-auto rounded-xl border border-[#e5decb]">
                  <rect x={0} y={0} width={680} height={150} fill="#fdfbf5" />
                  {/* Stage 1 */}
                  <g onClick={() => { setFwdPlaying(false); setFwdStep(1); }} className="cursor-pointer">
                    <rect x={10} y={18} width={148} height={114} rx={10} fill={fwdStep === 1 ? '#dbeafe' : '#fffefb'} stroke={fwdStep === 1 ? NOTE_COLORS.camera : '#dfd7c6'} strokeWidth={fwdStep === 1 ? 2.5 : 1.2} />
                    <text x={20} y={38} fill={NOTE_COLORS.camera} fontSize={10.5} fontWeight={800}>1. World → Camera</text>
                    <text x={20} y={62} fill={NOTE_COLORS.world} fontSize={10.5} fontFamily="JetBrains Mono" fontWeight={700}>P_W=({fmt(pw[0], 1)},{fmt(pw[1], 1)},{fmt(pw[2], 1)})</text>
                    <text x={20} y={84} fill="#64748b" fontSize={10} fontFamily="JetBrains Mono">R_CW P_W + t_CW ↓</text>
                    <text x={20} y={110} fill={NOTE_COLORS.camera} fontSize={11} fontFamily="JetBrains Mono" fontWeight={800}>P_C=({fmt(fwd.pc[0], 1)},{fmt(fwd.pc[1], 1)},{fmt(fwd.pc[2], 1)})</text>
                  </g>
                  <line x1={160} y1={75} x2={178} y2={75} stroke="#94a3b8" strokeWidth={2} />
                  {/* Stage 2: Normalized (u_bar, v_bar) */}
                  <g onClick={() => { setFwdPlaying(false); setFwdStep(2); }} className="cursor-pointer">
                    <rect x={180} y={18} width={152} height={114} rx={10} fill={fwdStep === 2 ? '#f3e8ff' : '#fffefb'} stroke={fwdStep === 2 ? NOTE_COLORS.imageNorm : '#dfd7c6'} strokeWidth={fwdStep === 2 ? 2.5 : 1.2} opacity={fwdStep >= 2 ? 1 : 0.45} />
                    <text x={190} y={38} fill={NOTE_COLORS.imageNorm} fontSize={10.5} fontWeight={800}>2. Normalized (Z=1)</text>
                    <text x={190} y={64} fill="#64748b" fontSize={10} fontFamily="JetBrains Mono">ū = X_C/Z_C, v̄ = Y_C/Z_C</text>
                    <text x={190} y={96} fill={NOTE_COLORS.imageNorm} fontSize={11} fontFamily="JetBrains Mono" fontWeight={800}>(ū,v̄)=({fwd.uBar.toFixed(2)},{fwd.vBar.toFixed(2)})</text>
                    <text x={190} y={118} fill="#78716c" fontSize={9.5}>dimensionless ray</text>
                  </g>
                  <line x1={334} y1={75} x2={352} y2={75} stroke="#94a3b8" strokeWidth={2} />
                  {/* Stage 3: Homogeneous MP_W^h BEFORE divide */}
                  <g onClick={() => { setFwdPlaying(false); setFwdStep(3); }} className="cursor-pointer">
                    <rect x={354} y={18} width={158} height={114} rx={10} fill={fwdStep === 3 ? '#fef3c7' : '#fffefb'} stroke={fwdStep === 3 ? NOTE_COLORS.intrinsics : '#dfd7c6'} strokeWidth={fwdStep === 3 ? 2.5 : 1.2} opacity={fwdStep >= 3 ? 1 : 0.45} />
                    <text x={364} y={38} fill={NOTE_COLORS.intrinsics} fontSize={10.5} fontWeight={800}>3. Homogeneous M·P_Wʰ</text>
                    <text x={364} y={62} fill="#64748b" fontSize={10} fontFamily="JetBrains Mono">K · P_C (BEFORE ÷ λ)</text>
                    <text x={364} y={92} fill={NOTE_COLORS.intrinsics} fontSize={10.5} fontFamily="JetBrains Mono" fontWeight={800}>({fwd.homU.toFixed(0)}, {fwd.homV.toFixed(0)}, {fwd.homW.toFixed(1)})ᵀ</text>
                    <text x={364} y={118} fill="#92400e" fontSize={9.5}>scale λ = Z_C = {fwd.homW.toFixed(1)}</text>
                  </g>
                  <line x1={514} y1={75} x2={532} y2={75} stroke="#94a3b8" strokeWidth={2} />
                  {/* Stage 4: Final divide -> Pixels */}
                  <g onClick={() => { setFwdPlaying(false); setFwdStep(4); }} className="cursor-pointer">
                    <rect x={534} y={18} width={136} height={114} rx={10} fill={fwdStep === 4 ? '#f3e8ff' : '#fffefb'} stroke={fwdStep === 4 ? NOTE_COLORS.image : '#dfd7c6'} strokeWidth={fwdStep === 4 ? 2.5 : 1.2} opacity={fwdStep >= 4 ? 1 : 0.45} />
                    <text x={544} y={38} fill={NOTE_COLORS.image} fontSize={10.5} fontWeight={800}>4. Final Divide ÷ Z_C</text>
                    <text x={544} y={64} fill="#64748b" fontSize={10} fontFamily="JetBrains Mono">÷ {fwd.homW.toFixed(1)} → Pixels</text>
                    <text x={544} y={96} fill={NOTE_COLORS.image} fontSize={12} fontFamily="JetBrains Mono" fontWeight={800}>({fwd.u.toFixed(1)}, {fwd.v.toFixed(1)})</text>
                    <text x={544} y={118} fill="#6b21a8" fontSize={9.5} fontWeight={700}>● image pixels (px)</text>
                  </g>
                </svg>
              </div>

              {/* 4 Clickable Formula Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div onClick={() => { setFwdPlaying(false); setFwdStep(1); }} className={`paper-card rounded-2xl p-4 space-y-2 border-t-4 border-t-[#1d4ed8] cursor-pointer ${fwdStep === 1 ? 'ring-2 ring-[#1d4ed8]/30' : ''}`}>
                  <div className="text-xs font-bold text-[#1d4ed8]">1. World → Camera</div>
                  <MathTex tex="\textcolor{#1d4ed8}{P_C} = R_{CW}\textcolor{#15803d}{P_W} + \textcolor{#c2410c}{t_{CW}}" display />
                  <MathTex tex={`\\textcolor{#1d4ed8}{P_C} = \\begin{bmatrix}${fmt(fwd.pc[0], 1)}\\\\${fmt(fwd.pc[1], 1)}\\\\${fmt(fwd.pc[2], 1)}\\end{bmatrix}`} display />
                </div>

                <div onClick={() => { setFwdPlaying(false); setFwdStep(2); }} className={`paper-card rounded-2xl p-4 space-y-2 border-t-4 border-t-[#9333ea] cursor-pointer ${fwdStep === 2 ? 'ring-2 ring-[#9333ea]/30' : ''}`}>
                  <div className="text-xs font-bold text-[#9333ea]">2. Normalized Plane</div>
                  <MathTex tex="\textcolor{#9333ea}{\bar{u}} = \frac{X_C}{Z_C},\; \textcolor{#9333ea}{\bar{v}} = \frac{Y_C}{Z_C}" display />
                  <MathTex tex={`(\\bar{u},\\bar{v}) = (${fwd.uBar.toFixed(3)},\\,${fwd.vBar.toFixed(3)})`} display />
                </div>

                <div onClick={() => { setFwdPlaying(false); setFwdStep(3); }} className={`paper-card rounded-2xl p-4 space-y-2 border-t-4 border-t-[#b45309] cursor-pointer ${fwdStep === 3 ? 'ring-2 ring-[#b45309]/30' : ''}`}>
                  <div className="text-xs font-bold text-[#b45309]">3. Homogeneous M·P_Wʰ</div>
                  <MathTex tex="M P_W^h = \textcolor{#b45309}{K}\textcolor{#1d4ed8}{P_C}" display />
                  <MathTex tex={`\\begin{bmatrix}${fwd.homU.toFixed(0)}\\\\${fwd.homV.toFixed(0)}\\\\${fwd.homW.toFixed(1)}\\end{bmatrix}`} display />
                </div>

                <div onClick={() => { setFwdPlaying(false); setFwdStep(4); }} className={`paper-card rounded-2xl p-4 space-y-2 border-t-4 border-t-[#7e22ce] cursor-pointer ${fwdStep === 4 ? 'ring-2 ring-[#7e22ce]/30' : ''}`}>
                  <div className="text-xs font-bold text-[#7e22ce]">4. Final Divide → Pixels</div>
                  <MathTex tex="(u,v) = \left(\frac{\lambda u}{\lambda},\frac{\lambda v}{\lambda}\right)" display />
                  <MathTex tex={`\\textcolor{#7e22ce}{(u,v) = (${fwd.u.toFixed(1)},\\,${fwd.v.toFixed(1)})\\,\\text{px}}`} display />
                </div>
              </div>
            </div>
          )}

          {/* REVERSE MODE WITH DRAGGABLE POINT ALONG THE RAY */}
          {direction === 'reverse' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 paper-card rounded-2xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#e5decb] bg-[#f8f4ea] flex items-center justify-between text-xs">
                  <span className="font-bold text-stone-800">
                    Drag the blue point <MathTex tex="\textcolor{#1d4ed8}{P_C}" /> directly along the ray — pixel stays fixed!
                  </span>
                  <span className="font-mono font-bold text-[#1d4ed8]">▲ Z_C = {revZc.toFixed(2)}</span>
                </div>
                <div className="p-4 bg-[#fdfbf5] select-none">
                  <svg
                    ref={revSvgRef}
                    viewBox="0 0 500 245"
                    style={{ backgroundColor: '#fffefb' }}
                    onPointerMove={handleRayDrag}
                    onPointerUp={() => setDraggingRayPt(false)}
                    onPointerLeave={() => setDraggingRayPt(false)}
                    className="w-full h-auto rounded-xl border border-[#e5decb] touch-none"
                  >
                    <rect x={0} y={0} width={500} height={245} fill="#fffefb" />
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
                          <line x1={z1X} y1={24} x2={z1X} y2={220} stroke={NOTE_COLORS.imageNorm} strokeWidth={2} strokeDasharray="4 3" opacity={0.65} />
                          <text x={z1X - 42} y={18} fill={NOTE_COLORS.imageNorm} fontSize={10.5} fontWeight={700}>Z_C = 1 (Normalized)</text>
                          <line x1={camX} y1={camY} x2={farRayX} y2={farRayY} stroke={NOTE_COLORS.image} strokeWidth={2.6} opacity={0.85} />
                          <circle cx={z1X} cy={pBarY} r={5.5} fill={NOTE_COLORS.image} stroke="#fff" strokeWidth={1.5} />
                          <text x={z1X + 8} y={pBarY + (raySlopeY >= 0 ? 15 : -8)} fill={NOTE_COLORS.image} fontSize={10.5} fontWeight={700} fontFamily="JetBrains Mono">
                            ● p̄=({rev.uBar.toFixed(2)}, {rev.vBar.toFixed(2)}, 1)
                          </text>
                          <line x1={ptX} y1={camY} x2={ptX} y2={ptY} stroke={NOTE_COLORS.camera} strokeWidth={1.8} strokeDasharray="3 3" />
                          <g
                            onPointerDown={(e) => {
                              e.currentTarget.setPointerCapture(e.pointerId);
                              setDraggingRayPt(true);
                            }}
                            className="cursor-ew-resize"
                          >
                            <circle cx={ptX} cy={ptY} r={11} fill={NOTE_COLORS.camera} stroke="#ffffff" strokeWidth={2.5} />
                            <text x={Math.min(325, ptX - 18)} y={ptY + (raySlopeY >= 0 ? 24 : -16)} fill={NOTE_COLORS.camera} fontSize={11.5} fontWeight={700} fontFamily="JetBrains Mono">
                              ▲ P_C=({fmt(rev.pc[0], 2)}, {fmt(rev.pc[1], 2)}, {fmt(rev.pc[2], 1)})
                            </text>
                          </g>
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
                    <strong className="text-[#9a3412]">Transpose Required:</strong> Since <MathTex tex="R_{CW}^{-1} = R_{CW}^T" />,
                    going back from Camera to World always uses <MathTex tex="P_W = R_{CW}^T(P_C - t_{CW})" />.
                  </div>
                </div>
              </div>
            </div>
          )}

          <WorkedExampleBox
            title={
              activePreset === 'fov_cam'
                ? 'Worked Example — FOV Camera Projection: P_C=(1,1,2)ᵀ → (480, 400)'
                : 'Worked Example — Homework Ex. 4: P_W=(2,5,5)ᵀ → (705, 460)'
            }
            knowns={
              activePreset === 'fov_cam' ? (
                <>
                  <MathTex tex="\textcolor{#15803d}{P_W=(-2,-1,0)^T}" /> with Figure 8 pose giving{' '}
                  <MathTex tex="\textcolor{#1d4ed8}{P_C=(1,1,2)^T}" />; <MathTex tex="\textcolor{#b45309}{f_x=f_y=320,\; c_x=320,\; c_y=240}" />.
                </>
              ) : (
                <>
                  <MathTex tex="\textcolor{#15803d}{P_W=(2,5,5)^T}" />, pose giving{' '}
                  <MathTex tex="\textcolor{#1d4ed8}{P_C=(5,3,6)^T}" />, and <MathTex tex="\textcolor{#b45309}{f_x=f_y=420,\; c_x=355,\; c_y=250}" />.
                </>
              )
            }
            formula={
              <MathTex tex="\textcolor{#1d4ed8}{P_C}=R_{CW}\textcolor{#15803d}{P_W}+\textcolor{#c2410c}{t_{CW}}, \quad M P_W^h = \textcolor{#b45309}{K}\textcolor{#1d4ed8}{P_C} = \begin{bmatrix}\lambda u\\\lambda v\\\lambda\end{bmatrix} \xrightarrow{\div \lambda} \textcolor{#7e22ce}{(u, v)}" display />
            }
            substitution={
              activePreset === 'fov_cam' ? (
                <MathTex tex="M P_W^h = \begin{bmatrix}320(1)+320(2)\\320(1)+240(2)\\2\end{bmatrix} = \begin{bmatrix}960\\800\\2\end{bmatrix} \xrightarrow{\div 2} \textcolor{#7e22ce}{\mathbf{(480,\; 400)}\,\text{px}}" display />
              ) : (
                <MathTex tex="M P_W^h = \begin{bmatrix}420(5)+355(6)\\420(3)+250(6)\\6\end{bmatrix} = \begin{bmatrix}4230\\2760\\6\end{bmatrix} \xrightarrow{\div 6} \textcolor{#7e22ce}{\mathbf{(705,\; 460)}\,\text{px}}" display />
              )
            }
            check={
              activePreset === 'fov_cam' ? (
                <>Normalized coords <MathTex tex="(\bar{u},\bar{v})=(1/2, 1/2)=(0.5, 0.5)" /> → <MathTex tex="320+320(0.5)=480" />, <MathTex tex="240+320(0.5)=400\;\checkmark" /></>
              ) : (
                <>Normalized coords <MathTex tex="(\bar{u},\bar{v})=(5/6, 3/6)" /> → <MathTex tex="355+420(5/6)=705" />, <MathTex tex="250+420(0.5)=460\;\checkmark" /></>
              )
            }
          />
        </div>
      )}

      {/* =====================================================================
          TAB 2: CAMERA A -> CAMERA B (TRANSLATION vs PURE ROTATION!)
         ===================================================================== */}
      {mainTab === 'cam_ab' && (
        <div className="space-y-5">
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Camera A → Camera B: Why Pure Rotation Cancels Depth <MathTex tex="Z_A" />!
                </h3>
                <p className="text-xs text-stone-600 mt-0.5">
                  Start from pixel <MathTex tex="\textcolor{#7e22ce}{p_A}" />, back-project with assumed depth{' '}
                  <MathTex tex="\textcolor{#1d4ed8}{Z_A}" />, apply <MathTex tex="T_{BA} = T_{BW} T_{AW}^{-1}" />, and project into Camera B.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-1 rounded-xl bg-[#eae2d0] border border-[#dcd2bc]">
                  <button
                    type="button"
                    onClick={() => setAbHasTranslation(true)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      abHasTranslation ? 'bg-[#ffedd5] text-[#c2410c] shadow-xs' : 'text-stone-600'
                    }`}
                  >
                    Translation ON (t_BA ≠ 0)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAbHasTranslation(false)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      !abHasTranslation ? 'bg-[#dcfce7] text-[#15803d] shadow-xs' : 'text-stone-600'
                    }`}
                  >
                    Pure Rotation (t_BA = 0)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setAbSweeping((s) => !s)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    abSweeping ? 'bg-[#b45309] text-white' : 'bg-[#7e22ce] hover:bg-[#6b21a8] text-white'
                  }`}
                >
                  {abSweeping ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                  {abSweeping ? 'Pause Z_A Sweep' : 'Animate Depth Z_A'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left: Side-by-side Image A & Image B */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl paper-inset p-3 space-y-2">
                  <div className="text-xs font-bold text-[#7e22ce] flex items-center justify-between">
                    <span>Camera A Image (Fixed Pixel)</span>
                    <span className="font-mono">({abPixelU}, {abPixelV}) px</span>
                  </div>
                  <svg viewBox="0 0 320 240" style={{ backgroundColor: '#fffefb' }} className="w-full h-auto rounded-lg border border-[#e5decb]">
                    <rect x={0} y={0} width={320} height={240} fill="#fffefb" />
                    <line x1={160} y1={0} x2={160} y2={240} stroke="#eee7d8" strokeDasharray="4 4" />
                    <line x1={0} y1={120} x2={320} y2={120} stroke="#eee7d8" strokeDasharray="4 4" />
                    <circle cx={abPixelU / 2} cy={abPixelV / 2} r={7} fill={NOTE_COLORS.image} stroke="#fffefb" strokeWidth={2} />
                    <text x={Math.min(220, abPixelU / 2 + 10)} y={abPixelV / 2 + 4} fill={NOTE_COLORS.image} fontSize={11} fontWeight={800} fontFamily="JetBrains Mono">
                      ● p_A
                    </text>
                  </svg>
                </div>

                <div className="rounded-xl paper-inset p-3 space-y-2">
                  <div className="text-xs font-bold text-[#1d4ed8] flex items-center justify-between">
                    <span>Camera B Prediction</span>
                    <span className="font-mono">({camAB.uB.toFixed(1)}, {camAB.vB.toFixed(1)}) px</span>
                  </div>
                  <svg viewBox="0 0 320 240" style={{ backgroundColor: '#fffefb' }} className="w-full h-auto rounded-lg border border-[#e5decb]">
                    <rect x={0} y={0} width={320} height={240} fill="#fffefb" />
                    <line x1={160} y1={0} x2={160} y2={240} stroke="#eee7d8" strokeDasharray="4 4" />
                    <line x1={0} y1={120} x2={320} y2={120} stroke="#eee7d8" strokeDasharray="4 4" />
                    {/* Epipolar trail as Z_A varies */}
                    {abHasTranslation && camAB.trail.length >= 2 && (
                      <polyline
                        points={camAB.trail.map((pt) => `${pt.u / 2},${pt.v / 2}`).join(' ')}
                        fill="none"
                        stroke={NOTE_COLORS.translation}
                        strokeWidth={2.2}
                        strokeDasharray="4 3"
                      />
                    )}
                    <circle
                      cx={Math.max(10, Math.min(310, camAB.uB / 2))}
                      cy={Math.max(10, Math.min(230, camAB.vB / 2))}
                      r={7.5}
                      fill={abHasTranslation ? NOTE_COLORS.translation : '#15803d'}
                      stroke="#fffefb"
                      strokeWidth={2}
                    />
                    <text x={12} y={226} fill={abHasTranslation ? '#9a3412' : '#15803d'} fontSize={10.5} fontWeight={800}>
                      {abHasTranslation
                        ? 'Translation ON: changing Z_A moves p_B along epipolar line!'
                        : 'Pure Rotation: p_B is LOCKED — independent of depth Z_A!'}
                    </text>
                  </svg>
                </div>
              </div>

              {/* Right: Sliders & Equations */}
              <div className="lg:col-span-5 space-y-3.5">
                <SliderControl
                  label={<>Assumed Depth in A: <MathTex tex="\textcolor{#1d4ed8}{Z_A}" /></>}
                  value={abDepthA}
                  min={1.0}
                  max={6.0}
                  step={0.1}
                  decimals={1}
                  unit=" m"
                  accent="camera"
                  onChange={(v) => {
                    setAbSweeping(false);
                    setAbDepthA(v);
                  }}
                />
                <SliderControl
                  label={<>Relative Yaw <MathTex tex="R_{BA}" /></>}
                  value={abYawDeg}
                  min={-30}
                  max={30}
                  step={2}
                  unit="°"
                  accent="image"
                  onChange={setAbYawDeg}
                />
                <div className="grid grid-cols-2 gap-3">
                  <SliderControl label="p_A u" value={abPixelU} min={120} max={520} step={10} unit=" px" accent="image" onChange={setAbPixelU} />
                  <SliderControl label="p_A v" value={abPixelV} min={80} max={400} step={10} unit=" px" accent="image" onChange={setAbPixelV} />
                </div>

                <div className="rounded-xl paper-inset p-3.5 space-y-2 text-xs">
                  <MathTex tex="T_{BA} = T_{BW} T_{AW}^{-1}, \qquad \textcolor{#1d4ed8}{P_B} = R_{BA}\big(\textcolor{#1d4ed8}{Z_A}\textcolor{#b45309}{K_A^{-1}}\textcolor{#7e22ce}{p_A}\big) + \textcolor{#c2410c}{t_{BA}}" display />
                  {!abHasTranslation && (
                    <div className="rounded-lg bg-[#dcfce7] border border-[#86efac] p-2.5 text-[#15803d]">
                      <MathTex tex="\textcolor{#7e22ce}{p_B} \sim \textcolor{#b45309}{K_B}\,R_{BA}\,\textcolor{#b45309}{K_A^{-1}}\,\textcolor{#7e22ce}{p_A} \quad (\text{pure-rotation homography!})" display />
                    </div>
                  )}
                  <div className="font-mono text-[11px] text-stone-700">
                    P_A = ({fmt(camAB.PA[0], 2)}, {fmt(camAB.PA[1], 2)}, {fmt(camAB.PA[2], 2)}) → P_B = ({fmt(camAB.PB[0], 2)}, {fmt(camAB.PB[1], 2)}, {fmt(camAB.PB[2], 2)}) →{' '}
                    <strong className="text-[#7e22ce]">p_B = ({camAB.uB.toFixed(1)}, {camAB.vB.toFixed(1)}) px</strong>
                  </div>
                </div>
              </div>
            </div>

            <ExpandableDerivation title="Expand: Rotation-Only Derivation (Why Z_A cancels out when t_BA = 0)">
              <p>
                Back-projecting pixel <MathTex tex="p_A" /> at depth <MathTex tex="Z_A" /> gives{' '}
                <MathTex tex="P_A = Z_A K_A^{-1} p_A" />. When <MathTex tex="t_{BA} = 0" />, rotating into Camera B gives:
              </p>
              <MathTex tex="P_B = R_{BA} P_A = Z_A\, R_{BA} K_A^{-1} p_A \implies \lambda_B p_B = K_B P_B = Z_A \big(K_B R_{BA} K_A^{-1}\big) p_A" display />
              <p>
                Because homogeneous pixel vectors are defined up to an arbitrary nonzero scalar, the scalar depth{' '}
                <MathTex tex="Z_A" /> cancels completely when dividing by the 3rd component — leaving the{' '}
                <strong>panorama / pure-rotation homography</strong> <MathTex tex="p_B \sim K_B R_{BA} K_A^{-1} p_A" />!
              </p>
            </ExpandableDerivation>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: SEPARATED HORIZONTAL & VERTICAL FOV + RESOLUTION TOGGLE
         ===================================================================== */}
      {mainTab === 'fov' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-[#eae2d0] border border-[#dcd2bc]">
              <button type="button" onClick={() => setFovAxis('horizontal')} className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${fovAxis === 'horizontal' ? 'bg-[#fffefb] text-stone-900 shadow-sm' : 'text-stone-600'}`}>
                Horizontal FOV_x (Width W={imgW}, f_x={fx}) → {fov.fovXDeg.toFixed(2)}°
              </button>
              <button type="button" onClick={() => setFovAxis('vertical')} className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${fovAxis === 'vertical' ? 'bg-[#fffefb] text-stone-900 shadow-sm' : 'text-stone-600'}`}>
                Vertical FOV_y (Height H={imgH}, f_y={fy}) → {fov.fovYDeg.toFixed(2)}°
              </button>
            </div>

            {/* Same-Sensor Resolution Toggle (1x vs 2x) */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-stone-600 inline-flex items-center gap-1">
                <Monitor className="w-3.5 h-3.5 text-[#b45309]" /> Same Physical Sensor:
              </span>
              <div className="inline-flex p-0.5 rounded-xl bg-[#eae2d0] border border-[#dcd2bc]">
                <button
                  type="button"
                  onClick={() => applyResolutionScale(1)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    resScale === 1 ? 'bg-[#fef3c7] text-[#92400e]' : 'text-stone-600'
                  }`}
                >
                  1× (640×480)
                </button>
                <button
                  type="button"
                  onClick={() => applyResolutionScale(2)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    resScale === 2 ? 'bg-[#fef3c7] text-[#92400e]' : 'text-stone-600'
                  }`}
                >
                  2× (1280×960)
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-4">
              {/* Interactive Primary Half-Angle Triangle */}
              <div className="paper-card rounded-2xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#e5decb] bg-[#f8f4ea] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-stone-700">
                    Drag <span className="text-[#b45309]">◆ {fovAxis === 'horizontal' ? 'f_x' : 'f_y'}</span> or{' '}
                    <span className="text-[#7e22ce]">● {fovAxis === 'horizontal' ? 'W/2 (Width!)' : 'H/2 (Height!)'}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#dcfce7] text-[#15803d] font-mono text-[10px] font-bold">
                      Calculator Mode: DEG
                    </span>
                    <span className="font-mono font-bold text-[#b45309]">
                      FOV_{fovAxis === 'horizontal' ? 'x' : 'y'} = {activeFovDeg.toFixed(2)}°
                    </span>
                  </div>
                </div>
                <div className="p-4 bg-[#fdfbf5] select-none">
                  <svg ref={fovSvgRef} viewBox={`0 0 ${SVG_W} ${SVG_H}`} style={{ backgroundColor: '#fffefb' }} onPointerMove={handleFovMove} onPointerUp={() => setDraggingHandle('none')} onPointerLeave={() => setDraggingHandle('none')} className="w-full h-auto rounded-xl border border-[#e5decb] touch-none">
                    <rect x={0} y={0} width={SVG_W} height={SVG_H} fill="#fffefb" />
                    <polygon points={`${eyeX},${eyeY} ${farX},${eyeY - slope * (farX - eyeX)} ${farX},${eyeY + slope * (farX - eyeX)}`} fill="rgba(245, 158, 11, 0.08)" />
                    <line x1={eyeX} y1={eyeY} x2={farX} y2={eyeY - slope * (farX - eyeX)} stroke="#d97706" strokeWidth={1.6} strokeDasharray="5 4" />
                    <line x1={eyeX} y1={eyeY} x2={farX} y2={eyeY + slope * (farX - eyeX)} stroke="#d97706" strokeWidth={1.6} strokeDasharray="5 4" />
                    <polygon points={`${eyeX},${eyeY} ${planeX},${eyeY} ${planeX},${eyeY - halfDimPx}`} fill="rgba(180, 83, 9, 0.12)" />
                    <line x1={eyeX} y1={eyeY} x2={planeX} y2={eyeY} stroke={NOTE_COLORS.intrinsics} strokeWidth={4} />
                    <line x1={planeX} y1={eyeY} x2={planeX} y2={eyeY - halfDimPx} stroke={NOTE_COLORS.image} strokeWidth={4.5} />
                    <line x1={planeX} y1={eyeY} x2={planeX} y2={eyeY + halfDimPx} stroke="#c084fc" strokeWidth={2.5} strokeDasharray="4 3" />
                    <line x1={eyeX} y1={eyeY} x2={planeX} y2={eyeY - halfDimPx} stroke="#334155" strokeWidth={2} />
                    <rect x={planeX - 11} y={eyeY - 11} width={11} height={11} fill="none" stroke="#64748b" strokeWidth={1.4} />
                    <text x={eyeX + 32} y={eyeY - 12} fill="#334155" fontSize={12} fontWeight={700} fontFamily="JetBrains Mono">FOV/2 = {(activeFovDeg / 2).toFixed(2)}°</text>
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

              {/* Separate Companion Half-Angle Triangles Side-by-Side (Always Shows BOTH W and H!) */}
              <div className="grid grid-cols-2 gap-3">
                <div onClick={() => setFovAxis('horizontal')} className={`paper-card rounded-xl p-3 cursor-pointer border ${fovAxis === 'horizontal' ? 'border-[#b45309] bg-[#fef9e7]' : 'border-[#e5decb]'}`}>
                  <div className="text-[11px] font-bold text-[#b45309] mb-1">Horizontal Triangle (Top View · uses Width W)</div>
                  <svg viewBox="0 0 210 85" style={{ backgroundColor: '#fffefb' }} className="w-full h-auto rounded border border-[#ece5d5]">
                    <rect x={0} y={0} width={210} height={85} fill="#fffefb" />
                    <polygon points="22,68 152,68 152,18" fill="rgba(180,83,9,0.12)" stroke="#334155" strokeWidth={1.5} />
                    <line x1={22} y1={68} x2={152} y2={68} stroke={NOTE_COLORS.intrinsics} strokeWidth={3} />
                    <line x1={152} y1={68} x2={152} y2={18} stroke={NOTE_COLORS.image} strokeWidth={3} />
                    <text x={72} y={80} fill={NOTE_COLORS.intrinsics} fontSize={10} fontWeight={700} fontFamily="JetBrains Mono">f_x={fx}</text>
                    <text x={156} y={46} fill={NOTE_COLORS.image} fontSize={10} fontWeight={700} fontFamily="JetBrains Mono">W/2={imgW / 2}</text>
                    <text x={44} y={62} fill="#334155" fontSize={9.5} fontWeight={700}>{(fov.fovXDeg / 2).toFixed(1)}°</text>
                  </svg>
                </div>
                <div onClick={() => setFovAxis('vertical')} className={`paper-card rounded-xl p-3 cursor-pointer border ${fovAxis === 'vertical' ? 'border-[#b45309] bg-[#fef9e7]' : 'border-[#e5decb]'}`}>
                  <div className="text-[11px] font-bold text-[#b45309] mb-1">Vertical Triangle (Side View · uses Height H)</div>
                  <svg viewBox="0 0 210 85" style={{ backgroundColor: '#fffefb' }} className="w-full h-auto rounded border border-[#ece5d5]">
                    <rect x={0} y={0} width={210} height={85} fill="#fffefb" />
                    <polygon points="22,68 152,68 152,30" fill="rgba(126,34,206,0.10)" stroke="#334155" strokeWidth={1.5} />
                    <line x1={22} y1={68} x2={152} y2={68} stroke={NOTE_COLORS.intrinsics} strokeWidth={3} />
                    <line x1={152} y1={68} x2={152} y2={30} stroke={NOTE_COLORS.image} strokeWidth={3} />
                    <text x={72} y={80} fill={NOTE_COLORS.intrinsics} fontSize={10} fontWeight={700} fontFamily="JetBrains Mono">f_y={fy}</text>
                    <text x={156} y={52} fill={NOTE_COLORS.image} fontSize={10} fontWeight={700} fontFamily="JetBrains Mono">H/2={imgH / 2}</text>
                    <text x={44} y={62} fill="#334155" fontSize={9.5} fontWeight={700}>{(fov.fovYDeg / 2).toFixed(1)}°</text>
                  </svg>
                </div>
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
                <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-3 text-xs text-stone-800 space-y-1">
                  <div className="font-bold text-[#15803d]">Same Full Sensor Rescaling ({resScale}× Resolution):</div>
                  <div className="font-mono text-[11px]">
                    Resolution: <strong>{imgW}×{imgH}</strong> • K: f_x={fx}, f_y={fy}, (c_x,c_y)=({cx},{cy})
                  </div>
                  <div className="text-[11px] text-stone-600">
                    Physical focal length = <strong>4.0 mm</strong> (fixed) &amp; FOV = <strong>{fov.fovXDeg.toFixed(2)}° × {fov.fovYDeg.toFixed(2)}°</strong> (fixed!). Doubling pixel resolution doubles <MathTex tex="f_x,f_y,c_x,c_y" /> under coordinate rescaling, so ratios <MathTex tex="W/(2f_x)" /> and <MathTex tex="H/(2f_y)" /> stay identical!
                  </div>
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

          <WorkedExampleBox
            title="Worked Example: 640×480 Camera With Horizontal FOV_x = 90°"
            knowns={
              <>
                <MathTex tex="W = 640,\; H = 480" />, <MathTex tex="\text{FOV}_x = 90^\circ" />, centered principal
                point, square pixels (<MathTex tex="f_x = f_y" />), zero skew.
              </>
            }
            formula={
              <MathTex tex="\textcolor{#b45309}{f_x} = \frac{\textcolor{#7e22ce}{W}}{2\tan(\text{FOV}_x/2)}, \qquad \text{FOV}_y = 2\arctan\!\left(\frac{\textcolor{#7e22ce}{H}}{2\textcolor{#b45309}{f_y}}\right)" display />
            }
            substitution={
              <MathTex tex="f_x = \frac{640}{2\tan(45^\circ)} = 320\,\text{px} \implies f_y = 320,\; (c_x,c_y)=(320,240), \quad \text{FOV}_y = 2\arctan\!\left(\frac{480}{640}\right) \approx \mathbf{73.74^\circ}" display />
            }
            check={
              <>
                Horizontal uses <strong>width W = 640</strong> (wider side → larger 90° angle); vertical uses{' '}
                <strong>height H = 480</strong> (narrower side → 73.74°). Make sure your calculator is in{' '}
                <strong>DEG mode</strong> (in RAD mode <MathTex tex="2\arctan(0.75) \approx 1.287\text{ rad}" />)!
              </>
            }
          />
        </div>
      )}
    </div>
  );
}
