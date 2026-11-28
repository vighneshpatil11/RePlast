import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bookmark,
  BookOpen,
  ChevronRight,
  Layers,
  Search,
  X,
} from 'lucide-react';
import type {
  DiscoverCategory,
  DiscoverProject,
  ProjectRecommendation,
  SavedProjectRecord,
} from '../types/replast';
import type { AppRoute } from './Header';
import { SafeImage } from './SafeImage';

interface ExploreScreenProps {
  projects: DiscoverProject[];
  savedProjects: SavedProjectRecord[];
  defaultBeginnerOnly?: boolean;
  onOpenProject: (project: ProjectRecommendation) => void;
  onToggleFavorite: (project: ProjectRecommendation) => void;
  onNavigate: (route: AppRoute) => void;
}

const CATEGORIES: DiscoverCategory[] = [
  'All',
  'Trending',
  'Beginner-friendly',
  'Gardening',
  'Home organization',
  'Study accessories',
  'Creative DIY',
];

export function ExploreScreen({
  projects,
  savedProjects,
  defaultBeginnerOnly = false,
  onOpenProject,
  onToggleFavorite,
  onNavigate,
}: ExploreScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<DiscoverCategory>(
    defaultBeginnerOnly ? 'Beginner-friendly' : 'All',
  );

  useEffect(() => {
    if (defaultBeginnerOnly) {
      setActiveCategory('Beginner-friendly');
    }
  }, [defaultBeginnerOnly]);

  const favoriteIds = useMemo(
    () => new Set(savedProjects.filter((p) => p.isFavorite).map((p) => p.id)),
    [savedProjects],
  );

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((project) => {
      if (activeCategory === 'Trending' && !project.trending) return false;
      if (
        activeCategory === 'Beginner-friendly' &&
        project.difficulty !== 'Easy' &&
        project.discoverCategory !== 'Beginner projects'
      ) {
        return false;
      }
      if (
        activeCategory !== 'All' &&
        activeCategory !== 'Trending' &&
        activeCategory !== 'Beginner-friendly' &&
        project.discoverCategory !== activeCategory
      ) {
        return false;
      }

      if (!q) return true;
      const haystack = [
        project.name,
        project.description,
        project.discoverCategory,
        ...(project.plasticTypes || []),
        ...project.requiredMaterials,
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [projects, activeCategory, searchQuery]);

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header & Search */}
      <div className="space-y-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202923]">
            Explore
          </h1>
          <p className="text-sm text-[#78847C]">
            Curated plastic reuse and upcycling builds by room, skill, and material.
          </p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#78847C] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="explore-search" className="sr-only">
            Search plastic upcycling projects
          </label>
          <input
            id="explore-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search planters, desk caddies, PET bottles…"
            className="w-full min-h-[46px] pl-11 pr-11 py-2.5 rounded-2xl bg-white border border-[#E2E8E1] text-sm text-[#202923] placeholder:text-[#78847C] focus:outline-none focus:border-[#174D38]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[#78847C] hover:bg-[#F8F8F3] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter projects by category"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap"
        >
          {CATEGORIES.map((category) => {
            const isActive = activeCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCategory(category)}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#174D38] text-white'
                    : 'bg-white border border-[#E2E8E1] text-[#78847C] hover:border-[#174D38]/40 hover:text-[#202923]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pinterest-Inspired Visual Grid (2-col on mobile, 3-col on desktop) */}
      {filteredProjects.length === 0 ? (
        <div className="bg-white border border-[#E2E8E1] rounded-3xl p-8 text-center space-y-3">
          <p className="font-display text-lg font-bold text-[#202923]">
            No projects match that filter
          </p>
          <p className="text-sm text-[#78847C] max-w-md mx-auto">
            Try clearing your search or switching back to all projects.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setActiveCategory('All');
            }}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-[#E4EFE5] text-[#174D38] text-xs font-semibold hover:bg-[#D5E6D7] cursor-pointer"
          >
            Show all projects
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
          {filteredProjects.map((project) => {
            const isSaved = favoriteIds.has(project.id);
            return (
              <article
                key={project.id}
                className="group bg-white border border-[#E2E8E1] rounded-2xl overflow-hidden hover:border-[#174D38]/50 transition-colors flex flex-col justify-between"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#E4EFE5]">
                  <button
                    type="button"
                    onClick={() => onOpenProject(project)}
                    className="w-full h-full block cursor-pointer"
                    aria-label={`Open ${project.name}`}
                  >
                    <SafeImage
                      src={project.imageUrl}
                      alt={project.name}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                      fallbackLabel={project.name}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(project)}
                    aria-label={
                      isSaved ? `Remove ${project.name} from saved` : `Save ${project.name}`
                    }
                    className={`absolute top-2.5 right-2.5 w-10 h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                      isSaved
                        ? 'bg-[#174D38] border-[#174D38] text-white'
                        : 'bg-white/95 border-[#E2E8E1] text-[#202923] hover:text-[#174D38]'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenProject(project)}
                  className="p-3.5 sm:p-4 flex-1 text-left flex flex-col justify-between gap-2 cursor-pointer"
                >
                  <div className="space-y-1">
                    <div className="text-[11px] sm:text-xs text-[#78847C] flex flex-wrap items-center gap-1">
                      <span className="font-semibold text-[#174D38]">
                        {project.discoverCategory}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{project.estimatedTime}</span>
                    </div>
                    <h2 className="font-display text-sm sm:text-base font-bold text-[#202923] group-hover:text-[#174D38] transition-colors line-clamp-2">
                      {project.name}
                    </h2>
                  </div>

                  <p className="hidden sm:block text-xs text-[#78847C] line-clamp-2">
                    {project.description}
                  </p>
                </button>
              </article>
            );
          })}
        </div>
      )}

      {/* Quick Access to Studio, Guide & Challenges */}
      <section className="pt-2 border-t border-[#E5EAE4] grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigate('combine')}
          className="text-left bg-white border border-[#E2E8E1] rounded-2xl p-4 hover:border-[#174D38]/40 transition-colors flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#E4EFE5] text-[#174D38] flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#202923]">What Can I Make?</p>
              <p className="text-xs text-[#78847C] truncate">Combine 2–5 items</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#78847C] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('guide')}
          className="text-left bg-white border border-[#E2E8E1] rounded-2xl p-4 hover:border-[#174D38]/40 transition-colors flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#E4EFE5] text-[#174D38] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#202923]">Recycling Guide</p>
              <p className="text-xs text-[#78847C] truncate">Resin symbols #1–#7</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#78847C] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('community')}
          className="text-left bg-white border border-[#E2E8E1] rounded-2xl p-4 hover:border-[#174D38]/40 transition-colors flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#E4EFE5] text-[#174D38] flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#202923]">Challenges</p>
              <p className="text-xs text-[#78847C] truncate">Earn Eco Points</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#78847C] shrink-0" />
        </button>
      </section>
    </div>
  );
}
