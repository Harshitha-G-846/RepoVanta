import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import {
  getMonacoThemeName,
  REPOVANTA_VSCODE_DARK_THEME,
  REPOVANTA_VSCODE_LIGHT_THEME,
} from './workspaceTheme';

let configured = false;
let themesRegistered = false;

export { REPOVANTA_VSCODE_DARK_THEME, REPOVANTA_VSCODE_LIGHT_THEME, getMonacoThemeName };

export function ensureMonacoConfigured() {
  if (configured) return;
  configured = true;

  if (typeof window !== 'undefined' && !(window as unknown as Record<string, unknown>).MonacoEnvironment) {
    (window as unknown as Record<string, unknown>).MonacoEnvironment = {
      getWorker() {
        const blob = new Blob(['self.onmessage = function() {};'], { type: 'application/javascript' });
        return new Worker(URL.createObjectURL(blob));
      },
    };
  }

  loader.config({ monaco });
}

export function defineVSCodeThemes(monacoInstance: typeof monaco) {
  if (themesRegistered) return;
  themesRegistered = true;

  monacoInstance.editor.defineTheme(REPOVANTA_VSCODE_DARK_THEME, {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '6A9955', fontStyle: 'italic' },
      { token: 'keyword', foreground: '569CD6' },
      { token: 'string', foreground: 'CE9178' },
      { token: 'number', foreground: 'B5CEA8' },
      { token: 'type.identifier', foreground: '4EC9B0' },
      { token: 'delimiter', foreground: 'D4D4D4' },
    ],
    colors: {
      'editor.background': '#1E1E1E',
      'editor.foreground': '#CCCCCC',
      'editorLineNumber.foreground': '#858585',
      'editorLineNumber.activeForeground': '#CCCCCC',
      'editor.lineHighlightBackground': '#2A2D2E',
      'editorCursor.foreground': '#CCCCCC',
      'editor.selectionBackground': '#37373D',
      'editorWidget.background': '#252526',
      'editorWidget.border': '#333333',
      'editorSuggestWidget.background': '#252526',
      'editorSuggestWidget.border': '#333333',
      'editorSuggestWidget.selectedBackground': '#007ACC',
      'input.background': '#3C3C3C',
      'input.foreground': '#CCCCCC',
    },
  });

  monacoInstance.editor.defineTheme(REPOVANTA_VSCODE_LIGHT_THEME, {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '008000', fontStyle: 'italic' },
      { token: 'keyword', foreground: '0000FF' },
      { token: 'string', foreground: 'A31515' },
      { token: 'number', foreground: '098658' },
      { token: 'type.identifier', foreground: '267F99' },
      { token: 'delimiter', foreground: '333333' },
    ],
    colors: {
      'editor.background': '#FFFFFF',
      'editor.foreground': '#333333',
      'editorLineNumber.foreground': '#777777',
      'editorLineNumber.activeForeground': '#333333',
      'editor.lineHighlightBackground': '#F3F3F3',
      'editorCursor.foreground': '#333333',
      'editor.selectionBackground': '#ADD6FF',
      'editorWidget.background': '#F8F8F8',
      'editorWidget.border': '#E5E5E5',
      'editorSuggestWidget.background': '#F8F8F8',
      'editorSuggestWidget.border': '#E5E5E5',
      'editorSuggestWidget.selectedBackground': '#ADD6FF',
      'input.background': '#FFFFFF',
      'input.foreground': '#333333',
    },
  });
}

export const defineVSCodeDarkTheme = defineVSCodeThemes;
