import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Compass, ArrowLeftRight, Play, Pause, SkipForward } from 'lucide-react';
import {
  OrbitCamera,
  Vec3,
  cleanZero,
  drawCanvasArrow,
  eulerZYXToMat3,
  fmt,
  mat3Col,
  mat3Mul,
  mat3Row,
  mat3Transpose,
  mat3Vec,
  projectOrbit,
  vecAdd,
  vecScale,
  vecSub,
} from '../utils/math3d';
import { MathTex } from '../components/MathTex';
import { SliderControl } from '../components/SliderControl';
import { ExpandableDerivation, NOTE_COLORS, WorkedExampleBox } from '../components/NotebookPrimitives';

interface FrameAngles {
  roll: number;
  pitch: number;
  yaw: number;
}

type ArrowFrameMode = 'world' | 'camera';
type HighlightTarget =
  | { kind: 'none' }
  | { kind: 'worldAxis'; idx: 0 | 1 | 2 }
  | { kind: 'camAxis'; idx: 0 | 1 | 2 }
  | { kind: 'translation' };

// 5-Stage Guided Animation Story:
// 1: Pick [1,0,0]_W (X_W) -> glide to Camera C -> project onto Xc,Yc,Zc -> fill Col 1 of R_CW
// 2: Pick [0,1,0]_W (Y_W) -> glide to Camera C -> project onto Xc,Yc,Zc -> fill Col 2 of R_CW
// 3: Pick [0,0,1]_W (Z_W) -> glide to Camera C -> project onto Xc,Yc,Zc -> fill Col 3 of R_CW
// 4: Grow orange arrow C -> W, walk along Camera axes Xc->Yc->Zc -> fill Col 4 (_C t_CW)
// 5: Full assembled 4x4 T_CW transform ready!
type AnimStage = 1 | 2 | 3 | 4 | 5;

const AXIS_NAMES = ['X', 'Y', 'Z'] as const;
const UNIT_VECS = ['[1, 0, 0]ᵀ', '[0, 1, 0]ᵀ', '[0, 0, 1]ᵀ'] as const;

