import ast
import os
import posixpath
import logging
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional

from sqlalchemy.orm import Session

from app.models.workspace import (
    PythonWorkspace,
    PythonWorkspaceFile,
    PythonLearningDraft,
)
from app.models.learning import (
    LearningPath,
    LearningLevel,
    LearningModule,
    LearningLesson,
)
from app.models.repository import Repository
from app.schemas.workspace import (
    WorkspaceCreateInput,
    WorkspaceResponse,
    WorkspaceFileCreateInput,
    WorkspaceFileUpdateInput,
    WorkspaceFileResponse,
    WorkspaceExecuteInput,
    ExecutionStatusResponse,
    WorkspaceExerciseLaunchResponse,
    WorkspaceDraftSaveInput,
    WorkspaceExerciseEvaluateInput,
    WorkspaceExerciseEvaluateResult,
    sanitize_workspace_path,
)
from app.execution.sandbox_manager import sandbox_manager
from app.analysis.exercise_evaluator import ExerciseEvaluator
from app.services.learning_service import LearningService

logger = logging.getLogger(__name__)


class WorkspaceService:
    @classmethod
    def get_or_create_default_workspace(cls, db: Session) -> PythonWorkspace:
        ws = (
            db.query(PythonWorkspace)
            .filter(PythonWorkspace.is_default == True)
            .order_by(PythonWorkspace.id.asc())
            .first()
        )
        if not ws:
            ws = db.query(PythonWorkspace).order_by(PythonWorkspace.id.asc()).first()

        if not ws:
            ws = PythonWorkspace(
                name="python-workspace",
                description="Default independent Python development workspace",
                is_default=True,
            )
            db.add(ws)
            db.flush()
            starter_file = PythonWorkspaceFile(
                workspace_id=ws.id,
                file_name="main.py",
                file_path="main.py",
                content="# RepoVanta Python Workspace\n# Write and run Python code or pick an example from the Welcome tab.\n\nprint('Hello from RepoVanta Python IDE!')\n",
                is_entry_point=True,
            )
            db.add(starter_file)
            db.commit()
            db.refresh(ws)
        return ws

    @classmethod
    def list_workspaces(cls, db: Session) -> List[WorkspaceResponse]:
        cls.get_or_create_default_workspace(db)
        rows = db.query(PythonWorkspace).order_by(PythonWorkspace.is_default.desc(), PythonWorkspace.id.asc()).all()
        out = []
        for ws in rows:
            fcount = db.query(PythonWorkspaceFile).filter(PythonWorkspaceFile.workspace_id == ws.id).count()
            out.append(
                WorkspaceResponse(
                    id=ws.id,
                    name=ws.name,
                    description=ws.description,
                    is_default=bool(ws.is_default),
                    file_count=fcount,
                    created_at=ws.created_at,
                    updated_at=ws.updated_at,
                )
            )
        return out

    @classmethod
    def create_workspace(cls, db: Session, data: WorkspaceCreateInput) -> WorkspaceResponse:
        ws = PythonWorkspace(
            name=data.name.strip(),
            description=data.description,
            is_default=False,
        )
        db.add(ws)
        db.flush()
        main_file = PythonWorkspaceFile(
            workspace_id=ws.id,
            file_name="main.py",
            file_path="main.py",
            content="# New Python Workspace\n\ndef main():\n    print('Workspace ready!')\n\nif __name__ == '__main__':\n    main()\n",
            is_entry_point=True,
        )
        db.add(main_file)
        db.commit()
        db.refresh(ws)
        return WorkspaceResponse(
            id=ws.id,
            name=ws.name,
            description=ws.description,
            is_default=bool(ws.is_default),
            file_count=1,
            created_at=ws.created_at,
            updated_at=ws.updated_at,
        )

    @classmethod
    def _resolve_workspace(cls, db: Session, workspace_id: Optional[int]) -> PythonWorkspace:
        if workspace_id:
            ws = db.query(PythonWorkspace).filter(PythonWorkspace.id == workspace_id).first()
            if not ws:
                raise ValueError(f"Workspace {workspace_id} not found.")
            return ws
        return cls.get_or_create_default_workspace(db)

    @classmethod
    def list_files(cls, db: Session, workspace_id: Optional[int] = None) -> List[WorkspaceFileResponse]:
        ws = cls._resolve_workspace(db, workspace_id)
        files = (
            db.query(PythonWorkspaceFile)
            .filter(PythonWorkspaceFile.workspace_id == ws.id)
            .order_by(PythonWorkspaceFile.file_path.asc())
            .all()
        )
        return [
            WorkspaceFileResponse(
                id=f.id,
                workspace_id=f.workspace_id,
                file_name=f.file_name,
                file_path=f.file_path,
                content=f.content,
                is_entry_point=bool(f.is_entry_point),
                created_at=f.created_at,
                updated_at=f.updated_at,
            )
            for f in files
        ]

    @classmethod
    def create_file(cls, db: Session, data: WorkspaceFileCreateInput) -> WorkspaceFileResponse:
        ws = cls._resolve_workspace(db, data.workspace_id)
        norm_path = sanitize_workspace_path(data.file_path)
        existing = (
            db.query(PythonWorkspaceFile)
            .filter(
                PythonWorkspaceFile.workspace_id == ws.id,
                PythonWorkspaceFile.file_path == norm_path,
            )
            .first()
        )
        if existing:
            raise ValueError(f"File '{norm_path}' already exists in workspace.")

        file_name = posixpath.basename(norm_path)
        f = PythonWorkspaceFile(
            workspace_id=ws.id,
            file_name=file_name,
            file_path=norm_path,
            content=data.content or "",
            is_entry_point=bool(data.is_entry_point),
        )
        db.add(f)
        db.commit()
        db.refresh(f)
        return WorkspaceFileResponse(
            id=f.id,
            workspace_id=f.workspace_id,
            file_name=f.file_name,
            file_path=f.file_path,
            content=f.content,
            is_entry_point=bool(f.is_entry_point),
            created_at=f.created_at,
            updated_at=f.updated_at,
        )

    @classmethod
    def update_file(cls, db: Session, file_id: int, data: WorkspaceFileUpdateInput) -> WorkspaceFileResponse:
        f = db.query(PythonWorkspaceFile).filter(PythonWorkspaceFile.id == file_id).first()
        if not f:
            raise ValueError(f"Workspace file {file_id} not found.")

        if data.file_path is not None:
            new_path = sanitize_workspace_path(data.file_path)
            if new_path != f.file_path:
                dup = (
                    db.query(PythonWorkspaceFile)
                    .filter(
                        PythonWorkspaceFile.workspace_id == f.workspace_id,
                        PythonWorkspaceFile.file_path == new_path,
                        PythonWorkspaceFile.id != f.id,
                    )
                    .first()
                )
                if dup:
                    raise ValueError(f"Another file already exists at '{new_path}'.")
                f.file_path = new_path
                f.file_name = posixpath.basename(new_path)

        if data.content is not None:
            f.content = data.content

        if data.is_entry_point is not None:
            f.is_entry_point = bool(data.is_entry_point)

        db.commit()
        db.refresh(f)
        return WorkspaceFileResponse(
            id=f.id,
            workspace_id=f.workspace_id,
            file_name=f.file_name,
            file_path=f.file_path,
            content=f.content,
            is_entry_point=bool(f.is_entry_point),
            created_at=f.created_at,
            updated_at=f.updated_at,
        )

    @classmethod
    def delete_file(cls, db: Session, file_id: int) -> Dict[str, Any]:
        f = db.query(PythonWorkspaceFile).filter(PythonWorkspaceFile.id == file_id).first()
        if not f:
            raise ValueError(f"Workspace file {file_id} not found.")
        deleted_path = f.file_path
        db.delete(f)
        db.commit()
        return {"deleted": True, "file_id": file_id, "file_path": deleted_path}

    @classmethod
    def execute_code(cls, db: Session, data: WorkspaceExecuteInput) -> ExecutionStatusResponse:
        ws = cls._resolve_workspace(db, data.workspace_id)

        # Gather stored workspace files, then overlay any unsaved editor buffer files supplied
        db_files = (
            db.query(PythonWorkspaceFile)
            .filter(PythonWorkspaceFile.workspace_id == ws.id)
            .all()
        )
        files_map: Dict[str, str] = {f.file_path: f.content for f in db_files}
        if data.files:
            for item in data.files:
                files_map[item.file_path] = item.content

        if data.entry_file not in files_map:
            raise ValueError(f"Entry file '{data.entry_file}' not found in execution payload or workspace.")

        res = sandbox_manager.start_execution(
            db=db,
            workspace_id=ws.id,
            entry_file=data.entry_file,
            files_map=files_map,
            initial_stdin=data.stdin,
            mode=data.mode,
        )
        return ExecutionStatusResponse(**res)

    # -------------------------------------------------------------------------
    # Learning Path Integration
    # -------------------------------------------------------------------------

    @classmethod
    def launch_learning_exercise(
        cls,
        db: Session,
        path_id: int,
        lesson_id: int,
        exercise_type: str = "exercise",
    ) -> WorkspaceExerciseLaunchResponse:
        lesson = (
            db.query(LearningLesson)
            .filter(LearningLesson.id == lesson_id, LearningLesson.learning_path_id == path_id)
            .first()
        )
        if not lesson:
            raise ValueError(f"Lesson {lesson_id} not found in learning path {path_id}.")

        path = db.query(LearningPath).filter(LearningPath.id == path_id).first()
        repo = db.query(Repository).filter(Repository.id == path.repository_id).first() if path else None
        mod = db.query(LearningModule).filter(LearningModule.id == lesson.module_id).first()
        lvl = (
            db.query(LearningLevel).filter(LearningLevel.id == mod.level_id).first()
            if (mod and mod.level_id)
            else None
        )

        is_challenge = exercise_type == "mini_challenge"
        payload = lesson.mini_challenge if is_challenge else lesson.exercise
        if not payload or not isinstance(payload, dict):
            raise ValueError(f"No {exercise_type} configured for lesson {lesson_id}.")

        activity_kind = "mini_challenge" if is_challenge else payload.get("type", "code_completion")
        starter_code = str(payload.get("starter_code") or "# Write your Python solution here\n")
        default_fname = "challenge_solution.py" if is_challenge else "solution.py"

        # Restore saved learner draft if available
        draft = (
            db.query(PythonLearningDraft)
            .filter(
                PythonLearningDraft.learning_path_id == path_id,
                PythonLearningDraft.lesson_id == lesson_id,
                PythonLearningDraft.exercise_type == exercise_type,
            )
            .first()
        )
        saved_code = draft.code if draft else starter_code

        # Filter out hidden test cases before exposing to frontend!
        raw_tcs = payload.get("test_cases") or []
        visible_tcs = [
            tc for tc in raw_tcs
            if isinstance(tc, dict) and not tc.get("hidden", False) and tc.get("type") != "hidden"
        ]

        return WorkspaceExerciseLaunchResponse(
            learning_path_id=path_id,
            lesson_id=lesson.id,
            repository_id=path.repository_id if path else 0,
            repository_name=repo.name if repo else "Repository",
            level_number=lvl.level_number if lvl else None,
            level_title=lvl.level_title if lvl else None,
            module_title=mod.title if mod else "Module",
            lesson_title=lesson.title,
            exercise_type=exercise_type,
            activity_kind=activity_kind,
            title=payload.get("title", lesson.title),
            instructions=payload.get("instructions", ""),
            scenario=payload.get("scenario"),
            expected_behavior=payload.get("expected_behavior"),
            hints=payload.get("hints") or [],
            visible_test_cases=visible_tcs,
            starter_code=starter_code,
            saved_code=saved_code,
            file_name=draft.file_name if draft else default_fname,
            is_completed=bool(lesson.is_challenge_completed if is_challenge else lesson.is_exercise_completed),
            has_solution=bool(payload.get("solution")),
        )

    @classmethod
    def save_learning_draft(cls, db: Session, data: WorkspaceDraftSaveInput) -> Dict[str, Any]:
        draft = (
            db.query(PythonLearningDraft)
            .filter(
                PythonLearningDraft.learning_path_id == data.learning_path_id,
                PythonLearningDraft.lesson_id == data.lesson_id,
                PythonLearningDraft.exercise_type == data.exercise_type,
            )
            .first()
        )
        if not draft:
            draft = PythonLearningDraft(
                learning_path_id=data.learning_path_id,
                lesson_id=data.lesson_id,
                exercise_type=data.exercise_type,
                file_name=data.file_name,
                code=data.code,
            )
            db.add(draft)
        else:
            draft.code = data.code
            draft.file_name = data.file_name
        db.commit()
        return {"saved": True, "lesson_id": data.lesson_id, "exercise_type": data.exercise_type}

    @classmethod
    def evaluate_learning_exercise(
        cls, db: Session, data: WorkspaceExerciseEvaluateInput
    ) -> WorkspaceExerciseEvaluateResult:
        lesson = (
            db.query(LearningLesson)
            .filter(
                LearningLesson.id == data.lesson_id,
                LearningLesson.learning_path_id == data.learning_path_id,
            )
            .first()
        )
        if not lesson:
            raise ValueError(f"Lesson {data.lesson_id} not found in learning path {data.learning_path_id}.")

        is_challenge = data.exercise_type == "mini_challenge"
        payload = lesson.mini_challenge if is_challenge else lesson.exercise
        if not payload or not isinstance(payload, dict):
            raise ValueError(f"No {data.exercise_type} configured for lesson {data.lesson_id}.")

        # Always persist latest draft without touching independent workspace
        cls.save_learning_draft(
            db,
            WorkspaceDraftSaveInput(
                learning_path_id=data.learning_path_id,
                lesson_id=data.lesson_id,
                exercise_type=data.exercise_type,
                file_name="challenge_solution.py" if is_challenge else "solution.py",
                code=data.code,
            ),
        )

        # Output prediction activity: evaluate against isolated sandbox output or expected_output
        if not is_challenge and payload.get("type") == "output_prediction":
            pred = (data.prediction or "").strip()
            expected = str(payload.get("expected_output") or payload.get("solution") or "").strip()
            starter = str(payload.get("starter_code") or "")
            sandbox_out = ""
            sandbox_err = ""
            duration = 0.0
            if starter.strip():
                ws = cls.get_or_create_default_workspace(db)
                exec_res = sandbox_manager.start_execution(
                    db=db,
                    workspace_id=ws.id,
                    entry_file="_predict.py",
                    files_map={"_predict.py": starter},
                    mode="learning_eval",
                )
                sandbox_out = (exec_res.get("stdout") or "").strip()
                sandbox_err = exec_res.get("stderr") or ""
                duration = exec_res.get("execution_duration") or 0.0

            target_output = sandbox_out if sandbox_out else expected
            passed = bool(pred) and ExerciseEvaluator._normalize_prediction(pred) == ExerciseEvaluator._normalize_prediction(target_output)
            score = 100.0 if passed else 0.0
            feedback = (
                "Correct prediction! Output verified inside isolated sandbox execution."
                if passed
                else f"Prediction did not match actual output. Check the control flow and trace step-by-step."
            )
            if passed:
                lesson.is_exercise_completed = True
                lesson.is_completed = True
                lesson.completed_at = datetime.now(timezone.utc)
                db.flush()
                LearningService._recalculate_path_progress(db, data.learning_path_id)

            path = db.query(LearningPath).filter(LearningPath.id == data.learning_path_id).first()
            return WorkspaceExerciseEvaluateResult(
                lesson_id=lesson.id,
                exercise_type=data.exercise_type,
                passed=passed,
                score=score,
                feedback=feedback,
                passed_tests=1 if passed else 0,
                total_tests=1,
                visible_results=[{"name": "Output Prediction Match", "passed": passed, "detail": feedback}],
                hidden_summary={"passed": 0, "total": 0},
                is_lesson_completed=bool(lesson.is_completed),
                progress_percent=path.progress_percent if path else 0.0,
                stdout=sandbox_out,
                stderr=sandbox_err,
                execution_duration=duration,
            )

        # Code completion / Bug fixing / Mini-challenge:
        user_code = (data.code or "").strip()
        starter = str(payload.get("starter_code") or "").strip()

        if not user_code:
            return WorkspaceExerciseEvaluateResult(
                lesson_id=lesson.id,
                exercise_type=data.exercise_type,
                passed=False,
                score=0.0,
                feedback="No code provided. Implement your solution before submitting.",
                visible_results=[{"name": "Non-empty submission", "passed": False, "detail": "Submission is empty."}],
            )

        if starter and ExerciseEvaluator._normalize_code(user_code) == ExerciseEvaluator._normalize_code(starter):
            return WorkspaceExerciseEvaluateResult(
                lesson_id=lesson.id,
                exercise_type=data.exercise_type,
                passed=False,
                score=0.0,
                feedback="Untouched starter template submitted. Modify the starter code to solve the task.",
                visible_results=[{"name": "Implementation changed", "passed": False, "detail": "Starter template untouched."}],
            )

        try:
            tree = ast.parse(user_code)
        except SyntaxError as exc:
            return WorkspaceExerciseEvaluateResult(
                lesson_id=lesson.id,
                exercise_type=data.exercise_type,
                passed=False,
                score=0.0,
                feedback=f"SyntaxError at line {exc.lineno}: {exc.msg}",
                visible_results=[{"name": "Python Syntax", "passed": False, "detail": f"Line {exc.lineno}: {exc.msg}"}],
            )

        if ExerciseEvaluator._is_all_pass_stubs(tree):
            return WorkspaceExerciseEvaluateResult(
                lesson_id=lesson.id,
                exercise_type=data.exercise_type,
                passed=False,
                score=0.0,
                feedback="Incomplete implementation: function still contains only 'pass'.",
                visible_results=[{"name": "Implementation logic", "passed": False, "detail": "Function body only contains 'pass'."}],
            )

        # Build combined test cases (visible + any hidden server-side tests)
        test_cases = list(payload.get("test_cases") or [])

        if not test_cases:
            # Structural criteria fallback for mini challenges without args/expected tests
            eval_out = ExerciseEvaluator.evaluate(
                exercise={
                    "type": "code_completion",
                    "starter_code": starter,
                    "test_cases": [{"name": c, "expected_token": c.split()[0].lower()} for c in (payload.get("evaluation_criteria") or [])] or [{"name": "Return value", "expected_token": "return"}],
                },
                user_code=user_code,
            )
            passed = bool(eval_out["passed"])
            score = float(eval_out["score"])
            feedback = eval_out["feedback"]
            visible_results = [{"name": d.get("assertion", "Check"), "passed": d.get("passed", False), "detail": d.get("detail", "")} for d in eval_out.get("details", [])]
            passed_tests = sum(1 for r in visible_results if r["passed"])
            total_tests = len(visible_results)
            hidden_summary = {"passed": 0, "total": 0}
            sandbox_out, sandbox_err, duration = "", "", 0.0
        else:
            # Run tests inside genuine isolated sandbox runtime!
            sb_res = sandbox_manager.evaluate_exercise_in_sandbox(
                code=user_code,
                test_cases=test_cases,
                file_name="solution.py",
            )
            sandbox_out = sb_res.get("stdout") or ""
            sandbox_err = sb_res.get("stderr") or ""
            duration = sb_res.get("duration") or 0.0

            if sb_res.get("compile_error"):
                return WorkspaceExerciseEvaluateResult(
                    lesson_id=lesson.id,
                    exercise_type=data.exercise_type,
                    passed=False,
                    score=0.0,
                    feedback=f"Execution error during evaluation: {sb_res['compile_error']}",
                    stderr=sb_res["compile_error"],
                    execution_duration=duration,
                    visible_results=[{"name": "Execution", "passed": False, "detail": sb_res["compile_error"]}],
                )

            all_results = sb_res.get("results") or []
            total_tests = len(all_results)
            passed_tests = sum(1 for r in all_results if r.get("passed"))
            visible_results = [
                {"name": r["name"], "passed": r["passed"], "detail": r["detail"]}
                for r in all_results
                if not r.get("hidden", False)
            ]
            hidden_items = [r for r in all_results if r.get("hidden", False)]
            hidden_summary = {
                "passed": sum(1 for r in hidden_items if r.get("passed")),
                "total": len(hidden_items),
            }
            score = round((passed_tests / total_tests) * 100.0, 1) if total_tests > 0 else 0.0
            passed = total_tests > 0 and score >= 60.0
            feedback = (
                f"Passed {passed_tests}/{total_tests} isolated sandbox test(s) ({score}%). Solution accepted!"
                if passed
                else f"Passed {passed_tests}/{total_tests} test(s) ({score}%). Review failing test details and retry."
            )

        if passed:
            if is_challenge:
                lesson.is_challenge_completed = True
            else:
                lesson.is_exercise_completed = True
            lesson.is_completed = True
            lesson.completed_at = datetime.now(timezone.utc)
            db.flush()
            LearningService._recalculate_path_progress(db, data.learning_path_id)

        draft = (
            db.query(PythonLearningDraft)
            .filter(
                PythonLearningDraft.learning_path_id == data.learning_path_id,
                PythonLearningDraft.lesson_id == data.lesson_id,
                PythonLearningDraft.exercise_type == data.exercise_type,
            )
            .first()
        )
        if draft:
            draft.last_score = score
            draft.is_passed = passed
            db.commit()

        path = db.query(LearningPath).filter(LearningPath.id == data.learning_path_id).first()
        return WorkspaceExerciseEvaluateResult(
            lesson_id=lesson.id,
            exercise_type=data.exercise_type,
            passed=passed,
            score=score,
            feedback=feedback,
            passed_tests=passed_tests,
            total_tests=total_tests,
            visible_results=visible_results,
            hidden_summary=hidden_summary,
            is_lesson_completed=bool(lesson.is_completed),
            progress_percent=path.progress_percent if path else 0.0,
            stdout=sandbox_out,
            stderr=sandbox_err,
            execution_duration=duration,
        )
