export interface Repository {
  id: number;
  name: string;
  owner: string;
  url: string;
  description?: string;
  primary_language: string;
  default_branch: string;
  clone_path?: string;
  status: 'pending' | 'cloning' | 'processing' | 'completed' | 'ready' | 'failed';
  status_message?: string;
  repository_type?: string;
  type_confidence?: number;
  type_explanation?: string;
  custom_type?: string;
  effective_type?: string;
  type_display_name?: string;
  file_count: number;
  total_lines: number;
  created_at: string;
  updated_at: string;
}

export interface CanonicalRepositoryType {
  id: string;
  display_name: string;
  description: string;
  icon?: string;
}

export interface RepositoryClassificationResponse {
  repository_id: number;
  repository_name: string;
  detected_type: string;
  type_display_name: string;
  confidence: number;
  explanation: string;
  custom_type?: string | null;
  effective_type: string;
  signals: string[];
}

export interface ActivityItem {
  id: string;
  type: string;
  repo_id: number;
  repo_name: string;
  message: string;
  timestamp: string;
  status: string;
}

export interface DashboardStats {
  total_repositories: number;
  processed_repositories: number;
  processing_repositories: number;
  failed_repositories: number;
  total_files: number;
  total_lines: number;
  recent_repositories: Repository[];
  recent_activity: ActivityItem[];
  // Phase 4: Real static analysis metrics
  total_quality_findings?: number;
  total_security_findings?: number;
  high_security_findings?: number;
  last_analysis_time?: string | null;
  // Phase 5: Real Git Insights metrics
  total_commits?: number;
  total_contributors?: number;
  last_git_sync?: string | null;
}

export interface HealthStatus {
  status: string;
  app_name: string;
  version: string;
  environment: string;
  database: {
    type: string;
    host: string;
    port: number;
    database: string;
    status: 'connected' | 'disconnected';
    error?: string | null;
  };
  timestamp: string;
}

export interface RepositoryCreateInput {
  url: string;
  description?: string;
}

export interface TreeNode {
  name: string;
  path: string;
  type: 'directory' | 'file';
  file_id?: number;
  file_type?: string;
  file_size?: number;
  line_count?: number;
  children?: TreeNode[];
}

export interface CodeSymbol {
  id: number;
  repository_id: number;
  file_id: number;
  name: string;
  symbol_type: 'class' | 'function' | 'method' | 'import';
  start_line: number;
  end_line: number;
  signature?: string;
  docstring?: string;
  parameters?: any;
}

export interface FileContent {
  repository_id: number;
  file_id?: number;
  file_path: string;
  file_name: string;
  file_type: string;
  file_size: number;
  line_count: number;
  content: string;
}

// Phase 3: AI Assistant & RAG Types
export interface IndexingStatusResponse {
  repository_id: number;
  status: 'not_indexed' | 'indexing' | 'indexed' | 'failed';
  message: string;
  chunk_count: number;
  error?: string | null;
  updated_at: string;
}

export interface SourceCitation {
  file_path: string;
  start_line: number;
  end_line: number;
  chunk_type: string;
  symbol_name?: string;
  snippet: string;
}

export interface ChatRequest {
  question: string;
  conversation_id?: number;
}

export interface ChatResponse {
  answer: string;
  conversation_id: number;
  message_id: number;
  citations: SourceCitation[];
}

export interface ConversationResponse {
  id: number;
  repository_id: number;
  title: string;
  created_at: string;
}

export interface ChatMessageResponse {
  id: number;
  conversation_id: number;
  sender: 'user' | 'assistant';
  content: string;
  sources?: SourceCitation[] | null;
  created_at: string;
}

// Phase 4: Code Quality & Security Analysis Types
export interface AnalysisFinding {
  id: number;
  repository_id: number;
  tool: 'ruff' | 'bandit';
  finding_type: 'quality' | 'security';
  rule_code: string;
  rule_name?: string | null;
  category?: string | null;
  file_path: string;
  line_number?: number | null;
  end_line_number?: number | null;
  column_number?: number | null;
  severity: string;
  confidence?: string | null;
  message: string;
  code_snippet?: string | null;
  created_at: string;
}

export interface AnalysisFindingsListResponse {
  repository_id: number;
  total: number;
  skip: number;
  limit: number;
  findings: AnalysisFinding[];
}

