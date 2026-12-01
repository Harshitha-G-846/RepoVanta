from pydantic import BaseModel, Field, field_validator
from typing import List, Dict, Optional, Any
from datetime import datetime
import posixpath


def sanitize_workspace_path(raw_path: str) -> str:
    """Normalizes and strictly validates a relative workspace file path."""
    cleaned = (raw_path or "").strip().replace("\\", "/")
    if not cleaned or cleaned.startswith("/") or "\x00" in cleaned:
        raise ValueError("Invalid workspace file path.")
    if ":" in cleaned:
        raise ValueError("Drive letters and absolute prefixes are forbidden in workspace paths.")
    normalized = posixpath.normpath(cleaned)
    if normalized in (".", "..") or normalized.startswith("../") or "/../" in normalized:
        raise ValueError("Directory traversal ('..') is forbidden in workspace paths.")
    return normalized


class WorkspaceCreateInput(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None


class WorkspaceResponse(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    is_default: bool = False
    file_count: int = 0
    created_at: datetime
    updated_at: datetime


class WorkspaceFileCreateInput(BaseModel):
    workspace_id: Optional[int] = None
    file_path: str = Field(..., min_length=1, max_length=512)
    content: str = ""
    is_entry_point: bool = False

    @field_validator("file_path")
    @classmethod
    def validate_path(cls, v: str) -> str:
        return sanitize_workspace_path(v)


class WorkspaceFileUpdateInput(BaseModel):
    file_path: Optional[str] = Field(default=None, min_length=1, max_length=512)
    content: Optional[str] = None
    is_entry_point: Optional[bool] = None

    @field_validator("file_path")
    @classmethod
    def validate_path(cls, v: Optional[str]) -> Optional[str]:
        return sanitize_workspace_path(v) if v is not None else None


class WorkspaceFileResponse(BaseModel):
    id: int
    workspace_id: int
    file_name: str
    file_path: str
    content: str
    is_entry_point: bool = False
    created_at: datetime
    updated_at: datetime


class ExecutionFilePayload(BaseModel):
    file_path: str
    content: str

    @field_validator("file_path")
    @classmethod
    def validate_path(cls, v: str) -> str:
        return sanitize_workspace_path(v)


class WorkspaceExecuteInput(BaseModel):
    workspace_id: Optional[int] = None
    entry_file: str = Field(..., min_length=1, max_length=512)
    files: Optional[List[ExecutionFilePayload]] = None
    stdin: Optional[str] = None
    mode: str = Field(default="independent", description="independent | learning")

    @field_validator("entry_file")
    @classmethod
    def validate_entry(cls, v: str) -> str:
        return sanitize_workspace_path(v)


class ExecutionInputWrite(BaseModel):
    input_data: str = Field(..., max_length=16384)


class ExecutionStopInput(BaseModel):
    execution_id: str
    workspace_id: Optional[int] = None


class DiagnosticItem(BaseModel):
    file: str
    line: int
    column: int = 1
    severity: str = "error"  # error | warning
    message: str
    code: Optional[str] = None


class ExecutionStatusResponse(BaseModel):
    execution_id: str
    workspace_id: int
    entry_file: str
    mode: str
    runtime_used: str
    status: str  # queued | running | waiting_for_input | completed | failed | timeout | stopped
    stdout: str = ""
    stderr: str = ""
    exit_code: Optional[int] = None
    execution_duration: float = 0.0
    timed_out: bool = False
    waiting_for_input: bool = False
    error_summary: Optional[str] = None
    diagnostics: List[DiagnosticItem] = []


class RuntimeCapabilitiesResponse(BaseModel):
    runtime_name: str
    python_version: str
    container_isolated: bool
    docker_available: bool
    os_job_isolated: bool
    network_isolated: bool
    filesystem_isolated: bool
    max_memory_mb: int
    timeout_seconds: float
    active_sessions: int
    max_sessions: int
    security_notes: List[str] = []


# Learning Path Integration Schemas
class WorkspaceExerciseLaunchResponse(BaseModel):
    learning_path_id: int
    lesson_id: int
    repository_id: int
    repository_name: str
    level_number: Optional[int] = None
    level_title: Optional[str] = None
    module_title: str
    lesson_title: str
    exercise_type: str  # exercise | mini_challenge
    activity_kind: str  # code_completion | bug_fixing | output_prediction | mini_challenge
    title: str
    instructions: str
    scenario: Optional[str] = None
    expected_behavior: Optional[str] = None
    hints: List[str] = []
    visible_test_cases: List[Dict[str, Any]] = []
    starter_code: str
    saved_code: str
    file_name: str
    is_completed: bool
    has_solution: bool = False


class WorkspaceDraftSaveInput(BaseModel):
    learning_path_id: int
    lesson_id: int
    exercise_type: str = "exercise"
    file_name: str = "solution.py"
    code: str


class WorkspaceExerciseEvaluateInput(BaseModel):
    learning_path_id: int
    lesson_id: int
    exercise_type: str = "exercise"  # exercise | mini_challenge
    code: str
    prediction: Optional[str] = None


class WorkspaceExerciseEvaluateResult(BaseModel):
    lesson_id: int
    exercise_type: str
    passed: bool
    score: float
    feedback: str
    passed_tests: int = 0
    total_tests: int = 0
    visible_results: List[Dict[str, Any]] = []
    hidden_summary: Dict[str, int] = {"passed": 0, "total": 0}
    is_lesson_completed: bool = False
    progress_percent: float = 0.0
    stdout: str = ""
    stderr: str = ""
    execution_duration: float = 0.0


class WorkspaceAIAssistInput(BaseModel):
    action: str = Field(default="custom", description="explain_code | explain_error | give_hint | explain_test_failure | suggest_improvement | explain_output | custom")
    question: str = Field(..., min_length=1, max_length=4000)
    mode: str = Field(default="independent", description="independent | learning")
    active_file: Optional[str] = None
    code: Optional[str] = None
    stdout: Optional[str] = None
    stderr: Optional[str] = None
    exercise_title: Optional[str] = None
    exercise_instructions: Optional[str] = None
    test_feedback: Optional[str] = None
    conversation_history: List[Dict[str, str]] = []


class WorkspaceAIAssistResponse(BaseModel):
    answer: str
    mode: str
    action: str
