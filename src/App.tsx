import React, { useState } from 'react';
import {
  Compass,
  Focus,
  Camera,
  Eye,
  ScanEye,
  Cpu,
  BookOpen,
  GraduationCap,
  Grid3x3,
  Target,
  Crosshair,
  Globe,
  Menu,
  X,
  ExternalLink,
  NotebookPen,
  Sparkles,
  Map,
} from 'lucide-react';
import { SemanticColorLegend } from './components/NotebookPrimitives';
import { Week1Overview } from './modules/Week1Overview';
import { ExtrinsicsLab } from './modules/ExtrinsicsLab';
import { OpticsLab } from './modules/OpticsLab';
import { IntrinsicsLab } from './modules/IntrinsicsLab';
import { PerspectivePhenomenaLab } from './modules/PerspectivePhenomenaLab';
import { DistortionLab } from './modules/DistortionLab';
import { DigitalSensorLab } from './modules/DigitalSensorLab';
import { FormulaSheet, ModuleId } from './modules/FormulaSheet';
import { ExamPractice } from './modules/ExamPractice';
import { DltCalibrationLab } from './modules/lec3/DltCalibrationLab';
import { ReprojectionLab } from './modules/lec3/ReprojectionLab';
import { PnpLocalizationLab } from './modules/lec3/PnpLocalizationLab';
import { OmnidirectionalLab } from './modules/lec3/OmnidirectionalLab';
import { Lec3FormulaAndQuiz, Lec3ModuleId } from './modules/lec3/Lec3FormulaAndQuiz';
import { VggtLab } from './modules/bonus/VggtLab';

type LectureId = 'lec1' | 'lec2' | 'lec3' | 'bonus';
type Lec1ModuleId = 'lec1_overview';
type BonusModuleId = 'bonus_vggt';
type AnyModuleId = Lec1ModuleId | ModuleId | Lec3ModuleId | BonusModuleId;

interface NavItem {
  id: AnyModuleId;
  label: string;
  slides: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}

const LEC2_ITEMS: NavItem[] = [
  { id: 'extrinsics', label: 'Figure 8: R_CW & T_CW', slides: 'Slides 52, 64–65 • Note p.40', icon: Compass, accent: 'text-[#c2410c]' },
  { id: 'intrinsics', label: 'World ↔ Cam ↔ Pixel & FOV', slides: 'Slides 35–36, 49–68 • Notes', icon: Camera, accent: 'text-[#b45309]' },
  { id: 'distortion', label: 'Radial Distortion', slides: 'Slides 69–73 • Note p.3', icon: ScanEye, accent: 'text-[#7e22ce]' },
  { id: 'optics', label: 'Optics & Blur Circle', slides: 'Slides 5–23, 33–34', icon: Focus, accent: 'text-[#15803d]' },
  { id: 'perspective', label: 'Vanishing Pts & Selfie', slides: 'Slides 24–31, 61–63', icon: Eye, accent: 'text-[#1d4ed8]' },
  { id: 'digital', label: 'Shutter & Bayer Sensor', slides: 'Slides 40–47', icon: Cpu, accent: 'text-stone-600' },
  { id: 'formulas', label: 'Formula Sheet (Wk 2)', slides: 'All 14 Equations', icon: BookOpen, accent: 'text-[#b45309]' },
  { id: 'quiz', label: 'Exam Drills & Slide 80', slides: 'Self-Check Cards', icon: GraduationCap, accent: 'text-[#15803d]' },
];

const LEC3_ITEMS: NavItem[] = [
  { id: 'l3_dlt', label: 'DLT: Tsai & Zhang (H, K, R, t)', slides: 'Slides 5–38 • Notes p.41–43', icon: Grid3x3, accent: 'text-[#15803d]' },
  { id: 'l3_reproj', label: 'Reprojection Error & LM', slides: 'Slides 18–24', icon: Target, accent: 'text-[#c2410c]' },
  { id: 'l3_pnp', label: 'PnP, P3P, EPnP & Z²', slides: 'Slides 40–58, 72', icon: Crosshair, accent: 'text-[#1d4ed8]' },
  { id: 'l3_omni', label: 'Omnidirectional Models', slides: 'Slides 74–85', icon: Globe, accent: 'text-[#7e22ce]' },
  { id: 'l3_summary', label: 'Formulas & Slide 89', slides: 'Cheat Sheet + Quiz', icon: BookOpen, accent: 'text-[#b45309]' },
];

