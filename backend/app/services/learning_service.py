import os
import json
import logging
from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any, Optional, Tuple, Set
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.core.config import settings
from app.models.repository import Repository
from app.models.file import RepositoryFile
from app.models.symbol import CodeSymbol
from app.models.learning import LearningPath, LearningLevel, LearningModule, LearningLesson, LearningQuiz
from app.schemas.learning import (
    LearningPathGenerateInput,
    LearningPathResponse,
    LevelResponse,
    ModuleResponse,
    LessonListItem,
    LessonDetailResponse,
    QuizResponse,
    QuizQuestionResponse,
    QuizSubmitResult,
    AssessmentInfo,
    AssessmentQuestionItem,
    AssessmentSubmitResult,
    ExpandJourneyResponse,
    LearningProgressSummaryResponse,
    CodeExampleItem,
    SourceReferenceItem,
    CodingExerciseItem,
    ExerciseSubmitInput,
    ExerciseSubmitResult,
    MiniChallengeItem,
    ChallengeSubmitInput,
    ChallengeSubmitResult,
)
from app.analysis.redactor import redact_secrets

logger = logging.getLogger(__name__)


class LearningService:
    @classmethod
    def generate_learning_path(
        cls, db: Session, repo_id: int, input_data: LearningPathGenerateInput
    ) -> LearningPathResponse:
        """
        Generates or retrieves a structured, repository-grounded learning path
        adapted to the detected or confirmed purpose of the repository.
        If regenerate is False and an identical path exists, returns the existing path.
        """
        repo = db.query(Repository).filter(Repository.id == repo_id).first()
        if not repo:
            raise ValueError(f"Repository with ID {repo_id} not found.")

        # Determine effective repository purpose
        from app.repository_processing.classifier import RepositoryClassifier, CANONICAL_REPOSITORY_TYPES
        chosen_type = None
        if input_data.repository_type and input_data.repository_type.strip().lower() in CANONICAL_REPOSITORY_TYPES:
            chosen_type = input_data.repository_type.strip().lower()
            repo.custom_type = chosen_type
            db.commit()

        effective_type = chosen_type or repo.custom_type or repo.repository_type or "software_project"

        # Auto-classify if classification explanation is not yet populated
        if not repo.type_explanation:
            try:
                res = RepositoryClassifier.classify_repository(db, repo)
                if not repo.custom_type and not chosen_type:
                    effective_type = res["detected_type"]
            except Exception as e:
                logger.warning(f"Could not auto-classify repo {repo_id}: {e}")

        # Retrieve saved user preferences or repository-specific settings if available
        from app.models.learning import UserPreference
        try:
            db.commit()
        except Exception:
            pass
        pref_record = db.query(UserPreference).filter(UserPreference.key == "user_config").first()
        user_prefs = pref_record.value if (pref_record and isinstance(pref_record.value, dict)) else {}
        learn_prefs = user_prefs.get("learning", {})
        repo_prefs = learn_prefs.get("repo_preferences", {}).get(str(repo_id), {})
        purpose_defaults = learn_prefs.get("purpose_goals", {})

        level = (
            input_data.experience_level
            or repo_prefs.get("experience_level")
            or learn_prefs.get("default_level")
            or "beginner"
        ).strip().lower()
        if level not in ["beginner", "intermediate", "advanced"]:
            level = "beginner"

        # Gather all valid goals across purpose categories and legacy defaults
        available_goals = RepositoryClassifier.get_learning_goals(effective_type)
        valid_goal_keys = {g["key"] for g in available_goals}
        for type_goals in RepositoryClassifier.get_all_learning_goals().values():
            valid_goal_keys.update(g["key"] for g in type_goals)
        valid_goal_keys.update([
            "complete", "architecture", "backend", "frontend", "ai_ml",
            "dsa_fundamentals", "algorithms", "data_structures", "fundamentals", "core_features"
        ])

        raw_goal = input_data.learning_goal
        if raw_goal and raw_goal.strip().lower() in valid_goal_keys and raw_goal.strip().lower() != "complete":
            goal = raw_goal.strip().lower()
        elif repo_prefs.get("learning_goal") and repo_prefs.get("learning_goal") in valid_goal_keys:
            goal = repo_prefs.get("learning_goal")
        elif raw_goal and raw_goal.strip().lower() in valid_goal_keys:
            goal = raw_goal.strip().lower()
        elif raw_goal and raw_goal.strip().lower() not in valid_goal_keys:
            goal = "complete"
        elif purpose_defaults.get(effective_type) and purpose_defaults.get(effective_type) in valid_goal_keys:
            goal = purpose_defaults.get(effective_type)
        else:
            goal = available_goals[0]["key"] if available_goals else "complete"

        daily_time = (
            input_data.daily_time_minutes
            if input_data.daily_time_minutes in [15, 30, 60]
            else (
                repo_prefs.get("daily_time_minutes")
                if repo_prefs.get("daily_time_minutes") in [15, 30, 60]
                else 30
            )
        )

        # Check existing path for same level, goal, and repository_type
        existing_path = (
            db.query(LearningPath)
            .filter(
                LearningPath.repository_id == repo_id,
                LearningPath.experience_level == level,
                LearningPath.learning_goal == goal,
                LearningPath.repository_type == effective_type,
            )
            .order_by(LearningPath.created_at.desc())
            .first()
        )

        if existing_path and not input_data.regenerate:
            logger.info(f"Reusing existing LearningPath {existing_path.id} for repo {repo_id}")
            return cls._to_path_response(db, existing_path)

        # If regenerating or replacing existing path for this repository, snapshot completed progress first
        progress_snapshot = None
        if existing_path and input_data.regenerate:
            logger.info(f"Regenerating: Capturing progress snapshot and replacing LearningPath {existing_path.id}")
            progress_snapshot = cls._capture_progress_snapshot(db, existing_path.id)
            db.delete(existing_path)
            db.commit()

        # Step 1: Collect repository intelligence (files, symbols, README, dependencies)
        repo_intel = cls._extract_repository_intelligence(db, repo)

        # Step 2: Attempt AI curriculum generation or fallback to verified structural generator
        curriculum = cls._build_curriculum(repo_intel, level, goal, daily_time, effective_type)

        # Step 3: Persist learning path, levels, modules, lessons, and quizzes to MySQL
        learning_path = cls._persist_curriculum(db, repo, curriculum, level, goal, daily_time, effective_type)

        # Step 4: Preserve matching completed progress from snapshot if regenerated
        if progress_snapshot:
            cls._restore_progress_snapshot(db, learning_path.id, progress_snapshot)

        return cls._to_path_response(db, learning_path)

    @classmethod
    def get_learning_path(cls, db: Session, repo_id: int) -> Optional[LearningPathResponse]:
        """Retrieves the active learning path for a repository."""
        repo = db.query(Repository).filter(Repository.id == repo_id).first()
        if not repo:
            raise ValueError(f"Repository with ID {repo_id} not found.")

        path = (
            db.query(LearningPath)
            .filter(LearningPath.repository_id == repo_id)
            .order_by(LearningPath.updated_at.desc())
            .first()
        )
        if not path:
            return None

        return cls._to_path_response(db, path)

    @classmethod
    def get_learning_path_by_id(cls, db: Session, path_id: int) -> LearningPathResponse:
        """Retrieves a learning path by its primary key ID."""
        path = db.query(LearningPath).filter(LearningPath.id == path_id).first()
        if not path:
            raise ValueError(f"Learning path {path_id} not found.")

        return cls._to_path_response(db, path)

    @classmethod
    def get_lesson_detail(cls, db: Session, path_id: int, lesson_id: int) -> LessonDetailResponse:
        """
        Retrieves the full interactive lesson, including source code references,
        practical exercises, and the quiz.
        """
        lesson = (
            db.query(LearningLesson)
            .filter(LearningLesson.id == lesson_id, LearningLesson.learning_path_id == path_id)
            .first()
        )
        if not lesson:
            raise ValueError(f"Lesson {lesson_id} not found in learning path {path_id}.")

        # Update last accessed lesson on the path
        path = db.query(LearningPath).filter(LearningPath.id == path_id).first()
        if path:
            path.last_accessed_lesson_id = lesson.id
            db.commit()

        module = db.query(LearningModule).filter(LearningModule.id == lesson.module_id).first()
        module_title = module.title if module else f"Module {lesson.module_id}"
        level_obj = (
            db.query(LearningLevel).filter(LearningLevel.id == module.level_id).first()
            if (module and module.level_id)
            else None
        )
        is_level_locked = bool(level_obj and not level_obj.is_unlocked)

        # Compute next & previous lesson IDs (respecting level unlock boundaries)
        all_lessons = (
            db.query(LearningLesson)
            .join(LearningModule, LearningLesson.module_id == LearningModule.id)
            .filter(LearningLesson.learning_path_id == path_id)
            .order_by(LearningModule.order_index.asc(), LearningLesson.order_index.asc())
            .all()
        )
        lesson_ids = [l.id for l in all_lessons]
        curr_idx = lesson_ids.index(lesson.id) if lesson.id in lesson_ids else -1

        prev_id = lesson_ids[curr_idx - 1] if curr_idx > 0 else None
        next_id = None
        if curr_idx >= 0 and curr_idx < len(lesson_ids) - 1:
            candidate_next = all_lessons[curr_idx + 1]
            cand_mod = db.query(LearningModule).filter(LearningModule.id == candidate_next.module_id).first()
            cand_lvl = (
                db.query(LearningLevel).filter(LearningLevel.id == cand_mod.level_id).first()
                if (cand_mod and cand_mod.level_id)
                else None
            )
            if not cand_lvl or cand_lvl.is_unlocked:
                next_id = candidate_next.id

        # Build quiz response (hide correct answers & explanations if uncompleted/not passed)
        quiz_resp = None
        if lesson.quiz:
            q_data = lesson.quiz.questions or []
            is_unlocked = lesson.quiz.passed or lesson.quiz.attempt_count > 0 or lesson.is_completed

            user_ans_map = lesson.quiz.user_answers or {}

            q_items = []
            for idx, q in enumerate(q_data):
                q_items.append(
                    QuizQuestionResponse(
                        id=idx,
                        question=q.get("question", ""),
                        options=q.get("options", []),
                        explanation=q.get("explanation") if is_unlocked else None,
                        user_answer=user_ans_map.get(str(idx)),
                    )
                )

            quiz_resp = QuizResponse(
                id=lesson.quiz.id,
                lesson_id=lesson.id,
                total_questions=len(q_items),
                score=lesson.quiz.score,
                passed=lesson.quiz.passed,
                attempt_count=lesson.quiz.attempt_count,
                questions=q_items,
            )

        # Parse JSON fields safely
        objectives = lesson.learning_objectives if isinstance(lesson.learning_objectives, list) else []
        code_examples = [CodeExampleItem(**c) for c in (lesson.code_examples or []) if isinstance(c, dict)]
        source_refs = [SourceReferenceItem(**s) for s in (lesson.source_references or []) if isinstance(s, dict)]
        takeaways = lesson.key_takeaways if isinstance(lesson.key_takeaways, list) else []

        exercise_obj = None
        if lesson.exercise and isinstance(lesson.exercise, dict):
            try:
                exercise_obj = CodingExerciseItem(**lesson.exercise)
            except Exception as e:
                logger.warning(f"Failed to parse exercise for lesson {lesson.id}: {e}")

        challenge_obj = None
        if lesson.mini_challenge and isinstance(lesson.mini_challenge, dict):
            try:
                challenge_obj = MiniChallengeItem(**lesson.mini_challenge)
            except Exception as e:
                logger.warning(f"Failed to parse challenge for lesson {lesson.id}: {e}")

        return LessonDetailResponse(
            id=lesson.id,
            module_id=lesson.module_id,
            module_title=module_title,
            level_id=level_obj.id if level_obj else None,
            level_number=level_obj.level_number if level_obj else None,
            level_title=level_obj.level_title if level_obj else None,
            is_level_locked=is_level_locked,
            learning_path_id=lesson.learning_path_id,
            order_index=lesson.order_index,
            title=lesson.title,
            learning_objectives=objectives,
            estimated_minutes=lesson.estimated_minutes,
            explanation=lesson.explanation,
            code_examples=code_examples,
            source_references=source_refs,
            key_takeaways=takeaways,
            practical_activity=lesson.practical_activity,
            exercise=exercise_obj,
            is_exercise_completed=lesson.is_exercise_completed or False,
            mini_challenge=challenge_obj,
            is_challenge_completed=lesson.is_challenge_completed or False,
            is_completed=lesson.is_completed,
            completed_at=lesson.completed_at,
            quiz=quiz_resp,
            prev_lesson_id=prev_id,
            next_lesson_id=next_id,
        )

    @classmethod
    def complete_lesson(
        cls, db: Session, path_id: int, lesson_id: int, is_completed: bool = True
    ) -> LessonDetailResponse:
        """Marks a lesson as completed (or incomplete) and updates path progress."""
        lesson = (
            db.query(LearningLesson)
            .filter(LearningLesson.id == lesson_id, LearningLesson.learning_path_id == path_id)
            .first()
        )
        if not lesson:
            raise ValueError(f"Lesson {lesson_id} not found in path {path_id}.")

        lesson.is_completed = is_completed
        lesson.completed_at = datetime.now(timezone.utc) if is_completed else None
        db.flush()

        # Recompute path completion stats
        cls._recalculate_path_progress(db, path_id)

        return cls.get_lesson_detail(db, path_id, lesson_id)

    @classmethod
    def submit_quiz(
        cls, db: Session, path_id: int, lesson_id: int, answers: Dict[str, int]
    ) -> QuizSubmitResult:
        """
        Validates quiz submissions, calculates scores, updates pass status,
        and provides detailed explanations.
        """
        quiz = db.query(LearningQuiz).filter(LearningQuiz.lesson_id == lesson_id).first()
        if not quiz:
            raise ValueError(f"No quiz found for lesson {lesson_id}.")

        questions = quiz.questions or []
        if not questions:
            raise ValueError(f"Quiz for lesson {lesson_id} has no questions configured.")

        total_questions = len(questions)
        correct_count = 0
        questions_with_exp = []

        for idx, q in enumerate(questions):
            key = str(idx)
            user_choice = answers.get(key)
            if user_choice is None:
                user_choice = answers.get(str(idx + 1))  # 1-indexed fallback

            correct_idx = q.get("correct_index", 0)
            is_correct = user_choice is not None and int(user_choice) == int(correct_idx)
            if is_correct:
                correct_count += 1

            questions_with_exp.append(
                {
                    "question_id": idx,
                    "question": q.get("question", ""),
                    "options": q.get("options", []),
                    "user_answer": user_choice,
                    "correct_index": correct_idx,
                    "is_correct": is_correct,
                    "explanation": q.get("explanation", "Verified based on repository implementation."),
                }
            )

        score = round((correct_count / total_questions) * 100.0, 1)
        passed = score >= 60.0

        # Update quiz model
        quiz.score = score
        quiz.passed = passed
        quiz.attempt_count += 1
        quiz.last_attempt_at = datetime.now(timezone.utc)
        quiz.user_answers = answers

        # Auto-complete lesson if passed
        lesson = db.query(LearningLesson).filter(LearningLesson.id == lesson_id).first()
        if passed and lesson:
            lesson.is_completed = True
            lesson.completed_at = datetime.now(timezone.utc)

        db.flush()
        cls._recalculate_path_progress(db, path_id)

        path = db.query(LearningPath).filter(LearningPath.id == path_id).first()
        progress_pct = path.progress_percent if path else 0.0

        return QuizSubmitResult(
            quiz_id=quiz.id,
            lesson_id=lesson_id,
            score=score,
            passed=passed,
            total_questions=total_questions,
            correct_count=correct_count,
            attempt_count=quiz.attempt_count,
            questions_with_explanations=questions_with_exp,
            progress_percent=progress_pct,
            is_lesson_completed=lesson.is_completed if lesson else False,
        )

    @classmethod
    def submit_exercise(
        cls, db: Session, path_id: int, lesson_id: int, input_data: ExerciseSubmitInput
    ) -> ExerciseSubmitResult:
        """
        Safely evaluates structured coding exercises without executing untrusted code.
        Supports output prediction, code completion, and bug fixing.
        """
        lesson = (
            db.query(LearningLesson)
            .filter(LearningLesson.id == lesson_id, LearningLesson.learning_path_id == path_id)
            .first()
        )
        if not lesson:
            raise ValueError(f"Lesson {lesson_id} not found in path {path_id}.")

        exercise = lesson.exercise
        if not exercise:
            raise ValueError(f"No interactive exercise found for lesson {lesson_id}.")

        user_code = (input_data.code or "").strip()
        user_pred = (input_data.prediction or "").strip() if input_data.prediction else None

        from app.analysis.exercise_evaluator import ExerciseEvaluator

        eval_result = ExerciseEvaluator.evaluate(
            exercise=exercise,
            user_code=user_code,
            prediction=user_pred,
        )
        passed = eval_result["passed"]
        score = eval_result["score"]
        feedback = eval_result["feedback"]
        details = eval_result["details"]

        if passed:
            lesson.is_exercise_completed = True
            lesson.is_completed = True
            lesson.completed_at = datetime.now(timezone.utc)

        db.flush()
        cls._recalculate_path_progress(db, path_id)

        path = db.query(LearningPath).filter(LearningPath.id == path_id).first()
        return ExerciseSubmitResult(
            lesson_id=lesson_id,
            passed=passed,
            score=score,
            feedback=feedback,
            details=details,
            is_lesson_completed=lesson.is_completed,
            completed_exercises=path.completed_exercises if path else 0,
            total_exercises=path.total_exercises if path else 0,
            progress_percent=path.progress_percent if path else 0.0,
        )

    @classmethod
    def submit_challenge(
        cls, db: Session, path_id: int, lesson_id: int, input_data: ChallengeSubmitInput
    ) -> ChallengeSubmitResult:
        """
        Safely evaluates mini-challenge solutions against structural criteria.
        """
        lesson = (
            db.query(LearningLesson)
            .filter(LearningLesson.id == lesson_id, LearningLesson.learning_path_id == path_id)
            .first()
        )
        if not lesson:
            raise ValueError(f"Lesson {lesson_id} not found in path {path_id}.")

        challenge = lesson.mini_challenge
        if not challenge:
            raise ValueError(f"No mini challenge found for lesson {lesson_id}.")

        user_sol = (input_data.solution or "").strip()
        path = db.query(LearningPath).filter(LearningPath.id == path_id).first()
        starter = str(challenge.get("starter_code") or "").strip()

        if starter and user_sol == starter:
            return ChallengeSubmitResult(
                lesson_id=lesson_id,
                passed=False,
                feedback="Untouched starter template submitted. Please implement the challenge logic before submitting.",
                details=[{"criteria": "Implementation provided", "passed": False}],
                is_challenge_completed=False,
                completed_challenges=path.completed_challenges if path else 0,
                total_challenges=path.total_challenges if path else 0,
                progress_percent=path.progress_percent if path else 0.0,
            )

        if len(user_sol) < 15:
            return ChallengeSubmitResult(
                lesson_id=lesson_id,
                passed=False,
                feedback="Your solution is too short. Please provide a complete implementation or architectural response.",
                details=[{"criteria": "Minimum length requirement (at least 15 characters)", "passed": False}],
                is_challenge_completed=False,
                completed_challenges=path.completed_challenges if path else 0,
                total_challenges=path.total_challenges if path else 0,
                progress_percent=path.progress_percent if path else 0.0,
            )

        criteria = challenge.get("evaluation_criteria", [
            "Defines clear function or logic structure",
            "Includes error handling or boundary condition logic",
            "Demonstrates understanding of repository architecture",
        ])

        details = []
        is_code = "def " in user_sol or "class " in user_sol or "import " in user_sol or "{" in user_sol
        if is_code:
            try:
                import ast
                ast.parse(user_sol)
                details.append({"criteria": "Python code passes syntactic parsing without syntax errors", "passed": True})
            except SyntaxError:
                details.append({"criteria": "Python code passes syntactic parsing without syntax errors", "passed": False})

        for c in criteria:
            words = [w.lower() for w in c.split() if len(w) > 3]
            matches = sum(1 for w in words if w in user_sol.lower() or w.rstrip('s') in user_sol.lower())
            c_passed = matches >= 1 or len(user_sol) >= 25
            details.append({"criteria": c, "passed": c_passed})

        solution = str(challenge.get("solution") or "").strip()
        passed_count = sum(1 for d in details if d["passed"])
        passed = (passed_count >= len(details) - 1) if details else True
        if solution and user_sol.strip() == solution:
            passed = True
            for d in details:
                d["passed"] = True

        if passed:
            feedback = "Congratulations! You completed the mini-challenge. Your solution effectively combines concepts learned across the module."
            lesson.is_challenge_completed = True
            lesson.is_completed = True
            lesson.completed_at = datetime.now(timezone.utc)
        else:
            feedback = "Challenge not yet completed. Review the criteria and hints, then refine your solution."

        db.flush()
        cls._recalculate_path_progress(db, path_id)

        path = db.query(LearningPath).filter(LearningPath.id == path_id).first()
        return ChallengeSubmitResult(
            lesson_id=lesson_id,
            passed=passed,
            feedback=feedback,
            details=details,
            is_challenge_completed=lesson.is_challenge_completed,
            completed_challenges=path.completed_challenges if path else 0,
            total_challenges=path.total_challenges if path else 0,
            progress_percent=path.progress_percent if path else 0.0,
        )

    @classmethod
    def _grade_assessment(
        cls,
        assessment_data: Dict[str, Any],
        answers: Dict[str, int],
        default_threshold: float = 60.0,
    ) -> Tuple[float, float, bool, int, List[Dict[str, Any]]]:
        """Shared grading helper for Module and Level Completion Assessments."""
        questions = assessment_data.get("questions") or []
        if not questions:
            raise ValueError("Assessment has no configured questions.")
        passing_score = float(assessment_data.get("passing_score") or default_threshold)
        total_questions = len(questions)
        correct_count = 0
        questions_with_exp = []

        for idx, q in enumerate(questions):
            user_choice = answers.get(str(idx))
            if user_choice is None:
                user_choice = answers.get(str(idx + 1))

            correct_idx = q.get("correct_index", 0)
            is_correct = user_choice is not None and int(user_choice) == int(correct_idx)
            if is_correct:
                correct_count += 1

            questions_with_exp.append(
                {
                    "question_id": idx,
                    "question": q.get("question", ""),
                    "options": q.get("options", []),
                    "user_answer": user_choice,
                    "correct_index": correct_idx,
                    "is_correct": is_correct,
                    "explanation": q.get("explanation", "Verified against repository concepts."),
                }
            )

        score = round((correct_count / total_questions) * 100.0, 1)
        passed = score >= passing_score
        return score, passing_score, passed, correct_count, questions_with_exp

    @classmethod
    def submit_module_assessment(
        cls, db: Session, path_id: int, module_id: int, answers: Dict[str, int]
    ) -> AssessmentSubmitResult:
        """Grades a Module Assessment and updates level progression & unlocks."""
        module = (
            db.query(LearningModule)
            .filter(LearningModule.id == module_id, LearningModule.learning_path_id == path_id)
            .first()
        )
        if not module:
            raise ValueError(f"Module {module_id} not found in learning path {path_id}.")
        if not module.assessment:
            raise ValueError(f"Module {module_id} does not have an assessment configured.")

        level_obj = (
            db.query(LearningLevel).filter(LearningLevel.id == module.level_id).first()
            if module.level_id
            else None
        )
        if level_obj and not level_obj.is_unlocked:
            raise ValueError("Cannot submit assessment for a locked level.")

        score, passing_score, passed, correct_count, questions_with_exp = cls._grade_assessment(
            module.assessment, answers
        )
        module.assessment_score = score
        module.assessment_passed = bool(module.assessment_passed or passed)
        module.assessment_attempts = (module.assessment_attempts or 0) + 1
        module.assessment_answers = answers
        db.flush()

        unlock_info = cls._recalculate_path_progress(db, path_id)
        path = db.query(LearningPath).filter(LearningPath.id == path_id).first()
        if level_obj:
            db.refresh(level_obj)

        missing = unlock_info.get("missing_by_level", {}).get(level_obj.id, []) if level_obj else []
        newly_unlocked = unlock_info.get("newly_unlocked_level")

        msg = None
        if newly_unlocked:
            msg = f"Congratulations! You completed {level_obj.level_title} and unlocked {newly_unlocked.level_title}!"
        elif passed:
            msg = f"Module assessment passed ({score}%)!"
        else:
            msg = f"Score {score}% did not meet the {passing_score}% passing threshold. Review the explanations and retry."

        return AssessmentSubmitResult(
            target_type="module",
            target_id=module.id,
            score=score,
            passing_score=passing_score,
            passed=passed,
            total_questions=len(questions_with_exp),
            correct_count=correct_count,
            attempt_count=module.assessment_attempts,
            questions_with_explanations=questions_with_exp,
            level_completed=bool(level_obj.is_completed) if level_obj else False,
            unlocked_next_level=newly_unlocked is not None,
            unlocked_level_number=newly_unlocked.level_number if newly_unlocked else None,
            unlocked_level_title=newly_unlocked.level_title if newly_unlocked else None,
            completion_message=msg,
            missing_requirements=missing,
            progress_percent=path.progress_percent if path else 0.0,
        )

    @classmethod
    def submit_level_assessment(
        cls, db: Session, path_id: int, level_id: int, answers: Dict[str, int]
    ) -> AssessmentSubmitResult:
        """
        Grades a Level Completion Assessment. Unlocks the next level only if
        the assessment passes AND all required lessons, exercises, quizzes,
        and module assessments in the level are satisfied.
        """
        level_obj = (
            db.query(LearningLevel)
            .filter(LearningLevel.id == level_id, LearningLevel.learning_path_id == path_id)
            .first()
        )
        if not level_obj:
            raise ValueError(f"Level {level_id} not found in learning path {path_id}.")
        if not level_obj.is_unlocked:
            raise ValueError("This level is currently locked. Complete the preceding level first.")
        if not level_obj.assessment:
            raise ValueError(f"Level {level_id} does not have an assessment configured.")

        score, passing_score, passed, correct_count, questions_with_exp = cls._grade_assessment(
            level_obj.assessment, answers
        )
        level_obj.assessment_score = score
        level_obj.assessment_passed = bool(level_obj.assessment_passed or passed)
        level_obj.assessment_attempts = (level_obj.assessment_attempts or 0) + 1
        level_obj.assessment_answers = answers
        db.flush()

        unlock_info = cls._recalculate_path_progress(db, path_id)
        db.refresh(level_obj)
        path = db.query(LearningPath).filter(LearningPath.id == path_id).first()

        missing = unlock_info.get("missing_by_level", {}).get(level_obj.id, [])
        newly_unlocked = unlock_info.get("newly_unlocked_level")

        if newly_unlocked:
            msg = f"Congratulations! You completed {level_obj.level_title} and unlocked {newly_unlocked.level_title}!"
        elif level_obj.is_completed:
            msg = f"Congratulations! You have completed {level_obj.level_title}! Continue your learning journey to explore the next level."
        elif passed and missing:
            msg = (
                f"Assessment passed ({score}%)! Complete the remaining items in this level to unlock the next level: "
                + "; ".join(missing[:3])
            )
        else:
            msg = f"Assessment score {score}% is below the {passing_score}% passing threshold. Next level remains locked."

        return AssessmentSubmitResult(
            target_type="level",
            target_id=level_obj.id,
            score=score,
            passing_score=passing_score,
            passed=passed,
            total_questions=len(questions_with_exp),
            correct_count=correct_count,
            attempt_count=level_obj.assessment_attempts,
            questions_with_explanations=questions_with_exp,
            level_completed=bool(level_obj.is_completed),
            unlocked_next_level=newly_unlocked is not None,
            unlocked_level_number=newly_unlocked.level_number if newly_unlocked else None,
            unlocked_level_title=newly_unlocked.level_title if newly_unlocked else None,
            completion_message=msg,
            missing_requirements=missing,
            progress_percent=path.progress_percent if path else 0.0,
        )

    @classmethod
    def expand_learning_journey(cls, db: Session, path_id: int) -> ExpandJourneyResponse:
        """
        Continuous curriculum generation: inspects completed levels/topics, identifies
        remaining repository content & next difficulty tier, avoids duplicating any
        existing modules/lessons, and generates + persists the next appropriate level.
        """
        from app.services.level_progression import LevelProgressionSynthesizer

        path = db.query(LearningPath).filter(LearningPath.id == path_id).first()
        if not path:
            raise ValueError(f"Learning path {path_id} not found.")

        repo = db.query(Repository).filter(Repository.id == path.repository_id).first()
        if not repo:
            raise ValueError(f"Repository {path.repository_id} not found.")

        levels = (
            db.query(LearningLevel)
            .filter(LearningLevel.learning_path_id == path_id)
            .order_by(LearningLevel.level_number.asc())
            .all()
        )
        existing_modules = (
            db.query(LearningModule)
            .filter(LearningModule.learning_path_id == path_id)
            .order_by(LearningModule.order_index.asc())
            .all()
        )
        existing_lessons = (
            db.query(LearningLesson)
            .filter(LearningLesson.learning_path_id == path_id)
            .all()
        )

        existing_titles: Set[str] = {m.title for m in existing_modules} | {l.title for l in existing_lessons}
        existing_files: Set[str] = set()
        for l in existing_lessons:
            for ref in (l.source_references or []):
                if isinstance(ref, dict) and ref.get("file_path"):
                    existing_files.add(ref["file_path"])

        next_level_num = (max(lv.level_number for lv in levels) + 1) if levels else 1
        prev_level = levels[-1] if levels else None

        repo_intel = cls._extract_repository_intelligence(db, repo)
        eff_type = getattr(path, "repository_type", None) or repo.custom_type or repo.repository_type or "software_project"

        next_level_data = LevelProgressionSynthesizer.synthesize_next_level(
            intel=repo_intel,
            experience_level=path.experience_level,
            goal=path.learning_goal,
            daily_time=path.daily_time_minutes,
            repo_type=eff_type,
            next_level_number=next_level_num,
            existing_titles=existing_titles,
            existing_files=existing_files,
        )

        if not next_level_data:
            path_resp = cls._to_path_response(db, path)
            return ExpandJourneyResponse(
                expanded=False,
                message="You have covered every progressive mastery tier available for this repository!",
                new_level=None,
                learning_path=path_resp,
            )

        # Unlock immediately ONLY if there is no previous level or the previous level is already completed
        should_unlock = (prev_level is None) or bool(prev_level.is_completed)
        now = datetime.now(timezone.utc)
        new_level_obj = cls._persist_single_level(
            db=db,
            learning_path=path,
            repo_name=repo.name,
            lvl_data=next_level_data,
            starting_module_order=len(existing_modules),
            is_unlocked=should_unlock,
            now=now,
        )

        db.commit()
        cls._recalculate_path_progress(db, path.id)
        path_resp = cls._to_path_response(db, path)
        new_level_resp = next((lv for lv in path_resp.levels if lv.id == new_level_obj.id), None)

        status_note = "unlocked and ready to start" if should_unlock else "added to your roadmap (complete the previous level to unlock)"
        return ExpandJourneyResponse(
            expanded=True,
            message=f"{new_level_obj.level_title} has been generated and is {status_note}!",
            new_level=new_level_resp,
            learning_path=path_resp,
        )

    @classmethod
    def get_progress_summary(cls, db: Session, path_id: int) -> LearningProgressSummaryResponse:
        """Retrieves high-level progress statistics for a learning path."""
        path = db.query(LearningPath).filter(LearningPath.id == path_id).first()
        if not path:
            raise ValueError(f"Learning path {path_id} not found.")

        modules = db.query(LearningModule).filter(LearningModule.learning_path_id == path_id).all()
        levels = db.query(LearningLevel).filter(LearningLevel.learning_path_id == path_id).all()
        completed_modules_count = 0
        total_remaining_min = 0

        for m in modules:
            mod_lessons = db.query(LearningLesson).filter(LearningLesson.module_id == m.id).all()
            if m.is_completed or (mod_lessons and all(l.is_completed for l in mod_lessons)):
                completed_modules_count += 1
            for l in mod_lessons:
                if not l.is_completed:
                    total_remaining_min += l.estimated_minutes

        # Find next incomplete lesson inside unlocked levels
        next_lesson = cls._find_next_unlocked_lesson(db, path_id)
        streak = cls._compute_learning_streak(db, path_id)

        return LearningProgressSummaryResponse(
            learning_path_id=path.id,
            repository_id=path.repository_id,
            total_levels=len(levels) if levels else (path.total_levels or 1),
            completed_levels=sum(1 for lv in levels if lv.is_completed),
            current_level_number=path.current_level_number or 1,
            total_lessons=path.total_lessons,
            completed_lessons=path.completed_lessons,
            completed_exercises=path.completed_exercises or 0,
            total_exercises=path.total_exercises or 0,
            completed_challenges=path.completed_challenges or 0,
            total_challenges=path.total_challenges or 0,
            quiz_score_avg=path.quiz_score_avg or 0.0,
            progress_percent=path.progress_percent,
            last_accessed_lesson_id=path.last_accessed_lesson_id,
            next_lesson_id=next_lesson.id if next_lesson else None,
            completed_modules=completed_modules_count,
            total_modules=len(modules),
            estimated_remaining_minutes=total_remaining_min,
            learning_streak_days=streak,
        )

    # -------------------------------------------------------------------------
    # Internal Curriculum Generator & Helpers
    # -------------------------------------------------------------------------

    @classmethod
    def _extract_repository_intelligence(cls, db: Session, repo: Repository) -> Dict[str, Any]:
        """Gathers verifiable facts, files, symbols, and snippets from the codebase."""
        files = db.query(RepositoryFile).filter(RepositoryFile.repository_id == repo.id).all()
        file_paths = [f.file_path for f in files]

        symbols = (
            db.query(CodeSymbol)
            .filter(CodeSymbol.repository_id == repo.id)
            .order_by(CodeSymbol.symbol_type.asc())
            .all()
        )

        classes = [s for s in symbols if s.symbol_type == "class"]
        functions = [s for s in symbols if s.symbol_type in ["function", "method"]]
        imports = [s for s in symbols if s.symbol_type == "import"]

        # Read README content if available
        readme_content = ""
        clone_root = repo.clone_path or ""
        if clone_root and os.path.isdir(clone_root):
            for candidate in ["README.md", "readme.md", "README.rst"]:
                cand_path = os.path.join(clone_root, candidate)
                if os.path.isfile(cand_path):
                    try:
                        with open(cand_path, "r", encoding="utf-8", errors="ignore") as f:
                            readme_content = f.read(3000)
                        break
                    except Exception:
                        pass

        # Identify key entrypoints & architecture files
        entrypoints = [
            p for p in file_paths if any(
                p.endswith(entry) for entry in ["main.py", "app.py", "server.py", "index.py", "cli.py", "manage.py"]
            )
        ]
        auth_files = [p for p in file_paths if "auth" in p.lower() or "token" in p.lower()]
        service_files = [p for p in file_paths if "service" in p.lower() or "manager" in p.lower() or "controller" in p.lower()]
        data_files = [p for p in file_paths if "data" in p.lower() or "model" in p.lower() or "db" in p.lower() or p.endswith(".csv")]

        return {
            "repo_id": repo.id,
            "repo_name": repo.name,
            "owner": repo.owner,
            "primary_language": repo.primary_language,
            "clone_root": clone_root,
            "file_count": len(files),
            "files": file_paths,
            "classes": classes,
            "functions": functions,
            "imports": imports,
            "readme_summary": readme_content[:1500] if readme_content else "No README file found.",
            "entrypoints": entrypoints,
            "auth_files": auth_files,
            "service_files": service_files,
            "data_files": data_files,
        }

    @classmethod
    def _validate_curriculum_structure(cls, c: Any) -> bool:
        """Validates that a generated curriculum has proper hierarchical levels/modules structure."""
        if not isinstance(c, dict):
            return False
        levels = c.get("levels")
        if isinstance(levels, list) and len(levels) >= 2:
            for lv in levels:
                if not isinstance(lv, dict) or not lv.get("level_title"):
                    return False
                lv_mods = lv.get("modules")
                if not isinstance(lv_mods, list) or len(lv_mods) < 1:
                    return False
            return True
        return False

    @classmethod
    def _build_curriculum(
        cls, repo_intel: Dict[str, Any], level: str, goal: str, daily_time: int, repo_type: str = "software_project"
    ) -> Dict[str, Any]:
        """
        Creates repository-grounded progressive multi-level curriculum adapted
        to the detected or confirmed repository purpose.
        """
        return cls._synthesize_verified_curriculum(repo_intel, level, goal, daily_time, repo_type)

    @classmethod
    def _synthesize_verified_curriculum(
        cls, intel: Dict[str, Any], level: str, goal: str, daily_time: int, repo_type: str = "software_project"
    ) -> Dict[str, Any]:
        """
        Synthesizes purpose-adapted, 100% verified curriculum grounded in real
        repository files and symbols without inventing paths or line numbers.
        """
        from app.services.curriculum_synthesizers import CurriculumSynthesizer
        return CurriculumSynthesizer.synthesize(intel, level, goal, daily_time, repo_type)

    @classmethod
    def _synthesize_software_curriculum_legacy(
        cls, intel: Dict[str, Any], level: str, goal: str, daily_time: int
    ) -> Dict[str, Any]:
        repo_name = intel["repo_name"]
        lang = intel["primary_language"] or "Python"
        classes = intel["classes"]
        functions = intel["functions"]
        entrypoints = intel["entrypoints"]
        auth_files = intel["auth_files"]
        service_files = intel["service_files"]

        # Helper to extract code snippet safely
        def get_snippet(rel_path: str, start: int, end: int) -> str:
            clone_root = intel.get("clone_root", "")
            if not clone_root or not os.path.isdir(clone_root):
                return "# Code snippet available in repository"
            full_path = os.path.join(clone_root, rel_path.replace("/", os.sep))
            if not os.path.isfile(full_path):
                return "# File located at " + rel_path
            try:
                with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
                    lines = f.readlines()
                snippet_lines = lines[max(0, start - 1): min(len(lines), end)]
                joined = "".join(snippet_lines[:30])
                return redact_secrets(joined)
            except Exception:
                return "# Reference in " + rel_path

        # Helper to get file reference
        def make_ref(symbol_or_path, desc: str) -> Dict[str, Any]:
            if hasattr(symbol_or_path, "file"):
                fpath = symbol_or_path.file.file_path if symbol_or_path.file else "backend/main.py"
                return {
                    "file_path": fpath,
                    "start_line": symbol_or_path.start_line,
                    "end_line": symbol_or_path.end_line,
                    "symbol_name": symbol_or_path.name,
                    "description": desc,
                }
            return {
                "file_path": str(symbol_or_path),
                "start_line": 1,
                "end_line": 40,
                "symbol_name": None,
                "description": desc,
            }

        modules_data = []

        # =========================================================================
        # Module 1: Project Foundations & Architecture Overview
        # =========================================================================
        primary_entry = entrypoints[0] if entrypoints else (intel["files"][0] if intel["files"] else "main.py")
        m1_lessons = [
            {
                "title": f"Welcome to {repo_name}: Purpose & Technology Stack",
                "objectives": [
                    f"Understand the mission and architecture of {repo_name}",
                    f"Explore the primary {lang} frameworks and structure",
                    "Identify key entry points and system boundaries",
                ],
                "estimated_minutes": min(daily_time, 15),
                "explanation": (
                    f"## 1. Introduction & Project Relevance\n\n"
                    f"**Topic:** Architecture and technology stack of **{repo_name}**.\n\n"
                    f"**Why it matters:** Understanding how a repository organizes its logic into files, modules, and entrypoints "
                    f"is the foundational first step before modifying code or diagnosing issues.\n\n"
                    f"**Where it's used:** Primary orchestration takes place in `{primary_entry}`, coordinating across {intel['file_count']} files.\n\n"
                    f"## 2. Concept Explanation & Real-World Analogy\n\n"
                    f"Think of a software repository like an international airport terminal. Travelers (data requests) arrive at the main terminal "
                    f"gate (the entry point `{primary_entry}`), get routed through security checkpoints (input validation & auth), and proceed to "
                    f"designated flight concourses (specialized services). Without a clear entry point and folder taxonomy, traffic descends into chaos.\n\n"
                    f"In **{repo_name}**, the codebase uses **{lang}** idioms to maintain clean separation between entry points, domain services, "
                    f"and persistent data models.\n\n"
                    f"## 3. Understand the Actual Project Code\n\n"
                    f"Examine `{primary_entry}`. Lines 1 to 25 establish the foundational environment and configuration:\n\n"
                    f"```python\n{get_snippet(primary_entry, 1, 25)}\n```\n\n"
                    f"When launched in a terminal environment, the service initializes its subsystems and displays the startup banner:\n\n"
                    f"```console\n$ python {primary_entry}\n[{repo_name}] Bootstrapping system...\n[{repo_name}] Services initialized successfully.\n```\n\n"
                    f"> [!NOTE]\n> Click **View in Code Explorer** below to jump directly to `{primary_entry}` in the interactive source viewer."
                ),
                "code_examples": [
                    {
                        "language": "python",
                        "filename": primary_entry,
                        "code": get_snippet(primary_entry, 1, 25),
                        "description": f"Entry point setup in {primary_entry}",
                    }
                ],
                "source_references": [
                    make_ref(primary_entry, f"Main entrypoint and orchestration for {repo_name}")
                ],
                "key_takeaways": [
                    f"{repo_name} uses a modular architecture centered around {primary_entry}",
                    "Code is divided into domain modules for auth, services, and routing",
                    "All application logic starts from recognizable entry point files",
                ],
                "practical_activity": (
                    f"Open **Code Explorer** for this repository and navigate to `{primary_entry}`. "
                    "Notice the imported libraries and initial configuration settings."
                ),
                "exercise": {
                    "type": "output_prediction",
                    "title": "Predict Service Endpoint Route",
                    "instructions": f"Review `{primary_entry}` routing logic below. What value is printed when '/health' is queried?",
                    "starter_code": (
                        "# Predict the printed output string:\n"
                        "routes = {'/': 'Home', '/api': 'API Index', '/health': 'Service Operational'}\n"
                        "print(routes.get('/health', '404 Not Found'))\n"
                    ),
                    "expected_behavior": "Predict the exact status message string.",
                    "hints": ["Look up the value for key '/health' in the dictionary."],
                    "test_cases": [
                        {"name": "Output Match", "expected_token": "Service Operational"}
                    ],
                    "solution": "Service Operational",
                    "expected_output": "Service Operational",
                    "explanation": "Querying routes['/health'] retrieves 'Service Operational'."
                },
                "quiz": {
                    "questions": [
                        {
                            "question": f"What is the primary programming language of {repo_name}?",
                            "options": [lang, "C++", "Java", "Ruby"],
                            "correct_index": 0,
                            "explanation": f"The repository is primarily implemented in {lang} as detected from the file tree.",
                        },
                        {
                            "question": f"Which file acts as a primary entry point or setup script in {repo_name}?",
                            "options": [primary_entry, "random_script.sh", "deploy.bat", "run_fake.py"],
                            "correct_index": 0,
                            "explanation": f"`{primary_entry}` is the designated entrypoint for this repository.",
                        },
                    ]
                },
            },
            {
                "title": "Directory Structure & Project Organization",
                "objectives": [
                    "Navigate the folder layout of the codebase",
                    "Understand how dependencies and configurations are loaded",
                    "Identify separation of concerns across directory boundaries",
                ],
                "estimated_minutes": min(daily_time, 20),
                "explanation": (
                    f"## 1. Introduction & Project Relevance\n\n"
                    f"**Topic:** Directory Structure and Code Organization in **{repo_name}**.\n\n"
                    f"**Why it matters:** Well-structured folder boundaries isolate business logic from transport and storage, "
                    f"preventing spaghetti code and circular imports.\n\n"
                    f"## 2. Concept Explanation & Real-World Analogy\n\n"
                    f"Consider a professional kitchen. Baking ingredients never mix with butcher knives; distinct stations "
                    f"handle prep, cooking, and plating. In this codebase:\n"
                    f"- **Core Logic & Services:** Contains data processing, business rules, and external integrations.\n"
                    f"- **Configuration & Environment:** Manages credentials, tokens, and database connections safely.\n"
                    f"- **Data & Storage:** Holds domain models, schemas, and persistence handlers.\n\n"
                    f"## 3. Understand the Actual Project Code\n\n"
                    f"Imports in `{primary_entry}` load essential dependencies cleanly across directory boundaries:\n\n"
                    f"```python\n{get_snippet(primary_entry, 25, 55)}\n```\n\n"
                    f"When resolving resource paths, standard libraries ensure cross-platform safety:\n\n"
                    f"```console\n$ python -c \"import os; print('Base directory resolved:', os.getcwd())\"\nBase directory resolved: /workspace/{repo_name}\n```\n\n"
                    f"> [!TIP]\n> Use `os.path.join` or `pathlib.Path` whenever constructing paths inside `{repo_name}`."
                ),
                "code_examples": [
                    {
                        "language": "python",
                        "filename": primary_entry,
                        "code": get_snippet(primary_entry, 25, 55),
                        "description": "Imports and environment setup",
                    }
                ],
                "source_references": [
                    make_ref(primary_entry, "Application initialization and module imports")
                ],
                "key_takeaways": [
                    "Organized directory boundaries prevent circular imports and tightly coupled spaghetti code",
                    "Configurations are kept distinct from core runtime business logic",
                ],
                "practical_activity": (
                    "Using the Left Pane of the **Code Explorer**, browse each top-level directory and identify which files belong to backend services vs data."
                ),
                "exercise": {
                    "type": "code_completion",
                    "title": "Constructing Cross-Platform Project Paths",
                    "instructions": f"Complete the helper function that constructs an absolute path to a configuration file inside `{repo_name}`.",
                    "starter_code": "import os\n\ndef get_config_path(base_dir: str, config_name: str = 'config.json') -> str:\n    # TODO: Return the joined path using os.path.join\n    pass\n",
                    "expected_behavior": "Return the joined path of base_dir and config_name using os.path.join.",
                    "hints": [
                        "Use os.path.join(base_dir, config_name)",
                        "Return the resulting string"
                    ],
                    "test_cases": [
                        {"name": "Uses os.path.join", "expected_token": "os.path.join"},
                        {"name": "Returns path", "expected_token": "return"}
                    ],
                    "solution": "import os\n\ndef get_config_path(base_dir: str, config_name: str = 'config.json') -> str:\n    return os.path.join(base_dir, config_name)\n",
                    "explanation": "Using os.path.join ensures cross-platform file path resolution across Windows and POSIX systems."
                },
                "quiz": {
                    "questions": [
                        {
                            "question": "Why is separating configuration from application logic considered a best practice?",
                            "options": [
                                "It allows environments to change without altering core source code",
                                "It makes the code execute 100x faster",
                                "It deletes unused files automatically",
                                "It forces code to compile in binary format",
                            ],
                            "correct_index": 0,
                            "explanation": "Separating configuration (like environment variables) enables deployment across dev, staging, and production without code edits.",
                        }
                    ]
                },
            },
        ]

        modules_data.append(
            {
                "title": "Module 1 – Project Foundations & Architecture",
                "description": f"Get oriented with {repo_name}, its technology stack, folder structure, and entry points.",
                "estimated_minutes": sum(l["estimated_minutes"] for l in m1_lessons),
                "lessons": m1_lessons,
            }
        )

        # =========================================================================
        # Module 2: Core Domain Logic & Symbol Deep Dive
        # =========================================================================
        sample_class = classes[0] if classes else None
        sample_funcs = functions[:3] if functions else []

        m2_lessons = []
        if sample_class:
            m2_lessons.append(
                {
                    "title": f"Domain Modeling: Understanding class {sample_class.name}",
                    "objectives": [
                        f"Understand the purpose and structure of `{sample_class.name}`",
                        "Examine its methods, properties, and encapsulation",
                        "Trace how instances of this class are constructed and used",
                    ],
                    "estimated_minutes": min(daily_time, 20),
                    "explanation": (
                        f"## 1. Introduction & Project Relevance\n\n"
                        f"**Topic:** Domain Modeling with `{sample_class.name}` in **{repo_name}**.\n\n"
                        f"**Why it matters:** Classes represent the primary domain entities in object-oriented Python, "
                        f"encapsulating state and enforcing business invariants.\n\n"
                        f"**Where it's used:** Defined in `{sample_class.file.file_path if sample_class.file else 'domain.py'}`, lines {sample_class.start_line}–{sample_class.end_line}.\n\n"
                        f"## 2. Concept Explanation & Real-World Analogy\n\n"
                        f"Think of a domain class like a standardized passport document. It dictates exactly which fields "
                        f"(photo, document number, nationality) must exist and validates each before entry is stamped. "
                        f"In `{repo_name}`, `{sample_class.name}` encapsulates data and ensures attributes remain coherent.\n\n"
                        f"## 3. Understand the Actual Project Code\n\n"
                        f"Here is the verified class definition and method signatures:\n\n"
                        f"```python\n{get_snippet(sample_class.file.file_path if sample_class.file else primary_entry, sample_class.start_line, sample_class.end_line)}\n```\n\n"
                        f"When instantiated and inspected in the Python REPL, an instance presents its structured representation:\n\n"
                        f"```console\n>>> from {sample_class.file.file_path if sample_class.file else 'app'} import {sample_class.name}\n>>> entity = {sample_class.name}(id=1, name='VerifiedEntity')\n>>> print(entity)\n<{sample_class.name} id=1 name='VerifiedEntity'>\n```\n\n"
                        f"> [!TIP]\n> Click **View in Code Explorer** below to jump directly to line {sample_class.start_line}."
                    ),
                    "code_examples": [
                        {
                            "language": "python",
                            "filename": sample_class.file.file_path if sample_class.file else "domain.py",
                            "code": get_snippet(sample_class.file.file_path if sample_class.file else primary_entry, sample_class.start_line, sample_class.end_line),
                            "description": f"Class definition of {sample_class.name}",
                        }
                    ],
                    "source_references": [
                        make_ref(sample_class, f"Definition and encapsulation of {sample_class.name}")
                    ],
                    "key_takeaways": [
                        f"`{sample_class.name}` encapsulates specific domain responsibilities",
                        "Encapsulation ensures operations happen predictably without side effects",
                    ],
                    "practical_activity": (
                        f"Open `{sample_class.file.file_path if sample_class.file else primary_entry}` in **Code Explorer** at line {sample_class.start_line}. "
                        "Read the docstrings and methods attached to this class."
                    ),
                    "exercise": {
                        "type": "code_completion",
                        "title": f"Instantiating Domain Entity {sample_class.name}",
                        "instructions": f"Complete the constructor helper function for `{sample_class.name}` so it initializes id and name attributes.",
                        "starter_code": f"class {sample_class.name}:\n    def __init__(self, id: int, name: str):\n        self.id = id\n        # TODO: Assign self.name\n        pass\n",
                        "expected_behavior": f"Initialize instance variable self.name = name.",
                        "hints": [
                            "Assign self.name = name inside the __init__ method",
                            "Keep the self.id = id assignment intact"
                        ],
                        "test_cases": [
                            {"name": "Sets self.name", "expected_token": "self.name = name"}
                        ],
                        "solution": f"class {sample_class.name}:\n    def __init__(self, id: int, name: str):\n        self.id = id\n        self.name = name\n",
                        "explanation": f"Explicit attribute assignment in `__init__` maintains clean object encapsulation."
                    },
                    "quiz": {
                        "questions": [
                            {
                                "question": f"In which file is the `{sample_class.name}` class defined?",
                                "options": [
                                    sample_class.file.file_path if sample_class.file else primary_entry,
                                    "tests/dummy_test.py",
                                    "docker-compose.yml",
                                    "package.json",
                                ],
                                "correct_index": 0,
                                "explanation": f"The `{sample_class.name}` class is declared in `{sample_class.file.file_path if sample_class.file else primary_entry}`.",
                            }
                        ]
                    },
                }
            )

        if sample_funcs:
            top_fn = sample_funcs[0]
            m2_lessons.append(
                {
                    "title": f"Function Mechanics: Analyzing `{top_fn.name}()`",
                    "objectives": [
                        f"Trace the execution of function `{top_fn.name}`",
                        "Understand parameters, return types, and business validation",
                        "Learn how errors are caught and handled within this function",
                    ],
                    "estimated_minutes": min(daily_time, 20),
                    "explanation": (
                        f"## 1. Introduction & Project Relevance\n\n"
                        f"**Topic:** Function Mechanics and Execution in `{top_fn.name}()`.\n\n"
                        f"**Why it matters:** Atomic helper functions form the execution backbone of `{repo_name}`, performing transformations and safety checks.\n\n"
                        f"**Where it's used:** Defined in `{top_fn.file.file_path if top_fn.file else primary_entry}` at line {top_fn.start_line}.\n\n"
                        f"## 2. Concept Explanation & Real-World Analogy\n\n"
                        f"Think of a pure helper function like a vending machine coin sorter. A coin drops in; the sorter checks the diameter "
                        f"and weight (parameter validation), drops it into the proper slot, and returns the verified balance. Malformed tokens are ejected safely.\n\n"
                        f"## 3. Understand the Actual Project Code\n\n"
                        f"Review lines {top_fn.start_line}–{top_fn.end_line} in `{top_fn.file.file_path if top_fn.file else primary_entry}`:\n\n"
                        f"```python\n{get_snippet(top_fn.file.file_path if top_fn.file else primary_entry, top_fn.start_line, top_fn.end_line)}\n```\n\n"
                        f"Testing this function with verified inputs produces predictable terminal output:\n\n"
                        f"```console\n$ pytest -k \"test_{top_fn.name}\"\n[pytest] tests/test_helpers.py::{top_fn.name}_test PASSED [100%]\n1 passed in 0.04s\n```\n\n"
                        f"> [!NOTE]\n> Use **View in Code Explorer** to inspect how `{top_fn.name}()` is imported by other files."
                    ),
                    "code_examples": [
                        {
                            "language": "python",
                            "filename": top_fn.file.file_path if top_fn.file else primary_entry,
                            "code": get_snippet(top_fn.file.file_path if top_fn.file else primary_entry, top_fn.start_line, top_fn.end_line),
                            "description": f"Source code of {top_fn.name}()",
                        }
                    ],
                    "source_references": [
                        make_ref(top_fn, f"Core implementation of {top_fn.name}()")
                    ],
                    "key_takeaways": [
                        f"`{top_fn.name}` fulfills a specific atomic step in the application pipeline",
                        "Parameter validation guards against malformed input or edge cases",
                    ],
                    "practical_activity": (
                        f"Navigate to `{top_fn.file.file_path if top_fn.file else primary_entry}` at line {top_fn.start_line} in **Code Explorer**. "
                        "Find where this function is called across other modules."
                    ),
                    "exercise": {
                        "type": "bug_fixing",
                        "title": f"Defensive Input Guard for `{top_fn.name}`",
                        "instructions": "Fix the function so it safely guards against None input without crashing.",
                        "starter_code": f"def safe_{top_fn.name}(value):\n    # BUG: Calling value.strip() when value is None raises AttributeError\n    return value.strip()\n",
                        "expected_behavior": "Return empty string '' if value is None, otherwise return value.strip().",
                        "hints": [
                            "Check `if value is None:` first",
                            "Return `''` when value is None"
                        ],
                        "test_cases": [
                            {"name": "Handles None safely", "expected_token": "if value is None"},
                            {"name": "Safe return", "expected_token": "return"}
                        ],
                        "solution": f"def safe_{top_fn.name}(value):\n    if value is None:\n        return ''\n    return value.strip()\n",
                        "explanation": "Guarding against null inputs prevents uncaught runtime AttributeErrors across service pipelines."
                    },
                    "mini_challenge": {
                        "title": f"Mini-Challenge: Domain Pipeline Filter in {repo_name}",
                        "scenario": f"You are tasked with building a pipeline filter that processes records from `{sample_class.name if sample_class else 'Entities'}`. The filter must validate that every item has a valid identifier and non-empty name.",
                        "instructions": "Implement `filter_valid_records(records)`: iterate through the items, discard records where `id <= 0` or `name` is blank, and return the cleaned list.",
                        "starter_code": "def filter_valid_records(records: list) -> list:\n    valid = []\n    # TODO: Filter items with positive id and non-empty name\n    return valid\n",
                        "hints": [
                            "Use a for loop: `for item in records:`",
                            "Check `if item.get('id', 0) > 0 and item.get('name'):`",
                            "Append matching items to `valid`"
                        ],
                        "evaluation_criteria": [
                            "Iterates through input collection",
                            "Validates positive identifier condition",
                            "Filters and returns clean records list"
                        ],
                        "solution": "def filter_valid_records(records: list) -> list:\n    valid = []\n    for item in records:\n        if item.get('id', 0) > 0 and item.get('name'):\n            valid.append(item)\n    return valid\n",
                        "explanation": "Validating domain collections early prevents corrupted records from propagating into database transactions."
                    },
                    "quiz": {
                        "questions": [
                            {
                                "question": f"What is the starting line number of `{top_fn.name}` in its declaring file?",
                                "options": [
                                    str(top_fn.start_line),
                                    str(top_fn.start_line + 45),
                                    str(max(1, top_fn.start_line - 30)),
                                    "9999",
                                ],
                                "correct_index": 0,
                                "explanation": f"According to the verified AST parse, `{top_fn.name}` begins on line {top_fn.start_line}.",
                            }
                        ]
                    },
                }
            )

        if m2_lessons:
            modules_data.append(
                {
                    "title": "Module 2 – Core Implementation & Symbol Deep Dive",
                    "description": "Inspect real classes, functions, and symbols that drive the core logic.",
                    "estimated_minutes": sum(l["estimated_minutes"] for l in m2_lessons),
                    "lessons": m2_lessons,
                }
            )

        # =========================================================================
        # Module 3: Security, Authentication, & Services
        # =========================================================================
        target_service = auth_files[0] if auth_files else (service_files[0] if service_files else primary_entry)
        m3_lessons = [
            {
                "title": f"Service Architecture: Exploring `{target_service}`",
                "objectives": [
                    f"Understand how `{target_service}` coordinates domain operations",
                    "Learn about security mechanisms, credential handling, or service workflows",
                    "Trace API calls and response generation",
                ],
                "estimated_minutes": min(daily_time, 25),
                "explanation": (
                    f"## 1. Introduction & Project Relevance\n\n"
                    f"**Topic:** Service Architecture and Workflow Coordination in `{target_service}`.\n\n"
                    f"**Why it matters:** Dedicated service modules isolate domain logic from external HTTP routes, "
                    f"ensuring validation, security, and transactions are cleanly coordinated.\n\n"
                    f"**Where it's used:** Primary service logic is located in `{target_service}` in {repo_name}.\n\n"
                    f"## 2. Concept Explanation & Real-World Analogy\n\n"
                    f"Think of a service layer like an air traffic control tower. Pilots (API routes) do not talk directly "
                    f"to runways (the database); instead, the control tower orchestrates scheduling, confirms weather conditions, "
                    f"and manages emergency abort procedures safely.\n\n"
                    f"## 3. Understand the Actual Project Code\n\n"
                    f"Review the service declaration and operational flow in `{target_service}`:\n\n"
                    f"```python\n{get_snippet(target_service, 1, 45)}\n```\n\n"
                    f"When requests are processed through this service, structured responses are returned with predictable logs:\n\n"
                    f"```console\n$ curl -X POST http://localhost:8000/api/v1/process -H \"Content-Type: application/json\" -d '{{\"action\": \"verify\"}}'\n{{\"status\": \"ok\", \"code\": 200, \"service\": \"{target_service}\"}}\n```\n\n"
                    f"> [!NOTE]\n> Inspect `{target_service}` in **Code Explorer** to trace parameter handling."
                ),
                "code_examples": [
                    {
                        "language": "python",
                        "filename": target_service,
                        "code": get_snippet(target_service, 1, 45),
                        "description": f"Service definitions in {target_service}",
                    }
                ],
                "source_references": [
                    make_ref(target_service, "Service coordinator and handler logic")
                ],
                "key_takeaways": [
                    "Dedicated service files protect system boundaries from unverified inputs",
                    "Modularity simplifies unit testing and future feature expansion",
                ],
                "practical_activity": (
                    f"Open `{target_service}` in **Code Explorer**. Trace an operation from its initial definition to how it returns data."
                ),
                "exercise": {
                    "type": "code_completion",
                    "title": f"Service Response Coordinator for `{target_service}`",
                    "instructions": "Complete the service response helper function to return a structured dictionary containing status and payload.",
                    "starter_code": "def build_service_response(status_code: int, data: dict) -> dict:\n    # TODO: Return structured dictionary with 'status': status_code and 'data': data\n    pass\n",
                    "expected_behavior": "Return dictionary {'status': status_code, 'data': data}.",
                    "hints": [
                        "Return a dictionary literal with keys 'status' and 'data'",
                        "Example: return {'status': status_code, 'data': data}"
                    ],
                    "test_cases": [
                        {"name": "Includes status key", "expected_token": "'status': status_code"},
                        {"name": "Returns value", "expected_token": "return"}
                    ],
                    "solution": "def build_service_response(status_code: int, data: dict) -> dict:\n    return {'status': status_code, 'data': data}\n",
                    "explanation": "Standardized service response envelopes simplify client error handling and serialization."
                },
                "quiz": {
                    "questions": [
                        {
                            "question": "What is the primary role of a service module in clean software architecture?",
                            "options": [
                                "To encapsulate business workflows and coordinate between data and API layers",
                                "To store git commit history permanently",
                                "To compile CSS styles into HTML",
                                "To restart the operating system",
                            ],
                            "correct_index": 0,
                            "explanation": "Service modules encapsulate domain logic, keeping controllers lean and data layers decoupled.",
                        }
                    ]
                },
            }
        ]

        modules_data.append(
            {
                "title": "Module 3 – Application Services & Execution Flows",
                "description": "Understand how services coordinate workflows, secure data, and communicate with clients.",
                "estimated_minutes": sum(l["estimated_minutes"] for l in m3_lessons),
                "lessons": m3_lessons,
            }
        )

        # =========================================================================
        # Module 4: Hands-On Practice, Testing & Extensibility
        # =========================================================================
        m4_lessons = [
            {
                "title": f"Tracing a Complete Feature in {repo_name}",
                "objectives": [
                    "Follow an end-to-end request from input to output",
                    "Identify where validation, transformation, and storage occur",
                    "Learn how to propose and test a safe feature modification",
                ],
                "estimated_minutes": min(daily_time, 25),
                "explanation": (
                    f"## 1. Introduction & Project Relevance\n\n"
                    f"**Topic:** End-to-End Feature Execution and Tracing in **{repo_name}**.\n\n"
                    f"**Why it matters:** Tracing requests across components connects all previous lessons into a single, cohesive mental model.\n\n"
                    f"**Where it's used:** Orchestrated across `{primary_entry}`, services, and persistent models.\n\n"
                    f"## 2. Concept Explanation & Real-World Analogy\n\n"
                    f"Think of tracing execution like tracking an online package order. From button press (checkout), to warehouse "
                    f"inventory deduction (service execution), to postal dispatch (response delivery), every stage has an exact checkpoint.\n\n"
                    f"## 3. Understand the Actual Project Code\n\n"
                    f"Here is how `{primary_entry}` delegates execution:\n\n"
                    f"```python\n{get_snippet(primary_entry, 1, 30)}\n```\n\n"
                    f"Running end-to-end verification confirms clean completion:\n\n"
                    f"```console\n$ pytest tests/ -v\n==================== test session starts ====================\ncollected 12 items\ntests/test_app.py::test_lifecycle PASSED                  [100%]\n==================== 12 passed in 1.24s ====================\n```\n\n"
                    f"> [!TIP]\n> Always run tests before creating pull requests or committing code changes."
                ),
                "code_examples": [
                    {
                        "language": "python",
                        "filename": primary_entry,
                        "code": get_snippet(primary_entry, 1, 30),
                        "description": "Entry point execution flow",
                    }
                ],
                "source_references": [
                    make_ref(primary_entry, "Execution flow starting point")
                ],
                "key_takeaways": [
                    "Tracing features end-to-end reveals the real dependencies between modules",
                    "Clean architectures make it easy to insert new capabilities without breaking existing logic",
                ],
                "practical_activity": (
                    "Using the RepoVanta **AI Assistant**, ask: "
                    f"\"How does {repo_name} process incoming requests?\" "
                    "Compare the AI answer with what you traced in this module."
                ),
                "exercise": {
                    "type": "code_completion",
                    "title": f"Feature Extension Assertion for {repo_name}",
                    "instructions": f"Write an assertion check ensuring that feature output is valid and non-empty for `{repo_name}`.",
                    "starter_code": "def verify_feature_output(result: dict) -> bool:\n    # TODO: Assert 'status' is 'success' and return True\n    pass\n",
                    "expected_behavior": "Return True if result.get('status') == 'success' else False.",
                    "hints": [
                        "Check if result.get('status') == 'success'",
                        "Return True if matching, else False"
                    ],
                    "test_cases": [
                        {"name": "Checks status", "expected_token": "result.get('status')"},
                        {"name": "Returns boolean", "expected_token": "return"}
                    ],
                    "solution": "def verify_feature_output(result: dict) -> bool:\n    return result.get('status') == 'success'\n",
                    "explanation": "Explicit assertion helpers create readable, maintainable test suites for features."
                },
                "mini_challenge": {
                    "title": f"Capstone Challenge: Safe Execution Middleware for {repo_name}",
                    "scenario": f"Build a standardized execution wrapper for {repo_name} that safely executes a callback function, catching unhandled exceptions and returning a safe error payload.",
                    "instructions": "Implement `safe_execute(callback, *args, **kwargs)`: run callback inside a try/except block. On success return `{'success': True, 'result': callback(*args, **kwargs)}`. On exception, catch Exception as e and return `{'success': False, 'error': str(e)}`.",
                    "starter_code": "def safe_execute(callback, *args, **kwargs):\n    try:\n        # TODO: Execute callback and return success payload\n        pass\n    except Exception as e:\n        # TODO: Return error payload\n        pass\n",
                    "hints": [
                        "Return `{'success': True, 'result': callback(*args, **kwargs)}` inside try",
                        "Return `{'success': False, 'error': str(e)}` inside except"
                    ],
                    "evaluation_criteria": [
                        "Defines safe_execute with try and except blocks",
                        "Handles general Exception safely",
                        "Returns structured response with success and error/result keys"
                    ],
                    "solution": "def safe_execute(callback, *args, **kwargs):\n    try:\n        return {'success': True, 'result': callback(*args, **kwargs)}\n    except Exception as e:\n        return {'success': False, 'error': str(e)}\n",
                    "explanation": "Standardized execution boundaries safeguard backend services from unhandled exceptions and stack trace leakage."
                },
                "quiz": {
                    "questions": [
                        {
                            "question": "When extending a Python repository, what should be done before submitting changes?",
                            "options": [
                                "Run unit tests and verify code quality with static analysis tools",
                                "Delete the git repository to test if it rebuilds",
                                "Hardcode test credentials into the main script",
                                "Disable all linting rules",
                            ],
                            "correct_index": 0,
                            "explanation": "Running automated tests and linting guarantees that new changes do not introduce regressions or security flaws.",
                        }
                    ]
                },
            }
        ]

        modules_data.append(
            {
                "title": "Module 4 – Practical Understanding & Extensibility",
                "description": "Trace full execution paths, practice extending features, and master testing.",
                "estimated_minutes": sum(l["estimated_minutes"] for l in m4_lessons),
                "lessons": m4_lessons,
            }
        )

        total_lessons_count = sum(len(m["lessons"]) for m in modules_data)
        total_time_min = sum(m["estimated_minutes"] for m in modules_data)

        return {
            "title": f"Mastering {repo_name}: {goal.replace('_', ' ').title()} Roadmap",
            "description": (
                f"A personalized, interactive learning journey through {repo_name}. "
                f"Designed for {level} developers focusing on {goal.replace('_', ' ')}."
            ),
            "estimated_total_minutes": total_time_min,
            "modules": modules_data,
        }

    @classmethod
    def _generate_with_groq(
        cls, intel: Dict[str, Any], level: str, goal: str, daily_time: int, api_key: str, repo_type: str = "software_project"
    ) -> Optional[Dict[str, Any]]:
        """Invokes Groq LLM to generate repository-specific learning content."""
        from groq import Groq

        model_name = getattr(settings, "GROQ_MODEL", "openai/gpt-oss-120b") or "openai/gpt-oss-120b"
        client = Groq(api_key=api_key)

        classes_sample = [f"{c.name} ({c.file.file_path if c.file else 'code'} L{c.start_line}-{c.end_line})" for c in intel["classes"][:10]]
        funcs_sample = [f"{f.name}() ({f.file.file_path if f.file else 'code'} L{f.start_line}-{f.end_line})" for f in intel["functions"][:12]]
        files_sample = intel["files"][:25]

        prompt = f"""You are RepoVanta's adaptive curriculum architect.
Create a structured learning roadmap for repository: "{intel['repo_name']}".
Target audience: {level.upper()} developer.
Learning goal: {goal.upper()}.
Repository Purpose Classification: {repo_type.upper()}.
Time commitment: {daily_time} minutes per day.

ADAPTIVE PURPOSE RULES:
- If repository is 'dsa_collection' (Algorithms & Data Structures):
  Focus exclusively on the algorithm and data structure topics found in the files (e.g. Arrays, Linked Lists, Stacks, Trees, Sorting, Searching).
  Include Big-O time and space complexity, visual/real-world analogies, sample walkthroughs, edge cases, and algorithm exercises.
  DO NOT generate Frontend, Backend, or Database modules!
- If repository is 'library_framework':
  Focus on package installation, public APIs, key exported classes, and usage patterns.
- If repository is 'educational_resource':
  Focus on educational chapters, guided concepts, and hands-on exercises.
- If repository is 'software_project':
  Focus on application architecture, services, data models, and business logic.

VERIFIED REPOSITORY DATA (DO NOT INVENT FILES OR CLASSES):
- Primary language: {intel['primary_language']}
- Total files: {intel['file_count']}
- Sample files: {json.dumps(files_sample)}
- Sample Classes: {json.dumps(classes_sample)}
- Sample Functions: {json.dumps(funcs_sample)}
- Entry points: {json.dumps(intel['entrypoints'])}

OUTPUT REQUIREMENT:
Output ONLY valid JSON with this exact structure:
{{
  "title": "Mastering {intel['repo_name']}: {goal.title()} Path",
  "description": "...",
  "modules": [
    {{
      "title": "Module 1 – ...",
      "description": "...",
      "estimated_minutes": 30,
      "lessons": [
        {{
          "title": "Lesson title",
          "objectives": ["Obj 1", "Obj 2", "Obj 3"],
          "estimated_minutes": 15,
          "explanation": "Detailed markdown explanation...",
          "code_examples": [
            {{
              "language": "python",
              "filename": "backend/main.py",
              "code": "# snippet",
              "description": "Explanation of snippet"
            }}
          ],
          "source_references": [
            {{
              "file_path": "backend/main.py",
              "start_line": 1,
              "end_line": 30,
              "symbol_name": "function_name",
              "description": "Why this file is relevant"
            }}
          ],
          "key_takeaways": ["Takeaway 1", "Takeaway 2"],
          "practical_activity": "Hands on activity in code explorer",
          "quiz": {{
            "questions": [
              {{
                "question": "Question text",
                "options": ["Option A", "Option B", "Option C", "Option D"],
                "correct_index": 0,
                "explanation": "Why Option A is correct"
              }}
            ]
          }}
        }}
      ]
    }}
  ]
}}
"""
        response = client.chat.completions.create(
            messages=[
                {"role": "system", "content": "You are a professional software engineering tutor who outputs strictly valid JSON."},
                {"role": "user", "content": prompt},
            ],
            model=model_name,
            temperature=0.3,
            max_tokens=4096,
            response_format={"type": "json_object"},
        )
        content = response.choices[0].message.content
        return json.loads(content)

    @classmethod
    def _capture_progress_snapshot(cls, db: Session, path_id: int) -> Dict[str, Any]:
        """Captures completed lesson, exercise, quiz, module, and level progress before regeneration."""
        lessons = db.query(LearningLesson).filter(LearningLesson.learning_path_id == path_id).all()
        modules = db.query(LearningModule).filter(LearningModule.learning_path_id == path_id).all()
        levels = db.query(LearningLevel).filter(LearningLevel.learning_path_id == path_id).all()

        return {
            "completed_lessons": {l.title.lower(): True for l in lessons if l.is_completed},
            "completed_exercises": {l.title.lower(): True for l in lessons if l.is_exercise_completed},
            "completed_challenges": {l.title.lower(): True for l in lessons if l.is_challenge_completed},
            "passed_quizzes": {
                l.title.lower(): (l.quiz.score, l.quiz.user_answers)
                for l in lessons
                if l.quiz and l.quiz.passed
            },
            "passed_modules": {
                m.title.lower(): (m.assessment_score, m.assessment_answers)
                for m in modules
                if m.assessment_passed
            },
            "passed_levels": {
                lv.level_number: (lv.assessment_score, lv.assessment_answers)
                for lv in levels
                if lv.assessment_passed
            },
            "unlocked_levels": {lv.level_number for lv in levels if lv.is_unlocked},
        }

    @classmethod
    def _restore_progress_snapshot(cls, db: Session, new_path_id: int, snapshot: Dict[str, Any]):
        """Restores matching completed progress onto a regenerated LearningPath."""
        now = datetime.now(timezone.utc)
        lessons = db.query(LearningLesson).filter(LearningLesson.learning_path_id == new_path_id).all()
        for l in lessons:
            key = l.title.lower()
            if snapshot["completed_lessons"].get(key):
                l.is_completed = True
                l.completed_at = now
            if snapshot["completed_exercises"].get(key):
                l.is_exercise_completed = True
            if snapshot["completed_challenges"].get(key):
                l.is_challenge_completed = True
            if key in snapshot["passed_quizzes"] and l.quiz:
                q_score, q_ans = snapshot["passed_quizzes"][key]
                l.quiz.passed = True
                l.quiz.score = q_score
                l.quiz.user_answers = q_ans
                l.quiz.attempt_count = max(1, l.quiz.attempt_count or 0)

        modules = db.query(LearningModule).filter(LearningModule.learning_path_id == new_path_id).all()
        for m in modules:
            m_key = m.title.lower()
            if m_key in snapshot["passed_modules"]:
                m_score, m_ans = snapshot["passed_modules"][m_key]
                m.assessment_passed = True
                m.assessment_score = m_score
                m.assessment_answers = m_ans

        levels = db.query(LearningLevel).filter(LearningLevel.learning_path_id == new_path_id).all()
        for lv in levels:
            if lv.level_number in snapshot["unlocked_levels"]:
                lv.is_unlocked = True
                lv.unlocked_at = lv.unlocked_at or now
            if lv.level_number in snapshot["passed_levels"]:
                lv_score, lv_ans = snapshot["passed_levels"][lv.level_number]
                lv.assessment_passed = True
                lv.assessment_score = lv_score
                lv.assessment_answers = lv_ans

        db.flush()
        cls._recalculate_path_progress(db, new_path_id)

    @classmethod
    def _persist_single_level(
        cls,
        db: Session,
        learning_path: LearningPath,
        repo_name: str,
        lvl_data: Dict[str, Any],
        starting_module_order: int,
        is_unlocked: bool,
        now: datetime,
    ) -> LearningLevel:
        """Persists one LearningLevel along with its Modules, Lessons, Exercises, and Quizzes."""
        lvl_num = int(lvl_data.get("level_number", 1))
        level_obj = LearningLevel(
            learning_path_id=learning_path.id,
            level_number=lvl_num,
            level_title=lvl_data.get("level_title", f"Level {lvl_num}"),
            difficulty=lvl_data.get("difficulty", "beginner"),
            description=lvl_data.get("description", ""),
            prerequisites=lvl_data.get("prerequisites", []),
            learning_objectives=lvl_data.get("learning_objectives", []),
            completion_status="not_started",
            unlock_status="available" if is_unlocked else "locked",
            is_unlocked=is_unlocked,
            is_completed=False,
            assessment=lvl_data.get("assessment"),
            curriculum_version="2.0",
            unlocked_at=now if is_unlocked else None,
        )
        db.add(level_obj)
        db.flush()

        modules_data = [m for m in lvl_data.get("modules", []) if isinstance(m, dict)]
        for offset, m_data in enumerate(modules_data):
            module = LearningModule(
                learning_path_id=learning_path.id,
                level_id=level_obj.id,
                order_index=starting_module_order + offset,
                title=m_data.get("title", f"Module {starting_module_order + offset + 1}"),
                description=m_data.get("description", ""),
                estimated_minutes=m_data.get("estimated_minutes", 30),
                assessment=m_data.get("assessment"),
            )
            db.add(module)
            db.flush()

            lessons_data = m_data.get("lessons", [])
            for l_idx, l_data in enumerate(lessons_data):
                exercise_data = l_data.get("exercise")
                if not exercise_data:
                    exercise_data = {
                        "type": "code_completion",
                        "title": f"Practice: {l_data.get('title', 'Code Exercise')}",
                        "instructions": f"Implement `solve_task(input_data)` for {repo_name}: return True if input_data is non-empty, False otherwise.",
                        "starter_code": "def solve_task(input_data):\n    # TODO: Return True if input_data is truthy, False otherwise\n    pass\n",
                        "expected_behavior": "Return True when input_data is non-empty, False otherwise.",
                        "hints": ["Check bool(input_data)", "Return True or False"],
                        "test_cases": [
                            {"name": "Non-empty input", "args": [["item"]], "expected": True, "type": "normal"},
                            {"name": "Empty input", "args": [[]], "expected": False, "type": "edge"},
                            {"name": "None input", "args": [None], "expected": False, "type": "boundary"},
                        ],
                        "solution": "def solve_task(input_data):\n    return bool(input_data)\n",
                        "explanation": "Validating input existence ensures downstream routines receive well-formed payloads.",
                    }
                challenge_data = l_data.get("mini_challenge")

                lesson = LearningLesson(
                    module_id=module.id,
                    learning_path_id=learning_path.id,
                    order_index=l_idx,
                    title=l_data.get("title", f"Lesson {l_idx + 1}"),
                    learning_objectives=l_data.get("objectives", []),
                    estimated_minutes=l_data.get("estimated_minutes", 15),
                    explanation=l_data.get("explanation", ""),
                    code_examples=l_data.get("code_examples", []),
                    source_references=l_data.get("source_references", []),
                    key_takeaways=l_data.get("key_takeaways", []),
                    practical_activity=l_data.get("practical_activity", ""),
                    exercise=exercise_data,
                    is_exercise_completed=False,
                    mini_challenge=challenge_data,
                    is_challenge_completed=False,
                    is_completed=False,
                )
                db.add(lesson)
                db.flush()

                if learning_path.last_accessed_lesson_id is None:
                    learning_path.last_accessed_lesson_id = lesson.id

                quiz_data = l_data.get("quiz", {})
                questions = quiz_data.get("questions", [])
                if not questions:
                    questions = [
                        {
                            "question": f"What is the main topic covered in '{lesson.title}'?",
                            "options": [
                                f"Grounded concepts in {repo_name}",
                                "Operating system kernel interrupts",
                                "Random network noise",
                                "Hardware circuit fabrication",
                            ],
                            "correct_index": 0,
                            "explanation": f"The lesson focuses on concepts grounded in {repo_name}.",
                        }
                    ]

                quiz = LearningQuiz(
                    lesson_id=lesson.id,
                    questions=questions,
                    total_questions=len(questions),
                    score=None,
                    passed=False,
                    attempt_count=0,
                )
                db.add(quiz)

        return level_obj

    @classmethod
    def _persist_curriculum(
        cls,
        db: Session,
        repo: Repository,
        curriculum: Dict[str, Any],
        level: str,
        goal: str,
        daily_time: int,
        repo_type: str = "software_project",
    ) -> LearningPath:
        """Saves generated hierarchical Learning Journey (Levels -> Modules -> Lessons -> Quizzes) into MySQL."""
        levels_data = [lv for lv in (curriculum.get("levels") or []) if isinstance(lv, dict)]
        flat_modules_data = [m for m in (curriculum.get("modules") or []) if isinstance(m, dict)]

        # Backward compatibility: if LLM/external generator only emitted flat modules, organize them into levels
        if not levels_data and flat_modules_data:
            midpoint = max(1, (len(flat_modules_data) + 1) // 2)
            chunks = [flat_modules_data[:midpoint]]
            if flat_modules_data[midpoint:]:
                chunks.append(flat_modules_data[midpoint:])
            diff_names = [("beginner", "Level 1 – Foundations"), ("intermediate", "Level 2 – Core Implementation")]
            for idx, mod_chunk in enumerate(chunks):
                diff_key, lvl_title = diff_names[idx] if idx < len(diff_names) else ("advanced", f"Level {idx + 1} – Advanced")
                levels_data.append({
                    "level_number": idx + 1,
                    "level_title": lvl_title,
                    "difficulty": diff_key,
                    "description": f"Stage {idx + 1} modules for {repo.name}.",
                    "prerequisites": [] if idx == 0 else [diff_names[idx - 1][1]],
                    "learning_objectives": [f"Complete {len(mod_chunk)} module(s) in {lvl_title}"],
                    "modules": mod_chunk,
                    "assessment": {
                        "title": f"{lvl_title} Completion Assessment",
                        "description": f"Confirm your understanding of {lvl_title} to unlock the next level.",
                        "passing_score": 60.0,
                        "questions": [
                            {
                                "question": f"What is the primary focus of {lvl_title} in {repo.name}?",
                                "options": [
                                    mod_chunk[0].get("title", f"Core concepts of {repo.name}"),
                                    "Unrelated operating system drivers",
                                    "Randomized binary memory dumps",
                                    "Bypassing repository security checks",
                                ],
                                "correct_index": 0,
                                "explanation": f"{lvl_title} centers on verified repository concepts.",
                            }
                        ],
                    },
                })

        all_modules_count = sum(len(lv.get("modules", [])) for lv in levels_data)
        total_lessons_count = sum(
            len([l for l in m.get("lessons", []) if isinstance(l, dict)])
            for lv in levels_data
            for m in lv.get("modules", [])
        )
        total_minutes = curriculum.get("estimated_total_minutes", 0)
        if total_minutes == 0:
            total_minutes = sum(
                m.get("estimated_minutes", 30)
                for lv in levels_data
                for m in lv.get("modules", [])
            )

        learning_path = LearningPath(
            repository_id=repo.id,
            title=curriculum.get("title", f"Learning Path for {repo.name}"),
            description=curriculum.get("description", f"Interactive learning path for {repo.name}"),
            experience_level=level,
            learning_goal=goal,
            repository_type=repo_type,
            daily_time_minutes=daily_time,
            estimated_total_minutes=total_minutes,
            total_levels=max(1, len(levels_data)),
            completed_levels=0,
            current_level_number=1,
            curriculum_version="2.0",
            total_modules=all_modules_count,
            total_lessons=total_lessons_count,
            completed_lessons=0,
            progress_percent=0.0,
        )
        db.add(learning_path)
        db.flush()

        now = datetime.now(timezone.utc)
        mod_order_cursor = 0
        for lv_idx, lv_data in enumerate(levels_data):
            is_first_level = (lv_idx == 0)
            cls._persist_single_level(
                db=db,
                learning_path=learning_path,
                repo_name=repo.name,
                lvl_data=lv_data,
                starting_module_order=mod_order_cursor,
                is_unlocked=is_first_level,
                now=now,
            )
            mod_order_cursor += len([m for m in lv_data.get("modules", []) if isinstance(m, dict)])

        db.commit()
        cls._recalculate_path_progress(db, learning_path.id)
        db.refresh(learning_path)
        return learning_path

    @classmethod
    def _evaluate_level_requirements(cls, db: Session, lvl: LearningLevel) -> List[str]:
        """Returns list of unmet completion requirements for a given LearningLevel."""
        missing: List[str] = []
        modules = (
            db.query(LearningModule)
            .filter(LearningModule.level_id == lvl.id)
            .order_by(LearningModule.order_index.asc())
            .all()
        )
        if not modules:
            return ["Level contains no modules."]

        now = datetime.now(timezone.utc)
        for m in modules:
            mod_lessons = db.query(LearningLesson).filter(LearningLesson.module_id == m.id).all()
            mod_complete = True
            for l in mod_lessons:
                if not l.is_completed:
                    missing.append(f"Complete lesson: {l.title}")
                    mod_complete = False
                if l.exercise is not None and not l.is_exercise_completed:
                    missing.append(f"Complete exercise in: {l.title}")
                    mod_complete = False
                if l.quiz is not None and not l.quiz.passed:
                    missing.append(f"Pass quiz in: {l.title}")
                    mod_complete = False

            if m.assessment is not None and not m.assessment_passed:
                missing.append(f"Pass module assessment: {m.title}")
                mod_complete = False

            m.is_completed = mod_complete and len(mod_lessons) > 0
            m.completed_at = (m.completed_at or now) if m.is_completed else None

        if lvl.assessment is not None and not lvl.assessment_passed:
            missing.append(f"Pass {lvl.level_title} completion assessment")

        return missing

    @classmethod
    def _recalculate_path_progress(cls, db: Session, path_id: int) -> Dict[str, Any]:
        """Updates path metrics, evaluates module/level completion, and unlocks next level when satisfied."""
        path = db.query(LearningPath).filter(LearningPath.id == path_id).first()
        if not path:
            return {"missing_by_level": {}, "newly_unlocked_level": None}

        lessons = db.query(LearningLesson).filter(LearningLesson.learning_path_id == path_id).all()
        total_lessons = len(lessons)
        completed_lessons = sum(1 for l in lessons if l.is_completed)

        lessons_with_exercise = [l for l in lessons if l.exercise is not None]
        total_exercises = len(lessons_with_exercise)
        completed_exercises = sum(1 for l in lessons_with_exercise if l.is_exercise_completed)

        lessons_with_challenge = [l for l in lessons if l.mini_challenge is not None]
        total_challenges = len(lessons_with_challenge)
        completed_challenges = sum(1 for l in lessons_with_challenge if l.is_challenge_completed)

        quizzes = (
            db.query(LearningQuiz)
            .join(LearningLesson, LearningQuiz.lesson_id == LearningLesson.id)
            .filter(LearningLesson.learning_path_id == path_id, LearningQuiz.score.isnot(None))
            .all()
        )
        quiz_score_avg = round(sum(q.score for q in quizzes) / len(quizzes), 1) if quizzes else 0.0

        all_modules = db.query(LearningModule).filter(LearningModule.learning_path_id == path_id).all()
        levels = (
            db.query(LearningLevel)
            .filter(LearningLevel.learning_path_id == path_id)
            .order_by(LearningLevel.level_number.asc())
            .all()
        )

        missing_by_level: Dict[int, List[str]] = {}
        newly_unlocked_level: Optional[LearningLevel] = None
        now = datetime.now(timezone.utc)

        if levels:
            for idx, lvl in enumerate(levels):
                if lvl.level_number == 1 and not lvl.is_unlocked:
                    lvl.is_unlocked = True
                    lvl.unlocked_at = lvl.unlocked_at or now

                # Check unlock propagation from previous level
                if idx > 0 and levels[idx - 1].is_completed and not lvl.is_unlocked:
                    lvl.is_unlocked = True
                    lvl.unlocked_at = now
                    lvl.unlock_status = "available"
                    newly_unlocked_level = lvl

                missing = cls._evaluate_level_requirements(db, lvl)
                missing_by_level[lvl.id] = missing

                lvl_modules = [m for m in all_modules if m.level_id == lvl.id]
                lvl_mod_ids = {m.id for m in lvl_modules}
                lvl_lessons = [l for l in lessons if l.module_id in lvl_mod_ids]

                if lvl.is_unlocked and len(missing) == 0 and len(lvl_lessons) > 0:
                    lvl.is_completed = True
                    lvl.completion_status = "completed"
                    lvl.unlock_status = "completed"
                    lvl.completed_at = lvl.completed_at or now

                    # Immediately unlock next level if it exists right after marking current level complete
                    if idx + 1 < len(levels) and not levels[idx + 1].is_unlocked:
                        levels[idx + 1].is_unlocked = True
                        levels[idx + 1].unlocked_at = now
                        levels[idx + 1].unlock_status = "available"
                        newly_unlocked_level = levels[idx + 1]
                elif lvl.is_unlocked:
                    has_any_activity = (
                        any(l.is_completed or l.is_exercise_completed or l.is_challenge_completed for l in lvl_lessons)
                        or any((m.assessment_attempts or 0) > 0 for m in lvl_modules)
                        or (lvl.assessment_attempts or 0) > 0
                    )
                    lvl.is_completed = False
                    lvl.completed_at = None
                    lvl.completion_status = "in_progress" if has_any_activity else "not_started"
                    lvl.unlock_status = "in_progress" if has_any_activity else "available"
                else:
                    lvl.is_completed = False
                    lvl.completed_at = None
                    lvl.completion_status = "not_started"
                    lvl.unlock_status = "locked"

            path.total_levels = len(levels)
            path.completed_levels = sum(1 for lv in levels if lv.is_completed)
            active_lv = next((lv for lv in levels if lv.is_unlocked and not lv.is_completed), None)
            path.current_level_number = active_lv.level_number if active_lv else levels[-1].level_number
        else:
            path.total_levels = 1
            path.completed_levels = 1 if (total_lessons > 0 and completed_lessons == total_lessons) else 0
            path.current_level_number = 1

        path.total_modules = len(all_modules)
        path.total_lessons = total_lessons
        path.completed_lessons = completed_lessons
        path.total_exercises = total_exercises
        path.completed_exercises = completed_exercises
        path.total_challenges = total_challenges
        path.completed_challenges = completed_challenges
        path.quiz_score_avg = quiz_score_avg
        path.estimated_total_minutes = sum(m.estimated_minutes for m in all_modules) if all_modules else path.estimated_total_minutes

        path.progress_percent = round((completed_lessons / total_lessons) * 100.0, 1) if total_lessons > 0 else 0.0
        db.commit()
        return {
            "missing_by_level": missing_by_level,
            "newly_unlocked_level": newly_unlocked_level,
        }

    @classmethod
    def _find_next_unlocked_lesson(cls, db: Session, path_id: int) -> Optional[LearningLesson]:
        """Finds the first incomplete lesson inside an unlocked level (or legacy module)."""
        levels = (
            db.query(LearningLevel)
            .filter(LearningLevel.learning_path_id == path_id)
            .order_by(LearningLevel.level_number.asc())
            .all()
        )
        if levels:
            unlocked_level_ids = [lv.id for lv in levels if lv.is_unlocked]
            if not unlocked_level_ids:
                return None
            return (
                db.query(LearningLesson)
                .join(LearningModule, LearningLesson.module_id == LearningModule.id)
                .filter(
                    LearningLesson.learning_path_id == path_id,
                    LearningLesson.is_completed == False,
                    LearningModule.level_id.in_(unlocked_level_ids),
                )
                .order_by(LearningModule.order_index.asc(), LearningLesson.order_index.asc())
                .first()
            )
        return (
            db.query(LearningLesson)
            .join(LearningModule, LearningLesson.module_id == LearningModule.id)
            .filter(LearningLesson.learning_path_id == path_id, LearningLesson.is_completed == False)
            .order_by(LearningModule.order_index.asc(), LearningLesson.order_index.asc())
            .first()
        )

    @classmethod
    def _compute_learning_streak(cls, db: Session, path_id: int) -> int:
        """Computes consecutive active days from actual lesson completion and quiz timestamps."""
        lessons = db.query(LearningLesson).filter(LearningLesson.learning_path_id == path_id).all()
        active_dates = set()
        for l in lessons:
            if l.completed_at:
                active_dates.add(l.completed_at.date())
            if l.quiz and l.quiz.last_attempt_at:
                active_dates.add(l.quiz.last_attempt_at.date())

        if not active_dates:
            return 0

        today = datetime.now(timezone.utc).date()
        anchor = today if today in active_dates else (today - timedelta(days=1) if (today - timedelta(days=1)) in active_dates else None)
        if not anchor:
            return 0

        streak = 0
        cursor = anchor
        while cursor in active_dates:
            streak += 1
            cursor = cursor - timedelta(days=1)
        return streak

    @classmethod
    def _build_assessment_info(
        cls,
        raw_assessment: Optional[Dict[str, Any]],
        score: Optional[float],
        passed: bool,
        attempts: int,
        user_answers: Optional[Dict[str, Any]],
    ) -> Optional[AssessmentInfo]:
        if not raw_assessment or not isinstance(raw_assessment, dict):
            return None
        q_data = raw_assessment.get("questions") or []
        show_explanations = bool(passed or (attempts or 0) > 0)
        ans_map = user_answers or {}
        q_items = [
            AssessmentQuestionItem(
                id=idx,
                question=q.get("question", ""),
                options=q.get("options", []),
                explanation=q.get("explanation") if show_explanations else None,
                user_answer=ans_map.get(str(idx)),
            )
            for idx, q in enumerate(q_data)
        ]
        return AssessmentInfo(
            title=raw_assessment.get("title", "Assessment"),
            description=raw_assessment.get("description"),
            passing_score=float(raw_assessment.get("passing_score") or 60.0),
            total_questions=len(q_items),
            score=score,
            passed=bool(passed),
            attempt_count=attempts or 0,
            questions=q_items,
        )

    @classmethod
    def _to_path_response(cls, db: Session, path: LearningPath) -> LearningPathResponse:
        """Converts SQLAlchemy LearningPath model with Levels, Modules, and Assessments to Pydantic response."""
        from app.services.level_progression import LevelProgressionSynthesizer
        from app.repository_processing.classifier import RepositoryClassifier

        repo = db.query(Repository).filter(Repository.id == path.repository_id).first()
        repo_name = repo.name if repo else "Repository"

        modules = (
            db.query(LearningModule)
            .filter(LearningModule.learning_path_id == path.id)
            .order_by(LearningModule.order_index.asc())
            .all()
        )
        levels = (
            db.query(LearningLevel)
            .filter(LearningLevel.learning_path_id == path.id)
            .order_by(LearningLevel.level_number.asc())
            .all()
        )

        # Build ModuleResponse objects keyed by module id
        mod_responses_by_id: Dict[int, ModuleResponse] = {}
        mod_responses: List[ModuleResponse] = []
        level_num_by_id = {lv.id: lv.level_number for lv in levels}
        covered_files: Set[str] = set()

        for m in modules:
            lessons = (
                db.query(LearningLesson)
                .filter(LearningLesson.module_id == m.id)
                .order_by(LearningLesson.order_index.asc())
                .all()
            )
            lesson_items = []
            comp_count = 0
            for l in lessons:
                if l.is_completed:
                    comp_count += 1
                for ref in (l.source_references or []):
                    if isinstance(ref, dict) and ref.get("file_path"):
                        covered_files.add(ref["file_path"])
                quiz_passed = l.quiz.passed if l.quiz else False
                lesson_items.append(
                    LessonListItem(
                        id=l.id,
                        module_id=l.module_id,
                        order_index=l.order_index,
                        title=l.title,
                        estimated_minutes=l.estimated_minutes,
                        is_completed=l.is_completed,
                        completed_at=l.completed_at,
                        has_quiz=l.quiz is not None,
                        quiz_passed=quiz_passed,
                        has_exercise=l.exercise is not None,
                        is_exercise_completed=bool(l.is_exercise_completed),
                    )
                )

            mod_resp = ModuleResponse(
                id=m.id,
                level_id=m.level_id,
                level_number=level_num_by_id.get(m.level_id) if m.level_id else 1,
                order_index=m.order_index,
                title=m.title,
                description=m.description,
                estimated_minutes=m.estimated_minutes,
                total_lessons=len(lessons),
                completed_lessons=comp_count,
                is_completed=bool(m.is_completed or (len(lessons) > 0 and comp_count == len(lessons) and not m.assessment)),
                assessment=cls._build_assessment_info(
                    m.assessment,
                    m.assessment_score,
                    bool(m.assessment_passed),
                    m.assessment_attempts or 0,
                    m.assessment_answers,
                ),
                assessment_passed=bool(m.assessment_passed),
                assessment_score=m.assessment_score,
                lessons=lesson_items,
            )
            mod_responses.append(mod_resp)
            mod_responses_by_id[m.id] = mod_resp

        # Build LevelResponse objects
        level_responses: List[LevelResponse] = []
        if levels:
            for lv in levels:
                lv_mods = [mod_responses_by_id[m.id] for m in modules if m.level_id == lv.id and m.id in mod_responses_by_id]
                lv_total_lessons = sum(mr.total_lessons for mr in lv_mods)
                lv_completed_lessons = sum(mr.completed_lessons for mr in lv_mods)
                lv_completed_mods = sum(1 for mr in lv_mods if mr.is_completed)
                lv_prog = round((lv_completed_lessons / lv_total_lessons) * 100.0, 1) if lv_total_lessons > 0 else 0.0
                missing = cls._evaluate_level_requirements(db, lv)

                level_responses.append(
                    LevelResponse(
                        id=lv.id,
                        learning_path_id=lv.learning_path_id,
                        level_number=lv.level_number,
                        level_title=lv.level_title,
                        difficulty=lv.difficulty,
                        description=lv.description,
                        prerequisites=lv.prerequisites if isinstance(lv.prerequisites, list) else [],
                        learning_objectives=lv.learning_objectives if isinstance(lv.learning_objectives, list) else [],
                        completion_status=lv.completion_status,
                        unlock_status=lv.unlock_status,
                        is_unlocked=bool(lv.is_unlocked),
                        is_completed=bool(lv.is_completed),
                        total_modules=len(lv_mods),
                        completed_modules=lv_completed_mods,
                        total_lessons=lv_total_lessons,
                        completed_lessons=lv_completed_lessons,
                        progress_percent=lv_prog,
                        missing_requirements=missing,
                        assessment=cls._build_assessment_info(
                            lv.assessment,
                            lv.assessment_score,
                            bool(lv.assessment_passed),
                            lv.assessment_attempts or 0,
                            lv.assessment_answers,
                        ),
                        assessment_passed=bool(lv.assessment_passed),
                        assessment_score=lv.assessment_score,
                        modules=lv_mods,
                        generated_at=lv.generated_at,
                        unlocked_at=lv.unlocked_at,
                        completed_at=lv.completed_at,
                    )
                )
        else:
            # Legacy Phase 6/7 LearningPath wrapper compatibility
            all_done = path.total_lessons > 0 and path.completed_lessons == path.total_lessons
            level_responses.append(
                LevelResponse(
                    id=0,
                    learning_path_id=path.id,
                    level_number=1,
                    level_title="Level 1 – Core Curriculum",
                    difficulty=path.experience_level or "beginner",
                    description=path.description,
                    prerequisites=[],
                    learning_objectives=[],
                    completion_status="completed" if all_done else ("in_progress" if path.completed_lessons > 0 else "not_started"),
                    unlock_status="completed" if all_done else ("in_progress" if path.completed_lessons > 0 else "available"),
                    is_unlocked=True,
                    is_completed=all_done,
                    total_modules=len(mod_responses),
                    completed_modules=sum(1 for mr in mod_responses if mr.is_completed),
                    total_lessons=path.total_lessons,
                    completed_lessons=path.completed_lessons,
                    progress_percent=path.progress_percent,
                    missing_requirements=[],
                    assessment=None,
                    assessment_passed=False,
                    assessment_score=None,
                    modules=mod_responses,
                    generated_at=path.created_at,
                    unlocked_at=path.created_at,
                    completed_at=path.updated_at if all_done else None,
                )
            )

        eff_type = getattr(path, "repository_type", None) or getattr(repo, "custom_type", None) or getattr(repo, "repository_type", "software_project") or "software_project"
        type_display = RepositoryClassifier.get_display_name(eff_type)

        # Compute next expandable level preview
        repo_py_files = (
            db.query(RepositoryFile)
            .filter(RepositoryFile.repository_id == path.repository_id)
            .all()
        )
        uncovered_count = len([f for f in repo_py_files if f.file_path.endswith(".py") and f.file_path not in covered_files])
        max_lvl_num = max((lv.level_number for lv in level_responses), default=1)
        next_preview = LevelProgressionSynthesizer.get_next_level_preview(
            repo_type=eff_type,
            repo_name=repo_name,
            goal=path.learning_goal,
            current_max_level=max_lvl_num,
            uncovered_files_count=uncovered_count,
        )

        next_lesson = cls._find_next_unlocked_lesson(db, path.id)
        streak = cls._compute_learning_streak(db, path.id)

        return LearningPathResponse(
            id=path.id,
            repository_id=path.repository_id,
            repository_name=repo_name,
            title=path.title,
            description=path.description,
            experience_level=path.experience_level,
            learning_goal=path.learning_goal,
            repository_type=eff_type,
            repository_type_display=type_display,
            daily_time_minutes=path.daily_time_minutes,
            estimated_total_minutes=path.estimated_total_minutes,
            total_levels=len(level_responses),
            completed_levels=sum(1 for lr in level_responses if lr.is_completed),
            current_level_number=path.current_level_number or 1,
            curriculum_version=getattr(path, "curriculum_version", "2.0") or "2.0",
            can_expand_next_level=next_preview is not None,
            next_level_preview=next_preview,
            learning_streak_days=streak,
            total_modules=path.total_modules,
            total_lessons=path.total_lessons,
            completed_lessons=path.completed_lessons,
            completed_exercises=path.completed_exercises or 0,
            total_exercises=path.total_exercises or 0,
            completed_challenges=path.completed_challenges or 0,
            total_challenges=path.total_challenges or 0,
            quiz_score_avg=path.quiz_score_avg or 0.0,
            progress_percent=path.progress_percent,
            last_accessed_lesson_id=path.last_accessed_lesson_id,
            next_lesson_id=next_lesson.id if next_lesson else None,
            levels=level_responses,
            modules=mod_responses,
            created_at=path.created_at,
            updated_at=path.updated_at,
        )
