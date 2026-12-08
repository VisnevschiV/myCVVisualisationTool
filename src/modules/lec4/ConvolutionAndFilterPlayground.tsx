import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Sliders,
  Sparkles,
  CheckCircle2,
  XCircle,
  Star,
  Activity,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';

type MainTab = 'conv1d' | 'playground';
type FilterId =
  | 'box'
  | 'gaussian'
  | 'median'
  | 'bilateral'
  | 'prewitt'
  | 'sobel'
  | 'dog'
  | 'log';
type NoiseMode = 'none' | 'gaussian' | 'salt_pepper' | 'impulse';
type DerivView = 'mag' | 'gx' | 'gy';

interface FilterMeta {
  id: FilterId;
  name: string;
  category: 'Linear Low-Pass' | 'Non-Linear Low-Pass' | 'Linear High-Pass (Edge)';
  slides: string;
  formulaTex: string;
  plainSummary: string;
  pros: string[];
  cons: string[];
  bestWhen: string;
}

const FILTER_CATALOG: FilterMeta[] = [
  {
    id: 'box',
    name: 'Box Filter (Moving Average)',
    category: 'Linear Low-Pass',
    slides: 'Slides 9–11, 17–23',
    formulaTex: 'H = \\frac{1}{w^2}\\mathbf{1}_{w\\times w}, \\quad \\sum H = 1',
    plainSummary: 'Replaces every pixel with the equal (unweighted) average of its w×w neighborhood.',
    pros: [
      'Super simple & fast (separable in 2w ops/pixel)',
      'Reduces mild zero-mean Gaussian noise',
      'Preserves average brightness (weights sum to 1)',
    ],
    cons: [
      'Causes "web-like" aliasing artifacts due to sharp box edges',
      'Blurs out sharp object boundaries',
      'Smears salt-and-pepper spikes instead of removing them',
    ],
    bestWhen: 'Quick rough blurring when speed matters most and visual aliasing is acceptable.',
  },
  {
    id: 'gaussian',
    name: 'Gaussian Filter',
    category: 'Linear Low-Pass',
    slides: 'Slides 24–32',
    formulaTex: 'G_\\sigma[u,v] = \\frac{1}{2\\pi\\sigma^2}e^{-\\frac{u^2+v^2}{2\\sigma^2}}, \\quad \\sum G_\\sigma = 1',
    plainSummary: 'Weighted average that gives highest influence to the center pixel and smoothly tapers outward.',
    pros: [
      'Best linear denoiser for i.i.d. zero-mean Gaussian noise',
      'No box-filter aliasing (smooth bell-shaped drop-off)',
      'Separable (w² → 2w ops) & rotationally symmetric',
    ],
    cons: [
      'Blurs sharp edges because the same kernel applies everywhere',
      'Does NOT remove salt-and-pepper / impulse spikes',
      'Needs kernel width ≈ 6σ so tails are not truncated',
    ],
    bestWhen: 'Smoothing grainy Gaussian noise (low-light/thermal noise) or pre-smoothing before edge detection.',
  },
  {
    id: 'median',
    name: 'Median Filter',
    category: 'Non-Linear Low-Pass',
    slides: 'Slides 40–43',
    formulaTex: "I'[x,y] = \\mathrm{median}\\{I[x+u, y+v] : (u,v) \\in \\mathcal{N}\\}",
    plainSummary: 'Sorts all pixel intensities in the neighborhood and picks the middle value — extreme outliers are ignored.',
    pros: [
      'Completely erases Salt & Pepper and Impulse noise spikes!',
      'Preserves sharp step edges much better than Box/Gaussian',
      'Never invents new out-of-range intensity values',
    ],
    cons: [
      'Less effective than Gaussian filter on Gaussian noise',
      'Can erase or distort fine textures and thin 1-pixel details',
      'Non-linear & non-separable (requires sorting per pixel)',
    ],
    bestWhen: 'Cleaning Salt & Pepper or Impulse spikes caused by transmission, memory, or ADC errors.',
  },
  {
    id: 'bilateral',
    name: 'Bilateral Filter',
    category: 'Non-Linear Low-Pass',
    slides: 'Slides 44–47',
    formulaTex: "I'[x,y] = \\frac{1}{W_p}\\sum I[x-u,y-v]\\,G_{\\sigma_r}(\\Delta I)\\,G_{\\sigma_s}[u,v]",
    plainSummary: 'Adapts the Gaussian kernel locally: only averages neighbors that are BOTH spatially close (σ_s) AND similar in brightness (σ_r).',
    pros: [
      'Smooths Gaussian noise while keeping strong edges razor-sharp!',
      'Adapts automatically to every patch’s content',
      'Smoothly turns into Gaussian blur as σ_r → ∞',
    ],
    cons: [
      'Slower than linear filters (non-linear, recomputes weights per pixel)',
      'Two parameters (σ_s, σ_r) to tune carefully',
      'Not designed for extreme salt-and-pepper spikes (spikes have huge ΔI so they ignore neighbors!)',
    ],
    bestWhen: 'Denoising Gaussian noise when preserving crisp object boundaries is critical (e.g., depth maps, portraits, stereo).',
  },
  {
    id: 'prewitt',
    name: 'Prewitt Derivative Filter',
    category: 'Linear High-Pass (Edge)',
    slides: 'Slide 54',
    formulaTex: 'G_x = \\begin{bmatrix}-1&0&1\\\\-1&0&1\\\\-1&0&1\\end{bmatrix},\\; G_y = G_x^T, \\quad \\sum G = 0',
    plainSummary: 'Combines 1D central difference [−1, 0, 1] along one axis with uniform 3-pixel box averaging [1, 1, 1]ᵀ along the other.',
    pros: [
      'Simple integer 3×3 kernel, separable & zero-sum (0 on flat areas)',
      'Gives both edge strength ‖∇I‖ and orientation θ',
      'Slightly more noise-resistant than bare [−1, 0, 1]',
    ],
    cons: [
      'Uniform vertical weight [1, 1, 1] is less isotropic than Sobel',
      'Fixed tiny 3×3 scale — still sensitive to heavy noise',
      'Produces thick edge bands without thinning (NMS)',
    ],
    bestWhen: 'Fast basic gradient/edge estimation on clean images.',
  },
  {
    id: 'sobel',
    name: 'Sobel Derivative Filter',
    category: 'Linear High-Pass (Edge)',
    slides: 'Slides 27, 54',
    formulaTex: 'G_x = \\begin{bmatrix}-1&0&1\\\\-2&0&2\\\\-1&0&1\\end{bmatrix} = \\begin{bmatrix}1\\\\2\\\\1\\end{bmatrix}\\begin{bmatrix}-1&0&1\\end{bmatrix}',
    plainSummary: 'Like Prewitt, but uses Gaussian-like weights [1, 2, 1]ᵀ perpendicular to the derivative for better smoothing and isotropy.',
    pros: [
      'Better noise suppression & rotation symmetry than Prewitt',
      'Fast integer arithmetic & separable (2w ops)',
      'Sums to 0 → zero response in flat regions',
    ],
    cons: [
      'Fixed 3×3 scale — breaks down under strong noise',
      'Cannot tune smoothing scale σ freely like DoG',
      'Outputs thick edges unless paired with NMS thinning',
    ],
    bestWhen: 'The standard fast 3×3 gradient operator when images have low-to-moderate noise.',
  },
  {
    id: 'dog',
    name: 'Derivative of Gaussian (DoG)',
    category: 'Linear High-Pass (Edge)',
    slides: 'Slides 57–60, 71',
    formulaTex: '\\frac{\\partial}{\\partial x}(I * G_\\sigma) = I * \\frac{\\partial G_\\sigma}{\\partial x}, \\quad \\|\\nabla I\\| = \\sqrt{I_x^2+I_y^2}',
    plainSummary: 'Pre-differentiates a Gaussian of tunable scale σ so smoothing + derivative happen in ONE convolution.',
    pros: [
      'Tunable scale σ cleanly suppresses heavy noise & fine texture',
      'Single-pass convolution via differentiation property',
      'Core gradient step of the Canny edge detector',
    ],
    cons: [
      'Requires two convolutions (x and y) for full gradient',
      'Larger σ smears edges wider (needs NMS to thin back to 1 px)',
      'Larger kernel width (~6σ) needed as σ grows',
    ],
    bestWhen: 'Robust edge/gradient detection on noisy real-world images or multi-scale feature extraction.',
  },
  {
    id: 'log',
    name: 'Laplacian of Gaussian (LoG)',
    category: 'Linear High-Pass (Edge)',
    slides: 'Slides 61–66',
    formulaTex: '\\nabla^2 G_\\sigma = \\frac{\\partial^2 G_\\sigma}{\\partial x^2} + \\frac{\\partial^2 G_\\sigma}{\\partial y^2}, \\quad \\sum = 0',
    plainSummary: 'Circularly symmetric 2nd-derivative filter ("Mexican hat") — detects edges in ALL directions at once via zero-crossings.',
    pros: [
      'Isotropic: detects edges in every orientation with ONE single filter!',
      'Zero-crossings localize step edges cleanly (and peaks detect blobs!)',
      'Tunable scale σ smooths noise before 2nd derivative',
    ],
    cons: [
      '2nd derivatives amplify noise more strongly than 1st derivatives',
      'Does NOT directly provide edge orientation θ',
      'Can create closed-loop false zero-crossings in low-contrast regions',
    ],
    bestWhen: 'Omnidirectional edge/zero-crossing detection or blob detection across scales.',
  },
];

