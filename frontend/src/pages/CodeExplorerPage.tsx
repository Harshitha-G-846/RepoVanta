import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { 
  FolderGit2, 
  Search, 
  RefreshCw, 
  FileCode2, 
  AlertCircle, 
  CheckCircle2, 
  Clock,
  Layers,
  ChevronDown
} from 'lucide-react';
import { api } from '../services/api';
import { Repository, TreeNode, FileContent, CodeSymbol } from '../types';
import { FileTreeItem } from '../components/explorer/FileTreeItem';
import { CodeViewer } from '../components/explorer/CodeViewer';
import { SymbolInspector } from '../components/explorer/SymbolInspector';

export const CodeExplorerPage: React.FC = () => {
  const { repoId } = useParams<{ repoId?: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const fileQuery = searchParams.get('file');
  const lineQuery = searchParams.get('line');
  const endLineQuery = searchParams.get('end_line');

  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(
    repoId ? parseInt(repoId, 10) : null
  );

  const [tree, setTree] = useState<TreeNode[]>([]);
  const [treeLoading, setTreeLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const [selectedPath, setSelectedPath] = useState<string | null>(fileQuery);
  const [fileContent, setFileContent] = useState<FileContent | null>(null);
  const [contentLoading, setContentLoading] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);

  const [symbols, setSymbols] = useState<CodeSymbol[]>([]);
  const [symbolsLoading, setSymbolsLoading] = useState(false);
  const [targetLine, setTargetLine] = useState<number | null>(
    lineQuery ? parseInt(lineQuery, 10) : null
  );
  const [targetEndLine, setTargetEndLine] = useState<number | null>(
    endLineQuery ? parseInt(endLineQuery, 10) : null
  );

  // Fetch list of repositories
  useEffect(() => {
    const fetchRepos = async () => {
      try {
        const repos = await api.getRepositories();
        setRepositories(repos);
        if (!selectedRepoId && repos.length > 0) {
          // Default to first completed repo or first repo
          const readyRepo = repos.find((r) => r.status === 'completed' || r.status === 'ready') || repos[0];
          setSelectedRepoId(readyRepo.id);
        }
      } catch (err) {
        console.error('Failed to load repositories', err);
      }
    };
    fetchRepos();
  }, []);

  // Update selected repo when URL changes
  useEffect(() => {
    if (repoId) {
      const parsedId = parseInt(repoId, 10);
      if (!isNaN(parsedId)) {
        setSelectedRepoId(parsedId);
      }
    }
  }, [repoId]);

  // Load Tree when selectedRepoId changes
  useEffect(() => {
    if (!selectedRepoId) return;

    const loadTree = async () => {
      try {
        setTreeLoading(true);
        setSelectedPath(fileQuery || null);
        setFileContent(null);
        setSymbols([]);
        const treeData = await api.getRepositoryTree(selectedRepoId);
        setTree(treeData);

        // Auto-select requested file from query or first file in tree
        const findFirstFile = (nodes: TreeNode[]): string | null => {
          for (const n of nodes) {
            if (n.type === 'file') return n.path;
            if (n.children) {
              const res = findFirstFile(n.children);
              if (res) return res;
            }
          }
          return null;
        };

        const fileToLoad = fileQuery || findFirstFile(treeData);
        if (fileToLoad) {
          const parsedLine = lineQuery ? parseInt(lineQuery, 10) : null;
          const parsedEndLine = endLineQuery ? parseInt(endLineQuery, 10) : null;
          handleSelectFile(fileToLoad, selectedRepoId, parsedLine, parsedEndLine);
        }
      } catch (err: any) {
        console.error('Failed to load tree', err);
      } finally {
        setTreeLoading(false);
      }
    };

    loadTree();
  }, [selectedRepoId]);

  // When search params change while repo is loaded
  useEffect(() => {
    if (fileQuery && selectedRepoId) {
      const parsedLine = lineQuery ? parseInt(lineQuery, 10) : null;
      const parsedEndLine = endLineQuery ? parseInt(endLineQuery, 10) : null;
      handleSelectFile(fileQuery, selectedRepoId, parsedLine, parsedEndLine);
    }
  }, [fileQuery, lineQuery, endLineQuery, selectedRepoId]);

  const handleSelectFile = async (
    path: string, 
    repoIdOverride?: number, 
    initialLine?: number | null,
    initialEndLine?: number | null
  ) => {
    const activeRepoId = repoIdOverride || selectedRepoId;
    if (!activeRepoId) return;

    setSelectedPath(path);
    setTargetLine(initialLine !== undefined ? initialLine : null);
    setTargetEndLine(initialEndLine !== undefined ? initialEndLine : null);

    // 1. Fetch file content
    try {
      setContentLoading(true);
      setContentError(null);
      const data = await api.getFileContent(activeRepoId, path);
      setFileContent(data);
      if (initialLine !== undefined) {
        setTargetLine(initialLine);
        setTargetEndLine(initialEndLine !== undefined ? initialEndLine : null);
      }
    } catch (err: any) {
      setContentError(err.message || 'Error reading file content.');
      setFileContent(null);
    } finally {
      setContentLoading(false);
    }

    // 2. Fetch code symbols for this file
    try {
      setSymbolsLoading(true);
      const symData = await api.getSymbols(activeRepoId, path);
      setSymbols(symData);
    } catch (err: any) {
      console.error('Failed to fetch symbols for file', err);
      setSymbols([]);
    } finally {
      setSymbolsLoading(false);
    }
  };

  const handleRepoChange = (newId: number) => {
    setSelectedRepoId(newId);
    navigate(`/explorer/${newId}`);
  };

  const currentRepo = repositories.find((r) => r.id === selectedRepoId);

  if (repositories.length === 0 && !treeLoading) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-12 text-center space-y-4 max-w-md mx-auto">
        <FileCode2 className="w-16 h-16 text-rv-gold/40" />
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-rv-brown dark:text-rv-darkText">No Repositories Available</h2>
          <p className="text-xs text-rv-brown/60 dark:text-rv-darkMuted">
            Import a public GitHub repository first to explore its file tree and extracted symbols.
          </p>
        </div>
        <button
          onClick={() => navigate('/repositories')}
          className="px-4 py-2 rounded-lg bg-rv-gold hover:bg-rv-goldHover text-rv-ivory text-xs font-semibold shadow-sm"
        >
          Go to My Repositories
        </button>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col overflow-hidden bg-rv-ivory dark:bg-rv-darkBg">
      {/* Top Explorer Bar: Repository Switcher & Stats */}
      <div className="h-13 px-4 border-b border-rv-beige/70 dark:border-rv-darkBorder bg-rv-ivory dark:bg-rv-darkSurface flex items-center justify-between gap-4 flex-shrink-0 z-10">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-rv-gold" />
            <span className="text-xs font-bold uppercase tracking-wider text-rv-brown/70 dark:text-rv-darkMuted hidden sm:inline">
              Repository:
            </span>
          </div>

          <div className="relative">
            <select
              value={selectedRepoId || ''}
              onChange={(e) => handleRepoChange(Number(e.target.value))}
              className="appearance-none pl-3 pr-8 py-1.5 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-white/80 dark:bg-rv-darkSurface2 text-xs font-bold font-mono text-rv-brown dark:text-rv-darkText focus:outline-none focus:ring-2 focus:ring-rv-gold/50 cursor-pointer"
            >
              {repositories.map((repo) => (
                <option key={repo.id} value={repo.id}>
                  {repo.owner}/{repo.name} ({repo.status})
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-rv-brown/60 dark:text-rv-darkMuted absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {currentRepo && (
            <div className="hidden md:flex items-center gap-3 text-xs text-rv-brown/60 dark:text-rv-darkMuted font-mono">
              <span>branch: <strong className="text-rv-brown dark:text-rv-darkText">{currentRepo.default_branch}</strong></span>
              <span>•</span>
              <span>{currentRepo.file_count} files</span>
              <span>•</span>
              <span>{currentRepo.total_lines} lines</span>
            </div>
          )}
        </div>

        {/* Status Indicator */}
        {currentRepo && (
          <div className="flex items-center gap-2 text-xs">
            {currentRepo.status === 'completed' || currentRepo.status === 'ready' ? (
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" /> Indexed
              </span>
            ) : currentRepo.status === 'failed' ? (
              <span className="flex items-center gap-1 text-rv-rose font-medium">
                <AlertCircle className="w-3.5 h-3.5" /> Processing Failed
              </span>
            ) : (
              <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" /> {currentRepo.status}
              </span>
            )}
          </div>
        )}
      </div>

      {/* 3-Pane Layout: Tree (left), Code (center), Symbols (right) */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Pane: File Tree */}
        <div className="w-64 md:w-72 border-r border-rv-beige/70 dark:border-rv-darkBorder bg-rv-beige/20 dark:bg-rv-darkSurface flex flex-col flex-shrink-0">
          {/* File Search */}
          <div className="p-2.5 border-b border-rv-beige/70 dark:border-rv-darkBorder">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-rv-brown/40 dark:text-rv-darkMuted absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search files..."
                className="w-full pl-8 pr-3 py-1.5 rounded-md border border-rv-beige dark:border-rv-darkBorder bg-white/70 dark:bg-rv-darkSurface2 text-xs text-rv-brown dark:text-rv-darkText placeholder-rv-brown/40 dark:placeholder-rv-darkMuted focus:outline-none focus:ring-1 focus:ring-rv-gold"
              />
            </div>
          </div>

          {/* Tree Structure */}
          <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
            {treeLoading ? (
              <div className="p-6 text-center text-xs text-rv-brown/50 dark:text-rv-darkMuted flex flex-col items-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-rv-gold" />
                <span>Loading directory tree...</span>
              </div>
            ) : tree.length === 0 ? (
              <div className="p-6 text-center text-xs text-rv-brown/50 dark:text-rv-darkMuted">
                {currentRepo?.status === 'cloning' || currentRepo?.status === 'processing'
                  ? 'Cloning and scanning in progress...'
                  : 'No scanned files found.'}
              </div>
            ) : (
              tree.map((node) => (
                <FileTreeItem
                  key={node.path}
                  node={node}
                  selectedPath={selectedPath}
                  onSelectFile={(path) => handleSelectFile(path)}
                  searchTerm={searchTerm}
                />
              ))
            )}
          </div>
        </div>

        {/* Center Pane: Code Viewer */}
        <div className="flex-1 min-w-0 h-full overflow-hidden">
          <CodeViewer
            file={fileContent}
            loading={contentLoading}
            error={contentError}
            targetLine={targetLine}
            targetEndLine={targetEndLine}
          />
        </div>

        {/* Right Pane: Symbol Navigator */}
        <div className="w-72 md:w-80 flex-shrink-0 h-full overflow-hidden hidden lg:block">
          <SymbolInspector
            symbols={symbols}
            loading={symbolsLoading}
            onSelectLine={(lineNum) => setTargetLine(lineNum)}
            selectedLine={targetLine}
          />
        </div>
      </div>
    </div>
  );
};
