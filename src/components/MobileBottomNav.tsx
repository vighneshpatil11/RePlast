import { Camera, Compass, Home, MessageSquare, User } from 'lucide-react';
import type { AppRoute } from './Header';

interface MobileBottomNavProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  hidden?: boolean;
}

const LEFT_TABS: Array<{ id: AppRoute; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'explore', label: 'Explore', icon: Compass },
];

const RIGHT_TABS: Array<{ id: AppRoute; label: string; icon: typeof Home }> = [
  { id: 'assistant', label: 'AI Chat', icon: MessageSquare },
  { id: 'profile', label: 'Profile', icon: User },
];

export function MobileBottomNav({ activeRoute, onNavigate, hidden = false }: MobileBottomNavProps) {
  if (hidden) return null;

  const isScanActive = activeRoute === 'scanner';

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E5EAE4] pb-safe"
    >
      <div className="grid grid-cols-5 items-center h-16 px-1">
        {LEFT_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeRoute === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive ? 'text-[#174D38]' : 'text-[#78847C] hover:text-[#202923]'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.3 : 1.8} />
              <span className="text-[11px] font-semibold tracking-tight">{tab.label}</span>
            </button>
          );
        })}

        {/* Prominent Central Scan Action */}
        <div className="flex flex-col items-center justify-center">
          <button
            type="button"
            onClick={() => onNavigate('scanner')}
            aria-label="Scan plastic waste"
            className={`-mt-3.5 w-12 h-12 rounded-2xl flex items-center justify-center shadow-md transition-transform active:scale-95 cursor-pointer ${
              isScanActive
                ? 'bg-[#103B2B] text-white ring-4 ring-[#A8C5A0]/50'
                : 'bg-[#174D38] text-white hover:bg-[#103B2B]'
            }`}
          >
            <Camera className="w-5 h-5" strokeWidth={2.2} />
          </button>
          <span
            className={`text-[10px] font-semibold mt-0.5 tracking-tight whitespace-nowrap ${
              isScanActive ? 'text-[#174D38]' : 'text-[#78847C]'
            }`}
          >
            Scan
          </span>
        </div>

        {RIGHT_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeRoute === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive ? 'text-[#174D38]' : 'text-[#78847C] hover:text-[#202923]'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.3 : 1.8} />
              <span className="text-[11px] font-semibold tracking-tight">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
