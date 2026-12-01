import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Editor, { type OnMount } from '@monaco-editor/react';
import type * as MonacoNS from 'monaco-editor';
import {
  Bot,
  BookOpen,
  Code2,
  FileCode2,
  FilePlus2,
  GraduationCap,
  Moon,
  Play,
  Save,
  ShieldCheck,
  Square,
  Sun,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { useAssistantChat } from '../contexts/AssistantChatContext';
import type {
  PythonWorkspace,
  PythonWorkspaceFile,
  WorkspaceDiagnostic,
  WorkspaceExecutionResult,
  WorkspaceExerciseEvaluateResult,
  WorkspaceExerciseLaunch,
  WorkspaceRuntimeCapabilities,
} from '../types';
import {
  defineVSCodeThemes,
  ensureMonacoConfigured,
  getMonacoThemeName,
} from '../components/workspace/monacoSetup';
import { EXAMPLE_PYTHON_PROGRAMS, type ExamplePythonProgram } from '../components/workspace/examplePrograms';
import { IdeActivityBar, type ActivityPanel } from '../components/workspace/IdeActivityBar';
import { IdeFileExplorer, type EditorSettingsState } from '../components/workspace/IdeFileExplorer';
import { IdeBottomPanel, type BottomPanelTab } from '../components/workspace/IdeBottomPanel';
import { IdeLearningDrawer } from '../components/workspace/IdeLearningDrawer';
import {
  getWorkspaceThemeTokens,
  loadWorkspaceTheme,
  saveWorkspaceTheme,
  type WorkspaceThemeMode,
} from '../components/workspace/workspaceTheme';
import {
  applySavedFileToList,
  computeUnsavedFileIds,
  getDisplayFileName,
  reconcileDraftBuffersAfterSave,
  resolveToolbarSaveStatus,
  type SaveFeedbackState,
} from '../components/workspace/workspaceStateHelpers';

ensureMonacoConfigured();

const EDITOR_SETTINGS_STORAGE_KEY = 'repovanta_python_ide_settings';

function loadSavedEditorSettings(): EditorSettingsState {
  try {
    const raw = localStorage.getItem(EDITOR_SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        fontSize: Number(parsed.fontSize) || 14,
        tabSize: Number(parsed.tabSize) || 4,
        wordWrap: Boolean(parsed.wordWrap ?? false),
        minimap: Boolean(parsed.minimap ?? false),
      };
    }
  } catch {
    // ignore storage errors
  }
  return { fontSize: 14, tabSize: 4, wordWrap: false, minimap: false };
}

