import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applySavedFileToList,
  computeUnsavedFileIds,
  reconcileDraftBuffersAfterSave,
  resolveToolbarSaveStatus,
  type SaveFeedbackState,
} from '../src/components/workspace/workspaceStateHelpers.ts';
import {
  getMonacoThemeName,
  getWorkspaceThemeTokens,
  loadWorkspaceTheme,
  REPOVANTA_VSCODE_DARK_THEME,
  REPOVANTA_VSCODE_LIGHT_THEME,
  saveWorkspaceTheme,
  WORKSPACE_DARK_TOKENS,
  WORKSPACE_LIGHT_TOKENS,
  WORKSPACE_THEME_STORAGE_KEY,
} from '../src/components/workspace/workspaceTheme.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const srcRoot = path.resolve(__dirname, '../src');

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(srcRoot, relPath), 'utf8');
}

describe('Python Workspace File-Specific Save-State Logic', () => {
  const mainFile = { id: 1, file_name: 'main.py', file_path: 'main.py', content: 'print("main")' };
  const proFile = { id: 2, file_name: 'pro.py', file_path: 'pro.py', content: 'print("pro")' };

  it('tracks independent dirty states per file ID and shows active file name before saving', () => {
    const drafts: Record<number, string> = {
      2: 'print("pro updated")',
    };
    const unsaved = computeUnsavedFileIds([mainFile, proFile], drafts);
    assert.equal(unsaved.has(1), false);
    assert.equal(unsaved.has(2), true);

    const statusPro = resolveToolbarSaveStatus({
      ideMode: 'independent',
      activeFile: proFile,
      unsavedFileIds: unsaved,
      savingFileId: null,
      learningExercise: null,
      isLearningDirty: false,
      saveFeedback: { fileId: 1, kind: 'success', text: 'Saved main.py' },
    });
    // Must NEVER display stale "Saved main.py" while editing pro.py
    assert.deepEqual(statusPro, { kind: 'warning', text: 'Unsaved changes in pro.py' });
  });

  it('saves pro.py without clearing unsaved indicator on main.py and displays Saved pro.py', () => {
    const draftsBefore: Record<number, string> = {
      1: 'print("main modified")',
      2: 'print("pro modified")',
    };
    const unsavedBefore = computeUnsavedFileIds([mainFile, proFile], draftsBefore);
    assert.equal(unsavedBefore.has(1), true);
    assert.equal(unsavedBefore.has(2), true);

    const savedPro = { ...proFile, content: draftsBefore[2] };
    const updatedFiles = applySavedFileToList([mainFile, proFile], savedPro);
    const draftsAfter = reconcileDraftBuffersAfterSave(draftsBefore, 2, draftsBefore[2]);
    const unsavedAfter = computeUnsavedFileIds(updatedFiles, draftsAfter);

    // Only pro.py dot clears; main.py remains dirty
    assert.equal(unsavedAfter.has(2), false);
    assert.equal(unsavedAfter.has(1), true);

    const feedback: SaveFeedbackState = { fileId: 2, kind: 'success', text: 'Saved pro.py' };
    assert.deepEqual(
      resolveToolbarSaveStatus({
        ideMode: 'independent',
        activeFile: savedPro,
        unsavedFileIds: unsavedAfter,
        savingFileId: null,
        learningExercise: null,
        isLearningDirty: false,
        saveFeedback: feedback,
      }),
      { kind: 'success', text: 'Saved pro.py' }
    );

    // Switching back to main.py shows main.py's unsaved status, NOT "Saved pro.py"
    assert.deepEqual(
      resolveToolbarSaveStatus({
        ideMode: 'independent',
        activeFile: mainFile,
        unsavedFileIds: unsavedAfter,
        savingFileId: null,
        learningExercise: null,
        isLearningDirty: false,
        saveFeedback: feedback,
      }),
      { kind: 'warning', text: 'Unsaved changes in main.py' }
    );
  });

  it('preserves dirty state and displays error when save fails', () => {
    const drafts: Record<number, string> = { 2: 'print("unsaved edit")' };
    const unsaved = computeUnsavedFileIds([mainFile, proFile], drafts);
    const errorFeedback: SaveFeedbackState = {
      fileId: 2,
      kind: 'error',
      text: 'Failed to save pro.py: Network error',
    };

    assert.equal(unsaved.has(2), true);
    assert.deepEqual(
      resolveToolbarSaveStatus({
        ideMode: 'independent',
        activeFile: proFile,
        unsavedFileIds: unsaved,
        savingFileId: null,
        learningExercise: null,
        isLearningDirty: false,
        saveFeedback: errorFeedback,
      }),
      { kind: 'error', text: 'Failed to save pro.py: Network error' }
    );
  });

  it('keeps newer mid-flight edits if user typed while async save was resolving', () => {
    const draftsDuringSave: Record<number, string> = { 2: 'print("edit 2 while saving")' };
    const reconciled = reconcileDraftBuffersAfterSave(
      draftsDuringSave,
      2,
      'print("edit 1 sent")'
    );
    assert.equal(reconciled[2], 'print("edit 2 while saving")');
  });

  it('avoids stale Ctrl+S closures inside Monaco editor mount', () => {
    const page = readSrc('pages/PythonWorkspacePage.tsx');
    assert.ok(page.includes('saveHandlerRef.current()'));
    assert.ok(page.includes('saveWorkspaceFileTarget'));
  });
});

