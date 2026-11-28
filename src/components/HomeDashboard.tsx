import {
  ArrowRight,
  BookOpen,
  Camera,
  ChevronRight,
  Layers,
  Leaf,
  Recycle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { getDailyEcoTip, HERO_CRAFT_IMAGE } from '../data/replastData';
import type {
  DiscoverProject,
  ProjectRecommendation,
  ScanAnalysisResult,
  UserActivitySummary,
} from '../types/replast';
import type { AppRoute } from './Header';
import { SafeImage } from './SafeImage';

interface HomeDashboardProps {
  user: User | null;
  summary: UserActivitySummary;
  recentScans: ScanAnalysisResult[];
  featuredProjects: DiscoverProject[];
  onNavigate: (route: AppRoute) => void;
  onSelectScan: (scan: ScanAnalysisResult) => void;
  onOpenProject: (project: ProjectRecommendation) => void;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function HomeDashboard({
  user,
  summary,
  recentScans,
  featuredProjects,
  onNavigate,
  onSelectScan,
  onOpenProject,
}: HomeDashboardProps) {
  const firstName = user?.displayName?.split(' ')[0];
  const greeting = firstName ? `${getTimeGreeting()}, ${firstName}` : getTimeGreeting();
  const dailyTip = getDailyEcoTip();

  return (
    <div className="space-y-7 sm:space-y-9">
      {/* Greeting + Primary Forest Green Impact & Scan Card */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-[#174D38] text-white rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#E4EFE5]">
                <Recycle className="w-4 h-4 text-[#A8C5A0]" />
                <span>RePlast</span>
              </div>
              <span className="text-xs font-medium text-[#A8C5A0] font-mono-tabular">
                {summary.ecoPoints} Eco Points
              </span>
            </div>

            <div className="space-y-1.5">
              <p className="text-sm font-medium text-[#A8C5A0]">{greeting}</p>
              <h1 className="font-display text-2xl sm:text-4xl font-bold text-white text-balance leading-[1.14]">
                Don&apos;t Throw It. Transform It.
              </h1>
            </div>

            <p className="text-sm text-[#E4EFE5]/90 max-w-lg leading-relaxed">
              Scan household plastic waste to identify likely polymers, build practical DIY items, and sort recyclables with confidence.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => onNavigate('scanner')}
                className="min-h-[50px] px-6 py-3 rounded-2xl bg-white text-[#174D38] text-sm sm:text-base font-bold hover:bg-[#E4EFE5] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2.5 whitespace-nowrap cursor-pointer"
              >
                <Camera className="w-5 h-5" />
                Scan Plastic Waste
              </button>

              <button
                type="button"
                onClick={() => onNavigate('explore')}
                className="min-h-[50px] px-5 py-3 rounded-2xl bg-[#103B2B] text-white text-sm font-semibold hover:bg-[#0B2D20] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                Explore Projects
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="pt-3 border-t border-white/15 grid grid-cols-3 gap-3 text-left">
              <div>
                <p className="text-[11px] text-[#A8C5A0]">Scanned</p>
                <p className="text-base sm:text-lg font-bold font-mono-tabular">
                  {summary.scannedCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#A8C5A0]">Completed</p>
                <p className="text-base sm:text-lg font-bold font-mono-tabular">
                  {summary.completedCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#A8C5A0]">Saved</p>
                <p className="text-base sm:text-lg font-bold font-mono-tabular">
                  {summary.savedCount}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-3xl overflow-hidden border border-[#E2E8E1] bg-[#E4EFE5] h-48 sm:h-60 lg:h-auto lg:min-h-[250px]">
          <SafeImage
            src={HERO_CRAFT_IMAGE}
            alt="Upcycled plastic herb planter and desk organizer on a sunlit wooden workbench"
            className="w-full h-full object-cover"
            fallbackLabel="RePlast Upcycled Crafts"
          />
        </div>
      </section>

      {/* Quick Tools: What Can I Make? + Recycling Guide */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('combine')}
          className="text-left bg-white border border-[#E2E8E1] rounded-2xl p-4 sm:p-5 hover:border-[#174D38]/50 active:scale-[0.99] transition-all flex items-center justify-between gap-4 cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-[#E4EFE5] text-[#174D38] flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#202923]">
                What Can I Make?
              </h2>
              <p className="text-xs text-[#78847C] truncate">
                Combine 2–5 plastic items into one build
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#78847C] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('guide')}
          className="text-left bg-white border border-[#E2E8E1] rounded-2xl p-4 sm:p-5 hover:border-[#174D38]/50 active:scale-[0.99] transition-all flex items-center justify-between gap-4 cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-[#E4EFE5] text-[#174D38] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#202923]">
                Recycling Guide
              </h2>
              <p className="text-xs text-[#78847C] truncate">
                Resin symbols #1–#7 &amp; sorting rules
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#78847C] shrink-0" />
        </button>
      </section>

      {/* Featured Projects (Horizontal Deck on Mobile, 3-Col Grid on Desktop) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#202923]">
            Featured Projects
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="text-xs sm:text-sm font-semibold text-[#174D38] hover:text-[#103B2B] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            Explore all
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex md:grid md:grid-cols-3 gap-4 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 md:mx-0 md:px-0">
          {featuredProjects.slice(0, 3).map((project) => (
            <button
              key={project.id}
              type="button"
              onClick={() => onOpenProject(project)}
              className="group w-[228px] sm:w-[248px] md:w-auto md:min-w-0 shrink-0 text-left bg-white border border-[#E2E8E1] rounded-2xl overflow-hidden hover:border-[#174D38]/50 transition-colors flex flex-col cursor-pointer"
            >
              <div className="h-36 sm:h-40 md:h-auto md:aspect-[4/3] w-full overflow-hidden bg-[#E4EFE5]">
                <SafeImage
                  src={project.imageUrl}
                  alt={project.name}
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  fallbackLabel={project.name}
                />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                <div className="space-y-1">
                  <div className="text-xs text-[#78847C] flex items-center gap-1.5">
                    <span className="font-semibold text-[#174D38]">{project.discoverCategory}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{project.estimatedTime}</span>
                  </div>
                  <h3 className="font-display text-base font-bold text-[#202923] group-hover:text-[#174D38] transition-colors line-clamp-2">
                    {project.name}
                  </h3>
                </div>
                <p className="text-xs text-[#78847C] line-clamp-2">{project.description}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Recently Scanned Items (Notion-Inspired Clean List) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#202923]">
            Recently Scanned
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('scanner')}
            className="text-xs sm:text-sm font-semibold text-[#174D38] hover:text-[#103B2B] whitespace-nowrap cursor-pointer"
          >
            New scan
          </button>
        </div>

        {recentScans.length === 0 ? (
          <div className="bg-white border border-[#E2E8E1] rounded-2xl p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-[#202923]">No scans yet</p>
            <p className="text-xs text-[#78847C]">
              Scan a bottle, tub, or container to see material identification and reuse projects.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-[#E2E8E1] rounded-2xl divide-y divide-[#EEF2ED]">
            {recentScans.slice(0, 4).map((scan) => (
              <button
                key={scan.id}
                type="button"
                onClick={() => onSelectScan(scan)}
                className="w-full text-left px-4 py-3.5 hover:bg-[#F8F8F3] transition-colors flex items-center justify-between gap-3.5 cursor-pointer first:rounded-t-2xl last:rounded-b-2xl"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#E4EFE5] shrink-0 border border-[#E2E8E1]">
                    <SafeImage
                      src={scan.imageUrl}
                      alt={scan.objectName}
                      className="w-full h-full object-cover"
                      fallbackLabel={scan.resinCode}
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm sm:text-base font-semibold text-[#202923] truncate">
                      {scan.objectName}
                    </h3>
                    <div className="text-xs text-[#78847C] flex items-center gap-1.5 font-mono-tabular">
                      <span className="font-semibold text-[#174D38]">{scan.resinCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{scan.confidencePercent}% confidence</span>
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#78847C] shrink-0" />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Daily Eco Tip */}
      <section className="bg-[#E4EFE5] border border-[#CFE0D1] rounded-2xl p-5 flex items-start gap-3.5">
        <span className="w-9 h-9 rounded-xl bg-white text-[#174D38] flex items-center justify-center shrink-0">
          <Leaf className="w-4 h-4" />
        </span>
        <div className="space-y-1 min-w-0 flex-1">
          <div className="text-xs font-medium text-[#174D38]">
            Daily Eco Tip · {dailyTip.tag}
          </div>
          <h3 className="font-display text-sm sm:text-base font-bold text-[#202923]">
            {dailyTip.title}
          </h3>
          <p className="text-xs sm:text-sm text-[#202923]/80 leading-relaxed">{dailyTip.tip}</p>
        </div>
      </section>
    </div>
  );
}
