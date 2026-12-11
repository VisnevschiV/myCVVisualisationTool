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
  Lightbulb,
  SlidersHorizontal,
  Activity,
  Stethoscope,
  ScanSearch,
  Brain,
  Layers,
} from 'lucide-react';
import { SemanticColorLegend } from './components/NotebookPrimitives';
import { WeeklyQuickRecap } from './modules/WeeklyQuickRecap';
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
import { ConvolutionAndFilterPlayground } from './modules/lec4/ConvolutionAndFilterPlayground';
import { LinearFilteringLab } from './modules/lec4/LinearFilteringLab';
import { NonlinearFilteringLab } from './modules/lec4/NonlinearFilteringLab';
import { EdgeAndCannyLab } from './modules/lec4/EdgeAndCannyLab';
import { Medical3DEdgeLab } from './modules/lec4/Medical3DEdgeLab';
import { Lec4FormulaAndQuiz, Lec4ModuleId } from './modules/lec4/Lec4FormulaAndQuiz';
import { FeaturesPreprocessingSection } from './modules/features/FeaturesPreprocessingSection';
import { CornersSection } from './modules/features/CornersSection';
import { BlobsSection } from './modules/features/BlobsSection';
import { LearnedFeaturesSection } from './modules/features/LearnedFeaturesSection';
import { FeatureMatchingSection } from './modules/features/FeatureMatchingSection';
import { FeaturesFormulaAndQuiz, FeaturesModuleId } from './modules/features/FeaturesFormulaAndQuiz';
import { VggtLab } from './modules/bonus/VggtLab';

type LectureId = 'lec1' | 'lec2' | 'lec3' | 'lec4' | 'lec56' | 'bonus';
type RecapModuleId = 'lec1_recap' | 'lec2_recap' | 'lec3_recap' | 'lec4_recap' | 'lec56_recap';
type Lec1ModuleId = 'lec1_overview';
type BonusModuleId = 'bonus_vggt';
type AnyModuleId =
  | RecapModuleId
  | Lec1ModuleId
  | ModuleId
  | Lec3ModuleId
  | Lec4ModuleId
  | FeaturesModuleId
  | BonusModuleId;

interface NavItem {
  id: AnyModuleId;
  label: string;
  slides: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}

const LEC2_ITEMS: NavItem[] = [
  { id: 'lec2_recap', label: 'Quick Recap (Wk 2)', slides: 'Plain-English Cheat Sheet', icon: Lightbulb, accent: 'text-[#b45309]' },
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
  { id: 'lec3_recap', label: 'Quick Recap (Wk 3)', slides: 'Plain-English Cheat Sheet', icon: Lightbulb, accent: 'text-[#b45309]' },
  { id: 'l3_dlt', label: 'DLT: Tsai & Zhang (H, K, R, t)', slides: 'Slides 5–38 • Notes p.41–43', icon: Grid3x3, accent: 'text-[#15803d]' },
  { id: 'l3_reproj', label: 'Reprojection Error & LM', slides: 'Slides 18–24', icon: Target, accent: 'text-[#c2410c]' },
  { id: 'l3_pnp', label: 'PnP, P3P, EPnP & Z²', slides: 'Slides 40–58, 72', icon: Crosshair, accent: 'text-[#1d4ed8]' },
  { id: 'l3_omni', label: 'Omnidirectional Models', slides: 'Slides 74–85', icon: Globe, accent: 'text-[#7e22ce]' },
  { id: 'l3_summary', label: 'Formulas & Slide 89', slides: 'Cheat Sheet + Quiz', icon: BookOpen, accent: 'text-[#b45309]' },
];

const LEC1_ITEMS: NavItem[] = [
  { id: 'lec1_recap', label: 'Quick Recap (Wk 1)', slides: 'Plain-English Cheat Sheet', icon: Lightbulb, accent: 'text-[#b45309]' },
  { id: 'lec1_overview', label: 'Course Roadmap (Wk 1–3)', slides: 'Formation → Calib → PnP', icon: Map, accent: 'text-[#b45309]' },
];

const LEC4_ITEMS: NavItem[] = [
  { id: 'lec4_recap', label: 'Quick Recap (Wk 4)', slides: 'Plain-English Cheat Sheet', icon: Lightbulb, accent: 'text-[#b45309]' },
  { id: 'l4_playground', label: 'Convolution & All Filters', slides: 'Slides 13–66 • Live Sandbox', icon: Sparkles, accent: 'text-[#c2410c]' },
  { id: 'l4_linear', label: '2D Grid, Padding & σ', slides: 'Slides 4–38 • Box & Gaussian', icon: Grid3x3, accent: 'text-[#15803d]' },
  { id: 'l4_nonlinear', label: 'Median & Bilateral Deep Dive', slides: 'Slides 39–47 • Non-Linear', icon: SlidersHorizontal, accent: 'text-[#7e22ce]' },
  { id: 'l4_edges', label: 'Edges, LoG & Canny NMS', slides: 'Slides 48–76 • DoG & Canny', icon: Activity, accent: 'text-[#1d4ed8]' },
  { id: 'l4_medical3d', label: 'Usage: 3D Medical (CT/MRI)', slides: '3D Bilateral, Pipeline & Speed', icon: Stethoscope, accent: 'text-[#15803d]' },
  { id: 'l4_summary', label: 'Formulas & Slide 80', slides: 'Cheat Sheet + 13 Checks', icon: BookOpen, accent: 'text-[#b45309]' },
];

