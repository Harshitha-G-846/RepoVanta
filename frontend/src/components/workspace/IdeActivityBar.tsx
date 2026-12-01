import React from 'react';
import { Files, Search, Settings, GraduationCap, BookOpen } from 'lucide-react';
import { getWorkspaceThemeTokens, type WorkspaceThemeMode } from './workspaceTheme';

export type ActivityPanel = 'explorer' | 'search' | 'examples' | 'learning' | 'settings';

interface IdeActivityBarProps {
  activePanel: ActivityPanel | null;
  onTogglePanel: (panel: ActivityPanel) => void;
  hasLearningContext: boolean;
  theme: WorkspaceThemeMode;
}

export const IdeActivityBar: React.FC<IdeActivityBarProps> = ({
  activePanel,
  onTogglePanel,
  hasLearningContext,
  theme,
}) => {
  const t = getWorkspaceThemeTokens(theme);

  const topItems: Array<{ id: ActivityPanel; label: string; icon: React.ReactNode; show?: boolean }> = [
    { id: 'explorer', label: 'Explorer (Ctrl+Shift+E)', icon: <Files className="w-5 h-5" />, show: true },
    { id: 'search', label: 'Search in Files', icon: <Search className="w-5 h-5" />, show: true },
    { id: 'examples', label: 'Example Python Programs', icon: <BookOpen className="w-5 h-5" />, show: true },
    {
      id: 'learning',
      label: 'Learning Exercise Instructions',
      icon: <GraduationCap className="w-5 h-5" />,
      show: hasLearningContext,
    },
  ];

  return (
    <aside
      aria-label="Workspace Activity Bar"
      style={{
        backgroundColor: t.activityBarBg,
        borderColor: t.border,
      }}
      className="w-12 shrink-0 flex flex-col justify-between border-r select-none transition-colors"
    >
      <div className="flex flex-col">
        {topItems
          .filter((item) => item.show)
          .map((item) => {
            const active = activePanel === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-label={item.label}
                onClick={() => onTogglePanel(item.id)}
                style={{
                  color: active ? t.primaryText : t.secondaryText,
                  backgroundColor: active ? t.sidebarBg : 'transparent',
                }}
                className="relative h-12 w-12 flex items-center justify-center transition-colors hover:bg-[var(--ide-hover)]"
              >
                {active && (
                  <span
                    style={{ backgroundColor: t.accent }}
                    className="absolute left-0 top-0 bottom-0 w-0.5"
                  />
                )}
                {item.icon}
              </button>
            );
          })}
      </div>

      <div className="flex flex-col">
        <button
          type="button"
          title="IDE & Sandbox Settings"
          aria-label="IDE & Sandbox Settings"
          onClick={() => onTogglePanel('settings')}
          style={{
            color: activePanel === 'settings' ? t.primaryText : t.secondaryText,
            backgroundColor: activePanel === 'settings' ? t.sidebarBg : 'transparent',
          }}
          className="relative h-12 w-12 flex items-center justify-center transition-colors hover:bg-[var(--ide-hover)]"
        >
          {activePanel === 'settings' && (
            <span
              style={{ backgroundColor: t.accent }}
              className="absolute left-0 top-0 bottom-0 w-0.5"
            />
          )}
          <Settings className="w-5 h-5" />
        </button>
      </div>
    </aside>
  );
};
