import { 
  DashboardStats, 
  HealthStatus, 
  Repository, 
  RepositoryCreateInput,
  TreeNode,
  FileContent,
  CodeSymbol,
  IndexingStatusResponse,
  ChatResponse,
  ConversationResponse,
  ChatMessageResponse,
  AnalysisFinding,
  AnalysisFindingsListResponse,
  ToolAnalysisResponse,
  CombinedAnalysisResponse,
  AnalysisSummary,
  AnalysisStatusResponse,
  GitSyncResponse,
  GitSummaryResponse,
  CommitActivityPoint,
  CommitListResponse,
  CommitDetailResponse,
  ContributorStats,
  ContributorDetailResponse,
  FrequentlyChangedFile,
  LearningPathGenerateInput,
  LearningPathResponse,
  LessonDetailResponse,
  QuizSubmitResult,
  LearningProgressSummaryResponse,
  ExerciseSubmitInput,
  ExerciseSubmitResult,
  ChallengeSubmitInput,
  ChallengeSubmitResult,
  PreferenceResponse,
  UserPreferences,
  SystemInfoResponse,
  RepositoryClassificationResponse,
  CanonicalRepositoryType,
  GoalOption,
  LearningGoalsResponse,
  RepositoryLearningPreference,
  RepositoryLearningPreferenceInput,
  PythonWorkspace,
  PythonWorkspaceFile,
  WorkspaceExecutionResult,
  WorkspaceRuntimeCapabilities,
  WorkspaceExerciseLaunch,
  WorkspaceExerciseEvaluateResult,
  WorkspaceAIAssistResponse
} from '../types';

const API_BASE = '/api/v1';

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let errorMsg = `HTTP Error ${res.status}`;
    try {
      const errJson = await res.json();
      errorMsg = errJson.detail || errJson.message || errorMsg;
    } catch {
      // ignore
    }
    throw new Error(errorMsg);
  }
  return res.json();
}

