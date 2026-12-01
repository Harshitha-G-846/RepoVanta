import logging
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, declarative_base
from app.core.config import settings

logger = logging.getLogger(__name__)

Base = declarative_base()

# SQLAlchemy Engine
# Note: create_engine is configured with pool_recycle and pre_ping for MySQL stability
engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    pool_recycle=3600,
    echo=False
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def get_db():
    """FastAPI Dependency for database session management."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def ensure_database_exists():
    """
    Connects to MySQL server without selecting a database and creates
    the target database (e.g. repovanta) if it does not already exist.
    """
    try:
        temp_engine = create_engine(settings.server_url_no_db, pool_pre_ping=True)
        with temp_engine.connect() as conn:
            conn.execute(text(f"CREATE DATABASE IF NOT EXISTS `{settings.MYSQL_DATABASE}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"))
            conn.commit()
        temp_engine.dispose()
        logger.info(f"Database '{settings.MYSQL_DATABASE}' checked/ensured.")
        return True, "Database verified"
    except Exception as e:
        logger.warning(f"Could not automatically create/verify database: {e}")
        return False, str(e)

def _ensure_table_columns():
    """Ensures newly added columns in models exist in existing MySQL tables."""
    try:
        from sqlalchemy import inspect
        inspector = inspect(engine)
        table_names = inspector.get_table_names()
        with engine.connect() as conn:
            if "analysis_findings" in table_names:
                existing_cols = {c["name"] for c in inspector.get_columns("analysis_findings")}
                if "rule_name" not in existing_cols:
                    conn.execute(text("ALTER TABLE analysis_findings ADD COLUMN rule_name VARCHAR(255) NULL AFTER rule_code;"))
                if "category" not in existing_cols:
                    conn.execute(text("ALTER TABLE analysis_findings ADD COLUMN category VARCHAR(100) NULL AFTER rule_name;"))
                if "end_line_number" not in existing_cols:
                    conn.execute(text("ALTER TABLE analysis_findings ADD COLUMN end_line_number INT NULL AFTER line_number;"))
                if "code_snippet" not in existing_cols:
                    conn.execute(text("ALTER TABLE analysis_findings ADD COLUMN code_snippet TEXT NULL AFTER message;"))

            if "commits" in table_names:
                existing_cols = {c["name"] for c in inspector.get_columns("commits")}
                if "short_hash" not in existing_cols:
                    conn.execute(text("ALTER TABLE commits ADD COLUMN short_hash VARCHAR(16) NULL AFTER commit_hash;"))
                if "parent_hash" not in existing_cols:
                    conn.execute(text("ALTER TABLE commits ADD COLUMN parent_hash VARCHAR(64) NULL AFTER message;"))
                if "insertions" not in existing_cols:
                    conn.execute(text("ALTER TABLE commits ADD COLUMN insertions INT DEFAULT 0 NOT NULL AFTER changed_files_count;"))
                if "deletions" not in existing_cols:
                    conn.execute(text("ALTER TABLE commits ADD COLUMN deletions INT DEFAULT 0 NOT NULL AFTER insertions;"))
                if "total_lines_changed" not in existing_cols:
                    conn.execute(text("ALTER TABLE commits ADD COLUMN total_lines_changed INT DEFAULT 0 NOT NULL AFTER deletions;"))

            if "repositories" in table_names:
                existing_cols = {c["name"] for c in inspector.get_columns("repositories")}
                if "last_git_sync" not in existing_cols:
                    conn.execute(text("ALTER TABLE repositories ADD COLUMN last_git_sync DATETIME NULL AFTER total_lines;"))
                if "repository_type" not in existing_cols:
                    conn.execute(text("ALTER TABLE repositories ADD COLUMN repository_type VARCHAR(100) NOT NULL DEFAULT 'software_project' AFTER status_message;"))
                if "type_confidence" not in existing_cols:
                    conn.execute(text("ALTER TABLE repositories ADD COLUMN type_confidence FLOAT NOT NULL DEFAULT 1.0 AFTER repository_type;"))
                if "type_explanation" not in existing_cols:
                    conn.execute(text("ALTER TABLE repositories ADD COLUMN type_explanation TEXT NULL AFTER type_confidence;"))
                if "custom_type" not in existing_cols:
                    conn.execute(text("ALTER TABLE repositories ADD COLUMN custom_type VARCHAR(100) NULL AFTER type_explanation;"))

            if "learning_lessons" in table_names:
                existing_cols = {c["name"] for c in inspector.get_columns("learning_lessons")}
                if "exercise" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_lessons ADD COLUMN exercise JSON NULL AFTER practical_activity;"))
                if "is_exercise_completed" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_lessons ADD COLUMN is_exercise_completed BOOLEAN NOT NULL DEFAULT 0 AFTER exercise;"))
                if "mini_challenge" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_lessons ADD COLUMN mini_challenge JSON NULL AFTER is_exercise_completed;"))
                if "is_challenge_completed" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_lessons ADD COLUMN is_challenge_completed BOOLEAN NOT NULL DEFAULT 0 AFTER mini_challenge;"))

            if "learning_paths" in table_names:
                existing_cols = {c["name"] for c in inspector.get_columns("learning_paths")}
                if "repository_type" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_paths ADD COLUMN repository_type VARCHAR(100) NOT NULL DEFAULT 'software_project' AFTER learning_goal;"))
                if "total_levels" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_paths ADD COLUMN total_levels INT NOT NULL DEFAULT 1 AFTER estimated_total_minutes;"))
                if "completed_levels" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_paths ADD COLUMN completed_levels INT NOT NULL DEFAULT 0 AFTER total_levels;"))
                if "current_level_number" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_paths ADD COLUMN current_level_number INT NOT NULL DEFAULT 1 AFTER completed_levels;"))
                if "curriculum_version" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_paths ADD COLUMN curriculum_version VARCHAR(50) NOT NULL DEFAULT '2.0' AFTER current_level_number;"))
                if "completed_exercises" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_paths ADD COLUMN completed_exercises INT NOT NULL DEFAULT 0 AFTER completed_lessons;"))
                if "total_exercises" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_paths ADD COLUMN total_exercises INT NOT NULL DEFAULT 0 AFTER completed_exercises;"))
                if "completed_challenges" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_paths ADD COLUMN completed_challenges INT NOT NULL DEFAULT 0 AFTER total_exercises;"))
                if "total_challenges" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_paths ADD COLUMN total_challenges INT NOT NULL DEFAULT 0 AFTER completed_challenges;"))
                if "quiz_score_avg" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_paths ADD COLUMN quiz_score_avg FLOAT NOT NULL DEFAULT 0.0 AFTER total_challenges;"))

            if "learning_modules" in table_names:
                existing_cols = {c["name"] for c in inspector.get_columns("learning_modules")}
                if "level_id" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_modules ADD COLUMN level_id INT NULL AFTER learning_path_id;"))
                if "assessment" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_modules ADD COLUMN assessment JSON NULL AFTER estimated_minutes;"))
                if "assessment_score" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_modules ADD COLUMN assessment_score FLOAT NULL AFTER assessment;"))
                if "assessment_passed" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_modules ADD COLUMN assessment_passed BOOLEAN NOT NULL DEFAULT 0 AFTER assessment_score;"))
                if "assessment_attempts" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_modules ADD COLUMN assessment_attempts INT NOT NULL DEFAULT 0 AFTER assessment_passed;"))
                if "assessment_answers" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_modules ADD COLUMN assessment_answers JSON NULL AFTER assessment_attempts;"))
                if "is_completed" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_modules ADD COLUMN is_completed BOOLEAN NOT NULL DEFAULT 0 AFTER assessment_answers;"))
                if "completed_at" not in existing_cols:
                    conn.execute(text("ALTER TABLE learning_modules ADD COLUMN completed_at DATETIME NULL AFTER is_completed;"))

            conn.commit()
    except Exception as e:
        logger.warning(f"Column verification notice: {e}")

def init_db():
    """Ensures database and all tables are created."""
    db_ok, msg = ensure_database_exists()
    if db_ok:
        try:
            Base.metadata.create_all(bind=engine)
            _ensure_table_columns()
            logger.info("All SQLAlchemy tables created successfully.")
            return True, "All tables initialized successfully"
        except Exception as e:
            logger.error(f"Failed to create tables: {e}")
            return False, str(e)
    return False, msg
