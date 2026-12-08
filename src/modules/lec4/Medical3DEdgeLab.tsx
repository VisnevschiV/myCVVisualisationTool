import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Stethoscope,
  Layers,
  Zap,
  CheckCircle2,
  AlertTriangle,
  Sliders,
  Box,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import { WorkedExampleBox } from '../../components/NotebookPrimitives';

type MedTab = 'part_a' | 'part_b' | 'part_c';

// Compact 3D CT/MRI phantom volume (64 x 64 x 24) so all real 3D filters run instantaneously in-browser!
const NX = 64;
const NY = 64;
const NZ = 24;

function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}

function idx3(x: number, y: number, z: number) {
  return (z * NY + y) * NX + x;
}

/**
 * Generates a realistic 3D anatomical CT/MRI phantom:
 * - Dark air background (~18)
 * - Outer bright skull/bone ellipsoid shell (~225)
 * - Soft-tissue brain/organ interior (~122)
 * - Dark inner ventricle cavity (~42)
 * - Fine 1.5-px bright blood vessel running through the organ (~215) — tests fine detail preservation!
 */
function buildMedicalVolume(noiseSigma: number): Float32Array {
  const vol = new Float32Array(NX * NY * NZ);
  const cx = NX / 2;
  const cy = NY / 2;
  const cz = NZ / 2;

  for (let z = 0; z < NZ; z++) {
    const dz = (z - cz) / 9.8;
    for (let y = 0; y < NY; y++) {
      const dy = (y - cy) / 23.5;
      for (let x = 0; x < NX; x++) {
        const dx = (x - cx) / 21.0;
        const rEllip = dx * dx + dy * dy + dz * dz;

        let val = 18; // air
        if (rEllip <= 1.0 && rEllip >= 0.78) {
          val = 225; // bright skull/outer cortex wall
        } else if (rEllip < 0.78) {
          val = 122; // soft tissue

          // Dark inner organ cavity (shifted ellipsoid)
          const vx = (x - (cx - 6)) / 7.2;
          const vy = (y - (cy - 3)) / 8.8;
          const vz = (z - cz) / 6.2;
          if (vx * vx + vy * vy + vz * vz <= 1.0) {
            val = 42;
          }

          // Smaller bright tumor/nodule on lower-right
          const tx = (x - (cx + 8)) / 4.8;
          const ty = (y - (cy + 7)) / 4.8;
          const tz = (z - (cz + 1)) / 4.2;
          if (tx * tx + ty * ty + tz * tz <= 1.0) {
            val = 188;
          }

          // Fine thin curved blood vessel (1.3-voxel radius!) to show Median vs Bilateral!
          const vesselX = cx + 6 + 3.2 * Math.sin((y - 12) * 0.16);
          const vesselZ = cz + 2.2 * Math.cos((y - 12) * 0.14);
          if (
            y >= 15 &&
            y <= 47 &&
            Math.hypot(x - vesselX, z - vesselZ) <= 1.25
          ) {
            val = 228;
          }
        }

        // Deterministic Gaussian noise
        if (noiseSigma > 0) {
          const h1 = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
          const u1 = Math.max(1e-4, h1 - Math.floor(h1));
          const h2 = Math.sin(x * 93.9898 + y * 67.345 + z * 19.193) * 24634.6345;
          const u2 = h2 - Math.floor(h2);
          const g = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
          val += g * noiseSigma;
        }

        vol[idx3(x, y, z)] = clamp(val, 0, 255);
      }
    }
  }
  return vol;
}

// Compute 3D Gaussian, 3D Median, and 3D Bilateral on a single target slice z (using true 3D neighbors z-r..z+r!)
function filterSlice3D(
  vol: Float32Array,
  z: number,
  mode: 'gaussian' | 'median' | 'bilateral',
  sigmaS: number,
  sigmaR: number,
): Float32Array {
  const out = new Float32Array(NX * NY);
  const r = mode === 'median' ? 1 : 2; // 3x3x3 for median (27 voxels), 5x5x3 for Gaussian/Bilateral
  const rz = 1;
  const inv2ss2 = 1 / (2 * sigmaS * sigmaS);
  const inv2sr2 = 1 / (2 * sigmaR * sigmaR);
  const win: number[] = [];

  for (let y = 0; y < NY; y++) {
    for (let x = 0; x < NX; x++) {
      if (mode === 'median') {
        win.length = 0;
        for (let dz = -rz; dz <= rz; dz++) {
          const zz = clamp(z + dz, 0, NZ - 1);
          for (let dy = -r; dy <= r; dy++) {
            const yy = clamp(y + dy, 0, NY - 1);
            for (let dx = -r; dx <= r; dx++) {
              win.push(vol[idx3(clamp(x + dx, 0, NX - 1), yy, zz)]);
            }
          }
        }
        win.sort((a, b) => a - b);
        out[y * NX + x] = win[Math.floor(win.length / 2)];
      } else {
        const ctr = vol[idx3(x, y, z)];
        let wp = 0;
        let acc = 0;
        for (let dz = -rz; dz <= rz; dz++) {
          const zz = clamp(z + dz, 0, NZ - 1);
          for (let dy = -r; dy <= r; dy++) {
            const yy = clamp(y + dy, 0, NY - 1);
            for (let dx = -r; dx <= r; dx++) {
              const xx = clamp(x + dx, 0, NX - 1);
              const v = vol[idx3(xx, yy, zz)];
              const gs = Math.exp(-(dx * dx + dy * dy + dz * dz) * inv2ss2);
              const gr =
                mode === 'bilateral'
                  ? Math.exp(-((v - ctr) * (v - ctr)) * inv2sr2)
                  : 1.0;
              const w = gs * gr;
              wp += w;
              acc += w * v;
            }
          }
        }
        out[y * NX + x] = acc / (wp || 1);
      }
    }
  }
  return out;
}