export const api = {
  async getHealth(): Promise<HealthStatus> {
    const res = await fetch(`${API_BASE}/health`);
    return handleResponse<HealthStatus>(res);
  },

  async getDashboardStats(): Promise<DashboardStats> {
    const res = await fetch(`${API_BASE}/dashboard/stats`);
    return handleResponse<DashboardStats>(res);
  },

  async getRepositories(): Promise<Repository[]> {
    const res = await fetch(`${API_BASE}/repositories`);
    return handleResponse<Repository[]>(res);
  },

  async getRepository(id: number): Promise<Repository> {
    const res = await fetch(`${API_BASE}/repositories/${id}`);
    return handleResponse<Repository>(res);
  },

  async getRepositoryStatus(id: number): Promise<Repository> {
    const res = await fetch(`${API_BASE}/repositories/${id}/status`);
    return handleResponse<Repository>(res);
  },

  async importRepository(data: RepositoryCreateInput): Promise<Repository> {
    const res = await fetch(`${API_BASE}/repositories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });
    return handleResponse<Repository>(res);
  },

  async deleteRepository(id: number): Promise<void> {
    const res = await fetch(`${API_BASE}/repositories/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok && res.status !== 204) {
      throw new Error(`Failed to delete repository (HTTP ${res.status})`);
    }
  },

  // Phase 8: Repository Purpose Classification & Management
  async getRepositoryClassification(id: number): Promise<RepositoryClassificationResponse> {
    const res = await fetch(`${API_BASE}/repositories/${id}/classification`);
    return handleResponse<RepositoryClassificationResponse>(res);
  },

  async reclassifyRepository(id: number): Promise<RepositoryClassificationResponse> {
    const res = await fetch(`${API_BASE}/repositories/${id}/classify`, {
      method: 'POST',
    });
    return handleResponse<RepositoryClassificationResponse>(res);
  },

  async updateRepositoryPurpose(id: number, customType: string): Promise<Repository> {
    const res = await fetch(`${API_BASE}/repositories/${id}/purpose`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ custom_type: customType }),
    });
    return handleResponse<Repository>(res);
  },

  async getCanonicalTypes(): Promise<Record<string, CanonicalRepositoryType>> {
    const res = await fetch(`${API_BASE}/repositories/canonical-types/list`);
    return handleResponse<Record<string, CanonicalRepositoryType>>(res);
  },

  // Phase 2: Explorer endpoints
  async getRepositoryTree(id: number): Promise<TreeNode[]> {
    const res = await fetch(`${API_BASE}/repositories/${id}/tree`);
    return handleResponse<TreeNode[]>(res);
  },

  async getFileContent(id: number, relativePath: string): Promise<FileContent> {
    const encoded = encodeURIComponent(relativePath);
    const res = await fetch(`${API_BASE}/repositories/${id}/files/content?path=${encoded}`);
    return handleResponse<FileContent>(res);
  },

  async getSymbols(
    id: number, 
    filePath?: string, 
    type?: string
  ): Promise<CodeSymbol[]> {
    const params = new URLSearchParams();
    if (filePath) params.append('file_path', filePath);
    if (type) params.append('type', type);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE}/repositories/${id}/symbols${qs}`);
    return handleResponse<CodeSymbol[]>(res);
  },

  // Phase 3: AI Assistant & RAG endpoints
  async startIndexing(repoId: number): Promise<IndexingStatusResponse> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/index`, {
      method: 'POST',
    });
    return handleResponse<IndexingStatusResponse>(res);
  },

  async getIndexingStatus(repoId: number): Promise<IndexingStatusResponse> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/index/status`);
    return handleResponse<IndexingStatusResponse>(res);
  },

  async sendChatMessage(
    repoId: number, 
    question: string, 
    conversationId?: number
  ): Promise<ChatResponse> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        question,
        conversation_id: conversationId,
      }),
    });
    return handleResponse<ChatResponse>(res);
  },

  async getConversations(repoId: number): Promise<ConversationResponse[]> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/conversations`);
    return handleResponse<ConversationResponse[]>(res);
  },

  async getConversationMessages(conversationId: number): Promise<ChatMessageResponse[]> {
    const res = await fetch(`${API_BASE}/conversations/${conversationId}/messages`);
    return handleResponse<ChatMessageResponse[]>(res);
  },

  // Phase 4: Code Quality & Security Analysis endpoints
  async runRuffAnalysis(repoId: number): Promise<ToolAnalysisResponse> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/analyze/ruff`, {
      method: 'POST',
    });
    return handleResponse<ToolAnalysisResponse>(res);
  },

  async runBanditAnalysis(repoId: number): Promise<ToolAnalysisResponse> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/analyze/bandit`, {
      method: 'POST',
    });
    return handleResponse<ToolAnalysisResponse>(res);
  },

  async runAllAnalysis(repoId: number): Promise<CombinedAnalysisResponse> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/analyze/all`, {
      method: 'POST',
    });
    return handleResponse<CombinedAnalysisResponse>(res);
  },

  async getFindings(
    repoId: number,
    params?: {
      tool?: string;
      severity?: string;
      category?: string;
      file_path?: string;
      exclude_tests?: boolean;
      skip?: number;
      limit?: number;
    }
  ): Promise<AnalysisFindingsListResponse> {
    const qs = new URLSearchParams();
    if (params?.tool) qs.append('tool', params.tool);
    if (params?.severity) qs.append('severity', params.severity);
    if (params?.category) qs.append('category', params.category);
    if (params?.file_path) qs.append('file_path', params.file_path);
    if (params?.exclude_tests) qs.append('exclude_tests', 'true');
    if (params?.skip !== undefined) qs.append('skip', params.skip.toString());
    if (params?.limit !== undefined) qs.append('limit', params.limit.toString());

    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/repositories/${repoId}/findings${queryStr}`);
    return handleResponse<AnalysisFindingsListResponse>(res);
  },

  async getAnalysisSummary(repoId: number): Promise<AnalysisSummary> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/analysis/summary`);
    return handleResponse<AnalysisSummary>(res);
  },

  async getAnalysisStatus(repoId: number, tool?: string): Promise<AnalysisStatusResponse> {
    const qs = tool ? `?tool=${encodeURIComponent(tool)}` : '';
    const res = await fetch(`${API_BASE}/repositories/${repoId}/analysis/status${qs}`);
    return handleResponse<AnalysisStatusResponse>(res);
  },

  // Phase 5: Git Insights & Repository Evolution endpoints
  async syncGitHistory(repoId: number): Promise<GitSyncResponse> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/git/sync`, {
      method: 'POST',
    });
    return handleResponse<GitSyncResponse>(res);
  },

  async getGitSummary(repoId: number): Promise<GitSummaryResponse> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/git/summary`);
    return handleResponse<GitSummaryResponse>(res);
  },

  async getCommitActivity(repoId: number, timeRange: string = 'all'): Promise<CommitActivityPoint[]> {
    const qs = timeRange ? `?range=${encodeURIComponent(timeRange)}` : '';
    const res = await fetch(`${API_BASE}/repositories/${repoId}/git/activity${qs}`);
    return handleResponse<CommitActivityPoint[]>(res);
  },

  async getCommitsHistory(
    repoId: number,
    params?: {
      author?: string;
      search?: string;
      since?: string;
      until?: string;
      skip?: number;
      limit?: number;
    }
  ): Promise<CommitListResponse> {
    const qs = new URLSearchParams();
    if (params?.author) qs.append('author', params.author);
    if (params?.search) qs.append('search', params.search);
    if (params?.since) qs.append('since', params.since);
    if (params?.until) qs.append('until', params.until);
    if (params?.skip !== undefined) qs.append('skip', params.skip.toString());
    if (params?.limit !== undefined) qs.append('limit', params.limit.toString());

    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${API_BASE}/repositories/${repoId}/git/commits${queryStr}`);
    return handleResponse<CommitListResponse>(res);
  },

  async getCommitDetails(repoId: number, commitHash: string): Promise<CommitDetailResponse> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/git/commits/${encodeURIComponent(commitHash)}`);
    return handleResponse<CommitDetailResponse>(res);
  },

  async getContributors(repoId: number): Promise<ContributorStats[]> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/git/contributors`);
    return handleResponse<ContributorStats[]>(res);
  },

  async getContributorDetails(repoId: number, authorName: string): Promise<ContributorDetailResponse> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/git/contributors/${encodeURIComponent(authorName)}`);
    return handleResponse<ContributorDetailResponse>(res);
  },

  async getFrequentlyChangedFiles(repoId: number, limit: number = 20): Promise<FrequentlyChangedFile[]> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/git/files?limit=${limit}`);
    return handleResponse<FrequentlyChangedFile[]>(res);
  },

  // Phase 6: Learning Path & Interactive Platform endpoints
  async generateLearningPath(repoId: number, input: LearningPathGenerateInput): Promise<LearningPathResponse> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/learning-path/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    return handleResponse<LearningPathResponse>(res);
  },

  async getRepositoryLearningPath(repoId: number): Promise<LearningPathResponse | null> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/learning-path`);
    if (res.status === 404) return null;
    return handleResponse<LearningPathResponse>(res);
  },

  async getLearningPathById(pathId: number): Promise<LearningPathResponse> {
    const res = await fetch(`${API_BASE}/learning-paths/${pathId}`);
    return handleResponse<LearningPathResponse>(res);
  },

  async getLessonDetail(pathId: number, lessonId: number): Promise<LessonDetailResponse> {
    const res = await fetch(`${API_BASE}/learning-paths/${pathId}/lessons/${lessonId}`);
    return handleResponse<LessonDetailResponse>(res);
  },

  async completeLesson(pathId: number, lessonId: number): Promise<LessonDetailResponse> {
    const res = await fetch(`${API_BASE}/learning-paths/${pathId}/lessons/${lessonId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    return handleResponse<LessonDetailResponse>(res);
  },

  async submitLessonQuiz(pathId: number, lessonId: number, answers: Record<string, number>): Promise<QuizSubmitResult> {
    const res = await fetch(`${API_BASE}/learning-paths/${pathId}/lessons/${lessonId}/quiz/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers }),
    });
    return handleResponse<QuizSubmitResult>(res);
  },

  async getLearningProgress(pathId: number): Promise<LearningProgressSummaryResponse> {
    const res = await fetch(`${API_BASE}/learning-paths/${pathId}/progress`);
    return handleResponse<LearningProgressSummaryResponse>(res);
  },

  // Continuous Level Progression & Assessment Methods
  async submitModuleAssessment(
    pathId: number,
    moduleId: number,
    answers: Record<string, number>
  ): Promise<import('../types').AssessmentSubmitResult> {
    const res = await fetch(`${API_BASE}/learning-paths/${pathId}/modules/${moduleId}/assessment/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers }),
    });
    return handleResponse<import('../types').AssessmentSubmitResult>(res);
  },

  async submitLevelAssessment(
    pathId: number,
    levelId: number,
    answers: Record<string, number>
  ): Promise<import('../types').AssessmentSubmitResult> {
    const res = await fetch(`${API_BASE}/learning-paths/${pathId}/levels/${levelId}/assessment/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers }),
    });
    return handleResponse<import('../types').AssessmentSubmitResult>(res);
  },

  async expandLearningJourney(pathId: number): Promise<import('../types').ExpandJourneyResponse> {
    const res = await fetch(`${API_BASE}/learning-paths/${pathId}/expand`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    return handleResponse<import('../types').ExpandJourneyResponse>(res);
  },

  // Phase 7: Interactive Exercises, Challenges & Settings Methods
  async submitLessonExercise(
    pathId: number,
    lessonId: number,
    payload: ExerciseSubmitInput
  ): Promise<ExerciseSubmitResult> {
    const res = await fetch(`${API_BASE}/learning-paths/${pathId}/lessons/${lessonId}/exercise/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleResponse<ExerciseSubmitResult>(res);
  },

  async submitLessonChallenge(
    pathId: number,
    lessonId: number,
    payload: ChallengeSubmitInput
  ): Promise<ChallengeSubmitResult> {
    const res = await fetch(`${API_BASE}/learning-paths/${pathId}/lessons/${lessonId}/challenge/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleResponse<ChallengeSubmitResult>(res);
  },

  async getSettingsPreferences(): Promise<PreferenceResponse> {
    const res = await fetch(`${API_BASE}/settings/preferences`);
    return handleResponse<PreferenceResponse>(res);
  },

  async updateSettingsPreferences(preferences: Partial<UserPreferences>): Promise<PreferenceResponse> {
    const res = await fetch(`${API_BASE}/settings/preferences`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferences }),
    });
    return handleResponse<PreferenceResponse>(res);
  },

  async getSystemInfo(): Promise<SystemInfoResponse> {
    const res = await fetch(`${API_BASE}/settings/system-info`);
    return handleResponse<SystemInfoResponse>(res);
  },

  async getLearningGoals(purpose?: string): Promise<LearningGoalsResponse> {
    const query = purpose ? `?purpose=${encodeURIComponent(purpose)}` : '';
    const res = await fetch(`${API_BASE}/settings/learning-goals${query}`);
    return handleResponse<LearningGoalsResponse>(res);
  },

  async getRepositoryLearningPreferences(repoId: number): Promise<RepositoryLearningPreference> {
    const res = await fetch(`${API_BASE}/settings/repository-preferences/${repoId}`);
    return handleResponse<RepositoryLearningPreference>(res);
  },

  async updateRepositoryLearningPreferences(
    repoId: number,
    data: RepositoryLearningPreferenceInput
  ): Promise<RepositoryLearningPreference> {
    const res = await fetch(`${API_BASE}/settings/repository-preferences/${repoId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<RepositoryLearningPreference>(res);
  },

  // =========================================================================
  // Python Development Environment (/workspace/python)
  // =========================================================================
  async getWorkspaceCapabilities(): Promise<WorkspaceRuntimeCapabilities> {
    const res = await fetch(`${API_BASE}/workspace/capabilities`);
    return handleResponse<WorkspaceRuntimeCapabilities>(res);
  },

  async listWorkspaces(): Promise<PythonWorkspace[]> {
    const res = await fetch(`${API_BASE}/workspace/workspaces`);
    return handleResponse<PythonWorkspace[]>(res);
  },

  async createWorkspace(name: string, description?: string): Promise<PythonWorkspace> {
    const res = await fetch(`${API_BASE}/workspace/workspaces`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description }),
    });
    return handleResponse<PythonWorkspace>(res);
  },

  async listWorkspaceFiles(workspaceId?: number): Promise<PythonWorkspaceFile[]> {
    const q = workspaceId ? `?workspace_id=${workspaceId}` : '';
    const res = await fetch(`${API_BASE}/workspace/files${q}`);
    return handleResponse<PythonWorkspaceFile[]>(res);
  },

  async createWorkspaceFile(payload: {
    workspace_id?: number;
    file_path: string;
    content: string;
    is_entry_point?: boolean;
  }): Promise<PythonWorkspaceFile> {
    const res = await fetch(`${API_BASE}/workspace/files`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleResponse<PythonWorkspaceFile>(res);
  },

  async updateWorkspaceFile(
    fileId: number,
    payload: {
      file_path?: string;
      content?: string;
      is_entry_point?: boolean;
    }
  ): Promise<PythonWorkspaceFile> {
    const res = await fetch(`${API_BASE}/workspace/files/${fileId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleResponse<PythonWorkspaceFile>(res);
  },

  async deleteWorkspaceFile(fileId: number): Promise<{ deleted: boolean; file_id: number; file_path: string }> {
    const res = await fetch(`${API_BASE}/workspace/files/${fileId}`, {
      method: 'DELETE',
    });
    return handleResponse(res);
  },

  async executeWorkspace(payload: {
    workspace_id?: number;
    entry_file: string;
    files?: Array<{ file_path: string; content: string }>;
    stdin?: string;
    mode?: 'independent' | 'learning';
  }): Promise<WorkspaceExecutionResult> {
    const res = await fetch(`${API_BASE}/workspace/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleResponse<WorkspaceExecutionResult>(res);
  },

  async getExecutionStatus(executionId: string, workspaceId?: number): Promise<WorkspaceExecutionResult> {
    const q = workspaceId ? `?workspace_id=${workspaceId}` : '';
    const res = await fetch(`${API_BASE}/workspace/executions/${encodeURIComponent(executionId)}${q}`);
    return handleResponse<WorkspaceExecutionResult>(res);
  },

  async sendExecutionInput(
    executionId: string,
    inputData: string,
    workspaceId?: number
  ): Promise<WorkspaceExecutionResult> {
    const q = workspaceId ? `?workspace_id=${workspaceId}` : '';
    const res = await fetch(`${API_BASE}/workspace/executions/${encodeURIComponent(executionId)}/input${q}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input_data: inputData }),
    });
    return handleResponse<WorkspaceExecutionResult>(res);
  },

  async stopWorkspaceExecution(executionId: string, workspaceId?: number): Promise<WorkspaceExecutionResult> {
    const res = await fetch(`${API_BASE}/workspace/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ execution_id: executionId, workspace_id: workspaceId }),
    });
    return handleResponse<WorkspaceExecutionResult>(res);
  },

  async launchWorkspaceExercise(
    pathId: number,
    lessonId: number,
    exerciseType: 'exercise' | 'mini_challenge' = 'exercise'
  ): Promise<WorkspaceExerciseLaunch> {
    const res = await fetch(
      `${API_BASE}/workspace/learning/launch?path_id=${pathId}&lesson_id=${lessonId}&exercise_type=${encodeURIComponent(exerciseType)}`
    );
    return handleResponse<WorkspaceExerciseLaunch>(res);
  },

  async saveWorkspaceLearningDraft(payload: {
    learning_path_id: number;
    lesson_id: number;
    exercise_type: string;
    file_name: string;
    code: string;
  }): Promise<{ saved: boolean }> {
    const res = await fetch(`${API_BASE}/workspace/learning/draft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleResponse<{ saved: boolean }>(res);
  },

  async evaluateWorkspaceExercise(payload: {
    learning_path_id: number;
    lesson_id: number;
    exercise_type: string;
    code: string;
    prediction?: string;
  }): Promise<WorkspaceExerciseEvaluateResult> {
    const res = await fetch(`${API_BASE}/workspace/evaluate-exercise`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleResponse<WorkspaceExerciseEvaluateResult>(res);
  },

  async workspaceAiAssist(payload: {
    action: string;
    question: string;
    mode: 'independent' | 'learning';
    active_file?: string;
    code?: string;
    stdout?: string;
    stderr?: string;
    exercise_title?: string;
    exercise_instructions?: string;
    test_feedback?: string;
    conversation_history?: Array<{ role: string; content: string }>;
  }): Promise<WorkspaceAIAssistResponse> {
    const res = await fetch(`${API_BASE}/workspace/ai-assist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleResponse<WorkspaceAIAssistResponse>(res);
  },
};
