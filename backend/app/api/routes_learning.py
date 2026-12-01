import logging
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.repository import Repository
from app.services.learning_service import LearningService
from app.schemas.learning import (
    LearningPathGenerateInput,
    LearningPathResponse,
    LessonDetailResponse,
    QuizSubmitInput,
    QuizSubmitResult,
    AssessmentSubmitInput,
    AssessmentSubmitResult,
    ExpandJourneyResponse,
    LearningProgressSummaryResponse,
    ExerciseSubmitInput,
    ExerciseSubmitResult,
    ChallengeSubmitInput,
    ChallengeSubmitResult,
)

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Learning Path"])


def _validate_repo(repository_id: int, db: Session) -> Repository:
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Repository {repository_id} not found."
        )
    return repo


# 1. Repository-level endpoints
@router.post(
    "/repositories/{repository_id}/learning-path/generate",
    response_model=LearningPathResponse,
    summary="Generate or regenerate a personalized learning path"
)
def generate_learning_path(
    repository_id: int,
    input_data: LearningPathGenerateInput,
    db: Session = Depends(get_db)
):
    _validate_repo(repository_id, db)
    try:
        return LearningService.generate_learning_path(db, repository_id, input_data)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        logger.error(f"Error generating learning path for repo {repository_id}: {e}", exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.get(
    "/repositories/{repository_id}/learning-path",
    response_model=Optional[LearningPathResponse],
    summary="Get active learning path for a repository"
)
def get_repository_learning_path(
    repository_id: int,
    db: Session = Depends(get_db)
):
    _validate_repo(repository_id, db)
    try:
        return LearningService.get_learning_path(db, repository_id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except Exception as e:
        logger.error(f"Error fetching learning path for repo {repository_id}: {e}", exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


# 2. Learning-path-level endpoints
@router.get(
    "/learning-paths/{path_id}",
    response_model=LearningPathResponse,
    summary="Get learning path by ID"
)
def get_learning_path_by_id(
    path_id: int,
    db: Session = Depends(get_db)
):
    try:
        return LearningService.get_learning_path_by_id(db, path_id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.get(
    "/learning-paths/{path_id}/lessons/{lesson_id}",
    response_model=LessonDetailResponse,
    summary="Get lesson details, source references, and quiz"
)
def get_lesson_detail(
    path_id: int,
    lesson_id: int,
    db: Session = Depends(get_db)
):
    try:
        return LearningService.get_lesson_detail(db, path_id, lesson_id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.post(
    "/learning-paths/{path_id}/lessons/{lesson_id}/complete",
    response_model=LessonDetailResponse,
    summary="Mark lesson as completed or toggle completion"
)
def complete_lesson(
    path_id: int,
    lesson_id: int,
    db: Session = Depends(get_db)
):
    try:
        return LearningService.complete_lesson(db, path_id, lesson_id, is_completed=True)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.post(
    "/learning-paths/{path_id}/lessons/{lesson_id}/quiz/submit",
    response_model=QuizSubmitResult,
    summary="Submit answers for lesson quiz validation and grading"
)
def submit_lesson_quiz(
    path_id: int,
    lesson_id: int,
    submission: QuizSubmitInput,
    db: Session = Depends(get_db)
):
    try:
        return LearningService.submit_quiz(db, path_id, lesson_id, submission.answers)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.post(
    "/learning-paths/{path_id}/lessons/{lesson_id}/exercise/submit",
    response_model=ExerciseSubmitResult,
    summary="Submit solution for interactive coding exercise"
)
def submit_lesson_exercise(
    path_id: int,
    lesson_id: int,
    submission: ExerciseSubmitInput,
    db: Session = Depends(get_db)
):
    try:
        return LearningService.submit_exercise(db, path_id, lesson_id, submission)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        logger.error(f"Error submitting exercise for lesson {lesson_id}: {e}", exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.post(
    "/learning-paths/{path_id}/lessons/{lesson_id}/challenge/submit",
    response_model=ChallengeSubmitResult,
    summary="Submit solution for module mini-challenge"
)
def submit_lesson_challenge(
    path_id: int,
    lesson_id: int,
    submission: ChallengeSubmitInput,
    db: Session = Depends(get_db)
):
    try:
        return LearningService.submit_challenge(db, path_id, lesson_id, submission)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        logger.error(f"Error submitting challenge for lesson {lesson_id}: {e}", exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.get(
    "/learning-paths/{path_id}/progress",
    response_model=LearningProgressSummaryResponse,
    summary="Get learning progress statistics and resume target"
)
def get_learning_path_progress(
    path_id: int,
    db: Session = Depends(get_db)
):
    try:
        return LearningService.get_progress_summary(db, path_id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.post(
    "/learning-paths/{path_id}/modules/{module_id}/assessment/submit",
    response_model=AssessmentSubmitResult,
    summary="Submit and grade a module completion assessment"
)
def submit_module_assessment(
    path_id: int,
    module_id: int,
    submission: AssessmentSubmitInput,
    db: Session = Depends(get_db)
):
    try:
        return LearningService.submit_module_assessment(db, path_id, module_id, submission.answers)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        logger.error(f"Error submitting module assessment {module_id}: {e}", exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.post(
    "/learning-paths/{path_id}/levels/{level_id}/assessment/submit",
    response_model=AssessmentSubmitResult,
    summary="Submit and grade a level completion assessment to unlock the next level"
)
def submit_level_assessment(
    path_id: int,
    level_id: int,
    submission: AssessmentSubmitInput,
    db: Session = Depends(get_db)
):
    try:
        return LearningService.submit_level_assessment(db, path_id, level_id, submission.answers)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        logger.error(f"Error submitting level assessment {level_id}: {e}", exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.post(
    "/learning-paths/{path_id}/expand",
    response_model=ExpandJourneyResponse,
    summary="Generate and append the next progressive level in the learning journey"
)
def expand_learning_journey(
    path_id: int,
    db: Session = Depends(get_db)
):
    try:
        return LearningService.expand_learning_journey(db, path_id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except Exception as e:
        logger.error(f"Error expanding learning journey {path_id}: {e}", exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))
