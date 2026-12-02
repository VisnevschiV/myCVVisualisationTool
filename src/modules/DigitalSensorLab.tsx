import { useEffect, useRef, useState } from 'react';
import { Cpu, Film, Play, Pause } from 'lucide-react';
import { SliderControl } from '../components/SliderControl';

const BAYER_SIZE = 6;
function bayerColor(r: number, c: number): 'R' | 'G' | 'B' {
  if (r % 2 === 0 && c % 2 === 0) return 'R';
  if (r % 2 === 1 && c % 2 === 1) return 'B';
  return 'G';
}

export function DigitalSensorLab() {
  const [hoveredCell, setHoveredCell] = useState<[number, number]>([2, 2]);
  const [bladeSpeed, setBladeSpeed] = useState(4.5);
  const [readoutSkew, setReadoutSkew] = useState(1.1);
  const [playing, setPlaying] = useState(true);

  const rollingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const globalCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    let phase = 0;
    let lastTime = performance.now();

    const drawFanAtAngle = (ctx: CanvasRenderingContext2D, w: number, h: number, baseAngle: number, skewPerPixel: number) => {
      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.min(w, h) * 0.42;

      const img = ctx.createImageData(w, h);
      const data = img.data;

      for (let y = 0; y < h; y++) {
        // Rolling shutter exposes row y at time t(y) = t0 + (y/h)*readoutTime!
        const rowAngle = baseAngle + (y / h) * skewPerPixel;
        for (let x = 0; x < w; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const r = Math.hypot(dx, dy);
          let val = 16; // dark bg

          // Fan cage ring
          if (Math.abs(r - maxR * 1.06) < 2) {
            val = 75;
          } else if (r < maxR * 0.16) {
            val = 190; // hub
          } else if (r < maxR) {
            const theta = Math.atan2(dy, dx) - rowAngle;
            // 3 symmetric blades
            const norm = ((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
            const sector = norm % ((Math.PI * 2) / 3);
            if (sector < 0.44) {
              val = 215 - (r / maxR) * 45;
            }
          }

          const idx = (y * w + x) * 4;
          data[idx] = val * 0.85;
          data[idx + 1] = val * 0.94;
          data[idx + 2] = val;
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (playing) {
        phase += dt * bladeSpeed;
      }

      const rc = rollingCanvasRef.current;
      const gc = globalCanvasRef.current;
      if (rc) {
        const rctx = rc.getContext('2d');
        if (rctx) drawFanAtAngle(rctx, rc.width, rc.height, phase, readoutSkew * bladeSpeed * 0.35);
      }
      if (gc) {
        const gctx = gc.getContext('2d');
        if (gctx) drawFanAtAngle(gctx, gc.width, gc.height, phase, 0);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [bladeSpeed, readoutSkew, playing]);

  const [hr, hc] = hoveredCell;
  const centerColor = bayerColor(hr, hc);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-[#93c5fd] paper-card p-5 sm:p-6">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-cyan-500/15 border border-[#93c5fd] text-[#1d4ed8] text-xs font-semibold mb-2">
          <Cpu className="w-3.5 h-3.5" />
          Digital Camera Sensors &amp; Modern Applications (Slides 40–47, 74–75)
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
          Bayer Color Filter Array, Rolling vs Global Shutter &amp; LED Volumes
        </h2>
        <p className="text-sm text-stone-700 mt-1 max-w-3xl">
          Understand how CCD/CMOS photodiodes capture color via Bayer demosaicing, why rolling-shutter cameras warp
          fast-moving propellers (critical for VAMR drone vision!), and pixel coordinate conventions.
        </p>
      </div>

      {/* Main 2-Column Interactive Demos */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Rolling vs Global Shutter Live Simulator (Slides 44-45) */}
        <div className="rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-stone-900">Rolling vs Global Shutter Simulator (Slides 44–45)</h3>
              <p className="text-xs text-stone-500">
                Watch how sequential row-by-row readout bends spinning fan blades!
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="px-3 py-1.5 rounded-lg bg-[#f2ece0] hover:bg-[#e5dcc9] text-xs font-semibold text-stone-800 flex items-center gap-1.5 cursor-pointer"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playing ? 'Pause' : 'Play'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#f8f4ea] border border-[#fda4af] p-2.5 text-center space-y-2">
              <div className="text-xs font-bold text-[#be123c]">Rolling Shutter (Row-by-Row)</div>
              <canvas
                ref={rollingCanvasRef}
                width={180}
                height={180}
                className="w-full max-w-[200px] mx-auto rounded-lg border border-[#e4dccb]"
              />
              <div className="text-[11px] text-stone-500">Cheap, but skews fast motion / drone vibrations!</div>
            </div>
            <div className="rounded-xl bg-[#f8f4ea] border border-[#86efac] p-2.5 text-center space-y-2">
              <div className="text-xs font-bold text-[#15803d]">Global Shutter (All Pixels At Once)</div>
              <canvas
                ref={globalCanvasRef}
                width={180}
                height={180}
                className="w-full max-w-[200px] mx-auto rounded-lg border border-[#e4dccb]"
              />
              <div className="text-[11px] text-stone-500">No geometric distortion — preferred for VAMR &amp; SLAM!</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <SliderControl label="Propeller Angular Speed" value={bladeSpeed} min={0.5} max={10} step={0.5} decimals={1} unit=" rad/s" accent="sky" onChange={setBladeSpeed} />
            <SliderControl label="Rolling Readout Delay" value={readoutSkew} min={0.1} max={2.5} step={0.1} decimals={1} accent="rose" onChange={setReadoutSkew} />
          </div>
        </div>

        {/* Bayer Pattern Interactive Grid (Slide 42) */}
        <div className="rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-stone-900">Bayer Pattern &amp; Demosaicing (Slide 42)</h3>
            <p className="text-xs text-stone-500">
              Hover any pixel to inspect its 3×3 neighborhood used to interpolate the 2 missing color channels.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="grid grid-cols-6 gap-1.5 max-w-[240px] mx-auto">
              {Array.from({ length: BAYER_SIZE }).map((_, r) =>
                Array.from({ length: BAYER_SIZE }).map((__, c) => {
                  const col = bayerColor(r, c);
                  const isCenter = r === hr && c === hc;
                  const isNeighbor = !isCenter && Math.abs(r - hr) <= 1 && Math.abs(c - hc) <= 1;
                  const bg =
                    col === 'R'
                      ? 'bg-red-500/75 border-red-400'
                      : col === 'G'
                        ? 'bg-emerald-500/75 border-emerald-400'
                        : 'bg-blue-500/75 border-blue-400';

                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onMouseEnter={() => setHoveredCell([r, c])}
                      onClick={() => setHoveredCell([r, c])}
                      className={`w-9 h-9 rounded-md border font-mono text-xs font-bold text-stone-900 transition cursor-pointer ${bg} ${
                        isCenter
                          ? 'ring-2 ring-white scale-110 z-10'
                          : isNeighbor
                            ? 'ring-2 ring-amber-300/80 opacity-100'
                            : 'opacity-45 hover:opacity-80'
                      }`}
                    >
                      {col}
                    </button>
                  );
                }),
              )}
            </div>

            <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-3.5 space-y-2 text-xs">
              <div className="font-bold text-[#1d4ed8]">
                Selected Pixel [{hr}, {hc}] — Measures{' '}
                <span className="text-stone-900">{centerColor === 'R' ? 'Red' : centerColor === 'G' ? 'Green' : 'Blue'}</span>
              </div>
              <p className="text-stone-700 leading-relaxed">
                Each photodiode only counts photons passing through <strong>one</strong> color filter. The missing two
                channels are estimated by averaging its highlighted amber neighbors (<strong>demosaicing</strong>).
              </p>
              <div className="rounded-lg bg-[#eef8f0] border border-[#86efac] p-2.5 text-[#15803d]">
                <strong>Why 2× as many Green filters (50% G, 25% R, 25% B)?</strong> Because luminance is mostly
                determined by green wavelengths, and the human visual system is far more sensitive to spatial
                differences in <em>luminance</em> than <em>chrominance</em>!
              </div>
            </div>
          </div>

          {/* Pixel Indexing + Virtual Production */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#e4dccb] text-xs">
            <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-3 space-y-1">
              <div className="font-bold text-[#b45309]">Pixel Indexing Trap (Slide 41)</div>
              <div className="text-stone-700">
                • <strong>Python / MATLAB:</strong> <code className="text-[#1d4ed8]">im[row, col]</code> (height × width)
              </div>
              <div className="text-stone-700">
                • <strong>OpenCV C++ / Math (u, v):</strong> <code className="text-[#be123c]">(col, row)</code> = (x, y)
              </div>
              <div className="text-stone-500">8-bit pixel intensity ∈ [0, 255].</div>
            </div>
            <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-3 space-y-1">
              <div className="font-bold text-[#7e22ce] flex items-center gap-1.5">
                <Film className="w-3.5 h-3.5" /> LED Volumes (Slides 74–75)
              </div>
              <p className="text-stone-700 leading-relaxed">
                <em>The Mandalorian</em> tracks the physical camera pose <MathTexInline /> in real time (mocap/V-SLAM)
                and re-renders Unreal Engine backgrounds using the exact perspective projection so parallax matches the
                moving camera!
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MathTexInline() {
  return <span className="font-mono text-[#1d4ed8]">[R | T]</span>;
}
