import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Home,
  ShieldCheck,
  Stethoscope,
  Video,
  Lock,
} from 'lucide-react';
import type { AppTab } from './navigation/appNavigationConfig.tsx';

interface AdminPortalQuickBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const QUICK_PORTALS: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Patient', icon: <Home className="w-3.5 h-3.5" /> },
  { id: 'verify', label: 'Doctor/Staff', icon: <Stethoscope className="w-3.5 h-3.5" /> },
  { id: 'track', label: 'Track/Fleet', icon: <Compass className="w-3.5 h-3.5" /> },
  { id: 'video', label: 'Video', icon: <Video className="w-3.5 h-3.5" /> },
  { id: 'vault', label: 'Vault', icon: <Lock className="w-3.5 h-3.5" /> },
];

export const AdminPortalQuickBar: React.FC<AdminPortalQuickBarProps> = ({
  activeTab,
  onSelectTab,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  if (activeTab === 'admin') return null;

  if (collapsed) {
    return (
      <div className="fixed bottom-20 left-3 z-40">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label="Expand Admin portal switcher"
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700/60 bg-slate-900/95 text-white px-3 py-2 text-xs font-semibold shadow-lg backdrop-blur-xs hover:bg-slate-800"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Admin</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="admin-portal-quick-bar"
      className="fixed bottom-20 left-3 right-3 sm:right-auto z-40 flex items-center gap-1 rounded-2xl border border-emerald-700/40 bg-slate-900/95 text-white px-2 py-1.5 shadow-xl backdrop-blur-md overflow-x-auto max-w-[calc(100vw-24px)]"
    >
      <button
        type="button"
        onClick={() => onSelectTab('admin')}
        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-white whitespace-nowrap shrink-0"
      >
        <ShieldCheck className="w-3.5 h-3.5" />
        Admin Editor
      </button>
      <div className="h-5 w-px bg-slate-700 mx-0.5 shrink-0" />
      {QUICK_PORTALS.map((portal) => {
        const isCurrent = activeTab === portal.id;
        return (
          <button
            key={portal.id}
            type="button"
            onClick={() => onSelectTab(portal.id)}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
              isCurrent
                ? 'bg-white/20 text-white'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            {portal.icon}
            {portal.label}
          </button>
        );
      })}
      <button
        type="button"
        onClick={() => setCollapsed(true)}
        aria-label="Collapse Admin portal switcher"
        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white shrink-0"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
