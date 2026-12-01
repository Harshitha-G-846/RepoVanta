import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  Moon,
  Pencil,
  Play,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  Plus,
  Search as SearchIcon,
} from 'lucide-react';
import type { PythonWorkspace, PythonWorkspaceFile, WorkspaceRuntimeCapabilities } from '../../types';
import type { ActivityPanel } from './IdeActivityBar';
import { EXAMPLE_PYTHON_PROGRAMS, type ExamplePythonProgram } from './examplePrograms';
import { getWorkspaceThemeTokens, type WorkspaceThemeMode } from './workspaceTheme';

export interface EditorSettingsState {
  fontSize: number;
  tabSize: number;
  wordWrap: boolean;
  minimap: boolean;
}

interface TreeNode {
  name: string;
  path: string;
  isFolder: boolean;
  file?: PythonWorkspaceFile;
  children: TreeNode[];
}

function buildFileTree(files: PythonWorkspaceFile[], virtualFolders: string[]): TreeNode[] {
  const root: TreeNode[] = [];

  const ensureFolder = (parts: string[]): TreeNode[] => {
    let current = root;
    let accum = '';
    for (const part of parts) {
      accum = accum ? `${accum}/${part}` : part;
      let node = current.find((n) => n.isFolder && n.name === part);
      if (!node) {
        node = { name: part, path: accum, isFolder: true, children: [] };
        current.push(node);
      }
      current = node.children;
    }
    return current;
  };

  for (const folder of virtualFolders) {
    const clean = folder.split('/').filter(Boolean);
    if (clean.length > 0) ensureFolder(clean);
  }

  for (const f of files) {
    const parts = f.file_path.split('/').filter(Boolean);
    if (parts.length === 0) continue;
    const fileName = parts[parts.length - 1];
    const parentChildren = parts.length > 1 ? ensureFolder(parts.slice(0, -1)) : root;
    parentChildren.push({
      name: fileName,
      path: f.file_path,
      isFolder: false,
      file: f,
      children: [],
    });
  }

  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    nodes.forEach((n) => {
      if (n.isFolder) sortNodes(n.children);
    });
  };
  sortNodes(root);
  return root;
}

interface IdeFileExplorerProps {
  activePanel: ActivityPanel;
  workspaces: PythonWorkspace[];
  selectedWorkspaceId: number | null;
  onSelectWorkspace: (workspaceId: number) => void;
  onCreateWorkspace: (name: string) => Promise<void>;
  files: PythonWorkspaceFile[];
  activeFileId: number | null;
  unsavedFileIds: Set<number>;
  onSelectFile: (file: PythonWorkspaceFile) => void;
  onCreateFile: (filePath: string) => Promise<void>;
  onRenameFile: (file: PythonWorkspaceFile, newPath: string) => Promise<void>;
  onDeleteFile: (file: PythonWorkspaceFile) => Promise<void>;
  onRefreshFiles: () => void;
  onSelectExample: (example: ExamplePythonProgram) => void;
  onJumpToSearchMatch: (file: PythonWorkspaceFile, line: number) => void;
  editorSettings: EditorSettingsState;
  onUpdateEditorSettings: (next: EditorSettingsState) => void;
  capabilities: WorkspaceRuntimeCapabilities | null;
  theme: WorkspaceThemeMode;
  onChangeTheme: (theme: WorkspaceThemeMode) => void;
}

