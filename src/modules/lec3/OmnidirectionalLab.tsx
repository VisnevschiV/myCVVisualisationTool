import { useMemo, useState } from 'react';
import { Globe, CheckCircle2, AlertTriangle } from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';

type MirrorType = 'hyperbola' | 'parabola' | 'noncentral';

export function OmnidirectionalLab() {
  const [mirrorType, setMirrorType] = useState<MirrorType>('hyperbola');

  // Unified Omnidirectional Model (Scaramuzza OCamCalib, Slide 82):
  // g(rho) = 1 + a1*rho + a2*rho^2
  const [a1, setA1] = useState(0.0);
  const [a2, setA2] = useState(-0.75);
  const [probeRho, setProbeRho] = useState(1.35);

  const gProbe = 1 + a1 * probeRho + a2 * probeRho * probeRho;
  const isBehindCamera = gProbe < 0;

  // Compute curve points for g(rho) in side-view diagram (Slide 82 style)
  const curvePath = useMemo(() => {
    const pts: string[] = [];
    const cx = 120;
    const cy = 150; // Z_c = 0 horizontal line (red x-y plane passing through C!)
    const scaleX = 130; // pixels per unit rho
    const scaleZ = 75;  // pixels per unit Z (upward is +Z_c!)
    for (let i = 0; i <= 40; i++) {
      const r = (i / 40) * 1.9;
      const z = 1 + a1 * r + a2 * r * r;
      const sx = cx + r * scaleX;
      const sy = cy - z * scaleZ;
      if (sy > 12 && sy < 285) {
        pts.push(`${pts.length === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`);
      }
    }
    return pts.join(' ');
  }, [a1, a2]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1d4ed8]">
          <Globe className="w-4 h-4" />
          Non-Conventional Camera Models (Slides 74–85)
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
          Omnidirectional Cameras: Central Mirrors &amp; Unified <MathTex tex="g(\rho)" /> Model
        </h2>
        <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
          Standard pinhole cameras cannot see 3D points behind the camera (<MathTex tex="Z_c \le 0" />). Fisheye
          (dioptric, FOV &gt; 130°) and Catadioptric (lens + mirror, 360°) cameras solve this cleanly!
        </p>
      </div>

      {/* SECTION 1: CENTRAL vs NON-CENTRAL MIRRORS (Slides 77-79) */}
      <div className="rounded-2xl border border-[#e4dccb] paper-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-stone-900">1. Central vs Non-Central Projection Systems (Slides 77–78)</h3>
            <p className="text-xs text-stone-500">
              A <strong>central camera</strong> has a <em>single effective viewpoint</em> where all incoming rays intersect!
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'hyperbola', label: 'Hyperbola + Perspective (Central ✓)' },
              { id: 'parabola', label: 'Parabola + Orthographic (Central ✓)' },
              { id: 'noncentral', label: 'Generic Mirror (Non-Central ✗)' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMirrorType(m.id as MirrorType)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  mirrorType === m.id
                    ? m.id === 'noncentral'
                      ? 'bg-rose-500/20 border-rose-400/60 text-[#be123c]'
                      : 'bg-emerald-500/20 border-emerald-400/60 text-[#15803d]'
                    : 'bg-[#f8f4ea] border-[#e4dccb] text-stone-500 hover:text-stone-800'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-7">
            <svg viewBox="0 0 460 240" className="w-full h-auto rounded-xl bg-[#fdfbf5] border border-[#e4dccb]">
              {/* Vertical Optical Axis */}
              <line x1={170} y1={15} x2={170} y2={230} stroke="#475569" strokeDasharray="5 4" />

              {/* Curved Mirror Surface */}
              <path d="M 85 52 Q 170 112 255 52" fill="none" stroke="#475569" strokeWidth={3.5} strokeLinecap="round" />
              <text x={66} y={42} fill="#94a3b8" fontSize={11}>Mirror</text>

              {/* Sensor Plane */}
              <line x1={120} y1={175} x2={220} y2={175} stroke="#1d4ed8" strokeWidth={2.5} />
              <text x={60} y={179} fill="#1d4ed8" fontSize={10}>Sensor</text>

              {/* Camera Pinhole F2 */}
              <circle cx={170} cy={218} r={5.5} fill="#38bdf8" />
              <text x={180} y={222} fill="#1d4ed8" fontSize={11} fontWeight={700}>
                {mirrorType === 'hyperbola' ? 'F2 (Camera Center)' : mirrorType === 'parabola' ? 'Orthographic Lens' : 'Camera'}
              </text>

              {/* Incoming Rays & Virtual Extensions */}
              {[
                { mx: 198, my: 79, wx: 365, wy: 175, f1y: 52 },
                { mx: 218, my: 72, wx: 400, wy: 118, f1y: 38 },
                { mx: 238, my: 62, wx: 415, wy: 76, f1y: 22 },
              ].map((ray, i) => {
                const targetF1y = mirrorType === 'noncentral' ? ray.f1y : 52;
                const botX = mirrorType === 'parabola' ? ray.mx : 170;
                const botY = mirrorType === 'parabola' ? 175 : 218;
                return (
                  <g key={i}>
                    {/* World Point */}
                    <circle cx={ray.wx} cy={ray.wy} r={5} fill="#a78bfa" />
                    {/* Incoming ray from world to mirror */}
                    <line x1={ray.wx} y1={ray.wy} x2={ray.mx} y2={ray.my} stroke="#7e22ce" strokeWidth={1.6} />
                    {/* Dashed virtual extension to optical axis */}
                    <line
                      x1={ray.mx}
                      y1={ray.my}
                      x2={170}
                      y2={targetF1y}
                      stroke={mirrorType === 'noncentral' ? '#fb7185' : '#34d399'}
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                    />
                    {/* Reflected ray down to sensor / camera */}
                    <line x1={ray.mx} y1={ray.my} x2={botX} y2={botY} stroke="#1d4ed8" strokeWidth={1.6} />
                    {mirrorType === 'parabola' && (
                      <line x1={botX} y1={175} x2={170} y2={218} stroke="#1d4ed8" strokeWidth={1.2} opacity={0.5} />
                    )}
                    <circle cx={ray.mx} cy={ray.my} r={3} fill="#292524" />
                  </g>
                );
              })}

              {/* Single Effective Viewpoint Marker F1 */}
              {mirrorType !== 'noncentral' ? (
                <g>
                  <circle cx={170} cy={52} r={7} fill="#10b981" stroke="#ffffff" strokeWidth={2} />
                  <text x={68} y={56} fill="#15803d" fontSize={11} fontWeight={700}>
                    F1 (Single Viewpoint!)
                  </text>
                </g>
              ) : (
                <text x={25} y={32} fill="#be123c" fontSize={11} fontWeight={700}>
                  ✗ Rays miss each other!
                </text>
              )}
            </svg>
          </div>

          <div className="lg:col-span-5 space-y-3 text-xs text-stone-700 leading-relaxed">
            {mirrorType === 'hyperbola' && (
              <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-4 space-y-2">
                <div className="font-bold text-[#15803d] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Hyperbolic Mirror + Perspective Camera
                </div>
                <p>
                  <strong>Central projection!</strong> Place the camera&apos;s optical center at focus{' '}
                  <MathTex tex="F_2" /> of the hyperbola — every incoming ray aimed at the other focus{' '}
                  <MathTex tex="F_1" /> reflects straight into <MathTex tex="F_2" />!
                </p>
              </div>
            )}
            {mirrorType === 'parabola' && (
              <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-4 space-y-2">
                <div className="font-bold text-[#15803d] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Parabolic Mirror + Orthographic (Telecentric) Lens
                </div>
                <p>
                  <strong>Central projection!</strong> All incoming rays aimed at focus <MathTex tex="F_1" /> reflect
                  strictly parallel to the optical axis into the orthographic lens.
                </p>
              </div>
            )}
            {mirrorType === 'noncentral' && (
              <div className="rounded-xl bg-[#fff1f2] border border-[#fda4af] p-4 space-y-2">
                <div className="font-bold text-[#be123c] flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" /> Non-Central System (e.g. Spherical Mirror)
                </div>
                <p>
                  Extended rays do <strong>not</strong> intersect at a single point — there is no single effective
                  viewpoint, so standard perspective geometry &amp; unwarping break down!
                </p>
              </div>
            )}

            <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-4 space-y-1.5">
              <div className="font-bold text-[#1d4ed8]">Why do we prefer Central Cameras? (Slide 79)</div>
              <ul className="list-disc pl-4 space-y-1 text-stone-700">
                <li>We can apply standard algorithms valid for perspective geometry.</li>
                <li>We can <strong>unwarp</strong> any patch into a distortion-free perspective view.</li>
                <li>We can map every pixel to a <strong>unit vector on the Unit Sphere</strong> (radius = 1, Slide 84)!</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: UNIFIED OMNIDIRECTIONAL CAMERA MODEL g(rho) (Slides 80-82) */}
      <div className="rounded-2xl border border-[#93c5fd] paper-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-stone-900">
              2. Scaramuzza&apos;s Unified Omnidirectional Model (OCamCalib, Slide 82)
            </h3>
            <p className="text-xs text-stone-500">
              Replaces the constant <MathTex tex="1" /> in normalized coordinates with a radial polynomial{' '}
              <MathTex tex="g(\rho)" /> so rays can bend past <MathTex tex="90^\circ" /> (<MathTex tex="Z_c < 0" />)!
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { setA1(0); setA2(0); }}
              className="px-3 py-1 rounded-lg bg-[#f2ece0] hover:bg-[#e5dcc9] text-xs font-semibold text-stone-800 cursor-pointer"
            >
              Pinhole (a₁=a₂=0)
            </button>
            <button
              type="button"
              onClick={() => { setA1(0); setA2(-0.75); }}
              className="px-3 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-xs font-semibold text-[#1d4ed8] cursor-pointer"
            >
              Fisheye / 360° (a₂ = -0.75)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7">
            <svg viewBox="0 0 420 265" className="w-full h-auto rounded-xl bg-[#fdfbf5] border border-[#e4dccb]">
              {/* Axes: C at (120, 150), +Z_c UP, +X_c RIGHT (exact Slide 82 orientation!) */}
              <line x1={120} y1={20} x2={120} y2={245} stroke="#64748b" strokeWidth={1.5} />
              <line x1={40} y1={150} x2={395} y2={150} stroke="#ef4444" strokeWidth={1.5} strokeDasharray="5 4" />
              <text x={126} y={32} fill="#94a3b8" fontSize={12} fontWeight={700} fontFamily="JetBrains Mono">Zc ↑</text>
              <text x={355} y={144} fill="#be123c" fontSize={11} fontWeight={700}>Zc = 0 plane</text>

              {/* Standard Pinhole Plane Z = 1 (flat blue line) */}
              <line x1={65} y1={75} x2={375} y2={75} stroke="#1d4ed8" strokeWidth={2} strokeDasharray="4 3" opacity={0.6} />
              <text x={280} y={67} fill="#1d4ed8" fontSize={10}>Pinhole plane (g=1)</text>

              {/* Curved Polynomial Surface g(rho) (red curve like Slide 82!) */}
              <path d={curvePath} fill="none" stroke="#f43f5e" strokeWidth={3} />
              <text x={165} y={248} fill="#be123c" fontSize={11} fontWeight={700}>
                g(ρ) = 1 + ({a1.toFixed(2)})ρ + ({a2.toFixed(2)})ρ²
              </text>

              {/* Probe Ray from C through (probeRho, gProbe) */}
              {(() => {
                const cx = 120;
                const cy = 150;
                const px = cx + probeRho * 130;
                const py = cy - gProbe * 75;
                const clampedPy = Math.max(18, Math.min(248, py));
                // Extend ray outward
                const dx = px - cx;
                const dy = py - cy;
                const len = Math.hypot(dx, dy) || 1;
                const ex = cx + (dx / len) * 235;
                const ey = Math.max(15, Math.min(250, cy + (dy / len) * 235));
                return (
                  <>
                    <line x1={cx} y1={cy} x2={ex} y2={ey} stroke="#facc15" strokeWidth={2.2} />
                    <circle cx={px} cy={clampedPy} r={6} fill="#facc15" stroke="#fff" strokeWidth={1.5} />
                    <circle cx={ex} cy={ey} r={6} fill="#a78bfa" stroke="#fff" strokeWidth={1.5} />
                    <text x={Math.min(340, ex - 25)} y={ey - 10} fill="#7e22ce" fontSize={11} fontWeight={700}>
                      3D Point {isBehindCamera ? '(BEHIND C!)' : '(In front)'}
                    </text>
                  </>
                );
              })()}

              {/* Camera Center C */}
              <circle cx={120} cy={150} r={6} fill="#ef4444" stroke="#fff" strokeWidth={1.5} />
              <text x={100} y={168} fill="#ffffff" fontSize={12} fontWeight={700}>C</text>
            </svg>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl bg-[#f8f4ea] border border-[#e4dccb] p-3.5 text-center">
              <MathTex
                tex="\lambda \begin{bmatrix} (u - u_0)/\alpha \\ (v - v_0)/\alpha \\ g(\rho) \end{bmatrix} = \begin{bmatrix} X_c \\ Y_c \\ Z_c \end{bmatrix}, \quad g(\rho) = 1 + a_1 \rho + a_2 \rho^2 + \dots"
                display
              />
              <div className="text-xs font-mono mt-1 text-[#b45309]">
                At ρ = {probeRho.toFixed(2)}: g(ρ) = {gProbe.toFixed(2)}{' '}
                {isBehindCamera ? '(< 0 ⇒ Sees BEHIND camera!)' : '(> 0 ⇒ In front of camera)'}
              </div>
            </div>

            <div className="space-y-3">
              <SliderControl label={<>Pixel Radius <MathTex tex="\rho" /></>} value={probeRho} min={0.1} max={1.8} step={0.05} decimals={2} accent="amber" onChange={setProbeRho} />
              <SliderControl label={<>Curvature <MathTex tex="a_2" /> (negative bends rays past 90°!)</>} value={a2} min={-1.2} max={0.2} step={0.05} decimals={2} accent="rose" onChange={setA2} />
              <SliderControl label={<>Linear Term <MathTex tex="a_1" /></>} value={a1} min={-0.6} max={0.6} step={0.05} decimals={2} accent="sky" onChange={setA1} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
