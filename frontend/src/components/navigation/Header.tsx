import React from 'react';
import { Sun, Moon, Database, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import { HealthStatus } from '../../types';

interface HeaderProps {
  health: HealthStatus | null;
  healthLoading: boolean;
  onRefreshHealth: () => void;
}

export const Header: React.FC<HeaderProps> = ({ 
  health, 
  healthLoading, 
  onRefreshHealth 
}) => {
  const { theme, toggleTheme } = useTheme();

  const isDbConnected = health?.database?.status === 'connected';

  return (
    <header className="h-16 border-b border-rv-beige/70 dark:border-rv-darkBorder bg-rv-ivory/80 dark:bg-rv-darkBg/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-semibold text-rv-brown dark:text-rv-darkText">
          Developer Workspace
        </h1>
        <span className="text-xs text-rv-brown/40 dark:text-rv-darkMuted">/</span>
        <span className="text-xs font-mono text-rv-gold">repovanta</span>
      </div>

      <div className="flex items-center gap-4">
        {/* Real MySQL Health Indicator */}
        <div 
          className="flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium transition-all"
          style={{
            backgroundColor: isDbConnected 
              ? 'rgba(176, 132, 1, 0.08)' 
              : 'rgba(212, 158, 141, 0.15)',
            borderColor: isDbConnected 
              ? 'rgba(176, 132, 1, 0.3)' 
              : 'rgba(212, 158, 141, 0.4)',
          }}
          title={isDbConnected 
            ? `MySQL connected at ${health?.database?.host}:${health?.database?.port}` 
            : `MySQL offline or inaccessible: ${health?.database?.error || 'Check backend/.env'}`
          }
        >
          <Database className="w-3.5 h-3.5 text-rv-gold" />
          <span className="hidden sm:inline text-rv-brown dark:text-rv-darkText">MySQL:</span>
          {healthLoading ? (
            <span className="flex items-center gap-1 text-rv-brown/70 dark:text-rv-darkMuted">
              <RefreshCw className="w-3 h-3 animate-spin" /> Checking
            </span>
          ) : isDbConnected ? (
            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
              <CheckCircle2 className="w-3 h-3" /> Connected
            </span>
          ) : (
            <span className="flex items-center gap-1 text-rv-rose font-semibold">
              <AlertCircle className="w-3 h-3" /> Disconnected
            </span>
          )}

          <button 
            onClick={onRefreshHealth}
            className="ml-1 p-0.5 hover:bg-rv-beige dark:hover:bg-rv-darkSurface2 rounded-full transition-colors"
            title="Refresh database status"
          >
            <RefreshCw className={`w-3 h-3 text-rv-brown/60 dark:text-rv-darkMuted ${healthLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Theme Toggle (Light / Dark) */}
        <button
          onClick={toggleTheme}
          className="p-2 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-rv-beige/30 dark:bg-rv-darkSurface hover:bg-rv-beige/70 dark:hover:bg-rv-darkSurface2 text-rv-brown dark:text-rv-darkText transition-all"
          aria-label="Toggle theme"
          title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} theme`}
        >
          {theme === 'light' ? (
            <Moon className="w-4 h-4 text-rv-brown" />
          ) : (
            <Sun className="w-4 h-4 text-rv-gold" />
          )}
        </button>
      </div>
    </header>
  );
};
