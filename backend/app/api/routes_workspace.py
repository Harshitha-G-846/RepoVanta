import logging
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.services.workspace_service import WorkspaceService
from app.execution.sandbox_manager import sandbox_manager
from app.schemas.workspace import (
    WorkspaceCreateInput,
    WorkspaceResponse,
    WorkspaceFileCreateInput,
    WorkspaceFileUpdateInput,
    WorkspaceFileResponse,
    WorkspaceExecuteInput,
    ExecutionInputWrite,
    ExecutionStopInput,
    ExecutionStatusResponse,
    RuntimeCapabilitiesResponse,
    WorkspaceExerciseLaunchResponse,
    WorkspaceDraftSaveInput,
    WorkspaceExerciseEvaluateInput,
    WorkspaceExerciseEvaluateResult,
    WorkspaceAIAssistInput,
    WorkspaceAIAssistResponse,
)

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Python Workspace"])


@router.get(
    "/workspace/capabilities",
    response_model=RuntimeCapabilitiesResponse,
    summary="Inspect active isolated Python sandbox runtime capabilities",
)
def get_runtime_capabilities():
    return sandbox_manager.get_capabilities()


@router.get(
    "/workspace/workspaces",
    response_model=List[WorkspaceResponse],
    summary="List Python workspaces",
)
def list_workspaces(db: Session = Depends(get_db)):
    return WorkspaceService.list_workspaces(db)


@router.post(
    "/workspace/workspaces",
    response_model=WorkspaceResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new Python workspace",
)
def create_workspace(data: WorkspaceCreateInput, db: Session = Depends(get_db)):
    return WorkspaceService.create_workspace(db, data)


