import { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Pause,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  RotateCcw,
  Compass,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import {
  ExpandableDerivation,
  WorkedExampleBox,
} from '../../components/NotebookPrimitives';

type FocusFamily = 'all' | 'horiz' | 'vert' | 'probe';

interface Pt2 {
  x: number;
  y: number;
}

function applyH(
  x: number,
  y: number,
  h11: number,
  h12: number,
  h21: number,
  h22: number,
  h31: number,
  h32: number,
): { x: number; y: number; w: number } {
  const w = h31 * x + h32 * y + 1;
  return {
    x: (h11 * x + h12 * y) / w,
    y: (h21 * x + h22 * y) / w,
    w,
  };
}

function fmtSigned(n: number, d = 2): string {
  if (Math.abs(n) < 1e-6) return (0).toFixed(d);
  return n.toFixed(d);
}

/**
 * Interactive visualization explaining the exact condition on a projective
 * transformation (homography) H so that parallel lines remain parallel:
 *   h31 = 0 AND h32 = 0 (with det(H) != 0, h33 != 0) => H is an affine map!
 */
export function HomographyParallelLab() {
  // Bottom projective row (the crucial parameters!)
  const [h31, setH31] = useState<number>(0.18);
  const [h32, setH32] = useState<number>(0.0);

  // Upper-left 2x2 affine block controlled via rotation & shear so det(A) = 1 always
  const [rotDeg, setRotDeg] = useState<number>(0);
  const [shear, setShear] = useState<number>(0);

  // Optional 3rd parallel pair (custom direction angle phi) to prove "for ALL directions"
  const [showProbe, setShowProbe] = useState<boolean>(false);
  const [probeDeg, setProbeDeg] = useState<number>(45);

  // Highlighted line family synced between matrix H, formulas, and SVGs
  const [focusFamily, setFocusFamily] = useState<FocusFamily>('all');

  // Smooth Affine <-> Projective animation
  const [animating, setAnimating] = useState<boolean>(false);

  useEffect(() => {
    if (!animating) return;
    let rafId = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - t0) / 1000;
      // Smooth oscillation between 0 (Affine) and 0.19 (Projective)
      const phase = 0.5 - 0.5 * Math.cos(elapsed * 1.45);
      setH31(Number((0.19 * phase).toFixed(3)));
      setH32(Number((0.15 * phase).toFixed(3)));
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [animating]);

  // Compute exact H entries (t_x = t_y = 0, h33 = 1 => det(H) = det(A) = 1 != 0)
  const H = useMemo(() => {
    const rad = (rotDeg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    // A = R(theta) * [[1, shear], [0, 1]]
    const h11 = c;
    const h12 = c * shear - s;
    const h21 = s;
    const h22 = s * shear + c;
    return { h11, h12, h21, h22, h31, h32 };
  }, [rotDeg, shear, h31, h32]);

  const horizParallel = Math.abs(h31) < 1e-4;
  const vertParallel = Math.abs(h32) < 1e-4;
  const isAffine = horizParallel && vertParallel;

  // Exact Vanishing Points:
  // Horizontal family direction d_x = [1, 0, 0]^T => H d_x = [h11, h21, h31]^T
  const vpX: Pt2 | null = horizParallel
    ? null
    : { x: H.h11 / h31, y: H.h21 / h31 };
  // Vertical family direction d_y = [0, 1, 0]^T => H d_y = [h12, h22, h32]^T
  const vpY: Pt2 | null = vertParallel
    ? null
    : { x: H.h12 / h32, y: H.h22 / h32 };

  // Probe parallel pair direction d_phi = [cos phi, sin phi, 0]^T
  const probeRad = (probeDeg * Math.PI) / 180;
  const probeDx = Math.cos(probeRad);
  const probeDy = Math.sin(probeRad);
  const probeW = h31 * probeDx + h32 * probeDy;
  const probeParallel = Math.abs(probeW) < 1e-3;
  const vpProbe: Pt2 | null = probeParallel
    ? null
    : {
        x: (H.h11 * probeDx + H.h12 * probeDy) / probeW,
        y: (H.h21 * probeDx + H.h22 * probeDy) / probeW,
      };

  // Presets
  const applyPreset = (name: 'affine' | 'zhang_h2' | 'full_proj' | 'reset') => {
    setAnimating(false);
    if (name === 'affine') {
      setH31(0);
      setH32(0);
      setRotDeg(16);
      setShear(0.45);
      setShowProbe(false);
      setFocusFamily('all');
    } else if (name === 'zhang_h2') {
      setH31(0.18);
      setH32(0);
      setRotDeg(0);
      setShear(0);
      setShowProbe(false);
      setFocusFamily('all');
    } else if (name === 'full_proj') {
      setH31(0.18);
      setH32(0.18);
      setRotDeg(0);
      setShear(0);
      setShowProbe(true);
      setProbeDeg(135); // orthogonal to (0.18, 0.18) => stays parallel!
      setFocusFamily('all');
    } else {
      setH31(0);
      setH32(0);
      setRotDeg(0);
      setShear(0);
      setShowProbe(false);
      setFocusFamily('all');
    }
  };

  const snapProbeOrthogonal = () => {
    if (isAffine) {
      setProbeDeg(45);
      return;
    }
    // Direction d = (-h32, h31) satisfies h31*dx + h32*dy = 0
    const deg = (Math.atan2(h31, -h32) * 180) / Math.PI;
    const normalized = ((Math.round(deg) % 180) + 180) % 180;
    setProbeDeg(normalized);
    setShowProbe(true);
    setFocusFamily('probe');
  };

  // SVG Coordinate Mappings
  // Left (Input Plane): x, y in [-3.1, 3.1] mapped to 320x280
  const LW = 320;
  const LH = 280;
  const leftScale = 44;
  const toLeft = (x: number, y: number): Pt2 => ({
    x: LW / 2 + x * leftScale,
    y: LH / 2 - y * leftScale,
  });

  // Right (Transformed Plane): wider range [-7.8, 7.8] x [-6.0, 6.0] mapped to 460x340
  const RW = 460;
  const RH = 340;
  const rightScale = 27.5;
  const toRight = (x: number, y: number): Pt2 => ({
    x: RW / 2 + x * rightScale,
    y: RH / 2 - y * rightScale,
  });

  const gridVals = [-2, -1, 0, 1, 2];

  // Build transformed grid line endpoints (straight lines stay straight under any homography H!)
  const horizLines = useMemo(() => {
    return gridVals.map((y) => {
      const p0 = applyH(-2, y, H.h11, H.h12, H.h21, H.h22, H.h31, H.h32);
      const p1 = applyH(2, y, H.h11, H.h12, H.h21, H.h22, H.h31, H.h32);
      return { y, p0, p1 };
    });
  }, [H]);

  const vertLines = useMemo(() => {
    return gridVals.map((x) => {
      const p0 = applyH(x, -2, H.h11, H.h12, H.h21, H.h22, H.h31, H.h32);
      const p1 = applyH(x, 2, H.h11, H.h12, H.h21, H.h22, H.h31, H.h32);
      return { x, p0, p1 };
    });
  }, [H]);

  // Two parallel probe lines offset symmetrically along normal (-sin phi, cos phi)
  const probeLines = useMemo(() => {
    const nx = -probeDy;
    const ny = probeDx;
    return [-0.85, 0.85].map((offset) => {
      const x0 = offset * nx - 2.1 * probeDx;
      const y0 = offset * ny - 2.1 * probeDy;
      const x1 = offset * nx + 2.1 * probeDx;
      const y1 = offset * ny + 2.1 * probeDy;
      const t0 = applyH(x0, y0, H.h11, H.h12, H.h21, H.h22, H.h31, H.h32);
      const t1 = applyH(x1, y1, H.h11, H.h12, H.h21, H.h22, H.h31, H.h32);
      return { offset, in0: { x: x0, y: y0 }, in1: { x: x1, y: y1 }, t0, t1 };
    });
  }, [H, probeDx, probeDy]);

  // Helper to check if a transformed point is comfortably inside right SVG viewport
  const inRightBox = (p: Pt2 | null): boolean => {
    if (!p) return false;
    const s = toRight(p.x, p.y);
    return s.x >= 14 && s.x <= RW - 14 && s.y >= 14 && s.y <= RH - 14;
  };

  // Compute an extended ray from segment midpoint toward VP (clamped to length 28 in world coords so SVG clips cleanly)
  const rayEndpointToVP = (pStart: Pt2, vp: Pt2): Pt2 => {
    const dx = vp.x - pStart.x;
    const dy = vp.y - pStart.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-6) return vp;
    // If VP is inside or near box, stop right at VP; if very far, extend 25 units toward it
    if (dist <= 22) return vp;
    return {
      x: pStart.x + (dx / dist) * 25,
      y: pStart.y + (dy / dist) * 25,
    };
  };

  // Vanishing line endpoints connecting vpX and vpY (extended across viewport when both exist)
  const vanishingLinePts = useMemo(() => {
    if (!vpX || !vpY) return null;
    const dx = vpY.x - vpX.x;
    const dy = vpY.y - vpX.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-5) return null;
    const ux = dx / len;
    const uy = dy / len;
    return {
      a: toRight(vpX.x - ux * 16, vpX.y - uy * 16),
      b: toRight(vpY.x + ux * 16, vpY.y + uy * 16),
    };
  }, [vpX, vpY]);

  // Highlight opacity helper
  const famOpacity = (fam: 'horiz' | 'vert' | 'probe') =>
    focusFamily === 'all' || focusFamily === fam ? 1 : 0.22;

  return (
    <div className="space-y-6">
      {/* =====================================================================
          HERO ANSWER CARD — EXAM-READY RULE
         ===================================================================== */}
      <div className="paper-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#c2410c]">
              Exercise · Projective Transformation H &amp; Parallelism
            </div>
            <h3 className="text-lg font-extrabold text-stone-900 mt-0.5">
              When Do Parallel Lines Remain Parallel Under a Homography <MathTex tex="H" />?
            </h3>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 ${
              isAffine
                ? 'bg-[#dcfce7] text-[#15803d] border-[#86efac]'
                : 'bg-[#ffedd5] text-[#c2410c] border-[#fdba74]'
            }`}
          >
            {isAffine ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" /> Affine: ALL parallel lines stay parallel
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5" /> Projective: Parallel lines converge!
              </>
            )}
          </span>
        </div>

        {/* Crisp Answer Box */}
        <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-7 space-y-2">
            <div className="text-xs font-bold text-stone-700">
              Exact Condition (Necessary &amp; Sufficient):
            </div>
            <div className="rounded-lg bg-[#fffefb] border border-[#dfd7c6] px-3 py-2 overflow-x-auto">
              <MathTex
                tex="H = \begin{bmatrix} h_{11} & h_{12} & h_{13} \\ h_{21} & h_{22} & h_{23} \\ \textcolor{#c2410c}{h_{31}} & \textcolor{#c2410c}{h_{32}} & h_{33} \end{bmatrix} \quad\text{preserves ALL parallel lines} \iff \textcolor{#c2410c}{h_{31} = 0 \;\text{ and }\; h_{32} = 0}"
                display
              />
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              (with <MathTex tex="\det(H) \neq 0" /> and <MathTex tex="h_{33} \neq 0" />, so normalizing by <MathTex tex="h_{33}" /> turns <MathTex tex="H" /> into an{' '}
              <strong className="text-[#15803d]">affine transformation</strong>{' '}
              <MathTex tex="H_{\text{aff}} = \begin{bmatrix} A & t \\ 0^T & 1 \end{bmatrix}" />).
            </p>
          </div>

          <div className="lg:col-span-5 rounded-xl bg-[#fff7ed] border border-[#fdba74] p-3.5 space-y-1.5 text-xs text-stone-700">
            <div className="font-bold text-[#c2410c] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Geometric &amp; Camera Meaning
            </div>
            <p className="leading-relaxed">
              • In projective geometry, parallel lines intersect at a <strong>point at infinity</strong>{' '}
              <MathTex tex="p_\infty = [d_x, d_y, 0]^T" />. Setting <MathTex tex="\textcolor{#c2410c}{h_{31}=h_{32}=0}" /> keeps the 3rd coordinate zero, so the <strong>line at infinity <MathTex tex="l_\infty" /> maps to itself</strong>.
            </p>
            <p className="leading-relaxed">
              • Between two viewpoints of a 3D plane (like Zhang&apos;s <MathTex tex="H_1" /> vs <MathTex tex="H_2" />!), this happens when the camera plane is <strong>parallel to the scene plane</strong> (no perspective tilt / pure fronto-parallel or affine view).
            </p>
          </div>
        </div>
      </div>

      {/* =====================================================================
          INTERACTIVE DUAL-PLANE VISUALIZATION + CONTROLS
         ===================================================================== */}
      <div className="paper-card rounded-2xl p-5 space-y-5">
        {/* Preset Bar & Animation Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mr-1">
              Presets:
            </span>
            <button
              type="button"
              onClick={() => applyPreset('affine')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                isAffine && (rotDeg !== 0 || shear !== 0)
                  ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]'
                  : 'bg-[#f8f4ea] border-[#dcd2bc] text-stone-700 hover:bg-[#eee7d8]'
              }`}
            >
              ✓ Affine (Shear + Rotate, h₃₁=h₃₂=0)
            </button>
            <button
              type="button"
              onClick={() => applyPreset('zhang_h2')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                !horizParallel && vertParallel
                  ? 'bg-[#ffedd5] border-[#c2410c] text-[#c2410c]'
                  : 'bg-[#f8f4ea] border-[#dcd2bc] text-stone-700 hover:bg-[#eee7d8]'
              }`}
            >
              Tilt X Only (h₃₁=0.18, h₃₂=0 · like H₂)
            </button>
            <button
              type="button"
              onClick={() => applyPreset('full_proj')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                !horizParallel && !vertParallel
                  ? 'bg-[#f3e8ff] border-[#7e22ce] text-[#7e22ce]'
                  : 'bg-[#f8f4ea] border-[#dcd2bc] text-stone-700 hover:bg-[#eee7d8]'
              }`}
            >
              Full Projective + Vanishing Line
            </button>
            <button
              type="button"
              onClick={() => applyPreset('reset')}
              className="px-2 py-1 rounded-lg text-xs font-semibold border border-[#dcd2bc] bg-[#f8f4ea] hover:bg-[#eee7d8] text-stone-600 inline-flex items-center gap-1 cursor-pointer"
              title="Reset to identity"
            >
              <RotateCcw className="w-3 h-3" /> Identity
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAnimating((a) => !a)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
              animating
                ? 'bg-[#c2410c] hover:bg-[#9a3412] text-white'
                : 'bg-[#1d4ed8] hover:bg-[#1e40af] text-white'
            }`}
          >
            {animating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {animating ? 'Pause Animation' : 'Animate Affine ↔ Projective'}
          </button>
        </div>

        {/* Dual SVG Diagrams */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* LEFT SVG: Source Image Plane / Board */}
          <div className="lg:col-span-5 rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs font-bold text-stone-800">
                View 1 (Source Plane <MathTex tex="(x, y)" />)
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#dcfce7] text-[#15803d] border border-[#86efac] font-bold">
                Parallel Grid
              </span>
            </div>

            <svg
              viewBox={`0 0 ${LW} ${LH}`}
              className="w-full h-auto rounded-lg border border-[#e5decb]"
              style={{ backgroundColor: '#fdfbf5' }}
            >
              <defs>
                <pattern id="hpar-dots-l" width="16" height="16" patternUnits="userSpaceOnUse">
                  <circle cx="8" cy="8" r="0.8" fill="#d6cbb4" />
                </pattern>
              </defs>
              <rect x={0} y={0} width={LW} height={LH} fill="#fdfbf5" />
              <rect x={0} y={0} width={LW} height={LH} fill="url(#hpar-dots-l)" />

              {/* Subtle axes */}
              <line x1={16} y1={LH / 2} x2={LW - 16} y2={LH / 2} stroke="#cbd5e1" strokeWidth={1} strokeDasharray="3 3" />
              <line x1={LW / 2} y1={16} x2={LW / 2} y2={LH - 16} stroke="#cbd5e1" strokeWidth={1} strokeDasharray="3 3" />
              <text x={LW - 24} y={LH / 2 - 6} fontSize={10} fill="#64748b" fontWeight={700}>x</text>
              <text x={LW / 2 + 6} y={24} fontSize={10} fill="#64748b" fontWeight={700}>y</text>

              {/* Green Horizontal Parallel Family */}
              <g opacity={famOpacity('horiz')}>
                {gridVals.map((y) => {
                  const a = toLeft(-2, y);
                  const b = toLeft(2, y);
                  return (
                    <line
                      key={`lh-${y}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="#15803d"
                      strokeWidth={y === 0 ? 2.4 : 1.8}
                      strokeLinecap="round"
                    />
                  );
                })}
                {/* Direction arrow d_x = (1,0) */}
                <line x1={toLeft(-1.5, 2.38).x} y1={toLeft(-1.5, 2.38).y} x2={toLeft(0.5, 2.38).x} y2={toLeft(0.5, 2.38).y} stroke="#15803d" strokeWidth={2} />
                <polygon
                  points={`${toLeft(0.65, 2.38).x},${toLeft(0.65, 2.38).y} ${toLeft(0.35, 2.52).x},${toLeft(0.35, 2.52).y} ${toLeft(0.35, 2.24).x},${toLeft(0.35, 2.24).y}`}
                  fill="#15803d"
                />
                <text x={toLeft(0.8, 2.31).x} y={toLeft(0.8, 2.31).y} fontSize={10} fill="#15803d" fontWeight={700}>
                  dₓ=(1,0)
                </text>
              </g>

              {/* Blue Vertical Parallel Family */}
              <g opacity={famOpacity('vert')}>
                {gridVals.map((x) => {
                  const a = toLeft(x, -2);
                  const b = toLeft(x, 2);
                  return (
                    <line
                      key={`lv-${x}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="#1d4ed8"
                      strokeWidth={x === 0 ? 2.4 : 1.8}
                      strokeLinecap="round"
                    />
                  );
                })}
                {/* Direction arrow d_y = (0,1) */}
                <line x1={toLeft(-2.45, -0.8).x} y1={toLeft(-2.45, -0.8).y} x2={toLeft(-2.45, 0.9).x} y2={toLeft(-2.45, 0.9).y} stroke="#1d4ed8" strokeWidth={2} />
                <polygon
                  points={`${toLeft(-2.45, 1.08).x},${toLeft(-2.45, 1.08).y} ${toLeft(-2.58, 0.78).x},${toLeft(-2.58, 0.78).y} ${toLeft(-2.32, 0.78).x},${toLeft(-2.32, 0.78).y}`}
                  fill="#1d4ed8"
                />
                <text x={toLeft(-2.98, 1.35).x} y={toLeft(-2.98, 1.35).y} fontSize={10} fill="#1d4ed8" fontWeight={700}>
                  dᵧ=(0,1)
                </text>
              </g>

              {/* Optional Purple Custom Parallel Probe Pair */}
              {showProbe && (
                <g opacity={famOpacity('probe')}>
                  {probeLines.map((pl) => {
                    const a = toLeft(pl.in0.x, pl.in0.y);
                    const b = toLeft(pl.in1.x, pl.in1.y);
                    return (
                      <line
                        key={`lp-${pl.offset}`}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke="#7e22ce"
                        strokeWidth={2.3}
                        strokeDasharray="6 3"
                      />
                    );
                  })}
                </g>
              )}
            </svg>

            <div className="mt-2 flex flex-wrap gap-1.5 text-[10.5px]">
              <button
                type="button"
                onClick={() => setFocusFamily(focusFamily === 'horiz' ? 'all' : 'horiz')}
                className={`px-2 py-0.5 rounded border font-bold cursor-pointer transition ${
                  focusFamily === 'horiz'
                    ? 'bg-[#15803d] text-white border-[#15803d]'
                    : 'bg-[#dcfce7] text-[#15803d] border-[#86efac]'
                }`}
              >
                ■ Green Horizontal (h₃₁)
              </button>
              <button
                type="button"
                onClick={() => setFocusFamily(focusFamily === 'vert' ? 'all' : 'vert')}
                className={`px-2 py-0.5 rounded border font-bold cursor-pointer transition ${
                  focusFamily === 'vert'
                    ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                    : 'bg-[#dbeafe] text-[#1d4ed8] border-[#93c5fd]'
                }`}
              >
                ▲ Blue Vertical (h₃₂)
              </button>
              {showProbe && (
                <button
                  type="button"
                  onClick={() => setFocusFamily(focusFamily === 'probe' ? 'all' : 'probe')}
                  className={`px-2 py-0.5 rounded border font-bold cursor-pointer transition ${
                    focusFamily === 'probe'
                      ? 'bg-[#7e22ce] text-white border-[#7e22ce]'
                      : 'bg-[#f3e8ff] text-[#7e22ce] border-[#d8b4fe]'
                  }`}
                >
                  ● Purple Probe ({probeDeg}°)
                </button>
              )}
            </div>
          </div>

          {/* RIGHT SVG: Transformed Plane H(x,y) with Vanishing Points & Vanishing Line */}
          <div className="lg:col-span-7 rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-3 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="text-xs font-bold text-stone-800">
                View 2 (Transformed Plane <MathTex tex="p' \sim H p" />)
              </div>
              <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                <span
                  className={`px-2 py-0.5 rounded border ${
                    horizParallel
                      ? 'bg-[#dcfce7] text-[#15803d] border-[#86efac]'
                      : 'bg-[#ffedd5] text-[#c2410c] border-[#fdba74]'
                  }`}
                >
                  Green: {horizParallel ? 'Parallel (VPₓ at ∞) ✓' : `Converges at VPₓ`}
                </span>
                <span
                  className={`px-2 py-0.5 rounded border ${
                    vertParallel
                      ? 'bg-[#dbeafe] text-[#1d4ed8] border-[#93c5fd]'
                      : 'bg-[#ffedd5] text-[#c2410c] border-[#fdba74]'
                  }`}
                >
                  Blue: {vertParallel ? 'Parallel (VPᵧ at ∞) ✓' : `Converges at VPᵧ`}
                </span>
              </div>
            </div>

            <svg
              viewBox={`0 0 ${RW} ${RH}`}
              className="w-full h-auto rounded-lg border border-[#e5decb]"
              style={{ backgroundColor: '#fdfbf5' }}
            >
              <defs>
                <pattern id="hpar-dots-r" width="16" height="16" patternUnits="userSpaceOnUse">
                  <circle cx="8" cy="8" r="0.8" fill="#d6cbb4" />
                </pattern>
              </defs>
              <rect x={0} y={0} width={RW} height={RH} fill="#fdfbf5" />
              <rect x={0} y={0} width={RW} height={RH} fill="url(#hpar-dots-r)" />

              {/* Origin axes */}
              <line x1={12} y1={RH / 2} x2={RW - 12} y2={RH / 2} stroke="#e2e8f0" strokeWidth={1} strokeDasharray="3 3" />
              <line x1={RW / 2} y1={12} x2={RW / 2} y2={RH - 12} stroke="#e2e8f0" strokeWidth={1} strokeDasharray="3 3" />

              {/* Vanishing Line l'_inf connecting VP_x and VP_y when BOTH are finite */}
              {vanishingLinePts && (
                <g>
                  <line
                    x1={vanishingLinePts.a.x}
                    y1={vanishingLinePts.a.y}
                    x2={vanishingLinePts.b.x}
                    y2={vanishingLinePts.b.y}
                    stroke="#c2410c"
                    strokeWidth={2}
                    strokeDasharray="7 4"
                    opacity={0.85}
                  />
                  {vpX && vpY && (
                    <text
                      x={(toRight(vpX.x, vpX.y).x + toRight(vpY.x, vpY.y).x) / 2 + 8}
                      y={(toRight(vpX.x, vpX.y).y + toRight(vpY.x, vpY.y).y) / 2 - 6}
                      fontSize={10}
                      fill="#c2410c"
                      fontWeight={800}
                    >
                      Vanishing line l′∞
                    </text>
                  )}
                </g>
              )}

              {/* Dashed extensions to VP_x (Green) */}
              {vpX && (
                <g opacity={famOpacity('horiz') * 0.65}>
                  {horizLines.map((ln) => {
                    const pMid = { x: (ln.p0.x + ln.p1.x) / 2, y: (ln.p0.y + ln.p1.y) / 2 };
                    const end = rayEndpointToVP(pMid, vpX);
                    const s0 = toRight(ln.p0.x, ln.p0.y);
                    const sEnd = toRight(end.x, end.y);
                    return (
                      <line
                        key={`rx-${ln.y}`}
                        x1={s0.x}
                        y1={s0.y}
                        x2={sEnd.x}
                        y2={sEnd.y}
                        stroke="#15803d"
                        strokeWidth={1.1}
                        strokeDasharray="4 4"
                      />
                    );
                  })}
                </g>
              )}

              {/* Dashed extensions to VP_y (Blue) */}
              {vpY && (
                <g opacity={famOpacity('vert') * 0.65}>
                  {vertLines.map((ln) => {
                    const pMid = { x: (ln.p0.x + ln.p1.x) / 2, y: (ln.p0.y + ln.p1.y) / 2 };
                    const end = rayEndpointToVP(pMid, vpY);
                    const s0 = toRight(ln.p0.x, ln.p0.y);
                    const sEnd = toRight(end.x, end.y);
                    return (
                      <line
                        key={`ry-${ln.x}`}
                        x1={s0.x}
                        y1={s0.y}
                        x2={sEnd.x}
                        y2={sEnd.y}
                        stroke="#1d4ed8"
                        strokeWidth={1.1}
                        strokeDasharray="4 4"
                      />
                    );
                  })}
                </g>
              )}

              {/* Transformed Green Horizontal Grid Segments */}
              <g opacity={famOpacity('horiz')}>
                {horizLines.map((ln) => {
                  const a = toRight(ln.p0.x, ln.p0.y);
                  const b = toRight(ln.p1.x, ln.p1.y);
                  return (
                    <line
                      key={`rh-${ln.y}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="#15803d"
                      strokeWidth={ln.y === 0 ? 2.6 : 1.9}
                      strokeLinecap="round"
                    />
                  );
                })}
              </g>

              {/* Transformed Blue Vertical Grid Segments */}
              <g opacity={famOpacity('vert')}>
                {vertLines.map((ln) => {
                  const a = toRight(ln.p0.x, ln.p0.y);
                  const b = toRight(ln.p1.x, ln.p1.y);
                  return (
                    <line
                      key={`rv-${ln.x}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="#1d4ed8"
                      strokeWidth={ln.x === 0 ? 2.6 : 1.9}
                      strokeLinecap="round"
                    />
                  );
                })}
              </g>

              {/* Optional Purple Probe Parallel Pair + its Vanishing Point */}
              {showProbe && (
                <g opacity={famOpacity('probe')}>
                  {vpProbe &&
                    probeLines.map((pl) => {
                      const pMid = { x: (pl.t0.x + pl.t1.x) / 2, y: (pl.t0.y + pl.t1.y) / 2 };
                      const end = rayEndpointToVP(pMid, vpProbe);
                      const s0 = toRight(pl.t0.x, pl.t0.y);
                      const sEnd = toRight(end.x, end.y);
                      return (
                        <line
                          key={`rp-ray-${pl.offset}`}
                          x1={s0.x}
                          y1={s0.y}
                          x2={sEnd.x}
                          y2={sEnd.y}
                          stroke="#7e22ce"
                          strokeWidth={1.1}
                          strokeDasharray="3 3"
                          opacity={0.7}
                        />
                      );
                    })}
                  {probeLines.map((pl) => {
                    const a = toRight(pl.t0.x, pl.t0.y);
                    const b = toRight(pl.t1.x, pl.t1.y);
                    return (
                      <line
                        key={`rp-${pl.offset}`}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke="#7e22ce"
                        strokeWidth={2.5}
                        strokeDasharray="6 3"
                      />
                    );
                  })}
                  {vpProbe && inRightBox(vpProbe) && (
                    <g>
                      <circle
                        cx={toRight(vpProbe.x, vpProbe.y).x}
                        cy={toRight(vpProbe.x, vpProbe.y).y}
                        r={5}
                        fill="#7e22ce"
                        stroke="#fffefb"
                        strokeWidth={1.8}
                      />
                      <text
                        x={toRight(vpProbe.x, vpProbe.y).x + 8}
                        y={toRight(vpProbe.x, vpProbe.y).y + 4}
                        fontSize={10}
                        fill="#7e22ce"
                        fontWeight={800}
                      >
                        VP_φ
                      </text>
                    </g>
                  )}
                </g>
              )}

              {/* Finite Vanishing Point Markers */}
              {vpX && inRightBox(vpX) && (
                <g opacity={famOpacity('horiz')}>
                  <circle
                    cx={toRight(vpX.x, vpX.y).x}
                    cy={toRight(vpX.x, vpX.y).y}
                    r={6}
                    fill="#c2410c"
                    stroke="#fffefb"
                    strokeWidth={2}
                  />
                  <text
                    x={Math.min(RW - 95, Math.max(12, toRight(vpX.x, vpX.y).x - 24))}
                    y={Math.max(22, toRight(vpX.x, vpX.y).y - 11)}
                    fontSize={10.5}
                    fill="#15803d"
                    fontWeight={800}
                  >
                    VPₓ ({fmtSigned(vpX.x, 1)}, {fmtSigned(vpX.y, 1)})
                  </text>
                </g>
              )}

              {vpY && inRightBox(vpY) && (
                <g opacity={famOpacity('vert')}>
                  <circle
                    cx={toRight(vpY.x, vpY.y).x}
                    cy={toRight(vpY.x, vpY.y).y}
                    r={6}
                    fill="#c2410c"
                    stroke="#fffefb"
                    strokeWidth={2}
                  />
                  <text
                    x={Math.min(RW - 95, Math.max(12, toRight(vpY.x, vpY.y).x + 9))}
                    y={Math.max(20, toRight(vpY.x, vpY.y).y + 4)}
                    fontSize={10.5}
                    fill="#1d4ed8"
                    fontWeight={800}
                  >
                    VPᵧ ({fmtSigned(vpY.x, 1)}, {fmtSigned(vpY.y, 1)})
                  </text>
                </g>
              )}

              {/* Status pill inside SVG */}
              <g>
                <rect
                  x={10}
                  y={RH - 30}
                  width={isAffine ? 268 : 285}
                  height={22}
                  rx={6}
                  fill={isAffine ? '#dcfce7' : '#ffedd5'}
                  stroke={isAffine ? '#86efac' : '#fdba74'}
                />
                <text
                  x={18}
                  y={RH - 15}
                  fontSize={10.5}
                  fontWeight={800}
                  fill={isAffine ? '#15803d' : '#c2410c'}
                >
                  {isAffine
                    ? '✓ h₃₁ = h₃₂ = 0 → Affine (all lines stay parallel!)'
                    : !horizParallel && !vertParallel
                      ? '✗ Both h₃₁, h₃₂ ≠ 0 → VPs lie on vanishing line'
                      : horizParallel
                        ? '⚠ h₃₁ = 0 (Green ∥), h₃₂ ≠ 0 (Blue converges)'
                        : '⚠ h₃₁ ≠ 0 (Green converges), h₃₂ = 0 (Blue ∥)'}
                </text>
              </g>
            </svg>

            {/* Off-screen VP note if finite but far */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600">
              <span>
                {vpX && !inRightBox(vpX)
                  ? `VPₓ = (${fmtSigned(vpX.x, 1)}, ${fmtSigned(vpX.y, 1)}) — moving toward ∞ as h₃₁ → 0`
                  : vpY && !inRightBox(vpY)
                    ? `VPᵧ = (${fmtSigned(vpY.x, 1)}, ${fmtSigned(vpY.y, 1)}) — moving toward ∞ as h₃₂ → 0`
                    : 'Drag h₃₁ & h₃₂ to 0 to watch finite vanishing points fly out to infinity!'}
              </span>
            </div>
          </div>
        </div>

        {/* =====================================================================
            SLIDERS + LIVE MATRIX H & POINT-AT-INFINITY EVALUATION
           ===================================================================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Interactive Controls */}
          <div className="lg:col-span-6 space-y-4">
            {/* Projective Bottom Row Sliders (Orange highlight!) */}
            <div className="rounded-xl bg-[#fff7ed] border border-[#fdba74] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#c2410c] uppercase tracking-wider">
                  Projective Bottom Row (Breaks Parallelism!)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAnimating(false);
                    setH31(0);
                    setH32(0);
                  }}
                  className="px-2 py-0.5 rounded bg-[#fffefb] border border-[#fdba74] text-[#c2410c] text-[10.5px] font-bold hover:bg-[#ffedd5] cursor-pointer"
                >
                  Zero Both (Make Affine)
                </button>
              </div>
              <SliderControl
                label={
                  <span>
                    <MathTex tex="\textcolor{#c2410c}{h_{31}}" />{' '}
                    <span className="text-stone-500 font-normal">(controls Green horiz. VPₓ)</span>
                  </span>
                }
                value={h31}
                min={-0.22}
                max={0.22}
                step={0.01}
                decimals={2}
                accent="translation"
                onChange={(v) => {
                  setAnimating(false);
                  setH31(v);
                }}
                quickButtons={[
                  { label: '-0.18', value: -0.18 },
                  { label: '0 (Parallel ✓)', value: 0 },
                  { label: '0.12 (H₂)', value: 0.12 },
                  { label: '0.18', value: 0.18 },
                ]}
              />
              <SliderControl
                label={
                  <span>
                    <MathTex tex="\textcolor{#c2410c}{h_{32}}" />{' '}
                    <span className="text-stone-500 font-normal">(controls Blue vert. VPᵧ)</span>
                  </span>
                }
                value={h32}
                min={-0.22}
                max={0.22}
                step={0.01}
                decimals={2}
                accent="translation"
                onChange={(v) => {
                  setAnimating(false);
                  setH32(v);
                }}
                quickButtons={[
                  { label: '-0.18', value: -0.18 },
                  { label: '0 (Parallel ✓)', value: 0 },
                  { label: '0.18', value: 0.18 },
                ]}
              />
            </div>

            {/* Affine Block Sliders — Prove they NEVER break parallelism! */}
            <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-4 space-y-3">
              <div className="text-xs font-extrabold text-stone-700 uppercase tracking-wider">
                Upper-Left Affine Block A (NEVER Breaks Parallelism!)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <SliderControl
                  label="Rotation θ"
                  value={rotDeg}
                  min={-45}
                  max={45}
                  step={1}
                  unit="°"
                  accent="world"
                  onChange={setRotDeg}
                />
                <SliderControl
                  label="Shear s"
                  value={shear}
                  min={-0.7}
                  max={0.7}
                  step={0.05}
                  decimals={2}
                  accent="camera"
                  onChange={setShear}
                />
              </div>
              <p className="text-[11px] text-stone-600">
                Try zeroing <MathTex tex="h_{31}=h_{32}=0" /> and dragging <strong>Rotation</strong> and{' '}
                <strong>Shear</strong> aggressively — the squares turn into tilted parallelograms, yet{' '}
                <strong className="text-[#15803d]">every parallel family stays perfectly parallel</strong>!
              </p>
            </div>

            {/* Bonus 3rd Probe Direction Control */}
            <div className="rounded-xl bg-[#faf5ff] border border-[#d8b4fe] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#7e22ce] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showProbe}
                    onChange={(e) => setShowProbe(e.target.checked)}
                    className="accent-[#7e22ce]"
                  />
                  Show 3rd Parallel Pair (Probe Direction <MathTex tex="d_\phi" />)
                </label>
                <button
                  type="button"
                  onClick={snapProbeOrthogonal}
                  className="px-2 py-0.5 rounded bg-[#fffefb] border border-[#d8b4fe] text-[#7e22ce] text-[10.5px] font-bold hover:bg-[#f3e8ff] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Compass className="w-3 h-3" /> Snap <MathTex tex="d_\phi \perp (h_{31}, h_{32})" />
                </button>
              </div>
              {showProbe && (
                <div className="space-y-2">
                  <SliderControl
                    label={
                      <span>
                        Direction angle <MathTex tex="\phi" />
                      </span>
                    }
                    value={probeDeg}
                    min={0}
                    max={180}
                    step={1}
                    unit="°"
                    accent="image"
                    onChange={setProbeDeg}
                  />
                  <div className="text-[11px] text-stone-700 bg-[#fffefb] rounded-lg border border-[#e9d5ff] px-2.5 py-1.5">
                    3rd entry: <MathTex tex={`h_{31} d_x + h_{32} d_y = ${fmtSigned(probeW, 3)}`} />{' '}
                    →{' '}
                    {probeParallel ? (
                      <strong className="text-[#15803d]">= 0! This single direction stays parallel!</strong>
                    ) : (
                      <strong className="text-[#c2410c]">≠ 0 → converges at VP_φ!</strong>
                    )}
                    <div className="text-[10.5px] text-stone-500 mt-0.5">
                      Even when <MathTex tex="(h_{31}, h_{32}) \neq (0,0)" />, ONE special direction orthogonal to{' '}
                      <MathTex tex="(h_{31}, h_{32})" /> still stays parallel — which is why preserving{' '}
                      <strong>ALL</strong> parallel directions forces both <MathTex tex="h_{31}=0" /> and{' '}
                      <MathTex tex="h_{32}=0" />.
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Live Matrix H & Point-at-Infinity Algebra */}
          <div className="lg:col-span-6 space-y-3">
            <div className="rounded-xl bg-[#fffefb] border border-[#e5decb] p-4 space-y-3">
              <div className="text-xs font-bold text-stone-800 uppercase tracking-wider">
                Live Matrix <MathTex tex="H" /> &amp; Where Points at Infinity Land
              </div>

              <div className="rounded-lg bg-[#f8f4ea] border border-[#e5decb] p-3 overflow-x-auto">
                <MathTex
                  tex={`H = \\begin{bmatrix} ${fmtSigned(H.h11)} & ${fmtSigned(H.h12)} & 0 \\\\ ${fmtSigned(H.h21)} & ${fmtSigned(H.h22)} & 0 \\\\ \\textcolor{#c2410c}{${fmtSigned(H.h31)}} & \\textcolor{#c2410c}{${fmtSigned(H.h32)}} & 1 \\end{bmatrix}`}
                  display
                />
              </div>

              {/* Horizontal family live calculation */}
              <div
                onClick={() => setFocusFamily(focusFamily === 'horiz' ? 'all' : 'horiz')}
                className={`rounded-xl border p-3 transition cursor-pointer ${
                  focusFamily === 'horiz'
                    ? 'bg-[#eef8f0] border-[#15803d] ring-2 ring-[#15803d]/15'
                    : 'bg-[#f8f4ea] border-[#e5decb] hover:bg-[#eef8f0]/60'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                  <span className="text-[#15803d]">■ Green Horizontal Family: p∞,x = [1, 0, 0]ᵀ</span>
                  <span className={horizParallel ? 'text-[#15803d]' : 'text-[#c2410c]'}>
                    {horizParallel ? 'Stays at ∞ ✓' : 'Finite VPₓ!'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <MathTex
                    tex={`H \\begin{bmatrix} 1 \\\\ 0 \\\\ 0 \\end{bmatrix} = \\begin{bmatrix} ${fmtSigned(H.h11)} \\\\ ${fmtSigned(H.h21)} \\\\ \\textcolor{#c2410c}{${fmtSigned(H.h31)}} \\end{bmatrix} ${
                      horizParallel
                        ? '\\implies \\text{3rd entry } = 0 \\;(\\text{at } \\infty \\implies \\text{parallel } \\checkmark)'
                        : `\\sim \\begin{bmatrix} ${fmtSigned(vpX!.x, 1)} \\\\ ${fmtSigned(vpX!.y, 1)} \\\\ 1 \\end{bmatrix}`
                    }`}
                  />
                </div>
              </div>

              {/* Vertical family live calculation */}
              <div
                onClick={() => setFocusFamily(focusFamily === 'vert' ? 'all' : 'vert')}
                className={`rounded-xl border p-3 transition cursor-pointer ${
                  focusFamily === 'vert'
                    ? 'bg-[#eff6ff] border-[#1d4ed8] ring-2 ring-[#1d4ed8]/15'
                    : 'bg-[#f8f4ea] border-[#e5decb] hover:bg-[#eff6ff]/60'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                  <span className="text-[#1d4ed8]">▲ Blue Vertical Family: p∞,y = [0, 1, 0]ᵀ</span>
                  <span className={vertParallel ? 'text-[#1d4ed8]' : 'text-[#c2410c]'}>
                    {vertParallel ? 'Stays at ∞ ✓' : 'Finite VPᵧ!'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <MathTex
                    tex={`H \\begin{bmatrix} 0 \\\\ 1 \\\\ 0 \\end{bmatrix} = \\begin{bmatrix} ${fmtSigned(H.h12)} \\\\ ${fmtSigned(H.h22)} \\\\ \\textcolor{#c2410c}{${fmtSigned(H.h32)}} \\end{bmatrix} ${
                      vertParallel
                        ? '\\implies \\text{3rd entry } = 0 \\;(\\text{at } \\infty \\implies \\text{parallel } \\checkmark)'
                        : `\\sim \\begin{bmatrix} ${fmtSigned(vpY!.x, 1)} \\\\ ${fmtSigned(vpY!.y, 1)} \\\\ 1 \\end{bmatrix}`
                    }`}
                  />
                </div>
              </div>

              {/* Denominator intuition */}
              <div className="rounded-xl bg-[#fef3c7]/60 border border-[#fcd34d] p-3 text-xs text-stone-700 space-y-1">
                <div className="font-bold text-[#b45309]">Why Does the 3rd Row Control Parallelism?</div>
                <div className="overflow-x-auto">
                  <MathTex
                    tex={`x' = \\frac{h_{11}x + h_{12}y + h_{13}}{\\textcolor{#c2410c}{h_{31}}x + \\textcolor{#c2410c}{h_{32}}y + h_{33}}, \\qquad y' = \\frac{h_{21}x + h_{22}y + h_{23}}{\\textcolor{#c2410c}{h_{31}}x + \\textcolor{#c2410c}{h_{32}}y + h_{33}}`}
                  />
                </div>
                <p className="text-[11px] leading-relaxed">
                  When <MathTex tex="\textcolor{#c2410c}{h_{31}=h_{32}=0}" />, the denominator is just the{' '}
                  <strong>constant</strong> <MathTex tex="h_{33}" /> — no division by <MathTex tex="x" /> or{' '}
                  <MathTex tex="y" />! The map becomes linear + translation, so every line with direction{' '}
                  <MathTex tex="d" /> maps to a line with direction <MathTex tex="Ad" />, independent of which
                  parallel line you chose!
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          WORKED PROOF (Knowns -> Formula -> Substitute -> Check)
         ===================================================================== */}
      <WorkedExampleBox
        title="Exam Proof: Condition on H for Parallel Lines to Remain Parallel"
        defaultStepByStep={false}
        knowns={
          <div className="space-y-1">
            <p>
              An invertible <MathTex tex="3 \times 3" /> homography{' '}
              <MathTex tex="H" /> (<MathTex tex="\det H \neq 0" />) mapping homogeneous points{' '}
              <MathTex tex="p' \sim H p" />.
            </p>
            <p>
              Any family of parallel lines with direction <MathTex tex="(d_x, d_y) \neq (0,0)" /> intersects at a{' '}
              <strong>point at infinity</strong> <MathTex tex="p_\infty = [d_x, d_y, 0]^T" />.
            </p>
          </div>
        }
        formula={
          <div className="space-y-1">
            <p>Parallel lines stay parallel iff their intersection stays at infinity (3rd coordinate <MathTex tex="= 0" />):</p>
            <MathTex
              tex="p'_\infty = H p_\infty = \begin{bmatrix} h_{11} & h_{12} & h_{13} \\ h_{21} & h_{22} & h_{23} \\ \textcolor{#c2410c}{h_{31}} & \textcolor{#c2410c}{h_{32}} & h_{33} \end{bmatrix} \begin{bmatrix} d_x \\ d_y \\ 0 \end{bmatrix} = \begin{bmatrix} h_{11}d_x + h_{12}d_y \\ h_{21}d_x + h_{22}d_y \\ \textcolor{#c2410c}{h_{31}d_x + h_{32}d_y} \end{bmatrix}"
              display
            />
          </div>
        }
        substitution={
          <div className="space-y-1">
            <p>
              Require the 3rd entry to vanish for <strong>all</strong> directions <MathTex tex="(d_x, d_y)" />:
            </p>
            <MathTex
              tex="\textcolor{#c2410c}{h_{31} d_x + h_{32} d_y = 0 \quad \forall (d_x, d_y) \in \mathbb{R}^2}"
              display
            />
            <p>
              Testing <MathTex tex="(1,0)" /> gives <MathTex tex="\textcolor{#c2410c}{h_{31} = 0}" />; testing{' '}
              <MathTex tex="(0,1)" /> gives <MathTex tex="\textcolor{#c2410c}{h_{32} = 0}" />. Since{' '}
              <MathTex tex="\det H \neq 0" />, we automatically have <MathTex tex="h_{33} \neq 0" /> and{' '}
              <MathTex tex="\det(H_{1:2, 1:2}) \neq 0" />.
            </p>
          </div>
        }
        check={
          <div className="space-y-1">
            <p>
              <strong>Line-at-infinity check:</strong> Lines transform as <MathTex tex="l' \sim H^{-T} l" />. For{' '}
              <MathTex tex="l_\infty = [0, 0, 1]^T" /> to map to itself (<MathTex tex="H^T l_\infty \sim l_\infty" />):
            </p>
            <MathTex
              tex="H^T \begin{bmatrix} 0 \\ 0 \\ 1 \end{bmatrix} = \begin{bmatrix} \textcolor{#c2410c}{h_{31}} \\ \textcolor{#c2410c}{h_{32}} \\ h_{33} \end{bmatrix} \sim \begin{bmatrix} 0 \\ 0 \\ 1 \end{bmatrix} \iff \textcolor{#c2410c}{h_{31} = h_{32} = 0},\; h_{33} \neq 0 \;\checkmark"
              display
            />
          </div>
        }
      />

      {/* Expandable Direct Algebraic Proof + 2D Hierarchy Reference */}
      <ExpandableDerivation title="Alternative Proof (Direct 2D Coordinates — No Points at Infinity Needed)">
        <p>
          Take two parallel lines in View 1: <MathTex tex="L_1: p(s) = p_1 + s\,d" /> and{' '}
          <MathTex tex="L_2: q(s) = p_2 + s\,d" /> with the same direction vector <MathTex tex="d = (d_x, d_y)^T" />.
        </p>
        <p>
          When <MathTex tex="h_{31} = h_{32} = 0" /> and <MathTex tex="h_{33} \neq 0" />, divide <MathTex tex="H" /> by{' '}
          <MathTex tex="h_{33}" /> to write <MathTex tex="p' = A p + t" /> with <MathTex tex="A \in \mathbb{R}^{2\times 2}" />{' '}
          invertible. Then:
        </p>
        <MathTex
          tex="L'_1(s) = (A p_1 + t) + s\,(Ad), \qquad L'_2(s) = (A p_2 + t) + s\,(Ad)"
          display
        />
        <p>
          Both transformed lines share the exact same non-zero direction vector <MathTex tex="d' = Ad" /> (since{' '}
          <MathTex tex="\det A \neq 0" />), so they remain parallel! Conversely, if <MathTex tex="(h_{31}, h_{32}) \neq (0,0)" />,
          the inhomogeneous coordinates divide by <MathTex tex="h_{31}x + h_{32}y + h_{33}" />, so any two parallel lines not
          parallel to <MathTex tex="h_{31}x + h_{32}y = 0" /> meet at a finite vanishing point.
        </p>
      </ExpandableDerivation>

      {/* Compact 2D Transformation Hierarchy Strip */}
      <div className="paper-card rounded-2xl p-4 space-y-2.5">
        <div className="text-xs font-bold text-stone-800 uppercase tracking-wider">
          Quick Reference · 2D Projective Hierarchy (Where Parallelism Breaks!)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#dfd7c6] text-stone-500">
                <th className="py-1.5 pr-3">Group</th>
                <th className="py-1.5 pr-3">DoF</th>
                <th className="py-1.5 pr-3">Matrix Structure</th>
                <th className="py-1.5">Preserves Parallel Lines?</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efe9dc]">
              <tr>
                <td className="py-1.5 pr-3 font-semibold text-stone-800">Euclidean (Rigid)</td>
                <td className="py-1.5 pr-3 font-mono">3</td>
                <td className="py-1.5 pr-3"><MathTex tex="[R \mid t;\; 0^T \mid 1]" /></td>
                <td className="py-1.5 text-[#15803d] font-bold">✓ Yes (+ lengths, angles)</td>
              </tr>
              <tr>
                <td className="py-1.5 pr-3 font-semibold text-stone-800">Similarity</td>
                <td className="py-1.5 pr-3 font-mono">4</td>
                <td className="py-1.5 pr-3"><MathTex tex="[sR \mid t;\; 0^T \mid 1]" /></td>
                <td className="py-1.5 text-[#15803d] font-bold">✓ Yes (+ angles, length ratios)</td>
              </tr>
              <tr className="bg-[#eef8f0]">
                <td className="py-1.5 pr-3 font-extrabold text-[#15803d]">Affine ★ (Answer)</td>
                <td className="py-1.5 pr-3 font-mono font-bold text-[#15803d]">6</td>
                <td className="py-1.5 pr-3"><MathTex tex="[A \mid t;\; \textcolor{#15803d}{0,\; 0} \mid 1]" /></td>
                <td className="py-1.5 text-[#15803d] font-extrabold">✓ Yes (largest group preserving ALL parallel lines!)</td>
              </tr>
              <tr className="bg-[#fff7ed]">
                <td className="py-1.5 pr-3 font-bold text-[#c2410c]">Projective (Homography)</td>
                <td className="py-1.5 pr-3 font-mono font-bold text-[#c2410c]">8</td>
                <td className="py-1.5 pr-3"><MathTex tex="[A \mid t;\; \textcolor{#c2410c}{h_{31},\; h_{32}} \mid h_{33}]" /></td>
                <td className="py-1.5 text-[#c2410c] font-bold">✗ No (preserves straight lines &amp; cross-ratios only)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