const LEC56_ITEMS: NavItem[] = [
  { id: 'lec56_recap', label: 'Quick Recap (Wks 5–6)', slides: 'Unified Plain-English Map', icon: Lightbulb, accent: 'text-[#b45309]' },
  { id: 'f_prep', label: '1. Pre-Processing & Foundations', slides: 'ZNCC, Census, Derotate & Warp', icon: ScanSearch, accent: 'text-[#b45309]' },
  { id: 'f_corners', label: '2. Corners (Harris, FAST & Binary)', slides: 'M, FAST Ring, ORB/BRISK/FREAK', icon: Crosshair, accent: 'text-[#15803d]' },
  { id: 'f_blobs', label: '3. Blobs (LoG, SIFT & SURF)', slides: 'Mexican Hat, DoG, 128-D & SURF', icon: Layers, accent: 'text-[#1d4ed8]' },
  { id: 'f_learned', label: '4. Learned (LIFT & SuperPoint)', slides: 'Deep CNNs & Slide 84 Table', icon: Brain, accent: 'text-[#7e22ce]' },
  { id: 'f_matching', label: '5. Matching & Lowe 0.8 Ratio', slides: 'NN, d₁/d₂ < 0.8 & RANSAC', icon: Target, accent: 'text-[#c2410c]' },
  { id: 'f_summary', label: '6. Formulas & All 22 Checks', slides: 'Part 1 Slide 62 + Part 2 Slide 87', icon: BookOpen, accent: 'text-[#b45309]' },
];

const BONUS_ITEMS: NavItem[] = [
  { id: 'bonus_vggt', label: 'VGGT (CVPR 2025)', slides: 'Outside Wk 1–6 Study Path', icon: Sparkles, accent: 'text-[#7e22ce]' },
];

const LECTURE_META: Record<
  LectureId,
  { title: string; pdf: string; pdfLabel: string; pdf2?: string; pdf2Label?: string; defaultMod: AnyModuleId }