// True 3D Bilateral + 3D Gradient (Ix, Iy, Iz) + 3D NMS + Hysteresis on full 3D volume (fast for 64x64x24!)
function run3DPipeline(
  vol: Float32Array,
  sigmaS: number,
  sigmaR: number,
  tLow: number,
  tHigh: number,
) {
  const N = NX * NY * NZ;
  const denoised = new Float32Array(N);
  const inv2ss2 = 1 / (2 * sigmaS * sigmaS);
  const inv2sr2 = 1 / (2 * sigmaR * sigmaR);

  // 3x3x3 3D Bilateral smoothing across entire volume
  for (let z = 0; z < NZ; z++) {
    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const ctr = vol[idx3(x, y, z)];
        let wp = 0;
        let acc = 0;
        for (let dz = -1; dz <= 1; dz++) {
          const zz = clamp(z + dz, 0, NZ - 1);
          for (let dy = -1; dy <= 1; dy++) {
            const yy = clamp(y + dy, 0, NY - 1);
            for (let dx = -1; dx <= 1; dx++) {
              const xx = clamp(x + dx, 0, NX - 1);
              const v = vol[idx3(xx, yy, zz)];
              const gs = Math.exp(-(dx * dx + dy * dy + dz * dz) * inv2ss2);
              const gr = Math.exp(-((v - ctr) * (v - ctr)) * inv2sr2);
              const w = gs * gr;
              wp += w;
              acc += w * v;
            }
          }
        }
        denoised[idx3(x, y, z)] = acc / (wp || 1);
      }
    }
  }

  // 3D Central-Difference Gradients (Ix, Iy, Iz) & 3D Magnitude
  const gx = new Float32Array(N);
  const gy = new Float32Array(N);
  const gz = new Float32Array(N);
  const mag = new Float32Array(N);
  let maxMag = 1;

  for (let z = 1; z < NZ - 1; z++) {
    for (let y = 1; y < NY - 1; y++) {
      for (let x = 1; x < NX - 1; x++) {
        const i = idx3(x, y, z);
        const ix = (denoised[idx3(x + 1, y, z)] - denoised[idx3(x - 1, y, z)]) * 0.5;
        const iy = (denoised[idx3(x, y + 1, z)] - denoised[idx3(x, y - 1, z)]) * 0.5;
        const iz = (denoised[idx3(x, y, z + 1)] - denoised[idx3(x, y, z - 1)]) * 0.5;
        const m = Math.hypot(ix, iy, iz);
        gx[i] = ix;
        gy[i] = iy;
        gz[i] = iz;
        mag[i] = m;
        if (m > maxMag) maxMag = m;
      }
    }
  }

  const magNorm = new Float32Array(N);
  for (let i = 0; i < N; i++) magNorm[i] = (mag[i] / maxMag) * 255;

  // 3D Non-Maxima Suppression along the 3D gradient unit vector n = (Ix, Iy, Iz)/||∇I||
  const nms = new Float32Array(N);
  for (let z = 1; z < NZ - 1; z++) {
    for (let y = 1; y < NY - 1; y++) {
      for (let x = 1; x < NX - 1; x++) {
        const i = idx3(x, y, z);
        const m = magNorm[i];
        if (m < tLow) continue;
        const len = mag[i] || 1;
        const ox = Math.round(gx[i] / len);
        const oy = Math.round(gy[i] / len);
        const oz = Math.round(gz[i] / len);
        const m1 = magNorm[idx3(clamp(x + ox, 0, NX - 1), clamp(y + oy, 0, NY - 1), clamp(z + oz, 0, NZ - 1))];
        const m2 = magNorm[idx3(clamp(x - ox, 0, NX - 1), clamp(y - oy, 0, NY - 1), clamp(z - oz, 0, NZ - 1))];
        if (m >= m1 && m >= m2) {
          nms[i] = m;
        }
      }
    }
  }

  // 3D Hysteresis Double Thresholding (26-neighbor BFS from strong >= tHigh into weak >= tLow)
  const edges = new Float32Array(N); // 255 = strong, 170 = weak-connected
  const queue: number[] = [];
  for (let i = 0; i < N; i++) {
    if (nms[i] >= tHigh) {
      edges[i] = 255;
      queue.push(i);
    }
  }
  while (queue.length > 0) {
    const cur = queue.pop()!;
    const z = Math.floor(cur / (NX * NY));
    const rem = cur - z * NX * NY;
    const y = Math.floor(rem / NX);
    const x = rem - y * NX;
    for (let dz = -1; dz <= 1; dz++) {
      const zz = z + dz;
      if (zz < 1 || zz >= NZ - 1) continue;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 1 || yy >= NY - 1) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 1 || xx >= NX - 1) continue;
          const ni = idx3(xx, yy, zz);
          if (edges[ni] === 0 && nms[ni] >= tLow) {
            edges[ni] = 175;
            queue.push(ni);
          }
        }
      }
    }
  }

  return { denoised, magNorm, edges };
}

