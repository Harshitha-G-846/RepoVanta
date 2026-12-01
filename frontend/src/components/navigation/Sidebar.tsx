import React from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, 
  FolderGit2, 
  FileCode2, 
  Sparkles, 
  ShieldAlert, 
  GitBranch, 
  GraduationCap,
  Terminal,
  Settings as SettingsIcon,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';

interface SidebarProps {
  onOpenImport: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

interface NavItem {
  name: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  isImplemented: boolean;
  phase?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  onOpenImport,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const navItems: NavItem[] = [
    { 
      name: 'Dashboard', 
      path: '/dashboard', 
      icon: LayoutDashboard, 
      isImplemented: true 
    },
    { 
      name: 'My Repositories', 
      path: '/repositories', 
      icon: FolderGit2, 
      isImplemented: true 
    },
    { 
      name: 'Code Explorer', 
      path: '/explorer', 
      icon: FileCode2, 
      isImplemented: true 
    },
    { 
      name: 'Code Quality', 
      path: '/quality', 
      icon: Sparkles, 
      isImplemented: true 
    },
    { 
      name: 'Security Analysis', 
      path: '/security', 
      icon: ShieldAlert, 
      isImplemented: true 
    },
    { 
      name: 'Git Insights', 
      path: '/git-insights', 
      icon: GitBranch, 
      isImplemented: true 
    },
    { 
      name: 'Learning Path', 
      path: '/learning', 
      icon: GraduationCap, 
      isImplemented: true 
    },
    { 
      name: 'Python Workspace', 
      path: '/workspace/python', 
      icon: Terminal, 
      isImplemented: true 
    },
    { 
      name: 'Settings', 
      path: '/settings', 
      icon: SettingsIcon, 
      isImplemented: true 
    },
  ];

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-30 h-screen ${
        isCollapsed ? 'w-20' : 'w-64'
      } flex-shrink-0 border-r border-rv-beige/70 dark:border-rv-darkBorder bg-rv-beige/30 dark:bg-rv-darkSurface flex flex-col justify-between transition-all duration-300 ease-in-out select-none`}
    >
      <div className="flex-1 flex flex-col min-h-0">
        {/* Logo Section & Collapse Toggle */}
        <div
          className={`h-16 flex-shrink-0 flex items-center ${
            isCollapsed ? 'justify-between px-3' : 'justify-between px-5'
          } border-b border-rv-beige/70 dark:border-rv-darkBorder`}
        >
          {isCollapsed ? (
            <div className="flex items-center justify-center">
              <BrandLogo size="sm" showText={false} />
            </div>
          ) : (
            <BrandLogo size="md" showText={true} />
          )}

          {onToggleCollapse && (
            <button
              onClick={onToggleCollapse}
              className="p-1.5 rounded-lg text-rv-brown/60 dark:text-rv-darkMuted hover:text-rv-brown dark:hover:text-rv-darkText hover:bg-rv-beige/60 dark:hover:bg-rv-darkSurface2 transition-colors shrink-0"
              title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
              aria-label={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            >
              {isCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 text-rv-gold" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Quick Action: Import Repo */}
        <div className={`flex-shrink-0 p-3 ${isCollapsed ? 'flex justify-center' : ''}`}>
          <button
            onClick={onOpenImport}
            className={`${
              isCollapsed
                ? 'w-10 h-10 p-0 rounded-xl justify-center'
                : 'w-full px-4 py-2.5 rounded-lg justify-center'
            } flex items-center gap-2 bg-rv-gold hover:bg-rv-goldHover text-rv-ivory font-medium shadow-sm transition-all text-sm active:scale-[0.98]`}
            title="Import Repository"
            aria-label="Import Repository"
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span>Import Repository</span>}
          </button>
        </div>

        {/* Navigation Links with internal scroll if height is constrained */}
        <nav className="flex-1 overflow-y-auto px-2 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.name}
                to={item.path}
                title={item.name}
                className={({ isActive }) =>
                  `flex items-center ${
                    isCollapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2'
                  } rounded-lg text-sm font-medium transition-all group relative ${
                    isActive
                      ? 'bg-rv-gold text-rv-ivory shadow-xs'
                      : 'text-rv-brown dark:text-rv-darkText hover:bg-rv-beige/50 dark:hover:bg-rv-darkSurface2'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span className="truncate">{item.name}</span>}

                {/* Floating Tooltip in Collapsed Mode */}
                {isCollapsed && (
                  <div className="absolute left-full ml-2 px-2.5 py-1 rounded-md bg-stone-900 text-white text-xs font-semibold whitespace-nowrap shadow-lg opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50">
                    {item.name}
                  </div>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Footer / Version */}
      <div
        className={`flex-shrink-0 p-3 border-t border-rv-beige/70 dark:border-rv-darkBorder text-xs text-rv-brown/60 dark:text-rv-darkMuted flex flex-col gap-1 ${
          isCollapsed ? 'items-center text-center' : ''
        }`}
      >
        {isCollapsed ? (
          <span
            className="px-1.5 py-0.5 rounded bg-rv-gold/15 text-rv-gold font-mono font-bold text-[10px]"
            title="RepoVanta v0.1.0"
          >
            v0.1
          </span>
        ) : (
          <>
            <div className="flex items-center justify-between font-mono">
              <span>RepoVanta v0.1.0</span>
              <span className="px-1.5 py-0.2 rounded bg-rv-gold/15 text-rv-gold font-semibold text-[10px]">
                Active
              </span>
            </div>
            <p className="text-[11px] leading-tight">Understand your codebase. See the bigger picture.</p>
          </>
        )}
      </div>
    </aside>
  );
};
