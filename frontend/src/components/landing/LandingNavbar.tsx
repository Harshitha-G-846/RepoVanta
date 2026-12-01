import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, GitBranch, Menu, X } from 'lucide-react';

interface LandingNavbarProps {
  onNavigateSection?: (sectionId: string) => void;
}

const NAV_LINKS = [
  { label: 'Home', target: 'home' },
  { label: 'Features', target: 'features' },
  { label: 'How it Works', target: 'how-it-works' },
  { label: 'About', target: 'about' },
];

export const LandingNavbar: React.FC<LandingNavbarProps> = ({ onNavigateSection }) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSectionClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    setMobileOpen(false);
    if (onNavigateSection) {
      onNavigateSection(id);
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 w-full bg-[#211A17]/95 backdrop-blur-md border-b border-[#4E3A32]/80 shadow-[0_8px_24px_-10px_rgba(12,8,6,0.75)]">
      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
        {/* LEFT: Compact Branching Logo + Wordmark + Tagline */}
        <Link to="/" className="flex items-center gap-3 group shrink-0">
          <div className="w-8 h-8 rounded bg-[#30231E] border border-[#4E3A32] flex items-center justify-center text-[#B08401] group-hover:border-[#B08401]/70 transition-colors">
            <GitBranch className="w-4 h-4" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="font-mono font-bold text-base tracking-tight text-[#FAF6F2]">
              Repo<span className="text-[#B08401]">Vanta</span>
            </span>
            <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#DED1BD]/70 mt-0.5">
              Codebase Intelligence
            </span>
          </div>
        </Link>

        {/* CENTER: Desktop Anchor Navigation */}
        <nav aria-label="Landing Navigation" className="hidden md:flex items-center gap-8">
          {NAV_LINKS.map((item) => (
            <a
              key={item.target}
              href={`#${item.target}`}
              onClick={(e) => handleSectionClick(e, item.target)}
              className="text-sm font-medium text-[#DED1BD]/85 hover:text-[#FAF6F2] transition-colors"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* RIGHT: Auth Placeholders + Mobile Toggle */}
        <div className="hidden md:flex items-center gap-4 shrink-0">
          <Link
            to="/login"
            className="text-sm font-medium text-[#DED1BD] hover:text-[#FAF6F2] px-2.5 py-1.5 transition-colors"
          >
            Log in
          </Link>
          <Link
            to="/register"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#B08401] hover:bg-[#967001] text-[#211A17] text-sm font-semibold transition-all duration-150 group"
          >
            <span>Get Started</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileOpen}
          className="md:hidden p-2 rounded border border-[#4E3A32] bg-[#30231E] text-[#FAF6F2] hover:border-[#B08401]"
        >
          {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        </button>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-[#4E3A32]/70 bg-[#211A17]/98 px-5 py-4 space-y-3 shadow-lg">
          <nav aria-label="Mobile Navigation" className="flex flex-col space-y-1">
            {NAV_LINKS.map((item) => (
              <a
                key={item.target}
                href={`#${item.target}`}
                onClick={(e) => handleSectionClick(e, item.target)}
                className="py-2 text-sm font-medium text-[#DED1BD] hover:text-[#FAF6F2]"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="pt-3 border-t border-[#4E3A32]/60 flex flex-col sm:flex-row gap-2.5">
            <Link
              to="/login"
              onClick={() => setMobileOpen(false)}
              className="flex-1 text-center py-2.5 rounded border border-[#4E3A32] bg-[#30231E] text-sm font-medium text-[#FAF6F2]"
            >
              Log in
            </Link>
            <Link
              to="/register"
              onClick={() => setMobileOpen(false)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded bg-[#B08401] text-[#211A17] text-sm font-semibold"
            >
              <span>Get Started</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
};