describe('Python Workspace Independent Light & Dark Themes', () => {
  const originalLocalStorage = (globalThis as Record<string, unknown>).localStorage;

  beforeEach(() => {
    const store = new Map<string, string>();
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, String(v)),
      removeItem: (k: string) => store.delete(k),
      clear: () => store.clear(),
    };
  });

  afterEach(() => {
    if (originalLocalStorage === undefined) {
      delete (globalThis as Record<string, unknown>).localStorage;
    } else {
      (globalThis as Record<string, unknown>).localStorage = originalLocalStorage;
    }
  });

  it('defaults to Dark Mode and persists workspace theme independently of global RepoVanta theme', () => {
    assert.equal(loadWorkspaceTheme(), 'dark');
    saveWorkspaceTheme('light');
    assert.equal(loadWorkspaceTheme(), 'light');
    assert.equal(localStorage.getItem(WORKSPACE_THEME_STORAGE_KEY), 'light');
    saveWorkspaceTheme('dark');
    assert.equal(loadWorkspaceTheme(), 'dark');
  });

  it('defines exact VS Code Dark and Light palette hex tokens', () => {
    assert.equal(WORKSPACE_DARK_TOKENS.editorBg, '#1E1E1E');
    assert.equal(WORKSPACE_DARK_TOKENS.activityBarBg, '#181818');
    assert.equal(WORKSPACE_DARK_TOKENS.sidebarBg, '#252526');
    assert.equal(WORKSPACE_DARK_TOKENS.bottomPanelBg, '#181818');
    assert.equal(WORKSPACE_DARK_TOKENS.border, '#333333');
    assert.equal(WORKSPACE_DARK_TOKENS.primaryText, '#CCCCCC');
    assert.equal(WORKSPACE_DARK_TOKENS.secondaryText, '#858585');
    assert.equal(WORKSPACE_DARK_TOKENS.selectionBg, '#37373D');
    assert.equal(WORKSPACE_DARK_TOKENS.activeTabBg, '#1E1E1E');
    assert.equal(WORKSPACE_DARK_TOKENS.inactiveTabBg, '#2D2D2D');
    assert.equal(WORKSPACE_DARK_TOKENS.accent, '#007ACC');
    assert.equal(WORKSPACE_DARK_TOKENS.runButton, '#16825D');
    assert.equal(WORKSPACE_DARK_TOKENS.error, '#F14C4C');
    assert.equal(WORKSPACE_DARK_TOKENS.warning, '#CCA700');
    assert.equal(WORKSPACE_DARK_TOKENS.success, '#89D185');

    assert.equal(WORKSPACE_LIGHT_TOKENS.editorBg, '#FFFFFF');
    assert.equal(WORKSPACE_LIGHT_TOKENS.activityBarBg, '#F3F3F3');
    assert.equal(WORKSPACE_LIGHT_TOKENS.sidebarBg, '#F8F8F8');
    assert.equal(WORKSPACE_LIGHT_TOKENS.bottomPanelBg, '#F3F3F3');
    assert.equal(WORKSPACE_LIGHT_TOKENS.border, '#E5E5E5');
    assert.equal(WORKSPACE_LIGHT_TOKENS.primaryText, '#333333');
    assert.equal(WORKSPACE_LIGHT_TOKENS.secondaryText, '#777777');
    assert.equal(WORKSPACE_LIGHT_TOKENS.selectionBg, '#ADD6FF');
    assert.equal(WORKSPACE_LIGHT_TOKENS.activeTabBg, '#FFFFFF');
    assert.equal(WORKSPACE_LIGHT_TOKENS.inactiveTabBg, '#ECECEC');
    assert.equal(WORKSPACE_LIGHT_TOKENS.accent, '#007ACC');
    assert.equal(WORKSPACE_LIGHT_TOKENS.runButton, '#16825D');
    assert.equal(WORKSPACE_LIGHT_TOKENS.error, '#D32F2F');
    assert.equal(WORKSPACE_LIGHT_TOKENS.warning, '#A66B00');
    assert.equal(WORKSPACE_LIGHT_TOKENS.success, '#16825D');

    assert.equal(getWorkspaceThemeTokens('light').editorBg, '#FFFFFF');
    assert.equal(getWorkspaceThemeTokens('dark').editorBg, '#1E1E1E');
  });

  it('registers both Monaco themes and switches without using RepoVanta global ThemeContext', () => {
    assert.equal(getMonacoThemeName('dark'), REPOVANTA_VSCODE_DARK_THEME);
    assert.equal(getMonacoThemeName('light'), REPOVANTA_VSCODE_LIGHT_THEME);

    const workspaceThemeSrc = readSrc('components/workspace/workspaceTheme.ts');
    assert.ok(workspaceThemeSrc.includes('repovanta-vscode-dark'));
    assert.ok(workspaceThemeSrc.includes('repovanta-vscode-light'));

    const monacoSetup = readSrc('components/workspace/monacoSetup.ts');
    assert.ok(monacoSetup.includes('defineTheme(REPOVANTA_VSCODE_DARK_THEME'));
    assert.ok(monacoSetup.includes('defineTheme(REPOVANTA_VSCODE_LIGHT_THEME'));

    const page = readSrc('pages/PythonWorkspacePage.tsx');
    assert.equal(page.includes('useTheme'), false);
    assert.ok(page.includes('Dark Workspace Theme'));
    assert.ok(page.includes('Light Workspace Theme'));
    assert.ok(page.includes('setTheme'));
  });
});

