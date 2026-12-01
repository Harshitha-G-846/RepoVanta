from pydantic import BaseModel, Field
from typing import List, Dict, Optional, Any
from datetime import datetime

class LearningPathGenerateInput(BaseModel):
    experience_level: str = Field(default="beginner", description="beginner, intermediate, advanced")
    learning_goal: str = Field(default="complete", description="complete, architecture, backend, frontend, ai_ml, dsa_fundamentals, algorithms, data_structures")
    daily_time_minutes: int = Field(default=30, description="Available study time per day in minutes")
    repository_type: Optional[str] = Field(default=None, description="Optional override/confirmation of repository type (e.g. dsa_collection, software_project)")
    regenerate: bool = Field(default=False, description="Whether to replace any existing learning path")

class QuizSubmitInput(BaseModel):
    answers: Dict[str, int] = Field(..., description="Mapping of question index/id to selected option index (0-3)")

class LessonCompleteInput(BaseModel):
    notes: Optional[str] = None

# Phase 7: Interactive Coding Exercise and Mini-Challenge Schemas
class CodingExerciseItem(BaseModel):
    type: str = "code_completion"  # code_completion, bug_fixing, output_prediction
    title: str
    instructions: str
    starter_code: Optional[str] = None
    expected_behavior: Optional[str] = None
    hints: List[str] = []
    test_cases: List[Dict[str, Any]] = []
    evaluation_mode: str = "structured"
    solution: Optional[str] = None
    explanation: Optional[str] = None

class ExerciseSubmitInput(BaseModel):
    code: str
    prediction: Optional[str] = None

class ExerciseSubmitResult(BaseModel):
    lesson_id: int
    passed: bool
    score: float
    feedback: str
    details: List[Dict[str, Any]] = []
    is_lesson_completed: bool
    completed_exercises: int
    total_exercises: int
    progress_percent: float

class MiniChallengeItem(BaseModel):
    title: str
    scenario: str
    instructions: str
    starter_code: Optional[str] = None
    hints: List[str] = []
    evaluation_criteria: List[str] = []

class ChallengeSubmitInput(BaseModel):
    solution: str

class ChallengeSubmitResult(BaseModel):
    lesson_id: int
    passed: bool
    feedback: str
    details: List[Dict[str, Any]] = []
    is_challenge_completed: bool
    completed_challenges: int
    total_challenges: int
    progress_percent: float

class PreferenceInput(BaseModel):
    preferences: Dict[str, Any]

class PreferenceResponse(BaseModel):
    preferences: Dict[str, Any]

class RepositoryLearningPreferenceInput(BaseModel):
    learning_goal: Optional[str] = None
    experience_level: Optional[str] = None
    daily_time_minutes: Optional[int] = None

class RepositoryLearningPreferenceResponse(BaseModel):
    repository_id: int
    repository_name: str
    repository_type: str
    type_display_name: str
    is_custom_override: bool
    available_goals: List[Dict[str, str]]
    learning_goal: str
    experience_level: str
    daily_time_minutes: int

class QuizQuestionResponse(BaseModel):
    id: int
    question: str
    options: List[str]
    explanation: Optional[str] = None
    user_answer: Optional[int] = None

class QuizResponse(BaseModel):
    id: int
    lesson_id: int
    total_questions: int
    score: Optional[float] = None
    passed: bool = False
    attempt_count: int = 0
    questions: List[QuizQuestionResponse]

class QuizSubmitResult(BaseModel):
    quiz_id: int
    lesson_id: int
    score: float
    passed: bool
    total_questions: int
    correct_count: int
    attempt_count: int
    questions_with_explanations: List[Dict[str, Any]]
    progress_percent: float
    is_lesson_completed: bool

class SourceReferenceItem(BaseModel):
    file_path: str
    start_line: int
    end_line: int
    symbol_name: Optional[str] = None
    description: Optional[str] = None

class CodeExampleItem(BaseModel):
    language: str = "python"
    filename: Optional[str] = None
    code: str
    description: Optional[str] = None

class AssessmentQuestionItem(BaseModel):
    id: int
    question: str
    options: List[str]
    explanation: Optional[str] = None
    user_answer: Optional[int] = None


class AssessmentInfo(BaseModel):
    title: str
    description: Optional[str] = None
    passing_score: float = 60.0
    total_questions: int = 0
    score: Optional[float] = None
    passed: bool = False
    attempt_count: int = 0
    questions: List[AssessmentQuestionItem] = []


class AssessmentSubmitInput(BaseModel):
    answers: Dict[str, int] = Field(..., description="Mapping of question index/id to selected option index (0-3)")