export interface ToolAnalysisResponse {
  success: boolean;
  tool: string;
  repository_id: number;
  status: string;
  message: string;
  findings_count: number;
  execution_time: number;
  error?: string | null;
}

export interface CombinedAnalysisResponse {
  repository_id: number;
  overall_status: string;
  message: string;
  ruff: ToolAnalysisResponse;
  bandit: ToolAnalysisResponse;
  total_findings: number;
}

export interface AnalysisSummary {
  repository_id: number;
  repository_name: string;
  total_findings: number;
  quality_findings: number;
  security_findings: number;
  high_security_findings: number;
  severity_breakdown: Record<string, number>;
  confidence_breakdown: Record<string, number>;
  category_breakdown?: Record<string, number>;
  last_analyzed_at?: string | null;
}

export interface AnalysisStatusResponse {
  repository_id: number;
  tool: string;
  status: string;
  message: string;
  finding_count: number;
  error?: string | null;
  updated_at: string;
}

// Phase 5: Git Insights & Repository Evolution Types
export interface GitSyncResponse {
  success: boolean;
  repository_id: number;
  message: string;
  new_commits: number;
  total_commits: number;
  last_git_sync?: string | null;
}

export interface GitSummaryResponse {
  repository_id: number;
  repository_name: string;
  default_branch: string;
  total_commits: number;
  total_contributors: number;
  active_contributors_30d: number;
  total_files_changed: number;
  total_insertions: number;
  total_deletions: number;
  total_lines_changed: number;
  first_commit_date?: string | null;
  latest_commit_date?: string | null;
  last_git_sync?: string | null;
}

export interface CommitActivityPoint {
  date: string;
  commits: number;
  insertions: number;
  deletions: number;
}

export interface CommitListItem {
  id: number;
  commit_hash: string;
  short_hash?: string | null;
  author_name: string;
  author_email?: string | null;
  commit_date: string;
  message: string;
  changed_files_count: number;
  insertions: number;
  deletions: number;
  total_lines_changed: number;
}

export interface CommitListResponse {
  repository_id: number;
  total: number;
  skip: number;
  limit: number;
  commits: CommitListItem[];
}

export interface CommitFileItem {
  file_path: string;
  change_type: 'added' | 'modified' | 'deleted' | 'renamed' | string;
  old_path?: string | null;
  insertions: number;
  deletions: number;
}

export interface CommitDetailResponse {
  repository_id: number;
  commit_hash: string;
  short_hash?: string | null;
  author_name: string;
  author_email?: string | null;
  commit_date: string;
  message: string;
  parent_hash?: string | null;
  changed_files_count: number;
  insertions: number;
  deletions: number;
  total_lines_changed: number;
  counts_by_type: Record<string, number>;
  files: CommitFileItem[];
  diff_preview?: string | null;
}

export interface ContributorStats {
  author_name: string;
  author_email: string;
  commit_count: number;
  lines_added: number;
  lines_deleted: number;
  first_contribution?: string | null;
  last_contribution?: string | null;
}

export interface ContributorRecentCommit {
  commit_hash: string;
  short_hash?: string | null;
  message: string;
  commit_date: string;
  changed_files_count: number;
  insertions: number;
  deletions: number;
}

export interface ContributorDetailResponse {
  repository_id: number;
  author_name: string;
  author_email: string;
  commit_count: number;
  lines_added: number;
  lines_deleted: number;
  first_contribution?: string | null;
  last_contribution?: string | null;
  recent_commits: ContributorRecentCommit[];
}

export interface FrequentlyChangedFile {
  file_path: string;
  commit_count: number;
  insertions: number;
  deletions: number;
  last_modified?: string | null;
  exists_in_repo: boolean;
}

// Phase 6: Learning Path & Interactive Learning Platform Types
export interface LearningPathGenerateInput {
  experience_level?: 'beginner' | 'intermediate' | 'advanced' | string;
  learning_goal?: 'complete' | 'architecture' | 'backend' | 'frontend' | 'ai_ml' | string;
  daily_time_minutes?: number;
  repository_type?: string;
  regenerate?: boolean;
}

export interface QuizQuestion {
  id: number;
  question: string;
  options: string[];
  explanation?: string | null;
  user_answer?: number | null;
}

export interface QuizResponse {
  id: number;
  lesson_id: number;
  total_questions: number;
  score?: number | null;
  passed: boolean;
  attempt_count: number;
  questions: QuizQuestion[];
}

