import { Menu, Upload, X } from 'lucide-react';

export type ActiveTab = 'browse' | 'recent' | 'my-uploads';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenUpload: () => void;
  onOpenAuth: () => void;
  isSignedIn: boolean;
  mobileMenuOpen: boolean;
  onToggleMobileMenu: () => void;
}

export function TopBar({
  activeTab,
  onSelectTab,
  onOpenUpload,
  onOpenAuth,
  isSignedIn,
  mobileMenuOpen,
  onToggleMobileMenu,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200">
      <div className="h-full max-w-[1440px] mx-auto px-4 sm:px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-label={mobileMenuOpen ? 'Close departments menu' : 'Open departments menu'}
            className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('browse')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
          >
            CampusVault
          </button>
        </div>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden sm:flex items-center gap-6 text-sm font-medium"
        >
          <button
            type="button"
            onClick={() => onSelectTab('browse')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
              activeTab === 'browse'
                ? 'text-slate-900 border-[#1D4ED8]'
                : 'text-slate-600 border-transparent hover:text-slate-900'
            }`}
          >
            Browse
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('recent')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
              activeTab === 'recent'
                ? 'text-slate-900 border-[#1D4ED8]'
                : 'text-slate-600 border-transparent hover:text-slate-900'
            }`}
          >
            Recent Uploads
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('my-uploads')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
              activeTab === 'my-uploads'
                ? 'text-slate-900 border-[#1D4ED8]'
                : 'text-slate-600 border-transparent hover:text-slate-900'
            }`}
          >
            My Uploads
          </button>
          <button
            type="button"
            onClick={onOpenAuth}
            className="py-1 text-slate-600 hover:text-slate-900 border-b-2 border-transparent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSignedIn ? 'Account' : 'Sign In'}
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1D4ED8]"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Upload Material</span>
          </button>
        </div>
      </div>
    </header>
  );
}
