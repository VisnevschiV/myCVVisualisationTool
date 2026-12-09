import React from 'react';
import {
  Lightbulb,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Compass,
  Camera,
  Grid3x3,
  Crosshair,
  Sparkles,
} from 'lucide-react';
import { MathTex } from '../components/MathTex';

export type RecapWeek = 1 | 2 | 3 | 4 | 5 | 6;

interface WeeklyQuickRecapProps {
  week: RecapWeek;
  onSelectWeek: (w: RecapWeek) => void;
  onJump: (lecture: 'lec1' | 'lec2' | 'lec3' | 'lec4' | 'lec5' | 'lec6', moduleId: string) => void;
}

interface DecisionRow {
  goal: string;
  useWhat: string;
  giveIt: string;
  getBack: string;
  accent: 'world' | 'camera' | 'image' | 'intrinsics' | 'translation';
  jumpTo?: { lec: 'lec1' | 'lec2' | 'lec3' | 'lec4' | 'lec5' | 'lec6'; mod: string; label: string };
}

interface MixupItem {
  wrong: string;
  right: React.ReactNode;
}

const ACCENT_STYLES: Record<DecisionRow['accent'], { badge: string; border: string; bg: string }> = {
  world: {
    badge: 'bg-[#dcfce7] text-[#15803d] border-[#86efac]',
    border: 'border-[#bbf7d0]',
    bg: 'bg-[#f4fbf6]',
  },
  camera: {
    badge: 'bg-[#dbeafe] text-[#1d4ed8] border-[#93c5fd]',
    border: 'border-[#bfdbfe]',
    bg: 'bg-[#f4f8ff]',
  },
  image: {
    badge: 'bg-[#f3e8ff] text-[#7e22ce] border-[#d8b4fe]',
    border: 'border-[#e9d5ff]',
    bg: 'bg-[#faf5ff]',
  },
  intrinsics: {
    badge: 'bg-[#fef3c7] text-[#b45309] border-[#fcd34d]',
    border: 'border-[#fde68a]',
    bg: 'bg-[#fffcf2]',
  },
  translation: {
    badge: 'bg-[#ffedd5] text-[#c2410c] border-[#fdba74]',
    border: 'border-[#fed7aa]',
    bg: 'bg-[#fff8f1]',
  },
};

export function WeeklyQuickRecap({ week, onSelectWeek, onJump }: WeeklyQuickRecapProps) {
  return (
    <div className="space-y-6">
      {/* Top Banner + Week Switcher */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#92400e] text-xs font-bold">
              <Lightbulb className="w-3.5 h-3.5" />
              Plain-English Cheat Sheet • No Scary Math Walls
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
              Week {week} Quick Recap — Explained Simply
            </h2>
            <p className="text-sm text-stone-600 max-w-2xl leading-relaxed">
              The core ideas, <strong>“If you need X → use Y”</strong> rules, and the exact mix-ups people trip over — written like a friend explaining it over coffee.
            </p>
          </div>

          {/* Fast Switch Between Week 1 / 2 / 3 / 4 / 5 / 6 Recaps */}
          <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#efe8d8] border border-[#dcd2bc] gap-1">
            {([1, 2, 3, 4, 5, 6] as RecapWeek[]).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => onSelectWeek(w)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  week === w
                    ? 'bg-[#fffefb] text-stone-900 shadow-sm border border-[#d6c9ae]'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Week {w}
              </button>
            ))}
          </div>
        </div>
      </div>

      {week === 1 && <Week1RecapBody onJump={onJump} />}
      {week === 2 && <Week2RecapBody onJump={onJump} />}
      {week === 3 && <Week3RecapBody onJump={onJump} />}
      {week === 4 && <Week4RecapBody onJump={onJump} />}
      {week === 5 && <Week5RecapBody onJump={onJump} />}
      {week === 6 && <Week6RecapBody onJump={onJump} />}
    </div>
  );
}

/* ============================================================================
   WEEK 1 — PLAIN ENGLISH RECAP
   ============================================================================ */