export interface QuestionExplanation {
  question_id: number;
  question: string;
  options: string[];
  user_answer?: number | null;
  correct_index: number;
  is_correct: boolean;
  explanation: string;
}

export interface QuizSubmitResult {
  quiz_id: number;
  lesson_id: number;
  score: number;
  passed: boolean;
  total_questions: number;
  correct_count: number;
  attempt_count: number;
  questions_with_explanations: QuestionExplanation[];
  progress_percent: number;
  is_lesson_completed: boolean;
}

export interface SourceReferenceItem {
  file_path: string;
  start_line: number;
  end_line: number;
  symbol_name?: string | null;
  description?: string | null;
}

export interface CodeExampleItem {
  language: string;
  filename?: string | null;
  code: string;
  description?: string | null;
}

export interface AssessmentQuestionItem {
  id: number;
  question: string;
  options: string[];
  explanation?: string | null;
  user_answer?: number | null;
}

export interface AssessmentInfo {
  title: string;
  description?: string | null;
  passing_score: number;
  total_questions: number;
  score?: number | null;
  passed: boolean;
  attempt_count: number;
  questions: AssessmentQuestionItem[];
}

export interface AssessmentSubmitResult {
  target_type: 'module' | 'level' | string;
  target_id: number;
  score: number;
  passing_score: number;
  passed: boolean;
  total_questions: number;
  correct_count: number;
  attempt_count: number;
  questions_with_explanations: Array<{
    question_id: number;
    question: string;
    options: string[];
    user_answer?: number | null;
    correct_index: number;
    is_correct: boolean;
    explanation: string;
  }>;
  level_completed: boolean;
  unlocked_next_level: boolean;
  unlocked_level_number?: number | null;
  unlocked_level_title?: string | null;
  completion_message?: string | null;
  missing_requirements: string[];
  progress_percent: number;
}

export interface LessonListItem {
  id: number;
  module_id: number;
  order_index: number;
  title: string;
  estimated_minutes: number;
  is_completed: boolean;
  completed_at?: string | null;
  has_quiz: boolean;
  quiz_passed: boolean;
  has_exercise?: boolean;
  is_exercise_completed?: boolean;
}

export interface LessonDetailResponse {
  id: number;
  module_id: number;
  module_title: string;
  level_id?: number | null;
  level_number?: number | null;
  level_title?: string | null;
  is_level_locked?: boolean;
  learning_path_id: number;
  order_index: number;
  title: string;
  learning_objectives: string[];
  estimated_minutes: number;
  explanation: string;
  code_examples: CodeExampleItem[];
  source_references: SourceReferenceItem[];
  key_takeaways: string[];
  practical_activity?: string | null;
  exercise?: CodingExerciseItem | null;
  is_exercise_completed: boolean;
  mini_challenge?: MiniChallengeItem | null;
  is_challenge_completed: boolean;
  is_completed: boolean;
  completed_at?: string | null;
  quiz?: QuizResponse | null;
  prev_lesson_id?: number | null;
  next_lesson_id?: number | null;
}

export interface ModuleResponse {
  id: number;
  level_id?: number | null;
  level_number?: number | null;
  order_index: number;
  title: string;
  description?: string | null;
  estimated_minutes: number;
  total_lessons: number;
  completed_lessons: number;
  is_completed?: boolean;
  assessment?: AssessmentInfo | null;
  assessment_passed?: boolean;
  assessment_score?: number | null;
  lessons: LessonListItem[];
}

export interface LevelResponse {
  id: number;
  learning_path_id: number;
  level_number: number;
  level_title: string;
  difficulty: string;
  description?: string | null;
  prerequisites: string[];
  learning_objectives: string[];
  completion_status: 'not_started' | 'in_progress' | 'completed' | string;
  unlock_status: 'available' | 'in_progress' | 'completed' | 'locked' | string;
  is_unlocked: boolean;
  is_completed: boolean;
  total_modules: number;
  completed_modules: number;
  total_lessons: number;
  completed_lessons: number;
  progress_percent: number;
  missing_requirements: string[];
  assessment?: AssessmentInfo | null;
  assessment_passed: boolean;
  assessment_score?: number | null;
  modules: ModuleResponse[];
  generated_at?: string | null;
  unlocked_at?: string | null;
  completed_at?: string | null;
}

export interface NextLevelPreview {
  level_number: number;
  level_title: string;
  difficulty: string;
  description: string;
  topics: string[];
}

