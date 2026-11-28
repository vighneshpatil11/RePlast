import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bookmark,
  Camera,
  CheckCircle2,
  Compass,
  LogIn,
  LogOut,
  RotateCcw,
  Settings,
  User as UserIcon,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  ProjectRecommendation,
  SavedProjectRecord,
  ScanAnalysisResult,
  UserActivitySummary,
  UserPreferences,
} from '../types/replast';
import type { AppRoute } from './Header';
import { SafeImage } from './SafeImage';

interface ProfileActivityProps {
  user: User | null;
  authLoading: boolean;
  summary: UserActivitySummary;
  savedProjects: SavedProjectRecord[];
  scans: ScanAnalysisResult[];
  preferences: UserPreferences;
  onUpdatePreferences: (updater: (prev: UserPreferences) => UserPreferences) => void;
  onResetGuestData: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenProject: (project: ProjectRecommendation) => void;
  onSelectScan: (scan: ScanAnalysisResult) => void;
  onNavigate: (route: AppRoute) => void;
}

interface ActivityEntry {
  id: string;
  label: string;
  detail: string;
  timestampIso: string;
  kind: 'scan' | 'completed' | 'saved';
  onClick: () => void;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recently';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function ProfileActivity({
  user,
  authLoading,
  summary,
  savedProjects,
  scans,
  preferences,
  onUpdatePreferences,
  onResetGuestData,
  onSignIn,
  onSignOut,
  onOpenProject,
  onSelectScan,
  onNavigate,
}: ProfileActivityProps) {
  const [tab, setTab] = useState<'favorites' | 'completed' | 'scans' | 'activity' | 'settings'>(
    'favorites',
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const favorites = savedProjects.filter((p) => p.isFavorite);
  const completed = savedProjects.filter((p) => p.isCompleted);

  const activityFeed = useMemo<ActivityEntry[]>(() => {
    const entries: ActivityEntry[] = [];

    for (const scan of scans) {
      entries.push({
        id: `act_scan_${scan.id}`,
        label: `Scanned ${scan.objectName}`,
        detail: `${scan.resinCode} · ${scan.confidencePercent}% confidence`,
        timestampIso: scan.createdAtIso,
        kind: 'scan',
        onClick: () => onSelectScan(scan),
      });
    }

    for (const proj of savedProjects) {
      if (proj.isCompleted) {
        entries.push({
          id: `act_done_${proj.id}`,
          label: `Completed ${proj.name}`,
          detail: `+50 Eco Points · ${proj.estimatedTime}`,
          timestampIso: proj.updatedAtIso,
          kind: 'completed',
          onClick: () => onOpenProject(proj),
        });
      } else if (proj.isFavorite) {
        entries.push({
          id: `act_save_${proj.id}`,
          label: `Saved ${proj.name}`,
          detail: `${proj.category === 'Upcycle' ? 'Create' : proj.category} · ${proj.difficulty}`,
          timestampIso: proj.updatedAtIso,
          kind: 'saved',
          onClick: () => onOpenProject(proj),
        });
      }
    }

    return entries
      .sort((a, b) => new Date(b.timestampIso).getTime() - new Date(a.timestampIso).getTime())
      .slice(0, 12);
  }, [scans, savedProjects, onOpenProject, onSelectScan]);

  const handleSignInClick = async () => {
    setAuthError(null);
    try {
      await onSignIn();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.',
      );
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Account & Sync Header */}
      <section className="bg-white border border-[#E2E8E1] rounded-3xl p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#E4EFE5] border border-[#D4E2D5] flex items-center justify-center text-[#174D38] shrink-0 overflow-hidden">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'User profile'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <UserIcon className="w-6 h-6" />
            )}
          </div>
          <div className="space-y-1 min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#202923] truncate">
              {user ? user.displayName || 'RePlast Member' : 'Local Guest Session'}
            </h1>
            <p className="text-xs sm:text-sm text-[#78847C]">
              {user
                ? 'Synced with Firebase. Saved projects, scans, and Eco Points persist across devices.'
                : 'Sign in with Google to back up your scans, builds, and Eco Points.'}
            </p>
          </div>
        </div>

        <div className="shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => void onSignOut()}
              disabled={authLoading}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-2xl border border-[#E2E8E1] text-sm font-semibold text-[#202923] hover:bg-[#F8F8F3] inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSignInClick()}
              disabled={authLoading}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#174D38] text-white text-sm font-semibold hover:bg-[#103B2B] inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Sign In with Google
            </button>
          )}
        </div>
      </section>

      {authError && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-900"
        >
          {authError}
        </div>
      )}

      {/* Activity Counters */}
      <section className="bg-white border border-[#E2E8E1] rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E5EAE4]">
        <div className="p-4 sm:p-6">
          <p className="text-xs font-medium text-[#78847C]">Scanned Items</p>
          <p className="mt-1 text-2xl font-bold text-[#202923] font-mono-tabular">
            {summary.scannedCount}
          </p>
        </div>
        <div className="p-4 sm:p-6">
          <p className="text-xs font-medium text-[#78847C]">Completed</p>
          <p className="mt-1 text-2xl font-bold text-[#202923] font-mono-tabular">
            {summary.completedCount}
          </p>
        </div>
        <div className="p-4 sm:p-6">
          <p className="text-xs font-medium text-[#78847C]">Saved Projects</p>
          <p className="mt-1 text-2xl font-bold text-[#202923] font-mono-tabular">
            {summary.savedCount}
          </p>
        </div>
        <div className="p-4 sm:p-6">
          <p className="text-xs font-medium text-[#78847C]">Eco Points</p>
          <p className="mt-1 text-2xl font-bold text-[#174D38] font-mono-tabular">
            {summary.ecoPoints}
          </p>
        </div>
      </section>

      {/* Profile & Settings Tabs */}
      <section className="space-y-4">
        <div
          role="tablist"
          aria-label="Profile sections"
          className="flex items-center gap-1 p-1 bg-[#E4EFE5] rounded-xl overflow-x-auto no-scrollbar"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'favorites'}
            onClick={() => setTab('favorites')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'favorites'
                ? 'bg-white text-[#174D38] shadow-xs'
                : 'text-[#78847C] hover:text-[#202923]'
            }`}
          >
            Saved ({favorites.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'completed'}
            onClick={() => setTab('completed')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'completed'
                ? 'bg-white text-[#174D38] shadow-xs'
                : 'text-[#78847C] hover:text-[#202923]'
            }`}
          >
            Completed ({completed.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'scans'}
            onClick={() => setTab('scans')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'scans'
                ? 'bg-white text-[#174D38] shadow-xs'
                : 'text-[#78847C] hover:text-[#202923]'
            }`}
          >
            Scans ({scans.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'activity'}
            onClick={() => setTab('activity')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'activity'
                ? 'bg-white text-[#174D38] shadow-xs'
                : 'text-[#78847C] hover:text-[#202923]'
            }`}
          >
            Activity
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'settings'}
            onClick={() => setTab('settings')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'settings'
                ? 'bg-white text-[#174D38] shadow-xs'
                : 'text-[#78847C] hover:text-[#202923]'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            Settings
          </button>
        </div>

        {tab === 'favorites' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {favorites.length === 0 ? (
              <div className="md:col-span-2 bg-white border border-[#E2E8E1] rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-[#202923]">No saved projects yet</p>
                <p className="text-xs text-[#78847C]">
                  Bookmark any build in Explore or Scan Results to keep its step-by-step instructions handy.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('explore')}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#E4EFE5] text-[#174D38] text-xs font-semibold hover:bg-[#D5E6D7] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                  Browse Explore
                </button>
              </div>
            ) : (
              favorites.map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => onOpenProject(proj)}
                  className="text-left bg-white border border-[#E2E8E1] rounded-2xl p-5 hover:border-[#174D38]/50 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs text-[#78847C] flex items-center gap-1.5">
                      <Bookmark className="w-3.5 h-3.5 text-[#174D38]" />
                      <span>{proj.category === 'Upcycle' ? 'Create' : proj.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{proj.estimatedTime}</span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[#202923] truncate">
                      {proj.name}
                    </h3>
                    <p className="text-xs text-[#78847C] line-clamp-1">{proj.description}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#78847C] shrink-0" />
                </button>
              ))
            )}
          </div>
        )}

        {tab === 'completed' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {completed.length === 0 ? (
              <div className="md:col-span-2 bg-white border border-[#E2E8E1] rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-[#202923]">No completed projects yet</p>
                <p className="text-xs text-[#78847C]">
                  Finish a project guide and select &ldquo;Mark Completed&rdquo; to earn +50 Eco Points.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('explore')}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#E4EFE5] text-[#174D38] text-xs font-semibold hover:bg-[#D5E6D7] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                  Find a Starter Project
                </button>
              </div>
            ) : (
              completed.map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => onOpenProject(proj)}
                  className="text-left bg-white border border-[#E2E8E1] rounded-2xl p-5 hover:border-[#174D38]/50 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs text-[#174D38] flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Completed</span>
                      <span aria-hidden="true">·</span>
                      <span>{proj.category === 'Upcycle' ? 'Create' : proj.category}</span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[#202923] truncate">
                      {proj.name}
                    </h3>
                    <p className="text-xs text-[#78847C] line-clamp-1">{proj.description}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#78847C] shrink-0" />
                </button>
              ))
            )}
          </div>
        )}

        {tab === 'scans' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {scans.length === 0 ? (
              <div className="md:col-span-2 bg-white border border-[#E2E8E1] rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-[#202923]">No scanned items yet</p>
                <button
                  type="button"
                  onClick={() => onNavigate('scanner')}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#174D38] text-white text-xs font-semibold hover:bg-[#103B2B] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Scan Plastic Waste
                </button>
              </div>
            ) : (
              scans.map((scan) => (
                <button
                  key={scan.id}
                  type="button"
                  onClick={() => onSelectScan(scan)}
                  className="text-left bg-white border border-[#E2E8E1] rounded-2xl p-4 sm:p-5 hover:border-[#174D38]/50 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#E4EFE5] shrink-0 border border-[#E2E8E1]">
                      <SafeImage
                        src={scan.imageUrl}
                        alt={scan.objectName}
                        className="w-full h-full object-cover"
                        fallbackLabel={scan.resinCode}
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs text-[#78847C] font-mono-tabular">
                        <span className="font-semibold text-[#174D38]">{scan.resinCode}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{scan.confidencePercent}%</span>
                      </div>
                      <h3 className="font-display text-sm sm:text-base font-semibold text-[#202923] truncate">
                        {scan.objectName}
                      </h3>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#78847C] shrink-0" />
                </button>
              ))
            )}
          </div>
        )}

        {tab === 'activity' && (
          <div className="bg-white border border-[#E2E8E1] rounded-2xl divide-y divide-[#E5EAE4]">
            {activityFeed.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#78847C]">
                Your scans, saved ideas, and completed builds will appear here.
              </div>
            ) : (
              activityFeed.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={entry.onClick}
                  className="w-full text-left px-5 py-4 hover:bg-[#F8F8F3] transition-colors flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#E4EFE5] text-[#174D38] flex items-center justify-center shrink-0">
                      {entry.kind === 'scan' ? (
                        <Camera className="w-4 h-4" />
                      ) : entry.kind === 'completed' ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Activity className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#202923] truncate">{entry.label}</p>
                      <p className="text-xs text-[#78847C] truncate">{entry.detail}</p>
                    </div>
                  </div>
                  <span className="text-xs text-[#78847C] font-mono-tabular shrink-0">
                    {formatShortDate(entry.timestampIso)}
                  </span>
                </button>
              ))
            )}
          </div>
        )}

        {tab === 'settings' && (
          <div className="bg-white border border-[#E2E8E1] rounded-2xl divide-y divide-[#E5EAE4]">
            <div className="p-5 flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#202923]">
                  Default Explore to Beginner-friendly
                </p>
                <p className="text-xs text-[#78847C]">
                  Automatically filter the Explore feed to quick, low-tool starter projects.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.beginnerOnlyExplore}
                onClick={() =>
                  onUpdatePreferences((prev) => ({
                    ...prev,
                    beginnerOnlyExplore: !prev.beginnerOnlyExplore,
                  }))
                }
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                  preferences.beginnerOnlyExplore ? 'bg-[#174D38]' : 'bg-[#D6DED5]'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    preferences.beginnerOnlyExplore ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="p-5 flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#202923]">
                  Auto-expand scan inspection cues
                </p>
                <p className="text-xs text-[#78847C]">
                  Show detailed polymer reasoning and local verification notes open on new scans.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.showVisualDisclaimers}
                onClick={() =>
                  onUpdatePreferences((prev) => ({
                    ...prev,
                    showVisualDisclaimers: !prev.showVisualDisclaimers,
                  }))
                }
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                  preferences.showVisualDisclaimers ? 'bg-[#174D38]' : 'bg-[#D6DED5]'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    preferences.showVisualDisclaimers ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {!user && (
              <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-[#202923]">Reset local guest session</p>
                  <p className="text-xs text-[#78847C]">
                    Clear local scans, saved projects, and Eco Points stored in this browser.
                  </p>
                </div>

                {confirmReset ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onResetGuestData();
                        setConfirmReset(false);
                      }}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-red-700 text-white text-xs font-semibold hover:bg-red-800 cursor-pointer"
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E2E8E1] text-xs font-semibold text-[#202923] hover:bg-[#F8F8F3] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E2E8E1] text-xs font-semibold text-[#202923] hover:bg-[#F8F8F3] inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Guest Data
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
