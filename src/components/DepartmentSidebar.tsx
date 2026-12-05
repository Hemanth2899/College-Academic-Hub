import { Building2, LogOut, UserCircle2 } from 'lucide-react';
import { DEPARTMENTS } from '../lib/constants';
import type { UserProfile } from '../lib/firestore';
import type { ActiveTab } from './TopBar';

interface DepartmentSidebarProps {
  selectedDepartmentId: string;
  onSelectDepartment: (departmentId: string) => void;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  userEmail: string | null;
  userDisplayName: string | null;
  userProfile: UserProfile | null;
  onOpenAuth: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function DepartmentSidebar({
  selectedDepartmentId,
  onSelectDepartment,
  activeTab,
  onSelectTab,
  userEmail,
  userDisplayName,
  userProfile,
  onOpenAuth,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: DepartmentSidebarProps) {
  const sidebarBody = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Mobile-only navigation switcher */}
      <div className="sm:hidden p-4 border-b border-slate-200 space-y-1">
        <p className="text-xs font-medium text-slate-500 px-2 pb-1">Navigation</p>
        {(
          [
            { id: 'browse', label: 'Browse Departments' },
            { id: 'recent', label: 'Recent Uploads' },
            { id: 'my-uploads', label: 'My Uploads' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onSelectTab(item.id);
              onCloseMobile();
            }}
            className={`w-full text-left px-3 py-2 text-sm rounded-lg transition-colors cursor-pointer ${
              activeTab === item.id
                ? 'bg-slate-100 text-slate-900 font-medium'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Department list */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="flex items-center gap-2 px-2 pb-3 text-xs font-medium text-slate-500">
          <Building2 className="w-3.5 h-3.5 shrink-0" />
          <span>Departments</span>
        </div>
        <div className="space-y-1">
          {DEPARTMENTS.map((dept) => {
            const isSelected = activeTab === 'browse' && selectedDepartmentId === dept.id;
            return (
              <button
                key={dept.id}
                type="button"
                onClick={() => {
                  onSelectDepartment(dept.id);
                  onCloseMobile();
                }}
                className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors cursor-pointer group ${
                  isSelected
                    ? 'bg-blue-50 text-[#1D4ED8]'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`font-display text-sm font-semibold whitespace-nowrap ${
                      isSelected ? 'text-[#1D4ED8]' : 'text-slate-900'
                    }`}
                  >
                    {dept.shortName}
                  </span>
                  <span className="text-[11px] text-slate-400 truncate">{dept.faculty}</span>
                </div>
                <p
                  className={`text-xs truncate mt-0.5 ${
                    isSelected ? 'text-blue-700/80' : 'text-slate-500'
                  }`}
                >
                  {dept.name}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Student Profile Footer */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/70">
        {userDisplayName || userEmail ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                onOpenAuth();
                onCloseMobile();
              }}
              className="w-full text-left flex items-start gap-2.5 group cursor-pointer"
            >
              <UserCircle2 className="w-8 h-8 text-slate-400 group-hover:text-[#1D4ED8] shrink-0 transition-colors" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 truncate">
                  {userProfile?.displayName || userDisplayName || 'Student'}
                </p>
                <p className="text-xs text-slate-500 font-mono tabular-nums truncate">
                  {userProfile?.phoneNumber || userEmail || 'Add phone number'}
                </p>
              </div>
            </button>
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  onOpenAuth();
                  onCloseMobile();
                }}
                className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
              >
                Edit profile
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-slate-600 leading-relaxed">
              Sign in with Google and your phone number to add subjects and share files up to 99 MB.
            </p>
            <button
              type="button"
              onClick={() => {
                onOpenAuth();
                onCloseMobile();
              }}
              className="w-full px-3 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors cursor-pointer"
            >
              Student Sign In
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-16 h-[calc(100vh-4rem)]">
        {sidebarBody}
      </aside>

      {/* Mobile slide-over */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-50">{sidebarBody}</aside>
        </div>
      )}
    </>
  );
}