function Week1RecapBody({ onJump }: { onJump: WeeklyQuickRecapProps['onJump'] }) {
  const decisions: DecisionRow[] = [
    {
      goal: 'I want to zoom in closer (narrower view) or fit more of the room (wider view)',
      useWhat: 'Change Focal Length (f)',
      giveIt: 'Bigger f (e.g., 100mm) = zoomed in. Smaller f (e.g., 24mm) = wide angle.',
      getBack: 'Objects look bigger or smaller on the screen — your field of view (FOV) changes.',
      accent: 'intrinsics',
      jumpTo: { lec: 'lec1', mod: 'lec1_overview', label: 'Try Focal Length Viewfinder' },
    },
    {
      goal: 'I want a blurry background (portrait look) OR everything sharp from near to far',
      useWhat: 'Change Aperture (f-number N)',
      giveIt: 'Small number (f/1.4) = WIDE hole. Big number (f/16) = TINY pinhole.',
      getBack: 'Wide hole → lots of light + thin sharp zone (blurry background). Tiny hole → less light + huge sharp zone!',
      accent: 'world',
      jumpTo: { lec: 'lec1', mod: 'lec1_overview', label: 'Try Aperture Viewfinder' },
    },
    {
      goal: 'I want to understand the big picture of Weeks 1–3',
      useWhat: 'Follow the 3-Step Robot Vision Story',
      giveIt: 'Wk 1: Camera intuition → Wk 2: 3D world to 2D pixels → Wk 3: 2D pixels back to K and robot pose (R, t).',
      getBack: 'A clear map of how every formula connects to making a robot see!',
      accent: 'camera',
      jumpTo: { lec: 'lec1', mod: 'lec1_overview', label: 'Open Course Roadmap' },
    },
  ];

  const mixups: MixupItem[] = [
    {
      wrong: '“A bigger f-number like f/16 means a bigger hole in the lens.”',
      right: (
        <>
          <strong>It’s backwards!</strong> The hole width is <MathTex tex="L = f / N" />. Dividing by 16 gives a{' '}
          <strong>tiny</strong> hole, while dividing by 1.4 gives a <strong>huge</strong> hole.
        </>
      ),
    },
    {
      wrong: '“One normal photo is enough to measure exact 3D distance.”',
      right: (
        <>
          <strong>Nope — scale is lost in one flat photo!</strong> A toy car held 20 cm from your eye looks the exact same
          size as a real car 20 meters away. To get depth, you need a known object size, two cameras (stereo), or camera motion.
        </>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1-Sentence Big Picture */}
      <div className="rounded-2xl border border-[#fcd34d] bg-[#fffcf2] p-5 space-y-2">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#b45309]">
          The 1-Sentence Big Picture
        </div>
        <p className="text-base font-bold text-stone-900 leading-snug">
          A robot indoors has no GPS — it only has a camera, so our whole mission is turning flat 2D photos into 3D
          knowledge of the world and figuring out where the robot is!
        </p>
        <p className="text-xs text-stone-600 leading-relaxed">
          Think of a camera like a human eye: the <strong>lens</strong> bends light so things aren’t a blurry mess, the{' '}
          <strong>aperture</strong> is like your pupil opening wide in the dark or squinting in the sun, and the{' '}
          <strong>sensor</strong> is the back of your eye turning light into colored pixels.
        </p>
      </div>

      {/* Simple 3-Week Story Strip */}
      <div className="paper-card rounded-2xl p-5 space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-stone-500">
          How Weeks 1, 2, and 3 Fit Together (In Plain Words)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-[#fffcf2] border border-[#fde68a] p-3.5 space-y-1">
            <div className="font-extrabold text-[#b45309]">Week 1 · The Eye</div>
            <p className="text-stone-700 leading-relaxed">
              Learn what a camera physically does: zooming (<strong>focal length</strong>) and opening/closing the eye (<strong>aperture</strong>).
            </p>
          </div>
          <div className="rounded-xl bg-[#f4f8ff] border border-[#bfdbfe] p-3.5 space-y-1">
            <div className="font-extrabold text-[#1d4ed8]">Week 2 · Forward (3D → 2D)</div>
            <p className="text-stone-700 leading-relaxed">
              If I know where the camera is (<strong>R, t</strong>) and its inside settings (<strong>K</strong>), where does a 3D point land on the screen?
            </p>
          </div>
          <div className="rounded-xl bg-[#f4fbf6] border border-[#bbf7d0] p-3.5 space-y-1">
            <div className="font-extrabold text-[#15803d]">Week 3 · Backwards (2D → K, R, t)</div>
            <p className="text-stone-700 leading-relaxed">
              Look at photos to figure out the camera’s inside settings (<strong>Calibration → K</strong>) OR where the robot is standing (<strong>Localization → R, t</strong>).
            </p>
          </div>
        </div>
      </div>

      <DecisionCards title="If You Want X → Change Y" rows={decisions} onJump={onJump} />
      <MixupCards items={mixups} />
    </div>
  );
}

/* ============================================================================
   WEEK 2 — PLAIN ENGLISH RECAP
   ============================================================================ */
function Week2RecapBody({ onJump }: { onJump: WeeklyQuickRecapProps['onJump'] }) {
  const decisions: DecisionRow[] = [
    {
      goal: 'I have a 3D point in the room (World) and want it from the camera’s point of view',
      useWhat: 'Extrinsics: R and t (T_CW)',
      giveIt: 'World point P_W, plus camera rotation R_CW and shift t_CW.',
      getBack: 'Camera coordinates P_C = R_CW P_W + t_CW (now Z_C tells you how far in front of the lens it is!).',
      accent: 'translation',
      jumpTo: { lec: 'lec2', mod: 'extrinsics', label: 'Open Figure 8 (R & t) Lab' },
    },
    {
      goal: 'I have a 3D point in front of the camera (P_C) and want its 2D pixel (u, v)',
      useWhat: 'Divide by Z_C, then multiply by K',
      giveIt: 'Camera 3D point (X_C, Y_C, Z_C) and the camera’s intrinsic matrix K.',
      getBack: 'First squash 3D onto a flat sheet: (X_C/Z_C, Y_C/Z_C). Then K stretches it into pixels (u, v)!',
      accent: 'intrinsics',
      jumpTo: { lec: 'lec2', mod: 'intrinsics', label: 'Open World ↔ Cam ↔ Pixel Lab' },
    },
    {
      goal: 'I clicked a 2D pixel (u, v) and want to go BACK into 3D space',
      useWhat: 'Back-projection with K⁻¹ (+ depth Z_C)',
      giveIt: 'Pixel [u, v, 1]ᵀ and K⁻¹. That gives a 3D laser ray. Add depth Z_C to pick one exact 3D dot!',
      getBack: 'A 3D point P_C = Z_C · K⁻¹ [u, v, 1]ᵀ along that ray.',
      accent: 'image',
      jumpTo: { lec: 'lec2', mod: 'intrinsics', label: 'Drag Point Along Ray' },
    },
    {
      goal: 'Straight walls look curved like a barrel or fisheye bowl',
      useWhat: 'Radial Distortion (k₁, k₂)',
      giveIt: 'Normalized coords (x̄, ȳ) before K, plus lens distortion coefficients k₁, k₂.',
      getBack: 'Corrected straight lines! Remember: distortion bends light on the flat normalized plane, BEFORE pixel scaling K.',
      accent: 'image',
      jumpTo: { lec: 'lec2', mod: 'distortion', label: 'Open Radial Distortion Lab' },
    },
    {
      goal: 'I want to know which objects look sharp vs. blurry on the sensor',
      useWhat: 'Thin-Lens Equation & Blur Circle (DoF)',
      giveIt: 'Focal length f, aperture opening L, where the sensor sits, and object distance Z.',
      getBack: 'Sharpness zone (Depth of Field) — objects inside the zone look crisp, objects outside turn into fuzzy circles.',
      accent: 'world',
      jumpTo: { lec: 'lec2', mod: 'optics', label: 'Open Person & Tree Lens Lab' },
    },
  ];

  const mixups: MixupItem[] = [
    {
      wrong: '“The translation vector t_CW is just where the camera is sitting in the world.”',
      right: (
        <>
          <strong>Easy trap!</strong> <MathTex tex="t_{CW} = -R_{CW} C_W" />. Think of it as the orange arrow from the{' '}
          <strong>camera origin → world origin</strong>, measured using the <em>camera’s</em> tilted ruler!
        </>
      ),
    },
    {
      wrong: '“If I double the photo resolution (e.g., 640×480 → 1280×960) on the same sensor, FOV changes.”',
      right: (
        <>
          <strong>Nope!</strong> You are still looking through the exact same window (same physical sensor &amp; lens), so{' '}
          <strong>FOV stays identical</strong> — only the pixel entries in <MathTex tex="K" /> (<MathTex tex="f_x, f_y, c_x, c_y" />) double!
        </>
      ),
    },
    {
      wrong: '“To move a pixel from Camera A to Camera B, I ALWAYS need to know depth Z.”',
      right: (
        <>
          <strong>Only if the camera moved (translated)!</strong> If you stand in the exact same spot and just{' '}
          <strong>rotate</strong> the camera (pure rotation, <MathTex tex="t = 0" />), depth cancels out completely:{' '}
          <MathTex tex="p_B \sim K_B R_{BA} K_A^{-1} p_A" />.
        </>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1-Sentence Big Picture */}
      <div className="rounded-2xl border border-[#93c5fd] bg-[#f4f8ff] p-5 space-y-2">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1d4ed8]">
          The 1-Sentence Big Picture
        </div>
        <p className="text-base font-bold text-stone-900 leading-snug">
          Week 2 is a 3-step factory line that takes a 3D point in the room and tells you which exact pixel lights up on
          your camera screen.
        </p>
        <div className="pt-1 flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="px-2.5 py-1 rounded-lg bg-[#dcfce7] text-[#15803d] border border-[#86efac]">
            1. Room point (P_W)
          </span>
          <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
          <span className="px-2.5 py-1 rounded-lg bg-[#dbeafe] text-[#1d4ed8] border border-[#93c5fd]">
            2. Rotate &amp; Shift (R, t) → Camera view (P_C)
          </span>
          <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
          <span className="px-2.5 py-1 rounded-lg bg-[#f3e8ff] text-[#7e22ce] border border-[#d8b4fe]">
            3. Divide by depth Z_C (squash!)
          </span>
          <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
          <span className="px-2.5 py-1 rounded-lg bg-[#fef3c7] text-[#b45309] border border-[#fcd34d]">
            4. Multiply by K → Pixel (u, v)
          </span>
        </div>
      </div>

      {/* Plain-English Guide to the Big Letters */}
      <div className="paper-card rounded-2xl p-5 space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-stone-500">
          What Each Matrix Actually Means (Zero Jargon)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-[#f4f8ff] border border-[#bfdbfe] p-3.5 space-y-1">
            <div className="font-extrabold text-[#1d4ed8] flex items-center gap-1.5">
              <Compass className="w-4 h-4" /> R (Rotation) = Head Tilt
            </div>
            <p className="text-stone-700 leading-relaxed">
              Which way the camera is pointed. Secret trick: <strong>each column of R_CW</strong> is just where one room
              arrow (X, Y, or Z) points when you look through the camera!
            </p>
          </div>
          <div className="rounded-xl bg-[#fff8f1] border border-[#fed7aa] p-3.5 space-y-1">
            <div className="font-extrabold text-[#c2410c] flex items-center gap-1.5">
              <ArrowRight className="w-4 h-4" /> t (Translation) = Step Shift
            </div>
            <p className="text-stone-700 leading-relaxed">
              The arrow starting at the <strong>camera</strong> and pointing to the <strong>world origin</strong>, written
              in the camera’s own coordinate axes. Together, <MathTex tex="[R \mid t]" /> are called <strong>Extrinsics</strong> (outside the camera).
            </p>
          </div>
          <div className="rounded-xl bg-[#fffcf2] border border-[#fde68a] p-3.5 space-y-1">
            <div className="font-extrabold text-[#b45309] flex items-center gap-1.5">
              <Camera className="w-4 h-4" /> K (Intrinsics) = Inside Recipe
            </div>
            <p className="text-stone-700 leading-relaxed">
              How zoomed-in the lens is (<MathTex tex="f_x, f_y" />) and where the center pixel sits (<MathTex tex="c_x, c_y" />).
              Walking around with the camera <strong>never changes K</strong>!
            </p>
          </div>
        </div>
      </div>

      <DecisionCards title="If You Need X → Use Y (Week 2)" rows={decisions} onJump={onJump} />
      <MixupCards items={mixups} />
    </div>
  );
}

/* ============================================================================
   WEEK 3 — PLAIN ENGLISH RECAP (Directly inspired by user's calibration/PnP recap!)
   ============================================================================ */
function Week3RecapBody({ onJump }: { onJump: WeeklyQuickRecapProps['onJump'] }) {
  const decisions: DecisionRow[] = [
    {
      goal: 'I need K (Camera Calibration) — and I want the EASIEST real-world setup',
      useWhat: 'Zhang’s Method (Flat Checkerboard)',
      giveIt: 'Print a flat checkerboard and take several TILTED photos. Each photo needs ≥ 4 well-arranged coplanar points to get its homography Hᵢ.',
      getBack: 'One shared K (from combining multiple Hᵢ’s), PLUS the pose (Rᵢ, tᵢ) of every photo!',
      accent: 'intrinsics',
      jumpTo: { lec: 'lec3', mod: 'l3_dlt', label: 'Open Zhang & H₁,H₂,H₃ Lab' },
    },
    {
      goal: 'I need K (Camera Calibration) — from just ONE single photo',
      useWhat: '3D DLT Calibration (Tsai-style 3D rig)',
      giveIt: 'A known 3D object (like a 3D cube/rig — NOT flat!) with ≥ 6 non-coplanar 3D points in one photo.',
      getBack: 'A 3×4 matrix M = K[R|t], which you split apart (RQ factorization) to recover K, R, and t.',
      accent: 'world',
      jumpTo: { lec: 'lec3', mod: 'l3_dlt', label: 'Open Tsai 3D DLT Lab' },
    },
    {
      goal: 'I ALREADY know K, and I want to know WHERE my camera is (Localization: R, t)',
      useWhat: 'PnP (P3P / P4P / EPnP) — Best Choice!',
      giveIt: 'Known K + known 3D landmarks in the world + their observed 2D pixels.',
      getBack: 'Camera pose (R, t)! P3P uses 3 points (up to 4 guesses); a 4th suitable point usually picks the 1 winner. EPnP is a fast solver for any n ≥ 4 points!',
      accent: 'camera',
      jumpTo: { lec: 'lec3', mod: 'l3_pnp', label: 'Open PnP / P3P / EPnP Lab' },
    },
    {
      goal: 'I ALREADY know K, and I want to find (R, t) using simple linear equations (DLT)',
      useWhat: 'DLT for Localization (K⁻¹ → DLT)',
      giveIt: 'Strip K off the pixels first (K⁻¹[u,v,1]ᵀ → normalized coords), then feed ≥ 6 non-coplanar 3D points into linear DLT.',
      getBack: '[R|t] up to scale (then enforce a clean valid rotation matrix). Simple, but needs ≥ 6 points instead of 3–4!',
      accent: 'translation',
      jumpTo: { lec: 'lec3', mod: 'l3_pnp', label: 'Compare EPnP vs DLT' },
    },
    {
      goal: 'My linear DLT / Zhang / PnP estimate has small noise — I want it super accurate',
      useWhat: 'Non-Linear Refinement (Levenberg–Marquardt)',
      giveIt: 'Your starting guess (from DLT / Zhang / PnP) + the measured pixels.',
      getBack: 'Minimizes Reprojection Error (distance in pixels between measured dots and predicted dots) until the orange arrows shrink to ~0!',
      accent: 'translation',
      jumpTo: { lec: 'lec3', mod: 'l3_reproj', label: 'Open Reprojection & LM Lab' },
    },
    {
      goal: 'My camera is a wide fisheye or 360° mirror lens (FOV > 180°)',
      useWhat: 'Omnidirectional Model (OCamCalib / Unit Sphere)',
      giveIt: 'Pixel radius ρ from the image center + polynomial g(ρ) (instead of pinhole tan θ, which blows up at 90°!).',
      getBack: 'Clean 3D unit rays pointing all the way around (even behind the camera!).',
      accent: 'image',
      jumpTo: { lec: 'lec3', mod: 'l3_omni', label: 'Open Omnidirectional Lab' },
    },
  ];

  const mixups: MixupItem[] = [
    {
      wrong: '“Zhang needs 6 non-coplanar points, and Tsai (3D DLT) needs 4 coplanar points.”',
      right: (
        <>
          <strong>Don’t swap these!</strong>{' '}
          <strong className="text-[#b45309]">Zhang</strong> = flat paper checkerboard ={' '}
          <strong>≥ 4 coplanar points per view</strong> (across several tilted views) → easier day-to-day!{' '}
          <strong className="text-[#15803d]">3D DLT (Tsai)</strong> = 3D rig ={' '}
          <strong>≥ 6 non-coplanar 3D points</strong> in one view (even 5 flat + 1 off-plane fails!).
        </>
      ),
    },
    {
      wrong: '“EPnP just means PnP whenever n > 3.”',
      right: (
        <>
          Close on the point count (<MathTex tex="n \ge 4" />), but know the difference:{' '}
          <strong>PnP</strong> (“Perspective-<em>n</em>-Point”) is the <strong>name of the problem</strong> (find pose from{' '}
          <em>n</em> matches with known <MathTex tex="K" />). <strong>EPnP</strong> (“Efficient PnP”) is one specific fast{' '}
          <strong>algorithm</strong> you can pick to solve PnP when <MathTex tex="n \ge 4" /> (e.g., 4, 10, or 100 points!).
        </>
      ),
    },
    {
      wrong: '“P4P always guarantees a unique solution.”',
      right: (
        <>
          Use careful exam phrasing: P3P (3 points) gives up to 4 candidate poses; a{' '}
          <strong>4th suitable point usually resolves the ambiguity</strong> (degenerate layouts like collinear points can still break uniqueness).
        </>
      ),
    },
    {
      wrong: '“DLT is only Tsai calibration — how can it do localization?”',
      right: (
        <>
          <strong>DLT is just a linear-algebra hammer!</strong> For <em>calibration</em>, <MathTex tex="K" /> is unknown so DLT solves{' '}
          <MathTex tex="M = K[R\mid t]" />. For <em>localization</em>, <MathTex tex="K" /> is known: multiply pixels by{' '}
          <MathTex tex="K^{-1}" /> first to remove intrinsics, then run the exact same DLT to get{' '}
          <MathTex tex="[R\mid t]" /> (needs ≥ 6 non-coplanar points, then project <MathTex tex="R" /> onto a valid rotation).
        </>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1-Sentence Big Picture: THE TWO BIG JOBS */}
      <div className="rounded-2xl border border-[#86efac] bg-[#f4fbf6] p-5 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803d]">
          The 1-Sentence Big Picture — Split Week 3 Into Two Jobs!
        </div>
        <p className="text-base font-bold text-stone-900 leading-snug">
          Everything in Week 3 boils down to one simple question: <em>Do you already know K, or are you trying to find K?</em>
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="rounded-xl bg-[#fffefb] border-2 border-[#fcd34d] p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-[#b45309] flex items-center gap-1.5">
                <Grid3x3 className="w-4 h-4" /> Job 1: Camera Calibration
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#b45309] text-[10px] font-bold">
                K is UNKNOWN
              </span>
            </div>
            <p className="text-xs text-stone-700 leading-relaxed">
              <strong>Goal:</strong> Find the camera’s inside recipe <strong>K</strong> (and you also get <strong>R, t</strong> along the way).
            </p>
            <p className="text-xs text-stone-600 leading-relaxed">
              <strong>Pick your path:</strong> Print a flat checkerboard &amp; tilt it a few times (<strong>Zhang</strong> — easiest!) OR photograph a known 3D rig once (<strong>3D DLT / Tsai</strong>).
            </p>
          </div>

          <div className="rounded-xl bg-[#fffefb] border-2 border-[#93c5fd] p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-[#1d4ed8] flex items-center gap-1.5">
                <Crosshair className="w-4 h-4" /> Job 2: Camera Localization
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#dbeafe] text-[#1d4ed8] text-[10px] font-bold">
                K is KNOWN
              </span>
            </div>
            <p className="text-xs text-stone-700 leading-relaxed">
              <strong>Goal:</strong> You already calibrated the camera — now find <strong>where it is standing &amp; looking (R, t)</strong>!
            </p>
            <p className="text-xs text-stone-600 leading-relaxed">
              <strong>Pick your path:</strong> Dedicated <strong>PnP</strong> solvers (P3P + 4th point, or <strong>EPnP</strong> for 4+ points — fewest points needed!) OR remove K with <MathTex tex="K^{-1}" /> and reuse <strong>DLT</strong> (needs 6+ non-coplanar points).
            </p>
          </div>
        </div>
      </div>

      {/* Super-Clear Pipeline Visual: How DLT fits into Localization! */}
      <div className="paper-card rounded-2xl p-5 space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-stone-500">
          How DLT Fits Into Localization (In One Line!)
        </div>
        <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3.5 overflow-x-auto">
          <MathTex
            tex="\underbrace{\textcolor{#7e22ce}{[u,v,1]^T}}_{\text{pixel}} \;\xrightarrow{\;\textcolor{#b45309}{K^{-1}}\;}\; \underbrace{\textcolor{#9333ea}{\text{normalized coords}}}_{\text{intrinsics removed}} \;\xrightarrow{\;\text{DLT + known 3D pts}\;}\; \underbrace{[\textcolor{#1d4ed8}{R} \mid \textcolor{#c2410c}{t}]\text{ up to scale}}_{\text{then enforce valid } R}"
            display
          />
        </div>
        <p className="text-xs text-stone-600 leading-relaxed">
          Because standard 3D DLT initially treats all entries of <MathTex tex="[R \mid t]" /> as free numbers (ignoring that{' '}
          <MathTex tex="R" /> must be a rigid rotation), it still needs <strong>≥ 6 non-coplanar 3D points</strong>. Dedicated{' '}
          <strong>PnP</strong> solvers (P3P, EPnP) use rigid-body geometry directly, so they only need <strong>3–4 points</strong>!
        </p>
      </div>

      {/* Side-by-Side Comparison: Zhang vs 3D DLT vs PnP */}
      <div className="paper-card rounded-2xl p-5 space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-stone-500">
          Cheat-Sheet Table · Zhang vs. 3D DLT (Tsai) vs. PnP
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#dfd7c6] text-stone-500">
                <th className="py-2 pr-3">Method</th>
                <th className="py-2 pr-3">What you give it</th>
                <th className="py-2 pr-3">What you get</th>
                <th className="py-2">Day-to-day vibe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efe9dc]">
              <tr className="bg-[#fffcf2]">
                <td className="py-2.5 pr-3 font-extrabold text-[#b45309]">Zhang Calibration</td>
                <td className="py-2.5 pr-3">Several tilted views of a <strong>flat checkerboard</strong> (≥ 4 coplanar pts per view → <MathTex tex="H_i" />).</td>
                <td className="py-2.5 pr-3">One shared <strong>K</strong> + pose (<MathTex tex="R_i, t_i" />) for each photo.</td>
                <td className="py-2.5 font-semibold text-[#15803d]">★ Easiest! Just print paper.</td>
              </tr>
              <tr className="bg-[#f4fbf6]">
                <td className="py-2.5 pr-3 font-extrabold text-[#15803d]">3D DLT (Tsai)</td>
                <td className="py-2.5 pr-3"><strong>One photo</strong> of ≥ 6 well-arranged <strong>3D non-coplanar</strong> points.</td>
                <td className="py-2.5 pr-3"><MathTex tex="M = K[R\mid t]" /> → decompose to get <strong>K, R, t</strong>.</td>
                <td className="py-2.5 text-stone-600">Needs an accurate 3D rig.</td>
              </tr>
              <tr className="bg-[#f4f8ff]">
                <td className="py-2.5 pr-3 font-extrabold text-[#1d4ed8]">PnP Localization</td>
                <td className="py-2.5 pr-3"><strong>Known K</strong> + known 3D points + 2D pixels (P3P: 3 pts; +4th resolves; EPnP: ≥ 4 pts).</td>
                <td className="py-2.5 pr-3">Camera pose (<strong>R, t</strong>).</td>
                <td className="py-2.5 font-semibold text-[#1d4ed8]">★ Go-to for robot pose!</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Official Week 3 Slide Summary — All 8 Things to Remember in Plain English */}
      <div className="paper-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
            Slide Summary Checklist · All 8 Things to Remember (In Plain Words)
          </div>
          <span className="text-[11px] font-semibold text-stone-500">
            Matches your Week 3 slides 1-for-1
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          {[
            {
              num: '1',
              title: 'Calibration from 3D objects (DLT)',
              plain:
                'Take 1 photo of a known 3D rig (≥ 6 non-coplanar points) → solve linear Q·M = 0 via SVD → split M = K[R|t] into K, R, t.',
              mod: 'l3_dlt',
              btn: 'Tsai 3D DLT',
            },
            {
              num: '2',
              title: 'Calibration from planar grids (Zhang + Homography DLT)',
              plain:
                'Print a flat checkerboard (Z_W = 0). Each tilted view gives a 3×3 homography Hᵢ (≥ 4 coplanar pts via DLT). Stack several Hᵢ’s to solve shared K!',
              mod: 'l3_dlt',
              btn: 'Zhang Hᵢ → K',
            },
            {
              num: '3',
              title: 'Reprojection Error & Non-Linear Optimization',
              plain:
                'Linear DLT has small noise and ignores lens distortion. Levenberg–Marquardt nudges K, R, t, and k₁ until predicted pixels land right on top of measured pixels.',
              mod: 'l3_reproj',
              btn: 'Reprojection & LM',
            },
            {
              num: '4',
              title: 'P3P Algorithm',
              plain:
                'Know K + 3 3D-2D matches? Use the Law of Cosines on the 3 camera rays → quartic equation → up to 4 pose guesses. A 4th point usually picks the 1 right pose!',
              mod: 'l3_pnp',
              btn: 'P3P Lab',
            },
            {
              num: '5',
              title: 'DLT vs. EPnP Comparison',
              plain:
                'Both find pose (R, t) when K is known! DLT strips K⁻¹ and needs ≥ 6 non-coplanar points. EPnP uses 4 virtual control points, works from n ≥ 4 (even planar!), and runs in O(n) time.',
              mod: 'l3_pnp',
              btn: 'DLT vs EPnP',
            },
            {
              num: '6',
              title: 'Omnidirectional Cameras',
              plain:
                'Normal pinhole cameras break at 90° (tan 90° = ∞). Fisheye lenses and catadioptric (lens + curved mirror) cameras let a robot see > 180° — even behind itself!',
              mod: 'l3_omni',
              btn: 'Omni Lab',
            },
            {
              num: '7',
              title: 'Central vs. Non-Central Projection',
              plain:
                'Central = every incoming light ray passes through ONE single meeting point (single effective viewpoint: pinhole, hyperbolic mirror + perspective lens, parabolic mirror + orthographic lens). Non-central = rays do NOT meet at one point (e.g., spherical mirror + perspective lens) → much harder math!',
              mod: 'l3_omni',
              btn: 'Central Mirrors',
            },
            {
              num: '8',
              title: 'Unified (Spherical) Model',
              plain:
                'Instead of projecting onto a flat sheet (which fails at 90°), map EVERY pixel onto a 3D ray on the Unit Sphere (or polynomial g(ρ) in OCamCalib). One unified model handles pinhole, fisheye, AND central 360° mirrors seamlessly!',
              mod: 'l3_omni',
              btn: 'Unit Sphere & g(ρ)',
            },
          ].map((item) => (
            <div
              key={item.num}
              className="rounded-xl border border-[#e5decb] bg-[#fbf8f1] p-3 flex flex-col justify-between gap-2"
            >
              <div className="space-y-1">
                <div className="font-extrabold text-stone-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#b45309] text-[10px] inline-flex items-center justify-center shrink-0">
                    {item.num}
                  </span>
                  <span>{item.title}</span>
                </div>
                <p className="text-stone-700 leading-relaxed">{item.plain}</p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onJump('lec3', item.mod)}
                  className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#1d4ed8] hover:text-[#1e40af] cursor-pointer"
                >
                  Open {item.btn} <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Bonus Note on Homography & Parallel Lines */}
      <div className="rounded-xl bg-[#fff8f1] border border-[#fed7aa] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="space-y-0.5 max-w-2xl">
          <div className="font-extrabold text-[#c2410c] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Quick Bonus Rule: Homography H &amp; Parallel Lines
          </div>
          <p className="text-stone-700">
            A planar homography <MathTex tex="H" /> keeps ALL parallel lines parallel <strong>if and only if</strong> its
            bottom-left two entries are zero: <MathTex tex="h_{31} = h_{32} = 0" /> (turning <MathTex tex="H" /> into an{' '}
            <strong>affine</strong> map — no perspective tilt!).
          </p>
        </div>
        <button
          type="button"
          onClick={() => onJump('lec3', 'l3_dlt')}
          className="px-3 py-1.5 rounded-lg bg-[#fffefb] hover:bg-[#ffedd5] border border-[#fdba74] text-[#c2410c] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
        >
          See Parallel Lines Lab <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <DecisionCards title="If You Need X → Use Y (Week 3)" rows={decisions} onJump={onJump} />
      <MixupCards items={mixups} />
    </div>
  );
}

/* ============================================================================
   WEEK 4 — PLAIN ENGLISH RECAP (Image Filtering & Edge Detection)
   ============================================================================ */
function Week4RecapBody({ onJump }: { onJump: WeeklyQuickRecapProps['onJump'] }) {
  const decisions: DecisionRow[] = [
    {
      goal: 'My photo has grainy Gaussian noise (low-light static) and I want clean smoothing',
      useWhat: 'Gaussian Filter (Linear Low-Pass)',
      giveIt: 'Choose smoothing scale σ and kernel size ≥ 6σ (so the bell doesn’t get chopped off!), normalized to sum to 1.',
      getBack: 'Smooth denoising WITHOUT box-filter aliasing — plus it’s separable (2w ops/px instead of w²)!',
      accent: 'world',
      jumpTo: { lec: 'lec4', mod: 'l4_linear', label: 'Open Convolution & Gaussian Lab' },
    },
    {
      goal: 'My photo has random black/white dots (Salt & Pepper or Impulse noise)',
      useWhat: 'Median Filter (Non-Linear)',
      giveIt: 'A small window (e.g. 3×3) around each pixel — sort the 9 numbers and pick the middle one!',
      getBack: 'Spikes vanish completely AND strong edges stay sharp! (Caveat: less effective on Gaussian noise & can eat tiny details.)',
      accent: 'image',
      jumpTo: { lec: 'lec4', mod: 'l4_nonlinear', label: 'Open Median Filter Lab' },
    },
    {
      goal: 'I want to smooth Gaussian noise WITHOUT blurring sharp object edges!',
      useWhat: 'Bilateral Filter (Spatial × Range)',
      giveIt: 'Spatial scale σ_s (how far to look) AND range scale σ_r (how similar brightness must be).',
      getBack: 'Smooths flat surfaces while slicing its kernel off at bright-to-dark cliffs so edges stay razor-sharp!',
      accent: 'translation',
      jumpTo: { lec: 'lec4', mod: 'l4_nonlinear', label: 'Open Bilateral Filter Lab' },
    },
    {
      goal: 'I want to find crisp 1-pixel object outlines (Edges) in a noisy photo',
      useWhat: 'Canny Edge Detector (DoG + Threshold + NMS)',
      giveIt: 'Grayscale image + Gaussian scale σ (kills noise/fine texture) + gradient threshold T.',
      getBack: 'Clean 1-pixel contours! Uses Derivative of Gaussian for ‖∇I‖, then Non-Maxima Suppression (NMS) to thin thick bands.',
      accent: 'camera',
      jumpTo: { lec: 'lec4', mod: 'l4_edges', label: 'Open Canny & NMS Lab' },
    },
    {
      goal: 'I want to find edges in ALL directions at once with a single filter',
      useWhat: 'Laplacian of Gaussian (LoG: ∇²G_σ)',
      giveIt: 'One circularly symmetric 2nd-derivative kernel (like [0,1,0; 1,-4,1; 0,1,0]).',
      getBack: 'Edges show up right at the ZERO-CROSSINGS (where the filtered signal flips sign)!',
      accent: 'image',
      jumpTo: { lec: 'lec4', mod: 'l4_edges', label: 'Open DoG & LoG Lab' },
    },
    {
      goal: 'My filter window hangs off the edge of the image — what do I put in the empty slots?',
      useWhat: 'Boundary Padding (Reflect / Copy / Wrap / Zero)',
      giveIt: 'Pick Zero (black, fast but darkens border), Wrap (periodic), Copy Edge (clamp), or Reflect (mirror — smoothest!).',
      getBack: 'Clean output right up to the border pixels without crashing or losing image size.',
      accent: 'intrinsics',
      jumpTo: { lec: 'lec4', mod: 'l4_linear', label: 'Try All 4 Padding Modes' },
    },
  ];

  const mixups: MixupItem[] = [
    {
      wrong: '“Convolution and cross-correlation always give the same result.”',
      right: (
        <>
          <strong>Only for symmetric kernels</strong> (like Box or Gaussian)! Convolution flips the kernel <strong>180°</strong> first, which gives it <strong>associativity &amp; commutativity</strong>. Cross-correlation does NOT flip, so asymmetric kernels (like Sobel) flip sign!
        </>
      ),
    },
    {
      wrong: '“A bigger σ with the same tiny 10×10 kernel gives a better Gaussian blur.”',
      right: (
        <>
          <strong>Trap (Slide 29)!</strong> If <MathTex tex="2\sigma" /> is close to the kernel width (e.g., <MathTex tex="\sigma=5" /> in <MathTex tex="10\times 10" />), you chop off the bell’s tails — turning it box-like and causing aliasing! Grow the kernel to <MathTex tex="\approx 6\sigma" /> (e.g., <MathTex tex="30\times 30" />) and normalize weights to sum to 1.
        </>
      ),
    },
    {
      wrong: '“To find edges, just run [−1, 0, 1] directly on the raw camera image.”',
      right: (
        <>
          <strong>Noise explodes!</strong> Taking a raw derivative amplifies tiny pixel noise into giant false spikes. Always <strong>smooth with a Gaussian first</strong> — or better yet, convolve ONCE with <MathTex tex="\partial G_\sigma / \partial x" /> using the differentiation property of convolution!
        </>
      ),
    },
    {
      wrong: '“Smoothing filters and derivative filters both sum to 1.”',
      right: (
        <>
          <strong>Opposite rules (Slide 67)!</strong>{' '}
          <strong className="text-[#15803d]">Smoothing (low-pass)</strong> = all positive, <strong>sums to 1</strong> (keeps flat brightness unchanged).{' '}
          <strong className="text-[#c2410c]">Derivative (high-pass)</strong> = opposite signs (+/−), <strong>sums to 0</strong> (gives zero on flat regions!).
        </>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1-Sentence Big Picture */}
      <div className="rounded-2xl border border-[#86efac] bg-[#f4fbf6] p-5 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803d]">
          The 1-Sentence Big Picture — Two Jobs of Image Filtering!
        </div>
        <p className="text-base font-bold text-stone-900 leading-snug">
          Filtering means sliding a small recipe window over every pixel — either to <strong>smooth away noise (Low-Pass)</strong> or to <strong>spot sharp jumps &amp; object outlines (High-Pass / Edges)</strong>!
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="rounded-xl bg-[#fffefb] border-2 border-[#86efac] p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-[#15803d]">Job 1: Smoothing (Low-Pass)</span>
              <span className="px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#15803d] text-[10px] font-bold">
                Σ weights = 1
              </span>
            </div>
            <p className="text-xs text-stone-700 leading-relaxed">
              <strong>Linear:</strong> Box (uniform, causes aliasing) &amp; <strong>Gaussian</strong> (smooth bell, separable <MathTex tex="w^2 \to 2w" />).
            </p>
            <p className="text-xs text-stone-600 leading-relaxed">
              <strong>Non-linear:</strong> <strong>Median</strong> (kills salt &amp; pepper spikes!) &amp; <strong>Bilateral</strong> (smooths Gaussian noise without blurring sharp edges!).
            </p>
          </div>

          <div className="rounded-xl bg-[#fffefb] border-2 border-[#93c5fd] p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-[#1d4ed8]">Job 2: Edge Detection (High-Pass)</span>
              <span className="px-2 py-0.5 rounded-full bg-[#dbeafe] text-[#1d4ed8] text-[10px] font-bold">
                Σ weights = 0
              </span>
            </div>
            <p className="text-xs text-stone-700 leading-relaxed">
              Edges are steep intensity cliffs → find peaks of 1st derivative (<strong>Prewitt, Sobel, DoG</strong>) or zero-crossings of 2nd derivative (<strong>LoG</strong>).
            </p>
            <p className="text-xs text-stone-600 leading-relaxed">
              <strong>Canny</strong> = Grayscale → DoG <MathTex tex="\|\nabla I\|" /> → Threshold → <strong>Non-Maxima Suppression</strong> (1-px thin edges!).
            </p>
          </div>
        </div>
      </div>

      {/* Official Slide 78 Summary Checklist — All 11 Things to Remember */}
      <div className="paper-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
            Slide 78 Summary Checklist · All 11 Things to Remember (Plain English)
          </div>
          <span className="text-[11px] font-semibold text-stone-500">
            Matches Lecture 04 Slide 78 1-for-1
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          {[
            { num: '1', title: 'Image filtering (why?)', plain: 'Accept or reject frequency components: low-pass smooths noise, high-pass highlights contours/edges.', mod: 'l4_linear' },
            { num: '2', title: 'Moving average', plain: 'Replace each pixel with the average of its neighbors (assumes neighbors have similar intensity + zero-mean Gaussian noise).', mod: 'l4_linear' },
            { num: '3', title: 'Linear filters: Box & Gaussian', plain: '2D convolution (180° flip). Box = uniform (can alias); Gaussian = bell weights (smooth, separable in 2w ops, size ≥ 6σ, normalized to 1).', mod: 'l4_linear' },
            { num: '4', title: 'Boundary issues', plain: 'When kernel overhangs image borders: Zero padding (black), Wrap around, Copy edge, or Reflect across edge.', mod: 'l4_linear' },
            { num: '5', title: 'Non-linear filters', plain: 'Needed because linear filters smear salt-and-pepper spikes and blur across sharp edges.', mod: 'l4_nonlinear' },
            { num: '6', title: 'Median & Bilateral filters', plain: 'Median sorts patch & picks middle (kills spikes + keeps edges). Bilateral multiplies spatial G_σs × brightness G_σr (smooths without crossing edges!).', mod: 'l4_nonlinear' },
            { num: '7', title: 'Edge detection', plain: 'Edges are steep cliffs in I(x,y) → local peaks in 1st derivative, zero-crossings in 2nd derivative. Gradient ∇I points perpendicular to the edge!', mod: 'l4_edges' },
            { num: '8', title: 'Derivating filters (Prewitt, Sobel)', plain: 'Central-difference 3×3 kernels that smooth vertically while differentiating horizontally (Sobel gives center weight 2). Always sum to 0!', mod: 'l4_edges' },
            { num: '9', title: 'Combined smooth + deriv (DoG)', plain: 'Raw derivative explodes on noise! Use differentiation property: ∂/∂x(I * G_σ) = I * (∂G_σ/∂x) in ONE convolution.', mod: 'l4_edges' },
            { num: '10', title: 'Laplacian of Gaussian (LoG)', plain: 'Circularly symmetric 2nd derivative ∇²G_σ (approx [0,1,0;1,−4,1;0,1,0]) finds edges in ALL orientations at zero-crossings.', mod: 'l4_edges' },
            { num: '11', title: 'Canny edge detector', plain: '4 steps: (1) Grayscale → (2) DoG ‖∇I‖ & θ → (3) Threshold → (4) Non-Maxima Suppression along θ for crisp 1-px edges! (Modern DL: HED, EDTER.)', mod: 'l4_edges' },
          ].map((item) => (
            <div
              key={item.num}
              className="rounded-xl border border-[#e5decb] bg-[#fbf8f1] p-3 flex flex-col justify-between gap-1.5"
            >
              <div className="space-y-1">
                <div className="font-extrabold text-stone-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#b45309] text-[10px] inline-flex items-center justify-center shrink-0">
                    {item.num}
                  </span>
                  <span>{item.title}</span>
                </div>
                <p className="text-stone-700 leading-relaxed">{item.plain}</p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onJump('lec4', item.mod)}
                  className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#1d4ed8] hover:text-[#1e40af] cursor-pointer"
                >
                  Open Interactive Lab <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <DecisionCards title="If You Have X Noise / Want Y → Use Z (Week 4)" rows={decisions} onJump={onJump} />
      <MixupCards items={mixups} />
    </div>
  );
}

/* ============================================================================
   WEEK 5 — PLAIN ENGLISH RECAP (Point Feature Detection & Matching — Part 1)
   ============================================================================ */
function Week5RecapBody({ onJump }: { onJump: WeeklyQuickRecapProps['onJump'] }) {
  const decisions: DecisionRow[] = [
    {
      goal: 'I want to compare two patches when brightness & contrast changed (I′ = αI + β)',
      useWhat: 'ZNCC (Zero-Mean Normalized Cross-Correlation)',
      giveIt: 'Subtract each patch’s mean (kills +β), then take the cosine angle between unit vectors (kills ×α)!',
      getBack: 'Score in [−1, +1] where +1 = perfect match! (Note: ZSSD & ZSAD only handle +β, NOT ×α!)',
      accent: 'intrinsics',
      jumpTo: { lec: 'lec5', mod: 'l5_similarity', label: 'Stress-Test Metrics Live' },
    },
    {
      goal: 'I need super-fast hardware matching (GPU/FPGA) that survives nonlinear lighting',
      useWhat: 'Census Transform + Hamming Distance (XOR)',
      giveIt: 'Compare every neighbor against the center pixel (1 if ≥ center, else 0) → w²−1 bit string.',
      getBack: 'Compare two bit strings by counting 1s in XOR! Zero square roots/divisions, invariant to monotonic nonlinear lighting!',
      accent: 'image',
      jumpTo: { lec: 'lec5', mod: 'l5_similarity', label: 'Try Slide 13 Census Lab' },
    },
    {
      goal: 'I need fast corner detection without computing expensive eigenvalues at every pixel',
      useWhat: 'Harris Corner Detector (1988)',
      giveIt: 'Structure tensor M = [[ΣI_x², ΣI_xI_y], [ΣI_xI_y, ΣI_y²]] + sensitivity k ∈ [0.04, 0.15].',
      getBack: 'R = det(M) − k·trace²(M) → huge positive ONLY at corners, negative on edges, ~0 on flat patches!',
      accent: 'camera',
      jumpTo: { lec: 'lec5', mod: 'l5_harris', label: 'Open Harris & Ellipse Lab' },
    },
    {
      goal: 'I want slightly cleaner, sharper corner localization than Harris (and can afford eigenvalues)',
      useWhat: 'Shi-Tomasi Detector (1994 · “Good Features to Track”)',
      giveIt: 'The two eigenvalues λ₁, λ₂ of M.',
      getBack: 'R = min(λ₁, λ₂) > T — sharper peaks on checkerboards & cleaner rectangular corner boundary!',
      accent: 'world',
      jumpTo: { lec: 'lec5', mod: 'l5_harris', label: 'Compare Harris vs. Shi-Tomasi' },
    },
  ];

  const mixups: MixupItem[] = [
    {
      wrong: '“ZSSD and ZSAD are invariant to affine illumination changes I′ = αI + β.”',
      right: (
        <>
          <strong>No!</strong> Subtracting the mean kills additive shift <MathTex tex="+\beta" />, but multiplicative contrast{' '}
          <MathTex tex="\alpha" /> still scales ZSSD by <MathTex tex="\alpha^2" /> and ZSAD by <MathTex tex="|\alpha|" />!{' '}
          Only <strong>ZNCC</strong> is invariant to full affine <MathTex tex="I' = \alpha I + \beta" /> (and{' '}
          <strong>Census</strong> handles monotonic nonlinear changes!).
        </>
      ),
    },
    {
      wrong: '“In M = [[ΣI_x², ΣI_xI_y], [ΣI_xI_y, ΣI_y²]], you do matrix multiplication of I_x and I_y.”',
      right: (
        <>
          <strong>Slide 39 Red Warning!</strong> They are <strong>pixel-wise products</strong> summed (convolved with a Box or
          Gaussian window) over the patch — NOT matrix products!
        </>
      ),
    },
    {
      wrong: '“Harris corners are invariant to both rotation and zoom (scale).”',
      right: (
        <>
          <strong>Rotation YES ✓, Scale NO ✗!</strong> Rotating a patch just spins the SSD ellipse while keeping{' '}
          <MathTex tex="\lambda_1, \lambda_2" /> identical. Zooming in by <MathTex tex="2\times" /> turns a corner inside a fixed
          window into a straight edge — repeatability plunges to <strong>~18%</strong> (Slide 57)!
        </>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1-Sentence Big Picture */}
      <div className="rounded-2xl border border-[#93c5fd] bg-[#f4f8ff] p-5 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1d4ed8]">
          The 1-Sentence Big Picture — Why Corners?
        </div>
        <p className="text-base font-bold text-stone-900 leading-snug">
          To track camera motion (Visual Odometry) or stitch panoramas, matching flat sky or straight edges is ambiguous —
          so we detect <strong>distinctive, repeatable corners</strong> (where shifting in <em>any</em> direction changes the image!) and match their patches!
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 text-xs">
          <div className="rounded-xl bg-[#fffefb] border border-[#e5decb] p-3.5 space-y-1">
            <div className="font-extrabold text-stone-800">1. Flat Patch (👎 Bad)</div>
            <p className="text-stone-600">Shift window any direction → looks identical (<MathTex tex="\lambda_1, \lambda_2" /> both tiny). Impossible to localize!</p>
          </div>
          <div className="rounded-xl bg-[#fff8f1] border border-[#fdba74] p-3.5 space-y-1">
            <div className="font-extrabold text-[#c2410c]">2. Straight Edge (👎 Ambiguous)</div>
            <p className="text-stone-600">Slides freely along the edge (<MathTex tex="\lambda_1 \gg \lambda_2 \approx 0" />). You know across-edge, not along-edge!</p>
          </div>
          <div className="rounded-xl bg-[#eef8f0] border-2 border-[#15803d] p-3.5 space-y-1">
            <div className="font-extrabold text-[#15803d]">3. Corner (👍 Gold!)</div>
            <p className="text-stone-700">Changes sharply in <strong>EVERY</strong> direction (<MathTex tex="\lambda_1, \lambda_2" /> BOTH large!). Locked to 1 unique spot!</p>
          </div>
        </div>
      </div>

      {/* Official Slide 60 Summary Checklist */}
      <div className="paper-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
            Slide 60 Summary Checklist · Things to Remember (Plain English)
          </div>
          <span className="text-[11px] font-semibold text-stone-500">
            Matches Lecture 05 Slide 60 1-for-1
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          {[
            { num: '1', title: 'Filters as templates', plain: 'Use cross-correlation (no 180° flip) to find an exact template H in image I — breaks if scale, angle, lighting, or background change.', mod: 'l5_similarity' },
            { num: '2', title: 'Correlation as scalar product', plain: 'Treat patches as n-D vectors: ⟨H,F⟩ = ‖H‖‖F‖ cos θ. NCC measures the angle cos θ; SSD measures tip distance ‖H−F‖².', mod: 'l5_similarity' },
            { num: '3', title: 'Similarity metrics (NCC/ZNCC, SSD, SAD, Census)', plain: 'ZNCC survives affine I′=αI+β. ZSSD/ZSAD survive +β only. Census + Hamming XOR survives monotonic nonlinear lighting with zero floats/divisions!', mod: 'l5_similarity' },
            { num: '4', title: 'Repeatability, Distinctiveness & Handcrafted vs. Learned', plain: 'Detector = Repeatable; Descriptor = Distinctive. Handcrafted Corners (Harris/FAST) = sharp localization, fast CPU, no scale invariance. Blobs (SIFT/DoG) = scale invariant, slightly softer localization. Learned (SuperPoint/LIFT) = best for day/night & extreme viewpoint, needs GPU.', mod: 'l5_features' },
            { num: '5', title: 'Moravec → Harris & Shi-Tomasi', plain: 'Taylor-expand Moravec SSD into [Δx,Δy]M[Δx,Δy]ᵀ! Shi-Tomasi checks min(λ₁,λ₂); Harris avoids eigenvalues with det(M) − k·trace²(M).', mod: 'l5_harris' },
            { num: '6', title: 'Harris Invariance Properties', plain: 'Rotation invariant ✓, generally illumination invariant ✓, viewpoint dependent ⚠, NOT scale invariant ✗ (~18% repeatability at 2× zoom!).', mod: 'l5_harris' },
          ].map((item) => (
            <div key={item.num} className="rounded-xl border border-[#e5decb] bg-[#fbf8f1] p-3 flex flex-col justify-between gap-1.5">
              <div className="space-y-1">
                <div className="font-extrabold text-stone-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#b45309] text-[10px] inline-flex items-center justify-center shrink-0">
                    {item.num}
                  </span>
                  <span>{item.title}</span>
                </div>
                <p className="text-stone-700 leading-relaxed">{item.plain}</p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onJump('lec5', item.mod)}
                  className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#1d4ed8] hover:text-[#1e40af] cursor-pointer"
                >
                  Open Interactive Lab <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <DecisionCards title="If You Need X → Use Y (Week 5)" rows={decisions} onJump={onJump} />
      <MixupCards items={mixups} />
    </div>
  );
}

/* ============================================================================
   WEEK 6 — PLAIN ENGLISH RECAP (Scale/Rotation Invariance, SIFT, Ratio, Zoo)
   ============================================================================ */
function Week6RecapBody({ onJump }: { onJump: WeeklyQuickRecapProps['onJump'] }) {
  const decisions: DecisionRow[] = [
    {
      goal: 'I need scale invariance WITHOUT paying N²·S brute-force matching cost',
      useWhat: 'Automatic Scale Selection (LoG / DoG Extrema)',
      giveIt: 'Each image independently at multiple scales σ',
      getBack: 'Each blob picks its own characteristic scale σ* (local extremum across σ) → warp to canonical size!',
      accent: 'camera',
      jumpTo: { lec: 'lec6', mod: 'l6_invariance', label: 'Open Scale & Warping Lab' },
    },
    {
      goal: 'I need gold-standard relocalization & loop closing across 2× zoom, 50° tilt, and lighting changes',
      useWhat: 'SIFT (DoG Pyramid + 128-D L₂-Normalized HOG)',
      giveIt: 'Image pyramid (σ₀=1.6, s=3 intervals/octave, downsample 2×)',
      getBack: '26-neighbor keypoints + 4×4×8 = 128-D descriptors invariant to scale, rotation & affine lighting I′=αI+β.',
      accent: 'image',
      jumpTo: { lec: 'lec6', mod: 'l6_sift', label: 'Open SIFT & Ratio Lab' },
    },
    {
      goal: 'I have SIFT matches and want to kill 90% of false/ambiguous matches while keeping >95% of true ones',
      useWhat: 'Lowe’s Distance Ratio Test (d₁ / d₂ < 0.8)',
      giveIt: 'Closest descriptor distance d₁ and 2nd-closest distance d₂',
      getBack: 'Accepts ONLY uniquely distinct winners — rejects repetitive windows and background clutter!',
      accent: 'translation',
      jumpTo: { lec: 'lec6', mod: 'l6_sift', label: 'Test Lowe 0.8 Ratio' },
    },
    {
      goal: 'I’m on a tiny drone CPU (<3 ms VGA) and need ultra-fast corners + binary Hamming descriptors',
      useWhat: 'FAST + ORB / BRISK / FREAK',
      giveIt: '16-pixel ring test (N=12 contiguous) + binary comparison pairs',
      getBack: '10×–100× faster than SIFT! Use ORB (rotation), BRISK (scale+rotation, 10× > SURF), or FREAK (retina cascade).',
      accent: 'world',
      jumpTo: { lec: 'lec6', mod: 'l6_zoo', label: 'Open FAST & Binary Zoo' },
    },
    {
      goal: 'I have an onboard GPU and need place recognition across extreme day-to-night lighting shifts',
      useWhat: 'SuperPoint (Joint CNN) or LIFT (3 Disjoint CNNs)',
      giveIt: 'Raw image fed into self-supervised CNN',
      getBack: 'Best descriptor robustness (+++++ relocalization); note SuperPoint detector is slightly less pixel-sharp (++).',
      accent: 'intrinsics',
      jumpTo: { lec: 'lec6', mod: 'l6_zoo', label: 'Compare LIFT vs SuperPoint' },
    },
  ];

  const mixups: MixupItem[] = [
    {
      wrong: '“LoG scale selection looks for zero-crossings just like Week 4 edge detection.”',
      right: (
        <span>
          <strong>Slide 25 Red Trap!</strong> Week 4 edges = <strong>zero-crossings across (x,y)</strong>. Week 6 scale selection ={' '}
          <strong>local EXTREMA across scale σ</strong>!
        </span>
      ),
    },
    {
      wrong: '“BRIEF is rotation and scale invariant because it uses binary Hamming matching.”',
      right: (
        <span>
          <strong>No!</strong> Raw BRIEF uses fixed unrotated random pairs → <strong>NOT rotation or scale invariant</strong>.
          Add orientation/scale with <strong>ORB</strong> (rotated BRIEF), <strong>BRISK</strong> (concentric rings), or <strong>FREAK</strong> (retina).
        </span>
      ),
    },
    {
      wrong: '“SuperPoint beats SIFT on EVERY metric, including corner localization accuracy and speed.”',
      right: (
        <span>
          <strong>Check Slide 83–84!</strong> SuperPoint’s <em>descriptor</em> outperforms SIFT &amp; LIFT,{' '}
          <strong>but its detector localization is slightly LESS accurate (++)</strong> than SIFT (+++) and Harris/FAST (++++), and it is slower without a GPU!
        </span>
      ),
    },
    {
      wrong: '“LIFT is a single joint CNN, while SuperPoint uses 3 separate networks.”',
      right: (
        <span>
          <strong>Flipped!</strong> <strong>LIFT</strong> = <strong>3 disjoint CNNs</strong> (Detector → Orientation → Descriptor).{' '}
          <strong>SuperPoint</strong> = <strong>1 joint shared encoder</strong> with two decoder heads!
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Big-Picture Story */}
      <div className="paper-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#7e22ce]">
          <Sparkles className="w-4 h-4" />
          The Whole Week in One Simple Picture
        </div>
        <p className="text-sm text-stone-800 leading-relaxed">
          Imagine recognizing the same coffee mug in two photos when one photo is <strong>zoomed in 2×, tilted sideways, and taken in dim light</strong>.
          Harris corners break when zoomed. Week 6 fixes that in three steps:
          (1) let every blob pick its <strong>own ruler size (LoG/DoG scale)</strong> and <strong>spin upright (derotation)</strong>,
          (2) summarize it with a <strong>128-D gradient compass (SIFT)</strong> or <strong>fast binary bits (ORB/BRISK/FREAK)</strong>, and
          (3) only trust a match if the <strong>winner beats the runner-up by 20% (<MathTex tex="d_1/d_2 < 0.8" />)</strong>!
        </p>

        {/* Slide 85 Summary Checklist */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs pt-2">
          {[
            { num: '1', title: 'Scale & Rotation Invariance + Warping', plain: 'Automatic Scale Selection (LoG extrema across σ) cuts N²S → 2NS+N². Derotation uses a 1×1 gradient histogram (keep all peaks!). Inverse warping + bilinear opposite-area interpolation avoids holes.', mod: 'l6_invariance' },
            { num: '2', title: 'SIFT 128-D Descriptor & DoG Pyramid', plain: '16×16 → 4×4 cells × 8 bins = 128 floats + L₂ norm (survives affine I′=αI+β & 50° tilt!). DoG = G_{kσ}−G_σ approximates LoG via Heat Equation; 26-neighbor extrema across 5 octaves (s=3, σ₀=1.6).', mod: 'l6_sift' },
            { num: '3', title: 'Lowe’s Distance Ratio Test (0.8)', plain: 'Accept match iff d₁/d₂ < 0.8. On 40k keypoints (Slide 72), 0.8 rejects 90% of false matches while losing <5% of true matches — beating fixed thresholds in 128-D space.', mod: 'l6_sift' },
            { num: '4', title: 'FAST, Binary Zoo, LIFT, SuperPoint & Slide 84', plain: 'FAST (<3ms, 16-ring N=12, noise-sensitive), SURF (box filters), BRIEF (fast, no rot/scale), ORB/BRISK/FREAK (fast binary invariants), LIFT (3 disjoint CNNs) & SuperPoint (joint CNN).', mod: 'l6_zoo' },
          ].map((item) => (
            <div key={item.num} className="rounded-xl border border-[#e5decb] bg-[#fbf8f1] p-3 flex flex-col justify-between gap-1.5">
              <div className="space-y-1">
                <div className="font-extrabold text-stone-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-[#f3e8ff] border border-[#d8b4fe] text-[#7e22ce] text-[10px] inline-flex items-center justify-center shrink-0">
                    {item.num}
                  </span>
                  <span>{item.title}</span>
                </div>
                <p className="text-stone-700 leading-relaxed">{item.plain}</p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onJump('lec6', item.mod)}
                  className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#1d4ed8] hover:text-[#1e40af] cursor-pointer"
                >
                  Open Interactive Lab <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <DecisionCards title="If You Need X → Use Y (Week 6)" rows={decisions} onJump={onJump} />
      <MixupCards items={mixups} />
    </div>
  );
}

/* ============================================================================
   SHARED BUILDING BLOCKS
   ============================================================================ */
function DecisionCards({
  title,
  rows,
  onJump,
}: {
  title: string;
  rows: DecisionRow[];
  onJump: WeeklyQuickRecapProps['onJump'];
}) {
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-extrabold uppercase tracking-wider text-stone-700 px-1">
        {title}
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {rows.map((row) => {
          const st = ACCENT_STYLES[row.accent];
          return (
            <div
              key={row.goal}
              className={`rounded-2xl border ${st.border} ${st.bg} p-4 flex flex-col justify-between gap-3`}
            >
              <div className="space-y-2">
                <div className="text-xs font-bold text-stone-600 leading-snug">
                  “{row.goal}”
                </div>
                <div>
                  <span className={`inline-block px-2.5 py-1 rounded-lg border text-xs font-extrabold ${st.badge}`}>
                    → Use: {row.useWhat}
                  </span>
                </div>
                <div className="space-y-1 text-xs text-stone-700 leading-relaxed pt-0.5">
                  <div>
                    <strong className="text-stone-900">Give it:</strong> {row.giveIt}
                  </div>
                  <div>
                    <strong className="text-stone-900">You get:</strong> {row.getBack}
                  </div>
                </div>
              </div>

              {row.jumpTo && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => onJump(row.jumpTo!.lec, row.jumpTo!.mod)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-stone-800 bg-[#fffefb] hover:bg-[#f5efe2] border border-[#dcd2bc] px-2.5 py-1 rounded-lg transition cursor-pointer"
                  >
                    {row.jumpTo.label} <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MixupCards({ items }: { items: MixupItem[] }) {
  return (
    <div className="paper-card rounded-2xl p-5 space-y-3">
      <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#c2410c]">
        <AlertTriangle className="w-4 h-4" />
        Watch Out! Easy Mix-Ups to Avoid on the Exam
      </div>
      <div className="space-y-2.5">
        {items.map((m, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-[#e5decb] bg-[#fbf8f1] p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs items-start"
          >
            <div className="md:col-span-5 text-[#be123c] font-semibold flex items-start gap-1.5">
              <span className="font-extrabold shrink-0">✗</span>
              <span>{m.wrong}</span>
            </div>
            <div className="md:col-span-7 text-stone-800 leading-relaxed flex items-start gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#15803d] shrink-0 mt-0.5" />
              <span>{m.right}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