export interface LearningPathResponse {
  id: number;
  repository_id: number;
  repository_name: string;
  title: string;
  description?: string | null;
  experience_level: string;
  learning_goal: string;
  repository_type?: string;
  repository_type_display?: string;
  daily_time_minutes: number;
  estimated_total_minutes: number;
  total_levels?: number;
  completed_levels?: number;
  current_level_number?: number;
  curriculum_version?: string;
  can_expand_next_level?: boolean;
  next_level_preview?: NextLevelPreview | null;
  learning_streak_days?: number;
  total_modules: number;
  total_lessons: number;
  completed_lessons: number;
  completed_exercises?: number;
  total_exercises?: number;
  completed_challenges?: number;
  total_challenges?: number;
  quiz_score_avg?: number;
  progress_percent: number;
  last_accessed_lesson_id?: number | null;
  next_lesson_id?: number | null;
  levels?: LevelResponse[];
  modules: ModuleResponse[];
  created_at: string;
  updated_at: string;
}

export interface ExpandJourneyResponse {
  expanded: boolean;
  message: string;
  new_level?: LevelResponse | null;
  learning_path: LearningPathResponse;
}

export interface LearningProgressSummaryResponse {
  learning_path_id: number;
  repository_id: number;
  total_levels?: number;
  completed_levels?: number;
  current_level_number?: number;
  total_lessons: number;
  completed_lessons: number;
  completed_exercises: number;
  total_exercises: number;
  completed_challenges: number;
  total_challenges: number;
  quiz_score_avg: number;
  progress_percent: number;
  last_accessed_lesson_id?: number | null;
  next_lesson_id?: number | null;
  completed_modules: number;
  total_modules: number;
  estimated_remaining_minutes: number;
  learning_streak_days?: number;
}

// Phase 7: Interactive Exercises, Challenges & Settings Types
export interface CodingTestCase {
  name?: string;
  expected_token?: string;
  description?: string;
}

export interface CodingExerciseItem {
  type: 'code_completion' | 'bug_fixing' | 'output_prediction' | string;
  title: string;
  instructions: string;
  starter_code?: string | null;
  expected_behavior?: string | null;
  hints: string[];
  test_cases: CodingTestCase[];
  evaluation_mode?: string;
  expected_output?: string | null;
  solution?: string | null;
  explanation?: string | null;
}

export interface ExerciseSubmitInput {
  code: string;
  prediction?: string | null;
}

export interface ExerciseAssertionDetail {
  assertion: string;
  passed: boolean;
}

export interface ExerciseSubmitResult {
  lesson_id: number;
  passed: boolean;
  score: number;
  feedback: string;
  details: ExerciseAssertionDetail[];
  is_lesson_completed: boolean;
  completed_exercises: number;
  total_exercises: number;
  progress_percent: number;
}

export interface MiniChallengeItem {
  title: string;
  scenario: string;
  instructions: string;
  starter_code?: string | null;
  hints: string[];
  evaluation_criteria: string[];
}

export interface ChallengeSubmitInput {
  solution: string;
}

export interface ChallengeCriteriaDetail {
  criteria: string;
  passed: boolean;
}

export interface ChallengeSubmitResult {
  lesson_id: number;
  passed: boolean;
  feedback: string;
  details: ChallengeCriteriaDetail[];
  is_challenge_completed: boolean;
  completed_challenges: number;
  total_challenges: number;
  progress_percent: number;
}

export interface GoalOption {
  key: string;
  label: string;
  description: string;
}

export interface LearningGoalsResponse {
  purpose?: string;
  goals?: GoalOption[];
  purpose_goals?: Record<string, GoalOption[]>;
}

export interface RepositoryLearningPreference {
  repository_id: number;
  repository_name: string;
  repository_type: string;
  type_display_name: string;
  is_custom_override: boolean;
  available_goals: GoalOption[];
  learning_goal: string;
  experience_level: string;
  daily_time_minutes: number;
}

export interface RepositoryLearningPreferenceInput {
  learning_goal?: string;
  experience_level?: string;
  daily_time_minutes?: number;
}