> = {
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
  lec4: {
    title: 'Week 4 — Image Filtering & Edges',
    pdf: 'https://rpg.ifi.uzh.ch/docs/teaching/2026/04_filtering.pdf',
    pdfLabel: 'Slides PDF',
    defaultMod: 'l4_playground',
  },
  lec56: {
    title: 'Weeks 5–6 — Local Features (Part 1 & Part 2 Combined)',
    pdf: 'https://rpg.ifi.uzh.ch/docs/teaching/2026/05_feature_detection_1.pdf',
    pdfLabel: 'Part 1 PDF',
    pdf2: 'https://rpg.ifi.uzh.ch/docs/teaching/2026/06_feature_detection_2.pdf',
    pdf2Label: 'Part 2 PDF',
    defaultMod: 'f_prep',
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
          : lecture === 'lec4'
            ? LEC4_ITEMS
            : lecture === 'lec56'
              ? LEC56_ITEMS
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
            {(lecture === 'lec1' || lecture === 'lec2' || lecture === 'lec3' || lecture === 'lec4' || lecture === 'lec56') && (
              <button
                type="button"
                onClick={() =>
                  selectModule(
                    lecture === 'lec1'
                      ? 'lec1_recap'
                      : lecture === 'lec2'
                        ? 'lec2_recap'
                        : lecture === 'lec3'
                          ? 'lec3_recap'
                          : lecture === 'lec4'
                            ? 'lec4_recap'
                            : 'lec56_recap',
                  )
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition inline-flex items-center gap-1.5 cursor-pointer ${
                  active === 'lec1_recap' ||
                  active === 'lec2_recap' ||
                  active === 'lec3_recap' ||
                  active === 'lec4_recap' ||
                  active === 'lec56_recap'
                    ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]'
                    : 'bg-[#fffefb] border-[#dfd7c6] text-stone-700 hover:bg-[#f5efe2]'
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5" /> Quick Recap
              </button>
            )}
            {(lecture === 'lec2' || lecture === 'lec3' || lecture === 'lec4' || lecture === 'lec56') && (
              <button
                type="button"
                onClick={() =>
                  selectModule(
                    lecture === 'lec2'
                      ? 'formulas'
                      : lecture === 'lec3'
                        ? 'l3_summary'
                        : lecture === 'lec4'
                          ? 'l4_summary'
                          : 'f_summary',
                  )
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  active === 'formulas' ||
                  active === 'l3_summary' ||
                  active === 'l4_summary' ||
                  active === 'f_summary'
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
            {meta.pdf2 && (
              <a
                href={meta.pdf2}
                target="_blank"
                rel="noreferrer"
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#fffefb] hover:bg-[#f5efe2] border border-[#dfd7c6] text-xs font-medium text-stone-700 transition"
              >
                {meta.pdf2Label} <ExternalLink className="w-3.5 h-3.5 text-stone-400" />
              </a>
            )}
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
          {/* Week Tabs like physical notebook dividers (Core Scope: Weeks 1-6) */}
          <div className="space-y-1.5">
            <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Study Path (Weeks 1–6)
            </div>
            <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[#eae2d0] border border-[#dcd2bc]">
              {(
                [
                  { id: 'lec1', label: 'W1' },
                  { id: 'lec2', label: 'W2' },
                  { id: 'lec3', label: 'W3' },
                  { id: 'lec4', label: 'W4' },
                  { id: 'lec56', label: 'W5–6' },
                ] as { id: LectureId; label: string }[]
              ).map((wk) => (
                <button
                  key={wk.id}
                  type="button"
                  onClick={() => switchLecture(wk.id)}
                  className={`py-2 rounded-lg text-[10.5px] font-bold transition cursor-pointer ${
                    lecture === wk.id
                      ? 'bg-[#fffefb] text-stone-900 shadow-sm border border-[#dcd2bc]'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {wk.label}
                </button>
              ))}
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
                    : lecture === 'lec4'
                      ? '04 — Image Filtering'
                      : lecture === 'lec56'
                        ? '05–06 — Local Features'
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
                    data-active={isActive ? 'true' : 'false'}
                    onClick={() => selectModule(item.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-center gap-2.5 cursor-pointer ${
                      isActive
                        ? 'bg-[#fffefb] border-[#1d4ed8] text-stone-900 shadow-sm'
                        : 'bg-[#faf6ec]/75 border-[#dfd6c3] text-stone-700 hover:bg-[#fffefb] hover:text-stone-900'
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

          {/* Optional Bonus Outside Wk 1-6 Study Path */}
          <div className="pt-4 border-t border-[#e2d9c5] space-y-1.5">
            <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Outside Wk 1–6 Path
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

            {/* Plain-English Weekly Quick Recaps (Weeks 1–6) */}
            {(active === 'lec1_recap' ||
              active === 'lec2_recap' ||
              active === 'lec3_recap' ||
              active === 'lec4_recap' ||
              active === 'lec56_recap') && (
              <WeeklyQuickRecap
                week={
                  active === 'lec1_recap'
                    ? 1
                    : active === 'lec2_recap'
                      ? 2
                      : active === 'lec3_recap'
                        ? 3
                        : active === 'lec4_recap'
                          ? 4
                          : 56
                }
                onSelectWeek={(w) => {
                  const targetLec: LectureId =
                    w === 1 ? 'lec1' : w === 2 ? 'lec2' : w === 3 ? 'lec3' : w === 4 ? 'lec4' : 'lec56';
                  const targetMod: RecapModuleId =
                    w === 1
                      ? 'lec1_recap'
                      : w === 2
                        ? 'lec2_recap'
                        : w === 3
                          ? 'lec3_recap'
                          : w === 4
                            ? 'lec4_recap'
                            : 'lec56_recap';
                  setLecture(targetLec);
                  selectModule(targetMod);
                }}
                onJump={(lec, modId) => {
                  setLecture(lec);
                  selectModule(modId as AnyModuleId);
                }}
              />
            )}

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

            {/* Lecture 04 Modules */}
            {active === 'l4_playground' && <ConvolutionAndFilterPlayground />}
            {active === 'l4_linear' && <LinearFilteringLab />}
            {active === 'l4_nonlinear' && <NonlinearFilteringLab />}
            {active === 'l4_edges' && <EdgeAndCannyLab />}
            {active === 'l4_medical3d' && <Medical3DEdgeLab />}
            {active === 'l4_summary' && <Lec4FormulaAndQuiz onOpenLab={selectModule} />}

            {/* Weeks 5–6 Combined: Local Features (Pre-Processing → Corners → Blobs → Learned → Matching → Summary) */}
            {active === 'f_prep' && <FeaturesPreprocessingSection />}
            {active === 'f_corners' && <CornersSection />}
            {active === 'f_blobs' && <BlobsSection />}
            {active === 'f_learned' && <LearnedFeaturesSection />}
            {active === 'f_matching' && <FeatureMatchingSection />}
            {active === 'f_summary' && <FeaturesFormulaAndQuiz onOpenLab={selectModule} />}

            {/* Bonus Modern 3D Vision Modules */}
            {active === 'bonus_vggt' && <VggtLab />}
          </div>
        </main>
      </div>
    </div>
  );
}