// ============================================================================
// Exact Slides 13–14 1D Signals: a[k] (decaying exp, k=1..10) & b[k] (box, k=1..20)
// ============================================================================
function sigA(k: number): number {
  if (k < 1 || k > 10) return 0;
  return 1.15 * Math.exp(-0.21 * (k - 1));
}

function sigB(k: number): number {
  if (k >= 1 && k <= 20) return 1.0;
  return 0;
}

// ============================================================================
// 2D Synthetic Test Image + All 8 Real In-Browser Filter Implementations
// ============================================================================
const W = 128;
const H = 96;

function makeScene(noiseMode: NoiseMode, noiseLevel: number): Float32Array {
  const img = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // Smooth sky gradient background
      let v = 185 - y * 0.45;
      // Ground plateau (sharp horizontal cliff!)
      if (y > 68) v = 72;
      // Sharp dark mountain / cliff block on left (like Slide 44-47 rock!)
      if (x >= 14 && x <= 54 && y >= 22 && y <= 76) {
        v = 36;
        // Inner bright window square (tests sharp edges + corners)
        if (x >= 26 && x <= 42 && y >= 34 && y <= 52) v = 225;
      }
      // Bright circle on right (tests isotropic curves + diagonal edges)
      const dx = x - 94;
      const dy = y - 42;
      if (dx * dx + dy * dy <= 20 * 20) v = 235;
      if (dx * dx + dy * dy <= 7 * 7) v = 45;
      // Fine high-frequency vertical stripes in bottom-right (shows median detail loss vs Gaussian blur)
      if (x >= 72 && x <= 116 && y >= 72 && y <= 90) {
        v = x % 4 < 2 ? 210 : 50;
      }

      // Deterministic pseudo-random per pixel
      const h1 = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const u1 = h1 - Math.floor(h1);
      const h2 = Math.sin(x * 93.9898 + y * 67.345) * 24634.6345;
      const u2 = h2 - Math.floor(h2);

      if (noiseMode === 'gaussian' && noiseLevel > 0) {
        // Box-Muller Gaussian sample
        const z = Math.sqrt(-2 * Math.log(Math.max(1e-4, u1))) * Math.cos(2 * Math.PI * u2);
        v += z * noiseLevel;
      } else if (noiseMode === 'salt_pepper' && noiseLevel > 0) {
        const prob = (noiseLevel / 100) * 0.28;
        if (u1 < prob * 0.5) v = 0;
        else if (u1 < prob) v = 255;
      } else if (noiseMode === 'impulse' && noiseLevel > 0) {
        const prob = (noiseLevel / 100) * 0.25;
        if (u1 < prob) v = 255;
      }

      img[y * W + x] = Math.max(0, Math.min(255, v));
    }
  }
  return img;
}

