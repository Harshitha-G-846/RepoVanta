export type WorkspaceThemeMode = 'dark' | 'light';

export const WORKSPACE_THEME_STORAGE_KEY = 'repovanta_python_workspace_theme';
export const REPOVANTA_VSCODE_DARK_THEME = 'repovanta-vscode-dark';
export const REPOVANTA_VSCODE_LIGHT_THEME = 'repovanta-vscode-light';

export function getMonacoThemeName(theme: WorkspaceThemeMode): string {
  return theme === 'light' ? REPOVANTA_VSCODE_LIGHT_THEME : REPOVANTA_VSCODE_DARK_THEME;
}

export function loadWorkspaceTheme(): WorkspaceThemeMode {
  try {
    const raw = localStorage.getItem(WORKSPACE_THEME_STORAGE_KEY);
    if (raw === 'light') return 'light';
  } catch {
    // ignore storage access issues
  }
  return 'dark';
}

export function saveWorkspaceTheme(theme: WorkspaceThemeMode): void {
  try {
    localStorage.setItem(WORKSPACE_THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage access issues
  }
}

export interface WorkspaceThemeTokens {
  mode: WorkspaceThemeMode;
  editorBg: string;
  activityBarBg: string;
  sidebarBg: string;
  bottomPanelBg: string;
  border: string;
  primaryText: string;
  secondaryText: string;
  headingText: string;
  selectionBg: string;
  selectionText: string;
  hoverBg: string;
  activeTabBg: string;
  inactiveTabBg: string;
  accent: string;
  runButton: string;
  error: string;
  errorSurface: string;
  warning: string;
  warningSurface: string;
  success: string;
  successSurface: string;
  inputBg: string;
  surfaceElevated: string;
  symbolAccent: string;
}

export const WORKSPACE_DARK_TOKENS: WorkspaceThemeTokens = {
  mode: 'dark',
  editorBg: '#1E1E1E',
  activityBarBg: '#181818',
  sidebarBg: '#252526',
  bottomPanelBg: '#181818',
  border: '#333333',
  primaryText: '#CCCCCC',
  secondaryText: '#858585',
  headingText: '#FFFFFF',
  selectionBg: '#37373D',
  selectionText: '#FFFFFF',
  hoverBg: '#2A2D2E',
  activeTabBg: '#1E1E1E',
  inactiveTabBg: '#2D2D2D',
  accent: '#007ACC',
  runButton: '#16825D',
  error: '#F14C4C',
  errorSurface: 'rgba(90, 29, 29, 0.35)',
  warning: '#CCA700',
  warningSurface: 'rgba(204, 167, 0, 0.14)',
  success: '#89D185',
  successSurface: 'rgba(22, 130, 93, 0.16)',
  inputBg: '#3C3C3C',
  surfaceElevated: '#252526',
  symbolAccent: '#4FC1FF',
};

export const WORKSPACE_LIGHT_TOKENS: WorkspaceThemeTokens = {
  mode: 'light',
  editorBg: '#FFFFFF',
  activityBarBg: '#F3F3F3',
  sidebarBg: '#F8F8F8',
  bottomPanelBg: '#F3F3F3',
  border: '#E5E5E5',
  primaryText: '#333333',
  secondaryText: '#777777',
  headingText: '#1F1F1F',
  selectionBg: '#ADD6FF',
  selectionText: '#1F1F1F',
  hoverBg: '#E8E8E8',
  activeTabBg: '#FFFFFF',
  inactiveTabBg: '#ECECEC',
  accent: '#007ACC',
  runButton: '#16825D',
  error: '#D32F2F',
  errorSurface: 'rgba(211, 47, 47, 0.10)',
  warning: '#A66B00',
  warningSurface: 'rgba(166, 107, 0, 0.12)',
  success: '#16825D',
  successSurface: 'rgba(22, 130, 93, 0.10)',
  inputBg: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  symbolAccent: '#007ACC',
};

export function getWorkspaceThemeTokens(theme: WorkspaceThemeMode): WorkspaceThemeTokens {
  return theme === 'light' ? WORKSPACE_LIGHT_TOKENS : WORKSPACE_DARK_TOKENS;
}