const LEC1_ITEMS: NavItem[] = [
  { id: 'lec1_overview', label: 'Course Roadmap (Wk 1–3)', slides: 'Formation → Calib → PnP', icon: Map, accent: 'text-[#b45309]' },
];

const BONUS_ITEMS: NavItem[] = [
  { id: 'bonus_vggt', label: 'VGGT (CVPR 2025)', slides: 'Outside Wk 1–3 Study Path', icon: Sparkles, accent: 'text-[#7e22ce]' },
];

const LECTURE_META: Record<LectureId, { title: string; pdf: string; pdfLabel: string; defaultMod: AnyModuleId }> = {
  lec1: {
    title: 'Week 1 — Introduction & Roadmap',
    pdf: 'https://rpg.ifi.uzh.ch/docs/teaching/2026/01_introduction.pdf',
    pdfLabel: 'Slides PDF',
    defaultMod: 'lec1_overview',
  },
  lec2: {
    title: 'Week 2 — Image Formation',
    pdf: 'https://rpg.ifi.uzh.ch/docs/teaching/2026/02_image_formation.pdf',
    pdfLabel: 'Slides PDF',
    defaultMod: 'extrinsics',
  },
  lec3: {
    title: 'Week 3 — Camera Calibration',
    pdf: 'https://rpg.ifi.uzh.ch/docs/teaching/2026/03_camera_calibration.pdf',
    pdfLabel: 'Slides PDF',
    defaultMod: 'l3_dlt',
  },
  bonus: {
    title: 'Optional Bonus — Modern 3D Vision (VGGT)',
    pdf: 'https://arxiv.org/abs/2503.11651',
    pdfLabel: 'arXiv Paper',
    defaultMod: 'bonus_vggt',
  },
};