function clampCoord(i: number, max: number) {
  return i < 0 ? 0 : i >= max ? max - 1 : i;
}

function convolveSeparable(src: Float32Array, kx: number[], ky: number[]): Float32Array {
  const rx = Math.floor(kx.length / 2);
  const ry = Math.floor(ky.length / 2);
  const tmp = new Float32Array(W * H);
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let acc = 0;
      for (let u = -rx; u <= rx; u++) {
        // Convolution flips kx: index (rx - u)
        acc += src[y * W + clampCoord(x + u, W)] * kx[rx - u];
      }
      tmp[y * W + x] = acc;
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let acc = 0;
      for (let v = -ry; v <= ry; v++) {
        acc += tmp[clampCoord(y + v, H) * W + x] * ky[ry - v];
      }
      out[y * W + x] = acc;
    }
  }
  return out;
}

function runFilter2D(
  src: Float32Array,
  filterId: FilterId,
  params: {
    boxSize: number;
    gaussSigma: number;
    medSize: number;
    bilatSigmaS: number;
    bilatSigmaR: number;
    dogSigma: number;
    logSigma: number;
    derivView: DerivView;
  },
): Float32Array {
  const out = new Float32Array(W * H);

  if (filterId === 'box') {
    const k = Array.from({ length: params.boxSize }, () => 1 / params.boxSize);
    return convolveSeparable(src, k, k);
  }

  if (filterId === 'gaussian') {
    const r = Math.max(1, Math.min(9, Math.ceil(2.8 * params.gaussSigma)));
    const k: number[] = [];
    let s = 0;
    for (let i = -r; i <= r; i++) {
      const v = Math.exp(-(i * i) / (2 * params.gaussSigma * params.gaussSigma));
      k.push(v);
      s += v;
    }
    const kn = k.map((v) => v / s);
    return convolveSeparable(src, kn, kn);
  }

  if (filterId === 'median') {
    const r = Math.floor(params.medSize / 2);
    const win: number[] = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        win.length = 0;
        for (let dy = -r; dy <= r; dy++) {
          const yy = clampCoord(y + dy, H);
          for (let dx = -r; dx <= r; dx++) {
            win.push(src[yy * W + clampCoord(x + dx, W)]);
          }
        }
        win.sort((a, b) => a - b);
        out[y * W + x] = win[Math.floor(win.length / 2)];
      }
    }
    return out;
  }

  if (filterId === 'bilateral') {
    const ss = params.bilatSigmaS;
    const sr = params.bilatSigmaR;
    const r = Math.max(1, Math.min(5, Math.ceil(2.0 * ss)));
    const inv2ss2 = 1 / (2 * ss * ss);
    const inv2sr2 = sr >= 195 ? 0 : 1 / (2 * sr * sr);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ctr = src[y * W + x];
        let wp = 0;
        let acc = 0;
        for (let dy = -r; dy <= r; dy++) {
          const yy = clampCoord(y + dy, H);
          for (let dx = -r; dx <= r; dx++) {
            const xx = clampCoord(x + dx, W);
            const val = src[yy * W + xx];
            const gs = Math.exp(-(dx * dx + dy * dy) * inv2ss2);
            const diff = val - ctr;
            const gr = inv2sr2 === 0 ? 1 : Math.exp(-(diff * diff) * inv2sr2);
            const w = gs * gr;
            wp += w;
            acc += w * val;
          }
        }
        out[y * W + x] = acc / (wp || 1);
      }
    }
    return out;
  }

  if (filterId === 'prewitt' || filterId === 'sobel') {
    const smooth1d = filterId === 'prewitt' ? [1, 1, 1] : [1, 2, 1];
    const diff1d = [-1, 0, 1];
    // Correlation sign convention so dark->bright left-to-right is positive
    const gx = convolveSeparable(src, [1, 0, -1], smooth1d);
    const gy = convolveSeparable(src, smooth1d, [1, 0, -1]);
    void diff1d;
    const scale = filterId === 'prewitt' ? 0.35 : 0.25;
    for (let i = 0; i < W * H; i++) {
      if (params.derivView === 'gx') out[i] = 128 + gx[i] * scale;
      else if (params.derivView === 'gy') out[i] = 128 + gy[i] * scale;
      else out[i] = Math.hypot(gx[i], gy[i]) * scale * 1.45;
    }
    return out;
  }

  if (filterId === 'dog') {
    const s = params.dogSigma;
    const r = Math.max(1, Math.min(8, Math.ceil(2.8 * s)));
    const g: number[] = [];
    const dg: number[] = [];
    let gSum = 0;
    let dgAbs = 0;
    for (let i = -r; i <= r; i++) {
      const gv = Math.exp(-(i * i) / (2 * s * s));
      const dgv = -(i / (s * s)) * gv;
      g.push(gv);
      dg.push(dgv);
      gSum += gv;
      dgAbs += Math.abs(dgv);
    }
    const gn = g.map((v) => v / gSum);
    const dgn = dg.map((v) => v / (dgAbs * 0.5 || 1));
    const gx = convolveSeparable(src, dgn, gn);
    const gy = convolveSeparable(src, gn, dgn);
    for (let i = 0; i < W * H; i++) {
      if (params.derivView === 'gx') out[i] = 128 + gx[i] * 1.1;
      else if (params.derivView === 'gy') out[i] = 128 + gy[i] * 1.1;
      else out[i] = Math.hypot(gx[i], gy[i]) * 1.75;
    }
    return out;
  }

  // Laplacian of Gaussian (LoG): smooth with G_sigma then apply 8-neighbor Laplacian [1,1,1; 1,-8,1; 1,1,1]
  const s = params.logSigma;
  const r = Math.max(1, Math.min(8, Math.ceil(2.8 * s)));
  const g: number[] = [];
  let gSum = 0;
  for (let i = -r; i <= r; i++) {
    const gv = Math.exp(-(i * i) / (2 * s * s));
    g.push(gv);
    gSum += gv;
  }
  const gn = g.map((v) => v / gSum);
  const smoothed = convolveSeparable(src, gn, gn);
  const gain = 0.8 + s * 0.9;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let sum = -8 * smoothed[y * W + x];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          sum += smoothed[clampCoord(y + dy, H) * W + clampCoord(x + dx, W)];
        }
      }
      out[y * W + x] = 128 + sum * gain;
    }
  }
  return out;
}