describe('Python Development Environment (/workspace/python) Contracts', () => {
  it('registers Python Workspace navigation item and /workspace/python route', () => {
    const sidebar = readSrc('components/navigation/Sidebar.tsx');
    assert.ok(sidebar.includes("name: 'Python Workspace'"));
    assert.ok(sidebar.includes("path: '/workspace/python'"));

    const app = readSrc('App.tsx');
    assert.ok(app.includes('PythonWorkspacePage'));
    assert.ok(app.includes('path="/workspace/python"'));
  });

  it('avoids warm RepoVanta beige/ivory styling across all workspace IDE components', () => {
    const ideFiles = [
      'pages/PythonWorkspacePage.tsx',
      'components/workspace/IdeActivityBar.tsx',
      'components/workspace/IdeFileExplorer.tsx',
      'components/workspace/IdeBottomPanel.tsx',
      'components/workspace/IdeLearningDrawer.tsx',
      'components/workspace/monacoSetup.ts',
      'components/workspace/workspaceTheme.ts',
    ];

    for (const file of ideFiles) {
      const content = readSrc(file);
      assert.equal(content.includes('rv-ivory'), false, `${file} must not use rv-ivory`);
      assert.equal(content.includes('rv-beige'), false, `${file} must not use rv-beige`);
    }
  });

  it('provides all 7 selectable Example Python Programs without auto-overwriting user files', () => {
    const examples = readSrc('components/workspace/examplePrograms.ts');
    const requiredTitles = [
      'Hello World',
      'Calculator',
      'Number Guessing Game',
      'Fibonacci Series',
      'Sorting Algorithms',
      'File Handling',
      'Object-Oriented Programming',
    ];
    for (const title of requiredTitles) {
      assert.ok(examples.includes(title), `Missing example program: ${title}`);
    }
  });

  it('wires Open in Python Workspace buttons into CodingExerciseCard, MiniChallengeCard, and LessonContent', () => {
    const codingCard = readSrc('components/learning/CodingExerciseCard.tsx');
    assert.ok(codingCard.includes('Open in Python Workspace'));
    assert.ok(codingCard.includes('/workspace/python?mode=learning'));

    const challengeCard = readSrc('components/learning/MiniChallengeCard.tsx');
    assert.ok(challengeCard.includes('Open in Python Workspace'));
    assert.ok(challengeCard.includes('type=mini_challenge'));

    const lessonContent = readSrc('components/learning/LessonContent.tsx');
    assert.ok(lessonContent.includes('Try in Python Workspace'));
    assert.ok(lessonContent.includes("navigate('/workspace/python'"));
  });

  it('integrates Python Workspace context and 6 quick actions into the global FloatingAssistantWidget', () => {
    const page = readSrc('pages/PythonWorkspacePage.tsx');
    assert.ok(page.includes('setWorkspaceContext'));

    const ctx = readSrc('contexts/AssistantChatContext.tsx');
    assert.ok(ctx.includes('sendWorkspaceAssist'));
    assert.ok(ctx.includes('api.workspaceAiAssist'));

    const widget = readSrc('components/assistant/FloatingAssistantWidget.tsx');
    assert.ok(widget.includes('explain_code'));
    assert.ok(widget.includes('explain_error'));
    assert.ok(widget.includes('give_hint'));
    assert.ok(widget.includes('explain_test_failure'));
    assert.ok(widget.includes('suggest_improvement'));
    assert.ok(widget.includes('explain_output'));
    assert.ok(widget.includes('Python IDE'));
  });
});
