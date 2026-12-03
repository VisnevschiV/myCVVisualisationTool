import { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Layers,
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  Box,
  Sigma,
  ArrowRight,
  CheckCircle2,
  Eye,
  Compass,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import { NOTE_COLORS } from '../../components/NotebookPrimitives';
import {
  OrbitCamera,
  Vec3,
  drawCanvasArrow,
  fmt,
  projectOrbit,
} from '../../utils/math3d';

type VggtTab = 'arch' | 'scene3d' | 'losses';
type OutputMode = 'unproj' | 'pmap';

interface PipelineStage {
  id: 1 | 2 | 3 | 4 | 5;
  title: string;
  badge: string;
  color: string;
  bg: string;
  border: string;
  summary: string;
}

const PIPELINE_STAGES: PipelineStage[] = [
  {
    id: 1,
    title: '1. DINOv2 Patchify + Special Tokens',
    badge: 'Input → Tokens',
    color: NOTE_COLORS.image,
    bg: '#f3e8ff',
    border: '#d8b4fe',
    summary:
      'Each input image Iᵢ is split into DINOv2 patch tokens tᵢᴵ. We prepend a learnable camera token [CAM] and register tokens [REG]. Frame 1 gets its own distinct reference tokens so Camera 1 anchors the world coordinate system ({W} = {C₁}).',
  },
  {
    id: 2,
    title: '2. Frame-Wise Self-Attention (Intra-View)',
    badge: 'AA Block • Part A',
    color: NOTE_COLORS.world,
    bg: '#dcfce7',
    border: '#86efac',
    summary:
      'Tokens attend ONLY to other tokens inside the same image. This extracts clean monocular cues, sharp object boundaries, and intra-image geometry without cross-frame clutter.',
  },
  {
    id: 3,
    title: '3. Global Self-Attention (Cross-View)',
    badge: 'AA Block • Part B',
    color: NOTE_COLORS.camera,
    bg: '#dbeafe',
    border: '#93c5fd',
    summary:
      'Tokens attend across ALL frames jointly (interleaved with Frame Attention across 24 Alternating-Attention layers). This matches corresponding patches, estimates multi-view parallax, and aligns every camera token to Frame 1.',
  },
  {
    id: 4,
    title: '4. Parallel Geometry Heads (Camera + DPT)',
    badge: 'Multi-Task Decode',
    color: NOTE_COLORS.intrinsics,
    bg: '#fef3c7',
    border: '#fcd34d',
    summary:
      'Camera tokens feed a 4-layer self-attention Camera Head → 9D pose gᵢ = [qᵢ, tᵢ, fᵢ]. Image tokens feed DPT dense decoders → Depth maps Dᵢ (+ confidence), 3D Point Maps Pᵢ (+ confidence), and dense Tracking features Tᵢ.',
  },
  {
    id: 5,
    title: '5. Unified 3D Scene in One Forward Pass',
    badge: 'Feed-Forward Output',
    color: NOTE_COLORS.translation,
    bg: '#ffedd5',
    border: '#fdba74',
    summary:
      'In a single feed-forward pass (< 1 second, no iterative SfM or Bundle Adjustment required!), VGGT outputs consistent cameras, depth, dense 3D points, and point tracks across 1 to hundreds of views.',
  },
];

// Deterministic 3D scene geometry for the Interactive 3D Reconstruction canvas (a small robotic table/sculpture with distinct landmarks)
interface ScenePoint {
  pos: Vec3;
  color: string;
  trackId?: number;
  label?: string;
}

const SCENE_POINTS: ScenePoint[] = (() => {
  const pts: ScenePoint[] = [];
  // Ground checkerboard-like points around Z in [2.0, 3.6], Y = -0.6
  for (let gx = -1.2; gx <= 1.21; gx += 0.4) {
    for (let gz = 2.0; gz <= 3.61; gz += 0.4) {
      pts.push({ pos: [gx, -0.65, gz], color: '#a8a29e' });
    }
  }
  // Central 3D house / calibration cube structure around (0, 0, 2.8)
  const addEdge = (a: Vec3, b: Vec3, steps: number, color: string) => {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      pts.push({
        pos: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
        color,
      });
    }
  };
  const c000: Vec3 = [-0.55, -0.65, 2.35];
  const c100: Vec3 = [0.55, -0.65, 2.35];
  const c101: Vec3 = [0.55, -0.65, 3.25];
  const c001: Vec3 = [-0.55, -0.65, 3.25];
  const c010: Vec3 = [-0.55, 0.35, 2.35];
  const c110: Vec3 = [0.55, 0.35, 2.35];
  const c111: Vec3 = [0.55, 0.35, 3.25];
  const c011: Vec3 = [-0.55, 0.35, 3.25];
  const apex: Vec3 = [0.0, 0.92, 2.8];

  const edges: [Vec3, Vec3, string][] = [
    [c000, c100, '#15803d'], [c100, c101, '#15803d'], [c101, c001, '#15803d'], [c001, c000, '#15803d'],
    [c010, c110, '#15803d'], [c110, c111, '#15803d'], [c111, c011, '#15803d'], [c011, c010, '#15803d'],
    [c000, c010, '#16a34a'], [c100, c110, '#16a34a'], [c101, c111, '#16a34a'], [c001, c011, '#16a34a'],
    [c010, apex, '#b45309'], [c110, apex, '#b45309'], [c111, apex, '#b45309'], [c011, apex, '#b45309'],
  ];
  edges.forEach(([a, b, col]) => addEdge(a, b, 5, col));

  // Highlighted 3D tracked landmarks
  pts.push({ pos: apex, color: '#7e22ce', trackId: 1, label: 'Track A' });
  pts.push({ pos: c110, color: '#c2410c', trackId: 2, label: 'Track B' });
  pts.push({ pos: c011, color: '#1d4ed8', trackId: 3, label: 'Track C' });
  return pts;
})();

interface VirtualCam {
  id: number;
  pos: Vec3; // position in Frame 1 world coords
  yawDeg: number;
  pitchDeg: number;
  fovDeg: number;
  quat: [number, number, number, number]; // [qw, qx, qy, qz]
}