export const PythonWorkspacePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { setWorkspaceContext, openPanel } = useAssistantChat();

  const urlMode = searchParams.get('mode') === 'learning' ? 'learning' : 'independent';
  const urlPathId = Number(searchParams.get('pathId') || 0);
  const urlLessonId = Number(searchParams.get('lessonId') || 0);
  const urlExerciseType =
    searchParams.get('type') === 'mini_challenge' ? 'mini_challenge' : 'exercise';

  // Independent Python Workspace theme state (never touches RepoVanta ThemeContext)
  const [workspaceTheme, setWorkspaceTheme] = useState<WorkspaceThemeMode>(loadWorkspaceTheme);
  const t = getWorkspaceThemeTokens(workspaceTheme);
  const monacoThemeName = getMonacoThemeName(workspaceTheme);

  const handleChangeWorkspaceTheme = useCallback((nextTheme: WorkspaceThemeMode) => {
    setWorkspaceTheme(nextTheme);
    saveWorkspaceTheme(nextTheme);
    monacoRef.current?.editor.setTheme(getMonacoThemeName(nextTheme));
  }, []);

  const [ideMode, setIdeMode] = useState<'independent' | 'learning'>(urlMode);
  const [capabilities, setCapabilities] = useState<WorkspaceRuntimeCapabilities | null>(null);

  // Independent Workspace state
  const [workspaces, setWorkspaces] = useState<PythonWorkspace[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<number | null>(null);
  const [files, setFiles] = useState<PythonWorkspaceFile[]>([]);
  const [openTabIds, setOpenTabIds] = useState<number[]>([]);
  const [activeFileId, setActiveFileId] = useState<number | null>(null);
  const [draftBuffers, setDraftBuffers] = useState<Record<number, string>>({});
  const [savingFileId, setSavingFileId] = useState<number | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<SaveFeedbackState | null>(null);

  // Learning Mode state (never touches independent workspace files)
  const [learningExercise, setLearningExercise] = useState<WorkspaceExerciseLaunch | null>(null);
  const [learningCode, setLearningCode] = useState<string>('');
  const [learningSavedCode, setLearningSavedCode] = useState<string>('');
  const [learningPrediction, setLearningPrediction] = useState<string>('');
  const [learningEvaluation, setLearningEvaluation] = useState<WorkspaceExerciseEvaluateResult | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [showLearningDrawer, setShowLearningDrawer] = useState(true);
  const [learningLoading, setLearningLoading] = useState(false);

  // IDE UI layout state
  const [sidebarPanel, setSidebarPanel] = useState<ActivityPanel | null>('explorer');
  const [bottomTab, setBottomTab] = useState<BottomPanelTab>('terminal');
  const [bottomHeight, setBottomHeight] = useState<number>(220);
  const [bottomCollapsed, setBottomCollapsed] = useState<boolean>(false);
  const [editorSettings, setEditorSettings] = useState<EditorSettingsState>(loadSavedEditorSettings);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });

  // Execution state
  const [execution, setExecution] = useState<WorkspaceExecutionResult | null>(null);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const pollTimerRef = useRef<number | null>(null);

  // Monaco refs & always-fresh handler refs (prevents stale closures in Monaco addCommand)
  const monacoRef = useRef<typeof MonacoNS | null>(null);
  const editorRef = useRef<MonacoNS.editor.IStandaloneCodeEditor | null>(null);
  const appliedLessonExampleRef = useRef<string | null>(null);
  const saveHandlerRef = useRef<() => Promise<void> | void>(() => { });
  const runHandlerRef = useRef<() => Promise<void> | void>(() => { });

  // Keep Monaco theme synchronized dynamically without recreating Editor/models
  useEffect(() => {
    monacoRef.current?.editor.setTheme(monacoThemeName);
  }, [monacoThemeName]);

  // Sync URL mode switches
  useEffect(() => {
    setIdeMode(urlMode);
  }, [urlMode]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => stopPolling(), [stopPolling]);

  // Persist IDE editor preferences
  const handleUpdateEditorSettings = (next: EditorSettingsState) => {
    setEditorSettings(next);
    try {
      localStorage.setItem(EDITOR_SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // Load runtime capabilities & initial workspaces
  const loadWorkspaceFiles = useCallback(async (wsId: number, preferFileId?: number) => {
    const loadedFiles = await api.listWorkspaceFiles(wsId);
    setFiles(loadedFiles);
    setOpenTabIds((prev) => {
      const valid = prev.filter((id) => loadedFiles.some((f) => f.id === id));
      if (valid.length > 0) return valid;
      const entry = loadedFiles.find((f) => f.is_entry_point) || loadedFiles[0];
      return entry ? [entry.id] : [];
    });
    setActiveFileId((prev) => {
      if (preferFileId && loadedFiles.some((f) => f.id === preferFileId)) return preferFileId;
      if (prev && loadedFiles.some((f) => f.id === prev)) return prev;
      const entry = loadedFiles.find((f) => f.is_entry_point) || loadedFiles[0];
      return entry ? entry.id : null;
    });
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [caps, wsList] = await Promise.all([
          api.getWorkspaceCapabilities().catch(() => null),
          api.listWorkspaces(),
        ]);
        if (!mounted) return;
        if (caps) setCapabilities(caps);
        setWorkspaces(wsList);
        const defaultWs = wsList.find((w) => w.is_default) || wsList[0];
        if (defaultWs) {
          setSelectedWorkspaceId(defaultWs.id);
          await loadWorkspaceFiles(defaultWs.id);
        }
      } catch (err) {
        console.error('Failed to load Python workspaces', err);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadWorkspaceFiles]);

  // Load Lesson example passed via router state from LessonContent ("Try in Python Workspace")
  useEffect(() => {
    const state = location.state as {
      lessonExample?: { filename?: string; code?: string; title?: string };
    } | null;
    if (!state?.lessonExample?.code || !selectedWorkspaceId || urlMode === 'learning') return;

    const rawName =
      (state.lessonExample.filename || 'lesson_example.py')
        .replace(/\\/g, '/')
        .split('/')
        .pop() || 'lesson_example.py';
    const targetPath = rawName.endsWith('.py') ? `examples/${rawName}` : `examples/${rawName}.py`;
    const signature = `${selectedWorkspaceId}:${targetPath}:${state.lessonExample.code.length}`;
    if (appliedLessonExampleRef.current === signature) return;
    appliedLessonExampleRef.current = signature;

    (async () => {
      try {
        const existing = files.find((f) => f.file_path === targetPath);
        if (existing) {
          const updated = await api.updateWorkspaceFile(existing.id, {
            content: state.lessonExample!.code!,
          });
          setFiles((prev) => applySavedFileToList(prev, updated));
          setOpenTabIds((prev) => (prev.includes(updated.id) ? prev : [...prev, updated.id]));
          setActiveFileId(updated.id);
          setSaveFeedback({ fileId: updated.id, kind: 'info', text: `Loaded example ${updated.file_name}` });
        } else {
          const created = await api.createWorkspaceFile({
            workspace_id: selectedWorkspaceId,
            file_path: targetPath,
            content: state.lessonExample!.code!,
          });
          setFiles((prev) => [...prev, created]);
          setOpenTabIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
          setActiveFileId(created.id);
          setSaveFeedback({ fileId: created.id, kind: 'info', text: `Loaded example ${created.file_name}` });
        }
      } catch (err) {
        console.error('Could not load lesson example', err);
      }
    })();
  }, [location.state, selectedWorkspaceId, urlMode, files]);

  // Load Learning Path Exercise when in Learning Mode
  useEffect(() => {
    if (ideMode !== 'learning' || !urlPathId || !urlLessonId) return;
    let mounted = true;
    (async () => {
      try {
        setLearningLoading(true);
        setLearningEvaluation(null);
        setLearningPrediction('');
        const launch = await api.launchWorkspaceExercise(urlPathId, urlLessonId, urlExerciseType);
        if (!mounted) return;
        setLearningExercise(launch);
        const initialCode = launch.saved_code || launch.starter_code || '';
        setLearningCode(initialCode);
        setLearningSavedCode(initialCode);
        setShowLearningDrawer(true);
      } catch (err) {
        setSaveFeedback({
          isLearning: true,
          kind: 'error',
          text: err instanceof Error ? err.message : 'Failed to load learning exercise',
        });
      } finally {
        if (mounted) setLearningLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [ideMode, urlPathId, urlLessonId, urlExerciseType]);

  // Derived active file & independent per-file dirty states
  const activeFile = useMemo(
    () => files.find((f) => f.id === activeFileId) || null,
    [files, activeFileId]
  );

  const unsavedFileIds = useMemo(
    () => computeUnsavedFileIds(files, draftBuffers),
    [files, draftBuffers]
  );

  const activeFilePath =
    ideMode === 'learning' && learningExercise
      ? learningExercise.file_name
      : activeFile?.file_path || 'main.py';

  const currentEditorCode =
    ideMode === 'learning'
      ? learningCode
      : activeFile
        ? draftBuffers[activeFile.id] ?? activeFile.content
        : '';

  const isLearningDirty = ideMode === 'learning' && learningCode !== learningSavedCode;

  const toolbarSaveStatus = useMemo(
    () =>
      resolveToolbarSaveStatus({
        ideMode,
        activeFile,
        unsavedFileIds,
        savingFileId,
        learningExercise,
        isLearningDirty,
        saveFeedback,
      }),
    [ideMode, activeFile, unsavedFileIds, savingFileId, learningExercise, isLearningDirty, saveFeedback]
  );

  // Publish live context into Floating AI Assistant whenever code / output / file changes
  useEffect(() => {
    setWorkspaceContext({
      mode: ideMode,
      activeFile: activeFilePath,
      code: currentEditorCode,
      stdout: execution?.stdout || '',
      stderr: execution?.stderr || '',
      exerciseTitle: ideMode === 'learning' ? learningExercise?.title : undefined,
      exerciseInstructions: ideMode === 'learning' ? learningExercise?.instructions : undefined,
      testFeedback: ideMode === 'learning' ? learningEvaluation?.feedback : undefined,
    });
  }, [
    ideMode,
    activeFilePath,
    currentEditorCode,
    execution?.stdout,
    execution?.stderr,
    learningExercise?.title,
    learningExercise?.instructions,
    learningEvaluation?.feedback,
    setWorkspaceContext,
  ]);

  useEffect(() => {
    return () => {
      setWorkspaceContext(null);
    };
  }, [setWorkspaceContext]);

  // Apply Monaco diagnostics markers
  useEffect(() => {
    const monacoInstance = monacoRef.current;
    const model = editorRef.current?.getModel();
    if (!monacoInstance || !model) return;

    const diags = (execution?.diagnostics || []).filter(
      (d) =>
        !d.file ||
        d.file === activeFilePath ||
        d.file.endsWith(`/${activeFilePath}`) ||
        activeFilePath.endsWith(`/${d.file}`)
    );

    const markers: MonacoNS.editor.IMarkerData[] = diags.map((d) => ({
      severity:
        d.severity === 'warning'
          ? monacoInstance.MarkerSeverity.Warning
          : monacoInstance.MarkerSeverity.Error,
      message: d.message,
      startLineNumber: Math.max(1, d.line || 1),
      startColumn: Math.max(1, d.column || 1),
      endLineNumber: Math.max(1, d.line || 1),
      endColumn: 120,
      source: d.code || 'Python',
    }));

    monacoInstance.editor.setModelMarkers(model, 'python-sandbox', markers);
  }, [execution?.diagnostics, activeFilePath]);

  // Auto-clear transient success save feedback after 4s while never touching errors or dirty indicators
  useEffect(() => {
    if (!saveFeedback || saveFeedback.kind !== 'success') return;
    const timer = window.setTimeout(() => {
      setSaveFeedback((prev) => (prev === saveFeedback ? null : prev));
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [saveFeedback]);

  // Save a specific file ID explicitly (used by Save button, Ctrl+S, and auto-save on Run)
  const saveWorkspaceFileTarget = useCallback(
    async (targetFile: PythonWorkspaceFile) => {
      const targetId = targetFile.id;
      const contentToSave = draftBuffers[targetId] ?? targetFile.content;
      const displayName = getDisplayFileName(targetFile);

      try {
        setSavingFileId(targetId);
        const updated = await api.updateWorkspaceFile(targetId, { content: contentToSave });
        const savedDisplayName = getDisplayFileName(updated);
        setFiles((prev) => applySavedFileToList(prev, updated));
        setDraftBuffers((prev) => reconcileDraftBuffersAfterSave(prev, updated.id, contentToSave));
        setSaveFeedback({
          fileId: updated.id,
          kind: 'success',
          text: `Saved ${savedDisplayName}`,
        });
      } catch (err) {
        // Keep draftBuffers[targetId] untouched so yellow dirty indicator remains
        setSaveFeedback({
          fileId: targetId,
          kind: 'error',
          text: `Failed to save ${displayName}: ${err instanceof Error ? err.message : 'Save failed'}`,
        });
      } finally {
        setSavingFileId((prev) => (prev === targetId ? null : prev));
      }
    },
    [draftBuffers]
  );

  // Save currently active file or learning draft
  const handleSaveCurrent = useCallback(async () => {
    if (ideMode === 'learning' && learningExercise) {
      try {
        await api.saveWorkspaceLearningDraft({
          learning_path_id: learningExercise.learning_path_id,
          lesson_id: learningExercise.lesson_id,
          exercise_type: learningExercise.exercise_type,
          file_name: learningExercise.file_name,
          code: learningCode,
        });
        setLearningSavedCode(learningCode);
        setSaveFeedback({
          isLearning: true,
          kind: 'success',
          text: `Saved ${learningExercise.file_name}`,
        });
      } catch (err) {
        setSaveFeedback({
          isLearning: true,
          kind: 'error',
          text: `Failed to save ${learningExercise.file_name}: ${err instanceof Error ? err.message : 'Save failed'
            }`,
        });
      }
      return;
    }

    if (!activeFile) return;
    await saveWorkspaceFileTarget(activeFile);
  }, [ideMode, learningExercise, learningCode, activeFile, saveWorkspaceFileTarget]);

  // Execute active Python file in sandbox + poll interactive status
  const handleRunCode = useCallback(async () => {
    if (isRunning) return;
    stopPolling();

    try {
      setBottomCollapsed(false);
      setBottomTab('terminal');
      setIsRunning(true);

      let entryFile = activeFilePath;
      let payloadFiles: Array<{ file_path: string; content: string }> = [];
      const wsId = selectedWorkspaceId ?? undefined;

      if (ideMode === 'learning' && learningExercise) {
        entryFile = learningExercise.file_name;
        payloadFiles = [{ file_path: learningExercise.file_name, content: learningCode }];
        api
          .saveWorkspaceLearningDraft({
            learning_path_id: learningExercise.learning_path_id,
            lesson_id: learningExercise.lesson_id,
            exercise_type: learningExercise.exercise_type,
            file_name: learningExercise.file_name,
            code: learningCode,
          })
          .then(() => setLearningSavedCode(learningCode))
          .catch(() => { });
      } else {
        if (!activeFile) {
          setIsRunning(false);
          return;
        }
        entryFile = activeFile.file_path;
        payloadFiles = files.map((f) => ({
          file_path: f.file_path,
          content: draftBuffers[f.id] ?? f.content,
        }));
        if (unsavedFileIds.has(activeFile.id)) {
          await saveWorkspaceFileTarget(activeFile);
        }
      }

      const initial = await api.executeWorkspace({
        workspace_id: wsId,
        entry_file: entryFile,
        files: payloadFiles,
        mode: ideMode,
      });
      setExecution(initial);

      const terminalDone = (status: string) =>
        ['completed', 'failed', 'timeout', 'stopped'].includes(status);

      if (terminalDone(initial.status)) {
        setIsRunning(false);
        return;
      }

      pollTimerRef.current = window.setInterval(async () => {
        try {
          const latest = await api.getExecutionStatus(initial.execution_id, initial.workspace_id);
          setExecution(latest);
          if (terminalDone(latest.status)) {
            stopPolling();
            setIsRunning(false);
          }
        } catch {
          stopPolling();
          setIsRunning(false);
        }
      }, 300);
    } catch (err) {
      setIsRunning(false);
      setExecution({
        execution_id: 'error',
        workspace_id: selectedWorkspaceId || 0,
        entry_file: activeFilePath,
        mode: ideMode,
        runtime_used: capabilities?.runtime_name || 'sandbox',
        status: 'failed',
        stdout: '',
        stderr: err instanceof Error ? err.message : 'Execution failed to start',
        exit_code: 1,
        execution_duration: 0,
        timed_out: false,
        waiting_for_input: false,
        diagnostics: [],
      });
    }
  }, [
    isRunning,
    stopPolling,
    activeFilePath,
    selectedWorkspaceId,
    ideMode,
    learningExercise,
    learningCode,
    activeFile,
    files,
    draftBuffers,
    unsavedFileIds,
    saveWorkspaceFileTarget,
    capabilities?.runtime_name,
  ]);

  // Always point refs at the latest save and run handlers so Monaco addCommand never goes stale
  useEffect(() => {
    saveHandlerRef.current = handleSaveCurrent;
  }, [handleSaveCurrent]);

  useEffect(() => {
    runHandlerRef.current = handleRunCode;
  }, [handleRunCode]);

  const handleStopExecution = async () => {
    if (!execution) return;
    try {
      const res = await api.stopWorkspaceExecution(execution.execution_id, execution.workspace_id);
      setExecution(res);
    } finally {
      stopPolling();
      setIsRunning(false);
    }
  };

  const handleSendInput = async (inputLine: string) => {
    if (!execution) return;
    const res = await api.sendExecutionInput(execution.execution_id, inputLine, execution.workspace_id);
    setExecution(res);
    if (['completed', 'failed', 'timeout', 'stopped'].includes(res.status)) {
      stopPolling();
      setIsRunning(false);
    }
  };

  const handleSubmitLearning = async () => {
    if (!learningExercise || isEvaluating) return;
    try {
      setIsEvaluating(true);
      const res = await api.evaluateWorkspaceExercise({
        learning_path_id: learningExercise.learning_path_id,
        lesson_id: learningExercise.lesson_id,
        exercise_type: learningExercise.exercise_type,
        code: learningCode,
        prediction:
          learningExercise.activity_kind === 'output_prediction' ? learningPrediction : undefined,
      });
      setLearningEvaluation(res);
      setLearningSavedCode(learningCode);
      setBottomCollapsed(false);
      setExecution({
        execution_id: `eval-${Date.now()}`,
        workspace_id: selectedWorkspaceId || 0,
        entry_file: learningExercise.file_name,
        mode: 'learning',
        runtime_used: capabilities?.runtime_name || 'sandbox',
        status: res.passed ? 'completed' : 'failed',
        stdout: res.stdout,
        stderr: res.stderr,
        exit_code: res.passed ? 0 : 1,
        execution_duration: res.execution_duration,
        timed_out: false,
        waiting_for_input: false,
        diagnostics: [],
      });
      if (res.passed) {
        setLearningExercise((prev) => (prev ? { ...prev, is_completed: true } : prev));
      }
    } catch (err) {
      setSaveFeedback({
        isLearning: true,
        kind: 'error',
        text: err instanceof Error ? err.message : 'Evaluation failed',
      });
    } finally {
      setIsEvaluating(false);
    }
  };

  // Workspace CRUD handlers
  const handleSelectWorkspace = async (wsId: number) => {
    setSelectedWorkspaceId(wsId);
    setOpenTabIds([]);
    setActiveFileId(null);
    setSaveFeedback(null);
    await loadWorkspaceFiles(wsId);
  };

  const handleCreateWorkspace = async (name: string) => {
    const created = await api.createWorkspace(name);
    setWorkspaces((prev) => [...prev, created]);
    await handleSelectWorkspace(created.id);
    setSaveFeedback({ kind: 'info', text: `Created workspace "${created.name}"` });
  };

  const handleCreateFile = async (filePath: string) => {
    if (!selectedWorkspaceId) return;
    const created = await api.createWorkspaceFile({
      workspace_id: selectedWorkspaceId,
      file_path: filePath,
      content: `# ${filePath}\n\n`,
    });
    setFiles((prev) => [...prev, created]);
    setOpenTabIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
    setActiveFileId(created.id);
    setIdeMode('independent');
    if (urlMode === 'learning') setSearchParams({});
  };

  const handleRenameFile = async (file: PythonWorkspaceFile, newPath: string) => {
    const updated = await api.updateWorkspaceFile(file.id, { file_path: newPath });
    setFiles((prev) => applySavedFileToList(prev, updated));
  };

  const handleDeleteFile = async (file: PythonWorkspaceFile) => {
    await api.deleteWorkspaceFile(file.id);
    setFiles((prev) => prev.filter((f) => f.id !== file.id));
    setOpenTabIds((prev) => prev.filter((id) => id !== file.id));
    setDraftBuffers((prev) => {
      const next = { ...prev };
      delete next[file.id];
      return next;
    });
    if (activeFileId === file.id) {
      const remaining = openTabIds.filter((id) => id !== file.id);
      setActiveFileId(remaining[0] ?? null);
    }
  };

  const handleOpenExample = async (ex: ExamplePythonProgram) => {
    if (!selectedWorkspaceId) return;
    setIdeMode('independent');
    if (urlMode === 'learning') setSearchParams({});

    const targetPath = `examples/${ex.fileName}`;
    const existing = files.find((f) => f.file_path === targetPath);
    if (existing) {
      setOpenTabIds((prev) => (prev.includes(existing.id) ? prev : [...prev, existing.id]));
      setActiveFileId(existing.id);
      return;
    }

    const created = await api.createWorkspaceFile({
      workspace_id: selectedWorkspaceId,
      file_path: targetPath,
      content: ex.code,
    });
    setFiles((prev) => [...prev, created]);
    setOpenTabIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
    setActiveFileId(created.id);
    setSaveFeedback({ fileId: created.id, kind: 'info', text: `Opened ${created.file_name}` });
  };

  const jumpToLine = (line: number, column = 1) => {
    const ed = editorRef.current;
    if (!ed) return;
    ed.focus();
    ed.setPosition({ lineNumber: line, column });
    ed.revealLineInCenter(line);
  };

  const handleSelectDiagnostic = (diag: WorkspaceDiagnostic) => {
    const targetFile = files.find(
      (f) => f.file_path === diag.file || f.file_path.endsWith(`/${diag.file}`)
    );
    if (targetFile) {
      setOpenTabIds((prev) => (prev.includes(targetFile.id) ? prev : [...prev, targetFile.id]));
      setActiveFileId(targetFile.id);
    }
    setTimeout(() => jumpToLine(diag.line, diag.column || 1), 60);
  };

  const handleEditorMount: OnMount = (editor, monacoInstance) => {
    editorRef.current = editor;
    monacoRef.current = monacoInstance;
    defineVSCodeThemes(monacoInstance);
    monacoInstance.editor.setTheme(getMonacoThemeName(workspaceTheme));

    editor.onDidChangeCursorPosition((e) => {
      setCursorPos({ line: e.position.lineNumber, col: e.position.column });
    });

    // Always invoke via refs so keyboard shortcuts inside Monaco never capture a stale activeFile
    editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.KeyS, () => {
      saveHandlerRef.current();
    });
    editor.addCommand(monacoInstance.KeyCode.F5, () => {
      runHandlerRef.current();
    });
    editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.Enter, () => {
      runHandlerRef.current();
    });
  };

  // Global keyboard shortcuts (Ctrl+S, F5) when focus is outside Monaco
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!editorRef.current?.hasTextFocus()) {
          saveHandlerRef.current();
        }
      } else if (e.key === 'F5') {
        e.preventDefault();
        if (!editorRef.current?.hasTextFocus()) {
          runHandlerRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleActivityPanel = (panel: ActivityPanel) => {
    if (panel === 'learning') {
      setShowLearningDrawer((prev) => !prev);
      return;
    }
    setSidebarPanel((prev) => (prev === panel ? null : panel));
  };

  const openTabs = useMemo(
    () => openTabIds.map((id) => files.find((f) => f.id === id)).filter(Boolean) as PythonWorkspaceFile[],
    [openTabIds, files]
  );

  const showWelcome = ideMode === 'independent' && openTabs.length === 0;

  const statusTextColor =
    toolbarSaveStatus?.kind === 'error'
      ? t.error
      : toolbarSaveStatus?.kind === 'warning'
        ? t.warning
        : toolbarSaveStatus?.kind === 'success'
          ? t.success
          : t.secondaryText;

  return (
    <div
      data-workspace-theme={workspaceTheme}
      style={
        {
          backgroundColor: t.editorBg,
          color: t.primaryText,
          '--ide-hover': t.hoverBg,
        } as React.CSSProperties
      }
      className="flex flex-col h-full w-full overflow-hidden select-none transition-colors"
    >
      {/* Top IDE Toolbar */}
      <header
        style={{
          backgroundColor: t.activityBarBg,
          borderColor: t.border,
          color: t.primaryText,
        }}
        className="h-11 shrink-0 border-b px-3 flex items-center justify-between gap-3 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div style={{ color: t.headingText }} className="flex items-center gap-1.5 text-xs font-semibold">
            <Code2 className="w-4 h-4" style={{ color: t.accent }} />
            <span>Python Workspace</span>
          </div>

          <span
            style={{
              backgroundColor:
                ideMode === 'learning'
                  ? workspaceTheme === 'light'
                    ? 'rgba(0, 122, 204, 0.10)'
                    : 'rgba(0, 122, 204, 0.20)'
                  : t.sidebarBg,
              color: ideMode === 'learning' ? t.symbolAccent : t.primaryText,
              borderColor: ideMode === 'learning' ? t.accent : t.border,
            }}
            className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider border"
          >
            {ideMode === 'learning' ? 'Learning Path Mode' : 'Independent Mode'}
          </span>

          {ideMode === 'independent' && learningExercise && (
            <button
              type="button"
              onClick={() => {
                setIdeMode('learning');
                setSearchParams({
                  mode: 'learning',
                  pathId: String(learningExercise.learning_path_id),
                  lessonId: String(learningExercise.lesson_id),
                  type: learningExercise.exercise_type,
                });
              }}
              style={{
                backgroundColor: t.sidebarBg,
                color: t.symbolAccent,
                borderColor: t.border,
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border hover:bg-[var(--ide-hover)]"
            >
              <GraduationCap className="w-3.5 h-3.5" /> Resume Exercise
            </button>
          )}

          {toolbarSaveStatus && (
            <span
              data-testid="toolbar-save-status"
              style={{ color: statusTextColor }}
              className="text-[11px] font-medium truncate hidden sm:inline"
            >
              {toolbarSaveStatus.text}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Independent Workspace Light/Dark Theme Switcher */}
          <div
            role="group"
            aria-label="Workspace Theme Selector"
            style={{ backgroundColor: t.sidebarBg, borderColor: t.border }}
            className="inline-flex items-center rounded border p-0.5"
          >
            <button
              type="button"
              onClick={() => handleChangeWorkspaceTheme('dark')}
              aria-label="Dark Workspace Theme"
              aria-pressed={workspaceTheme === 'dark'}
              title="Dark Theme"
              style={{
                backgroundColor: workspaceTheme === 'dark' ? t.accent : 'transparent',
                color: workspaceTheme === 'dark' ? '#FFFFFF' : t.secondaryText,
              }}
              className="p-1 rounded transition-colors"
            >
              <Moon className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleChangeWorkspaceTheme('light')}
              aria-label="Light Workspace Theme"
              aria-pressed={workspaceTheme === 'light'}
              title="Light Theme"
              style={{
                backgroundColor: workspaceTheme === 'light' ? t.accent : 'transparent',
                color: workspaceTheme === 'light' ? '#FFFFFF' : t.secondaryText,
              }}
              className="p-1 rounded transition-colors"
            >
              <Sun className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleRunCode}
            disabled={isRunning || (ideMode === 'independent' && !activeFile)}
            title="Run Python File (F5 / Ctrl+Enter)"
            style={{ backgroundColor: t.runButton }}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded hover:opacity-90 disabled:opacity-45 text-white text-xs font-medium transition-opacity"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{isRunning ? 'Running...' : 'Run Python File'}</span>
          </button>

          {isRunning && (
            <button
              type="button"
              onClick={handleStopExecution}
              title="Stop Running Process"
              style={{ backgroundColor: t.error }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded hover:opacity-90 text-white text-xs font-medium"
            >
              <Square className="w-3 h-3 fill-current" /> Stop
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveCurrent}
            disabled={
              ideMode === 'learning'
                ? !isLearningDirty
                : !activeFile || !unsavedFileIds.has(activeFile.id) || savingFileId === activeFile.id
            }
            title="Save Active File (Ctrl+S)"
            style={{
              backgroundColor: t.sidebarBg,
              borderColor: t.border,
              color: t.primaryText,
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border hover:bg-[var(--ide-hover)] disabled:opacity-45 text-xs"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>

          {ideMode === 'independent' && (
            <>
              <button
                type="button"
                onClick={() => setSidebarPanel('explorer')}
                style={{
                  backgroundColor: t.sidebarBg,
                  borderColor: t.border,
                  color: t.primaryText,
                }}
                className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded border hover:bg-[var(--ide-hover)] text-xs"
              >
                <FilePlus2 className="w-3.5 h-3.5" /> Files
              </button>
              <button
                type="button"
                onClick={() => setSidebarPanel((p) => (p === 'examples' ? 'explorer' : 'examples'))}
                style={{
                  backgroundColor: t.sidebarBg,
                  borderColor: t.border,
                  color: t.primaryText,
                }}
                className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded border hover:bg-[var(--ide-hover)] text-xs"
              >
                <BookOpen className="w-3.5 h-3.5" /> Examples
              </button>
            </>
          )}

          <button
            type="button"
            onClick={openPanel}
            title="Ask Floating AI Assistant about current code"
            style={{ backgroundColor: t.accent }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded hover:opacity-90 text-white text-xs font-medium"
          >
            <Bot className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ask AI</span>
          </button>
        </div>
      </header>

      {/* Main IDE Workbench */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <IdeActivityBar
          activePanel={sidebarPanel}
          onTogglePanel={handleToggleActivityPanel}
          hasLearningContext={ideMode === 'learning' && Boolean(learningExercise)}
          theme={workspaceTheme}
        />

        {ideMode === 'independent' && sidebarPanel && sidebarPanel !== 'learning' && (
          <IdeFileExplorer
            activePanel={sidebarPanel}
            workspaces={workspaces}
            selectedWorkspaceId={selectedWorkspaceId}
            onSelectWorkspace={handleSelectWorkspace}
            onCreateWorkspace={handleCreateWorkspace}
            files={files}
            activeFileId={activeFileId}
            unsavedFileIds={unsavedFileIds}
            onSelectFile={(f) => {
              setOpenTabIds((prev) => (prev.includes(f.id) ? prev : [...prev, f.id]));
              setActiveFileId(f.id);
            }}
            onCreateFile={handleCreateFile}
            onRenameFile={handleRenameFile}
            onDeleteFile={handleDeleteFile}
            onRefreshFiles={() => {
              if (selectedWorkspaceId) loadWorkspaceFiles(selectedWorkspaceId);
            }}
            onSelectExample={handleOpenExample}
            onJumpToSearchMatch={(f, line) => {
              setOpenTabIds((prev) => (prev.includes(f.id) ? prev : [...prev, f.id]));
              setActiveFileId(f.id);
              setTimeout(() => jumpToLine(line, 1), 60);
            }}
            editorSettings={editorSettings}
            onUpdateEditorSettings={handleUpdateEditorSettings}
            capabilities={capabilities}
            theme={workspaceTheme}
            onChangeTheme={handleChangeWorkspaceTheme}
          />
        )}

        {/* Center Editor + Bottom Terminal Stack */}
        <div
          style={{ backgroundColor: t.editorBg }}
          className="flex-1 flex flex-col min-w-0 min-h-0 transition-colors"
        >
          {/* Editor Tabs Bar */}
          <div
            style={{ backgroundColor: t.sidebarBg, borderColor: t.border }}
            className="h-9 shrink-0 border-b flex items-center overflow-x-auto"
          >
            {ideMode === 'learning' && learningExercise ? (
              <div
                style={{
                  backgroundColor: t.activeTabBg,
                  borderRightColor: t.border,
                  borderTopColor: t.accent,
                  color: t.headingText,
                }}
                className="h-full px-3 flex items-center gap-2 border-r border-t-2 text-xs"
              >
                <FileCode2 className="w-3.5 h-3.5" style={{ color: t.symbolAccent }} />
                <span>{learningExercise.file_name}</span>
                {isLearningDirty && (
                  <span style={{ color: t.warning }} title="Unsaved changes">
                    ●
                  </span>
                )}
              </div>
            ) : (
              openTabs.map((tab) => {
                const isActive = tab.id === activeFileId;
                const isDirty = unsavedFileIds.has(tab.id);
                return (
                  <div
                    key={tab.id}
                    onClick={() => setActiveFileId(tab.id)}
                    style={{
                      backgroundColor: isActive ? t.activeTabBg : t.inactiveTabBg,
                      color: isActive ? t.headingText : t.secondaryText,
                      borderRightColor: t.border,
                      borderTopColor: isActive ? t.accent : 'transparent',
                    }}
                    className="group h-full px-3 flex items-center gap-2 border-r border-t-2 cursor-pointer text-xs shrink-0 transition-colors"
                  >
                    <FileCode2 className="w-3.5 h-3.5" style={{ color: t.symbolAccent }} />
                    <span className="max-w-[160px] truncate">{tab.file_name}</span>
                    {isDirty && (
                      <span
                        data-testid={`tab-dirty-${tab.file_name}`}
                        style={{ color: t.warning }}
                        title="Unsaved changes"
                      >
                        ●
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={`Close ${tab.file_name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        const remaining = openTabIds.filter((id) => id !== tab.id);
                        setOpenTabIds(remaining);
                        if (activeFileId === tab.id) {
                          setActiveFileId(remaining[remaining.length - 1] ?? null);
                        }
                      }}
                      style={{ color: t.secondaryText }}
                      className="p-0.5 rounded hover:bg-[var(--ide-hover)]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Code Editor Surface or Welcome View */}
          <div style={{ backgroundColor: t.editorBg }} className="flex-1 min-h-0 relative">
            {learningLoading ? (
              <div
                style={{ color: t.secondaryText }}
                className="h-full flex items-center justify-center text-xs"
              >
                Loading Learning Path exercise into Python Workspace...
              </div>
            ) : showWelcome ? (
              <div className="h-full overflow-y-auto p-6 flex flex-col items-center justify-center">
                <div className="max-w-2xl w-full space-y-6">
                  <div className="space-y-1.5">
                    <h1 style={{ color: t.headingText }} className="text-xl font-semibold">
                      RepoVanta Python Workspace
                    </h1>
                    <p style={{ color: t.secondaryText }} className="text-xs">
                      Write and execute isolated Python code with multi-file imports, interactive stdin, and real diagnostics — or launch an optional example below.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {EXAMPLE_PYTHON_PROGRAMS.map((ex) => (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => handleOpenExample(ex)}
                        style={{
                          backgroundColor: t.sidebarBg,
                          borderColor: t.border,
                        }}
                        className="text-left p-3 rounded border hover:border-[#007ACC] hover:bg-[var(--ide-hover)] transition-colors space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span style={{ color: t.symbolAccent }} className="text-xs font-semibold">
                            {ex.title}
                          </span>
                          <span
                            style={{
                              backgroundColor: t.editorBg,
                              color: t.secondaryText,
                              borderColor: t.border,
                            }}
                            className="text-[10px] px-1.5 py-0.5 rounded border"
                          >
                            {ex.category}
                          </span>
                        </div>
                        <p style={{ color: t.secondaryText }} className="text-[11px]">
                          {ex.description}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <Editor
                height="100%"
                language="python"
                theme={monacoThemeName}
                path={activeFilePath}
                value={currentEditorCode}
                onChange={(value) => {
                  const nextVal = value ?? '';
                  if (ideMode === 'learning') {
                    setLearningCode(nextVal);
                  } else if (activeFile) {
                    const editedId = activeFile.id;
                    setDraftBuffers((prev) => ({ ...prev, [editedId]: nextVal }));
                  }
                }}
                beforeMount={(m) => defineVSCodeThemes(m)}
                onMount={handleEditorMount}
                options={{
                  fontSize: editorSettings.fontSize,
                  tabSize: editorSettings.tabSize,
                  insertSpaces: true,
                  wordWrap: editorSettings.wordWrap ? 'on' : 'off',
                  minimap: { enabled: editorSettings.minimap },
                  automaticLayout: true,
                  scrollBeyondLastLine: false,
                  renderWhitespace: 'selection',
                  bracketPairColorization: { enabled: true },
                  lineNumbers: 'on',
                  padding: { top: 10 },
                }}
              />
            )}
          </div>

          <IdeBottomPanel
            activeTab={bottomTab}
            onChangeTab={setBottomTab}
            height={bottomHeight}
            onChangeHeight={setBottomHeight}
            isCollapsed={bottomCollapsed}
            onToggleCollapse={() => setBottomCollapsed((c) => !c)}
            execution={execution}
            activeFilePath={activeFilePath}
            isRunning={isRunning}
            diagnostics={execution?.diagnostics || []}
            onSendInput={handleSendInput}
            onClearTerminal={() => setExecution(null)}
            onSelectDiagnostic={handleSelectDiagnostic}
            theme={workspaceTheme}
          />
        </div>

        {/* Learning Mode Drawer */}
        {ideMode === 'learning' && showLearningDrawer && learningExercise && (
          <IdeLearningDrawer
            exercise={learningExercise}
            evaluation={learningEvaluation}
            prediction={learningPrediction}
            onChangePrediction={setLearningPrediction}
            isRunning={isRunning}
            isEvaluating={isEvaluating}
            onRunCode={handleRunCode}
            onSubmitSolution={handleSubmitLearning}
            onResetStarter={() => {
              setLearningCode(learningExercise.starter_code || '');
              setLearningEvaluation(null);
            }}
            onBackToLesson={() =>
              navigate(`/learning/${learningExercise.learning_path_id}/lesson/${learningExercise.lesson_id}`)
            }
            onSwitchToIndependent={() => {
              setIdeMode('independent');
              setSearchParams({});
            }}
            theme={workspaceTheme}
          />
        )}
      </div>

      {/* VS Code Status Bar */}
      <footer
        style={{ backgroundColor: t.accent }}
        className="h-6 shrink-0 text-white px-3 flex items-center justify-between text-[11px]"
      >
        <div className="flex items-center gap-3">
          <span className="font-medium">
            {ideMode === 'learning' ? 'Learning Mode' : 'Independent Workspace'}
          </span>
          <span className="opacity-90 inline-flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            {capabilities
              ? `${capabilities.runtime_name} (${capabilities.max_memory_mb}MB)`
              : 'Isolated Sandbox'}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <span>
            {workspaceTheme === 'light' ? 'Light' : 'Dark'}
          </span>
          <span>
            Ln {cursorPos.line}, Col {cursorPos.col}
          </span>
          <span>Spaces: {editorSettings.tabSize}</span>
          <span>UTF-8</span>
          <span>Python {capabilities?.python_version || '3.x'}</span>
        </div>
      </footer>
    </div>
  );
};