export const IdeFileExplorer: React.FC<IdeFileExplorerProps> = ({
  activePanel,
  workspaces,
  selectedWorkspaceId,
  onSelectWorkspace,
  onCreateWorkspace,
  files,
  activeFileId,
  unsavedFileIds,
  onSelectFile,
  onCreateFile,
  onRenameFile,
  onDeleteFile,
  onRefreshFiles,
  onSelectExample,
  onJumpToSearchMatch,
  editorSettings,
  onUpdateEditorSettings,
  capabilities,
  theme,
  onChangeTheme,
}) => {
  const t = getWorkspaceThemeTokens(theme);

  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [virtualFolders, setVirtualFolders] = useState<string[]>([]);
  const [creatingMode, setCreatingMode] = useState<'file' | 'folder' | 'workspace' | null>(null);
  const [creatingName, setCreatingName] = useState('');
  const [renamingFileId, setRenamingFileId] = useState<number | null>(null);
  const [renamingValue, setRenamingValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PythonWorkspaceFile | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [explorerError, setExplorerError] = useState<string | null>(null);

  const tree = useMemo(() => buildFileTree(files, virtualFolders), [files, virtualFolders]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ file: PythonWorkspaceFile; line: number; preview: string }> = [];
    for (const f of files) {
      const lines = f.content.split('\n');
      lines.forEach((lineText, idx) => {
        if (lineText.toLowerCase().includes(q) || f.file_path.toLowerCase().includes(q)) {
          results.push({
            file: f,
            line: idx + 1,
            preview: lineText.trim() || f.file_path,
          });
        }
      });
    }
    return results.slice(0, 60);
  }, [files, searchQuery]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = creatingName.trim().replace(/\\/g, '/');
    if (!trimmed) return;
    setExplorerError(null);
    try {
      if (creatingMode === 'workspace') {
        await onCreateWorkspace(trimmed);
      } else if (creatingMode === 'folder') {
        const cleanFolder = trimmed.replace(/^\/+|\/+$/g, '');
        if (!cleanFolder || cleanFolder.includes('..')) {
          setExplorerError('Invalid folder name.');
          return;
        }
        setVirtualFolders((prev) => (prev.includes(cleanFolder) ? prev : [...prev, cleanFolder]));
        setExpandedFolders((prev) => ({ ...prev, [cleanFolder]: true }));
        await onCreateFile(`${cleanFolder}/__init__.py`);
      } else if (creatingMode === 'file') {
        const filePath = trimmed.includes('.') ? trimmed : `${trimmed}.py`;
        await onCreateFile(filePath);
      }
      setCreatingMode(null);
      setCreatingName('');
    } catch (err) {
      setExplorerError(err instanceof Error ? err.message : 'Operation failed');
    }
  };

  const handleRenameSubmit = async (file: PythonWorkspaceFile) => {
    const nextPath = renamingValue.trim().replace(/\\/g, '/');
    if (!nextPath || nextPath === file.file_path) {
      setRenamingFileId(null);
      return;
    }
    setExplorerError(null);
    try {
      await onRenameFile(file, nextPath);
      setRenamingFileId(null);
    } catch (err) {
      setExplorerError(err instanceof Error ? err.message : 'Rename failed');
    }
  };

  const renderTree = (nodes: TreeNode[], depth = 0): React.ReactNode =>
    nodes.map((node) => {
      if (node.isFolder) {
        const isOpen = expandedFolders[node.path] !== false;
        return (
          <div key={`dir:${node.path}`}>
            <button
              type="button"
              onClick={() => setExpandedFolders((prev) => ({ ...prev, [node.path]: !isOpen }))}
              style={{ paddingLeft: `${8 + depth * 12}px`, color: t.primaryText }}
              className="w-full flex items-center gap-1.5 py-1 pr-2 text-left text-xs hover:bg-[var(--ide-hover)] transition-colors"
            >
              {isOpen ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" style={{ color: t.secondaryText }} />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" style={{ color: t.secondaryText }} />
              )}
              {isOpen ? (
                <FolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: t.warning }} />
              ) : (
                <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: t.warning }} />
              )}
              <span className="truncate font-medium">{node.name}</span>
            </button>
            {isOpen && <div>{renderTree(node.children, depth + 1)}</div>}
          </div>
        );
      }

      const file = node.file!;
      const isActive = file.id === activeFileId;
      const isDirty = unsavedFileIds.has(file.id);
      const isRenaming = renamingFileId === file.id;

      return (
        <div
          key={`file:${file.id}`}
          style={{
            paddingLeft: `${12 + depth * 12}px`,
            backgroundColor: isActive ? t.selectionBg : 'transparent',
            color: isActive ? t.selectionText : t.primaryText,
          }}
          className="group flex items-center justify-between py-1 pr-2 text-xs transition-colors hover:bg-[var(--ide-hover)]"
        >
          {isRenaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRenameSubmit(file);
              }}
              className="flex-1 pr-1"
            >
              <input
                autoFocus
                value={renamingValue}
                onChange={(e) => setRenamingValue(e.target.value)}
                onBlur={() => setRenamingFileId(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setRenamingFileId(null);
                }}
                style={{
                  backgroundColor: t.inputBg,
                  borderColor: t.accent,
                  color: t.primaryText,
                }}
                className="w-full border px-1.5 py-0.5 text-xs outline-none"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => onSelectFile(file)}
              className="flex-1 flex items-center gap-1.5 min-w-0 text-left"
            >
              <FileCode2 className="w-3.5 h-3.5 shrink-0" style={{ color: t.symbolAccent }} />
              <span className="truncate">{node.name}</span>
              {isDirty && (
                <span
                  data-testid={`explorer-dirty-${file.file_name}`}
                  style={{ color: t.warning }}
                  className="font-bold"
                  title="Unsaved changes"
                >
                  ●
                </span>
              )}
            </button>
          )}

          {!isRenaming && (
            <div className="hidden group-hover:flex items-center gap-1 shrink-0">
              <button
                type="button"
                title="Rename file"
                onClick={(e) => {
                  e.stopPropagation();
                  setRenamingFileId(file.id);
                  setRenamingValue(file.file_path);
                }}
                style={{ color: t.secondaryText }}
                className="p-0.5 hover:opacity-80"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                title="Delete file"
                onClick={(e) => {
                  e.stopPropagation();
                  setDeleteTarget(file);
                }}
                style={{ color: t.secondaryText }}
                className="p-0.5 hover:opacity-80"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      );
    });

  return (
    <aside
      style={{
        backgroundColor: t.sidebarBg,
        borderColor: t.border,
        color: t.primaryText,
      }}
      className="w-64 shrink-0 border-r flex flex-col select-none overflow-hidden transition-colors"
    >
      {activePanel === 'explorer' && (
        <>
          <div
            style={{ borderColor: t.border }}
            className="px-3 py-2 border-b flex items-center justify-between"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider">Explorer</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="New Python File"
                onClick={() => {
                  setCreatingMode('file');
                  setCreatingName('');
                  setExplorerError(null);
                }}
                className="p-1 rounded hover:bg-[var(--ide-hover)]"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="New Folder"
                onClick={() => {
                  setCreatingMode('folder');
                  setCreatingName('');
                  setExplorerError(null);
                }}
                className="p-1 rounded hover:bg-[var(--ide-hover)]"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Refresh Workspace Files"
                onClick={onRefreshFiles}
                className="p-1 rounded hover:bg-[var(--ide-hover)]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div style={{ borderColor: t.border }} className="px-2.5 py-2 border-b space-y-1.5">
            <div className="flex items-center gap-1">
              <select
                aria-label="Select Workspace"
                value={selectedWorkspaceId ?? ''}
                onChange={(e) => onSelectWorkspace(Number(e.target.value))}
                style={{
                  backgroundColor: t.inputBg,
                  borderColor: t.border,
                  color: t.primaryText,
                }}
                className="flex-1 border text-xs rounded px-2 py-1 outline-none"
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name} ({ws.file_count})
                  </option>
                ))}
              </select>
              <button
                type="button"
                title="Create New Workspace"
                onClick={() => {
                  setCreatingMode('workspace');
                  setCreatingName('');
                  setExplorerError(null);
                }}
                style={{
                  backgroundColor: t.inputBg,
                  borderColor: t.border,
                  color: t.primaryText,
                }}
                className="p-1 rounded border hover:bg-[var(--ide-hover)] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {creatingMode && (
              <form onSubmit={handleCreateSubmit} className="space-y-1">
                <input
                  autoFocus
                  value={creatingName}
                  onChange={(e) => setCreatingName(e.target.value)}
                  placeholder={
                    creatingMode === 'workspace'
                      ? 'New workspace name...'
                      : creatingMode === 'folder'
                        ? 'Folder path (e.g. utils)'
                        : 'File path (e.g. utils/helpers.py)'
                  }
                  style={{
                    backgroundColor: t.inputBg,
                    borderColor: t.accent,
                    color: t.primaryText,
                  }}
                  className="w-full border text-xs rounded px-2 py-1 outline-none"
                />
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => setCreatingMode(null)}
                    style={{
                      backgroundColor: t.inactiveTabBg,
                      color: t.primaryText,
                      borderColor: t.border,
                    }}
                    className="px-2 py-0.5 text-[11px] rounded border hover:opacity-85"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    style={{ backgroundColor: t.accent }}
                    className="px-2 py-0.5 text-[11px] rounded text-white hover:opacity-90"
                  >
                    Create
                  </button>
                </div>
              </form>
            )}

            {explorerError && (
              <p
                style={{ color: t.error, backgroundColor: t.errorSurface }}
                className="text-[11px] px-2 py-1 rounded"
              >
                {explorerError}
              </p>
            )}
          </div>

          <div className="flex-1 overflow-y-auto py-1">
            {tree.length === 0 ? (
              <div style={{ color: t.secondaryText }} className="px-3 py-6 text-center text-xs">
                No files in this workspace yet.
              </div>
            ) : (
              renderTree(tree)
            )}
          </div>
        </>
      )}

      {activePanel === 'search' && (
        <div className="flex flex-col h-full">
          <div
            style={{ borderColor: t.border }}
            className="px-3 py-2 border-b text-[11px] font-semibold uppercase tracking-wider"
          >
            Search Workspace
          </div>
          <div style={{ borderColor: t.border }} className="p-2 border-b">
            <div
              style={{ backgroundColor: t.inputBg, borderColor: t.border }}
              className="flex items-center gap-1.5 border rounded px-2 py-1"
            >
              <SearchIcon className="w-3.5 h-3.5" style={{ color: t.secondaryText }} />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search code or file name..."
                style={{ color: t.primaryText }}
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {!searchQuery.trim() ? (
              <p style={{ color: t.secondaryText }} className="px-3 py-4 text-xs">
                Type to search across all workspace files.
              </p>
            ) : searchMatches.length === 0 ? (
              <p style={{ color: t.secondaryText }} className="px-3 py-4 text-xs">
                No matches found.
              </p>
            ) : (
              searchMatches.map((m, idx) => (
                <button
                  key={`${m.file.id}-${m.line}-${idx}`}
                  type="button"
                  onClick={() => onJumpToSearchMatch(m.file, m.line)}
                  style={{ borderColor: t.border }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[var(--ide-hover)] border-b"
                >
                  <div className="flex items-center justify-between text-[11px]" style={{ color: t.symbolAccent }}>
                    <span className="truncate">{m.file.file_path}</span>
                    <span style={{ color: t.secondaryText }}>:{m.line}</span>
                  </div>
                  <div style={{ color: t.primaryText }} className="text-[11px] truncate font-mono">
                    {m.preview}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {activePanel === 'examples' && (
        <div className="flex flex-col h-full">
          <div
            style={{ borderColor: t.border }}
            className="px-3 py-2 border-b text-[11px] font-semibold uppercase tracking-wider"
          >
            Example Programs
          </div>
          <div style={{ borderColor: t.border, color: t.secondaryText }} className="p-2 text-[11px] border-b">
            Optional starter programs. Selecting one creates or opens its example file in your workspace.
          </div>
          <div className="flex-1 overflow-y-auto">
            {EXAMPLE_PYTHON_PROGRAMS.map((ex) => (
              <div
                key={ex.id}
                style={{ borderColor: t.border }}
                className="p-2.5 border-b hover:bg-[var(--ide-hover)] space-y-1 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span style={{ color: t.headingText }} className="text-xs font-medium">
                    {ex.title}
                  </span>
                  <span
                    style={{
                      backgroundColor: t.inactiveTabBg,
                      color: t.secondaryText,
                      borderColor: t.border,
                    }}
                    className="text-[10px] px-1.5 py-0.5 rounded border"
                  >
                    {ex.category}
                  </span>
                </div>
                <p style={{ color: t.secondaryText }} className="text-[11px] leading-snug">
                  {ex.description}
                </p>
                <button
                  type="button"
                  onClick={() => onSelectExample(ex)}
                  style={{ backgroundColor: t.accent }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-white hover:opacity-90"
                >
                  <Play className="w-3 h-3" /> Open {ex.fileName}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activePanel === 'settings' && (
        <div className="flex flex-col h-full overflow-y-auto">
          <div
            style={{ borderColor: t.border }}
            className="px-3 py-2 border-b text-[11px] font-semibold uppercase tracking-wider"
          >
            IDE &amp; Sandbox Settings
          </div>
          <div className="p-3 space-y-4 text-xs">
            <div className="space-y-1.5">
              <span style={{ color: t.secondaryText }} className="block">
                Workspace Theme (Independent)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeTheme('dark')}
                  style={{
                    backgroundColor: theme === 'dark' ? t.accent : t.inactiveTabBg,
                    color: theme === 'dark' ? '#FFFFFF' : t.primaryText,
                    borderColor: theme === 'dark' ? t.accent : t.border,
                  }}
                  className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border text-[11px] font-medium"
                >
                  <Moon className="w-3.5 h-3.5" /> Dark
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTheme('light')}
                  style={{
                    backgroundColor: theme === 'light' ? t.accent : t.inactiveTabBg,
                    color: theme === 'light' ? '#FFFFFF' : t.primaryText,
                    borderColor: theme === 'light' ? t.accent : t.border,
                  }}
                  className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border text-[11px] font-medium"
                >
                  <Sun className="w-3.5 h-3.5" /> Light
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label style={{ color: t.secondaryText }} className="block">
                Editor Font Size ({editorSettings.fontSize}px)
              </label>
              <input
                type="range"
                min={12}
                max={20}
                value={editorSettings.fontSize}
                onChange={(e) =>
                  onUpdateEditorSettings({ ...editorSettings, fontSize: Number(e.target.value) })
                }
                className="w-full accent-[#007ACC]"
              />
            </div>

            <div className="space-y-1.5">
              <label style={{ color: t.secondaryText }} className="block">
                Tab Size
              </label>
              <select
                value={editorSettings.tabSize}
                onChange={(e) =>
                  onUpdateEditorSettings({ ...editorSettings, tabSize: Number(e.target.value) })
                }
                style={{
                  backgroundColor: t.inputBg,
                  borderColor: t.border,
                  color: t.primaryText,
                }}
                className="w-full border rounded px-2 py-1"
              >
                <option value={4}>4 spaces (PEP 8)</option>
                <option value={2}>2 spaces</option>
              </select>
            </div>

            <label className="flex items-center justify-between cursor-pointer">
              <span>Word Wrap</span>
              <input
                type="checkbox"
                checked={editorSettings.wordWrap}
                onChange={(e) =>
                  onUpdateEditorSettings({ ...editorSettings, wordWrap: e.target.checked })
                }
                className="accent-[#007ACC]"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <span>Minimap</span>
              <input
                type="checkbox"
                checked={editorSettings.minimap}
                onChange={(e) =>
                  onUpdateEditorSettings({ ...editorSettings, minimap: e.target.checked })
                }
                className="accent-[#007ACC]"
              />
            </label>

            {capabilities && (
              <div style={{ borderColor: t.border }} className="pt-3 border-t space-y-2">
                <div style={{ color: t.success }} className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Execution Sandbox</span>
                </div>
                <div
                  style={{ backgroundColor: t.editorBg, borderColor: t.border }}
                  className="border rounded p-2 space-y-1 text-[11px]"
                >
                  <div>
                    <span style={{ color: t.secondaryText }}>Runtime:</span> {capabilities.runtime_name}
                  </div>
                  <div>
                    <span style={{ color: t.secondaryText }}>Python:</span> {capabilities.python_version}
                  </div>
                  <div>
                    <span style={{ color: t.secondaryText }}>Memory Cap:</span> {capabilities.max_memory_mb} MB
                  </div>
                  <div>
                    <span style={{ color: t.secondaryText }}>Timeout:</span> {capabilities.timeout_seconds}s
                  </div>
                  <div>
                    <span style={{ color: t.secondaryText }}>Network:</span>{' '}
                    {capabilities.network_isolated ? 'Isolated / Blocked' : 'Restricted'}
                  </div>
                  <div>
                    <span style={{ color: t.secondaryText }}>Filesystem:</span>{' '}
                    {capabilities.filesystem_isolated ? 'Workspace-confined' : 'Scoped'}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          style={{ backgroundColor: t.editorBg, borderColor: t.border }}
          className="border-t p-2.5 space-y-2"
        >
          <p className="text-[11px]">
            Delete{' '}
            <span style={{ color: t.error }} className="font-mono font-semibold">
              {deleteTarget.file_path}
            </span>
            ?
          </p>
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              style={{ backgroundColor: t.inactiveTabBg, borderColor: t.border, color: t.primaryText }}
              className="px-2 py-0.5 text-[11px] rounded border hover:opacity-85"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                const target = deleteTarget;
                setDeleteTarget(null);
                await onDeleteFile(target);
              }}
              style={{ backgroundColor: t.error }}
              className="px-2 py-0.5 text-[11px] rounded text-white hover:opacity-90"
            >
              Delete
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