const STAGE_LABELS: Record<AnimStage, { short: string; title: string }> = {
  1: { short: '1. Pick X_W [1,0,0]', title: 'Rotation Col 1: Pick [1,0,0] on World X_W → read in Camera {C}' },
  2: { short: '2. Pick Y_W [0,1,0]', title: 'Rotation Col 2: Pick [0,1,0] on World Y_W → read in Camera {C}' },
  3: { short: '3. Pick Z_W [0,0,1]', title: 'Rotation Col 3: Pick [0,0,1] on World Z_W → read in Camera {C}' },
  4: { short: '4. Find _C t_CW', title: 'Translation Col 4: Walk from Camera C → World W along Camera axes' },
  5: { short: '5. Full T_CW', title: 'Complete 4×4 Transform T_CW = [R_CW | _C t_CW; 0 1]' },
};

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export function ExtrinsicsLab() {
  const [isFig8Mode, setIsFig8Mode] = useState(true);
  const [hVal, setHVal] = useState(1.0);

  const [worldAng, setWorldAng] = useState<FrameAngles>({ roll: 0, pitch: 0, yaw: 0 });
  const [camAng, setCamAng] = useState<FrameAngles>({ roll: -90, pitch: 0, yaw: -90 });
  const [camPosW, setCamPosW] = useState<Vec3>([-4, 0, 1]);

  const [arrowFrame, setArrowFrame] = useState<ArrowFrameMode>('camera');
  const [highlight, setHighlight] = useState<HighlightTarget>({ kind: 'worldAxis', idx: 0 });
  const [rotateTarget, setRotateTarget] = useState<'cam' | 'world'>('cam');

  // Animation state
  const [animStage, setAnimStage] = useState<AnimStage>(5);
  const [stageProgress, setStageProgress] = useState(1.0); // 0..1 within current stage
  const [isPlaying, setIsPlaying] = useState(false);

  // Quick column prediction & both-origins check state
  const [predictColChoice, setPredictColChoice] = useState<Record<number, string>>({});
  const [originCheck, setOriginCheck] = useState<'world_origin' | 'cam_origin'>('world_origin');

  const [orbit, setOrbit] = useState<OrbitCamera>({
    azimuth: 0.65,
    elevation: 0.42,
    distance: 11.5,
    target: [-1.4, 0, 0.5],
    fovDeg: 40,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  // Sync highlight & arrowFrame cleanly whenever stage changes
  const jumpToStage = (stage: AnimStage, startAnim = true) => {
    setAnimStage(stage);
    setStageProgress(startAnim ? 0 : 1);
    if (stage === 1) setHighlight({ kind: 'worldAxis', idx: 0 });
    else if (stage === 2) setHighlight({ kind: 'worldAxis', idx: 1 });
    else if (stage === 3) setHighlight({ kind: 'worldAxis', idx: 2 });
    else if (stage === 4) {
      setArrowFrame('camera');
      setHighlight({ kind: 'translation' });
    } else {
      setHighlight({ kind: 'none' });
    }
  };

  // Smooth requestAnimationFrame driver for current stage (and auto-advance when isPlaying!)
  useEffect(() => {
    if (!isPlaying && stageProgress >= 1) return;
    let raf = 0;
    const durationMs = animStage <= 3 ? 2200 : animStage === 4 ? 2600 : 1600;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(60, now - last);
      last = now;

      setStageProgress((prev) => {
        const next = prev + dt / durationMs;
        if (next >= 1) {
          if (isPlaying) {
            setAnimStage((cur) => {
              const nxt = cur === 5 ? 1 : ((cur + 1) as AnimStage);
              if (nxt === 1) setHighlight({ kind: 'worldAxis', idx: 0 });
              else if (nxt === 2) setHighlight({ kind: 'worldAxis', idx: 1 });
              else if (nxt === 3) setHighlight({ kind: 'worldAxis', idx: 2 });
              else if (nxt === 4) {
                setArrowFrame('camera');
                setHighlight({ kind: 'translation' });
              } else {
                setHighlight({ kind: 'none' });
              }
              return nxt;
            });
            return 0;
          }
          return 1;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, animStage, stageProgress < 1]);

  const loadFigure8 = (h = 1.0) => {
    setIsFig8Mode(true);
    setHVal(h);
    setWorldAng({ roll: 0, pitch: 0, yaw: 0 });
    setCamAng({ roll: -90, pitch: 0, yaw: -90 });
    setCamPosW([-4 * h, 0, h]);
  };

  const loadPreset = (name: 'aligned' | 'yaw90' | 'overhead') => {
    setIsFig8Mode(false);
    setWorldAng({ roll: 0, pitch: 0, yaw: 0 });
    if (name === 'aligned') {
      setCamAng({ roll: 0, pitch: 0, yaw: 0 });
      setCamPosW([-2, -1, 0]);
    } else if (name === 'yaw90') {
      setCamAng({ roll: 0, pitch: 0, yaw: 90 });
      setCamPosW([-2, 1, 0]);
    } else {
      setCamAng({ roll: 180, pitch: 0, yaw: 0 });
      setCamPosW([0, 0, 3]);
    }
  };

  const math = useMemo(() => {
    const R_SW = eulerZYXToMat3(worldAng.roll, worldAng.pitch, worldAng.yaw);
    const R_SC = eulerZYXToMat3(camAng.roll, camAng.pitch, camAng.yaw);
    const R_WC = mat3Mul(mat3Transpose(R_SW), R_SC);
    const R_CW = mat3Transpose(R_WC);

    const O_W: Vec3 = [0, 0, 0];
    const O_C: Vec3 = vecAdd(O_W, mat3Vec(R_SW, camPosW));

    const arrowInW: Vec3 = vecScale(camPosW, -1);
    const arrowInC: Vec3 = mat3Vec(R_CW, arrowInW);

    const wAxesS: [Vec3, Vec3, Vec3] = [mat3Col(R_SW, 0), mat3Col(R_SW, 1), mat3Col(R_SW, 2)];
    const cAxesS: [Vec3, Vec3, Vec3] = [mat3Col(R_SC, 0), mat3Col(R_SC, 1), mat3Col(R_SC, 2)];

    return { R_SW, R_SC, R_CW, O_W, O_C, arrowInW, arrowInC, wAxesS, cAxesS };
  }, [worldAng, camAng, camPosW]);

  // Draw Animated 3D Notebook Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(300, Math.floor(rect.height));

    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Dot-grid notebook paper
    ctx.fillStyle = '#fdfbf5';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ddd5c4';
    for (let gx = 16; gx < w; gx += 22) {
      for (let gy = 16; gy < h; gy += 22) ctx.fillRect(gx, gy, 1.5, 1.5);
    }

    const proj = (pt: Vec3) => projectOrbit(pt, orbit, w, h);

    // Subtle ground grid
    ctx.lineWidth = 1;
    for (let g = -4; g <= 2; g++) {
      const pa1 = proj(vecAdd(math.O_W, mat3Vec(math.R_SW, [g, -2.5, 0])));
      const pb1 = proj(vecAdd(math.O_W, mat3Vec(math.R_SW, [g, 2.5, 0])));
      if (pa1.visible && pb1.visible) {
        ctx.strokeStyle = g === 0 ? 'rgba(21,128,61,0.20)' : 'rgba(120,113,108,0.13)';
        ctx.beginPath(); ctx.moveTo(pa1.x, pa1.y); ctx.lineTo(pb1.x, pb1.y); ctx.stroke();
      }
    }
    for (let g = -2; g <= 2; g++) {
      const pa2 = proj(vecAdd(math.O_W, mat3Vec(math.R_SW, [-4.5, g, 0])));
      const pb2 = proj(vecAdd(math.O_W, mat3Vec(math.R_SW, [2, g, 0])));
      if (pa2.visible && pb2.visible) {
        ctx.strokeStyle = g === 0 ? 'rgba(21,128,61,0.20)' : 'rgba(120,113,108,0.13)';
        ctx.beginPath(); ctx.moveTo(pa2.x, pa2.y); ctx.lineTo(pb2.x, pb2.y); ctx.stroke();
      }
    }

    const pOw = proj(math.O_W);
    const pOc = proj(math.O_C);
    const axisLen = 1.65;

    // 1. World Frame {W} (Green)
    if (pOw.visible) {
      for (let i = 0; i < 3; i++) {
        const isHL = highlight.kind === 'worldAxis' && highlight.idx === i;
        const endS = vecAdd(math.O_W, vecScale(math.wAxesS[i], axisLen));
        const pEnd = proj(endS);
        if (!pEnd.visible) continue;

        ctx.globalAlpha = highlight.kind === 'worldAxis' && !isHL ? 0.32 : 1;
        drawCanvasArrow(ctx, pOw.x, pOw.y, pEnd.x, pEnd.y, NOTE_COLORS.world, isHL ? 4.2 : 2.4, isHL ? 11 : 8);
        ctx.font = `${isHL ? '800 13px' : '700 12px'} "JetBrains Mono", monospace`;
        ctx.fillStyle = NOTE_COLORS.world;
        ctx.fillText(`${AXIS_NAMES[i]}w`, pEnd.x + 6, pEnd.y + 4);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = NOTE_COLORS.world;
      ctx.fillRect(pOw.x - 5.5, pOw.y - 5.5, 11, 11);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(pOw.x - 5.5, pOw.y - 5.5, 11, 11);
      ctx.font = '700 12px Inter, sans-serif';
      ctx.fillStyle = NOTE_COLORS.world;
      ctx.fillText('■ World (W)', pOw.x - 28, pOw.y + 20);
    }

    // 2. Camera Frame {C} (Blue)
    if (pOc.visible) {
      for (let i = 0; i < 3; i++) {
        const isHL = highlight.kind === 'camAxis' && highlight.idx === i;
        const endS = vecAdd(math.O_C, vecScale(math.cAxesS[i], axisLen));
        const pEnd = proj(endS);
        if (!pEnd.visible) continue;

        ctx.globalAlpha = highlight.kind === 'camAxis' && !isHL ? 0.32 : 1;
        drawCanvasArrow(ctx, pOc.x, pOc.y, pEnd.x, pEnd.y, NOTE_COLORS.camera, isHL ? 4.2 : 2.4, isHL ? 11 : 8);
        ctx.font = `${isHL ? '800 13px' : '700 12px'} "JetBrains Mono", monospace`;
        ctx.fillStyle = NOTE_COLORS.camera;
        ctx.fillText(`${AXIS_NAMES[i]}c`, pEnd.x + 6, pEnd.y + 4);

        if (isHL && pOw.visible) {
          const copyTip = proj(vecAdd(math.O_W, vecScale(math.cAxesS[i], axisLen)));
          if (copyTip.visible) {
            drawCanvasArrow(ctx, pOw.x, pOw.y, copyTip.x, copyTip.y, NOTE_COLORS.camera, 3.2, 10, true);
          }
        }
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = NOTE_COLORS.camera;
      ctx.beginPath();
      ctx.moveTo(pOc.x, pOc.y - 7);
      ctx.lineTo(pOc.x - 6.5, pOc.y + 5.5);
      ctx.lineTo(pOc.x + 6.5, pOc.y + 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.font = '700 12px Inter, sans-serif';
      ctx.fillStyle = NOTE_COLORS.camera;
      ctx.fillText('▲ Camera (C)', pOc.x - 36, pOc.y - 12);
    }

    // 3. ANIMATED ROTATION STAGES 1–3:
    //    0.00..0.30: Pick unit point [1,0,0] / [0,1,0] / [0,0,1] on World axis (pulse dot!)
    //    0.30..0.72: Smoothly glide that unit vector from World Origin W -> Camera Origin C!
    //    0.72..1.00: Project onto Camera axes Xc, Yc, Zc to read Column j of R_CW!
    if (highlight.kind === 'worldAxis' && pOw.visible && pOc.visible) {
      const j = highlight.idx;
      const wDir = math.wAxesS[j];
      const isActiveStage = animStage === j + 1;
      const p = isActiveStage ? stageProgress : 1;

      const pickGrow = easeInOut(Math.min(1, p / 0.28));
      const glideT = easeInOut(Math.max(0, Math.min(1, (p - 0.28) / 0.42)));
      const projT = easeInOut(Math.max(0, Math.min(1, (p - 0.70) / 0.30)));

      // Interpolated base of the picked vector gliding from O_W -> O_C
      const curBase: Vec3 = [
        math.O_W[0] + (math.O_C[0] - math.O_W[0]) * glideT,
        math.O_W[1] + (math.O_C[1] - math.O_W[1]) * glideT,
        math.O_W[2] + (math.O_C[2] - math.O_W[2]) * glideT,
      ];
      const curTip = vecAdd(curBase, vecScale(wDir, axisLen * pickGrow));
      const pBase = proj(curBase);
      const pTip = proj(curTip);

      if (pBase.visible && pTip.visible) {
        drawCanvasArrow(ctx, pBase.x, pBase.y, pTip.x, pTip.y, '#15803d', 4.0, 12, glideT > 0.05);
        // Unit point bead on the tip
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#15803d';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(pTip.x, pTip.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const tag =
          glideT < 0.8
            ? `Pick ${UNIT_VECS[j]} on ${AXIS_NAMES[j]}w`
            : `Col ${j + 1} = [${mat3Col(math.R_CW, j).map((v) => fmt(v, isFig8Mode ? 0 : 1)).join(', ')}]ᵀ`;
        ctx.save();
        ctx.font = '700 11px "JetBrains Mono", monospace';
        const tw = ctx.measureText(tag).width;
        ctx.fillStyle = '#dcfce7';
        ctx.strokeStyle = '#15803d';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(pTip.x + 8, pTip.y - 20, tw + 10, 19, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#15803d';
        ctx.fillText(tag, pTip.x + 13, pTip.y - 7);
        ctx.restore();

        // Projection drop-lines onto Xc, Yc, Zc once vector arrives at Camera C
        if (projT > 0.05) {
          const colVals = mat3Col(math.R_CW, j);
          for (let ci = 0; ci < 3; ci++) {
            if (Math.abs(colVals[ci]) < 0.05) continue;
            const projPt = vecAdd(math.O_C, vecScale(math.cAxesS[ci], colVals[ci] * axisLen * projT));
            const pProj = proj(projPt);
            if (pProj.visible) {
              ctx.save();
              ctx.strokeStyle = NOTE_COLORS.camera;
              ctx.lineWidth = 2;
              ctx.setLineDash([4, 3]);
              ctx.beginPath();
              ctx.moveTo(pTip.x, pTip.y);
              ctx.lineTo(pProj.x, pProj.y);
              ctx.stroke();
              ctx.restore();
              ctx.fillStyle = NOTE_COLORS.camera;
              ctx.beginPath();
              ctx.arc(pProj.x, pProj.y, 4.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
    }

    // 4. ANIMATED TRANSLATION & FULL TRANSFORM (Stage 4 & 5, or whenever Translation is highlighted)
    if ((animStage >= 4 || highlight.kind === 'translation') && pOc.visible && pOw.visible) {
      const tAnim = animStage === 4 ? easeInOut(stageProgress) : 1;

      // Animated component walk along either Camera axes (blue) or World axes (green)!
      const axes = arrowFrame === 'camera' ? math.cAxesS : math.wAxesS;
      const comps = arrowFrame === 'camera' ? math.arrowInC : math.arrowInW;
      const walkColor = arrowFrame === 'camera' ? NOTE_COLORS.camera : NOTE_COLORS.world;

      const seg1T = Math.min(1, tAnim * 3);
      const seg2T = Math.max(0, Math.min(1, tAnim * 3 - 1));
      const seg3T = Math.max(0, Math.min(1, tAnim * 3 - 2));

      const p1Vec = vecAdd(math.O_C, vecScale(axes[0], comps[0] * seg1T));
      const p1Full = vecAdd(math.O_C, vecScale(axes[0], comps[0]));
      const p2Vec = vecAdd(p1Full, vecScale(axes[1], comps[1] * seg2T));
      const p2Full = vecAdd(p1Full, vecScale(axes[1], comps[1]));
      const p3Vec = vecAdd(p2Full, vecScale(axes[2], comps[2] * seg3T));

      const pp1 = proj(p1Vec);
      const pp1F = proj(p1Full);
      const pp2 = proj(p2Vec);
      const pp2F = proj(p2Full);
      const pp3 = proj(p3Vec);

      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = walkColor;
      if (pp1.visible && Math.abs(comps[0]) > 0.05 && seg1T > 0.01) {
        ctx.beginPath(); ctx.moveTo(pOc.x, pOc.y); ctx.lineTo(pp1.x, pp1.y); ctx.stroke();
      }
      if (pp1F.visible && pp2.visible && Math.abs(comps[1]) > 0.05 && seg2T > 0.01) {
        ctx.beginPath(); ctx.moveTo(pp1F.x, pp1F.y); ctx.lineTo(pp2.x, pp2.y); ctx.stroke();
      }
      if (pp2F.visible && pp3.visible && Math.abs(comps[2]) > 0.05 && seg3T > 0.01) {
        ctx.beginPath(); ctx.moveTo(pp2F.x, pp2F.y); ctx.lineTo(pp3.x, pp3.y); ctx.stroke();
      }
      ctx.restore();

      // Animated walker dot tracing the steps along the axes
      const walker = seg3T > 0 ? pp3 : seg2T > 0 ? pp2 : pp1;
      if (animStage === 4 && tAnim < 0.99 && walker.visible) {
        ctx.fillStyle = NOTE_COLORS.translation;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(walker.x, walker.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Direct orange arrow C -> W growing smoothly with tAnim
      const tipPos = vecAdd(math.O_C, vecScale(vecSub(math.O_W, math.O_C), 0.95 * tAnim));
      const pTip = proj(tipPos);
      if (pTip.visible && tAnim > 0.08) {
        drawCanvasArrow(ctx, pOc.x, pOc.y, pTip.x, pTip.y, NOTE_COLORS.translation, 3.8, 11, false);
        if (tAnim > 0.55) {
          const mx = (pOc.x + pTip.x) / 2;
          const my = (pOc.y + pTip.y) / 2;
          const label =
            arrowFrame === 'world'
              ? isFig8Mode
                ? 'C→W = (4h, 0, -h)_W'
                : `C→W = (${fmt(math.arrowInW[0], 1)}, ${fmt(math.arrowInW[1], 1)}, ${fmt(math.arrowInW[2], 1)})_W`
              : isFig8Mode
                ? 'C→W = (0, h, 4h)_C'
                : `C→W = (${fmt(math.arrowInC[0], 1)}, ${fmt(math.arrowInC[1], 1)}, ${fmt(math.arrowInC[2], 1)})_C`;

          ctx.save();
          ctx.font = '700 11px "JetBrains Mono", monospace';
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = '#fff7ed';
          ctx.strokeStyle = NOTE_COLORS.translation;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(mx - tw / 2 - 6, my - 24, tw + 12, 20, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = NOTE_COLORS.translation;
          ctx.fillText(label, mx - tw / 2, my - 10);
          ctx.restore();
        }
      }
    }

    ctx.restore();
  }, [math, orbit, arrowFrame, highlight, isFig8Mode, animStage, stageProgress]);

  const tColLabels = isFig8Mode
    ? ['0', `h (${fmt(hVal, 1)})`, `4h (${fmt(4 * hVal, 1)})`]
    : [fmt(math.arrowInC[0], 2), fmt(math.arrowInC[1], 2), fmt(math.arrowInC[2], 2)];

  const quick90 = [
    { label: '-90°', value: -90 },
    { label: '0°', value: 0 },
    { label: '+90°', value: 90 },
    { label: '180°', value: 180 },
  ];

  const activeAngles = rotateTarget === 'cam' ? camAng : worldAng;

  // Reveal columns progressively during the animation!
  const colRevealed = (colIdx: number) => animStage > colIdx || (animStage === colIdx + 1 && stageProgress > 0.65);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-[#c2410c]">
          <Compass className="w-4 h-4" />
          Goodnotes p. 40 • Figure 8 &amp; Animated <MathTex tex="R_{CW} \to T_{CW}" /> Builder
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
          Animated <MathTex tex="R_{CW}" /> &amp; <MathTex tex="T_{CW}" /> Builder (Figure 8)
        </h2>
        <p className="text-sm text-stone-600 max-w-3xl leading-relaxed">
          Press <strong>Animate Full Build</strong> to watch how we pick <span className="font-mono font-bold text-[#15803d]">[1,0,0]</span>,{' '}
          <span className="font-mono font-bold text-[#15803d]">[0,1,0]</span>,{' '}
          <span className="font-mono font-bold text-[#15803d]">[0,0,1]</span> on each World axis to fill columns 1–3 of{' '}
          <MathTex tex="R_{CW}" />, then walk along the blue Camera axes from <span className="font-bold text-[#1d4ed8]">C</span> to{' '}
          <span className="font-bold text-[#15803d]">W</span> to build column 4 (<MathTex tex="\textcolor{#c2410c}{{}_C t_{CW}}" />) and assemble <MathTex tex="T_{CW}" />!
        </p>
      </div>

      {/* Animation Control Bar */}
      <div className="paper-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!isPlaying && animStage === 5 && stageProgress >= 1) {
                  jumpToStage(1, true);
                }
                setIsPlaying((p) => !p);
              }}
              className="px-4 py-2 rounded-xl bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? 'Pause Animation' : 'Animate Full Build (R_CW → T_CW)'}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                jumpToStage(animStage === 5 ? 1 : ((animStage + 1) as AnimStage), true);
              }}
              className="px-3 py-2 rounded-xl bg-[#f8f4ea] hover:bg-[#ebe3d3] border border-[#dfd7c6] text-stone-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" /> Next Step
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                jumpToStage(1, true);
              }}
              className="p-2 rounded-xl bg-[#f8f4ea] hover:bg-[#ebe3d3] border border-[#dfd7c6] text-stone-600 cursor-pointer"
              title="Replay from Step 1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => loadFigure8(hVal)}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                isFig8Mode ? 'bg-[#ffedd5] border-[#c2410c] text-[#9a3412]' : 'bg-[#fffefb] border-[#dfd7c6] text-stone-700'
              }`}
            >
              ★ Fig 8
            </button>
            <button type="button" onClick={() => loadPreset('yaw90')} className="px-2.5 py-1.5 rounded-lg bg-[#fffefb] border border-[#dfd7c6] text-xs font-semibold text-stone-700 cursor-pointer">
              Yaw +90°
            </button>
            <button type="button" onClick={() => loadPreset('overhead')} className="px-2.5 py-1.5 rounded-lg bg-[#fffefb] border border-[#dfd7c6] text-xs font-semibold text-stone-700 cursor-pointer">
              Overhead
            </button>
          </div>
        </div>

        {/* 5 Clickable Story Stage Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {([1, 2, 3, 4, 5] as AnimStage[]).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setIsPlaying(false);
                jumpToStage(st, true);
              }}
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition cursor-pointer truncate ${
                animStage === st
                  ? st <= 3
                    ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d] ring-2 ring-[#15803d]/20'
                    : st === 4
                      ? 'bg-[#ffedd5] border-[#c2410c] text-[#c2410c] ring-2 ring-[#c2410c]/20'
                      : 'bg-[#dbeafe] border-[#1d4ed8] text-[#1d4ed8] ring-2 ring-[#1d4ed8]/20'
                  : 'bg-[#faf6ec] border-[#e5decb] text-stone-600 hover:bg-[#f0e9d8]'
              }`}
            >
              {STAGE_LABELS[st].short}
            </button>
          ))}
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: 3D Animated Canvas + Arrow Frame Toggle */}
        <div className="lg:col-span-7 paper-card rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#e5decb] bg-[#f8f4ea] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-stone-800">{STAGE_LABELS[animStage].title}</span>
            <div className="flex gap-1">
              <button type="button" onClick={() => setOrbit((o) => ({ ...o, azimuth: 0.65, elevation: 0.42 }))} className="px-2 py-0.5 rounded bg-[#fffefb] border border-[#dfd7c6] text-stone-700 cursor-pointer">Iso</button>
              <button type="button" onClick={() => setOrbit((o) => ({ ...o, azimuth: 0, elevation: 1.42 }))} className="px-2 py-0.5 rounded bg-[#fffefb] border border-[#dfd7c6] text-stone-700 cursor-pointer">Top</button>
              <button type="button" onClick={() => setOrbit((o) => ({ ...o, azimuth: Math.PI / 2, elevation: 0.08 }))} className="px-2 py-0.5 rounded bg-[#fffefb] border border-[#dfd7c6] text-stone-700 cursor-pointer">Side</button>
            </div>
          </div>

          <div className="relative h-[370px] sm:h-[400px] w-full select-none">
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                dragRef.current = { active: true, x: e.clientX, y: e.clientY };
              }}
              onPointerMove={(e) => {
                if (!dragRef.current.active) return;
                const dx = e.clientX - dragRef.current.x;
                const dy = e.clientY - dragRef.current.y;
                dragRef.current.x = e.clientX;
                dragRef.current.y = e.clientY;
                setOrbit((prev) => ({
                  ...prev,
                  azimuth: prev.azimuth - dx * 0.008,
                  elevation: Math.max(-1.4, Math.min(1.4, prev.elevation + dy * 0.008)),
                }));
              }}
              onPointerUp={() => { dragRef.current.active = false; }}
              onPointerCancel={() => { dragRef.current.active = false; }}
              className="w-full h-full cursor-grab active:cursor-grabbing block"
            />
          </div>

          {/* ONE Physical Arrow Coordinate Toggle Bar */}
          <div className="px-4 py-3 border-t border-[#e5decb] bg-[#faf6ec] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#c2410c]">
              <ArrowLeftRight className="w-4 h-4" />
              Orange arrow (camera origin → world origin) in:
            </div>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#eae2d0] border border-[#dcd2bc]">
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setArrowFrame('world');
                  setAnimStage(4);
                  setStageProgress(0);
                  setHighlight({ kind: 'translation' });
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  arrowFrame === 'world' ? 'bg-[#dcfce7] text-[#15803d] border border-[#86efac] shadow-sm' : 'text-stone-600'
                }`}
              >
                ■ World: {isFig8Mode ? '(4h, 0, -h)_W' : `(${fmt(math.arrowInW[0], 1)}, ${fmt(math.arrowInW[1], 1)}, ${fmt(math.arrowInW[2], 1)})_W`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setArrowFrame('camera');
                  setAnimStage(4);
                  setStageProgress(0);
                  setHighlight({ kind: 'translation' });
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  arrowFrame === 'camera' ? 'bg-[#dbeafe] text-[#1d4ed8] border border-[#93c5fd] shadow-sm' : 'text-stone-600'
                }`}
              >
                ▲ Camera: {isFig8Mode ? '(0, h, 4h)_C' : `(${fmt(math.arrowInC[0], 1)}, ${fmt(math.arrowInC[1], 1)}, ${fmt(math.arrowInC[2], 1)})_C`}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Progressive T_CW Matrix + Live Calculation Callout */}
        <div className="lg:col-span-5 space-y-4">
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-stone-900">
                Live <MathTex tex="T_{CW} = \begin{bmatrix} R_{CW} & \textcolor{#c2410c}{{}_C t_{CW}} \\ 0 & 1 \end{bmatrix}" />
              </h3>
              <span className="text-[11px] font-semibold text-stone-500">Click col/row to inspect</span>
            </div>

            {/* Interactive 4x4 T_CW Table that fills progressively with animation! */}
            <div className="overflow-x-auto">
              <table className="w-full border-separate border-spacing-1 text-center font-mono text-xs">
                <thead>
                  <tr className="text-[10px]">
                    <th className="w-10" />
                    {([0, 1, 2] as const).map((j) => (
                      <th key={j} className="pb-0.5">
                        <button
                          type="button"
                          onClick={() => { setIsPlaying(false); jumpToStage((j + 1) as AnimStage, true); }}
                          className="text-[#15803d] hover:underline font-bold cursor-pointer"
                        >
                          ■ {AXIS_NAMES[j]}_W
                        </button>
                      </th>
                    ))}
                    <th className="pb-0.5">
                      <button
                        type="button"
                        onClick={() => { setIsPlaying(false); jumpToStage(4, true); }}
                        className="text-[#c2410c] hover:underline font-bold cursor-pointer"
                      >
                        → t_CW
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {([0, 1, 2] as const).map((i) => (
                    <tr key={i}>
                      <td className="text-right pr-1">
                        <button
                          type="button"
                          onClick={() => { setIsPlaying(false); setAnimStage(5); setStageProgress(1); setHighlight({ kind: 'camAxis', idx: i }); }}
                          className="text-[10px] font-bold text-[#1d4ed8] hover:underline cursor-pointer"
                        >
                          ▲ {AXIS_NAMES[i]}_C
                        </button>
                      </td>
                      {([0, 1, 2] as const).map((j) => {
                        const isColHL = highlight.kind === 'worldAxis' && highlight.idx === j;
                        const isRowHL = highlight.kind === 'camAxis' && highlight.idx === i;
                        const revealed = colRevealed(j);
                        const val = cleanZero(math.R_CW[i][j]);
                        return (
                          <td
                            key={j}
                            onClick={() => { setIsPlaying(false); jumpToStage((j + 1) as AnimStage, true); }}
                            className={`py-2 px-1.5 rounded-lg border font-bold cursor-pointer transition ${
                              isColHL
                                ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d] ring-2 ring-[#15803d]/25'
                                : isRowHL
                                  ? 'bg-[#dbeafe] border-[#1d4ed8] text-[#1d4ed8] ring-2 ring-[#1d4ed8]/25'
                                  : 'bg-[#faf6ec] border-[#e5decb] text-stone-800'
                            } ${!revealed ? 'opacity-30' : 'opacity-100'}`}
                          >
                            {revealed ? fmt(val, isFig8Mode ? 0 : 2) : '·'}
                          </td>
                        );
                      })}
                      <td
                        onClick={() => { setIsPlaying(false); jumpToStage(4, true); }}
                        className={`py-2 px-1.5 rounded-lg border font-bold cursor-pointer transition ${
                          highlight.kind === 'translation'
                            ? 'bg-[#ffedd5] border-[#c2410c] text-[#c2410c] ring-2 ring-[#c2410c]/30'
                            : 'bg-[#fff7ed] border-[#fed7aa] text-[#c2410c]'
                        } ${!colRevealed(3) ? 'opacity-30' : 'opacity-100'}`}
                      >
                        {colRevealed(3) ? tColLabels[i] : '·'}
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td />
                    {[0, 0, 0, 1].map((v, k) => (
                      <td key={k} className="py-1.5 rounded-lg bg-[#f3ede0] text-stone-500 font-semibold">
                        {v}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Live Step-by-Step Calculation Box */}
            <div className="rounded-xl paper-inset p-3.5 text-xs text-stone-700 leading-relaxed space-y-2">
              {highlight.kind === 'worldAxis' && (() => {
                const colVec = mat3Col(math.R_CW, highlight.idx);
                const colNorm = Math.hypot(colVec[0], colVec[1], colVec[2]);
                const fig8Answers = ['[0, 0, 1]ᵀ', '[-1, 0, 0]ᵀ', '[0, -1, 0]ᵀ'];
                const options = ['[0, 0, 1]ᵀ', '[-1, 0, 0]ᵀ', '[0, -1, 0]ᵀ', '[1, 0, 0]ᵀ'];
                const chosen = predictColChoice[highlight.idx];
                const correctAns = fig8Answers[highlight.idx];
                return (
                  <>
                    <div className="font-bold text-[#15803d]">
                      Col {highlight.idx + 1} = World unit axis {AXIS_NAMES[highlight.idx]}_W ({UNIT_VECS[highlight.idx]}) expressed in Camera {'{C}'}:
                    </div>
                    {isFig8Mode && (
                      <div className="rounded-lg bg-[#fffefb] border border-[#e5decb] p-2.5 space-y-1.5">
                        <div className="text-[11px] font-bold text-stone-700">
                          Quick prediction — which Camera axis does {AXIS_NAMES[highlight.idx]}_W align with?
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {options.map((opt) => {
                            const isPicked = chosen === opt;
                            const isRight = opt === correctAns;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() =>
                                  setPredictColChoice((prev) => ({ ...prev, [highlight.idx]: opt }))
                                }
                                className={`px-2 py-1 rounded-md font-mono text-[11px] font-bold border cursor-pointer ${
                                  isPicked
                                    ? isRight
                                      ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]'
                                      : 'bg-[#ffe4e6] border-[#be123c] text-[#be123c]'
                                    : 'bg-[#faf6ec] border-[#dfd7c6] text-stone-700 hover:bg-[#f2ece0]'
                                }`}
                              >
                                {opt} {isPicked ? (isRight ? '✓' : '✗') : ''}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <MathTex
                      tex={`R_{CW}\\textcolor{#15803d}{\\begin{bmatrix}${highlight.idx === 0 ? 1 : 0}\\\\${highlight.idx === 1 ? 1 : 0}\\\\${highlight.idx === 2 ? 1 : 0}\\end{bmatrix}_W} = \\textcolor{#1d4ed8}{\\begin{bmatrix}${colVec
                        .map((v) => fmt(v, isFig8Mode ? 0 : 2))
                        .join('\\\\')}\\end{bmatrix}_C}, \\qquad \\|\\text{col}_${highlight.idx + 1}\\|_2 = ${colNorm.toFixed(2)}`}
                      display
                    />
                    <div className="text-[11px] text-stone-600">
                      An entry of <strong>+1</strong> means alignment with a positive camera axis (<strong>−1</strong> = opposite).
                      Even as you rotate <MathTex tex="R_{CW}" />, every column stays unit length (<strong>‖col‖₂ = 1.00</strong>).
                    </div>
                  </>
                );
              })()}
              {highlight.kind === 'camAxis' && (
                <>
                  <div className="font-bold text-[#1d4ed8]">
                    Reading Row {highlight.idx + 1} (Camera {AXIS_NAMES[highlight.idx]}_C expressed in World {'{W}'}):
                  </div>
                  <MathTex
                    tex={`\\text{Row } ${highlight.idx + 1} = \\textcolor{#15803d}{\\begin{bmatrix}${mat3Row(math.R_CW, highlight.idx)
                      .map((v) => fmt(v, isFig8Mode ? 0 : 2))
                      .join(' & ')}\\end{bmatrix}_W}`}
                    display
                  />
                </>
              )}
              {(highlight.kind === 'translation' || highlight.kind === 'none') && (
                <>
                  <div className="font-bold text-[#c2410c]">
                    Getting Column 4 (<MathTex tex="\textcolor{#c2410c}{{}_C t_{CW}}" />) &amp; Checking Both Origins:
                  </div>
                  <MathTex
                    tex={
                      isFig8Mode
                        ? `\\textcolor{#c2410c}{{}_C t_{CW}} = R_{CW}\\,\\textcolor{#15803d}{\\begin{bmatrix}4h\\\\0\\\\-h\\end{bmatrix}_W} = \\textcolor{#c2410c}{\\begin{bmatrix}0\\\\h\\\\4h\\end{bmatrix}_C}`
                        : `\\textcolor{#c2410c}{{}_C t_{CW}} = R_{CW}\\,\\textcolor{#15803d}{\\begin{bmatrix}${fmt(math.arrowInW[0], 1)}\\\\${fmt(
                            math.arrowInW[1],
                            1,
                          )}\\\\${fmt(math.arrowInW[2], 1)}\\end{bmatrix}_W} = \\textcolor{#c2410c}{\\begin{bmatrix}${fmt(
                            math.arrowInC[0],
                            1,
                          )}\\\\${fmt(math.arrowInC[1], 1)}\\\\${fmt(math.arrowInC[2], 1)}\\end{bmatrix}_C}`
                    }
                    display
                  />
                </>
              )}

              {/* Check BOTH Origins by Applying T_CW */}
              <div className="pt-2 border-t border-[#e5decb] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-[11px] font-bold text-stone-800">Check both origins with T_CW:</span>
                  <div className="inline-flex p-0.5 rounded-lg bg-[#eae2d0] border border-[#dcd2bc]">
                    <button
                      type="button"
                      onClick={() => setOriginCheck('world_origin')}
                      className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold cursor-pointer ${
                        originCheck === 'world_origin' ? 'bg-[#dcfce7] text-[#15803d]' : 'text-stone-600'
                      }`}
                    >
                      World Origin O_W
                    </button>
                    <button
                      type="button"
                      onClick={() => setOriginCheck('cam_origin')}
                      className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold cursor-pointer ${
                        originCheck === 'cam_origin' ? 'bg-[#dbeafe] text-[#1d4ed8]' : 'text-stone-600'
                      }`}
                    >
                      Camera Origin O_C
                    </button>
                  </div>
                </div>
                {originCheck === 'world_origin' ? (
                  <MathTex
                    tex={
                      isFig8Mode
                        ? `T_{CW}\\textcolor{#15803d}{\\begin{bmatrix}0\\\\0\\\\0\\\\1\\end{bmatrix}_W} = \\textcolor{#c2410c}{\\begin{bmatrix}0\\\\h\\\\4h\\\\1\\end{bmatrix}_C} \\;\\text{(world origin in }\\{C\\}\\text{!)}`
                        : `T_{CW}\\textcolor{#15803d}{\\begin{bmatrix}0\\\\0\\\\0\\\\1\\end{bmatrix}_W} = \\textcolor{#c2410c}{\\begin{bmatrix}${fmt(math.arrowInC[0], 1)}\\\\${fmt(math.arrowInC[1], 1)}\\\\${fmt(math.arrowInC[2], 1)}\\\\1\\end{bmatrix}_C}`
                    }
                    display
                  />
                ) : (
                  <MathTex
                    tex={
                      isFig8Mode
                        ? `T_{CW}\\textcolor{#15803d}{\\begin{bmatrix}-4h\\\\0\\\\h\\\\1\\end{bmatrix}_W} = \\textcolor{#1d4ed8}{\\begin{bmatrix}0\\\\0\\\\0\\\\1\\end{bmatrix}_C} \\;\\text{(camera center maps to 0!)}`
                        : `T_{CW}\\textcolor{#15803d}{\\begin{bmatrix}${fmt(-math.arrowInW[0], 1)}\\\\${fmt(-math.arrowInW[1], 1)}\\\\${fmt(-math.arrowInW[2], 1)}\\\\1\\end{bmatrix}_W} = \\textcolor{#1d4ed8}{\\begin{bmatrix}0\\\\0\\\\0\\\\1\\end{bmatrix}_C}`
                    }
                    display
                  />
                )}
              </div>
            </div>
          </div>

          {/* Sliders Card */}
          <div className="paper-card rounded-2xl p-4 space-y-3">
            {isFig8Mode && (
              <div className="pb-2.5 border-b border-[#e5decb]">
                <SliderControl
                  label={<>Figure 8 Height <MathTex tex="h" /></>}
                  value={hVal}
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  decimals={1}
                  accent="translation"
                  onChange={(v) => loadFigure8(v)}
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#eae2d0]">
              <button type="button" onClick={() => setRotateTarget('cam')} className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${rotateTarget === 'cam' ? 'bg-[#dbeafe] text-[#1d4ed8]' : 'text-stone-600'}`}>
                ▲ Rotate Camera {'{C}'}
              </button>
              <button type="button" onClick={() => setRotateTarget('world')} className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${rotateTarget === 'world' ? 'bg-[#dcfce7] text-[#15803d]' : 'text-stone-600'}`}>
                ■ Rotate World {'{W}'}
              </button>
            </div>
            <div className="space-y-2.5">
              {(['roll', 'pitch', 'yaw'] as const).map((ax) => (
                <SliderControl
                  key={ax}
                  label={ax === 'roll' ? 'Roll (X)' : ax === 'pitch' ? 'Pitch (Y)' : 'Yaw (Z)'}
                  value={activeAngles[ax]}
                  min={-180}
                  max={180}
                  step={5}
                  unit="°"
                  accent={rotateTarget === 'cam' ? 'camera' : 'world'}
                  quickButtons={quick90}
                  onChange={(v) => {
                    setIsFig8Mode(false);
                    if (rotateTarget === 'cam') setCamAng((p) => ({ ...p, [ax]: v }));
                    else setWorldAng((p) => ({ ...p, [ax]: v }));
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      <WorkedExampleBox
        title="Worked Example: Figure 8 (Goodnotes Page 40)"
        knowns={
          <div className="space-y-1">
            <div>
              • Arrow <span className="text-[#c2410c] font-bold">C → W</span> in World coords:{' '}
              <MathTex tex="\textcolor{#15803d}{{}_W t_{CW} = (4h, 0, -h)_W^T}" />.
            </div>
            <div>
              • Unit axes: <MathTex tex="\textcolor{#15803d}{\hat{x}_W}=\textcolor{#1d4ed8}{+\hat{z}_C}" />,{' '}
              <MathTex tex="\textcolor{#15803d}{\hat{y}_W}=\textcolor{#1d4ed8}{-\hat{x}_C}" />,{' '}
              <MathTex tex="\textcolor{#15803d}{\hat{z}_W}=\textcolor{#1d4ed8}{-\hat{y}_C}" />.
            </div>
          </div>
        }
        formula={
          <MathTex tex="R_{CW} = [\textcolor{#15803d}{{}_C\hat{x}_W},\; \textcolor{#15803d}{{}_C\hat{y}_W},\; \textcolor{#15803d}{{}_C\hat{z}_W}], \quad \textcolor{#c2410c}{{}_C t_{CW}} = R_{CW}\,\textcolor{#15803d}{{}_W t_{CW}}" display />
        }
        substitution={
          <MathTex
            tex="T_{CW} = \begin{bmatrix} 0 & -1 & 0 & \textcolor{#c2410c}{0} \\ 0 & 0 & -1 & \textcolor{#c2410c}{h} \\ 1 & 0 & 0 & \textcolor{#c2410c}{4h} \\ 0 & 0 & 0 & 1 \end{bmatrix}"
            display
          />
        }
        check={
          <MathTex tex="\textcolor{#1d4ed8}{P_C} = R_{CW}\textcolor{#15803d}{\begin{bmatrix}-4h\\0\\h\end{bmatrix}} + \textcolor{#c2410c}{\begin{bmatrix}0\\h\\4h\end{bmatrix}} = \begin{bmatrix}0\\0\\0\end{bmatrix}\;\checkmark" display />
        }
      />

      <ExpandableDerivation title="Expand: Why does rotating Camera {C} vs World {W} change R_CW differently?">
        <p>
          Because <MathTex tex="R_{CW} = R_C^T R_W" />, rotating World right-multiplies by <MathTex tex="\Delta R_W" />,
          whereas rotating Camera left-multiplies by <MathTex tex="(\Delta R_C)^T" /> and also rotates{' '}
          <MathTex tex="\textcolor{#c2410c}{{}_C t_{CW}}" />!
        </p>
      </ExpandableDerivation>
    </div>
  );
}