// 6 multi-view camera poses anchored to Camera 1 at origin [0, 0, 0] looking along +Z!
const VIRTUAL_CAMS: VirtualCam[] = [
  { id: 1, pos: [0.0, 0.0, 0.0], yawDeg: 0, pitchDeg: 0, fovDeg: 58, quat: [1.0, 0.0, 0.0, 0.0] },
  { id: 2, pos: [1.15, 0.12, 0.35], yawDeg: -22, pitchDeg: -3, fovDeg: 58, quat: [0.981, -0.026, -0.191, -0.005] },
  { id: 3, pos: [-1.1, 0.25, 0.42], yawDeg: 21, pitchDeg: -5, fovDeg: 60, quat: [0.982, -0.043, 0.182, 0.008] },
  { id: 4, pos: [1.85, 0.55, 1.25], yawDeg: -42, pitchDeg: -11, fovDeg: 56, quat: [0.929, -0.089, -0.357, -0.034] },
  { id: 5, pos: [-1.75, 0.48, 1.35], yawDeg: 40, pitchDeg: -10, fovDeg: 58, quat: [0.936, -0.082, 0.341, 0.030] },
  { id: 6, pos: [0.35, 1.05, 0.55], yawDeg: -8, pitchDeg: -22, fovDeg: 62, quat: [0.979, -0.190, -0.068, -0.013] },
];

