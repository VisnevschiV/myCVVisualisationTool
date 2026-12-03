import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScanEye, Play, Pause, RotateCcw, SkipForward } from 'lucide-react';
import { MathTex } from '../components/MathTex';
import { SliderControl } from '../components/SliderControl';
import { ExpandableDerivation, NOTE_COLORS, WorkedExampleBox } from '../components/NotebookPrimitives';

// 4 explicit animated steps matching Goodnotes p. 3:
// 1: Subtract center: (du, dv) = (u - u0, v - v0)
// 2: Compute r^2 = du^2 + dv^2
// 3: Scale offset: s = 1 + k1*r^2 + k2*r^4 -> s*(du, dv)
// 4: Add center back: (u_d, v_d) = (u0 + s*du, v0 + s*dv)
type AnimStep = 1 | 2 | 3 | 4;

export function DistortionLab() {
  const W = 600;
  const H = 450;

  // Pixel-space convention matching Goodnotes p. 3!
  // k1_px is in units of 1e-6 px^-2 (so slider -4.0 means k1 = -4.0e-6 px^-2)
  // k2_px is in units of 1e-11 px^-4 (so slider +2.0 means k2 = +2.0e-11 px^-4)
  const [k1Micro, setK1Micro] = useState(-3.2);  // k1 = -3.2 × 10^-6 px^-2 (Barrel)
  const [k2E11, setK2E11] = useState(1.2);       // k2 = +1.2 × 10^-11 px^-4
  const [u0, setU0] = useState(300);
  const [v0, setV0] = useState(225);
  const [probe, setProbe] = useState<{ u: number; v: number }>({ u: 480, v: 105 });

  // Animation state
  const [animStep, setAnimStep] = useState<AnimStep>(4);
  const [playing, setPlaying] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const k1 = k1Micro * 1e-6;
  const k2 = k2E11 * 1e-11;

  const distortPixel = (u: number, v: number) => {
    const du = u - u0;
    const dv = v - v0;
    const r2 = du * du + dv * dv;
    const r = Math.sqrt(r2);
    const s = 1 + k1 * r2 + k2 * r2 * r2;
    const ud = u0 + s * du;
    const vd = v0 + s * dv;
    return { du, dv, r, r2, s, ud, vd };
  };

  const pCalc = useMemo(() => distortPixel(probe.u, probe.v), [probe, u0, v0, k1, k2]);

  // Step-by-step timer when Playing
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setAnimStep((prev) => (prev === 4 ? 1 : ((prev + 1) as AnimStep)));
    }, 1500);
    return () => window.clearInterval(id);
  }, [playing]);

  // Render Clean Light-Paper Notebook Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Warm paper background
    ctx.fillStyle = '#fdfbf5';
    ctx.fillRect(0, 0, W, H);

    // 1. Ideal undistorted dashed reference grid
    ctx.save();
    ctx.strokeStyle = '#d6cfc0';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    const step = 50;
    for (let x = 50; x <= W - 50; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 50); ctx.lineTo(x, H - 50); ctx.stroke();
    }
    for (let y = 50; y <= H - 50; y += step) {
      ctx.beginPath(); ctx.moveTo(50, y); ctx.lineTo(W - 50, y); ctx.stroke();
    }
    ctx.restore();

    // 2. Distorted Grid (soft purple lines matching image coordinates!)
    ctx.save();
    ctx.strokeStyle = 'rgba(126, 34, 206, 0.32)';
    ctx.lineWidth = 1.6;
    for (let x = 50; x <= W - 50; x += step) {
      ctx.beginPath();
      for (let y = 50; y <= H - 50; y += 5) {
        const pt = distortPixel(x, y);
        if (y === 50) ctx.moveTo(pt.ud, pt.vd);
        else ctx.lineTo(pt.ud, pt.vd);
      }
      ctx.stroke();
    }
    for (let y = 50; y <= H - 50; y += step) {
      ctx.beginPath();
      for (let x = 50; x <= W - 50; x += 5) {
        const pt = distortPixel(x, y);
        if (x === 50) ctx.moveTo(pt.ud, pt.vd);
        else ctx.lineTo(pt.ud, pt.vd);
      }
      ctx.stroke();
    }
    ctx.restore();

    // 3. Principal Point O = (u0, v0) in AMBER (Intrinsics K!)
    ctx.save();
    ctx.strokeStyle = 'rgba(180, 83, 9, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(u0, 15); ctx.lineTo(u0, H - 15);
    ctx.moveTo(15, v0); ctx.lineTo(W - 15, v0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Step 2+: Radius circle r around O
    if (animStep >= 2) {
      ctx.strokeStyle = animStep === 2 ? NOTE_COLORS.image : 'rgba(126, 34, 206, 0.35)';
      ctx.lineWidth = animStep === 2 ? 2.4 : 1.3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(u0, v0, pCalc.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Step 1+: Radial offset arrow (du, dv) from O to undistorted (u, v) in PURPLE
    ctx.strokeStyle = NOTE_COLORS.image;
    ctx.lineWidth = animStep === 1 ? 3.2 : 1.8;
    ctx.setLineDash(animStep >= 3 ? [4, 3] : []);
    ctx.beginPath();
    ctx.moveTo(u0, v0);
    ctx.lineTo(probe.u, probe.v);
    ctx.stroke();
    ctx.setLineDash([]);

    // Step 1: Show Δu and Δv legs
    if (animStep === 1) {
      ctx.strokeStyle = 'rgba(126, 34, 206, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(u0, v0); ctx.lineTo(probe.u, v0); ctx.lineTo(probe.u, probe.v);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = NOTE_COLORS.image;
      ctx.fillText(`Δu = ${pCalc.du.toFixed(0)}`, (u0 + probe.u) / 2 - 22, v0 + 16);
      ctx.fillText(`Δv = ${pCalc.dv.toFixed(0)}`, probe.u + 6, (v0 + probe.v) / 2);
    }

    // Step 3 & 4: Scaled radial arrow s*(du, dv) from O to distorted (ud, vd)!
    if (animStep >= 3) {
      ctx.strokeStyle = NOTE_COLORS.image;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(u0, v0);
      ctx.lineTo(pCalc.ud, pCalc.vd);
      ctx.stroke();

      // Arrowhead at (ud, vd)
      const ang = Math.atan2(pCalc.vd - v0, pCalc.ud - u0);
      ctx.fillStyle = NOTE_COLORS.image;
      ctx.beginPath();
      ctx.moveTo(pCalc.ud, pCalc.vd);
      ctx.lineTo(pCalc.ud - 10 * Math.cos(ang - 0.45), pCalc.vd - 10 * Math.sin(ang - 0.45));
      ctx.lineTo(pCalc.ud - 10 * Math.cos(ang + 0.45), pCalc.vd - 10 * Math.sin(ang + 0.45));
      ctx.closePath();
      ctx.fill();
    }

    // Amber diamond for Principal Point O(u0, v0)
    ctx.fillStyle = NOTE_COLORS.intrinsics;
    ctx.beginPath();
    ctx.moveTo(u0, v0 - 7.5);
    ctx.lineTo(u0 + 7.5, v0);
    ctx.lineTo(u0, v0 + 7.5);
    ctx.lineTo(u0 - 7.5, v0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = '700 11.5px "JetBrains Mono", monospace';
    ctx.fillStyle = NOTE_COLORS.intrinsics;
    ctx.fillText(`◆ O(${u0},${v0})`, u0 + 10, v0 - 8);

    // Undistorted point (u, v): hollow purple circle (shape pairing!)
    ctx.fillStyle = '#fffefb';
    ctx.strokeStyle = NOTE_COLORS.image;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(probe.u, probe.v, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = NOTE_COLORS.image;
    ctx.fillText(`○ (u,v)=(${probe.u},${probe.v})`, Math.min(W - 155, probe.u + 10), Math.max(20, probe.v - 8));

    // Distorted point (u_d, v_d): filled purple circle (Step 3 & 4)
    if (animStep >= 3) {
      ctx.fillStyle = NOTE_COLORS.image;
      ctx.beginPath();
      ctx.arc(pCalc.ud, pCalc.vd, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = NOTE_COLORS.image;
      ctx.fillText(
        `● (ud,vd)=(${pCalc.ud.toFixed(1)},${pCalc.vd.toFixed(1)})`,
        Math.min(W - 185, Math.max(10, pCalc.ud + 10)),
        Math.min(H - 12, pCalc.vd + 18),
      );
    }

    ctx.restore();
    ctx.restore();
  }, [probe, u0, v0, k1, k2, pCalc, animStep]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * W);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * H);
    setProbe({ u: Math.max(20, Math.min(W - 20, x)), v: Math.max(20, Math.min(H - 20, y)) });
  };

  const STEPS: { step: AnimStep; title: string; tex: string; subTex: string }[] = [
    {
      step: 1,
      title: '1. Subtract Center (get offset from O)',
      tex: '\\textcolor{#7e22ce}{\\Delta u} = \\textcolor{#7e22ce}{u} - \\textcolor{#b45309}{u_0}, \\quad \\textcolor{#7e22ce}{\\Delta v} = \\textcolor{#7e22ce}{v} - \\textcolor{#b45309}{v_0}',
      subTex: `\\textcolor{#7e22ce}{\\Delta u} = ${probe.u} - ${u0} = ${pCalc.du.toFixed(0)}\\,\\text{px}, \\quad \\textcolor{#7e22ce}{\\Delta v} = ${probe.v} - ${v0} = ${pCalc.dv.toFixed(0)}\\,\\text{px}`,
    },
    {
      step: 2,
      title: '2. Compute Squared Radius r²',
      tex: 'r^2 = (\\textcolor{#7e22ce}{\\Delta u})^2 + (\\textcolor{#7e22ce}{\\Delta v})^2',
      subTex: `r^2 = (${pCalc.du.toFixed(0)})^2 + (${pCalc.dv.toFixed(0)})^2 = ${pCalc.r2.toFixed(0)}\\,\\text{px}^2 \\quad (r = ${pCalc.r.toFixed(1)}\\,\\text{px})`,
    },
    {
      step: 3,
      title: '3. Compute Scale Factor s & Scale Offset',
      tex: 's = 1 + k_1 r^2 + k_2 r^4',
      subTex: `s = 1 + (${k1Micro.toFixed(1)}\\times 10^{-6})(${pCalc.r2.toFixed(0)}) + (${k2E11.toFixed(1)}\\times 10^{-11})(${pCalc.r2.toFixed(0)})^2 = \\mathbf{${pCalc.s.toFixed(4)}}`,
    },
    {
      step: 4,
      title: '4. Add Principal Point Back → Distorted Pixel',
      tex: '\\textcolor{#7e22ce}{u_d} = \\textcolor{#b45309}{u_0} + s\\cdot\\textcolor{#7e22ce}{\\Delta u}, \\quad \\textcolor{#7e22ce}{v_d} = \\textcolor{#b45309}{v_0} + s\\cdot\\textcolor{#7e22ce}{\\Delta v}',
      subTex: `\\textcolor{#7e22ce}{u_d} = \\textcolor{#b45309}{${u0}} + (${pCalc.s.toFixed(3)})(${pCalc.du.toFixed(0)}) = \\mathbf{${pCalc.ud.toFixed(1)}}, \\quad \\textcolor{#7e22ce}{v_d} = \\textcolor{#b45309}{${v0}} + (${pCalc.s.toFixed(3)})(${pCalc.dv.toFixed(0)}) = \\mathbf{${pCalc.vd.toFixed(1)}}`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-[#7e22ce]">
          <ScanEye className="w-4 h-4" />
          Goodnotes p. 3 &amp; Slides 69–73 • Pixel-Space Radial Distortion
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
          Radial Distortion: 4-Step Animated Flow (<MathTex tex="s = 1 + k_1 r^2 + k_2 r^4" />)
        </h2>
        <p className="text-sm text-stone-600 max-w-3xl leading-relaxed">
          Following your notes, this lab uses <strong>pixel-space offsets</strong>{' '}
          <MathTex tex="(\textcolor{#7e22ce}{u} - \textcolor{#b45309}{u_0},\; \textcolor{#7e22ce}{v} - \textcolor{#b45309}{v_0})" />{' '}
          with coefficients <MathTex tex="k_1\text{ (px}^{-2}\text{)}" /> and <MathTex tex="k_2\text{ (px}^{-4}\text{)}" />.
          Click anywhere on the grid to pick a pixel, then play or step through the 4 stages!
        </p>
      </div>

      {/* Presets + Animation Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { setK1Micro(-3.2); setK2E11(1.2); }}
            className="px-3 py-1.5 rounded-xl bg-[#f3e8ff] border border-[#c084fc] text-[#6b21a8] text-xs font-bold cursor-pointer"
          >
            Barrel (k₁ &lt; 0, Wide-Angle)
          </button>
          <button
            type="button"
            onClick={() => { setK1Micro(2.8); setK2E11(0.5); }}
            className="px-3 py-1.5 rounded-xl bg-[#fffefb] hover:bg-[#f5efe2] border border-[#dfd7c6] text-stone-700 text-xs font-semibold cursor-pointer"
          >
            Pincushion (k₁ &gt; 0, Telephoto)
          </button>
          <button
            type="button"
            onClick={() => { setK1Micro(0); setK2E11(0); }}
            className="px-3 py-1.5 rounded-xl bg-[#fffefb] hover:bg-[#f5efe2] border border-[#dfd7c6] text-stone-700 text-xs font-semibold cursor-pointer"
          >
            Reset Zero Distortion (k₁=k₂=0)
          </button>
          <button
            type="button"
            onClick={() => { setProbe({ u: u0, v: v0 }); setAnimStep(4); }}
            className="px-3 py-1.5 rounded-xl bg-[#fef3c7] hover:bg-[#fde68a] border border-[#f59e0b] text-[#92400e] text-xs font-bold cursor-pointer"
          >
            Point at Center (u₀, v₀) — Stays Fixed!
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="px-3.5 py-1.5 rounded-xl bg-[#7e22ce] hover:bg-[#6b21a8] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {playing ? 'Pause' : 'Animate 4 Steps'}
          </button>
          <button
            type="button"
            onClick={() => { setPlaying(false); setAnimStep((s) => (s === 4 ? 1 : ((s + 1) as AnimStep))); }}
            className="px-3 py-1.5 rounded-xl bg-[#fffefb] hover:bg-[#f5efe2] border border-[#dfd7c6] text-stone-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" /> Next Step
          </button>
          <button
            type="button"
            onClick={() => { setPlaying(false); setAnimStep(1); }}
            className="p-1.5 rounded-xl bg-[#fffefb] hover:bg-[#f5efe2] border border-[#dfd7c6] text-stone-600 cursor-pointer"
            title="Restart at Step 1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Interactive Pixel-Space Grid Canvas */}
        <div className="lg:col-span-7 paper-card rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#e5decb] bg-[#f8f4ea] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-stone-700">
              Click any point on the grid • ○ Undistorted → ● Distorted
            </span>
            <span className="font-mono font-bold text-[#7e22ce]">
              Step {animStep}/4 • s = {pCalc.s.toFixed(4)}
            </span>
          </div>
          <div className="p-3 bg-[#fdfbf5]">
            <canvas
              ref={canvasRef}
              onClick={handleCanvasClick}
              className="w-full h-auto rounded-xl border border-[#e5decb] cursor-crosshair block"
              style={{ aspectRatio: `${W} / ${H}` }}
            />
          </div>
        </div>

        {/* Right: Animated 4-Step Cards + Sliders */}
        <div className="lg:col-span-5 space-y-4">
          <div className="space-y-2">
            {STEPS.map((st) => {
              const active = animStep === st.step;
              return (
                <button
                  key={st.step}
                  type="button"
                  onClick={() => { setPlaying(false); setAnimStep(st.step); }}
                  className={`w-full text-left rounded-2xl border p-3.5 transition cursor-pointer space-y-1 ${
                    active
                      ? 'bg-[#f3e8ff]/70 border-[#7e22ce] ring-2 ring-[#7e22ce]/20'
                      : 'bg-[#fffefb] border-[#e4dccb] hover:bg-[#faf6ec]'
                  }`}
                >
                  <div className="text-xs font-bold text-stone-900">{st.title}</div>
                  <MathTex tex={st.tex} display />
                  <div className="text-[11px] pt-1 border-t border-[#e5decb]/80">
                    <MathTex tex={st.subTex} />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="paper-card rounded-2xl p-4 space-y-3">
            <SliderControl
              label={<><MathTex tex="k_1" /> (× 10⁻⁶ px⁻²)</>}
              value={k1Micro}
              min={-5.5}
              max={5.5}
              step={0.1}
              decimals={1}
              accent="image"
              onChange={setK1Micro}
            />
            <SliderControl
              label={<><MathTex tex="k_2" /> (× 10⁻¹¹ px⁻⁴)</>}
              value={k2E11}
              min={-5.0}
              max={5.0}
              step={0.2}
              decimals={1}
              accent="image"
              onChange={setK2E11}
            />
            <div className="grid grid-cols-2 gap-3 pt-1">
              <SliderControl label={<>◆ <MathTex tex="\textcolor{#b45309}{u_0}" /></>} value={u0} min={200} max={400} step={5} unit=" px" accent="intrinsics" onChange={setU0} />
              <SliderControl label={<>◆ <MathTex tex="\textcolor{#b45309}{v_0}" /></>} value={v0} min={150} max={300} step={5} unit=" px" accent="intrinsics" onChange={setV0} />
            </div>
          </div>
        </div>
      </div>

      <WorkedExampleBox
        title="Live Worked Example: Pixel-Space Radial Distortion"
        knowns={
          <>
            Principal point <MathTex tex="\textcolor{#b45309}{(u_0, v_0)=(${u0}, ${v0})}" />, undistorted pixel{' '}
            <MathTex tex="\textcolor{#7e22ce}{(u, v)=(${probe.u}, ${probe.v})}" />,{' '}
            <MathTex tex={`k_1 = ${k1Micro.toFixed(1)}\\times 10^{-6}\\,\\text{px}^{-2}`} />,{' '}
            <MathTex tex={`k_2 = ${k2E11.toFixed(1)}\\times 10^{-11}\\,\\text{px}^{-4}`} />.
          </>
        }
        formula={
          <MathTex
            tex="r^2 = (\textcolor{#7e22ce}{u}-\textcolor{#b45309}{u_0})^2 + (\textcolor{#7e22ce}{v}-\textcolor{#b45309}{v_0})^2, \quad s = 1 + k_1 r^2 + k_2 r^4"
            display
          />
        }
        substitution={
          <MathTex
            tex={`r^2 = ${pCalc.r2.toFixed(0)} \\implies s = ${pCalc.s.toFixed(4)} \\implies \\textcolor{#7e22ce}{(u_d, v_d)} = (${pCalc.ud.toFixed(
              1,
            )}, ${pCalc.vd.toFixed(1)})\\,\\text{px}`}
            display
          />
        }
        check={
          <>
            {pCalc.s < 1
              ? `Since s = ${pCalc.s.toFixed(3)} < 1, the point pulls INWARD toward O (Barrel distortion ✓).`
              : pCalc.s > 1
                ? `Since s = ${pCalc.s.toFixed(3)} > 1, the point pushes OUTWARD from O (Pincushion distortion ✓).`
                : 'Since s = 1.000, there is zero radial shift ✓.'}
          </>
        }
      />

      <ExpandableDerivation title="Convention Note: Pixel-Space (Goodnotes & Slide 71) vs Normalized Coordinates (OpenCV)">
        <p>
          Your Goodnotes (p. 3) and Lecture Slide 71 compute <MathTex tex="r^2 = (u-u_0)^2 + (v-v_0)^2" /> directly in{' '}
          <strong>pixels</strong>, so <MathTex tex="k_1" /> has units <MathTex tex="\text{px}^{-2}" /> (tiny numbers
          like <MathTex tex="-3\times 10^{-6}" />).
        </p>
        <p>
          In OpenCV&apos;s code, distortion is applied to <strong>normalized coordinates</strong>{' '}
          <MathTex tex="(\bar{u}, \bar{v}) = ((u-u_0)/f_x, (v-v_0)/f_y)" />, where <MathTex tex="\bar{r}^2" /> is
          unitless (order ~1) and <MathTex tex="k_1^{\text{norm}} = f^2 k_1^{\text{px}}" /> (order ~<MathTex tex="-0.3" />).
          The geometry is identical — only the units of <MathTex tex="k_1, k_2" /> change!
        </p>
      </ExpandableDerivation>
    </div>
  );
}