function ImagePreviewCanvas({
  data,
  title,
  scanlineY,
}: {
  data: Float32Array;
  title: string;
  scanlineY: number;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const cvs = ref.current;
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    const imgData = ctx.createImageData(W, H);
    for (let i = 0; i < data.length; i++) {
      const v = Math.max(0, Math.min(255, Math.round(data[i])));
      imgData.data[i * 4] = v;
      imgData.data[i * 4 + 1] = v;
      imgData.data[i * 4 + 2] = v;
      imgData.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    // Draw subtle red scanline indicator (like Slides 8 & 42!)
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.78)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, scanlineY + 0.5);
    ctx.lineTo(W, scanlineY + 0.5);
    ctx.stroke();
  }, [data, scanlineY]);

  return (
    <div className="rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-3 space-y-1.5">
      <div className="flex items-center justify-between text-xs font-extrabold text-stone-900">
        <span>{title}</span>
        <span className="text-[10px] font-mono text-[#dc2626]">Red line: row y={scanlineY}</span>
      </div>
      <canvas
        ref={ref}
        width={W}
        height={H}
        className="w-full h-auto rounded-lg border border-stone-300"
        style={{ imageRendering: 'pixelated' }}
      />
    </div>
  );
}

export function ConvolutionAndFilterPlayground() {
  const [tab, setTab] = useState<MainTab>('conv1d');

  // --- Tab 1: Exact Slides 13-14 1D Convolution Animation ---
  const [shiftN, setShiftN] = useState<number>(6);
  const [playing1D, setPlaying1D] = useState<boolean>(true);
  const [flipKernel1D, setFlipKernel1D] = useState<boolean>(true); // true = Convolution, false = Cross-Correlation

  useEffect(() => {
    if (!playing1D || tab !== 'conv1d') return;
    const id = window.setInterval(() => {
      setShiftN((prev) => (prev >= 32 ? -2 : prev + 1));
    }, 340);
    return () => window.clearInterval(id);
  }, [playing1D, tab]);

  // Precompute 1D output array for all shifts n in [-5..35]
  const conv1DData = useMemo(() => {
    const kMin = -10;
    const kMax = 35;
    const ks: number[] = [];
    for (let k = kMin; k <= kMax; k++) ks.push(k);

    const evalAtN = (n: number) => {
      let sum = 0;
      const overlap: { k: number; aVal: number; bVal: number; prod: number }[] = [];
      for (const k of ks) {
        // Convolution: a[n - k] * b[k]  |  Cross-correlation: a[k - n + 10] * b[k] (unflipped shifted right!)
        const aVal = flipKernel1D ? sigA(n - k) : sigA(k - n + 10);
        const bVal = sigB(k);
        const prod = aVal * bVal;
        if (Math.abs(prod) > 1e-6) {
          overlap.push({ k, aVal, bVal, prod });
          sum += prod;
        }
      }
      return { sum, overlap };
    };

    const curve: { n: number; val: number }[] = [];
    for (let n = -4; n <= 32; n++) {
      curve.push({ n, val: evalAtN(n).sum });
    }
    const current = evalAtN(shiftN);
    return { ks, curve, current };
  }, [shiftN, flipKernel1D]);

  // --- Tab 2: Live 2D All-Filters Playground ---
  const [activeFilter, setActiveFilter] = useState<FilterId>('gaussian');
  const [noiseMode, setNoiseMode] = useState<NoiseMode>('gaussian');
  const [noiseLevel, setNoiseLevel] = useState<number>(28);
  const [scanlineY, setScanlineY] = useState<number>(44);

  // Per-filter interactive parameters
  const [boxSize, setBoxSize] = useState<number>(5);
  const [gaussSigma, setGaussSigma] = useState<number>(1.8);
  const [medSize, setMedSize] = useState<number>(3);
  const [bilatSigmaS, setBilatSigmaS] = useState<number>(2.5);
  const [bilatSigmaR, setBilatSigmaR] = useState<number>(35);
  const [dogSigma, setDogSigma] = useState<number>(1.5);
  const [logSigma, setLogSigma] = useState<number>(1.6);
  const [derivView, setDerivView] = useState<DerivView>('mag');

  const inputImg = useMemo(() => makeScene(noiseMode, noiseLevel), [noiseMode, noiseLevel]);
  const filteredImg = useMemo(
    () =>
      runFilter2D(inputImg, activeFilter, {
        boxSize,
        gaussSigma,
        medSize,
        bilatSigmaS,
        bilatSigmaR,
        dogSigma,
        logSigma,
        derivView,
      }),
    [inputImg, activeFilter, boxSize, gaussSigma, medSize, bilatSigmaS, bilatSigmaR, dogSigma, logSigma, derivView],
  );

  const meta = FILTER_CATALOG.find((f) => f.id === activeFilter)!;

  // Extract 1D scanline row for Before vs After plot
  const scanlineBefore = useMemo(() => {
    const row: number[] = [];
    for (let x = 0; x < W; x++) row.push(inputImg[scanlineY * W + x]);
    return row;
  }, [inputImg, scanlineY]);

  const scanlineAfter = useMemo(() => {
    const row: number[] = [];
    for (let x = 0; x < W; x++) row.push(filteredImg[scanlineY * W + x]);
    return row;
  }, [filteredImg, scanlineY]);

  // Helper for 1D stem SVG coordinate transform
  const xStem = (k: number) => 36 + ((k - -10) / 45) * 448;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ffedd5] border border-[#fdba74] text-[#c2410c] text-xs font-bold">
          <Sparkles className="w-3.5 h-3.5" />
          Week 4 · Animated Convolution &amp; Interactive Filter Sandbox
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
          How Convolution Works &amp; Play With Every Filter From the Slides
        </h2>
        <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
          First watch the exact <strong>Flip → Slide → Multiply &amp; Sum</strong> convolution animation from Slides 13–14,
          then test all <strong>8 Linear &amp; Non-Linear filters</strong> live on noisy images with full{' '}
          <strong>Pros, Cons, and When to Use</strong> guides!
        </p>
      </div>

      {/* 2-Tab Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setTab('conv1d')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'conv1d'
              ? 'bg-[#fffefb] border-[#c2410c] shadow-sm ring-2 ring-[#c2410c]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-[#c2410c]" /> 1. Convolution Explained &amp; Animated (Slides 13–16)
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Flip red signal a, slide across blue signal b, multiply &amp; sum into a * b
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('playground')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'playground'
              ? 'bg-[#fffefb] border-[#15803d] shadow-sm ring-2 ring-[#15803d]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Sliders className="w-4 h-4 text-[#15803d]" /> 2. All 8 Slide Filters Playground + Pros &amp; Cons
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Box, Gaussian, Median, Bilateral, Prewitt, Sobel, DoG &amp; LoG live!
          </div>
        </button>
      </div>

      {/* =====================================================================
          TAB 1: PLAIN-ENGLISH CONVOLUTION + EXACT SLIDES 13-14 ANIMATION
         ===================================================================== */}
      {tab === 'conv1d' && (
        <div className="space-y-6">
          {/* Plain-English 3-Step Card */}
          <div className="paper-card rounded-2xl p-5 space-y-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#c2410c]">
              Convolution in Plain Words (3 Simple Steps)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#fff7ed] border border-[#fdba74] p-3.5 space-y-1">
                <div className="font-extrabold text-[#c2410c]">Step 1 · FLIP the Kernel</div>
                <p className="text-stone-700 leading-relaxed">
                  Reverse signal <strong>a</strong> left-to-right (in 2D: flip top-to-bottom AND left-to-right ={' '}
                  <strong>180° turn</strong>, Slide 15!). That flip is what gives convolution associativity &amp; commutativity!
                </p>
              </div>
              <div className="rounded-xl bg-[#eff6ff] border border-[#93c5fd] p-3.5 space-y-1">
                <div className="font-extrabold text-[#1d4ed8]">Step 2 · SLIDE to Position n</div>
                <p className="text-stone-700 leading-relaxed">
                  Slide the flipped red template across signal <strong>b</strong> one step at a time (shift{' '}
                  <MathTex tex="n" />).
                </p>
              </div>
              <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-3.5 space-y-1">
                <div className="font-extrabold text-[#15803d]">Step 3 · MULTIPLY &amp; SUM</div>
                <p className="text-stone-700 leading-relaxed">
                  At every overlapping position, multiply red × blue and add them all up → that single sum becomes the
                  black output height at <MathTex tex="n" />!
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Slides 13-14 Stem Plot Animation */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlaying1D((p) => !p)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    playing1D ? 'bg-[#c2410c] text-white' : 'bg-[#1d4ed8] text-white'
                  }`}
                >
                  {playing1D ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {playing1D ? 'Pause Animation' : 'Play Slide Animation'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlaying1D(false);
                    setShiftN(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#f8f4ea] border border-[#dcd2bc] text-stone-700 hover:bg-[#eee7d8] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset (Slide 13)
                </button>
              </div>

              <div className="inline-flex p-0.5 rounded-lg bg-[#efe8d8] border border-[#dcd2bc]">
                <button
                  type="button"
                  onClick={() => setFlipKernel1D(true)}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    flipKernel1D ? 'bg-[#fffefb] text-[#c2410c] shadow-sm' : 'text-stone-600'
                  }`}
                >
                  Convolution: Flip a (a * b)
                </button>
                <button
                  type="button"
                  onClick={() => setFlipKernel1D(false)}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    !flipKernel1D ? 'bg-[#fffefb] text-[#1d4ed8] shadow-sm' : 'text-stone-600'
                  }`}
                >
                  Cross-Correlation: No Flip (a ⊗ b)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              <div className="lg:col-span-8">
                <SliderControl
                  label={<span>Current Shift Position <MathTex tex="n" /></span>}
                  value={shiftN}
                  min={-2}
                  max={32}
                  step={1}
                  accent="translation"
                  onChange={(v) => {
                    setPlaying1D(false);
                    setShiftN(v);
                  }}
                  quickButtons={[
                    { label: 'n=1 (Slide 13)', value: 1 },
                    { label: 'n=12 (Full Overlap)', value: 12 },
                    { label: 'n=26 (Slide 14)', value: 26 },
                  ]}
                />
              </div>
              <div className="lg:col-span-4 rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3 text-xs flex items-center justify-between">
                <div>
                  <div className="text-[10.5px] font-bold text-stone-500 uppercase">
                    Overlap Terms: {conv1DData.current.overlap.length}
                  </div>
                  <div className="font-semibold text-stone-700">
                    Output at <MathTex tex={`n = ${shiftN}`} />
                  </div>
                </div>
                <div className="text-xl font-extrabold font-mono text-[#c2410c]">
                  {conv1DData.current.sum.toFixed(2)}
                </div>
              </div>
            </div>

            {/* 3-Panel Stacked Stem Plot matching Slides 13–14! */}
            <div className="rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-3">
              <svg
                viewBox="0 0 510 345"
                className="w-full h-auto rounded-lg border border-[#e5decb]"
                style={{ backgroundColor: '#fdfbf5' }}
              >
                <rect x={0} y={0} width={510} height={345} fill="#fdfbf5" />

                {/* PANEL 1: Input Signal a */}
                <text x={255} y={18} textAnchor="middle" fontSize={11} fontWeight={800} fill="#1e293b">
                  1. Input Signal a[k] (Decaying Template, k = 1..10)
                </text>
                <line x1={30} y1={94} x2={492} y2={94} stroke="#94a3b8" strokeWidth={1.1} />
                {conv1DData.ks.map((k) => {
                  const v = sigA(k);
                  if (v <= 0) return null;
                  const x = xStem(k);
                  const y = 94 - (v / 1.4) * 64;
                  return (
                    <g key={`pa-${k}`}>
                      <line x1={x} y1={94} x2={x} y2={y} stroke="#1d4ed8" strokeWidth={1.8} />
                      <circle cx={x} cy={y} r={2.6} fill="#1d4ed8" />
                    </g>
                  );
                })}

                {/* PANEL 2: Signal b (blue) + Reversed & Shifted a (red!) */}
                <text x={255} y={125} textAnchor="middle" fontSize={11} fontWeight={800} fill="#1e293b">
                  2. Input Signal b[k] (blue) &amp; {flipKernel1D ? 'Reversed + Shifted a[n−k]' : 'Unflipped + Shifted a'} (red) at n = {shiftN}
                </text>
                <line x1={30} y1={206} x2={492} y2={206} stroke="#94a3b8" strokeWidth={1.1} />
                {/* Highlight shaded overlap bars */}
                {conv1DData.current.overlap.map((ov) => (
                  <rect
                    key={`ov-${ov.k}`}
                    x={xStem(ov.k) - 4}
                    y={136}
                    width={8}
                    height={70}
                    fill="#fef08a"
                    opacity={0.55}
                  />
                ))}
                {/* Blue signal b */}
                {conv1DData.ks.map((k) => {
                  const v = sigB(k);
                  if (v <= 0) return null;
                  const x = xStem(k);
                  const y = 206 - (v / 1.4) * 64;
                  return (
                    <g key={`pb-${k}`}>
                      <line x1={x} y1={206} x2={x} y2={y} stroke="#1d4ed8" strokeWidth={1.7} />
                      <circle cx={x} cy={y} r={2.5} fill="#1d4ed8" />
                    </g>
                  );
                })}
                {/* Red shifted signal a */}
                {conv1DData.ks.map((k) => {
                  const v = flipKernel1D ? sigA(shiftN - k) : sigA(k - shiftN + 10);
                  if (v <= 0) return null;
                  const x = xStem(k) + 1.5;
                  const y = 206 - (v / 1.4) * 64;
                  return (
                    <g key={`pr-${k}`}>
                      <line x1={x} y1={206} x2={x} y2={y} stroke="#dc2626" strokeWidth={2} />
                      <circle cx={x} cy={y} r={2.8} fill="#dc2626" />
                    </g>
                  );
                })}

                {/* PANEL 3: Output Convolution a * b traced up to shiftN! */}
                <text x={255} y={238} textAnchor="middle" fontSize={11} fontWeight={800} fill="#1e293b">
                  3. Output: {flipKernel1D ? 'Convolution a * b' : 'Cross-Correlation a ⊗ b'} (Yellow overlap multiplied &amp; summed!)
                </text>
                <line x1={30} y1={322} x2={492} y2={322} stroke="#94a3b8" strokeWidth={1.1} />
                {conv1DData.curve.map((pt) => {
                  if (pt.n > shiftN || pt.val <= 1e-4) return null;
                  const x = xStem(pt.n);
                  const y = 322 - (pt.val / 6.0) * 72;
                  const isNow = pt.n === shiftN;
                  return (
                    <g key={`po-${pt.n}`}>
                      <line
                        x1={x}
                        y1={322}
                        x2={x}
                        y2={y}
                        stroke={isNow ? '#c2410c' : '#0f172a'}
                        strokeWidth={isNow ? 2.8 : 1.7}
                      />
                      <circle cx={x} cy={y} r={isNow ? 4.2 : 2.5} fill={isNow ? '#c2410c' : '#0f172a'} />
                    </g>
                  );
                })}

                {/* Axis tick labels */}
                {[-10, -5, 0, 5, 10, 15, 20, 25, 30, 35].map((tk) => (
                  <text key={tk} x={xStem(tk)} y={337} fontSize={9.5} fill="#64748b" textAnchor="middle">
                    {tk}
                  </text>
                ))}
              </svg>
            </div>

            <div className="rounded-xl bg-[#eff6ff] border border-[#93c5fd] p-3 text-xs text-stone-700 leading-relaxed">
              <strong>Watch the red ramp enter the blue box!</strong> Because <strong>a</strong> is asymmetric (tall on left,
              short tail on right), flipping it puts the <strong>tallest red bar at the leading edge</strong> — so{' '}
              <MathTex tex="a * b" /> rises steeply at <MathTex tex="n=1..10" /> and decays smoothly at <MathTex tex="n=21..26" /> (just like Slide 14!).
              Click <strong>Cross-Correlation (No Flip)</strong> to see the exact mirror-image shape when you skip the flip!
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: INTERACTIVE ALL-FILTERS PLAYGROUND (LINEAR + NON-LINEAR) + PROS/CONS
         ===================================================================== */}
      {tab === 'playground' && (
        <div className="space-y-6">
          {/* Filter Picker Bar — Grouped clearly into Linear Low-Pass, Non-Linear Low-Pass, High-Pass */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="space-y-2.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-stone-600">
                1. Pick Any Filter From Lecture 04 (All 8 Slide Filters)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {FILTER_CATALOG.map((f) => {
                  const isAct = activeFilter === f.id;
                  const catBadge =
                    f.category === 'Linear Low-Pass'
                      ? 'text-[#15803d]'
                      : f.category === 'Non-Linear Low-Pass'
                        ? 'text-[#7e22ce]'
                        : 'text-[#1d4ed8]';
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setActiveFilter(f.id)}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        isAct
                          ? 'bg-[#fffefb] border-[#c2410c] ring-2 ring-[#c2410c]/20 shadow-sm'
                          : 'bg-[#f8f4ea] border-[#e2d9c5] hover:bg-[#fffefb]'
                      }`}
                    >
                      <div className={`text-[9.5px] font-extrabold uppercase tracking-wide ${catBadge}`}>
                        {f.category}
                      </div>
                      <div className="text-xs font-extrabold text-stone-900 mt-0.5 truncate">{f.name}</div>
                      <div className="text-[10px] text-stone-500">{f.slides}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Noise Injector + Active Filter Parameter Controls */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-[#e5decb]">
              {/* Input Noise Controls */}
              <div className="lg:col-span-6 rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-stone-800">2. Inject Noise Into Input Image</span>
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        { id: 'none', label: 'Clean' },
                        { id: 'gaussian', label: 'Gaussian' },
                        { id: 'salt_pepper', label: 'Salt & Pepper' },
                        { id: 'impulse', label: 'Impulse' },
                      ] as { id: NoiseMode; label: string }[]
                    ).map((nm) => (
                      <button
                        key={nm.id}
                        type="button"
                        onClick={() => setNoiseMode(nm.id)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold border cursor-pointer ${
                          noiseMode === nm.id
                            ? 'bg-[#ffedd5] border-[#c2410c] text-[#c2410c]'
                            : 'bg-[#fffefb] border-[#dcd2bc] text-stone-600'
                        }`}
                      >
                        {nm.label}
                      </button>
                    ))}
                  </div>
                </div>
                <SliderControl
                  label="Noise Strength"
                  value={noiseLevel}
                  min={0}
                  max={60}
                  step={2}
                  accent="translation"
                  onChange={setNoiseLevel}
                />
                <SliderControl
                  label="Red Scanline Row (y)"
                  value={scanlineY}
                  min={8}
                  max={88}
                  step={2}
                  accent="rose"
                  onChange={setScanlineY}
                />
              </div>

              {/* Active Filter Parameter Controls */}
              <div className="lg:col-span-6 rounded-xl bg-[#fffcf2] border border-[#fde68a] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#b45309]">
                    3. Tune Active Filter: {meta.name}
                  </span>
                </div>

                {activeFilter === 'box' && (
                  <SliderControl
                    label="Box Kernel Size (w × w)"
                    value={boxSize}
                    min={3}
                    max={9}
                    step={2}
                    unit=" px"
                    accent="world"
                    onChange={setBoxSize}
                  />
                )}
                {activeFilter === 'gaussian' && (
                  <SliderControl
                    label={<span>Gaussian Scale <MathTex tex="\sigma" /></span>}
                    value={gaussSigma}
                    min={0.5}
                    max={4.0}
                    step={0.1}
                    decimals={1}
                    unit=" px"
                    accent="world"
                    onChange={setGaussSigma}
                  />
                )}
                {activeFilter === 'median' && (
                  <SliderControl
                    label="Median Window Size (w × w)"
                    value={medSize}
                    min={3}
                    max={7}
                    step={2}
                    unit=" px"
                    accent="image"
                    onChange={setMedSize}
                  />
                )}
                {activeFilter === 'bilateral' && (
                  <div className="space-y-2.5">
                    <SliderControl
                      label={<span>Spatial <MathTex tex="\sigma_s" /> (neighborhood radius)</span>}
                      value={bilatSigmaS}
                      min={0.8}
                      max={4.5}
                      step={0.1}
                      decimals={1}
                      unit=" px"
                      accent="world"
                      onChange={setBilatSigmaS}
                    />
                    <SliderControl
                      label={<span>Range <MathTex tex="\sigma_r" /> (brightness tolerance)</span>}
                      value={bilatSigmaR}
                      min={8}
                      max={200}
                      step={4}
                      accent="translation"
                      onChange={setBilatSigmaR}
                      quickButtons={[
                        { label: '25 (Sharp Edges)', value: 25 },
                        { label: '60', value: 60 },
                        { label: '200 (≈ Gaussian)', value: 200 },
                      ]}
                    />
                  </div>
                )}
                {(activeFilter === 'prewitt' || activeFilter === 'sobel' || activeFilter === 'dog') && (
                  <div className="space-y-2.5">
                    {activeFilter === 'dog' && (
                      <SliderControl
                        label={<span>DoG Smoothing Scale <MathTex tex="\sigma" /></span>}
                        value={dogSigma}
                        min={0.6}
                        max={3.5}
                        step={0.1}
                        decimals={1}
                        unit=" px"
                        accent="camera"
                        onChange={setDogSigma}
                      />
                    )}
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="font-bold text-stone-700">Output view:</span>
                      {(
                        [
                          { id: 'mag', label: 'Magnitude ‖∇I‖' },
                          { id: 'gx', label: '∂I/∂x (Vertical Edges)' },
                          { id: 'gy', label: '∂I/∂y (Horizontal Edges)' },
                        ] as { id: DerivView; label: string }[]
                      ).map((dv) => (
                        <button
                          key={dv.id}
                          type="button"
                          onClick={() => setDerivView(dv.id)}
                          className={`px-2 py-0.5 rounded-md font-bold border cursor-pointer ${
                            derivView === dv.id
                              ? 'bg-[#dbeafe] border-[#1d4ed8] text-[#1d4ed8]'
                              : 'bg-[#fffefb] border-[#dcd2bc] text-stone-600'
                          }`}
                        >
                          {dv.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {activeFilter === 'log' && (
                  <SliderControl
                    label={<span>LoG Scale <MathTex tex="\sigma" /></span>}
                    value={logSigma}
                    min={0.6}
                    max={3.5}
                    step={0.1}
                    decimals={1}
                    unit=" px"
                    accent="image"
                    onChange={setLogSigma}
                  />
                )}

                <div className="rounded-lg bg-[#fffefb] border border-[#e5decb] px-2.5 py-1.5 overflow-x-auto">
                  <MathTex tex={meta.formulaTex} />
                </div>
              </div>
            </div>

            {/* Live Input vs Filtered Output + 1D Scanline Profile */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ImagePreviewCanvas
                data={inputImg}
                title={`Input Image (${noiseMode === 'none' ? 'Clean' : noiseMode.replace('_', ' ')})`}
                scanlineY={scanlineY}
              />
              <ImagePreviewCanvas
                data={filteredImg}
                title={`Filtered Output: ${meta.name}`}
                scanlineY={scanlineY}
              />
            </div>

            {/* 1D Scanline Intensity Comparison (like Slides 8 & 42!) */}
            <div className="rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-extrabold text-stone-800">
                  1D Intensity Profile Along Red Scanline (y = {scanlineY})
                </span>
                <div className="flex items-center gap-3 text-[11px] font-bold">
                  <span className="text-stone-400">--- Input (noisy)</span>
                  <span className="text-[#15803d]">━━━ Filtered Output ({meta.name})</span>
                </div>
              </div>
              <svg viewBox="0 0 520 90" className="w-full h-auto rounded border border-[#e5decb]" style={{ backgroundColor: '#fdfbf5' }}>
                <rect x={0} y={0} width={520} height={90} fill="#fdfbf5" />
                <line x1={12} y1={80} x2={508} y2={80} stroke="#e2e8f0" strokeWidth={1} />
                <path
                  d={scanlineBefore
                    .map((v, x) => `${x === 0 ? 'M' : 'L'} ${(12 + (x / (W - 1)) * 496).toFixed(1)} ${(80 - (v / 255) * 68).toFixed(1)}`)
                    .join(' ')}
                  fill="none"
                  stroke="#94a3b8"
                  strokeWidth={1.3}
                  strokeDasharray="3 2"
                />
                <path
                  d={scanlineAfter
                    .map((v, x) => `${x === 0 ? 'M' : 'L'} ${(12 + (x / (W - 1)) * 496).toFixed(1)} ${(80 - (Math.max(0, Math.min(255, v)) / 255) * 68).toFixed(1)}`)
                    .join(' ')}
                  fill="none"
                  stroke="#15803d"
                  strokeWidth={2.2}
                />
              </svg>
            </div>

            {/* Active Filter Pros / Cons / Best Used When Card */}
            <div className="rounded-2xl border border-[#e5decb] bg-[#fbf8f1] p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-extrabold text-stone-900">
                  {meta.name} — Pros, Cons &amp; Best Use
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#b45309] text-[10.5px] font-bold">
                  {meta.category} • {meta.slides}
                </span>
              </div>
              <p className="text-stone-700 leading-relaxed">{meta.plainSummary}</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-3 space-y-1">
                  <div className="font-extrabold text-[#15803d] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Pros
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                    {meta.pros.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl bg-[#fff1f2] border border-[#fda4af] p-3 space-y-1">
                  <div className="font-extrabold text-[#be123c] flex items-center gap-1">
                    <XCircle className="w-3.5 h-3.5" /> Cons
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-stone-700">
                    {meta.cons.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl bg-[#fffcf2] border border-[#fcd34d] p-3 space-y-1">
                  <div className="font-extrabold text-[#b45309] flex items-center gap-1">
                    <Star className="w-3.5 h-3.5" /> Best Used When
                  </div>
                  <p className="text-stone-800 font-medium leading-relaxed">{meta.bestWhen}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Complete Side-by-Side Comparison Table of ALL 8 Slide Filters */}
          <div className="paper-card rounded-2xl p-5 space-y-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
              Master Cheat Sheet · All 8 Filters (Pros, Cons &amp; When to Use Each)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#dfd7c6] text-stone-500">
                    <th className="py-2 pr-3">Filter</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Main Strength (Pro)</th>
                    <th className="py-2 pr-3">Main Weakness (Con)</th>
                    <th className="py-2">Best Used When…</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efe9dc]">
                  {FILTER_CATALOG.map((f) => (
                    <tr
                      key={f.id}
                      onClick={() => setActiveFilter(f.id)}
                      className={`cursor-pointer transition ${
                        activeFilter === f.id ? 'bg-[#fff7ed]' : 'hover:bg-[#f8f4ea]'
                      }`}
                    >
                      <td className="py-2 pr-3 font-extrabold text-stone-900 whitespace-nowrap">{f.name}</td>
                      <td className="py-2 pr-3 whitespace-nowrap text-[11px] font-semibold text-stone-600">
                        {f.category}
                      </td>
                      <td className="py-2 pr-3 text-[#15803d]">{f.pros[0]}</td>
                      <td className="py-2 pr-3 text-[#be123c]">{f.cons[0]}</td>
                      <td className="py-2 text-stone-700">{f.bestWhen}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="text-[11px] text-stone-500">
              Tip: Click any row in the table above to immediately load that filter into the live image sandbox!
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