export interface UserPreferences {
  appearance: {
    theme: 'light' | 'dark' | string;
    code_font_size?: string;
  };
  learning: {
    default_level: 'beginner' | 'intermediate' | 'advanced' | string;
    default_goal: string;
    daily_time_minutes: number;
    purpose_goals?: Record<string, string>;
    repo_preferences?: Record<string, {
      learning_goal?: string;
      experience_level?: string;
      daily_time_minutes?: number;
    }>;
  };
  ai_assistant: {
    model: string;
    provider: string;
    status: string;
    temperature: number;
  };
  repository: {
    storage_path: string;
    retention_policy: string;
    safety_policy: string;
  };
}

export interface PreferenceResponse {
  preferences: UserPreferences;
}

export interface SystemInfoResponse {
  app_name: string;
  tagline: string;
  version: string;
  database: {
    status: string;
    engine: string;
    host: string;
    database_name: string;
    total_repositories: number;
  };
  ai_assistant: {
    configured_model: string;
    provider: string;
    api_key_configured: boolean;
    status: string;
    safe_redaction: string;
  };
  security: {
    execution_environment: string;
    secret_redaction: string;
    sandbox_safety: string;
  };
}

// =========================================================================
// Python Development Environment (/workspace/python)
// =========================================================================

export interface PythonWorkspace {
  id: number;
  name: string;
  description?: string | null;
  is_default: boolean;
  file_count: number;
  created_at: string;
  updated_at: string;
}

export interface PythonWorkspaceFile {
  id: number;
  workspace_id: number;
  file_name: string;
  file_path: string;
  content: string;
  is_entry_point: boolean;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceDiagnostic {
  file: string;
  line: number;
  column: number;
  severity: 'error' | 'warning' | string;
  message: string;
  code?: string | null;
}

export interface WorkspaceExecutionResult {
  execution_id: string;
  workspace_id: number;
  entry_file: string;
  mode: 'independent' | 'learning' | string;
  runtime_used: string;
  status: 'queued' | 'running' | 'waiting_for_input' | 'completed' | 'failed' | 'timeout' | 'stopped' | string;
  stdout: string;
  stderr: string;
  exit_code?: number | null;
  execution_duration: number;
  timed_out: boolean;
  waiting_for_input: boolean;
  error_summary?: string | null;
  diagnostics: WorkspaceDiagnostic[];
}

export interface WorkspaceRuntimeCapabilities {
  runtime_name: string;
  python_version: string;
  container_isolated: boolean;
  docker_available: boolean;
  os_job_isolated: boolean;
  network_isolated: boolean;
  filesystem_isolated: boolean;
  max_memory_mb: number;
  timeout_seconds: number;
  active_sessions: number;
  max_sessions: number;
  security_notes: string[];
}

export interface WorkspaceExerciseLaunch {
  learning_path_id: number;
  lesson_id: number;
  repository_id: number;
  repository_name: string;
  level_number?: number | null;
  level_title?: string | null;
  module_title: string;
  lesson_title: string;
  exercise_type: 'exercise' | 'mini_challenge' | string;
  activity_kind: 'code_completion' | 'bug_fixing' | 'output_prediction' | 'mini_challenge' | string;
  title: string;
  instructions: string;
  scenario?: string | null;
  expected_behavior?: string | null;
  hints: string[];
  visible_test_cases: Array<{
    input?: string;
    expected?: string;
    expected_stdout?: string;
    description?: string;
  }>;
  starter_code: string;
  saved_code: string;
  file_name: string;
  is_completed: boolean;
  has_solution: boolean;
}

export interface WorkspaceExerciseEvaluateResult {
  lesson_id: number;
  exercise_type: string;
  passed: boolean;
  score: number;
  feedback: string;
  passed_tests: number;
  total_tests: number;
  visible_results: Array<{
    passed: boolean;
    description?: string;
    actual?: string;
    expected?: string;
  }>;
  hidden_summary: {
    passed: number;
    total: number;
  };
  is_lesson_completed: boolean;
  progress_percent: number;
  stdout: string;
  stderr: string;
  execution_duration: number;
}

export type WorkspaceAIAction =
  | 'explain_code'
  | 'explain_error'
  | 'give_hint'
  | 'explain_test_failure'
  | 'suggest_improvement'
  | 'explain_output'
  | 'custom';

export interface WorkspaceAIAssistResponse {
  answer: string;
  mode: string;
  action: string;
}

export interface WorkspaceChatContext {
  mode: 'independent' | 'learning';
  activeFile?: string;
  code?: string;
  stdout?: string;
  stderr?: string;
  exerciseTitle?: string;
  exerciseInstructions?: string;
  testFeedback?: string;
}

