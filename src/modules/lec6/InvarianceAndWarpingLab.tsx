import { useMemo, useState } from 'react';
import {
  Maximize2,
  RotateCw,
  Grid,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import { ExpandableDerivation, WorkedExampleBox } from '../../components/NotebookPrimitives';

type TabId = 'scale' | 'warp';

/**
 * Exact scale-normalized 2D LoG response at the center of a Gaussian-smoothed circular disk
 * of radius R when convolved with scale-normalized Laplacian sigma^2 * Laplacian(G_sigma).
 * For a disk/Gaussian blob of characteristic width R:
 *   resp(sigma; R) ∝ (sigma^2 * R^2) / (sigma^2 + R^2)^2  -> peaks sharply at sigma* = R !
 * (For a hard circular disk of radius r, normalized LoG peaks at sigma* = r / sqrt(2);
 *  using R = r / sqrt(2) gives the exact clean closed-form peak at sigma* = r / sqrt(2).)
 */
function normalizedLogResponse(sigma: number, diskRadius: number): number {
  const peakSigma = diskRadius / Math.SQRT2;
  const s2 = sigma * sigma;
  const p2 = peakSigma * peakSigma;
  // Peaks at 1.0 exactly when sigma === peakSigma
  return (4 * s2 * p2) / ((s2 + p2) * (s2 + p2));
}

export function InvarianceAndWarpingLab() {
  const [tab, setTab] = useState<TabId>('scale');

  // --- Tab 1: Automatic Scale Selection (Slides 8-26) ---
  const [baseRadius, setBaseRadius] = useState(10); // px in Image 1
  const [zoomFactor, setZoomFactor] = useState(1.6); // Image 2 = k * Image 1
  const [probeSigma, setProbeSigma] = useState(7.1); // interactive probe slider

  const radius2 = baseRadius * zoomFactor;
  const peak1 = baseRadius / Math.SQRT2;
  const peak2 = radius2 / Math.SQRT2;

  const scaleCurves = useMemo(() => {
    const pts1: { s: number; y: number }[] = [];
    const pts2: { s: number; y: number }[] = [];
    const maxS = 26;
    for (let i = 1; i <= 104; i++) {
      const s = (i / 104) * maxS;
      pts1.push({ s, y: normalizedLogResponse(s, baseRadius) });
      pts2.push({ s, y: normalizedLogResponse(s, radius2) });
    }
    return { pts1, pts2, maxS };
  }, [baseRadius, radius2]);

  // --- Tab 2: Rotation Derotation & Bilinear Interpolation (Slides 27-38) ---
  const [patchAngle, setPatchAngle] = useState(40); // degrees
  const [dualPeakMode, setDualPeakMode] = useState(false); // shows multi-peak rule (Slide 28)

  // 8-bin orientation histogram (0..360 deg, 45 deg per bin)
  const orientBins = useMemo(() => {
    const bins = Array.from({ length: 8 }, (_, i) => {
      const centerDeg = i * 45;
      const distToPeak1 = Math.min(
        Math.abs(((centerDeg - patchAngle + 540) % 360) - 180),
        180,
      );
      const v1 = Math.exp(-(distToPeak1 * distToPeak1) / (2 * 22 * 22));
      let v2 = 0;
      if (dualPeakMode) {
        const secondAngle = (patchAngle + 110) % 360;
        const distToPeak2 = Math.min(
          Math.abs(((centerDeg - secondAngle + 540) % 360) - 180),
          180,
        );
        v2 = 0.88 * Math.exp(-(distToPeak2 * distToPeak2) / (2 * 22 * 22));
      }
      return {
        bin: i,
        deg: centerDeg,
        mag: Math.min(1, 0.1 + Math.max(v1, v2)),
      };
    });
    const maxMag = Math.max(...bins.map((b) => b.mag));
    return bins.map((b) => ({
      ...b,
      isDominant: b.mag >= 0.8 * maxMag,
    }));
  }, [patchAngle, dualPeakMode]);

  // Bilinear Interpolation unit square (Slides 34-37)
  const [bx, setBx] = useState(0.35);
  const [by, setBy] = useState(0.65);
  const [c00, setC00] = useState(40);  // I(0,0) top-left
  const [c10, setC10] = useState(210); // I(1,0) top-right
  const [c01, setC01] = useState(110); // I(0,1) bottom-left
  const [c11, setC11] = useState(240); // I(1,1) bottom-right

  const w00 = (1 - bx) * (1 - by);
  const w10 = bx * (1 - by);
  const w01 = (1 - bx) * by;
  const w11 = bx * by;
  const bilinearVal = w00 * c00 + w10 * c10 + w01 * c01 + w11 * c11;
  const topInterp = (1 - bx) * c00 + bx * c10;
  const botInterp = (1 - bx) * c01 + bx * c11;
  const nnVal = bx < 0.5 ? (by < 0.5 ? c00 : c01) : (by < 0.5 ? c10 : c11);
  const nnLabel = bx < 0.5 ? (by < 0.5 ? 'I(0,0)' : 'I(0,1)') : (by < 0.5 ? 'I(1,0)' : 'I(1,1)');

  const toPlotPath = (pts: { s: number; y: number }[], maxS: number, w: number, h: number) =>
    pts
      .map((p, idx) => {
        const px = 38 + (p.s / maxS) * (w - 52);
        const py = h - 26 - p.y * (h - 46);
        return `${idx === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#dbeafe] border border-[#93c5fd] text-[#1d4ed8] text-[11px] font-bold mb-2">
              Lecture 06 • Slides 4–38 (Exact Slide Order)
            </div>
            <h2 className="text-2xl font-extrabold text-stone-900">
              1. Descriptors, Scale Selection, Rotation &amp; Patch Warping
            </h2>
            <p className="text-sm text-stone-600 mt-1 max-w-3xl leading-relaxed">
              Week 5 showed Harris fails when scale changes (~18% repeatability at 2× zoom). Week 6 starts by asking:
              <strong> how do we describe a patch and make it invariant to scale, rotation, and small viewpoint changes</strong> before matching{' '}
              <MathTex tex="N" /> features across two images?
            </p>
          </div>
        </div>

        {/* Slides 4–7 Quick Descriptor Family Primer */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          <div className="rounded-xl bg-[#faf6ec] border border-[#e2d9c5] p-3.5 text-xs space-y-1">
            <div className="font-bold text-stone-900 flex items-center justify-between">
              <span>Patch Descriptor (Slide 5)</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-stone-200 text-stone-700">ints</span>
            </div>
            <p className="text-stone-600 leading-relaxed">
              Raw pixel intensities stacked into a vector. Matched via SSD/ZNCC. Fragile to tiny geometric warps and slow to warp.
            </p>
          </div>
          <div className="rounded-xl bg-[#faf6ec] border border-[#e2d9c5] p-3.5 text-xs space-y-1">
            <div className="font-bold text-[#15803d] flex items-center justify-between">
              <span>Census / Binary (Slide 6)</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#dcfce7] text-[#15803d]">bits</span>
            </div>
            <p className="text-stone-600 leading-relaxed">
              Bit strings comparing pixel pairs. Matched via ultra-fast XOR <strong>Hamming distance</strong>. Basis for BRIEF, ORB, BRISK, FREAK.
            </p>
          </div>
          <div className="rounded-xl bg-[#f3e8ff]/50 border border-[#d8b4fe] p-3.5 text-xs space-y-1">
            <div className="font-bold text-[#7e22ce] flex items-center justify-between">
              <span>HOG Descriptor (Slide 7)</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#f3e8ff] text-[#7e22ce]">floats</span>
            </div>
            <p className="text-stone-600 leading-relaxed">
              Divide patch into cells → build an <strong>8-bin gradient-orientation histogram</strong> per cell weighted by gradient magnitude → concatenate! (Core of SIFT!)
            </p>
          </div>
        </div>

        {/* Sub-tab Switcher */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#e8e0cf]">
          <button
            type="button"
            onClick={() => setTab('scale')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'scale'
                ? 'bg-[#1d4ed8] text-white border-[#1d4ed8] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Part A: Automatic Scale Selection &amp; LoG (Slides 8–26)
          </button>
          <button
            type="button"
            onClick={() => setTab('warp')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'warp'
                ? 'bg-[#7e22ce] text-white border-[#7e22ce] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            Part B: Rotation Derotation, Affine &amp; Bilinear Warping (Slides 27–38)
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* PART A: AUTOMATIC SCALE SELECTION (Slides 8–26)                   */}
      {/* ================================================================= */}
      {tab === 'scale' && (
        <div className="space-y-6">
          {/* Why naive search fails: N^2 * S */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-stone-900">
                Why Not Just Try Every Scale During Matching? (Slides 9–17)
              </h3>
              <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-[#ffedd5] border border-[#fdba74] text-[#c2410c]">
                Naive cost: N² · S comparisons!
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl bg-[#fff8f1] border border-[#fed7aa] p-4 space-y-2">
                <div className="font-bold text-[#c2410c]">Naive Brute-Force Across Scales (Too Slow)</div>
                <p className="text-stone-700 leading-relaxed">
                  Matching <MathTex tex="N" /> features in Image 1 against <MathTex tex="N" /> features in Image 2 already takes{' '}
                  <MathTex tex="N^2" /> comparisons. If Image 2 is zoomed by an unknown factor, testing <MathTex tex="S" /> rescalings
                  per feature explodes to <MathTex tex="N^2 \cdot S" /> comparisons!
                </p>
              </div>
              <div className="rounded-xl bg-[#f4fbf6] border border-[#bbf7d0] p-4 space-y-2">
                <div className="font-bold text-[#15803d]">Smart Solution: Automatic Scale Selection (Lindeberg ’94)</div>
                <p className="text-stone-700 leading-relaxed">
                  Design a scale-invariant signature function <MathTex tex="f(\text{patch}, \sigma)" /> and find its{' '}
                  <strong>local extremum across scales independently in EACH image</strong> (cost only <MathTex tex="2NS" />).
                  Each feature finds its own characteristic radius <MathTex tex="s_1, s_2" /> → warp both patches to a canonical size → match in <MathTex tex="N^2" />!
                </p>
              </div>
            </div>
          </div>

          {/* Interactive 2-Image LoG Scale Selection Lab */}
          <div className="paper-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  Interactive Lab: Automatic Scale Selection with Laplacian of Gaussian (Slides 18–26)
                </h3>
                <p className="text-xs text-stone-600 mt-0.5">
                  Zoom Image 2 with the slider and watch the <strong>LoG response peak <MathTex tex="\sigma^*" /></strong> shift by the exact same ratio so both extracted circles wrap the exact same region!
                </p>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-[#dbeafe] border border-[#93c5fd] text-[#1d4ed8] text-xs font-mono font-bold">
                σ₂* / σ₁* = {(peak2 / peak1).toFixed(2)}× (Zoom = {zoomFactor.toFixed(2)}×)
              </div>
            </div>

            {/* Sliders */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#faf6ec] border border-[#e5decb] rounded-xl p-4">
              <SliderControl
                label="Blob Radius in Image 1 (r₁)"
                value={baseRadius}
                min={5}
                max={14}
                step={1}
                unit=" px"
                accent="world"
                onChange={setBaseRadius}
                quickButtons={[
                  { label: '6 px', value: 6 },
                  { label: '10 px', value: 10 },
                  { label: '14 px', value: 14 },
                ]}
              />
              <SliderControl
                label="Image 2 Zoom Factor (k)"
                value={zoomFactor}
                min={0.5}
                max={2.2}
                step={0.1}
                decimals={1}
                unit="×"
                accent="camera"
                onChange={setZoomFactor}
                quickButtons={[
                  { label: '0.7×', value: 0.7 },
                  { label: '1.0×', value: 1.0 },
                  { label: '1.5×', value: 1.5 },
                  { label: '2.0×', value: 2.0 },
                ]}
              />
              <SliderControl
                label="Probe LoG Kernel σ"
                value={probeSigma}
                min={2}
                max={24}
                step={0.2}
                decimals={1}
                unit=" px"
                accent="image"
                onChange={setProbeSigma}
                quickButtons={[
                  { label: `Peak σ₁* (${peak1.toFixed(1)})`, value: Number(peak1.toFixed(1)) },
                  { label: `Peak σ₂* (${peak2.toFixed(1)})`, value: Number(peak2.toFixed(1)) },
                ]}
              />
            </div>

            {/* Visual Row: Image 1 + Plot 1 | Image 2 + Plot 2 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* IMAGE 1 PANEL */}
              <div className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#15803d]">Image 1 (Original: r₁ = {baseRadius.toFixed(1)} px)</span>
                  <span className="font-mono text-[#15803d] bg-[#dcfce7] px-2 py-0.5 rounded font-bold">
                    Peak σ₁* = {peak1.toFixed(2)} px
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-3 items-center">
                  {/* Blob + Selected Scale Circle SVG */}
                  <svg
                    viewBox="0 0 120 120"
                    className="w-full max-w-[140px] mx-auto rounded-lg border border-[#e2d9c5]"
                    style={{ backgroundColor: '#fdfbf5' }}
                  >
                    <rect width="120" height="120" fill="#fdfbf5" />
                    {/* Subtle checkerboard background */}
                    <rect x="0" y="0" width="60" height="60" fill="#f3ede0" />
                    <rect x="60" y="60" width="60" height="60" fill="#f3ede0" />
                    {/* Actual circular blob */}
                    <circle cx="60" cy="60" r={baseRadius * 1.9} fill="#1e293b" opacity="0.88" />
                    <circle cx="60" cy="60" r={baseRadius * 0.9} fill="#475569" opacity="0.5" />
                    {/* Optimal characteristic scale circle (sqrt(2)*sigma1* = r1) */}
                    <circle
                      cx="60"
                      cy="60"
                      r={peak1 * Math.SQRT2 * 1.9}
                      fill="none"
                      stroke="#15803d"
                      strokeWidth="2.4"
                    />
                    {/* Current probe LoG circle */}
                    <circle
                      cx="60"
                      cy="60"
                      r={probeSigma * Math.SQRT2 * 1.9}
                      fill="none"
                      stroke="#7e22ce"
                      strokeWidth="1.6"
                      strokeDasharray="4 3"
                    />
                    <text x="6" y="14" fontSize="9" fontWeight="700" fill="#15803d">
                      Solid = σ₁*
                    </text>
                    <text x="6" y="114" fontSize="9" fontWeight="700" fill="#7e22ce">
                      Dashed = probe σ
                    </text>
                  </svg>

                  {/* LoG Response Curve 1 */}
                  <svg
                    viewBox="0 0 260 135"
                    className="w-full rounded-lg border border-[#e2d9c5]"
                    style={{ backgroundColor: '#fdfbf5' }}
                  >
                    <rect width="260" height="135" fill="#fdfbf5" />
                    {/* Axes */}
                    <line x1="38" y1="109" x2="248" y2="109" stroke="#94a3b8" strokeWidth="1.2" />
                    <line x1="38" y1="16" x2="38" y2="109" stroke="#94a3b8" strokeWidth="1.2" />
                    <text x="142" y="128" fontSize="9.5" textAnchor="middle" fill="#475569" fontWeight="700">
                      Scale σ (pixels)
                    </text>
                    <text x="14" y="64" fontSize="9" textAnchor="middle" fill="#475569" fontWeight="700" transform="rotate(-90 14 64)">
                      |LoG(σ)|
                    </text>
                    {/* Curve */}
                    <path
                      d={toPlotPath(scaleCurves.pts1, scaleCurves.maxS, 260, 135)}
                      fill="none"
                      stroke="#15803d"
                      strokeWidth="2.5"
                    />
                    {/* Peak vertical line */}
                    {(() => {
                      const px = 38 + (peak1 / scaleCurves.maxS) * (260 - 52);
                      const py = 135 - 26 - 1.0 * (135 - 46);
                      return (
                        <g>
                          <line x1={px} y1={py} x2={px} y2="109" stroke="#15803d" strokeDasharray="3 2" strokeWidth="1.3" />
                          <circle cx={px} cy={py} r="4.5" fill="#15803d" />
                          <text x={Math.min(px + 6, 188)} y={py + 4} fontSize="9.5" fontWeight="700" fill="#15803d">
                            σ₁*={peak1.toFixed(1)}
                          </text>
                        </g>
                      );
                    })()}
                    {/* Probe dot */}
                    {(() => {
                      const yVal = normalizedLogResponse(probeSigma, baseRadius);
                      const px = 38 + (probeSigma / scaleCurves.maxS) * (260 - 52);
                      const py = 135 - 26 - yVal * (135 - 46);
                      return <circle cx={px} cy={py} r="4" fill="#7e22ce" stroke="#fff" strokeWidth="1.2" />;
                    })()}
                  </svg>
                </div>
              </div>

              {/* IMAGE 2 PANEL */}
              <div className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#1d4ed8]">
                    Image 2 (Zoomed {zoomFactor.toFixed(1)}×: r₂ = {radius2.toFixed(1)} px)
                  </span>
                  <span className="font-mono text-[#1d4ed8] bg-[#dbeafe] px-2 py-0.5 rounded font-bold">
                    Peak σ₂* = {peak2.toFixed(2)} px
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-3 items-center">
                  <svg
                    viewBox="0 0 120 120"
                    className="w-full max-w-[140px] mx-auto rounded-lg border border-[#e2d9c5]"
                    style={{ backgroundColor: '#fdfbf5' }}
                  >
                    <rect width="120" height="120" fill="#fdfbf5" />
                    <rect x="0" y="0" width="60" height="60" fill="#f3ede0" />
                    <rect x="60" y="60" width="60" height="60" fill="#f3ede0" />
                    <circle cx="60" cy="60" r={Math.min(54, radius2 * 1.9)} fill="#1e293b" opacity="0.88" />
                    <circle cx="60" cy="60" r={Math.min(27, radius2 * 0.9)} fill="#475569" opacity="0.5" />
                    <circle
                      cx="60"
                      cy="60"
                      r={Math.min(56, peak2 * Math.SQRT2 * 1.9)}
                      fill="none"
                      stroke="#1d4ed8"
                      strokeWidth="2.4"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r={Math.min(58, probeSigma * Math.SQRT2 * 1.9)}
                      fill="none"
                      stroke="#7e22ce"
                      strokeWidth="1.6"
                      strokeDasharray="4 3"
                    />
                    <text x="6" y="14" fontSize="9" fontWeight="700" fill="#1d4ed8">
                      Solid = σ₂*
                    </text>
                    <text x="6" y="114" fontSize="9" fontWeight="700" fill="#7e22ce">
                      Same blob coverage!
                    </text>
                  </svg>

                  <svg
                    viewBox="0 0 260 135"
                    className="w-full rounded-lg border border-[#e2d9c5]"
                    style={{ backgroundColor: '#fdfbf5' }}
                  >
                    <rect width="260" height="135" fill="#fdfbf5" />
                    <line x1="38" y1="109" x2="248" y2="109" stroke="#94a3b8" strokeWidth="1.2" />
                    <line x1="38" y1="16" x2="38" y2="109" stroke="#94a3b8" strokeWidth="1.2" />
                    <text x="142" y="128" fontSize="9.5" textAnchor="middle" fill="#475569" fontWeight="700">
                      Scale σ (pixels)
                    </text>
                    <text x="14" y="64" fontSize="9" textAnchor="middle" fill="#475569" fontWeight="700" transform="rotate(-90 14 64)">
                      |LoG(σ)|
                    </text>
                    {/* Ghost of curve 1 for comparison */}
                    <path
                      d={toPlotPath(scaleCurves.pts1, scaleCurves.maxS, 260, 135)}
                      fill="none"
                      stroke="#15803d"
                      strokeWidth="1.3"
                      strokeDasharray="3 3"
                      opacity="0.45"
                    />
                    {/* Curve 2 */}
                    <path
                      d={toPlotPath(scaleCurves.pts2, scaleCurves.maxS, 260, 135)}
                      fill="none"
                      stroke="#1d4ed8"
                      strokeWidth="2.5"
                    />
                    {(() => {
                      const px = 38 + (Math.min(peak2, scaleCurves.maxS) / scaleCurves.maxS) * (260 - 52);
                      const py = 135 - 26 - 1.0 * (135 - 46);
                      return (
                        <g>
                          <line x1={px} y1={py} x2={px} y2="109" stroke="#1d4ed8" strokeDasharray="3 2" strokeWidth="1.3" />
                          <circle cx={px} cy={py} r="4.5" fill="#1d4ed8" />
                          <text x={Math.min(px + 6, 184)} y={py + 4} fontSize="9.5" fontWeight="700" fill="#1d4ed8">
                            σ₂*={peak2.toFixed(1)}
                          </text>
                        </g>
                      );
                    })()}
                    {(() => {
                      const yVal = normalizedLogResponse(probeSigma, radius2);
                      const px = 38 + (probeSigma / scaleCurves.maxS) * (260 - 52);
                      const py = 135 - 26 - yVal * (135 - 46);
                      return <circle cx={px} cy={py} r="4" fill="#7e22ce" stroke="#fff" strokeWidth="1.2" />;
                    })()}
                  </svg>
                </div>
              </div>
            </div>

            {/* Slide 24: What makes a GOOD scale selection function? */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div className="rounded-xl bg-[#f4fbf6] border border-[#86efac] p-3.5 text-xs space-y-1.5">
                <div className="font-bold text-[#15803d] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Single &amp; Sharp Peak (BEST)
                </div>
                <p className="text-stone-700 leading-relaxed">
                  Unambiguously pins down ONE characteristic scale <MathTex tex="\sigma^*" />. The{' '}
                  <strong>Laplacian of Gaussian</strong> <MathTex tex="\mathrm{LoG} = \nabla^2 G_\sigma" /> was proved optimal by Lindeberg (1994).
                </p>
              </div>
              <div className="rounded-xl bg-[#fff1f2] border border-[#fda4af] p-3.5 text-xs space-y-1.5">
                <div className="font-bold text-[#be123c] flex items-center gap-1.5">
                  <XCircle className="w-4 h-4" /> Flat / Broad Plateau (BAD)
                </div>
                <p className="text-stone-700 leading-relaxed">
                  Tiny image noise shifts the maximum anywhere along the plateau → different scales selected in Image 1 vs. Image 2 → matching fails!
                </p>
              </div>
              <div className="rounded-xl bg-[#fef3c7]/70 border border-[#fcd34d] p-3.5 text-xs space-y-1.5">
                <div className="font-bold text-[#b45309] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> Multiple Sharp Peaks (OK!)
                </div>
                <p className="text-stone-700 leading-relaxed">
                  <strong>Exam trap (Slide 24):</strong> Multiple sharp extrema are <em>NOT necessarily bad</em> — simply assign{' '}
                  <strong>multiple scales</strong> (one descriptor per local peak) to the same keypoint!
                </p>
              </div>
            </div>

            {/* Slide 25 RED EXAM WARNING */}
            <div className="rounded-xl bg-[#fff1f2] border-2 border-[#f43f5e] p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#be123c] shrink-0 mt-0.5" />
              <div className="text-xs text-stone-800 space-y-1 leading-relaxed">
                <div className="font-extrabold text-[#be123c] uppercase tracking-wide">
                  Slide 25 Red Exam Warning — Do NOT Confuse LoG Edge Detection vs. LoG Scale Selection!
                </div>
                <p>
                  Both use the Laplacian of Gaussian{' '}
                  <MathTex tex="\mathrm{LoG}(x,y,\sigma) = \frac{\partial^2 G_\sigma}{\partial x^2} + \frac{\partial^2 G_\sigma}{\partial y^2}" />,
                  but:
                </p>
                <ul className="list-disc pl-5 space-y-0.5">
                  <li>
                    <strong>Week 4 (Edge Detection):</strong> fix <MathTex tex="\sigma" />, search for{' '}
                    <strong>zero-crossings across space <MathTex tex="(x,y)" /></strong>.
                  </li>
                  <li>
                    <strong>Week 6 (Automatic Scale Selection):</strong> fix <MathTex tex="(x,y)" />, search for{' '}
                    <strong>local extrema (max/min) across scale <MathTex tex="\sigma" /></strong>!
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <WorkedExampleBox
            title="Worked Check (Slides 21–25): Why Does Characteristic Scale Beat Fixed Windows?"
            knowns={
              <p>
                A circular landmark has radius <MathTex tex="r_1 = 10\text{ px}" /> in Image 1. The drone flies closer so the
                same landmark appears <MathTex tex="2\times" /> larger (<MathTex tex="r_2 = 20\text{ px}" />) in Image 2.
              </p>
            }
            formula={
              <p>
                Scale-normalized LoG peaks at <MathTex tex="\sigma^* = r / \sqrt{2}" /> for a circular blob of radius{' '}
                <MathTex tex="r" />. Matching cost drops from <MathTex tex="O(N^2 S)" /> to{' '}
                <MathTex tex="O(2NS + N^2)" />.
              </p>
            }
            substitution={
              <div className="space-y-1">
                <div>
                  Image 1 peak: <MathTex tex="\sigma_1^* = 10/\sqrt{2} \approx 7.07\text{ px}" /> → extract circular patch of radius{' '}
                  <MathTex tex="\propto \sigma_1^*" />.
                </div>
                <div>
                  Image 2 peak: <MathTex tex="\sigma_2^* = 20/\sqrt{2} \approx 14.14\text{ px}" /> → extract patch{' '}
                  <MathTex tex="2\times" /> wider.
                </div>
              </div>
            }
            check={
              <p>
                Ratio <MathTex tex="\sigma_2^*/\sigma_1^* = 14.14/7.07 = 2.00" />! After warping both patches down to a fixed canonical size (e.g.,{' '}
                <MathTex tex="16\times 16" />), their content lines up pixel-for-pixel — whereas Harris at a fixed window collapsed to ~18% repeatability!
              </p>
            }
          />
        </div>
      )}

      {/* ================================================================= */}
      {/* PART B: ROTATION DEROTATION, AFFINE & BILINEAR WARPING (Slides 27-38) */}
      {/* ================================================================= */}
      {tab === 'warp' && (
        <div className="space-y-6">
          {/* 1. Rotation Invariance via Derotation (Slides 27-29) */}
          <div className="paper-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  Rotation Invariance via Patch Derotation (Slides 27–29)
                </h3>
                <p className="text-xs text-stone-600 mt-0.5 max-w-2xl">
                  1. Multiply patch by a <strong>Gaussian kernel</strong> (makes it circular, not square). 2. Compute gradients.
                  3. Build a <strong>1×1 orientation histogram</strong> weighted by gradient magnitude.
                  4. Pick <strong>ALL local maxima</strong> above threshold (80% of max). 5. Derotate into canonical orientation!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDualPeakMode((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  dualPeakMode
                    ? 'bg-[#fef3c7] border-[#f59e0b] text-[#92400e]'
                    : 'bg-[#fffefb] border-[#dcd2bc] text-stone-700 hover:bg-[#f5efe2]'
                }`}
              >
                {dualPeakMode ? 'Mode: 2 Dominant Peaks (2 Descriptors!)' : 'Mode: 1 Dominant Peak (Toggle Multi-Peak)'}
              </button>
            </div>

            <div className="bg-[#faf6ec] border border-[#e5decb] rounded-xl p-4">
              <SliderControl
                label="Input Image Rotation Angle θ"
                value={patchAngle}
                min={0}
                max={355}
                step={5}
                unit="°"
                accent="image"
                onChange={setPatchAngle}
                quickButtons={[
                  { label: '0°', value: 0 },
                  { label: '45°', value: 45 },
                  { label: '135°', value: 135 },
                  { label: '225°', value: 225 },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              {/* Step 1-2: Rotated circular Gaussian patch */}
              <div className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-4 text-center space-y-2">
                <div className="text-xs font-bold text-[#7e22ce]">1. Observed Circular Patch (θ = {patchAngle}°)</div>
                <svg
                  viewBox="0 0 140 140"
                  className="w-36 h-36 mx-auto rounded-lg border border-[#e2d9c5]"
                  style={{ backgroundColor: '#fdfbf5' }}
                >
                  <rect width="140" height="140" fill="#fdfbf5" />
                  <g transform={`rotate(${patchAngle} 70 70)`}>
                    {/* Dark/light half-plane edge inside circle */}
                    <clipPath id="circPatchIn">
                      <circle cx="70" cy="70" r="46" />
                    </clipPath>
                    <g clipPath="url(#circPatchIn)">
                      <rect x="20" y="20" width="50" height="100" fill="#cbd5e1" />
                      <rect x="70" y="20" width="50" height="100" fill="#1e293b" />
                      {dualPeakMode && <polygon points="70,70 120,20 120,120" fill="#475569" />}
                    </g>
                    {/* Dominant gradient arrow */}
                    <line x1="70" y1="70" x2="112" y2="70" stroke="#c2410c" strokeWidth="3.2" />
                    <polygon points="116,70 106,64 106,76" fill="#c2410c" />
                    {dualPeakMode && (
                      <g transform="rotate(110 70 70)">
                        <line x1="70" y1="70" x2="106" y2="70" stroke="#b45309" strokeWidth="2.5" strokeDasharray="3 2" />
                        <polygon points="110,70 102,65 102,75" fill="#b45309" />
                      </g>
                    )}
                  </g>
                  <circle cx="70" cy="70" r="46" fill="none" stroke="#7e22ce" strokeWidth="2" strokeDasharray="4 3" />
                  <text x="70" y="132" textAnchor="middle" fontSize="9.5" fill="#475569" fontWeight="600">
                    Gaussian-weighted circle
                  </text>
                </svg>
              </div>

              {/* Step 3-4: 1x1 Orientation Histogram */}
              <div className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-4 space-y-2">
                <div className="text-xs font-bold text-[#c2410c] text-center">
                  2. 1×1 Orientation Histogram (8 Bins)
                </div>
                <svg
                  viewBox="0 0 220 140"
                  className="w-full h-36 rounded-lg border border-[#e2d9c5]"
                  style={{ backgroundColor: '#fdfbf5' }}
                >
                  <rect width="220" height="140" fill="#fdfbf5" />
                  <line x1="16" y1="110" x2="208" y2="110" stroke="#94a3b8" strokeWidth="1.2" />
                  {/* 80% threshold line */}
                  <line x1="16" y1="36" x2="208" y2="36" stroke="#b45309" strokeWidth="1.1" strokeDasharray="3 3" />
                  <text x="206" y="32" textAnchor="end" fontSize="8.5" fill="#b45309" fontWeight="700">
                    80% peak threshold
                  </text>
                  {orientBins.map((b, i) => {
                    const x = 22 + i * 23;
                    const barH = b.mag * 82;
                    return (
                      <g key={b.bin}>
                        <rect
                          x={x}
                          y={110 - barH}
                          width="17"
                          height={barH}
                          rx="3"
                          fill={b.isDominant ? '#c2410c' : '#cbd5e1'}
                        />
                        <text x={x + 8.5} y="124" textAnchor="middle" fontSize="8" fill="#475569" fontWeight="600">
                          {b.deg}°
                        </text>
                      </g>
                    );
                  })}
                </svg>
                <div className="text-[11px] text-stone-600 text-center">
                  {dualPeakMode ? (
                    <span className="text-[#b45309] font-bold">
                      2 local maxima ≥ 80% → generate 2 separate descriptors!
                    </span>
                  ) : (
                    <span>Peak rotates circularly with θ → gives dominant angle!</span>
                  )}
                </div>
              </div>

              {/* Step 5: Derotated Canonical Patch */}
              <div className="rounded-xl border border-[#86efac] bg-[#f4fbf6] p-4 text-center space-y-2">
                <div className="text-xs font-bold text-[#15803d]">3. Derotated Canonical Patch (0° Locked!)</div>
                <svg
                  viewBox="0 0 140 140"
                  className="w-36 h-36 mx-auto rounded-lg border border-[#bbf7d0]"
                  style={{ backgroundColor: '#fdfbf5' }}
                >
                  <rect width="140" height="140" fill="#fdfbf5" />
                  <clipPath id="circPatchOut">
                    <circle cx="70" cy="70" r="46" />
                  </clipPath>
                  <g clipPath="url(#circPatchOut)">
                    <rect x="20" y="20" width="50" height="100" fill="#cbd5e1" />
                    <rect x="70" y="20" width="50" height="100" fill="#1e293b" />
                  </g>
                  <line x1="70" y1="70" x2="112" y2="70" stroke="#15803d" strokeWidth="3.2" />
                  <polygon points="116,70 106,64 106,76" fill="#15803d" />
                  <circle cx="70" cy="70" r="46" fill="none" stroke="#15803d" strokeWidth="2.2" />
                  <text x="70" y="132" textAnchor="middle" fontSize="9.5" fill="#15803d" fontWeight="700">
                    Always identical regardless of θ!
                  </text>
                </svg>
              </div>
            </div>

            <div className="rounded-xl bg-[#f4f8ff] border border-[#bfdbfe] p-3.5 text-xs text-stone-700 leading-relaxed">
              <strong className="text-[#1d4ed8]">Small Viewpoint Changes → Affine Normalization (Slides 30–31):</strong>{' '}
              Under a mild tilt, a circle looks like an ellipse. Using the eigenvectors of the Harris second-moment matrix{' '}
              <MathTex tex="M" /> (fastest vs. slowest SSD directions), we fit an <strong>elliptic patch</strong> and warp it into a{' '}
              <strong>canonical circle</strong> (plus derotate) to achieve affine invariance!
            </div>
          </div>

          {/* 2. Inverse Warping & Bilinear Interpolation Interactive Lab (Slides 32-37) */}
          <div className="paper-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
                  <Grid className="w-5 h-5 text-[#1d4ed8]" />
                  Inverse Warping &amp; Bilinear Area-Weighted Interpolation (Slides 32–37)
                </h3>
                <p className="text-xs text-stone-600 mt-1 max-w-3xl leading-relaxed">
                  To warp a patch without holes, we use <strong>Inverse Warping</strong>: start with an empty target grid{' '}
                  <MathTex tex="(x, y)" />, compute its source location{' '}
                  <MathTex tex="(x', y') = W(x, y)" /> (usually non-integer!), and interpolate from the 4 surrounding source pixels.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#faf6ec] border border-[#e5decb] p-3.5 text-xs overflow-x-auto">
              <div className="font-bold text-stone-700 mb-1">Similarity Inverse Warp (Scale + Rotation + Translation — Slide 34):</div>
              <MathTex
                display
                tex="\begin{bmatrix} x' \\ y' \end{bmatrix} = s \begin{bmatrix} \cos\theta & -\sin\theta \\ \sin\theta & \cos\theta \end{bmatrix} \begin{bmatrix} x \\ y \end{bmatrix} + \begin{bmatrix} a \\ b \end{bmatrix}"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              {/* Interactive Unit Square SVG (Slide 37) */}
              <div className="space-y-3">
                <svg
                  viewBox="0 0 280 260"
                  className="w-full max-w-[340px] mx-auto rounded-xl border border-[#dfd7c6]"
                  style={{ backgroundColor: '#fdfbf5' }}
                >
                  <rect width="280" height="260" fill="#fdfbf5" />
                  {/* Unit square mapped to [45..225] x [40..220] (180x180) */}
                  {(() => {
                    const ox = 45;
                    const oy = 40;
                    const L = 180;
                    const px = ox + bx * L;
                    const py = oy + by * L;
                    return (
                      <g>
                        {/* 4 opposite-area rectangles (Slide 37!) */}
                        {/* Top-left rect area = bx * by -> weights I(1,1) (bottom-right!) */}
                        <rect x={ox} y={oy} width={px - ox} height={py - oy} fill="#ffedd5" opacity="0.85" />
                        {/* Top-right rect area = (1-bx) * by -> weights I(0,1) (bottom-left!) */}
                        <rect x={px} y={oy} width={ox + L - px} height={py - oy} fill="#f3e8ff" opacity="0.85" />
                        {/* Bottom-left rect area = bx * (1-by) -> weights I(1,0) (top-right!) */}
                        <rect x={ox} y={py} width={px - ox} height={oy + L - py} fill="#dbeafe" opacity="0.85" />
                        {/* Bottom-right rect area = (1-bx)*(1-by) -> weights I(0,0) (top-left!) */}
                        <rect x={px} y={py} width={ox + L - px} height={oy + L - py} fill="#dcfce7" opacity="0.85" />

                        {/* Outer border & crosshairs */}
                        <rect x={ox} y={oy} width={L} height={L} fill="none" stroke="#334155" strokeWidth="2" />
                        <line x1={px} y1={oy} x2={px} y2={oy + L} stroke="#334155" strokeWidth="1.4" strokeDasharray="4 3" />
                        <line x1={ox} y1={py} x2={ox + L} y2={py} stroke="#334155" strokeWidth="1.4" strokeDasharray="4 3" />

                        {/* Weight labels inside the 4 rects */}
                        <text x={(ox + px) / 2} y={(oy + py) / 2 + 4} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#c2410c">
                          w₁₁={(w11 * 100).toFixed(0)}%
                        </text>
                        <text x={(px + ox + L) / 2} y={(oy + py) / 2 + 4} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#7e22ce">
                          w₀₁={(w01 * 100).toFixed(0)}%
                        </text>
                        <text x={(ox + px) / 2} y={(py + oy + L) / 2 + 4} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1d4ed8">
                          w₁₀={(w10 * 100).toFixed(0)}%
                        </text>
                        <text x={(px + ox + L) / 2} y={(py + oy + L) / 2 + 4} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#15803d">
                          w₀₀={(w00 * 100).toFixed(0)}%
                        </text>

                        {/* 4 Corners */}
                        <circle cx={ox} cy={oy} r="7" fill="#15803d" stroke="#fff" strokeWidth="1.5" />
                        <text x={ox - 4} y={oy - 12} textAnchor="start" fontSize="10" fontWeight="800" fill="#15803d">
                          I(0,0)={c00}
                        </text>

                        <circle cx={ox + L} cy={oy} r="7" fill="#1d4ed8" stroke="#fff" strokeWidth="1.5" />
                        <text x={ox + L + 4} y={oy - 12} textAnchor="end" fontSize="10" fontWeight="800" fill="#1d4ed8">
                          I(1,0)={c10}
                        </text>

                        <circle cx={ox} cy={oy + L} r="7" fill="#7e22ce" stroke="#fff" strokeWidth="1.5" />
                        <text x={ox - 4} y={oy + L + 20} textAnchor="start" fontSize="10" fontWeight="800" fill="#7e22ce">
                          I(0,1)={c01}
                        </text>

                        <circle cx={ox + L} cy={oy + L} r="7" fill="#c2410c" stroke="#fff" strokeWidth="1.5" />
                        <text x={ox + L + 4} y={oy + L + 20} textAnchor="end" fontSize="10" fontWeight="800" fill="#c2410c">
                          I(1,1)={c11}
                        </text>

                        {/* Interpolated point (x, y) */}
                        <circle cx={px} cy={py} r="6.5" fill="#0f172a" stroke="#fff" strokeWidth="2" />
                        <text x={Math.min(px + 9, 195)} y={py - 8} fontSize="10" fontWeight="800" fill="#0f172a">
                          ({bx.toFixed(2)}, {by.toFixed(2)})
                        </text>
                      </g>
                    );
                  })()}
                </svg>
                <p className="text-[11px] text-stone-600 text-center">
                  <strong>Opposite-area trick (Slide 37):</strong> The weight of corner <MathTex tex="I(0,0)" /> (green) equals the{' '}
                  <strong>green opposite rectangle area</strong> <MathTex tex="(1-x)(1-y)" />! Closer corner = larger opposite area!
                </p>
              </div>

              {/* Sliders + Formula Comparison */}
              <div className="space-y-4">
                <div className="rounded-xl bg-[#faf6ec] border border-[#e5decb] p-4 space-y-3">
                  <SliderControl
                    label="Fractional x ∈ [0, 1]"
                    value={bx}
                    min={0}
                    max={1}
                    step={0.05}
                    decimals={2}
                    accent="camera"
                    onChange={setBx}
                  />
                  <SliderControl
                    label="Fractional y ∈ [0, 1]"
                    value={by}
                    min={0}
                    max={1}
                    step={0.05}
                    decimals={2}
                    accent="image"
                    onChange={setBy}
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                    {[
                      { label: 'I(0,0)', val: c00, set: setC00, col: 'text-[#15803d]' },
                      { label: 'I(1,0)', val: c10, set: setC10, col: 'text-[#1d4ed8]' },
                      { label: 'I(0,1)', val: c01, set: setC01, col: 'text-[#7e22ce]' },
                      { label: 'I(1,1)', val: c11, set: setC11, col: 'text-[#c2410c]' },
                    ].map((c) => (
                      <label key={c.label} className="block bg-[#fffefb] rounded-lg border border-[#dfd7c6] p-2">
                        <span className={`font-bold ${c.col}`}>{c.label}</span>
                        <input
                          type="number"
                          min={0}
                          max={255}
                          value={c.val}
                          onChange={(e) => c.set(Math.max(0, Math.min(255, Number(e.target.value) || 0)))}
                          className="mt-1 w-full font-mono text-xs bg-[#f8f5ec] border border-[#dcd2bc] rounded px-1.5 py-0.5 text-stone-900"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Live Bilinear vs Nearest Neighbor */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-[#f4f8ff] border border-[#93c5fd] p-3.5 space-y-1">
                    <div className="font-bold text-[#1d4ed8]">Bilinear Interpolation (2-pass linear → quadratic)</div>
                    <div className="text-2xl font-mono font-extrabold text-[#1d4ed8]">{bilinearVal.toFixed(1)}</div>
                    <div className="text-[11px] text-stone-600">
                      Top lerp: {topInterp.toFixed(1)}, Bot lerp: {botInterp.toFixed(1)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#faf6ec] border border-[#dcd2bc] p-3.5 space-y-1">
                    <div className="font-bold text-stone-700">Nearest Neighbor (Fast, Blocky)</div>
                    <div className="text-2xl font-mono font-extrabold text-stone-900">{nnVal.toFixed(1)}</div>
                    <div className="text-[11px] text-stone-600">Snaps directly to {nnLabel}</div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#fffefb] border border-[#e5decb] p-3 text-xs overflow-x-auto">
                  <MathTex
                    display
                    tex="I(x,y) = (1-x)(1-y)I(0,0) + x(1-y)I(1,0) + (1-x)yI(0,1) + xyI(1,1)"
                  />
                  <div className="text-[11px] text-stone-600 mt-1">
                    <strong>Note (Slide 37):</strong> Linear in <MathTex tex="x" />, then linear in <MathTex tex="y" /> ⇒{' '}
                    <strong>quadratic</strong> overall (due to the <MathTex tex="xy" /> term)! <em>Bicubic</em> uses 16 neighbors (smoother, slower).
                  </div>
                </div>
              </div>
            </div>

            {/* Slide 38: Why Patch Descriptors Still Fall Short -> Motivates SIFT! */}
            <div className="rounded-xl bg-[#fff8f1] border border-[#fdba74] p-4 space-y-2 text-xs">
              <div className="font-extrabold text-[#c2410c]">
                Slide 38 — Why Raw Patch Descriptors Are Still Fragile (Bridge to SIFT!)
              </div>
              <ol className="list-decimal pl-5 space-y-1 text-stone-800">
                <li>
                  <strong>Sensitive to tiny warp errors:</strong> even a 1–2 pixel misalignment in scale, rotation, or viewpoint sharply degrades SSD/ZNCC between raw intensity patches.
                </li>
                <li>
                  <strong>Computationally expensive:</strong> warping every single patch pixel-by-pixel with bilinear/bicubic interpolation costs valuable runtime.
                </li>
              </ol>
              <p className="text-stone-600 pt-1">
                → Next tab (Slides 39–72): <strong>SIFT</strong> fixes this with a <strong>4×4 spatial HOG grid</strong> that tolerates small local shifts + <strong>DoG pyramids</strong> that find scale cheaply!
              </p>
            </div>

            <ExpandableDerivation title="Exam Detail: Why Does Inverse Warping Beat Forward Warping?">
              <p>
                In <strong>forward warping</strong>, you push each source pixel <MathTex tex="(x',y')" /> into the target patch. Because of rotation or zoom-in,
                mapped coordinates land unevenly, leaving <strong>black holes (unfilled pixels)</strong> and overlapping collisions.
                In <strong>inverse warping</strong>, you loop over every integer pixel <MathTex tex="(x,y)" /> of the target patch, map it back to{' '}
                <MathTex tex="(x',y') = W(x,y)" /> in the source image, and read an interpolated intensity — guaranteeing every target pixel gets filled cleanly!
              </p>
            </ExpandableDerivation>
          </div>
        </div>
      )}
    </div>
  );
}
