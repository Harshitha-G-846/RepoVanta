import logging
import os
from typing import Dict, Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.database.session import get_db, engine
from app.core.config import settings
from app.models.learning import UserPreference
from app.models.repository import Repository
from app.repository_processing.classifier import RepositoryClassifier, PURPOSE_LEARNING_GOALS
from app.schemas.learning import (
    PreferenceInput,
    PreferenceResponse,
    RepositoryLearningPreferenceInput,
    RepositoryLearningPreferenceResponse,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/settings", tags=["Settings & Preferences"])

DEFAULT_PREFERENCES: Dict[str, Any] = {
    "appearance": {
        "theme": "dark",
        "code_font_size": "medium",
    },
    "learning": {
        "default_level": "beginner",
        "default_goal": "complete",
        "daily_time_minutes": 30,
        "purpose_goals": {
            "software_project": "architecture",
            "dsa_collection": "data_structures",
            "educational_resource": "core_concepts",
            "library_framework": "core_apis",
            "documentation": "doc_structure",
            "research_dataset": "dataset_exploration",
            "developer_tool": "cli_interface",
            "general_other": "repository_overview",
        },
        "repo_preferences": {},
    },
    "ai_assistant": {
        "model": getattr(settings, "GROQ_MODEL", "openai/gpt-oss-120b") or "openai/gpt-oss-120b",
        "provider": "Groq",
        "status": "ready" if bool(getattr(settings, "GROQ_API_KEY", "").strip()) else "missing_api_key",
        "temperature": 0.2,
    },
    "repository": {
        "storage_path": "backend/storage/repositories",
        "retention_policy": "keep_all",
        "safety_policy": "safe_ast_isolated_no_exec",
    },
}

@router.get(
    "/preferences",
    response_model=PreferenceResponse,
    summary="Get user configuration preferences"
)
def get_preferences(db: Session = Depends(get_db)):
    """Retrieves saved user preferences from MySQL or returns defaults."""
    pref_record = db.query(UserPreference).filter(UserPreference.key == "user_config").first()
    if pref_record and isinstance(pref_record.value, dict):
        merged = {**DEFAULT_PREFERENCES}
        for k, v in pref_record.value.items():
            if isinstance(v, dict) and k in merged and isinstance(merged[k], dict):
                merged[k] = {**merged[k], **v}
            else:
                merged[k] = v
        # Ensure live assistant status
        merged["ai_assistant"]["model"] = getattr(settings, "GROQ_MODEL", "openai/gpt-oss-120b") or "openai/gpt-oss-120b"
        merged["ai_assistant"]["status"] = "ready" if bool(getattr(settings, "GROQ_API_KEY", "").strip()) else "missing_api_key"
        return PreferenceResponse(preferences=merged)

    return PreferenceResponse(preferences=DEFAULT_PREFERENCES)

@router.post(
    "/preferences",
    response_model=PreferenceResponse,
    summary="Update user configuration preferences"
)
def update_preferences(payload: PreferenceInput, db: Session = Depends(get_db)):
    """Persists updated preferences dictionary to MySQL."""
    pref_record = db.query(UserPreference).filter(UserPreference.key == "user_config").first()
    if not pref_record:
        pref_record = UserPreference(key="user_config", value=payload.preferences)
        db.add(pref_record)
    else:
        current = pref_record.value if isinstance(pref_record.value, dict) else {}
        for k, v in payload.preferences.items():
            if isinstance(v, dict) and k in current and isinstance(current[k], dict):
                current[k] = {**current[k], **v}
            else:
                current[k] = v
        pref_record.value = current

    db.commit()
    db.refresh(pref_record)
    return PreferenceResponse(preferences=pref_record.value)

@router.get(
    "/system-info",
    summary="Get application health, database status, and configuration details"
)
def get_system_info(db: Session = Depends(get_db)):
    """Returns application status, database health, repository count, and security settings."""
    db_status = "connected"
    try:
        db.execute(text("SELECT 1"))
    except Exception as e:
        db_status = f"unhealthy: {e}"

    repo_count = db.query(Repository).count() if db_status == "connected" else 0
    has_groq_key = bool(getattr(settings, "GROQ_API_KEY", "").strip())
    configured_model = getattr(settings, "GROQ_MODEL", "openai/gpt-oss-120b") or "openai/gpt-oss-120b"

    return {
        "app_name": settings.PROJECT_NAME,
        "tagline": "Understand your codebase. See the bigger picture.",
        "version": settings.VERSION,
        "database": {
            "status": db_status,
            "engine": "MySQL",
            "host": settings.MYSQL_HOST,
            "database_name": settings.MYSQL_DATABASE,
            "total_repositories": repo_count,
        },
        "ai_assistant": {
            "configured_model": configured_model,
            "provider": "Groq Cloud",
            "api_key_configured": has_groq_key,
            "status": "ready" if has_groq_key else "missing_api_key",
            "safe_redaction": "enabled",
        },
        "security": {
            "execution_environment": "Safe AST static evaluation (zero untrusted code execution)",
            "secret_redaction": "active",
            "sandbox_safety": "verified",
        },
    }

@router.get(
    "/learning-goals",
    summary="Get purpose-specific learning goals across all canonical repository types"
)
def get_learning_goals(purpose: Optional[str] = None):
    """Returns learning goals tailored to repository purpose categories."""
    if purpose:
        goals = RepositoryClassifier.get_learning_goals(purpose)
        return {"purpose": purpose, "goals": goals}
    return {"purpose_goals": RepositoryClassifier.get_all_learning_goals()}

@router.get(
    "/repository-preferences/{repo_id}",
    response_model=RepositoryLearningPreferenceResponse,
    summary="Get learning preferences tailored to a specific repository"
)
def get_repository_learning_preferences(repo_id: int, db: Session = Depends(get_db)):
    """Retrieves repository-specific purpose and learning preferences."""
    repo = db.query(Repository).filter(Repository.id == repo_id).first()
    if not repo:
        raise HTTPException(status_code=404, detail=f"Repository {repo_id} not found.")

    effective_type = repo.custom_type or repo.repository_type or "software_project"
    available_goals = RepositoryClassifier.get_learning_goals(effective_type)

    pref_record = db.query(UserPreference).filter(UserPreference.key == "user_config").first()
    user_prefs = pref_record.value if (pref_record and isinstance(pref_record.value, dict)) else DEFAULT_PREFERENCES
    learn_prefs = user_prefs.get("learning", {})
    repo_prefs = learn_prefs.get("repo_preferences", {}).get(str(repo_id), {})

    # Determine default goal for this purpose
    purpose_defaults = learn_prefs.get("purpose_goals", DEFAULT_PREFERENCES["learning"]["purpose_goals"])
    default_purpose_goal = purpose_defaults.get(effective_type, available_goals[0]["key"] if available_goals else "complete")

    learning_goal = repo_prefs.get("learning_goal") or default_purpose_goal
    experience_level = repo_prefs.get("experience_level") or learn_prefs.get("default_level", "beginner")
    daily_time = repo_prefs.get("daily_time_minutes") or learn_prefs.get("daily_time_minutes", 30)

    # Ensure selected goal is valid for this repository purpose
    valid_keys = [g["key"] for g in available_goals]
    if learning_goal not in valid_keys and valid_keys:
        learning_goal = valid_keys[0]

    return RepositoryLearningPreferenceResponse(
        repository_id=repo.id,
        repository_name=repo.name,
        repository_type=effective_type,
        type_display_name=RepositoryClassifier.get_display_name(effective_type),
        is_custom_override=bool(repo.custom_type),
        available_goals=available_goals,
        learning_goal=learning_goal,
        experience_level=experience_level,
        daily_time_minutes=daily_time,
    )

@router.post(
    "/repository-preferences/{repo_id}",
    response_model=RepositoryLearningPreferenceResponse,
    summary="Save learning preferences for a specific repository"
)
def update_repository_learning_preferences(
    repo_id: int,
    payload: RepositoryLearningPreferenceInput,
    db: Session = Depends(get_db)
):
    """Persists learning goals and preferences for a specific repository."""
    repo = db.query(Repository).filter(Repository.id == repo_id).first()
    if not repo:
        raise HTTPException(status_code=404, detail=f"Repository {repo_id} not found.")

    effective_type = repo.custom_type or repo.repository_type or "software_project"
    available_goals = RepositoryClassifier.get_learning_goals(effective_type)
    valid_keys = [g["key"] for g in available_goals]

    pref_record = db.query(UserPreference).filter(UserPreference.key == "user_config").first()
    if not pref_record:
        pref_record = UserPreference(key="user_config", value=DEFAULT_PREFERENCES)
        db.add(pref_record)
        current = {**DEFAULT_PREFERENCES}
    else:
        current = pref_record.value if isinstance(pref_record.value, dict) else {**DEFAULT_PREFERENCES}

    learning_dict = current.setdefault("learning", {})
    repo_prefs = learning_dict.setdefault("repo_preferences", {})

    target_repo_pref = repo_prefs.setdefault(str(repo_id), {})
    if payload.learning_goal:
        chosen_goal = payload.learning_goal.strip()
        if chosen_goal in valid_keys:
            target_repo_pref["learning_goal"] = chosen_goal
    if payload.experience_level:
        target_repo_pref["experience_level"] = payload.experience_level.strip().lower()
    if payload.daily_time_minutes:
        target_repo_pref["daily_time_minutes"] = payload.daily_time_minutes

    pref_record.value = current
    from sqlalchemy.orm.attributes import flag_modified
    flag_modified(pref_record, "value")
    db.commit()
    db.refresh(pref_record)

    return get_repository_learning_preferences(repo_id=repo_id, db=db)
