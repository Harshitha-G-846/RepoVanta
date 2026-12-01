import type { PythonWorkspaceFile, WorkspaceExerciseLaunch } from '../../types';

export interface SaveFeedbackState {
  fileId?: number;
  isLearning?: boolean;
  kind: 'success' | 'error' | 'warning' | 'info';
  text: string;
}

export function computeUnsavedFileIds(
  files: Pick<PythonWorkspaceFile, 'id' | 'content'>[],
  draftBuffers: Record<number, string>
): Set<number> {
  const dirty = new Set<number>();
  for (const f of files) {
    if (draftBuffers[f.id] !== undefined && draftBuffers[f.id] !== f.content) {
      dirty.add(f.id);
    }
  }
  return dirty;
}

export function applySavedFileToList<T extends Pick<PythonWorkspaceFile, 'id'>>(
  files: T[],
  savedFile: T
): T[] {
  return files.map((f) => (f.id === savedFile.id ? savedFile : f));
}

export function reconcileDraftBuffersAfterSave(
  prevDrafts: Record<number, string>,
  savedFileId: number,
  contentSent: string
): Record<number, string> {
  const next = { ...prevDrafts };
  if (next[savedFileId] === undefined || next[savedFileId] === contentSent) {
    delete next[savedFileId];
  }
  return next;
}

export function getDisplayFileName(file: Pick<PythonWorkspaceFile, 'file_name' | 'file_path'>): string {
  return file.file_name || file.file_path.split('/').pop() || file.file_path;
}

export function resolveToolbarSaveStatus(params: {
  ideMode: 'independent' | 'learning';
  activeFile: Pick<PythonWorkspaceFile, 'id' | 'file_name' | 'file_path'> | null;
  unsavedFileIds: Set<number>;
  savingFileId: number | null;
  learningExercise: Pick<WorkspaceExerciseLaunch, 'file_name'> | null;
  isLearningDirty: boolean;
  saveFeedback: SaveFeedbackState | null;
}): { kind: 'success' | 'error' | 'warning' | 'info'; text: string } | null {
  const {
    ideMode,
    activeFile,
    unsavedFileIds,
    savingFileId,
    learningExercise,
    isLearningDirty,
    saveFeedback,
  } = params;

  if (ideMode === 'learning' && learningExercise) {
    if (saveFeedback?.isLearning && saveFeedback.kind === 'error') {
      return { kind: 'error', text: saveFeedback.text };
    }
    if (isLearningDirty) {
      return { kind: 'warning', text: `Unsaved changes in ${learningExercise.file_name}` };
    }
    if (saveFeedback?.isLearning) {
      return { kind: saveFeedback.kind, text: saveFeedback.text };
    }
    return null;
  }

  if (!activeFile) {
    if (saveFeedback && !saveFeedback.isLearning && saveFeedback.fileId === undefined) {
      return { kind: saveFeedback.kind, text: saveFeedback.text };
    }
    return null;
  }

  const label = getDisplayFileName(activeFile);

  if (savingFileId === activeFile.id) {
    return { kind: 'info', text: `Saving ${label}...` };
  }

  if (saveFeedback && !saveFeedback.isLearning && saveFeedback.fileId === activeFile.id && saveFeedback.kind === 'error') {
    return { kind: 'error', text: saveFeedback.text };
  }

  if (unsavedFileIds.has(activeFile.id)) {
    return { kind: 'warning', text: `Unsaved changes in ${label}` };
  }

  if (saveFeedback && !saveFeedback.isLearning && saveFeedback.fileId === activeFile.id) {
    return { kind: saveFeedback.kind, text: saveFeedback.text };
  }

  return null;
}