export function VggtLab() {
  const [tab, setTab] = useState<VggtTab>('arch');

  // --- Tab 1: Pipeline & Alternating-Attention Animation State ---
  const [stage, setStage] = useState<1 | 2 | 3 | 4 | 5>(2);
  const [playingArch, setPlayingArch] = useState(false);
  const [aaMode, setAaMode] = useState<'frame' | 'global'>('frame');
  const [selectedToken, setSelectedToken] = useState<{ frame: number; idx: number }>({ frame: 0, idx: 1 });

  // --- Tab 2: Interactive 3D Scene Reconstruction State ---
  const [numViews, setNumViews] = useState(4);
  const [selectedView, setSelectedView] = useState(2);
  const [outputMode, setOutputMode] = useState<OutputMode>('unproj');
  const [showTracks, setShowTracks] = useState(true);
  const [animatingRecon, setAnimatingRecon] = useState(false);
  const [reconProgress, setReconProgress] = useState(1); // 0..1 forward pass wave
  const [orbit, setOrbit] = useState<OrbitCamera>({
    azimuth: 0.52,
    elevation: 0.36,
    distance: 6.4,
    target: [0.0, 0.05, 1.85],
    fovDeg: 42,
  });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  // --- Tab 3: Aleatoric Uncertainty Loss Playground State ---
  const [pixelError, setPixelError] = useState(0.5);
  const [predConf, setPredConf] = useState(2.0); // Σ >= 1 in VGGT's confidence parameterization, or > 0 in general
  const [alphaPenalty, setAlphaPenalty] = useState(0.2);

  // Tab 1 pipeline animation
  useEffect(() => {
    if (!playingArch || tab !== 'arch') {
      if (playingArch && tab !== 'arch') setPlayingArch(false);
      return;
    }
    const timer = window.setInterval(() => {
      setStage((prev) => {
        const next = ((prev % 5) + 1) as 1 | 2 | 3 | 4 | 5;
        if (next === 2) setAaMode('frame');
        if (next === 3) setAaMode('global');
        return next;
      });
    }, 1900);
    return () => window.clearInterval(timer);
  }, [playingArch, tab]);

  // Tab 2 feed-forward sweep animation
  useEffect(() => {
    if (!animatingRecon || tab !== 'scene3d') {
      if (animatingRecon && tab !== 'scene3d') setAnimatingRecon(false);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 2200);
      setReconProgress(t);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setAnimatingRecon(false);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animatingRecon, tab]);

  // Clamp selectedView when numViews decreases
  const activeCamIdx = Math.min(selectedView, numViews) - 1;
  const activeCam = VIRTUAL_CAMS[activeCamIdx] ?? VIRTUAL_CAMS[0];

  // Draw Tab 2 Interactive 3D Reconstruction Canvas
  useEffect(() => {
    if (tab !== 'scene3d') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(310, Math.floor(rect.height));
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Warm Goodnotes dot-grid paper background
    ctx.fillStyle = '#fdfbf5';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ddd5c4';
    for (let gx = 16; gx < w; gx += 22) {
      for (let gy = 16; gy < h; gy += 22) ctx.fillRect(gx, gy, 1.5, 1.5);
    }

    const proj = (p: Vec3) => projectOrbit(p, orbit, w, h);

    // Draw Frame 1 = World Anchor Coordinate Axes at Origin (0,0,0)
    const o = proj([0, 0, 0]);
    const axX = proj([0.9, 0, 0]);
    const axY = proj([0, 0.9, 0]);
    const axZ = proj([0, 0, 0.9]);
    if (o && axX && axY && axZ) {
      drawCanvasArrow(ctx, o.x, o.y, axX.x, axX.y, NOTE_COLORS.world, 2.2, 8);
      drawCanvasArrow(ctx, o.x, o.y, axY.x, axY.y, NOTE_COLORS.world, 2.2, 8);
      drawCanvasArrow(ctx, o.x, o.y, axZ.x, axZ.y, NOTE_COLORS.world, 2.2, 8);
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.fillStyle = NOTE_COLORS.world;
      ctx.fillText('X₁ (W)', axX.x + 4, axX.y + 3);
      ctx.fillText('Y₁ (W)', axY.x + 4, axY.y - 4);
      ctx.fillText('Z₁ (W)', axZ.x + 4, axZ.y + 4);
    }

    // Draw active camera frustums (1 .. numViews)
    const visibleViews = Math.max(1, Math.ceil(numViews * Math.max(0.15, reconProgress)));
    const activeCams = VIRTUAL_CAMS.slice(0, visibleViews);

    activeCams.forEach((cam, idx) => {
      const cProj = proj(cam.pos);
      if (!cProj) return;
      const isRef = cam.id === 1;
      const isSel = idx === activeCamIdx;

      // Direction toward scene center (0, 0, 2.8)
      const dir: Vec3 = [0 - cam.pos[0], 0 - cam.pos[1], 2.8 - cam.pos[2]];
      const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
      const fz: Vec3 = [dir[0] / len, dir[1] / len, dir[2] / len];
      // Right vector approx cross([0,1,0], fz)
      const rxRaw: Vec3 = [fz[2], 0, -fz[0]];
      const rLen = Math.hypot(rxRaw[0], rxRaw[2]) || 1;
      const fx: Vec3 = [rxRaw[0] / rLen, 0, rxRaw[2] / rLen];
      const fy: Vec3 = [
        fz[1] * fx[2] - fz[2] * fx[1],
        fz[2] * fx[0] - fz[0] * fx[2],
        fz[0] * fx[1] - fz[1] * fx[0],
      ];

      const d = 0.42;
      const hw = 0.24;
      const hh = 0.16;
      const corners: Vec3[] = [
        [cam.pos[0] + fz[0] * d - fx[0] * hw - fy[0] * hh, cam.pos[1] + fz[1] * d - fx[1] * hw - fy[1] * hh, cam.pos[2] + fz[2] * d - fx[2] * hw - fy[2] * hh],
        [cam.pos[0] + fz[0] * d + fx[0] * hw - fy[0] * hh, cam.pos[1] + fz[1] * d + fx[1] * hw - fy[1] * hh, cam.pos[2] + fz[2] * d + fx[2] * hw - fy[2] * hh],
        [cam.pos[0] + fz[0] * d + fx[0] * hw + fy[0] * hh, cam.pos[1] + fz[1] * d + fx[1] * hw + fy[1] * hh, cam.pos[2] + fz[2] * d + fx[2] * hw + fy[2] * hh],
        [cam.pos[0] + fz[0] * d - fx[0] * hw + fy[0] * hh, cam.pos[1] + fz[1] * d - fx[1] * hw + fy[1] * hh, cam.pos[2] + fz[2] * d - fx[2] * hw + fy[2] * hh],
      ];
      const pCorners = corners.map(proj);
      const strokeCol = isRef ? NOTE_COLORS.world : isSel ? NOTE_COLORS.translation : NOTE_COLORS.camera;

      if (pCorners.every(Boolean)) {
        const pc = pCorners as { x: number; y: number; depth: number }[];
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = isSel || isRef ? 2.1 : 1.3;
        ctx.fillStyle = isRef
          ? 'rgba(21, 128, 61, 0.12)'
          : isSel
            ? 'rgba(194, 65, 12, 0.15)'
            : 'rgba(29, 78, 216, 0.08)';
        ctx.beginPath();
        ctx.moveTo(pc[0].x, pc[0].y);
        ctx.lineTo(pc[1].x, pc[1].y);
        ctx.lineTo(pc[2].x, pc[2].y);
        ctx.lineTo(pc[3].x, pc[3].y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        pc.forEach((pt) => {
          ctx.beginPath();
          ctx.moveTo(cProj.x, cProj.y);
          ctx.lineTo(pt.x, pt.y);
          ctx.stroke();
        });
      }

      // Translation vector from Frame 1 anchor to selected camera
      if (isSel && !isRef && o) {
        drawCanvasArrow(ctx, o.x, o.y, cProj.x, cProj.y, NOTE_COLORS.translation, 2.2, 8, true);
      }

      // Camera center dot & label
      ctx.fillStyle = strokeCol;
      ctx.beginPath();
      ctx.arc(cProj.x, cProj.y, isSel || isRef ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText(isRef ? 'C₁ (Anchor)' : `C${cam.id}`, cProj.x + 8, cProj.y - 6);
    });

    // Draw reconstructed 3D point cloud (subtle tiny jitter in direct Point Map mode vs crisp in Unprojected Depth+Cam mode, illustrating paper finding!)
    const pointRevealCount = Math.floor(SCENE_POINTS.length * Math.min(1, reconProgress * 1.15));
    const jitterScale = outputMode === 'pmap' ? 0.032 : 0.005;
    // More views -> tighter multi-view consistency!
    const viewFactor = Math.max(0.25, 1.35 - numViews * 0.18);

    for (let i = 0; i < pointRevealCount; i++) {
      const sp = SCENE_POINTS[i];
      const jx = Math.sin(i * 12.9898) * jitterScale * viewFactor;
      const jy = Math.cos(i * 78.233) * jitterScale * viewFactor;
      const jz = Math.sin(i * 45.164) * jitterScale * viewFactor;
      const pt3: Vec3 = [sp.pos[0] + jx, sp.pos[1] + jy, sp.pos[2] + jz];
      const p2 = proj(pt3);
      if (!p2) continue;

      if (sp.trackId && showTracks) {
        // Draw projection rays from all visible cameras to tracked landmark!
        activeCams.forEach((cam) => {
          const cp = proj(cam.pos);
          if (!cp) return;
          ctx.save();
          ctx.strokeStyle = sp.color;
          ctx.globalAlpha = 0.24;
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(cp.x, cp.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
          ctx.restore();
        });
        ctx.fillStyle = sp.color;
        ctx.strokeStyle = '#fffefb';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p2.x, p2.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = sp.color;
        ctx.fillText(sp.label ?? '', p2.x + 8, p2.y - 4);
      } else {
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(p2.x, p2.y, outputMode === 'unproj' ? 3.2 : 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Subtle overlay note
    ctx.fillStyle = '#57534e';
    ctx.font = '600 11px "Inter", sans-serif';
    ctx.fillText(
      `Drag to orbit 3D scene • ${visibleViews} view${visibleViews > 1 ? 's' : ''} anchored in Camera 1 frame`,
      12,
      h - 12,
    );
  }, [tab, orbit, numViews, activeCamIdx, outputMode, showTracks, reconProgress]);

  // Tab 3 Aleatoric Uncertainty Loss calculations: L(Σ) = Σ * e - α * ln(Σ)  (with Σ >= 0.1)
  const optConf = Math.max(0.15, Math.min(5.0, alphaPenalty / Math.max(0.05, pixelError)));
  const currentLossVal = predConf * pixelError - alphaPenalty * Math.log(Math.max(0.05, predConf));
  const optimalLossVal = optConf * pixelError - alphaPenalty * Math.log(optConf);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#f3e8ff] border border-[#d8b4fe] text-[#7e22ce] text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Bonus Modern 3D Vision • CVPR 2025 Best Paper (arXiv:2503.11651)
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              VGGT: Visual Geometry Grounded Transformer
            </h2>
            <p className="text-sm text-stone-700 leading-relaxed">
              Instead of running classical multi-stage pipelines (feature matching → DLT/PnP → triangulation → iterative
              Levenberg–Marquardt Bundle Adjustment), <strong>VGGT</strong> is a 1.2B-parameter feed-forward transformer
              that takes <strong>1 to hundreds of images</strong> and jointly predicts{' '}
              <strong className="text-[#1d4ed8]">all camera poses</strong>,{' '}
              <strong className="text-[#b45309]">intrinsics</strong>,{' '}
              <strong className="text-[#15803d]">depth &amp; 3D point maps</strong>, and{' '}
              <strong className="text-[#7e22ce]">dense point tracks</strong> in a single forward pass.
            </p>
          </div>
          <div className="rounded-xl paper-inset px-4 py-2.5 text-center">
            <MathTex
              tex="f\big(\{I_i\}_{i=1}^{N}\big) = \big\{(\textcolor{#1d4ed8}{g_i},\; \textcolor{#15803d}{D_i},\; \textcolor{#15803d}{P_i},\; \textcolor{#7e22ce}{T_i})\big\}_{i=1}^{N}"
              display
            />
            <div className="text-[11px] text-stone-600 font-medium">
              Single feed-forward pass • Anchored in Frame 1
            </div>
          </div>
        </div>

        {/* 3 Clear Study Tabs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setTab('arch')}
            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
              tab === 'arch'
                ? 'bg-[#fffefb] border-[#7e22ce] shadow-sm ring-2 ring-[#7e22ce]/15'
                : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
            }`}
          >
            <div className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#7e22ce]" /> 1. Architecture &amp; Alternating-Attention
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              DINOv2 tokens, Frame vs. Global Attention, VAMR comparison
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('scene3d')}
            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
              tab === 'scene3d'
                ? 'bg-[#fffefb] border-[#15803d] shadow-sm ring-2 ring-[#15803d]/15'
                : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
            }`}
          >
            <div className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Box className="w-4 h-4 text-[#15803d]" /> 2. 3D Reconstruction &amp; Frame-1 Anchor
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Interactive 3D canvas, 9D pose gᵢ, Depth+Cam vs Point Map
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('losses')}
            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
              tab === 'losses'
                ? 'bg-[#fffefb] border-[#c2410c] shadow-sm ring-2 ring-[#c2410c]/15'
                : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
            }`}
          >
            <div className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Sigma className="w-4 h-4 text-[#c2410c]" /> 3. Multi-Task Losses &amp; Uncertainty
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Interactive aleatoric confidence Σ, joint training insight
            </div>
          </button>
        </div>
      </div>

      {/* =====================================================================
          TAB 1: PIPELINE & ALTERNATING-ATTENTION VISUALIZER
         ===================================================================== */}
      {tab === 'arch' && (
        <div className="space-y-6">
          {/* Interactive Pipeline + Attention Token Graph */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-7 paper-card rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#e4dccb] bg-[#f8f4ea] flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-900">
                  Interactive Alternating-Attention (AA) Token Flow
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPlayingArch((p) => !p)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                      playingArch ? 'bg-[#b45309] text-white' : 'bg-[#7e22ce] hover:bg-[#6b21a8] text-white'
                    }`}
                  >
                    {playingArch ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                    {playingArch ? `Stage ${stage}/5` : 'Animate Forward Pass'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlayingArch(false);
                      const next = ((stage % 5) + 1) as 1 | 2 | 3 | 4 | 5;
                      setStage(next);
                      if (next === 2) setAaMode('frame');
                      if (next === 3) setAaMode('global');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#fffefb] hover:bg-[#f2ece0] border border-[#dcd2bc] text-xs font-semibold text-stone-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" /> Next
                  </button>
                </div>
              </div>

              <div className="p-4 bg-[#faf6ec] space-y-3">
                {/* Toggle Frame vs Global Attention explicitly */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-stone-600">
                    Click any token below to inspect its attention connections:
                  </span>
                  <div className="inline-flex p-0.5 rounded-lg bg-[#eae2d0] border border-[#dcd2bc]">
                    <button
                      type="button"
                      onClick={() => {
                        setPlayingArch(false);
                        setAaMode('frame');
                        setStage(2);
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        aaMode === 'frame' ? 'bg-[#dcfce7] text-[#15803d]' : 'text-stone-600'
                      }`}
                    >
                      Frame-Wise Attention (Intra)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlayingArch(false);
                        setAaMode('global');
                        setStage(3);
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        aaMode === 'global' ? 'bg-[#dbeafe] text-[#1d4ed8]' : 'text-stone-600'
                      }`}
                    >
                      Global Attention (Cross-View)
                    </button>
                  </div>
                </div>

                {/* Interactive SVG Token Graph for 3 Frames */}
                <svg
                  viewBox="0 0 560 285"
                  style={{ backgroundColor: '#fdfbf5' }}
                  className="w-full h-auto rounded-xl border border-[#e4dccb]"
                >
                  <defs>
                    <pattern id="vggt-dot-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <circle cx="10" cy="10" r="1" fill="#ded6c6" />
                    </pattern>
                  </defs>
                  <rect x={0} y={0} width={560} height={285} fill="#fdfbf5" />
                  <rect x={0} y={0} width={560} height={285} fill="url(#vggt-dot-grid)" />

                  {/* 3 Input Frame columns */}
                  {(() => {
                    const frames = [
                      { f: 0, x: 96, title: 'Frame 1 (Ref Anchor)', ref: true },
                      { f: 1, x: 246, title: 'Frame 2', ref: false },
                      { f: 2, x: 396, title: 'Frame 3', ref: false },
                    ];
                    const tokenDefs = [
                      { idx: 0, label: 'CAM', fill: '#dbeafe', stroke: '#1d4ed8', text: '#1d4ed8' },
                      { idx: 1, label: 'P₁', fill: '#f3e8ff', stroke: '#7e22ce', text: '#7e22ce' },
                      { idx: 2, label: 'P₂', fill: '#f3e8ff', stroke: '#7e22ce', text: '#7e22ce' },
                      { idx: 3, label: 'P₃', fill: '#f3e8ff', stroke: '#7e22ce', text: '#7e22ce' },
                      { idx: 4, label: 'REG', fill: '#fef3c7', stroke: '#b45309', text: '#92400e' },
                    ];
                    const tokenY = (idx: number) => 66 + idx * 42;
                    const selFrameObj = frames[selectedToken.frame];
                    const selX = selFrameObj.x;
                    const selY = tokenY(selectedToken.idx);

                    return (
                      <>
                        {/* Frame Bounding Boxes */}
                        {frames.map((fr) => (
                          <g key={fr.f}>
                            <rect
                              x={fr.x - 52}
                              y={26}
                              width={104}
                              height={240}
                              rx={12}
                              fill={fr.ref ? 'rgba(220, 252, 231, 0.35)' : 'rgba(248, 244, 234, 0.65)'}
                              stroke={fr.ref ? '#86efac' : '#dcd2bc'}
                              strokeWidth={fr.ref ? 2 : 1.4}
                              strokeDasharray={stage === 2 && aaMode === 'frame' ? '5 3' : undefined}
                            />
                            <text
                              x={fr.x}
                              y={42}
                              textAnchor="middle"
                              fill={fr.ref ? '#15803d' : '#57534e'}
                              fontSize={10.5}
                              fontWeight={800}
                            >
                              {fr.title}
                            </text>
                          </g>
                        ))}

                        {/* Attention Arcs from Selected Token */}
                        {(stage === 2 || stage === 3 || stage === 1) &&
                          frames.map((fr) =>
                            tokenDefs.map((tk) => {
                              if (fr.f === selectedToken.frame && tk.idx === selectedToken.idx) return null;
                              const isSameFrame = fr.f === selectedToken.frame;
                              const visible = aaMode === 'frame' ? isSameFrame : true;
                              if (!visible) return null;
                              const tx = fr.x;
                              const ty = tokenY(tk.idx);
                              const midX = (selX + tx) / 2 + (isSameFrame ? -34 : 0);
                              const midY = (selY + ty) / 2 + (isSameFrame ? 0 : -22);
                              const arcCol = aaMode === 'frame' ? NOTE_COLORS.world : isSameFrame ? '#60a5fa' : NOTE_COLORS.camera;
                              return (
                                <path
                                  key={`arc-${fr.f}-${tk.idx}`}
                                  d={`M ${selX} ${selY} Q ${midX} ${midY} ${tx} ${ty}`}
                                  fill="none"
                                  stroke={arcCol}
                                  strokeWidth={isSameFrame ? 2.0 : 1.4}
                                  opacity={isSameFrame ? 0.78 : 0.45}
                                />
                              );
                            }),
                          )}

                        {/* Output Heads Column on the Right */}
                        <g opacity={stage >= 4 ? 1 : 0.42}>
                          <rect x={464} y={34} width={86} height={48} rx={10} fill="#dbeafe" stroke="#1d4ed8" strokeWidth={stage >= 4 ? 2 : 1.2} />
                          <text x={507} y={54} textAnchor="middle" fill="#1d4ed8" fontSize={10} fontWeight={800}>Camera Head</text>
                          <text x={507} y={69} textAnchor="middle" fill="#1e3a8a" fontSize={9.5} fontFamily="JetBrains Mono">gᵢ=[q,t,f]</text>

                          <rect x={464} y={96} width={86} height={48} rx={10} fill="#dcfce7" stroke="#15803d" strokeWidth={stage >= 4 ? 2 : 1.2} />
                          <text x={507} y={116} textAnchor="middle" fill="#15803d" fontSize={10} fontWeight={800}>DPT Depth</text>
                          <text x={507} y={131} textAnchor="middle" fill="#166534" fontSize={9.5} fontFamily="JetBrains Mono">Dᵢ, Σᵢᴰ</text>

                          <rect x={464} y={158} width={86} height={48} rx={10} fill="#fef3c7" stroke="#b45309" strokeWidth={stage >= 4 ? 2 : 1.2} />
                          <text x={507} y={178} textAnchor="middle" fill="#92400e" fontSize={10} fontWeight={800}>DPT Points</text>
                          <text x={507} y={193} textAnchor="middle" fill="#b45309" fontSize={9.5} fontFamily="JetBrains Mono">Pᵢ, Σᵢᴾ</text>

                          <rect x={464} y={220} width={86} height={44} rx={10} fill="#f3e8ff" stroke="#7e22ce" strokeWidth={stage >= 4 ? 2 : 1.2} />
                          <text x={507} y={239} textAnchor="middle" fill="#7e22ce" fontSize={10} fontWeight={800}>Track Head</text>
                          <text x={507} y={253} textAnchor="middle" fill="#6b21a8" fontSize={9.5} fontFamily="JetBrains Mono">Tᵢ (tracks)</text>

                          {/* Feed arrows from Frame 3 into heads */}
                          <line x1={448} y1={66} x2={462} y2={58} stroke="#1d4ed8" strokeWidth={1.8} />
                          <line x1={448} y1={120} x2={462} y2={120} stroke="#15803d" strokeWidth={1.8} />
                          <line x1={448} y1={170} x2={462} y2={182} stroke="#b45309" strokeWidth={1.8} />
                          <line x1={448} y1={210} x2={462} y2={240} stroke="#7e22ce" strokeWidth={1.8} />
                        </g>

                        {/* Clickable Tokens */}
                        {frames.map((fr) =>
                          tokenDefs.map((tk) => {
                            const cy = tokenY(tk.idx);
                            const isSel = fr.f === selectedToken.frame && tk.idx === selectedToken.idx;
                            const isCam = tk.idx === 0;
                            return (
                              <g
                                key={`tk-${fr.f}-${tk.idx}`}
                                onClick={() => setSelectedToken({ frame: fr.f, idx: tk.idx })}
                                className="cursor-pointer"
                              >
                                {isSel && (
                                  <circle cx={fr.x} cy={cy} r={21} fill="none" stroke={NOTE_COLORS.translation} strokeWidth={2.2} strokeDasharray="3 2" />
                                )}
                                <rect
                                  x={fr.x - 24}
                                  y={cy - 13}
                                  width={48}
                                  height={26}
                                  rx={8}
                                  fill={tk.fill}
                                  stroke={isSel ? NOTE_COLORS.translation : tk.stroke}
                                  strokeWidth={isSel ? 2.4 : 1.5}
                                />
                                <text
                                  x={fr.x}
                                  y={cy + 4}
                                  textAnchor="middle"
                                  fill={tk.text}
                                  fontSize={10}
                                  fontWeight={800}
                                  fontFamily="JetBrains Mono"
                                >
                                  {isCam ? (fr.ref ? 'CAM₁*' : `CAM${fr.f + 1}`) : tk.label}
                                </text>
                              </g>
                            );
                          }),
                        )}
                      </>
                    );
                  })()}
                </svg>

                <div className="rounded-xl bg-[#fffefb] border border-[#e4dccb] p-3 text-xs text-stone-700 leading-relaxed">
                  <strong className="text-stone-900">
                    {aaMode === 'frame' ? 'Frame-Wise Self-Attention active:' : 'Global Self-Attention active:'}
                  </strong>{' '}
                  {aaMode === 'frame'
                    ? 'Notice every green arc stays strictly inside one image box. This builds strong per-frame visual features before mixing views.'
                    : 'Notice the blue arcs connect tokens across ALL 3 frames! This lets every patch & camera token exchange 3D parallax information with Frame 1 (CAM₁*).'}
                </div>
              </div>
            </div>

            {/* Right: 5 Clickable Stages */}
            <div className="xl:col-span-5 space-y-2.5">
              {PIPELINE_STAGES.map((st) => {
                const active = stage === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setPlayingArch(false);
                      setStage(st.id);
                      if (st.id === 2) setAaMode('frame');
                      if (st.id === 3) setAaMode('global');
                    }}
                    className={`w-full text-left rounded-2xl border p-3.5 transition cursor-pointer ${
                      active ? 'shadow-sm' : 'paper-card opacity-80 hover:opacity-100'
                    }`}
                    style={
                      active
                        ? { backgroundColor: st.bg, borderColor: st.border, boxShadow: `0 0 0 2px ${st.color}25` }
                        : undefined
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-stone-900">{st.title}</span>
                      <span
                        className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#fffefb]"
                        style={{ color: st.color }}
                      >
                        {st.badge}
                      </span>
                    </div>
                    <p className="text-xs text-stone-700 mt-1.5 leading-relaxed">{st.summary}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Classical VAMR vs VGGT Comparison Table */}
          <div className="paper-card rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#1d4ed8]" />
              How VGGT Connects to Classical VAMR (Week 2 &amp; Week 3)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#e2d9c5] text-left text-stone-500">
                    <th className="py-2 pr-3 font-bold">Aspect</th>
                    <th className="py-2 pr-3 font-bold text-[#b45309]">Classical VAMR (COLMAP / DLT + PnP + LM)</th>
                    <th className="py-2 font-bold text-[#7e22ce]">VGGT (Feed-Forward Transformer)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eee7d8] text-stone-700">
                  <tr>
                    <td className="py-2.5 pr-3 font-bold text-stone-900">Pipeline</td>
                    <td className="py-2.5 pr-3">Multi-stage: detect keypoints → match → DLT/PnP → triangulate → iterative LM Bundle Adjustment.</td>
                    <td className="py-2.5">Single feed-forward neural network: images go in, cameras + depth + 3D points + tracks come out together.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-bold text-stone-900">Coordinate System</td>
                    <td className="py-2.5 pr-3">Arbitrary world frame <MathTex tex="\{W\}" /> (e.g., checkerboard corner) up to global similarity scale.</td>
                    <td className="py-2.5">Anchored to <strong>Camera 1</strong> (<MathTex tex="\{W\} = \{C_1\}" />) via distinct Frame-1 camera/register tokens.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-bold text-stone-900">Speed &amp; Scaling</td>
                    <td className="py-2.5 pr-3">Seconds to minutes (grows with pair matching &amp; nonlinear BA iterations).</td>
                    <td className="py-2.5">~0.04s (1–2 views) to &lt; 1s (tens/hundreds of views) on a single GPU.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-bold text-stone-900">Best Together?</td>
                    <td colSpan={2} className="py-2.5 text-[#15803d] font-medium">
                      Yes! You can feed VGGT&apos;s predicted poses + tracks directly as a super-strong initialization into
                      Levenberg–Marquardt Bundle Adjustment when sub-millimeter precision is needed.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: INTERACTIVE 3D RECONSTRUCTION & FIRST-FRAME ANCHORING
         ===================================================================== */}
      {tab === 'scene3d' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left: Interactive Orbitable 3D Canvas */}
          <div className="xl:col-span-7 paper-card rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e4dccb] bg-[#f8f4ea] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-[#15803d]" />
                Predicted 3D Scene Anchored in Camera 1 (<MathTex tex="\{W\} = \{C_1\}" />)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setReconProgress(0);
                    setAnimatingRecon(true);
                  }}
                  className="px-3 py-1 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  Animate Feed-Forward Pass
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setOrbit({ azimuth: 0.52, elevation: 0.36, distance: 6.4, target: [0.0, 0.05, 1.85], fovDeg: 42 })
                  }
                  className="px-2.5 py-1 rounded-lg bg-[#fffefb] border border-[#dcd2bc] text-xs font-semibold text-stone-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset View
                </button>
              </div>
            </div>

            <div className="p-4 bg-[#faf6ec] space-y-3">
              {/* Toggle: Unprojected Depth + Camera vs Direct Point Map */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="inline-flex p-0.5 rounded-lg bg-[#eae2d0] border border-[#dcd2bc]">
                  <button
                    type="button"
                    onClick={() => setOutputMode('unproj')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                      outputMode === 'unproj' ? 'bg-[#fffefb] text-[#15803d] shadow-xs' : 'text-stone-600'
                    }`}
                  >
                    Unprojected Depth Dᵢ + Camera gᵢ (Sharper!)
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutputMode('pmap')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                      outputMode === 'pmap' ? 'bg-[#fffefb] text-[#b45309] shadow-xs' : 'text-stone-600'
                    }`}
                  >
                    Direct Point Map Head Pᵢ
                  </button>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7e22ce] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showTracks}
                    onChange={(e) => setShowTracks(e.target.checked)}
                    className="accent-purple-600"
                  />
                  Show 3D Point Tracks
                </label>
              </div>

              <canvas
                ref={canvasRef}
                onPointerDown={(e) => {
                  dragRef.current = { active: true, x: e.clientX, y: e.clientY };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (!dragRef.current.active) return;
                  const dx = e.clientX - dragRef.current.x;
                  const dy = e.clientY - dragRef.current.y;
                  dragRef.current = { active: true, x: e.clientX, y: e.clientY };
                  setOrbit((prev) => ({
                    ...prev,
                    azimuth: prev.azimuth - dx * 0.008,
                    elevation: Math.max(-1.1, Math.min(1.2, prev.elevation + dy * 0.008)),
                  }));
                }}
                onPointerUp={() => {
                  dragRef.current.active = false;
                }}
                className="w-full h-[330px] rounded-xl border border-[#e4dccb] cursor-grab active:cursor-grabbing touch-none"
              />

              {/* Direct connection to Week 2 Back-Projection formula */}
              <div className="rounded-xl bg-[#fffefb] border border-[#e4dccb] p-3.5 space-y-1.5 text-xs">
                <div className="font-bold text-[#15803d]">
                  Paper Finding — Connecting VGGT Back to Your Week 2 Back-Projection Formula:
                </div>
                <MathTex
                  tex="\textcolor{#15803d}{P_W(u,v)} = \textcolor{#1d4ed8}{R_i^T}\!\Big(\textcolor{#1d4ed8}{D_i(u,v)}\,\textcolor{#b45309}{K_i^{-1}}\textcolor{#7e22ce}{\begin{bmatrix}u\\v\\1\end{bmatrix}} - \textcolor{#c2410c}{t_i}\Big)"
                  display
                />
                <p className="text-stone-700 leading-relaxed">
                  VGGT predicts <em>both</em> direct 3D point maps <MathTex tex="P_i" /> and depth + camera{' '}
                  <MathTex tex="(D_i, g_i)" />. Unprojecting <MathTex tex="D_i" /> with <MathTex tex="g_i" /> produces
                  even crisper 3D geometry at inference time, while supervising both heads together improves training!
                </p>
              </div>
            </div>
          </div>

          {/* Right: Controls + 9D Camera Token Vector Inspector */}
          <div className="xl:col-span-5 space-y-4">
            <div className="paper-card rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-stone-900">Multi-View Controls</h3>
              <SliderControl
                label="Number of Input Views (N)"
                value={numViews}
                min={1}
                max={6}
                step={1}
                accent="emerald"
                onChange={(v) => {
                  setNumViews(v);
                  setReconProgress(1);
                }}
              />

              <div className="space-y-1.5">
                <div className="text-xs font-bold text-stone-700">Inspect Predicted Camera Head Output gᵢ:</div>
                <div className="flex flex-wrap gap-1.5">
                  {VIRTUAL_CAMS.slice(0, numViews).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => setSelectedView(cam.id)}
                      className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold border cursor-pointer ${
                        activeCam.id === cam.id
                          ? cam.id === 1
                            ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]'
                            : 'bg-[#ffedd5] border-[#c2410c] text-[#9a3412]'
                          : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600'
                      }`}
                    >
                      C{cam.id} {cam.id === 1 ? '(Ref)' : ''}
                    </button>
                  ))}
                </div>
              </div>

              {/* 9D Camera Vector Breakdown */}
              <div className="rounded-xl paper-inset p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-900">
                    Camera {activeCam.id} 9D Pose Vector <MathTex tex={`g_${activeCam.id}`} />
                  </span>
                  {activeCam.id === 1 && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#15803d]">
                      Identity Anchor
                    </span>
                  )}
                </div>
                <MathTex
                  tex={`g_${activeCam.id} = \\big[\\underbrace{\\textcolor{#1d4ed8}{${activeCam.quat.map((x) => fmt(x, 2)).join(',\\,')}}}_{\\text{quaternion } q_${activeCam.id}\\; (4D)},\\; \\underbrace{\\textcolor{#c2410c}{${activeCam.pos.map((x) => fmt(x, 2)).join(',\\,')}}}_{\\text{translation } t_${activeCam.id}\\; (3D)},\\; \\underbrace{\\textcolor{#b45309}{${activeCam.fovDeg}^\\circ,\\, ${Math.round(activeCam.fovDeg * 0.75)}^\\circ}}_{\\text{FoV } (f_x, f_y)\\; (2D)}\\big]`}
                  display
                />
                <p className="text-[11px] text-stone-600 leading-relaxed">
                  {activeCam.id === 1
                    ? 'Because Camera 1 anchors the world coordinate system, its predicted rotation is identity q₁ = (1,0,0,0) and translation is t₁ = (0,0,0). All other views are predicted relative to Camera 1!'
                    : `Camera ${activeCam.id} is predicted directly relative to Camera 1 (dashed orange arrow on canvas) with zero pairwise pose-graph averaging.`}
                </p>
              </div>
            </div>

            <div className="paper-card rounded-2xl p-5 space-y-2.5 text-xs text-stone-700 leading-relaxed">
              <div className="font-bold text-stone-900">Why Does Frame-1 Anchoring Matter?</div>
              <p>
                A 3D reconstruction from photos only has meaning up to a rigid transformation (and scale). By giving
                Frame 1 its own learnable camera/register token, VGGT breaks permutation symmetry cleanly so every
                predicted camera <MathTex tex="g_i" /> and every point map <MathTex tex="P_i" /> lives in the exact
                same reference frame <MathTex tex="\{C_1\}" />.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: MULTI-TASK LOSSES & INTERACTIVE ALEATORIC CONFIDENCE
         ===================================================================== */}
      {tab === 'losses' && (
        <div className="space-y-6">
          {/* Full Multi-Task Objective */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-stone-900">End-to-End Multi-Task Training Objective</h3>
            <div className="rounded-xl paper-inset p-3.5">
              <MathTex
                tex="\mathcal{L}_{\text{VGGT}} = \underbrace{\mathcal{L}_{\text{camera}}}_{\textcolor{#1d4ed8}{\text{Huber on } g_i}} + \underbrace{\mathcal{L}_{\text{depth}}}_{\textcolor{#15803d}{\text{Depth + conf } \Sigma^D + \nabla}} + \underbrace{\mathcal{L}_{\text{pmap}}}_{\textcolor{#b45309}{\text{3D pts + conf } \Sigma^P + \nabla}} + \lambda \underbrace{\mathcal{L}_{\text{track}}}_{\textcolor{#7e22ce}{\text{CoTracker } L_1 + \text{vis}}}"
                display
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl bg-[#eff6ff] border border-[#93c5fd] p-3.5 space-y-1">
                <div className="font-bold text-[#1d4ed8]">1. Camera Loss</div>
                <p className="text-stone-700 leading-relaxed">
                  Huber loss between predicted 9D camera vector <MathTex tex="\hat{g}_i" /> and ground truth{' '}
                  <MathTex tex="g_i" /> across all views (summed across Camera Head refinement layers).
                </p>
              </div>
              <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-3.5 space-y-1">
                <div className="font-bold text-[#15803d]">2. Depth Loss</div>
                <p className="text-stone-700 leading-relaxed">
                  Confidence-weighted depth error plus spatial gradient loss (<MathTex tex="\nabla D" />) to keep
                  object edges razor sharp.
                </p>
              </div>
              <div className="rounded-xl bg-[#fef9e7] border border-[#fcd34d] p-3.5 space-y-1">
                <div className="font-bold text-[#92400e]">3. Point Map Loss</div>
                <p className="text-stone-700 leading-relaxed">
                  Confidence-weighted 3D coordinate error in Frame 1&apos;s scale-normalized frame (normalized by mean
                  point distance from origin).
                </p>
              </div>
              <div className="rounded-xl bg-[#faf5ff] border border-[#d8b4fe] p-3.5 space-y-1">
                <div className="font-bold text-[#7e22ce]">4. Tracking Loss</div>
                <p className="text-stone-700 leading-relaxed">
                  CoTracker-style <MathTex tex="L_1" /> trajectory loss + visibility BCE on dense tracking features{' '}
                  <MathTex tex="T_i" /> (weighted by <MathTex tex="\lambda = 0.05" />).
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Aleatoric Uncertainty / Confidence Visualizer */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-7 paper-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-stone-900">
                    Interactive Aleatoric Uncertainty Loss (<MathTex tex="\Sigma" /> Confidence)
                  </h3>
                  <p className="text-xs text-stone-600 mt-0.5">
                    Why doesn&apos;t sky or reflection noise ruin training? VGGT predicts a per-pixel confidence{' '}
                    <MathTex tex="\Sigma" /> that minimizes <MathTex tex="\Sigma \cdot e - \alpha \log \Sigma" />!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPredConf(+optConf.toFixed(2))}
                  className="px-3 py-1.5 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Snap Σ to Optimum (α/e)
                </button>
              </div>

              {/* SVG Loss Curve L(Sigma) vs Sigma */}
              <svg
                viewBox="0 0 460 215"
                style={{ backgroundColor: '#fdfbf5' }}
                className="w-full h-auto rounded-xl border border-[#e4dccb]"
              >
                <defs>
                  <pattern id="loss-dot-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                    <circle cx="10" cy="10" r="1" fill="#ded6c6" />
                  </pattern>
                </defs>
                <rect x={0} y={0} width={460} height={215} fill="#fdfbf5" />
                <rect x={0} y={0} width={460} height={215} fill="url(#loss-dot-grid)" />

                {(() => {
                  const padL = 48;
                  const padR = 24;
                  const padT = 24;
                  const padB = 34;
                  const plotW = 460 - padL - padR;
                  const plotH = 215 - padT - padB;
                  const maxSigma = 5.0;

                  // Compute curve samples for Sigma in [0.15, 5.0]
                  const samples: { s: number; y: number }[] = [];
                  for (let i = 0; i <= 80; i++) {
                    const s = 0.15 + (i / 80) * (maxSigma - 0.15);
                    samples.push({ s, y: s * pixelError - alphaPenalty * Math.log(s) });
                  }
                  const minY = Math.min(...samples.map((p) => p.y), optimalLossVal) - 0.15;
                  const maxY = Math.max(...samples.map((p) => p.y), currentLossVal, minY + 1.2);
                  const toX = (s: number) => padL + ((s - 0.15) / (maxSigma - 0.15)) * plotW;
                  const toY = (v: number) => padT + plotH - ((v - minY) / (maxY - minY || 1)) * plotH;

                  const polyPts = samples.map((p) => `${toX(p.s).toFixed(1)},${toY(p.y).toFixed(1)}`).join(' ');
                  const curX = toX(Math.max(0.15, Math.min(maxSigma, predConf)));
                  const curY = toY(currentLossVal);
                  const optX = toX(optConf);
                  const optY = toY(optimalLossVal);

                  return (
                    <>
                      {/* Axes */}
                      <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#78716c" strokeWidth={1.4} />
                      <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="#78716c" strokeWidth={1.4} />
                      <text x={padL + plotW / 2} y={205} textAnchor="middle" fill="#57534e" fontSize={10.5} fontWeight={700}>
                        Predicted Pixel Confidence Σ
                      </text>
                      <text x={16} y={padT + plotH / 2} textAnchor="middle" fill="#57534e" fontSize={10.5} fontWeight={700} transform={`rotate(-90 16 ${padT + plotH / 2})`}>
                        Loss ℓ(Σ)
                      </text>

                      {/* Loss Curve */}
                      <polyline points={polyPts} fill="none" stroke="#c2410c" strokeWidth={2.8} />

                      {/* Optimal point marker */}
                      <line x1={optX} y1={optY} x2={optX} y2={padT + plotH} stroke="#15803d" strokeWidth={1.4} strokeDasharray="4 3" />
                      <circle cx={optX} cy={optY} r={5.5} fill="#15803d" stroke="#fffefb" strokeWidth={1.8} />
                      <text x={Math.min(370, Math.max(55, optX + 8))} y={Math.max(36, optY - 8)} fill="#15803d" fontSize={10.5} fontWeight={800} fontFamily="JetBrains Mono">
                        Optimum Σ* = {optConf.toFixed(2)}
                      </text>

                      {/* Current user Σ marker */}
                      <circle cx={curX} cy={curY} r={6.5} fill="#7e22ce" stroke="#fffefb" strokeWidth={2} />
                      <text x={Math.min(370, Math.max(55, curX - 36))} y={Math.min(padT + plotH - 8, curY - 12)} fill="#7e22ce" fontSize={10.5} fontWeight={800} fontFamily="JetBrains Mono">
                        Σ={predConf.toFixed(2)} → ℓ={currentLossVal.toFixed(2)}
                      </text>
                    </>
                  );
                })()}
              </svg>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <SliderControl
                  label={<>Depth/3D Error <MathTex tex="e" /></>}
                  value={pixelError}
                  min={0.08}
                  max={1.8}
                  step={0.04}
                  decimals={2}
                  accent="rose"
                  onChange={setPixelError}
                />
                <SliderControl
                  label={<>Confidence <MathTex tex="\Sigma" /></>}
                  value={predConf}
                  min={0.15}
                  max={5.0}
                  step={0.05}
                  decimals={2}
                  accent="violet"
                  onChange={setPredConf}
                />
                <SliderControl
                  label={<>Penalty <MathTex tex="\alpha" /></>}
                  value={alphaPenalty}
                  min={0.1}
                  max={0.8}
                  step={0.05}
                  decimals={2}
                  accent="amber"
                  onChange={setAlphaPenalty}
                />
              </div>

              <div className="flex flex-wrap gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setPixelError(0.12);
                    setAlphaPenalty(0.2);
                    setPredConf(1.67);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#eef8f0] border border-[#86efac] text-[#15803d] font-bold cursor-pointer"
                >
                  Sharp Corner (low e=0.12 → high Σ*)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPixelError(1.4);
                    setAlphaPenalty(0.2);
                    setPredConf(0.15);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#fff7ed] border border-[#fdba74] text-[#9a3412] font-bold cursor-pointer"
                >
                  Sky / Occlusion (high e=1.40 → low Σ*)
                </button>
              </div>
            </div>

            {/* Right: Key Paper Insights */}
            <div className="xl:col-span-5 space-y-4">
              <div className="paper-card rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-stone-900">Why Predict All 4 Outputs Jointly?</h3>
                <p className="text-xs text-stone-700 leading-relaxed">
                  At first glance, predicting <strong>both</strong> direct 3D point maps <MathTex tex="P_i" /> and
                  depth + camera <MathTex tex="(D_i, g_i)" /> seems redundant — because you can compute{' '}
                  <MathTex tex="P_i" /> from <MathTex tex="D_i" /> and <MathTex tex="g_i" /> using back-projection!
                </p>
                <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-3 text-xs text-stone-800 space-y-1.5">
                  <div className="font-bold text-[#15803d]">The VGGT Over-Complete Geometry Finding:</div>
                  <p className="leading-relaxed">
                    Supervising all four related 3D tasks together forces the shared Alternating-Attention backbone to
                    learn a much richer, globally consistent internal 3D representation — boosting accuracy on{' '}
                    <strong>every</strong> individual task compared to training single-task models!
                  </p>
                </div>
              </div>

              <div className="paper-card rounded-2xl p-5 space-y-2.5 text-xs text-stone-700">
                <div className="font-bold text-stone-900">Quick VGGT Cheat Sheet</div>
                <ul className="space-y-1.5">
                  <li className="flex items-start gap-2">
                    <ArrowRight className="w-3.5 h-3.5 text-[#7e22ce] shrink-0 mt-0.5" />
                    <span><strong>Backbone:</strong> DINOv2-L patchifier + 24 Alternating-Attention layers (~1.2B params).</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <ArrowRight className="w-3.5 h-3.5 text-[#15803d] shrink-0 mt-0.5" />
                    <span><strong>Scale normalization:</strong> Training scenes normalized by mean 3D distance so losses stay well-conditioned across rooms and outdoor scenes.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <ArrowRight className="w-3.5 h-3.5 text-[#1d4ed8] shrink-0 mt-0.5" />
                    <span><strong>Zero 3D inductive bias needed:</strong> Plain Vision Transformer attention learns epipolar &amp; multi-view geometry directly from data!</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <ArrowRight className="w-3.5 h-3.5 text-[#c2410c] shrink-0 mt-0.5" />
                    <span><strong>Optional BA:</strong> Feed-forward output is already state-of-the-art; adding optional LM Bundle Adjustment refines poses even further.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
