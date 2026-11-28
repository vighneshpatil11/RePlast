import {
  Award,
  BookOpen,
  Camera,
  Compass,
  Home,
  Layers,
  MessageSquare,
  Recycle,
  User as UserIcon,
} from 'lucide-react';
import type { User } from 'firebase/auth';

export type AppRoute =
  | 'home'
  | 'explore'
  | 'scanner'
  | 'assistant'
  | 'profile'
  | 'combine'
  | 'guide'
  | 'community'
  | 'project-detail';

interface HeaderProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  user: User | null;
  ecoPoints: number;
}

const PRIMARY_SIDEBAR_ITEMS: Array<{
  id: AppRoute;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'scanner', label: 'Scan', icon: Camera },
  { id: 'assistant', label: 'AI Assistant', icon: MessageSquare },
  { id: 'profile', label: 'Profile', icon: UserIcon },
];

const SECONDARY_SIDEBAR_ITEMS: Array<{
  id: AppRoute;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'combine', label: 'What Can I Make?', icon: Layers },
  { id: 'guide', label: 'Recycling Guide', icon: BookOpen },
  { id: 'community', label: 'Challenges', icon: Award },
];

export function MobileTopBar({
  onNavigate,
  ecoPoints,
}: {
  onNavigate: (route: AppRoute) => void;
  ecoPoints: number;
}) {
  return (
    <header className="md:hidden sticky top-0 shrink-0 z-30 bg-[#F8F8F3]/95 backdrop-blur-md border-b border-[#E5EAE4] pt-safe">
      <div className="px-4 h-12 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-[#174D38] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="w-7 h-7 rounded-lg bg-[#174D38] text-white flex items-center justify-center">
            <Recycle className="w-4 h-4" />
          </span>
          RePlast
        </button>

        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="min-h-[36px] px-3 py-1 rounded-xl bg-white border border-[#E2E8E1] text-xs font-semibold text-[#174D38] font-mono-tabular whitespace-nowrap shrink-0 cursor-pointer"
        >
          {ecoPoints} pts
        </button>
      </div>
    </header>
  );
}

export function DesktopSidebar({ activeRoute, onNavigate, user, ecoPoints }: HeaderProps) {
  return (
    <aside
      aria-label="Desktop sidebar navigation"
      className="hidden md:flex md:w-64 lg:w-72 shrink-0 flex-col justify-between h-full bg-white border-r border-[#E5EAE4] p-5 overflow-y-auto"
    >
      <div className="space-y-6">
        {/* Brand Header */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="w-full text-left flex items-center gap-3 p-1.5 rounded-xl hover:bg-[#F8F8F3] transition-colors cursor-pointer"
        >
          <span className="w-10 h-10 rounded-xl bg-[#174D38] text-white flex items-center justify-center shrink-0">
            <Recycle className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <span className="block font-display text-xl font-bold tracking-tight text-[#174D38]">
              RePlast
            </span>
            <span className="block text-[11px] text-[#78847C] truncate">
              Don&apos;t Throw It. Transform It.
            </span>
          </div>
        </button>

        {/* Primary Action */}
        <button
          type="button"
          onClick={() => onNavigate('scanner')}
          className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#174D38] text-white text-sm font-semibold hover:bg-[#103B2B] active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 whitespace-nowrap cursor-pointer"
        >
          <Camera className="w-4 h-4" />
          Scan Plastic Waste
        </button>

        {/* Primary 5 Sections */}
        <nav aria-label="Main sections" className="space-y-1">
          {PRIMARY_SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#E4EFE5] text-[#174D38] font-semibold'
                    : 'text-[#78847C] hover:bg-[#F8F8F3] hover:text-[#202923]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={isActive ? 2.2 : 1.8} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Secondary Tools */}
        <div className="pt-4 border-t border-[#E5EAE4] space-y-1">
          <p className="px-3.5 pb-1 text-xs font-medium text-[#78847C]">More</p>
          {SECONDARY_SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full min-h-[40px] px-3.5 py-2 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#E4EFE5] text-[#174D38] font-semibold'
                    : 'text-[#78847C] hover:bg-[#F8F8F3] hover:text-[#202923]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={isActive ? 2.2 : 1.8} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom User & Eco Points Card */}
      <button
        type="button"
        onClick={() => onNavigate('profile')}
        className="w-full text-left p-3.5 rounded-2xl bg-[#F8F8F3] border border-[#E5EAE4] hover:border-[#174D38]/40 transition-colors flex items-center justify-between gap-3 cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#E4EFE5] border border-[#D4E2D5] flex items-center justify-center text-[#174D38] overflow-hidden shrink-0">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Profile'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <UserIcon className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#202923] truncate">
              {user ? user.displayName || 'RePlast Member' : 'Guest Session'}
            </p>
            <p className="text-[11px] text-[#78847C] font-mono-tabular">
              {ecoPoints} Eco Points
            </p>
          </div>
        </div>
      </button>
    </aside>
  );
}
