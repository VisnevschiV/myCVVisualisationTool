import { ArrowRight, Camera, Compass, Crosshair, Grid3x3, Map } from 'lucide-react';
import { MathTex } from '../components/MathTex';

interface Week1OverviewProps {
  onJump: (lecture: 'lec2' | 'lec3', moduleId: string) => void;
}

export function Week1Overview({ onJump }: Week1OverviewProps) {
  return (
    <div className="space-y-6">
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#92400e] text-xs font-semibold">
          <Map className="w-3.5 h-3.5" />
          Week 1 Orientation • Course Roadmap (Weeks 1–3)
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
          How Image Formation, Calibration &amp; Localization Fit Together
        </h2>
        <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
          Every geometry problem in Weeks 1–3 uses the <strong>same projection equation</strong> — what changes from
          week to week is simply <em>which variables are known</em> and <em>which variables you are solving for</em>!
        </p>
        <div className="rounded-xl paper-inset p-3.5 text-center">
          <MathTex
            tex="\lambda\,\textcolor{#7e22ce}{\begin{bmatrix}u\\v\\1\end{bmatrix}} = \textcolor{#b45309}{K}\,\big[\textcolor{#1d4ed8}{R_{CW}} \;\big|\; \textcolor{#c2410c}{t_{CW}}\big]\,\textcolor{#15803d}{\begin{bmatrix}X_W\\Y_W\\Z_W\\1\end{bmatrix}}"
            display
          />
        </div>
      </div>

      {/* 3 Connected Pillars */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Pillar 1: Week 2 Image Formation */}
        <div className="paper-card rounded-2xl p-5 border-t-4 border-t-[#b45309] flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#b45309]">Week 2</span>
              <Camera className="w-4 h-4 text-[#b45309]" />
            </div>
            <h3 className="text-lg font-bold text-stone-900">1. Image Formation (Forward &amp; Reverse)</h3>
            <div className="text-xs text-stone-700 space-y-1.5 leading-relaxed">
              <p><strong>Known:</strong> 3D world point <MathTex tex="\textcolor{#15803d}{P_W}" />, pose <MathTex tex="(\textcolor{#1d4ed8}{R_{CW}}, \textcolor{#c2410c}{t_{CW}})" />, and intrinsics <MathTex tex="\textcolor{#b45309}{K}" />.</p>
              <p><strong>Solve for:</strong> Pixel <MathTex tex="\textcolor{#7e22ce}{(u,v)}" /> (or back-project a pixel into a 3D ray and pick depth <MathTex tex="\textcolor{#1d4ed8}{Z_C}" />).</p>
              <p className="text-stone-600">Also covers optics/blur circles, radial distortion, FOV, and camera-to-camera transforms.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onJump('lec2', 'extrinsics')}
              className="px-3 py-1.5 rounded-lg bg-[#ffedd5] hover:bg-[#fed7aa] text-[#9a3412] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" /> Figure 8 Builder <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onJump('lec2', 'intrinsics')}
              className="px-3 py-1.5 rounded-lg bg-[#fef3c7] hover:bg-[#fde68a] text-[#92400e] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              Transforms &amp; FOV <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Pillar 2: Week 3 Calibration */}
        <div className="paper-card rounded-2xl p-5 border-t-4 border-t-[#15803d] flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#15803d]">Week 3 · Part A</span>
              <Grid3x3 className="w-4 h-4 text-[#15803d]" />
            </div>
            <h3 className="text-lg font-bold text-stone-900">2. Camera Calibration (Finding K)</h3>
            <div className="text-xs text-stone-700 space-y-1.5 leading-relaxed">
              <p><strong>Known:</strong> Known 3D target or planar checkerboard <MathTex tex="\textcolor{#15803d}{P_W}" /> + measured pixels <MathTex tex="\textcolor{#7e22ce}{(u,v)}" />.</p>
              <p><strong>Solve for:</strong> Unknown intrinsics <MathTex tex="\textcolor{#b45309}{K}" /> (plus target poses <MathTex tex="R_i, t_i" /> and distortion <MathTex tex="k_1" />).</p>
              <p className="text-stone-600">Solved linearly with <strong>Tsai (3D DLT)</strong> or <strong>Zhang (Planar Homographies)</strong>, then refined with <strong>Levenberg–Marquardt</strong>.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onJump('lec3', 'l3_dlt')}
              className="px-3 py-1.5 rounded-lg bg-[#dcfce7] hover:bg-[#bbf7d0] text-[#15803d] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              Tsai &amp; Zhang Calibration <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onJump('lec3', 'l3_reproj')}
              className="px-3 py-1.5 rounded-lg bg-[#ffedd5] hover:bg-[#fed7aa] text-[#9a3412] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              Reprojection &amp; LM <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Pillar 3: Week 3 Localization */}
        <div className="paper-card rounded-2xl p-5 border-t-4 border-t-[#1d4ed8] flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#1d4ed8]">Week 3 · Part B</span>
              <Crosshair className="w-4 h-4 text-[#1d4ed8]" />
            </div>
            <h3 className="text-lg font-bold text-stone-900">3. Localization / PnP (Finding R, t)</h3>
            <div className="text-xs text-stone-700 space-y-1.5 leading-relaxed">
              <p><strong>Known:</strong> Calibrated <MathTex tex="\textcolor{#b45309}{K}" />, known 3D landmarks <MathTex tex="\textcolor{#15803d}{P_W}" />, and observed pixels <MathTex tex="\textcolor{#7e22ce}{(u,v)}" />.</p>
              <p><strong>Solve for:</strong> New camera pose <MathTex tex="(\textcolor{#1d4ed8}{R}, \textcolor{#c2410c}{t})" /> (6 DoF).</p>
              <p className="text-stone-600">Solved via <strong>P3P</strong> (3 pts → ≤4 poses, 4th pt usually resolves ambiguity) or <strong>EPnP</strong> (≥4 suitable pts in <MathTex tex="O(n)" />), plus omnidirectional cameras.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onJump('lec3', 'l3_pnp')}
              className="px-3 py-1.5 rounded-lg bg-[#dbeafe] hover:bg-[#bfdbfe] text-[#1d4ed8] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              PnP, P3P &amp; EPnP <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onJump('lec3', 'l3_omni')}
              className="px-3 py-1.5 rounded-lg bg-[#f3e8ff] hover:bg-[#e9d5ff] text-[#7e22ce] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              Omnidirectional <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Quick Study Checklist */}
      <div className="paper-card rounded-2xl p-5 space-y-2.5 text-xs text-stone-700">
        <div className="font-bold text-stone-900">How to Use This Notebook Efficiently</div>
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 list-disc pl-4 leading-relaxed">
          <li>Every worked example follows <strong>Knowns → Formula → Substitute &amp; Calculate → Check</strong> — click <em>Practice Step-by-Step</em> on any example to test yourself before revealing intermediate numbers!</li>
          <li>Colors stay consistent across every formula and diagram: <strong className="text-[#15803d]">Green = World/Board</strong>, <strong className="text-[#1d4ed8]">Blue = Camera/Depth</strong>, <strong className="text-[#7e22ce]">Purple = Image</strong>, <strong className="text-[#b45309]">Gold = Intrinsics K</strong>, <strong className="text-[#c2410c]">Orange = Translation/Residual</strong>.</li>
        </ul>
      </div>
    </div>
  );
}