class AssessmentSubmitResult(BaseModel):
    target_type: str  # "module" or "level"
    target_id: int
    score: float
    passing_score: float = 60.0
    passed: bool
    total_questions: int
    correct_count: int
    attempt_count: int
    questions_with_explanations: List[Dict[str, Any]]
    level_completed: bool = False
    unlocked_next_level: bool = False
    unlocked_level_number: Optional[int] = None
    unlocked_level_title: Optional[str] = None
    completion_message: Optional[str] = None
    missing_requirements: List[str] = []
    progress_percent: float = 0.0


class LessonListItem(BaseModel):
    id: int
    module_id: int
    order_index: int
    title: str
    estimated_minutes: int
    is_completed: bool
    completed_at: Optional[datetime] = None
    has_quiz: bool = True
    quiz_passed: bool = False
    has_exercise: bool = False
    is_exercise_completed: bool = False


class LessonDetailResponse(BaseModel):
    id: int
    module_id: int
    module_title: str
    level_id: Optional[int] = None
    level_number: Optional[int] = None
    level_title: Optional[str] = None
    is_level_locked: bool = False
    learning_path_id: int
    order_index: int
    title: str
    learning_objectives: List[str]
    estimated_minutes: int
    explanation: str
    code_examples: List[CodeExampleItem]
    source_references: List[SourceReferenceItem]
    key_takeaways: List[str]
    practical_activity: Optional[str] = None
    exercise: Optional[CodingExerciseItem] = None
    is_exercise_completed: bool = False
    mini_challenge: Optional[MiniChallengeItem] = None
    is_challenge_completed: bool = False
    is_completed: bool
    completed_at: Optional[datetime] = None
    quiz: Optional[QuizResponse] = None
    prev_lesson_id: Optional[int] = None
    next_lesson_id: Optional[int] = None


class ModuleResponse(BaseModel):
    id: int
    level_id: Optional[int] = None
    level_number: Optional[int] = None
    order_index: int
    title: str
    description: Optional[str] = None
    estimated_minutes: int
    total_lessons: int
    completed_lessons: int
    is_completed: bool = False
    assessment: Optional[AssessmentInfo] = None
    assessment_passed: bool = False
    assessment_score: Optional[float] = None
    lessons: List[LessonListItem]


class LevelResponse(BaseModel):
    id: int
    learning_path_id: int
    level_number: int
    level_title: str
    difficulty: str
    description: Optional[str] = None
    prerequisites: List[str] = []
    learning_objectives: List[str] = []
    completion_status: str = "not_started"
    unlock_status: str = "locked"
    is_unlocked: bool = False
    is_completed: bool = False
    total_modules: int = 0
    completed_modules: int = 0
    total_lessons: int = 0
    completed_lessons: int = 0
    progress_percent: float = 0.0
    missing_requirements: List[str] = []
    assessment: Optional[AssessmentInfo] = None
    assessment_passed: bool = False
    assessment_score: Optional[float] = None
    modules: List[ModuleResponse] = []
    generated_at: Optional[datetime] = None
    unlocked_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None


class LearningPathResponse(BaseModel):
    id: int
    repository_id: int
    repository_name: str
    title: str
    description: Optional[str] = None
    experience_level: str
    learning_goal: str
    repository_type: str = "software_project"
    repository_type_display: Optional[str] = None
    daily_time_minutes: int
    estimated_total_minutes: int
    total_levels: int = 1
    completed_levels: int = 0
    current_level_number: int = 1
    curriculum_version: str = "2.0"
    can_expand_next_level: bool = True
    next_level_preview: Optional[Dict[str, Any]] = None
    learning_streak_days: int = 0
    total_modules: int
    total_lessons: int
    completed_lessons: int
    completed_exercises: int = 0
    total_exercises: int = 0
    completed_challenges: int = 0
    total_challenges: int = 0
    quiz_score_avg: float = 0.0
    progress_percent: float
    last_accessed_lesson_id: Optional[int] = None
    next_lesson_id: Optional[int] = None
    levels: List[LevelResponse] = []
    modules: List[ModuleResponse]
    created_at: datetime
    updated_at: datetime


class ExpandJourneyResponse(BaseModel):
    expanded: bool
    message: str
    new_level: Optional[LevelResponse] = None
    learning_path: LearningPathResponse


class LearningProgressSummaryResponse(BaseModel):
    learning_path_id: int
    repository_id: int
    total_levels: int = 1
    completed_levels: int = 0
    current_level_number: int = 1
    total_lessons: int
    completed_lessons: int
    completed_exercises: int = 0
    total_exercises: int = 0
    completed_challenges: int = 0
    total_challenges: int = 0
    quiz_score_avg: float = 0.0
    progress_percent: float
    last_accessed_lesson_id: Optional[int] = None
    next_lesson_id: Optional[int] = None
    completed_modules: int
    total_modules: int
    estimated_remaining_minutes: int
    learning_streak_days: int = 0