export default function App() {
  const [lecture, setLecture] = useState<LectureId>('lec2');
  const [active, setActive] = useState<AnyModuleId>('extrinsics');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const switchLecture = (lec: LectureId) => {
    setLecture(lec);
    setActive(LECTURE_META[lec].defaultMod);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectModule = (id: AnyModuleId) => {
    setActive(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navItems =
    lecture === 'lec1'
      ? LEC1_ITEMS
      : lecture === 'lec2'
        ? LEC2_ITEMS
        : lecture === 'lec3'
          ? LEC3_ITEMS
          : BONUS_ITEMS;
  const meta = LECTURE_META[lecture];

  return (
    <div className="min-h-screen bg-[#f8f5ec] text-stone-800 flex flex-col">
      {/* Warm Notebook Header */}
      <header className="sticky top-0 z-40 border-b border-[#e2d9c5] bg-[#fffdf8]/95 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-lg bg-[#f2ece0] border border-[#ddd3be] text-stone-700 hover:bg-[#e8e0cf] cursor-pointer"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="w-9 h-9 rounded-xl bg-[#fef3c7] border border-[#f5d08a] flex items-center justify-center">
              <NotebookPen className="w-5 h-5 text-[#b45309]" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-stone-900 leading-tight">
                VAMR Study Notes
              </h1>
              <p className="text-xs text-stone-500">{meta.title}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {(lecture === 'lec2' || lecture === 'lec3') && (
              <button
                type="button"
                onClick={() => selectModule(lecture === 'lec2' ? 'formulas' : 'l3_summary')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  active === 'formulas' || active === 'l3_summary'
                    ? 'bg-[#fef3c7] border-[#f59e0b] text-[#92400e]'
                    : 'bg-[#fffefb] border-[#dfd7c6] text-stone-700 hover:bg-[#f5efe2]'
                }`}
              >
                Formula Sheet
              </button>
            )}
            <a
              href={meta.pdf}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#fffefb] hover:bg-[#f5efe2] border border-[#dfd7c6] text-xs font-medium text-stone-700 transition"
            >
              {meta.pdfLabel} <ExternalLink className="w-3.5 h-3.5 text-stone-400" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Notebook Shell */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto flex relative">
        {/* Sidebar Index */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-16 left-0 z-30 block shadow-xl' : 'hidden'
          } lg:block lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] w-64 shrink-0 border-r border-[#e2d9c5] bg-[#f5f0e4] overflow-y-auto p-4 space-y-5`}
        >
          {/* Week Tabs like physical notebook dividers (Core Scope: Weeks 1-3) */}
          <div className="space-y-1.5">
            <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Study Path (Weeks 1–3)
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#eae2d0] border border-[#dcd2bc]">
              <button
                type="button"
                onClick={() => switchLecture('lec1')}
                className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  lecture === 'lec1'
                    ? 'bg-[#fffefb] text-stone-900 shadow-sm border border-[#dcd2bc]'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Wk 1
              </button>
              <button
                type="button"
                onClick={() => switchLecture('lec2')}
                className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  lecture === 'lec2'
                    ? 'bg-[#fffefb] text-stone-900 shadow-sm border border-[#dcd2bc]'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Wk 2
              </button>
              <button
                type="button"
                onClick={() => switchLecture('lec3')}
                className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  lecture === 'lec3'
                    ? 'bg-[#fffefb] text-stone-900 shadow-sm border border-[#dcd2bc]'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Wk 3
              </button>
            </div>
          </div>

          <div>
            <div className="px-2 mb-2 text-[10px] font-bold uppercase tracking-wider text-stone-500">
              {lecture === 'lec1'
                ? '01 — Orientation'
                : lecture === 'lec2'
                  ? '02 — Image Formation'
                  : lecture === 'lec3'
                    ? '03 — Camera Calibration'
                    : 'Optional Bonus'}
            </div>
            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectModule(item.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-center gap-2.5 cursor-pointer ${
                      isActive
                        ? 'bg-[#fffefb] border-[#d6c9ae] text-stone-900 shadow-sm'
                        : 'bg-transparent border-transparent text-stone-700 hover:bg-[#eee7d7] hover:text-stone-900'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? item.accent : 'text-stone-500'}`} />
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold truncate">{item.label}</div>
                      <div className="text-[11px] text-stone-500 truncate">{item.slides}</div>
                    </div>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Optional Bonus Outside Wk 1-3 Study Path */}
          <div className="pt-4 border-t border-[#e2d9c5] space-y-1.5">
            <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Outside Wk 1–3 Path
            </div>
            <button
              type="button"
              onClick={() => switchLecture('bonus')}
              className={`w-full text-left px-3 py-2 rounded-xl border transition flex items-center gap-2 cursor-pointer ${
                lecture === 'bonus'
                  ? 'bg-[#f3e8ff] border-[#d8b4fe] text-[#7e22ce] shadow-sm'
                  : 'bg-[#faf6ec] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb] hover:text-[#7e22ce]'
              }`}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">Bonus: VGGT (CVPR ’25)</div>
                <div className="text-[10px] text-stone-500 truncate">Feed-forward 3D Transformer</div>
              </div>
            </button>
          </div>
        </aside>

        {/* Dot-Grid Paper Page Workspace */}
        <main className="flex-1 min-w-0 bg-notebook-paper px-4 py-6 sm:px-8 sm:py-8">
          <div className="max-w-5xl mx-auto space-y-5">
            {/* Persistent Semantic Color Legend */}
            <div className="rounded-xl bg-[#fffefb]/90 border border-[#e5decb] px-3.5 py-2">
              <SemanticColorLegend />
            </div>

            {/* Week 1 Orientation */}
            {active === 'lec1_overview' && (
              <Week1Overview
                onJump={(lec, modId) => {
                  setLecture(lec);
                  selectModule(modId as AnyModuleId);
                }}
              />
            )}

            {/* Lecture 02 Modules */}
            {active === 'extrinsics' && <ExtrinsicsLab />}
            {active === 'optics' && <OpticsLab />}
            {active === 'intrinsics' && <IntrinsicsLab />}
            {active === 'perspective' && <PerspectivePhenomenaLab />}
            {active === 'distortion' && <DistortionLab />}
            {active === 'digital' && <DigitalSensorLab />}
            {active === 'formulas' && <FormulaSheet onOpenLab={selectModule} />}
            {active === 'quiz' && <ExamPractice />}

            {/* Lecture 03 Modules */}
            {active === 'l3_dlt' && <DltCalibrationLab />}
            {active === 'l3_reproj' && <ReprojectionLab />}
            {active === 'l3_pnp' && <PnpLocalizationLab />}
            {active === 'l3_omni' && <OmnidirectionalLab />}
            {active === 'l3_summary' && <Lec3FormulaAndQuiz onOpenLab={selectModule} />}

            {/* Bonus Modern 3D Vision Modules */}
            {active === 'bonus_vggt' && <VggtLab />}
          </div>
        </main>
      </div>
    </div>
  );
}