@router.get(
    "/workspace/files",
    response_model=List[WorkspaceFileResponse],
    summary="List files in a Python workspace",
)
def list_workspace_files(
    workspace_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
):
    try:
        return WorkspaceService.list_files(db, workspace_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post(
    "/workspace/files",
    response_model=WorkspaceFileResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new Python file in workspace",
)
def create_workspace_file(data: WorkspaceFileCreateInput, db: Session = Depends(get_db)):
    try:
        return WorkspaceService.create_file(db, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put(
    "/workspace/files/{file_id}",
    response_model=WorkspaceFileResponse,
    summary="Save content or rename a workspace file",
)
def update_workspace_file(
    file_id: int,
    data: WorkspaceFileUpdateInput,
    db: Session = Depends(get_db),
):
    try:
        return WorkspaceService.update_file(db, file_id, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete(
    "/workspace/files/{file_id}",
    summary="Delete a workspace file",
)
def delete_workspace_file(file_id: int, db: Session = Depends(get_db)):
    try:
        return WorkspaceService.delete_file(db, file_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post(
    "/workspace/execute",
    response_model=ExecutionStatusResponse,
    summary="Execute Python workspace files in isolated sandbox",
)
def execute_workspace(data: WorkspaceExecuteInput, db: Session = Depends(get_db)):
    try:
        return WorkspaceService.execute_code(db, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=429, detail=str(e))
    except Exception as e:
        logger.error(f"Workspace execution failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get(
    "/workspace/executions/{execution_id}",
    response_model=ExecutionStatusResponse,
    summary="Poll isolated execution status, stdout, stderr, and diagnostics",
)
def get_execution_status(
    execution_id: str,
    workspace_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
):
    try:
        res = sandbox_manager.get_execution_status(db, execution_id, expected_workspace_id=workspace_id)
        return ExecutionStatusResponse(**res)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post(
    "/workspace/executions/{execution_id}/input",
    response_model=ExecutionStatusResponse,
    summary="Send interactive stdin input to a running execution",
)
def send_execution_input(
    execution_id: str,
    payload: ExecutionInputWrite,
    workspace_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
):
    try:
        res = sandbox_manager.write_stdin(
            db, execution_id, payload.input_data, expected_workspace_id=workspace_id
        )
        return ExecutionStatusResponse(**res)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post(
    "/workspace/stop",
    response_model=ExecutionStatusResponse,
    summary="Stop an active Python execution and terminate its sandbox",
)
def stop_workspace_execution(payload: ExecutionStopInput, db: Session = Depends(get_db)):
    try:
        res = sandbox_manager.stop_execution(
            db, payload.execution_id, expected_workspace_id=payload.workspace_id
        )
        return ExecutionStatusResponse(**res)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get(
    "/workspace/learning/launch",
    response_model=WorkspaceExerciseLaunchResponse,
    summary="Load a Learning Path exercise or mini-challenge for the Python Workspace",
)
def launch_learning_exercise(
    path_id: int = Query(...),
    lesson_id: int = Query(...),
    exercise_type: str = Query(default="exercise"),
    db: Session = Depends(get_db),
):
    try:
        return WorkspaceService.launch_learning_exercise(db, path_id, lesson_id, exercise_type)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post(
    "/workspace/learning/draft",
    summary="Save learner draft code for a Learning Path exercise without modifying independent workspace files",
)
def save_learning_draft(data: WorkspaceDraftSaveInput, db: Session = Depends(get_db)):
    return WorkspaceService.save_learning_draft(db, data)


@router.post(
    "/workspace/evaluate-exercise",
    response_model=WorkspaceExerciseEvaluateResult,
    summary="Evaluate a Learning Path exercise inside the isolated sandbox and update progress",
)
def evaluate_learning_exercise(data: WorkspaceExerciseEvaluateInput, db: Session = Depends(get_db)):
    try:
        return WorkspaceService.evaluate_learning_exercise(db, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Exercise evaluation error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post(
    "/workspace/ai-assist",
    response_model=WorkspaceAIAssistResponse,
    summary="Context-aware AI coding tutor assistance for the Python Workspace",
)
def workspace_ai_assist(data: WorkspaceAIAssistInput):
    """Provides guided hints, error explanations, and code improvements without leaking secrets."""
    from app.core.config import settings
    from app.analysis.redactor import redact_secrets

    safe_code = redact_secrets((data.code or "")[:6000])
    safe_stdout = redact_secrets((data.stdout or "")[:2000])
    safe_stderr = redact_secrets((data.stderr or "")[:2000])
    safe_feedback = redact_secrets((data.test_feedback or "")[:1500])

    is_learning = data.mode == "learning"
    system_prompt = (
        "You are RepoVanta AI, an expert Python tutor inside the RepoVanta Python IDE.\n"
        "RULES:\n"
        "- Be concise, clear, and practical with Markdown formatting.\n"
        "- NEVER reveal full ready-to-paste solutions when the user is in LEARNING MODE; instead give Socratic hints, explain concepts, point out the exact bug/concept, and guide the learner step-by-step.\n"
        "- Never fabricate execution results or test outcomes.\n"
    )

    context_blocks = [f"WORKSPACE MODE: {data.mode.upper()}"]
    if data.active_file:
        context_blocks.append(f"ACTIVE FILE: `{data.active_file}`")
    if data.exercise_title or data.exercise_instructions:
        context_blocks.append(
            f"CURRENT EXERCISE: {data.exercise_title or 'Exercise'}\nInstructions: {data.exercise_instructions or ''}"
        )
    if safe_code:
        context_blocks.append(f"CURRENT CODE:\n```python\n{safe_code}\n```")
    if safe_stdout:
        context_blocks.append(f"PROGRAM STDOUT:\n```\n{safe_stdout}\n```")
    if safe_stderr:
        context_blocks.append(f"EXECUTION ERROR / STDERR:\n```\n{safe_stderr}\n```")
    if safe_feedback:
        context_blocks.append(f"TEST FEEDBACK:\n{safe_feedback}")

    api_key = (settings.GROQ_API_KEY or "").strip()
    if not api_key:
        # Helpful structured deterministic fallback when Groq API key isn't configured
        hints = [f"### RepoVanta AI ({'Learning Tutor' if is_learning else 'IDE Assistant'})"]
        if safe_stderr:
            last_line = [l.strip() for l in safe_stderr.splitlines() if l.strip()][-1]
            hints.append(f"**Detected Error:** `{last_line}`\n\nInspect the line number mentioned in the traceback inside `{data.active_file or 'your script'}`.")
        elif safe_code:
            hints.append(f"Reviewing `{data.active_file or 'main.py'}` ({len(safe_code.splitlines())} lines). Check loop bounds, return statements, and edge cases like empty inputs.")
        if is_learning and data.exercise_instructions:
            hints.append(f"**Hint Focus:** Re-read the requirement: *{data.exercise_instructions}* and verify edge inputs before submitting.")
        hints.append("\n> Configure `GROQ_API_KEY` in `backend/.env` for full conversational Groq explanations.")
        return WorkspaceAIAssistResponse(answer="\n\n".join(hints), mode=data.mode, action=data.action)

    messages = [{"role": "system", "content": system_prompt}]
    for turn in (data.conversation_history or [])[-4:]:
        if turn.get("role") in ("user", "assistant") and turn.get("content"):
            messages.append({"role": turn["role"], "content": redact_secrets(turn["content"])[:2000]})

    user_prompt = "\n\n".join(context_blocks) + f"\n\nUSER REQUEST ({data.action}): {data.question}"
    messages.append({"role": "user", "content": user_prompt})

    try:
        from groq import Groq
        model_name = getattr(settings, "GROQ_MODEL", "openai/gpt-oss-120b") or "openai/gpt-oss-120b"
        client = Groq(api_key=api_key)
        resp = client.chat.completions.create(
            messages=messages,
            model=model_name,
            temperature=0.2,
            max_tokens=1500,
        )
        ans = resp.choices[0].message.content or "Unable to generate response."
        return WorkspaceAIAssistResponse(answer=ans, mode=data.mode, action=data.action)
    except Exception as e:
        logger.error(f"Workspace AI assist error: {e}")
        raise HTTPException(status_code=502, detail=f"AI service unavailable: {e}")