function SliceCanvas({
  data,
  width,
  height,
  title,
  badge,
  badgeColor,
  highlightLineY,
  colorMode = 'gray',
}: {
  data: Float32Array;
  width: number;
  height: number;
  title: string;
  badge?: string;
  badgeColor?: string;
  highlightLineY?: number;
  colorMode?: 'gray' | 'hysteresis';
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const cvs = ref.current;
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(width, height);
    for (let i = 0; i < data.length; i++) {
      const v = clamp(Math.round(data[i]), 0, 255);
      if (colorMode === 'hysteresis') {
        if (v >= 250) {
          // Strong edge = crisp emerald green
          img.data[i * 4] = 34;
          img.data[i * 4 + 1] = 211;
          img.data[i * 4 + 2] = 102;
        } else if (v >= 100) {
          // Weak connected edge = warm amber
          img.data[i * 4] = 251;
          img.data[i * 4 + 1] = 191;
          img.data[i * 4 + 2] = 36;
        } else {
          img.data[i * 4] = 15;
          img.data[i * 4 + 1] = 23;
          img.data[i * 4 + 2] = 42;
        }
      } else {
        img.data[i * 4] = v;
        img.data[i * 4 + 1] = v;
        img.data[i * 4 + 2] = v;
      }
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    if (highlightLineY !== undefined) {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.78)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, highlightLineY + 0.5);
      ctx.lineTo(width, highlightLineY + 0.5);
      ctx.stroke();
    }
  }, [data, width, height, highlightLineY, colorMode]);

  return (
    <div className="rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-2.5 space-y-1.5">
      <div className="flex items-center justify-between gap-1 text-[11px] font-extrabold text-stone-900">
        <span className="truncate">{title}</span>
        {badge && (
          <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold shrink-0 ${badgeColor ?? 'bg-stone-100 text-stone-700'}`}>
            {badge}
          </span>
        )}
      </div>
      <canvas
        ref={ref}
        width={width}
        height={height}
        className="w-full h-auto rounded-lg border border-stone-300"
        style={{ imageRendering: 'pixelated' }}
      />
    </div>
  );
}

function extractAxialSlice(vol: Float32Array, z: number): Float32Array {
  const sl = new Float32Array(NX * NY);
  const offset = z * NX * NY;
  for (let i = 0; i < NX * NY; i++) sl[i] = vol[offset + i];
  return sl;
}

function extractCoronalSlice(vol: Float32Array, y: number): Float32Array {
  // X horizontally (NX), Z vertically (NZ)
  const sl = new Float32Array(NX * NZ);
  for (let z = 0; z < NZ; z++) {
    for (let x = 0; x < NX; x++) {
      sl[z * NX + x] = vol[idx3(x, y, z)];
    }
  }
  return sl;
}

export function Medical3DEdgeLab() {
  const [tab, setTab] = useState<MedTab>('part_a');

  // Shared 3D volume state
  const [noiseSigma, setNoiseSigma] = useState<number>(20);
  const [sliceZ, setSliceZ] = useState<number>(12);
  const [sigmaS, setSigmaS] = useState<number>(1.4);
  const [sigmaR, setSigmaR] = useState<number>(36);

  // Part (b) state
  const [tLow, setTLow] = useState<number>(36);
  const [tHigh, setTHigh] = useState<number>(82);
  const [anisotropicDemo, setAnisotropicDemo] = useState<boolean>(true);

  // Part (c) performance calculator state
  const [volSide, setVolSide] = useState<number>(512);
  const [kernW, setKernW] = useState<number>(11);
  const [roiFraction, setRoiFraction] = useState<number>(0.25);

  const volume = useMemo(() => buildMedicalVolume(noiseSigma), [noiseSigma]);

  // Part (a) 4-way comparison on current sliceZ
  const partASlices = useMemo(() => {
    const raw = extractAxialSlice(volume, sliceZ);
    const gauss = filterSlice3D(volume, sliceZ, 'gaussian', sigmaS, sigmaR);
    const med = filterSlice3D(volume, sliceZ, 'median', sigmaS, sigmaR);
    const bilat = filterSlice3D(volume, sliceZ, 'bilateral', sigmaS, sigmaR);
    return { raw, gauss, med, bilat };
  }, [volume, sliceZ, sigmaS, sigmaR]);

  // Part (b) full 3D pipeline (runs in ~15ms on 64x64x24!)
  const pipe3D = useMemo(() => {
    return run3DPipeline(volume, sigmaS, sigmaR, tLow, Math.max(tLow + 8, tHigh));
  }, [volume, sigmaS, sigmaR, tLow, tHigh]);

  // Part (c) FLOP / Multiply-Add calculation for large 3D volumes
  const perfStats = useMemo(() => {
    const voxels = volSide * volSide * volSide;
    const naiveOps = voxels * (kernW * kernW * kernW);
    const sepOps = voxels * (3 * kernW);
    const sepRoiOps = sepOps * roiFraction;
    const sepSpeedup = (kernW * kernW * kernW) / (3 * kernW);
    const totalSpeedup = naiveOps / Math.max(1, sepRoiOps);
    return { voxels, naiveOps, sepOps, sepRoiOps, sepSpeedup, totalSpeedup };
  }, [volSide, kernW, roiFraction]);

  const fmtOps = (n: number) => {
    if (n >= 1e12) return `${(n / 1e12).toFixed(2)} T ops`;
    if (n >= 1e9) return `${(n / 1e9).toFixed(1)} B ops`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(1)} M ops`;
    return `${n.toFixed(0)} ops`;
  };

  // Scanline y = 26 cuts straight across the bright skull wall, dark ventricle, AND fine bright blood vessel!
  const vesselLineY = 26;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#dcfce7] border border-[#86efac] text-[#15803d] text-xs font-bold">
          <Stethoscope className="w-3.5 h-3.5" />
          Week 4 · Real-World Usage Exercise • 3D Medical Imaging (CT / MRI)
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
          3D Edge Detection for Anatomical Structures (Parts a, b, c)
        </h2>
        <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
          See how every Week 4 concept scales to real <strong>3D CT &amp; MRI volumes</strong>: why{' '}
          <strong>3D Bilateral</strong> beats Gaussian &amp; Median near fine vessels, how the{' '}
          <strong>4-stage 3D pipeline</strong> detects surfaces across slices (<MathTex tex="I_x, I_y, I_z" />), and how{' '}
          <strong>3D separability (<MathTex tex="w^3 \to 3w" />) + ROI + GPU</strong> make massive scans fast!
        </p>
      </div>

      {/* 3-Tab Switcher for (a), (b), (c) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setTab('part_a')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'part_a'
              ? 'bg-[#fffefb] border-[#15803d] shadow-sm ring-2 ring-[#15803d]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Sliders className="w-4 h-4 text-[#15803d]" /> (a) Which 3D Filter?
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            3D Bilateral ★ vs. Gaussian &amp; Median on fine vessels + organ walls
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('part_b')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'part_b'
              ? 'bg-[#fffefb] border-[#1d4ed8] shadow-sm ring-2 ring-[#1d4ed8]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#1d4ed8]" /> (b) 3D Edge Pipeline
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Preprocess → Denoise → 3D ∇I (XY &amp; XZ!) → 3D NMS + Hysteresis
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('part_c')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'part_c'
              ? 'bg-[#fffefb] border-[#c2410c] shadow-sm ring-2 ring-[#c2410c]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-[#c2410c]" /> (c) Large-Volume Speedup
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            w³ → 3w separability, ROI cropping, pyramids &amp; GPU parallelism
          </div>
        </button>
      </div>

      {/* =====================================================================
          PART (a): 3D FILTER CHOICE SHOWDOWN (BILATERAL vs GAUSSIAN vs MEDIAN)
         ===================================================================== */}
      {tab === 'part_a' && (
        <div className="space-y-6">
          {/* Direct Answer Card */}
          <div className="rounded-2xl border border-[#86efac] bg-[#f4fbf6] p-5 space-y-2.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803d]">
              Part (a) Answer · Recommended Filter: 3D Bilateral Filter (or Anisotropic Diffusion)
            </div>
            <p className="text-sm font-bold text-stone-900 leading-snug">
              Use a <strong>3D Bilateral Filter</strong> — it smooths sensor/reconstruction noise inside homogeneous tissue
              while stopping right at sharp organ boundaries and preserving thin bright vessels!
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1 text-xs">
              <div className="rounded-xl bg-[#fffefb] border border-[#fdba74] p-3">
                <div className="font-extrabold text-[#c2410c]">✗ 3D Gaussian Filter</div>
                <p className="text-stone-600 mt-0.5">
                  Applies the same weights everywhere → blurs across the bright bone/tissue cliff and smears thin vessels.
                </p>
              </div>
              <div className="rounded-xl bg-[#fffefb] border border-[#d8b4fe] p-3">
                <div className="font-extrabold text-[#7e22ce]">⚠ 3D Median Filter</div>
                <p className="text-stone-600 mt-0.5">
                  Keeps large organ walls sharp, <strong>but</strong> erases fine 1–2 voxel structures like tiny blood vessels (Slide 43 weakness!) and smooths Gaussian noise worse.
                </p>
              </div>
              <div className="rounded-xl bg-[#eef8f0] border-2 border-[#15803d] p-3">
                <div className="font-extrabold text-[#15803d]">✓ 3D Bilateral Filter ★</div>
                <p className="text-stone-700 mt-0.5">
                  Multiplies 3D spatial closeness <MathTex tex="G_{\sigma_s}(\Delta x,\Delta y,\Delta z)" /> by intensity similarity <MathTex tex="G_{\sigma_r}(\Delta I)" /> → sharp walls + intact thin vessel!
                </p>
              </div>
            </div>
          </div>

          {/* Interactive 4-Panel 3D Slice Comparison */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <SliderControl
                label={`Axial Slice Z (${sliceZ}/${NZ - 1})`}
                value={sliceZ}
                min={4}
                max={19}
                step={1}
                accent="camera"
                onChange={setSliceZ}
              />
              <SliderControl
                label="Scan Noise σ"
                value={noiseSigma}
                min={0}
                max={40}
                step={2}
                accent="translation"
                onChange={setNoiseSigma}
              />
              <SliderControl
                label={<span>Spatial <MathTex tex="\sigma_s" /></span>}
                value={sigmaS}
                min={0.6}
                max={2.6}
                step={0.1}
                decimals={1}
                accent="world"
                onChange={setSigmaS}
              />
              <SliderControl
                label={<span>Range <MathTex tex="\sigma_r" /> (Bilateral)</span>}
                value={sigmaR}
                min={12}
                max={120}
                step={4}
                accent="image"
                onChange={setSigmaR}
              />
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <SliceCanvas
                data={partASlices.raw}
                width={NX}
                height={NY}
                title="1. Noisy 3D Scan (Slice z)"
                badge="Input"
                highlightLineY={vesselLineY}
              />
              <SliceCanvas
                data={partASlices.gauss}
                width={NX}
                height={NY}
                title="2. 3D Gaussian"
                badge="Blurs edges ✗"
                badgeColor="bg-[#ffedd5] text-[#c2410c]"
                highlightLineY={vesselLineY}
              />
              <SliceCanvas
                data={partASlices.med}
                width={NX}
                height={NY}
                title="3. 3D Median (3×3×3)"
                badge="Eats thin vessel ✗"
                badgeColor="bg-[#f3e8ff] text-[#7e22ce]"
                highlightLineY={vesselLineY}
              />
              <SliceCanvas
                data={partASlices.bilat}
                width={NX}
                height={NY}
                title="4. 3D Bilateral ★"
                badge="Walls + Vessel ✓"
                badgeColor="bg-[#dcfce7] text-[#15803d]"
                highlightLineY={vesselLineY}
              />
            </div>

            {/* 1D Intensity Profile Along Red Line (Cuts Right Through Organ Wall + Thin Vessel!) */}
            <div className="rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-extrabold text-stone-800">
                  1D Profile Across Red Line (y = {vesselLineY}) — Look at the Sharp Right Peak (Thin Vessel at x ≈ 39)!
                </span>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                  <span className="text-[#c2410c]">--- 3D Gaussian (blurs cliff)</span>
                  <span className="text-[#7e22ce]">··· 3D Median (deletes thin vessel!)</span>
                  <span className="text-[#15803d]">━━━ 3D Bilateral (keeps BOTH!)</span>
                </div>
              </div>
              <svg viewBox="0 0 520 110" className="w-full h-auto rounded border border-[#e5decb]" style={{ backgroundColor: '#fdfbf5' }}>
                <rect x={0} y={0} width={520} height={110} fill="#fdfbf5" />
                <line x1={12} y1={96} x2={508} y2={96} stroke="#e2e8f0" strokeWidth={1} />
                {/* Highlight vessel x region */}
                <rect x={12 + (36 / (NX - 1)) * 496} y={8} width={34} height={88} fill="#fef08a" opacity={0.45} />
                <text x={12 + (38 / (NX - 1)) * 496} y={18} fontSize={9.5} fill="#b45309" fontWeight={800}>
                  Thin Vessel!
                </text>
                {[
                  { arr: partASlices.gauss, color: '#c2410c', dash: '5 3', w: 1.7 },
                  { arr: partASlices.med, color: '#7e22ce', dash: '2 2', w: 1.8 },
                  { arr: partASlices.bilat, color: '#15803d', dash: '', w: 2.4 },
                ].map((line) => {
                  const pts: string[] = [];
                  for (let x = 0; x < NX; x++) {
                    const px = 12 + (x / (NX - 1)) * 496;
                    const py = 96 - (line.arr[vesselLineY * NX + x] / 255) * 80;
                    pts.push(`${x === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`);
                  }
                  return (
                    <path
                      key={line.color}
                      d={pts.join(' ')}
                      fill="none"
                      stroke={line.color}
                      strokeWidth={line.w}
                      strokeDasharray={line.dash || undefined}
                    />
                  );
                })}
              </svg>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          PART (b): COMPLETE 4-STAGE 3D EDGE DETECTION PIPELINE (XY + XZ VIEWS!)
         ===================================================================== */}
      {tab === 'part_b' && (
        <div className="space-y-6">
          {/* 4-Stage Pipeline Cards */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8]">
              Part (b) · Complete 4-Stage 3D Edge Detection Pipeline
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl bg-[#fffcf2] border border-[#fde68a] p-3.5 space-y-1.5">
                <div className="font-extrabold text-[#b45309]">1. Preprocessing</div>
                <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                  <li><strong>Isotropic resampling</strong> (fix thicker CT/MRI z-slices, e.g., 0.5×0.5×2.5 mm → 1³ mm)</li>
                  <li><strong>Intensity windowing</strong> (HU range for bone/tissue) &amp; normalization</li>
                  <li><strong>3D border padding</strong> (reflect / copy-edge)</li>
                </ul>
              </div>
              <div className="rounded-xl bg-[#f4fbf6] border border-[#bbf7d0] p-3.5 space-y-1.5">
                <div className="font-extrabold text-[#15803d]">2. 3D Noise Reduction</div>
                <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                  <li>Apply <strong>3D Bilateral filter</strong> (smooths inside organs, stops at boundaries)</li>
                  <li>Or 3D Gaussian <MathTex tex="G_\sigma(x,y,z)" /> fused with Step 3 as 3D DoG</li>
                </ul>
              </div>
              <div className="rounded-xl bg-[#f4f8ff] border border-[#bfdbfe] p-3.5 space-y-1.5">
                <div className="font-extrabold text-[#1d4ed8]">3. 3D Gradient ∇I</div>
                <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                  <li>3D Sobel / DoG along <strong>all 3 axes</strong>: <MathTex tex="I_x, I_y, I_z" /></li>
                  <li>Strength: <MathTex tex="\sqrt{I_x^2+I_y^2+I_z^2}" /></li>
                  <li>Normal: <MathTex tex="\hat{n} = \nabla I / \|\nabla I\|" /> (⊥ to 3D organ surface!)</li>
                </ul>
              </div>
              <div className="rounded-xl bg-[#faf5ff] border border-[#e9d5ff] p-3.5 space-y-1.5">
                <div className="font-extrabold text-[#7e22ce]">4. 3D Edge Detection</div>
                <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                  <li><strong>3D NMS</strong>: keep voxel iff local max along <MathTex tex="\pm\hat{n}" /> → 1-voxel-thin 3D surface!</li>
                  <li><strong>3D Hysteresis</strong> (<MathTex tex="T_{\text{low}}, T_{\text{high}}" />): link weak voxels 26-connected to strong walls!</li>
                </ul>
              </div>
            </div>

            {/* Interactive Preprocessing Voxel Anisotropy Callout */}
            <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <svg viewBox="0 0 110 56" className="w-28 h-14 shrink-0 rounded-lg border border-[#dcd2bc]" style={{ backgroundColor: '#fdfbf5' }}>
                  <rect x={0} y={0} width={110} height={56} fill="#fdfbf5" />
                  {anisotropicDemo ? (
                    <>
                      {/* Stretched anisotropic CT voxel (tall in Z!) */}
                      <rect x={30} y={8} width={18} height={38} fill="#ffedd5" stroke="#c2410c" strokeWidth={2} />
                      <text x={54} y={24} fontSize={8.5} fill="#c2410c" fontWeight={800}>Δz = 2.5mm</text>
                      <text x={54} y={37} fontSize={8.5} fill="#64748b" fontWeight={700}>Δx = 0.5mm</text>
                    </>
                  ) : (
                    <>
                      {/* Resampled isotropic cube! */}
                      <rect x={28} y={14} width={26} height={26} fill="#dcfce7" stroke="#15803d" strokeWidth={2} />
                      <text x={59} y={25} fontSize={8.5} fill="#15803d" fontWeight={800}>1×1×1 mm</text>
                      <text x={59} y={37} fontSize={8.5} fill="#15803d" fontWeight={700}>Isotropic ✓</text>
                    </>
                  )}
                </svg>
                <div className="max-w-xl">
                  <div className="font-extrabold text-stone-900">
                    Why Preprocessing Matters in CT/MRI: Anisotropic Voxel Spacing!
                  </div>
                  <p className="text-stone-600 mt-0.5 leading-relaxed">
                    {anisotropicDemo
                      ? 'Raw CT/MRI slices are often 3–5× thicker in Z than in X/Y! If you run a standard 3×3×3 kernel without resampling (or scaling σ_z), your Z-gradient is physically distorted!'
                      : 'After trilinear/cubic resampling to isotropic 1×1×1 mm cubes (or scaling kernel spacing by physical mm), ∇I = (Ix, Iy, Iz) has physically accurate surface normals in all 3 directions!'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAnisotropicDemo((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-[#fffefb] hover:bg-[#eee7d8] border border-[#dcd2bc] text-xs font-bold text-stone-800 cursor-pointer shrink-0"
              >
                Toggle: {anisotropicDemo ? 'Resample to Isotropic ✓' : 'Show Raw Anisotropic'}
              </button>
            </div>
          </div>

          {/* Live 3D Pipeline Output (Axial XY + Coronal XZ Orthogonal Views!) */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <SliderControl
                label={`Scrub 3D Slice Z (${sliceZ}/${NZ - 1})`}
                value={sliceZ}
                min={2}
                max={NZ - 3}
                step={1}
                accent="camera"
                onChange={setSliceZ}
              />
              <SliderControl
                label={<span>Hysteresis Low <MathTex tex="T_{\text{low}}" /> (amber)</span>}
                value={tLow}
                min={10}
                max={90}
                step={2}
                accent="intrinsics"
                onChange={setTLow}
              />
              <SliderControl
                label={<span>Hysteresis High <MathTex tex="T_{\text{high}}" /> (green)</span>}
                value={tHigh}
                min={35}
                max={160}
                step={2}
                accent="world"
                onChange={setTHigh}
              />
            </div>

            {/* Axial XY Row (all 4 stages live) */}
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold text-stone-800">
                Axial View (XY Plane at Slice z = {sliceZ})
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <SliceCanvas
                  data={extractAxialSlice(volume, sliceZ)}
                  width={NX}
                  height={NY}
                  title="1. Input Slice (XY)"
                />
                <SliceCanvas
                  data={extractAxialSlice(pipe3D.denoised, sliceZ)}
                  width={NX}
                  height={NY}
                  title="2. 3D Bilateral"
                />
                <SliceCanvas
                  data={extractAxialSlice(pipe3D.magNorm, sliceZ)}
                  width={NX}
                  height={NY}
                  title="3. 3D Gradient ‖∇I‖"
                />
                <SliceCanvas
                  data={extractAxialSlice(pipe3D.edges, sliceZ)}
                  width={NX}
                  height={NY}
                  title="4. 3D NMS + Hysteresis"
                  badge="1-voxel thin!"
                  badgeColor="bg-[#dcfce7] text-[#15803d]"
                  colorMode="hysteresis"
                />
              </div>
            </div>

            {/* Coronal XZ Row (proves true 3D Iz detection across slices!) */}
            <div className="space-y-1.5 pt-2 border-t border-[#e5decb]">
              <div className="text-xs font-extrabold text-stone-800">
                Coronal Cross-Section (XZ Plane at y = 32) — Proves <MathTex tex="I_z" /> Detects Top &amp; Bottom 3D Organ Caps!
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <SliceCanvas
                  data={extractCoronalSlice(pipe3D.denoised, 32)}
                  width={NX}
                  height={NZ}
                  title="Denoised XZ Side View"
                />
                <SliceCanvas
                  data={extractCoronalSlice(pipe3D.magNorm, 32)}
                  width={NX}
                  height={NZ}
                  title="3D ‖∇I‖ (includes I_z!)"
                />
                <SliceCanvas
                  data={extractCoronalSlice(pipe3D.edges, 32)}
                  width={NX}
                  height={NZ}
                  title="3D Surface Contour (XZ)"
                  colorMode="hysteresis"
                />
              </div>
              <p className="text-[11px] text-stone-500">
                Green = strong 3D surface voxels (<MathTex tex="\ge T_{\text{high}}" />); Amber = weaker boundary voxels (<MathTex tex="\ge T_{\text{low}}" />) rescued because they connect in 3D (26-connectivity) to a strong surface!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          PART (c): PERFORMANCE OPTIMIZATION FOR LARGE 3D VOLUMES
         ===================================================================== */}
      {tab === 'part_c' && (
        <div className="space-y-6">
          {/* Interactive 3D Speedup Simulator */}
          <div className="paper-card rounded-2xl p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#c2410c]">
                  Part (c) · Interactive 3D Complexity &amp; Speedup Calculator
                </div>
                <h3 className="text-base font-extrabold text-stone-900">
                  Why Naive 3D Filtering Explodes — and How Separability (<MathTex tex="w^3 \to 3w" />) + ROI Save You!
                </h3>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#dcfce7] border border-[#86efac] text-[#15803d] text-xs font-extrabold font-mono">
                {perfStats.totalSpeedup.toFixed(0)}× Fewer Operations!
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <SliderControl
                label={`CT/MRI Volume Size (${volSide}³)`}
                value={volSide}
                min={128}
                max={512}
                step={64}
                unit="³"
                accent="camera"
                onChange={setVolSide}
                quickButtons={[
                  { label: '128³', value: 128 },
                  { label: '256³', value: 256 },
                  { label: '512³ (Full CT)', value: 512 },
                ]}
              />
              <SliderControl
                label={`3D Kernel Width (${kernW}×${kernW}×${kernW})`}
                value={kernW}
                min={3}
                max={21}
                step={2}
                unit=" vox"
                accent="translation"
                onChange={setKernW}
                quickButtons={[
                  { label: '5³', value: 5 },
                  { label: '11³', value: 11 },
                  { label: '15³', value: 15 },
                ]}
              />
              <SliderControl
                label={`Cropped Organ ROI (${Math.round(roiFraction * 100)}% of vol)`}
                value={Math.round(roiFraction * 100)}
                min={10}
                max={100}
                step={5}
                unit="%"
                accent="world"
                onChange={(v) => setRoiFraction(v / 100)}
              />
            </div>

            {/* Visual Speedup Bars */}
            <div className="space-y-3 rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-4 text-xs">
              {[
                {
                  label: `1. Naive Direct 3D Convolution (${volSide}³ × ${kernW}³)`,
                  ops: perfStats.naiveOps,
                  pct: 100,
                  barColor: 'bg-[#dc2626]',
                  note: `${kernW * kernW * kernW} multiply-adds per voxel!`,
                },
                {
                  label: `2. Separable 1D + 1D + 1D (${volSide}³ × 3×${kernW})`,
                  ops: perfStats.sepOps,
                  pct: Math.max(2, (perfStats.sepOps / perfStats.naiveOps) * 100),
                  barColor: 'bg-[#f59e0b]',
                  note: `Only ${3 * kernW} ops/voxel → ${perfStats.sepSpeedup.toFixed(1)}× faster!`,
                },
                {
                  label: `3. Separable + Coarse-to-Fine ROI Cropping (${Math.round(roiFraction * 100)}%)`,
                  ops: perfStats.sepRoiOps,
                  pct: Math.max(1.2, (perfStats.sepRoiOps / perfStats.naiveOps) * 100),
                  barColor: 'bg-[#15803d]',
                  note: `Skips empty air background → ${perfStats.totalSpeedup.toFixed(0)}× fewer total ops!`,
                },
              ].map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-stone-800">{row.label}</span>
                    <span className="font-mono font-extrabold text-stone-900">
                      {fmtOps(row.ops)}{' '}
                      <span className="text-stone-500 font-normal">({row.note})</span>
                    </span>
                  </div>
                  <div className="w-full h-3.5 rounded-full bg-[#e5decb] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${row.barColor}`}
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* 5 Concrete Optimization Strategies Card Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {[
                {
                  icon: Box,
                  color: 'text-[#15803d]',
                  bg: 'bg-[#f4fbf6] border-[#bbf7d0]',
                  title: '1. 3D Separable Filtering (w³ → 3w)',
                  body: 'Factor 3D Gaussian, DoG, and Sobel into three 1D passes (X, then Y, then Z). Cuts ops per voxel from w³ to 3w with ZERO accuracy loss!',
                },
                {
                  icon: Zap,
                  color: 'text-[#c2410c]',
                  bg: 'bg-[#fff8f1] border-[#fed7aa]',
                  title: '2. GPU Parallelism & Shared-Memory Tiling',
                  body: 'Each voxel’s neighborhood is independent → parallelize across thousands of CUDA/OpenCL threads, loading overlapping 3D bricks into fast on-chip shared memory.',
                },
                {
                  icon: Layers,
                  color: 'text-[#1d4ed8]',
                  bg: 'bg-[#f4f8ff] border-[#bfdbfe]',
                  title: '3. Multi-Resolution Pyramid & ROI Cropping',
                  body: 'Detect the organ roughly at 2×–4× downsampled resolution, crop a tight bounding box (skipping empty air!), then run full-res 3D Bilateral + NMS only inside the ROI.',
                },
                {
                  icon: Sliders,
                  color: 'text-[#7e22ce]',
                  bg: 'bg-[#faf5ff] border-[#e9d5ff]',
                  title: '4. Fast Bilateral Approximations',
                  body: 'Exact 3D Bilateral is O(N³w³) and non-separable! Use a Bilateral Grid, Permutohedral Lattice, or Guided Filter to run in near-O(N³) constant time per voxel.',
                },
                {
                  icon: CheckCircle2,
                  color: 'text-[#b45309]',
                  bg: 'bg-[#fffcf2] border-[#fde68a]',
                  title: '5. Slab Streaming, Half-Precision & FFT',
                  body: 'Process massive scans slab-by-slab with overlap (out-of-core RAM streaming), use FP16/uint16 memory bandwidth, or FFT convolution O(N³ log N) for very large non-separable kernels.',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div key={card.title} className={`rounded-xl border p-3.5 space-y-1.5 ${card.bg}`}>
                    <div className={`font-extrabold flex items-center gap-1.5 ${card.color}`}>
                      <Icon className="w-4 h-4 shrink-0" /> {card.title}
                    </div>
                    <p className="text-stone-700 leading-relaxed">{card.body}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <WorkedExampleBox
            title="Exam Summary Check: Putting Parts (a), (b), and (c) Together"
            knowns={
              <>
                Large noisy 3D CT/MRI volume (e.g., <MathTex tex="512^3 \approx 134\text{M}" /> voxels) with anisotropic slice thickness and fine organ/vessel boundaries.
              </>
            }
            formula={
              <MathTex
                tex="\text{3D Bilateral } (G_{\sigma_s}\cdot G_{\sigma_r}) \;\to\; \nabla I = (I_x, I_y, I_z) \;\to\; \text{3D NMS along } \hat{n} \;\to\; \text{3D Hysteresis}"
                display
              />
            }
            substitution={
              <>
                With an <MathTex tex="11\times 11\times 11" /> DoG/Gaussian kernel, separating into three 1D passes cuts cost from{' '}
                <MathTex tex="11^3 = 1{,}331" /> down to <MathTex tex="3\times 11 = 33" /> ops/voxel (<strong>40× faster</strong>) before even adding ROI cropping or GPU parallelism!
              </>
            }
            check={
              <>
                <span className="inline-flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#15803d]" />
                  Always mention <strong>isotropic voxel resampling</strong> in medical imaging preprocessing — it’s the #1 real-world CT/MRI detail!
                </span>
              </>
            }
          />
        </div>
      )}
    </div>
  );
}
