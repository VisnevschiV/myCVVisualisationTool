import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Focus,
  Sparkles,
  Triangle,
  Play,
  Pause,
  Camera,
  User,
  Trees,
} from 'lucide-react';
import { MathTex } from '../components/MathTex';
import { SliderControl } from '../components/SliderControl';
import { NOTE_COLORS } from '../components/NotebookPrimitives';

type DragTarget = 'none' | 'person' | 'tree' | 'sensor' | 'aperture';

export function OpticsLab() {
  // All distances in mm for an intuitive physical optical bench
  const [f, setF] = useState(50);                 // focal length (mm)
  const [zPerson, setZPerson] = useState(145);    // Person distance from lens (mm)
  const [zTree, setZTree] = useState(265);        // Tree distance from lens (mm)
  const [personHeight] = useState(46);            // Person height A (mm)
  const [treeHeight] = useState(58);              // Tree height (mm)
  const [L, setL] = useState(38);                 // Aperture diameter (mm)
  const [eSensor, setESensor] = useState(76);     // Image sensor plane distance from lens (mm)
  const [pixelPitchMm, setPixelPitchMm] = useState(1.8); // Circle-of-confusion sharpness threshold (mm, scaled for bench demo)
  const [showTriangles, setShowTriangles] = useState<'none' | 'central' | 'focal' | 'both'>('none');
  const [pinholeMode, setPinholeMode] = useState(false);
  const [invertedSensor, setInvertedSensor] = useState(false);
  const [sweepingFocus, setSweepingFocus] = useState(false);
  const [dragging, setDragging] = useState<DragTarget>('none');

  const benchSvgRef = useRef<SVGSVGElement | null>(null);

  const optics = useMemo(() => {
    const safeZp = Math.max(f + 12, zPerson);
    const safeZt = Math.max(f + 12, zTree);

    // Thin lens equation: 1/f = 1/Z + 1/e => e = f*Z / (Z - f)
    const ePerson = (f * safeZp) / (safeZp - f);
    const eTree = (f * safeZt) / (safeZt - f);

    const bPerson = (personHeight * ePerson) / safeZp;
    const bTree = (treeHeight * eTree) / safeZt;

    const actualSensor = pinholeMode ? f : eSensor;
    const effectiveL = pinholeMode ? 1.5 : L;
    const fNumber = f / Math.max(0.5, effectiveL);

    // Defocus offset & Blur Circle radius R = L * delta / (2 * e) for BOTH objects!
    const deltaPerson = Math.abs(actualSensor - ePerson);
    const deltaTree = Math.abs(actualSensor - eTree);
    const rPerson = (effectiveL * deltaPerson) / (2 * ePerson);
    const rTree = (effectiveL * deltaTree) / (2 * eTree);

    const personSharp = 2 * rPerson <= pixelPitchMm;
    const treeSharp = 2 * rTree <= pixelPitchMm;

    // Chosen focus distance Z_focus corresponding to current eSensor
    const zFocus = actualSensor > f + 0.5 ? (f * actualSensor) / (actualSensor - f) : Infinity;

    // Exact Width of Depth (Depth of Field) bounds [zNear, zFar] where 2R <= c
    const c = pixelPitchMm;
    const eMin = (effectiveL * actualSensor) / (effectiveL + c);
    const eMax = effectiveL > c ? (effectiveL * actualSensor) / (effectiveL - c) : Infinity;
    const zNear = eMax > f + 0.1 && isFinite(eMax) ? (f * eMax) / (eMax - f) : f + 4;
    const zFar = eMin > f + 0.1 ? (f * eMin) / (eMin - f) : Infinity;
    const dofWidth = isFinite(zFar) ? Math.max(0, zFar - zNear) : Infinity;

    const straightRangePerson = Math.hypot(safeZp, personHeight);
    const xPinhole = (-f * personHeight) / safeZp;

    return {
      safeZp,
      safeZt,
      ePerson,
      eTree,
      bPerson,
      bTree,
      actualSensor,
      effectiveL,
      fNumber,
      deltaPerson,
      deltaTree,
      rPerson,
      rTree,
      personSharp,
      treeSharp,
      zFocus,
      zNear,
      zFar,
      dofWidth,
      straightRangePerson,
      xPinhole,
    };
  }, [f, zPerson, zTree, personHeight, treeHeight, L, eSensor, pixelPitchMm, pinholeMode]);

  // Smooth focus sweep oscillating cleanly between Person's sharp plane and Tree's sharp plane!
  useEffect(() => {
    if (!sweepingFocus) return;
    let raf = 0;
    const start = performance.now();
    const eMinSweep = Math.max(f + 6, Math.min(optics.ePerson, optics.eTree) - 8);
    const eMaxSweep = Math.min(180, Math.max(optics.ePerson, optics.eTree) + 8);
    const mid = (eMinSweep + eMaxSweep) / 2;
    const amp = Math.max(10, (eMaxSweep - eMinSweep) / 2);
    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      const next = Math.max(35, Math.min(180, +(mid + amp * Math.sin(elapsed * 1.35)).toFixed(1)));
      setESensor(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sweepingFocus, f, optics.ePerson, optics.eTree]);

  // Optical Bench SVG Coordinates
  const W = 760;
  const H = 370;
  const lensX = 435;
  const axisY = 195;
  const scaleObjX = 1.12;   // px per mm on object (left) side
  const scaleImgX = 1.55;   // px per mm on image (right) side (slightly expanded so focal point & blur cones are crystal clear)
  const scaleY = 1.65;

  const zToObjX = (z: number) => Math.max(24, lensX - z * scaleObjX);
  const eToImgX = (e: number) => Math.min(W - 22, lensX + e * scaleImgX);

  const personX = zToObjX(optics.safeZp);
  const personTopY = axisY - personHeight * scaleY;
  const treeX = zToObjX(optics.safeZt);
  const treeTopY = axisY - treeHeight * scaleY;

  const focalLeftX = Math.max(24, lensX - f * scaleObjX);
  const focalRightX = Math.min(W - 24, lensX + f * scaleImgX);
  const sharpPersonX = eToImgX(optics.ePerson);
  const sharpPersonY = axisY + optics.bPerson * scaleY;
  const sharpTreeX = eToImgX(optics.eTree);
  const sharpTreeY = axisY + optics.bTree * scaleY;
  const sensorX = eToImgX(optics.actualSensor);

  const halfAperturePx = Math.min(92, (optics.effectiveL * 0.5) * scaleY);

  // Depth of Field shaded band x-coordinates on the object (left) side
  const dofNearX = zToObjX(Math.min(365, optics.zNear));
  const dofFarX = isFinite(optics.zFar) ? zToObjX(Math.min(365, optics.zFar)) : 24;
  const dofBandLeft = Math.min(dofNearX, dofFarX);
  const dofBandWidth = Math.max(6, Math.abs(dofNearX - dofFarX));

  // Helper: trace ray from (lensX, hitY) through (focusX, focusY) to sensorX
  const rayAtSensorY = (hitY: number, focusX: number, focusY: number) => {
    const dx = focusX - lensX;
    if (Math.abs(dx) < 1e-3) return focusY;
    const t = (sensorX - lensX) / dx;
    return Math.max(25, Math.min(H - 25, hitY + t * (focusY - hitY)));
  };

  const pTopY = rayAtSensorY(axisY - halfAperturePx, sharpPersonX, sharpPersonY);
  const pBotY = rayAtSensorY(axisY + halfAperturePx, sharpPersonX, sharpPersonY);
  const tTopY = rayAtSensorY(axisY - halfAperturePx, sharpTreeX, sharpTreeY);
  const tBotY = rayAtSensorY(axisY + halfAperturePx, sharpTreeX, sharpTreeY);

  // Direct pointer dragging on the Optical Bench SVG!
  const handleBenchPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragging === 'none' || !benchSvgRef.current) return;
    const rect = benchSvgRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;

    if (dragging === 'person') {
      const newZ = Math.round(Math.max(f + 18, Math.min(345, (lensX - x) / scaleObjX)));
      setZPerson(newZ);
    } else if (dragging === 'tree') {
      const newZ = Math.round(Math.max(f + 18, Math.min(345, (lensX - x) / scaleObjX)));
      setZTree(newZ);
    } else if (dragging === 'sensor') {
      setSweepingFocus(false);
      setPinholeMode(false);
      const newE = Math.round(Math.max(35, Math.min(180, (x - lensX) / scaleImgX)));
      setESensor(newE);
    } else if (dragging === 'aperture') {
      setPinholeMode(false);
      const halfPx = Math.max(5, Math.min(92, Math.abs(y - axisY)));
      const newL = Math.round(Math.max(4, Math.min(80, (halfPx * 2) / scaleY)) / 2) * 2;
      setL(newL);
    }
  };

  // Sensor Image Preview Blur & Out-of-Focus Noise parameters
  const personBlurStd = optics.personSharp ? 0 : Math.min(9.5, (2 * optics.rPerson - pixelPitchMm) * 0.55 + 0.9);
  const treeBlurStd = optics.treeSharp ? 0 : Math.min(9.5, (2 * optics.rTree - pixelPitchMm) * 0.55 + 0.9);
  const personNoiseDisp = optics.personSharp ? 0 : Math.min(10, personBlurStd * 1.45);
  const treeNoiseDisp = optics.treeSharp ? 0 : Math.min(10, treeBlurStd * 1.45);
  // Visual magnification in the captured sensor image
  const personScale = Math.max(0.55, Math.min(1.85, (optics.actualSensor / optics.safeZp) * 2.1));
  const treeScale = Math.max(0.55, Math.min(1.85, (optics.actualSensor / optics.safeZt) * 2.5));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-[#86efac] paper-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#dcfce7] border border-[#86efac] text-[#15803d] text-xs font-semibold">
              <Focus className="w-3.5 h-3.5" />
              Physical Optics, Depth of Field &amp; Blur Circle (Slides 5–23, 33–34)
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              Interactive Thin-Lens Bench: Person, Tree, Aperture &amp; Width of Depth
            </h2>
            <p className="text-sm text-stone-700 leading-relaxed">
              <strong>Drag the Person, Tree, Image Sensor, or Aperture blades directly on the graph</strong> (or use the
              sliders). Watch the green <strong>Width of Depth (Depth of Field)</strong> expand/shrink and see the
              in-focus object snap sharp while the out-of-focus object blurs with defocus noise in the captured image!
            </p>
          </div>
          <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] px-4 py-3 text-center space-y-1">
            <MathTex tex="\frac{1}{f} = \frac{1}{Z} + \frac{1}{e}" display />
            <MathTex tex="R = \frac{L\delta}{2e}, \quad \text{DoF} = Z_{\text{far}} - Z_{\text{near}}" />
          </div>
        </div>

        {/* Quick Action Presets */}
        <div className="mt-4 pt-4 border-t border-[#e4dccb] flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setSweepingFocus(false);
              setPinholeMode(false);
              setESensor(Math.round(optics.ePerson));
            }}
            className="px-3 py-1.5 rounded-lg bg-[#dbeafe] hover:bg-[#bfdbfe] border border-[#93c5fd] text-xs font-bold text-[#1d4ed8] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <User className="w-3.5 h-3.5" /> Focus on Person (Tree Blurs!)
          </button>
          <button
            type="button"
            onClick={() => {
              setSweepingFocus(false);
              setPinholeMode(false);
              setESensor(Math.round(optics.eTree));
            }}
            className="px-3 py-1.5 rounded-lg bg-[#dcfce7] hover:bg-[#bbf7d0] border border-[#86efac] text-xs font-bold text-[#15803d] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trees className="w-3.5 h-3.5" /> Focus on Tree (Person Blurs!)
          </button>
          <button
            type="button"
            onClick={() => {
              setSweepingFocus(false);
              setPinholeMode(false);
              setL(10);
              setESensor(Math.round((optics.ePerson + optics.eTree) / 2));
            }}
            className="px-3 py-1.5 rounded-lg bg-[#fef3c7] hover:bg-[#fde68a] border border-[#f59e0b] text-xs font-bold text-[#92400e] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Small Aperture (Both Sharp Inside DoF!)
          </button>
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
              sweepingFocus ? 'bg-[#b45309] text-white' : 'bg-[#15803d] hover:bg-[#166534] text-white'
            }`}
          >
            {sweepingFocus ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
            {sweepingFocus ? 'Pause Focus Sweep' : 'Animate Focus (Person ↔ Tree)'}
          </button>
        </div>
      </div>

      {/* Main Interactive Optical Bench Graph */}
      <div className="rounded-2xl border border-[#e4dccb] paper-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#e4dccb] bg-[#f8f4ea]">
          <span className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
            <Triangle className="w-4 h-4 text-[#15803d]" />
            Interactive Optical Bench — Drag Person, Tree, Aperture Blades, or Image Sensor!
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-stone-500">Similar Triangles:</span>
            {(['none', 'both', 'central', 'focal'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setShowTriangles(m)}
                className={`px-2 py-0.5 rounded text-[11px] capitalize cursor-pointer ${
                  showTriangles === m
                    ? 'bg-[#dcfce7] text-[#15803d] border border-[#86efac] font-bold'
                    : 'bg-[#f2ece0] text-stone-500 hover:text-stone-800'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="p-3 bg-[#f8f4ea] select-none">
          <svg
            ref={benchSvgRef}
            viewBox={`0 0 ${W} ${H}`}
            style={{ backgroundColor: '#fdfbf5' }}
            onPointerMove={handleBenchPointerMove}
            onPointerUp={() => setDragging('none')}
            onPointerLeave={() => setDragging('none')}
            className="w-full h-auto rounded-xl border border-[#e4dccb] touch-none"
          >
            <defs>
              <pattern id="bench-dot-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                <circle cx="10" cy="10" r="1" fill="#ded6c6" />
              </pattern>
            </defs>
            <rect x={0} y={0} width={W} height={H} fill="#fdfbf5" />
            <rect x={0} y={0} width={W} height={H} fill="url(#bench-dot-grid)" />

            {/* WIDTH OF DEPTH (DEPTH OF FIELD) SHADED BAND ON OBJECT SIDE */}
            <g>
              <rect
                x={dofBandLeft}
                y={46}
                width={dofBandWidth}
                height={H - 96}
                fill="rgba(21, 128, 61, 0.11)"
                stroke="#15803d"
                strokeWidth={1.3}
                strokeDasharray="5 3"
              />
              {/* Top Width-of-Depth Dimension Bracket */}
              <line x1={dofBandLeft} y1={34} x2={dofBandLeft + dofBandWidth} y2={34} stroke="#15803d" strokeWidth={2} />
              <line x1={dofBandLeft} y1={28} x2={dofBandLeft} y2={42} stroke="#15803d" strokeWidth={2} />
              <line x1={dofBandLeft + dofBandWidth} y1={28} x2={dofBandLeft + dofBandWidth} y2={42} stroke="#15803d" strokeWidth={2} />
              <rect
                x={Math.max(16, Math.min(lensX - 215, dofBandLeft + dofBandWidth / 2 - 102))}
                y={10}
                width={204}
                height={20}
                rx={6}
                fill="#dcfce7"
                stroke="#86efac"
              />
              <text
                x={Math.max(118, Math.min(lensX - 113, dofBandLeft + dofBandWidth / 2))}
                y={24}
                textAnchor="middle"
                fill="#15803d"
                fontSize={10.5}
                fontWeight={800}
                fontFamily="JetBrains Mono"
              >
                Width of Depth (DoF): {isFinite(optics.dofWidth) ? `${optics.dofWidth.toFixed(0)} mm` : '∞ (Hyperfocal)'}
              </text>
              {/* Chosen Exact Focus Distance Line Z_focus */}
              {isFinite(optics.zFocus) && optics.zFocus <= 360 && (
                <g>
                  <line
                    x1={zToObjX(optics.zFocus)}
                    y1={46}
                    x2={zToObjX(optics.zFocus)}
                    y2={H - 50}
                    stroke="#15803d"
                    strokeWidth={1.6}
                    strokeDasharray="3 3"
                  />
                  <text
                    x={zToObjX(optics.zFocus)}
                    y={58}
                    textAnchor="middle"
                    fill="#15803d"
                    fontSize={9.5}
                    fontWeight={700}
                    fontFamily="JetBrains Mono"
                  >
                    Focus Z={optics.zFocus.toFixed(0)}
                  </text>
                </g>
              )}
            </g>

            {/* Optical Axis */}
            <line x1={18} y1={axisY} x2={W - 18} y2={axisY} stroke="#57534e" strokeWidth={1.4} strokeDasharray="6 4" />
            <text x={22} y={axisY + 14} fill="#78716c" fontSize={10} fontWeight={600}>
              Optical Axis
            </text>

            {/* Optional Similar Triangles for Person (Slides 15–16) */}
            {(showTriangles === 'central' || showTriangles === 'both') && (
              <g opacity={0.2}>
                <polygon points={`${personX},${axisY} ${personX},${personTopY} ${lensX},${axisY}`} fill="#fb923c" />
                <polygon points={`${lensX},${axisY} ${sharpPersonX},${axisY} ${sharpPersonX},${sharpPersonY}`} fill="#fb923c" />
              </g>
            )}
            {(showTriangles === 'focal' || showTriangles === 'both') && (
              <g opacity={0.2}>
                <polygon points={`${lensX},${axisY} ${lensX},${personTopY} ${focalRightX},${axisY}`} fill="#a855f7" />
                <polygon points={`${focalRightX},${axisY} ${sharpPersonX},${axisY} ${sharpPersonX},${sharpPersonY}`} fill="#a855f7" />
              </g>
            )}

            {/* TREE Light Cone & Marginal Rays (Green) */}
            {!pinholeMode && (
              <g opacity={0.78}>
                <polygon
                  points={`${treeX},${treeTopY} ${lensX},${axisY - halfAperturePx} ${sharpTreeX},${sharpTreeY} ${lensX},${axisY + halfAperturePx}`}
                  fill="rgba(21, 128, 61, 0.08)"
                />
                <polygon
                  points={`${sharpTreeX},${sharpTreeY} ${sensorX},${tTopY} ${sensorX},${tBotY}`}
                  fill="rgba(21, 128, 61, 0.16)"
                />
                <line x1={treeX} y1={treeTopY} x2={lensX} y2={axisY - halfAperturePx} stroke="#15803d" strokeWidth={1.2} />
                <line x1={lensX} y1={axisY - halfAperturePx} x2={sensorX} y2={tTopY} stroke="#15803d" strokeWidth={1.2} />
                <line x1={treeX} y1={treeTopY} x2={lensX} y2={axisY + halfAperturePx} stroke="#15803d" strokeWidth={1.2} />
                <line x1={lensX} y1={axisY + halfAperturePx} x2={sensorX} y2={tBotY} stroke="#15803d" strokeWidth={1.2} />
              </g>
            )}

            {/* PERSON Light Cone & Marginal Rays (Blue) */}
            {!pinholeMode && (
              <g opacity={0.85}>
                <polygon
                  points={`${personX},${personTopY} ${lensX},${axisY - halfAperturePx} ${sharpPersonX},${sharpPersonY} ${lensX},${axisY + halfAperturePx}`}
                  fill="rgba(29, 78, 216, 0.10)"
                />
                <polygon
                  points={`${sharpPersonX},${sharpPersonY} ${sensorX},${pTopY} ${sensorX},${pBotY}`}
                  fill="rgba(29, 78, 216, 0.22)"
                />
                <line x1={personX} y1={personTopY} x2={lensX} y2={axisY - halfAperturePx} stroke={NOTE_COLORS.camera} strokeWidth={1.4} />
                <line x1={lensX} y1={axisY - halfAperturePx} x2={sensorX} y2={pTopY} stroke={NOTE_COLORS.camera} strokeWidth={1.4} />
                <line x1={personX} y1={personTopY} x2={lensX} y2={axisY + halfAperturePx} stroke={NOTE_COLORS.camera} strokeWidth={1.4} />
                <line x1={lensX} y1={axisY + halfAperturePx} x2={sensorX} y2={pBotY} stroke={NOTE_COLORS.camera} strokeWidth={1.4} />
              </g>
            )}

            {/* Principal focal ray for Person (parallel -> through F') */}
            {!pinholeMode && (
              <g opacity={0.65}>
                <line x1={personX} y1={personTopY} x2={lensX} y2={personTopY} stroke="#7e22ce" strokeWidth={1.5} strokeDasharray="4 3" />
                <line x1={lensX} y1={personTopY} x2={sharpPersonX} y2={sharpPersonY} stroke="#7e22ce" strokeWidth={1.5} strokeDasharray="4 3" />
              </g>
            )}

            {/* DRAGGABLE TREE OBJECT */}
            <g
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setDragging('tree');
              }}
              className="cursor-ew-resize"
            >
              {/* Invisible wide grab hit-box */}
              <rect x={treeX - 22} y={treeTopY - 8} width={44} height={axisY - treeTopY + 20} fill="transparent" />
              {/* Trunk */}
              <rect x={treeX - 4} y={axisY - 26} width={8} height={26} rx={1.5} fill="#78583e" />
              {/* Layered foliage crown */}
              <polygon points={`${treeX},${treeTopY} ${treeX - 18},${treeTopY + 34} ${treeX + 18},${treeTopY + 34}`} fill="#15803d" stroke="#fffefb" strokeWidth={1.2} />
              <polygon points={`${treeX},${treeTopY + 18} ${treeX - 22},${treeTopY + 56} ${treeX + 22},${treeTopY + 56}`} fill="#16a34a" stroke="#fffefb" strokeWidth={1.2} />
              <polygon points={`${treeX},${treeTopY + 36} ${treeX - 24},${axisY - 20} ${treeX + 24},${axisY - 20}`} fill="#15803d" stroke="#fffefb" strokeWidth={1.2} />
              {/* Status label */}
              <text x={treeX} y={axisY + 26} textAnchor="middle" fill={optics.treeSharp ? '#15803d' : '#be123c'} fontSize={10.5} fontWeight={800}>
                Tree (Z={optics.safeZt.toFixed(0)})
              </text>
              <text x={treeX} y={axisY + 38} textAnchor="middle" fill={optics.treeSharp ? '#15803d' : '#be123c'} fontSize={9.5} fontWeight={700}>
                {optics.treeSharp ? '✓ Sharp' : '✗ Blurred'}
              </text>
            </g>

            {/* DRAGGABLE PERSON OBJECT */}
            <g
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setDragging('person');
              }}
              className="cursor-ew-resize"
            >
              {/* Invisible wide grab hit-box */}
              <rect x={personX - 18} y={personTopY - 8} width={36} height={axisY - personTopY + 20} fill="transparent" />
              {/* Head */}
              <circle cx={personX} cy={personTopY + 9} r={9} fill="#1d4ed8" stroke="#fffefb" strokeWidth={1.5} />
              {/* Torso */}
              <rect x={personX - 8} y={personTopY + 19} width={16} height={28} rx={5} fill="#2563eb" stroke="#fffefb" strokeWidth={1.2} />
              {/* Arms */}
              <line x1={personX - 8} y1={personTopY + 24} x2={personX - 16} y2={personTopY + 42} stroke="#1d4ed8" strokeWidth={3.5} strokeLinecap="round" />
              <line x1={personX + 8} y1={personTopY + 24} x2={personX + 16} y2={personTopY + 42} stroke="#1d4ed8" strokeWidth={3.5} strokeLinecap="round" />
              {/* Legs */}
              <line x1={personX - 4} y1={personTopY + 46} x2={personX - 7} y2={axisY} stroke="#1e3a8a" strokeWidth={4} strokeLinecap="round" />
              <line x1={personX + 4} y1={personTopY + 46} x2={personX + 7} y2={axisY} stroke="#1e3a8a" strokeWidth={4} strokeLinecap="round" />
              {/* Status label */}
              <text x={personX} y={axisY + 26} textAnchor="middle" fill={optics.personSharp ? '#1d4ed8' : '#be123c'} fontSize={10.5} fontWeight={800}>
                Person (Z={optics.safeZp.toFixed(0)})
              </text>
              <text x={personX} y={axisY + 38} textAnchor="middle" fill={optics.personSharp ? '#15803d' : '#be123c'} fontSize={9.5} fontWeight={700}>
                {optics.personSharp ? '✓ Sharp' : '✗ Blurred'}
              </text>
            </g>

            {/* CONVERGING THIN LENS & DRAGGABLE APERTURE BLADES (L) */}
            <g>
              {pinholeMode ? (
                <>
                  <line x1={lensX} y1={42} x2={lensX} y2={axisY - 5} stroke="#292524" strokeWidth={6} strokeLinecap="round" />
                  <line x1={lensX} y1={axisY + 5} x2={lensX} y2={H - 42} stroke="#292524" strokeWidth={6} strokeLinecap="round" />
                  <circle cx={lensX} cy={axisY} r={4} fill={NOTE_COLORS.camera} />
                </>
              ) : (
                <>
                  {/* Thin converging lens glass */}
                  <ellipse
                    cx={lensX}
                    cy={axisY}
                    rx={10}
                    ry={Math.max(14, halfAperturePx + 4)}
                    fill="rgba(56, 189, 248, 0.24)"
                    stroke="#1d4ed8"
                    strokeWidth={2.2}
                  />
                  {/* Upper & Lower Aperture Blades (draggable!) */}
                  <g
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setDragging('aperture');
                    }}
                    className="cursor-ns-resize"
                  >
                    <rect x={lensX - 7} y={38} width={14} height={Math.max(8, axisY - halfAperturePx - 38)} rx={2} fill="#292524" />
                    <rect x={lensX - 7} y={axisY + halfAperturePx} width={14} height={Math.max(8, H - 46 - (axisY + halfAperturePx))} rx={2} fill="#292524" />
                    {/* Draggable amber handles on blade tips */}
                    <circle cx={lensX} cy={axisY - halfAperturePx} r={5} fill="#f59e0b" stroke="#fffefb" strokeWidth={1.5} />
                    <circle cx={lensX} cy={axisY + halfAperturePx} r={5} fill="#f59e0b" stroke="#fffefb" strokeWidth={1.5} />
                  </g>
                </>
              )}
              <text x={lensX} y={28} textAnchor="middle" fill="#1d4ed8" fontSize={11.5} fontWeight={800}>
                {pinholeMode ? 'Pinhole' : `Lens & Aperture (L=${L}mm, f/${optics.fNumber.toFixed(1)})`}
              </text>
            </g>

            {/* FOCAL POINTS F (left) & F' (right) + FOCAL LENGTH DIMENSION BRACKET */}
            <g>
              <circle cx={focalLeftX} cy={axisY} r={5} fill="#b45309" stroke="#fffefb" strokeWidth={1.6} />
              <text x={focalLeftX} y={axisY - 10} textAnchor="middle" fill="#b45309" fontSize={11} fontWeight={800} fontFamily="JetBrains Mono">
                F
              </text>
              <circle cx={focalRightX} cy={axisY} r={5} fill="#b45309" stroke="#fffefb" strokeWidth={1.6} />
              <text x={focalRightX} y={axisY - 10} textAnchor="middle" fill="#b45309" fontSize={11} fontWeight={800} fontFamily="JetBrains Mono">
                F&apos;
              </text>
              {/* Focal length dimension bracket under right side */}
              <line x1={lensX} y1={H - 22} x2={focalRightX} y2={H - 22} stroke="#b45309" strokeWidth={2} />
              <line x1={lensX} y1={H - 28} x2={lensX} y2={H - 16} stroke="#b45309" strokeWidth={2} />
              <line x1={focalRightX} y1={H - 28} x2={focalRightX} y2={H - 16} stroke="#b45309" strokeWidth={2} />
              <text x={(lensX + focalRightX) / 2} y={H - 6} textAnchor="middle" fill="#b45309" fontSize={11} fontWeight={800} fontFamily="JetBrains Mono">
                f = {f} mm
              </text>
            </g>

            {/* SHARP FOCUS PLANES FOR PERSON (blue dashed) & TREE (green dashed) */}
            <line x1={sharpPersonX} y1={52} x2={sharpPersonX} y2={H - 52} stroke="#1d4ed8" strokeWidth={1.3} strokeDasharray="4 4" opacity={0.75} />
            <circle cx={sharpPersonX} cy={sharpPersonY} r={4.5} fill="#1d4ed8" stroke="#fffefb" strokeWidth={1.4} />
            <text x={sharpPersonX} y={46} textAnchor="middle" fill="#1d4ed8" fontSize={9.5} fontWeight={700} fontFamily="JetBrains Mono">
              e_P={optics.ePerson.toFixed(0)}
            </text>

            <line x1={sharpTreeX} y1={62} x2={sharpTreeX} y2={H - 52} stroke="#15803d" strokeWidth={1.3} strokeDasharray="4 4" opacity={0.75} />
            <circle cx={sharpTreeX} cy={sharpTreeY} r={4.5} fill="#15803d" stroke="#fffefb" strokeWidth={1.4} />
            <text x={sharpTreeX} y={H - 38} textAnchor="middle" fill="#15803d" fontSize={9.5} fontWeight={700} fontFamily="JetBrains Mono">
              e_T={optics.eTree.toFixed(0)}
            </text>

            {/* DRAGGABLE IMAGE SENSOR PLANE (e_sensor) + BLUR CIRCLES */}
            <g
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setDragging('sensor');
              }}
              className="cursor-ew-resize"
            >
              {/* Wide grab area */}
              <rect x={sensorX - 12} y={44} width={24} height={H - 92} fill="transparent" />
              <line x1={sensorX} y1={46} x2={sensorX} y2={H - 52} stroke="#1c1917" strokeWidth={4} strokeLinecap="round" />
              {/* Top drag handle */}
              <rect x={sensorX - 36} y={22} width={72} height={20} rx={6} fill="#1c1917" />
              <text x={sensorX} y={36} textAnchor="middle" fill="#fffefb" fontSize={10} fontWeight={800} fontFamily="JetBrains Mono">
                Image Plane
              </text>

              {/* Blur Circle on Sensor for Person (Blue/Orange) */}
              {!pinholeMode && Math.abs(pTopY - pBotY) > 2 && (
                <line x1={sensorX - 2} y1={pTopY} x2={sensorX - 2} y2={pBotY} stroke="#1d4ed8" strokeWidth={5.5} strokeLinecap="round" />
              )}
              {/* Blur Circle on Sensor for Tree (Green) */}
              {!pinholeMode && Math.abs(tTopY - tBotY) > 2 && (
                <line x1={sensorX + 2} y1={tTopY} x2={sensorX + 2} y2={tBotY} stroke="#15803d" strokeWidth={5.5} strokeLinecap="round" />
              )}
            </g>
          </svg>
        </div>
      </div>

      {/* SECOND ROW: LIVE CAPTURED SENSOR IMAGE (WITH SHARP vs BLUR+NOISE!) + REAL-WORLD CONTROLS */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Live Captured Image Preview + Metrics */}
        <div className="xl:col-span-7 paper-card rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#e4dccb] bg-[#f8f4ea] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-[#7e22ce]" />
              Live Image on Sensor — In-Focus Object Sharp, Out-of-Focus Object Blurred + Noisy!
            </span>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={invertedSensor}
                onChange={(e) => setInvertedSensor(e.target.checked)}
                className="accent-purple-600"
              />
              Show Inverted (Physical Sensor)
            </label>
          </div>

          <div className="p-4 bg-[#faf6ec] space-y-4">
            <svg
              viewBox="0 0 520 260"
              style={{ backgroundColor: '#eef3f8' }}
              className="w-full h-auto rounded-xl border-2 border-[#d6ccb6]"
            >
              <defs>
                {/* Sky gradient */}
                <linearGradient id="optics-img-sky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#d7e6f7" />
                  <stop offset="68%" stopColor="#f8f4ea" />
                  <stop offset="100%" stopColor="#e5dcc9" />
                </linearGradient>

                {/* Out-of-Focus Filter for PERSON: Optical Blur + Organic Defocus Noise! */}
                <filter id="person-defocus" x="-25%" y="-25%" width="150%" height="150%">
                  <feTurbulence
                    type="fractalNoise"
                    baseFrequency="0.55"
                    numOctaves="2"
                    seed="7"
                    result="noise"
                  />
                  <feDisplacementMap
                    in="SourceGraphic"
                    in2="noise"
                    scale={personNoiseDisp.toFixed(1)}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="noisy"
                  />
                  <feGaussianBlur in="noisy" stdDeviation={personBlurStd.toFixed(2)} />
                </filter>

                {/* Out-of-Focus Filter for TREE: Optical Blur + Organic Defocus Noise! */}
                <filter id="tree-defocus" x="-25%" y="-25%" width="150%" height="150%">
                  <feTurbulence
                    type="fractalNoise"
                    baseFrequency="0.55"
                    numOctaves="2"
                    seed="19"
                    result="noise"
                  />
                  <feDisplacementMap
                    in="SourceGraphic"
                    in2="noise"
                    scale={treeNoiseDisp.toFixed(1)}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="noisy"
                  />
                  <feGaussianBlur in="noisy" stdDeviation={treeBlurStd.toFixed(2)} />
                </filter>
              </defs>

              {/* Flip upside-down when viewing raw physical sensor orientation */}
              <g transform={invertedSensor ? 'rotate(180 260 130)' : undefined}>
                <rect x={0} y={0} width={520} height={260} fill="url(#optics-img-sky)" />
                <rect x={0} y={182} width={520} height={78} fill="#dbe5ce" />
                <line x1={0} y1={182} x2={520} y2={182} stroke="#c2cfb0" strokeWidth={1.5} />

                {/* RENDER FARTHER OBJECT FIRST FOR REAL OCCLUSION ORDER */}
                {(optics.safeZt >= optics.safeZp ? ['tree', 'person'] : ['person', 'tree']).map((which) =>
                  which === 'person' ? (
                    <g
                      key="person"
                      filter={personBlurStd > 0.1 ? 'url(#person-defocus)' : undefined}
                      transform={`translate(165 206) scale(${personScale.toFixed(3)})`}
                    >
                      {/* Shadow */}
                      <ellipse cx={0} cy={4} rx={22} ry={5} fill="rgba(28,25,23,0.14)" />
                      {/* Legs */}
                      <rect x={-12} y={-46} width={10} height={46} rx={4} fill="#1e3a8a" />
                      <rect x={2} y={-46} width={10} height={46} rx={4} fill="#1e3a8a" />
                      {/* Jacket / Torso */}
                      <rect x={-18} y={-94} width={36} height={52} rx={10} fill="#2563eb" stroke="#1e40af" strokeWidth={1.5} />
                      {/* Collar / Shirt detail (makes sharpness immediately obvious!) */}
                      <polygon points="-6,-94 6,-94 0,-80" fill="#fef3c7" />
                      {/* Arms */}
                      <rect x={-26} y={-90} width={9} height={38} rx={4} fill="#1d4ed8" />
                      <rect x={17} y={-90} width={9} height={38} rx={4} fill="#1d4ed8" />
                      {/* Head + Crisp Facial Features (sharp when in focus, blurred+noisy when out of focus!) */}
                      <circle cx={0} cy={-110} r={16} fill="#fde6c4" stroke="#b45309" strokeWidth={1.2} />
                      <path d="M -15 -114 Q 0 -132 15 -114" fill="#44403c" />
                      <circle cx={-5} cy={-110} r={2} fill="#1c1917" />
                      <circle cx={5} cy={-110} r={2} fill="#1c1917" />
                      <path d="M -5 -103 Q 0 -99 5 -103" fill="none" stroke="#9a3412" strokeWidth={1.6} strokeLinecap="round" />

                      {/* Defocus noise grain speckles when Person is out of focus */}
                      {!optics.personSharp && (
                        <g opacity={Math.min(0.45, personBlurStd * 0.08)}>
                          {[-18, -7, 5, 16, -12, 9, -3, 14].map((sx, idx) => (
                            <circle
                              key={idx}
                              cx={sx}
                              cy={-115 + idx * 14}
                              r={2.2 + (idx % 3)}
                              fill={idx % 2 === 0 ? '#dbeafe' : '#1e3a8a'}
                            />
                          ))}
                        </g>
                      )}
                    </g>
                  ) : (
                    <g
                      key="tree"
                      filter={treeBlurStd > 0.1 ? 'url(#tree-defocus)' : undefined}
                      transform={`translate(355 206) scale(${treeScale.toFixed(3)})`}
                    >
                      {/* Shadow */}
                      <ellipse cx={0} cy={4} rx={28} ry={6} fill="rgba(28,25,23,0.14)" />
                      {/* Trunk with bark texture lines */}
                      <rect x={-9} y={-50} width={18} height={52} rx={3} fill="#78583e" stroke="#44301f" strokeWidth={1.4} />
                      <line x1={-3} y1={-44} x2={-3} y2={-6} stroke="#5c4028" strokeWidth={1.3} />
                      <line x1={4} y1={-38} x2={4} y2={-10} stroke="#5c4028" strokeWidth={1.3} />
                      {/* Crisp layered pine boughs */}
                      <polygon points="0,-138 -32,-88 32,-88" fill="#15803d" stroke="#14532d" strokeWidth={1.4} />
                      <polygon points="0,-112 -40,-58 40,-58" fill="#16a34a" stroke="#14532d" strokeWidth={1.4} />
                      <polygon points="0,-84 -46,-32 46,-32" fill="#15803d" stroke="#14532d" strokeWidth={1.4} />
                      {/* Small apples/pinecones for sharp detail check */}
                      <circle cx={-12} cy={-74} r={3.2} fill="#dc2626" />
                      <circle cx={15} cy={-50} r={3.2} fill="#dc2626" />
                      <circle cx={-18} cy={-44} r={3.2} fill="#f59e0b" />

                      {/* Defocus noise grain speckles when Tree is out of focus */}
                      {!optics.treeSharp && (
                        <g opacity={Math.min(0.45, treeBlurStd * 0.08)}>
                          {[-26, -12, 8, 22, -18, 14, -4, 24].map((sx, idx) => (
                            <circle
                              key={idx}
                              cx={sx}
                              cy={-122 + idx * 13}
                              r={2.4 + (idx % 3)}
                              fill={idx % 2 === 0 ? '#dcfce7' : '#14532d'}
                            />
                          ))}
                        </g>
                      )}
                    </g>
                  ),
                )}
              </g>

              {/* Crisp HUD Badges (never inverted or blurred) */}
              <rect x={12} y={10} width={178} height={24} rx={7} fill={optics.personSharp ? '#dcfce7' : '#fff1f2'} stroke={optics.personSharp ? '#86efac' : '#fda4af'} />
              <text x={22} y={26} fill={optics.personSharp ? '#15803d' : '#be123c'} fontSize={10.5} fontWeight={800} fontFamily="JetBrains Mono">
                Person: {optics.personSharp ? 'SHARP ✓' : `BLUR + NOISE (2R=${(2 * optics.rPerson).toFixed(1)})`}
              </text>

              <rect x={330} y={10} width={178} height={24} rx={7} fill={optics.treeSharp ? '#dcfce7' : '#fff1f2'} stroke={optics.treeSharp ? '#86efac' : '#fda4af'} />
              <text x={340} y={26} fill={optics.treeSharp ? '#15803d' : '#be123c'} fontSize={10.5} fontWeight={800} fontFamily="JetBrains Mono">
                Tree: {optics.treeSharp ? 'SHARP ✓' : `BLUR + NOISE (2R=${(2 * optics.rTree).toFixed(1)})`}
              </text>
            </svg>

            {/* Live Optical Readout Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-2.5">
                <div className="text-[10px] font-bold text-[#15803d]">Width of Depth (DoF)</div>
                <div className="text-base font-mono font-extrabold text-[#15803d]">
                  {isFinite(optics.dofWidth) ? `${optics.dofWidth.toFixed(0)} mm` : '∞'}
                </div>
                <div className="text-[9.5px] text-stone-600">
                  [{optics.zNear.toFixed(0)}, {isFinite(optics.zFar) ? optics.zFar.toFixed(0) : '∞'}] mm
                </div>
              </div>
              <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-2.5">
                <div className="text-[10px] font-semibold text-stone-500">Chosen Focus Z</div>
                <div className="text-base font-mono font-bold text-[#b45309]">
                  {isFinite(optics.zFocus) ? `${optics.zFocus.toFixed(0)} mm` : '∞'}
                </div>
                <div className="text-[9.5px] text-stone-500">e_sensor = {optics.actualSensor.toFixed(0)} mm</div>
              </div>
              <div className="rounded-xl bg-[#eff6ff] border border-[#bfdbfe] p-2.5">
                <div className="text-[10px] font-semibold text-[#1d4ed8]">Person Blur (2R)</div>
                <div className="text-base font-mono font-bold text-[#1d4ed8]">{(2 * optics.rPerson).toFixed(2)} mm</div>
                <div className="text-[9.5px] text-stone-500">Range: {optics.straightRangePerson.toFixed(0)} mm</div>
              </div>
              <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-2.5">
                <div className="text-[10px] font-semibold text-[#15803d]">Tree Blur (2R)</div>
                <div className="text-base font-mono font-bold text-[#15803d]">{(2 * optics.rTree).toFixed(2)} mm</div>
                <div className="text-[9.5px] text-stone-500">f/{optics.fNumber.toFixed(1)} (L={optics.effectiveL.toFixed(0)}mm)</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Everything That Can Be Moved in Reality */}
        <div className="xl:col-span-5 space-y-4">
          <div className="rounded-2xl border border-[#e4dccb] paper-card p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-stone-900">Physical Camera &amp; Scene Controls</h3>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1d4ed8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pinholeMode}
                  onChange={(e) => {
                    setSweepingFocus(false);
                    setPinholeMode(e.target.checked);
                  }}
                  className="accent-blue-600 rounded"
                />
                Pinhole Mode (DoF = ∞)
              </label>
            </div>

            <SliderControl
              label={<>Person Distance <MathTex tex="\textcolor{#1d4ed8}{Z_{\text{person}}}" /></>}
              value={zPerson}
              min={f + 18}
              max={345}
              step={2}
              unit=" mm"
              accent="camera"
              onChange={setZPerson}
            />
            <SliderControl
              label={<>Tree Distance <MathTex tex="\textcolor{#15803d}{Z_{\text{tree}}}" /></>}
              value={zTree}
              min={f + 18}
              max={345}
              step={2}
              unit=" mm"
              accent="world"
              onChange={setZTree}
            />
            <SliderControl
              label={<>Focal Length <MathTex tex="\textcolor{#b45309}{f}" /> (Moves F &amp; F&apos;, changes zoom!)</>}
              value={f}
              min={25}
              max={85}
              step={1}
              unit=" mm"
              accent="intrinsics"
              onChange={(v) => {
                setF(v);
                if (zPerson < v + 18) setZPerson(v + 20);
                if (zTree < v + 18) setZTree(v + 25);
              }}
            />
            {!pinholeMode && (
              <>
                <SliderControl
                  label={<>Aperture Diameter <MathTex tex="L" /> (Changes Width of Depth &amp; Blur!)</>}
                  value={L}
                  min={4}
                  max={76}
                  step={2}
                  unit=" mm"
                  accent="violet"
                  onChange={setL}
                />
                <SliderControl
                  label={<>Focus Ring / Image Plane <MathTex tex="e_{\text{sensor}}" /></>}
                  value={eSensor}
                  min={35}
                  max={180}
                  step={1}
                  unit=" mm"
                  accent="translation"
                  onChange={(v) => {
                    setSweepingFocus(false);
                    setESensor(v);
                  }}
                />
              </>
            )}
            <SliderControl
              label="Sharpness CoC Threshold (max sharp 2R)"
              value={pixelPitchMm}
              min={0.4}
              max={4.0}
              step={0.1}
              decimals={1}
              unit=" mm"
              accent="rose"
              onChange={setPixelPitchMm}
            />
          </div>

          <div className="rounded-2xl border border-[#bfdbfe] bg-[#eff6ff] p-4 space-y-2 text-xs text-stone-700 leading-relaxed">
            <div className="font-bold text-[#1d4ed8]">Changing Focus vs. Focal Length vs. Aperture</div>
            <ul className="space-y-1.5 list-disc pl-4">
              <li>
                <strong>Focus Ring (<MathTex tex="e_{\text{sensor}}" />):</strong> Slides the image plane to pick whether
                the <strong>Person</strong> or the <strong>Tree</strong> sits inside the green Depth of Field band.
              </li>
              <li>
                <strong>Aperture (<MathTex tex="L" />):</strong> Closing the blades shrinks blur circles (<MathTex tex="R = \frac{L\delta}{2e}" />)
                and widens the <strong>Width of Depth (DoF)</strong> until BOTH Person &amp; Tree are sharp!
              </li>
              <li>
                <strong>Focal Length (<MathTex tex="f" />):</strong> Physically moves focal points <MathTex tex="F, F'" />,
                zooms the image, and narrows the Depth of Field.
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Step-by-Step Derivations (Preserved for Exam Study) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#e4dccb] paper-card p-4 space-y-2">
          <div className="text-xs font-bold text-[#c2410c] uppercase">1. Thin Lens Derivation (Slides 15–16)</div>
          <p className="text-xs text-stone-500">From the central triangles and focal triangles:</p>
          <MathTex
            tex="\frac{B}{A} = \frac{e}{Z} \quad\text{and}\quad \frac{B}{A} = \frac{e - f}{f} = \frac{e}{f} - 1"
            display
          />
          <MathTex
            tex="\Rightarrow \frac{e}{f} - 1 = \frac{e}{Z} \xrightarrow{\div e} \boxed{\frac{1}{f} = \frac{1}{Z} + \frac{1}{e}}"
            display
          />
          <div className="text-[11px] font-mono text-stone-500">
            Person check: 1/{f} = {(1 / f).toFixed(4)} = 1/{optics.safeZp.toFixed(0)} + 1/{optics.ePerson.toFixed(1)}
          </div>
        </div>

        <div className="rounded-2xl border border-[#e4dccb] paper-card p-4 space-y-2">
          <div className="text-xs font-bold text-[#b45309] uppercase">2. Blur Circle Proof (Slide 19)</div>
          <p className="text-xs text-stone-500">
            By similar triangles between the aperture cone (<MathTex tex="L, e" />) and defocus cone (<MathTex tex="2R, \delta" />):
          </p>
          <MathTex tex="\frac{2R}{\delta} = \frac{L}{e} \implies \boxed{R = \frac{L\delta}{2e}}" display />
          <div className="text-[11px] font-mono text-stone-500">
            Person: R = ({optics.effectiveL.toFixed(0)} × {optics.deltaPerson.toFixed(1)}) / (2 × {optics.ePerson.toFixed(1)}) = {optics.rPerson.toFixed(2)} mm
          </div>
        </div>

        <div className="rounded-2xl border border-[#e4dccb] paper-card p-4 space-y-2">
          <div className="text-xs font-bold text-[#1d4ed8] uppercase">3. Pinhole Approximation (Slides 20–23)</div>
          <p className="text-xs text-stone-500">
            When <MathTex tex="Z \gg f" />, <MathTex tex="1/Z \approx 0" /> so <MathTex tex="e \approx f" />:
          </p>
          <MathTex
            tex="\frac{1}{f} = \underbrace{\frac{1}{Z}}_{\approx 0} + \frac{1}{e} \implies e \approx f \implies \boxed{x = -f\frac{X}{Z}}"
            display
          />
          <div className="text-[11px] font-mono text-stone-500">
            Live pinhole projection (Person): x = -{f} × ({personHeight}/{optics.safeZp.toFixed(0)}) = {optics.xPinhole.toFixed(2)} mm
          </div>
        </div>
      </div>
    </div>
  );
}
