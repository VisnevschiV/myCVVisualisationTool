import { useMemo, useState } from 'react';
import {
  Sparkles,
  SlidersHorizontal,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import { WorkedExampleBox } from '../../components/NotebookPrimitives';

type NonLinearTab = 'median' | 'bilateral';
type PatchPreset = 'flat' | 'edge' | 'corner';

// Exact 3x3 input patch from Slide 41!
const SLIDE41_PATCH = [
  [10, 15, 20],
  [23, 90, 27],
  [33, 31, 30],
];

// Build Slide 43 1D signal: flat plateau + single impulse spike + sharp drop + ramp
function build1DSignal(gaussNoise: number, spikeHeight: number): number[] {
  const n = 36;
  const out: number[] = [];
  // Deterministic pseudo-Gaussian jitter so slider feels crisp and jitter-free
  for (let i = 0; i < n; i++) {
    let base = 60;
    if (i >= 18 && i < 24) base = 18; // sharp step down!
    else if (i >= 24) base = 18 + (i - 24) * 6.5; // clean linear ramp!
    if (i === 9) base += spikeHeight; // impulse spike!
    const jitter = gaussNoise * Math.sin(i * 12.9898 + 1.3) * Math.cos(i * 4.1414);
    out.push(Math.max(0, Math.min(100, base + jitter)));
  }
  return out;
}

function median1D(arr: number[], radius: number): number[] {
  return arr.map((_, i) => {
    const win: number[] = [];
    for (let k = -radius; k <= radius; k++) {
      const idx = Math.max(0, Math.min(arr.length - 1, i + k));
      win.push(arr[idx]);
    }
    win.sort((a, b) => a - b);
    return win[Math.floor(win.length / 2)];
  });
}

function mean1D(arr: number[], radius: number): number[] {
  return arr.map((_, i) => {
    let sum = 0;
    let cnt = 0;
    for (let k = -radius; k <= radius; k++) {
      const idx = Math.max(0, Math.min(arr.length - 1, i + k));
      sum += arr[idx];
      cnt++;
    }
    return sum / cnt;
  });
}

// 9x9 intensity patch generator for the Bilateral Filter visualizer (Slide 44-46)
function buildBilateralPatch(preset: PatchPreset): number[][] {
  const N = 9;
  const out: number[][] = [];
  for (let r = 0; r < N; r++) {
    const row: number[] = [];
    for (let c = 0; c < N; c++) {
      const tinyNoise = Math.sin(r * 7.1 + c * 11.3) * 0.04;
      let val = 0.78;
      if (preset === 'flat') {
        val = 0.72 + tinyNoise;
      } else if (preset === 'edge') {
        // Left half bright (center pixel (4,4) sits on the bright side right next to the cliff!)
        val = c <= 4 ? 0.85 + tinyNoise : 0.14 + tinyNoise;
      } else {
        // Corner/cliff rock texture like Slide 45 bottom patch
        val = r + c <= 9 ? 0.84 + tinyNoise : 0.16 + tinyNoise;
      }
      row.push(Math.max(0, Math.min(1, val)));
    }
    out.push(row);
  }
  return out;
}

export function NonlinearFilteringLab() {
  const [tab, setTab] = useState<NonLinearTab>('median');

  // --- Tab 1: Median Filter (Slides 40-43) ---
  const [centerSpike, setCenterSpike] = useState<number>(90);
  const [spike1D, setSpike1D] = useState<number>(38);
  const [gauss1D, setGauss1D] = useState<number>(0);
  const [winRadius, setWinRadius] = useState<number>(2); // 5-pixel window

  // --- Tab 2: Bilateral Filter (Slides 44-47) ---
  const [patchPreset, setPatchPreset] = useState<PatchPreset>('edge');
  const [sigmaS, setSigmaS] = useState<number>(2.5);
  const [sigmaR, setSigmaR] = useState<number>(0.15);

  // Slide 41 3x3 patch with editable center pixel
  const patch3x3 = useMemo(() => {
    return SLIDE41_PATCH.map((row, r) =>
      row.map((v, c) => (r === 1 && c === 1 ? centerSpike : v)),
    );
  }, [centerSpike]);

  const sortedPatch = useMemo(() => {
    const flat = patch3x3.flat().sort((a, b) => a - b);
    const med = flat[4];
    const mean = flat.reduce((a, b) => a + b, 0) / 9;
    return { flat, med, mean };
  }, [patch3x3]);

  // Slide 43 1D comparison
  const sig1D = useMemo(() => {
    const inp = build1DSignal(gauss1D, spike1D);
    const med = median1D(inp, winRadius);
    const avg = mean1D(inp, winRadius);
    return { inp, med, avg };
  }, [gauss1D, spike1D, winRadius]);

  // Bilateral 9x9 live decomposition (Slide 46!)
  const bilat = useMemo(() => {
    const patch = buildBilateralPatch(patchPreset);
    const centerVal = patch[4][4];
    const spatial: number[][] = [];
    const range: number[][] = [];
    const combinedRaw: number[][] = [];
    let Wp = 0;
    let weightedSum = 0;
    let gaussWp = 0;
    let gaussSum = 0;

    for (let r = 0; r < 9; r++) {
      const sRow: number[] = [];
      const rRow: number[] = [];
      const cRow: number[] = [];
      for (let c = 0; c < 9; c++) {
        const du = r - 4;
        const dv = c - 4;
        const gs = Math.exp(-(du * du + dv * dv) / (2 * sigmaS * sigmaS));
        const diff = patch[r][c] - centerVal;
        const gr = sigmaR >= 1.95 ? 1.0 : Math.exp(-(diff * diff) / (2 * sigmaR * sigmaR));
        const comb = gs * gr;
        sRow.push(gs);
        rRow.push(gr);
        cRow.push(comb);
        Wp += comb;
        weightedSum += comb * patch[r][c];
        gaussWp += gs;
        gaussSum += gs * patch[r][c];
      }
      spatial.push(sRow);
      range.push(rRow);
      combinedRaw.push(cRow);
    }

    // Normalize for display brightness (max = 1)
    const maxComb = Math.max(...combinedRaw.flat(), 1e-6);
    const combinedNorm = combinedRaw.map((row) => row.map((v) => v / maxComb));
    const bilatOut = weightedSum / Wp;
    const gaussOut = gaussSum / gaussWp;
    return { patch, centerVal, spatial, range, combinedNorm, Wp, bilatOut, gaussOut };
  }, [patchPreset, sigmaS, sigmaR]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f3e8ff] border border-[#d8b4fe] text-[#7e22ce] text-xs font-bold">
          <Sparkles className="w-3.5 h-3.5" />
          Week 4 · Slides 6–8, 39–47 • Non-Linear Filtering
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
          Median Filter (Spike Killer) &amp; Bilateral Filter (Edge-Preserving)
        </h2>
        <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
          Linear filters smear salt-and-pepper spikes and blur sharp edges because they use the same fixed weights everywhere.
          Explore how <strong>Median</strong> sorting deletes impulses cleanly, and how the <strong>Bilateral</strong> filter
          slices its kernel along intensity cliffs!
        </p>
      </div>

      {/* 2-Tab Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setTab('median')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'median'
              ? 'bg-[#fffefb] border-[#7e22ce] shadow-sm ring-2 ring-[#7e22ce]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <SlidersHorizontal className="w-4 h-4 text-[#7e22ce]" /> 1. Median Filter &amp; Noise Types
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Slide 41 exact 3×3 sort (90 → 27) &amp; Slide 43 Input vs. Median vs. Mean
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('bilateral')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'bilateral'
              ? 'bg-[#fffefb] border-[#c2410c] shadow-sm ring-2 ring-[#c2410c]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#c2410c]" /> 2. Bilateral Filter (G_σs × G_σr)
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Slides 44–47: watch the kernel adapt to edges as you tune σ_s and σ_r!
          </div>
        </button>
      </div>

      {/* =====================================================================
          TAB 1: MEDIAN FILTER (SLIDE 41 PATCH + SLIDE 43 1D PLOT)
         ===================================================================== */}
      {tab === 'median' && (
        <div className="space-y-6">
          {/* Noise Types Quick Strip (Slide 6) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-[#fff7ed] border border-[#fdba74] p-3.5 space-y-1">
              <div className="font-extrabold text-[#c2410c]">Salt &amp; Pepper / Impulse Noise</div>
              <p className="text-stone-700 leading-relaxed">
                Random black &amp; white dots (transmission errors, memory cell or ADC failures).
                <br />
                <strong className="text-[#15803d]">Best fix: Median filter!</strong>
              </p>
            </div>
            <div className="rounded-xl bg-[#eff6ff] border border-[#93c5fd] p-3.5 space-y-1">
              <div className="font-extrabold text-[#1d4ed8]">Gaussian Noise (I.I.D. Zero-Mean)</div>
              <p className="text-stone-700 leading-relaxed">
                Grainy intensity jitter <MathTex tex="\eta \sim \mathcal{N}(0, \sigma)" /> (low-light photon noise, thermal noise, quantization).
                <br />
                <strong className="text-[#15803d]">Best fix: Gaussian (or Bilateral to keep edges)!</strong>
              </p>
            </div>
            <div className="rounded-xl bg-[#faf5ff] border border-[#d8b4fe] p-3.5 space-y-1">
              <div className="font-extrabold text-[#7e22ce]">Median Trade-off (Slide 43)</div>
              <p className="text-stone-700 leading-relaxed">
                ✓ Erases spikes &amp; preserves strong edges.
                <br />
                ✗ Worse than Gaussian on Gaussian noise, and can eat fine textures/small details!
              </p>
            </div>
          </div>

          {/* Interactive Slide 41 3x3 Patch Sorter */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#7e22ce]">
                  Slide 41 · Exact 3×3 Median Step-by-Step
                </div>
                <h3 className="text-base font-extrabold text-stone-900">
                  Watch How an Extreme Outlier Spike Gets Completely Ignored
                </h3>
              </div>
              <div className="w-60">
                <SliderControl
                  label="Center Spike Value"
                  value={centerSpike}
                  min={0}
                  max={255}
                  step={1}
                  accent="translation"
                  onChange={setCenterSpike}
                  quickButtons={[
                    { label: '0 (Pepper)', value: 0 },
                    { label: '90 (Slide 41)', value: 90 },
                    { label: '255 (Salt)', value: 255 },
                  ]}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              {/* Input 3x3 */}
              <div className="lg:col-span-3 flex flex-col items-center gap-1.5">
                <div className="text-xs font-bold text-stone-700">Input Patch</div>
                <div className="grid grid-cols-3 gap-1 p-2 rounded-xl bg-[#fef3c7] border border-[#fcd34d]">
                  {patch3x3.map((row, r) =>
                    row.map((val, c) => {
                      const isCenter = r === 1 && c === 1;
                      return (
                        <div
                          key={`mp-${r}-${c}`}
                          className={`w-11 h-11 rounded-lg flex items-center justify-center font-mono text-xs font-extrabold ${
                            isCenter
                              ? 'bg-[#ffedd5] border-2 border-[#c2410c] text-[#c2410c]'
                              : 'bg-[#fffefb] border border-[#e5decb] text-stone-800'
                          }`}
                        >
                          {val}
                        </div>
                      );
                    }),
                  )}
                </div>
              </div>

              {/* Sorted Strip */}
              <div className="lg:col-span-6 space-y-2.5">
                <div className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
                  <ArrowRight className="w-3.5 h-3.5 text-[#7e22ce]" /> Sort all 9 values &amp; pick the middle (#5 of 9):
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {sortedPatch.flat.map((v, i) => {
                    const isMed = i === 4;
                    return (
                      <div
                        key={`sp-${i}`}
                        className={`px-2.5 py-1.5 rounded-lg font-mono text-xs font-extrabold border ${
                          isMed
                            ? 'bg-[#dcfce7] border-2 border-[#15803d] text-[#15803d] scale-110'
                            : 'bg-[#f8f4ea] border-[#dcd2bc] text-stone-700'
                        }`}
                      >
                        {v}
                      </div>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2.5 pt-1 text-xs">
                  <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-2.5">
                    <div className="text-[10.5px] font-bold text-[#15803d]">Median Output ✓</div>
                    <div className="text-lg font-extrabold font-mono text-[#15803d]">
                      {sortedPatch.med}
                    </div>
                    <div className="text-[10px] text-stone-600">
                      Drag center spike from 90 → 255: Median NEVER budges!
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#fff7ed] border border-[#fdba74] p-2.5">
                    <div className="text-[10.5px] font-bold text-[#c2410c]">Box Mean Output ✗</div>
                    <div className="text-lg font-extrabold font-mono text-[#c2410c]">
                      {sortedPatch.mean.toFixed(1)}
                    </div>
                    <div className="text-[10px] text-stone-600">
                      Gets dragged up by the spike (smears noise into neighbors)!
                    </div>
                  </div>
                </div>
              </div>

              {/* Output 3x3 */}
              <div className="lg:col-span-3 flex flex-col items-center gap-1.5">
                <div className="text-xs font-bold text-stone-700">Output Patch</div>
                <div className="grid grid-cols-3 gap-1 p-2 rounded-xl bg-[#eef8f0] border border-[#86efac]">
                  {patch3x3.map((row, r) =>
                    row.map((val, c) => {
                      const isCenter = r === 1 && c === 1;
                      return (
                        <div
                          key={`mo-${r}-${c}`}
                          className={`w-11 h-11 rounded-lg flex items-center justify-center font-mono text-xs font-extrabold ${
                            isCenter
                              ? 'bg-[#dcfce7] border-2 border-[#15803d] text-[#15803d]'
                              : 'bg-[#fffefb] border border-[#e5decb] text-stone-800'
                          }`}
                        >
                          {isCenter ? sortedPatch.med : val}
                        </div>
                      );
                    }),
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Slide 43 Interactive 1D Comparison: INPUT vs MEDIAN vs MEAN */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              Slide 43 · 1D Signal Comparison (Spike + Sharp Step Edge + Ramp)
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <SliderControl
                label="Impulse Spike Height"
                value={spike1D}
                min={0}
                max={40}
                step={2}
                accent="translation"
                onChange={setSpike1D}
              />
              <SliderControl
                label="Gaussian Noise σ"
                value={gauss1D}
                min={0}
                max={16}
                step={1}
                accent="camera"
                onChange={setGauss1D}
              />
              <SliderControl
                label={`Window Width (${2 * winRadius + 1} px)`}
                value={winRadius}
                min={1}
                max={3}
                step={1}
                accent="image"
                onChange={setWinRadius}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                { label: 'INPUT (Spike + Cliff + Ramp)', data: sig1D.inp, color: '#334155', note: 'Notice the sharp spike & cliff' },
                { label: 'MEDIAN Filter', data: sig1D.med, color: '#15803d', note: 'Spike GONE + cliff stays razor-sharp ✓' },
                { label: 'MEAN (Box) Filter', data: sig1D.avg, color: '#c2410c', note: 'Spike smeared + cliff rounded/blurred ✗' },
              ].map((panel) => (
                <div key={panel.label} className="rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-3 space-y-1.5">
                  <div className="text-xs font-extrabold" style={{ color: panel.color }}>
                    {panel.label}
                  </div>
                  <svg viewBox="0 0 260 120" className="w-full h-auto rounded border border-[#e5decb]" style={{ backgroundColor: '#fdfbf5' }}>
                    <rect x={0} y={0} width={260} height={120} fill="#fdfbf5" />
                    <line x1={12} y1={105} x2={248} y2={105} stroke="#e2e8f0" strokeWidth={1} />
                    {panel.data.map((val, i) => {
                      const x = 14 + (i / (panel.data.length - 1)) * 232;
                      const y = 104 - (val / 100) * 88;
                      return (
                        <circle
                          key={i}
                          cx={x}
                          cy={y}
                          r={2.8}
                          fill={panel.color}
                        />
                      );
                    })}
                  </svg>
                  <div className="text-[10.5px] text-stone-600">{panel.note}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: BILATERAL FILTER (SLIDES 44-47)
         ===================================================================== */}
      {tab === 'bilateral' && (
        <div className="space-y-6">
          <div className="paper-card rounded-2xl p-5 space-y-5">
            {/* Formula Banner (Slide 46) */}
            <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-4 space-y-2 overflow-x-auto">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
                Slide 46 · Bilateral Filter Equation (Spatial × Range)
              </div>
              <MathTex
                tex="I'[x,y] = \frac{1}{W_p[x,y]} \sum_{u=-k}^{k}\sum_{v=-k}^{k} I[x-u, y-v] \; \underbrace{\textcolor{#c2410c}{G_{\sigma_r}\!\left(I[x-u,y-v] - I[x,y]\right)}}_{\text{1D Range (brightness similarity)}} \; \underbrace{\textcolor{#15803d}{G_{\sigma_s}[u,v]}}_{\text{2D Spatial (distance)}}"
                display
              />
              <div className="text-xs text-stone-600 text-center">
                where <MathTex tex="W_p[x,y] = \sum_{u,v} G_{\sigma_r}(\Delta I)\,G_{\sigma_s}[u,v]" /> normalizes the weights so they always sum to 1!
              </div>
            </div>

            {/* Patch Selector + Sliders */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              <div className="lg:col-span-5 space-y-2">
                <div className="text-xs font-bold text-stone-700">Choose Patch Location (like Slide 45):</div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'flat', label: 'Flat Sky Patch' },
                      { id: 'edge', label: 'Sharp Cliff Edge ★' },
                      { id: 'corner', label: 'Diagonal Rock Edge' },
                    ] as { id: PatchPreset; label: string }[]
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPatchPreset(p.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        patchPreset === p.id
                          ? 'bg-[#ffedd5] border-[#c2410c] text-[#c2410c]'
                          : 'bg-[#f8f4ea] border-[#dcd2bc] text-stone-700 hover:bg-[#eee7d8]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <SliderControl
                  label={<span>Spatial <MathTex tex="\textcolor{#15803d}{\sigma_s}" /> (neighborhood size)</span>}
                  value={sigmaS}
                  min={0.8}
                  max={5.0}
                  step={0.1}
                  decimals={1}
                  unit=" px"
                  accent="world"
                  onChange={setSigmaS}
                />
                <SliderControl
                  label={<span>Range <MathTex tex="\textcolor{#c2410c}{\sigma_r}" /> (brightness tolerance)</span>}
                  value={sigmaR}
                  min={0.05}
                  max={2.0}
                  step={0.05}
                  decimals={2}
                  accent="translation"
                  onChange={setSigmaR}
                  quickButtons={[
                    { label: '0.10 (Sharp Edge)', value: 0.1 },
                    { label: '0.25', value: 0.25 },
                    { label: '∞ (Gaussian!)', value: 2.0 },
                  ]}
                />
              </div>
            </div>

            {/* 4-Panel Visual Multiplication: Patch | Spatial G_s | Range G_r | Adaptive Bilateral Kernel */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                {
                  title: '1. Image Patch I',
                  sub: `Center brightness = ${bilat.centerVal.toFixed(2)}`,
                  grid: bilat.patch,
                  border: 'border-stone-400',
                  tint: 'gray' as const,
                },
                {
                  title: '2. Spatial G_σs',
                  sub: 'Only depends on pixel distance',
                  grid: bilat.spatial,
                  border: 'border-[#86efac]',
                  tint: 'green' as const,
                },
                {
                  title: '3. Range G_σr',
                  sub: sigmaR >= 1.95 ? 'σ_r = ∞ → ALL 1s!' : 'Drops to 0 across the cliff!',
                  grid: bilat.range,
                  border: 'border-[#fdba74]',
                  tint: 'orange' as const,
                },
                {
                  title: '4. Adaptive Kernel',
                  sub: 'G_σs × G_σr (sliced at edge!)',
                  grid: bilat.combinedNorm,
                  border: 'border-[#7e22ce]',
                  tint: 'purple' as const,
                },
              ].map((panel) => (
                <div
                  key={panel.title}
                  className={`rounded-xl border-2 ${panel.border} bg-[#fdfbf5] p-3 flex flex-col items-center gap-2`}
                >
                  <div className="text-xs font-extrabold text-stone-900 text-center">{panel.title}</div>
                  <div className="grid grid-cols-9 gap-0.5 p-1 rounded-lg bg-[#1e293b]">
                    {panel.grid.map((row, r) =>
                      row.map((v, c) => {
                        const isCtr = r === 4 && c === 4;
                        let bg = `rgb(${Math.round(v * 255)}, ${Math.round(v * 255)}, ${Math.round(v * 255)})`;
                        if (panel.tint === 'green') {
                          bg = `rgb(${Math.round(15 + v * 20)}, ${Math.round(25 + v * 190)}, ${Math.round(25 + v * 85)})`;
                        } else if (panel.tint === 'orange') {
                          bg = `rgb(${Math.round(25 + v * 225)}, ${Math.round(20 + v * 120)}, ${Math.round(15 + v * 35)})`;
                        } else if (panel.tint === 'purple') {
                          bg = `rgb(${Math.round(25 + v * 180)}, ${Math.round(20 + v * 75)}, ${Math.round(35 + v * 215)})`;
                        }
                        return (
                          <div
                            key={`${r}-${c}`}
                            className={`w-4 h-4 sm:w-4.5 sm:h-4.5 rounded-[1px] ${
                              isCtr ? 'ring-1 ring-white z-10' : ''
                            }`}
                            style={{ backgroundColor: bg }}
                          />
                        );
                      }),
                    )}
                  </div>
                  <div className="text-[10.5px] text-stone-600 text-center">{panel.sub}</div>
                </div>
              ))}
            </div>

            {/* Live Center Pixel Output Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-3.5 flex items-center justify-between">
                <div>
                  <div className="font-extrabold text-[#15803d] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Bilateral Output at Center Pixel
                  </div>
                  <div className="text-stone-600 mt-0.5">
                    True bright side = {bilat.centerVal.toFixed(2)} · Normalization <MathTex tex={`W_p = ${bilat.Wp.toFixed(2)}`} />
                  </div>
                </div>
                <div className="text-xl font-extrabold font-mono text-[#15803d]">
                  {bilat.bilatOut.toFixed(2)}
                </div>
              </div>

              <div className="rounded-xl bg-[#fff7ed] border border-[#fdba74] p-3.5 flex items-center justify-between">
                <div>
                  <div className="font-extrabold text-[#c2410c] flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" /> Standard Gaussian Output (Same σ_s)
                  </div>
                  <div className="text-stone-600 mt-0.5">
                    Bleeds dark pixels across the edge → washes out the cliff!
                  </div>
                </div>
                <div className="text-xl font-extrabold font-mono text-[#c2410c]">
                  {bilat.gaussOut.toFixed(2)}
                </div>
              </div>
            </div>
          </div>

          <WorkedExampleBox
            title="Key Intuition (Slide 47): What Happens as σ_r → ∞?"
            knowns={
              <>
                Bilateral weights <MathTex tex="w = G_{\sigma_r}(I_q - I_p)\,G_{\sigma_s}(\|q - p\|)" />.
              </>
            }
            formula={
              <MathTex tex="\lim_{\sigma_r \to \infty} G_{\sigma_r}(\Delta I) = \lim_{\sigma_r \to \infty} \exp\!\left(-\frac{\Delta I^2}{2\sigma_r^2}\right) = 1" display />
            }
            substitution={
              <>
                When <MathTex tex="\sigma_r" /> is huge, brightness differences are completely ignored (<MathTex tex="G_{\sigma_r} \approx 1" /> everywhere), leaving only <MathTex tex="G_{\sigma_s}" />!
              </>
            }
            check={
              <>
                Click the <strong>∞ (Gaussian!)</strong> quick button above — Panel 3 turns solid bright and Bilateral output matches Gaussian output identically <MathTex tex="\checkmark" />!
              </>
            }
          />
        </div>
      )}
    </div>
  );
}
