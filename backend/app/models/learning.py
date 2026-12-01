from sqlalchemy import Column, Integer, String, Text, Boolean, Float, JSON, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship
from app.database.session import Base

class LearningProgress(Base):
    __tablename__ = "learning_progress"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True)
    file_path = Column(String(512), nullable=False, index=True)
    is_completed = Column(Boolean, default=False, nullable=False)
    notes = Column(Text, nullable=True)
    
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    repository = relationship("Repository", back_populates="learning_items")


class LearningPath(Base):
    __tablename__ = "learning_paths"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True)
    
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    experience_level = Column(String(50), default="beginner", nullable=False)
    learning_goal = Column(String(100), default="complete", nullable=False)
    repository_type = Column(String(100), default="software_project", nullable=False)
    daily_time_minutes = Column(Integer, default=30, nullable=False)
    estimated_total_minutes = Column(Integer, default=0, nullable=False)
    
    total_levels = Column(Integer, default=1, nullable=False)
    completed_levels = Column(Integer, default=0, nullable=False)
    current_level_number = Column(Integer, default=1, nullable=False)
    curriculum_version = Column(String(50), default="2.0", nullable=False)

    total_modules = Column(Integer, default=0, nullable=False)
    total_lessons = Column(Integer, default=0, nullable=False)
    completed_lessons = Column(Integer, default=0, nullable=False)
    completed_exercises = Column(Integer, default=0, nullable=False)
    total_exercises = Column(Integer, default=0, nullable=False)
    completed_challenges = Column(Integer, default=0, nullable=False)
    total_challenges = Column(Integer, default=0, nullable=False)
    quiz_score_avg = Column(Float, default=0.0, nullable=False)
    progress_percent = Column(Float, default=0.0, nullable=False)
    last_accessed_lesson_id = Column(Integer, nullable=True)
    
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    repository = relationship("Repository", back_populates="learning_paths")
    levels = relationship("LearningLevel", back_populates="learning_path", cascade="all, delete-orphan", order_by="LearningLevel.level_number")
    modules = relationship("LearningModule", back_populates="learning_path", cascade="all, delete-orphan", order_by="LearningModule.order_index")
    lessons = relationship("LearningLesson", back_populates="learning_path", cascade="all, delete-orphan")


class LearningLevel(Base):
    __tablename__ = "learning_levels"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    learning_path_id = Column(Integer, ForeignKey("learning_paths.id", ondelete="CASCADE"), nullable=False, index=True)

    level_number = Column(Integer, default=1, nullable=False)
    level_title = Column(String(255), nullable=False)
    difficulty = Column(String(50), default="beginner", nullable=False)
    description = Column(Text, nullable=True)
    prerequisites = Column(JSON, nullable=True)          # list of prerequisite topics/strings
    learning_objectives = Column(JSON, nullable=True)    # list of level outcomes
    completion_status = Column(String(50), default="not_started", nullable=False)  # not_started, in_progress, completed
    unlock_status = Column(String(50), default="locked", nullable=False)           # available, in_progress, completed, locked
    is_unlocked = Column(Boolean, default=False, nullable=False)
    is_completed = Column(Boolean, default=False, nullable=False)

    # Level Completion Assessment
    assessment = Column(JSON, nullable=True)             # { title, description, passing_score, questions }
    assessment_score = Column(Float, nullable=True)
    assessment_passed = Column(Boolean, default=False, nullable=False)
    assessment_attempts = Column(Integer, default=0, nullable=False)
    assessment_answers = Column(JSON, nullable=True)

    curriculum_version = Column(String(50), default="2.0", nullable=False)
    generated_at = Column(DateTime, server_default=func.now(), nullable=False)
    unlocked_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)

    # Relationships
    learning_path = relationship("LearningPath", back_populates="levels")
    modules = relationship("LearningModule", back_populates="level", cascade="all, delete-orphan", order_by="LearningModule.order_index")


class LearningModule(Base):
    __tablename__ = "learning_modules"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    learning_path_id = Column(Integer, ForeignKey("learning_paths.id", ondelete="CASCADE"), nullable=False, index=True)
    level_id = Column(Integer, ForeignKey("learning_levels.id", ondelete="CASCADE"), nullable=True, index=True)
    
    order_index = Column(Integer, default=0, nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    estimated_minutes = Column(Integer, default=30, nullable=False)

    # Module Assessment
    assessment = Column(JSON, nullable=True)             # { title, description, passing_score, questions }
    assessment_score = Column(Float, nullable=True)
    assessment_passed = Column(Boolean, default=False, nullable=False)
    assessment_attempts = Column(Integer, default=0, nullable=False)
    assessment_answers = Column(JSON, nullable=True)
    is_completed = Column(Boolean, default=False, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    # Relationships
    learning_path = relationship("LearningPath", back_populates="modules")
    level = relationship("LearningLevel", back_populates="modules")
    lessons = relationship("LearningLesson", back_populates="module", cascade="all, delete-orphan", order_by="LearningLesson.order_index")


class LearningLesson(Base):
    __tablename__ = "learning_lessons"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    module_id = Column(Integer, ForeignKey("learning_modules.id", ondelete="CASCADE"), nullable=False, index=True)
    learning_path_id = Column(Integer, ForeignKey("learning_paths.id", ondelete="CASCADE"), nullable=False, index=True)
    
    order_index = Column(Integer, default=0, nullable=False)
    title = Column(String(255), nullable=False)
    learning_objectives = Column(JSON, nullable=True)   # list of strings
    estimated_minutes = Column(Integer, default=15, nullable=False)
    explanation = Column(Text, nullable=False)
    code_examples = Column(JSON, nullable=True)         # list of { language, filename, code }
    source_references = Column(JSON, nullable=True)     # list of { file_path, start_line, end_line, symbol_name, description }
    key_takeaways = Column(JSON, nullable=True)         # list of strings
    practical_activity = Column(Text, nullable=True)
    
    # Phase 7: Interactive coding exercises & mini-challenges
    exercise = Column(JSON, nullable=True)               # { type, title, instructions, starter_code, expected_behavior, hints, test_cases, solution, explanation }
    is_exercise_completed = Column(Boolean, default=False, nullable=False)
    mini_challenge = Column(JSON, nullable=True)         # { title, scenario, instructions, starter_code, hints, solution, explanation }
    is_challenge_completed = Column(Boolean, default=False, nullable=False)
    
    is_completed = Column(Boolean, default=False, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    # Relationships
    module = relationship("LearningModule", back_populates="lessons")
    learning_path = relationship("LearningPath", back_populates="lessons")
    quiz = relationship("LearningQuiz", back_populates="lesson", uselist=False, cascade="all, delete-orphan")


class LearningQuiz(Base):
    __tablename__ = "learning_quizzes"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    lesson_id = Column(Integer, ForeignKey("learning_lessons.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    
    questions = Column(JSON, nullable=False)            # list of { id, question, options, correct_index, explanation }
    total_questions = Column(Integer, default=0, nullable=False)
    score = Column(Float, nullable=True)                # e.g., 100.0, 75.0
    passed = Column(Boolean, default=False, nullable=False)
    user_answers = Column(JSON, nullable=True)          # { "0": 1, "1": 2 }
    attempt_count = Column(Integer, default=0, nullable=False)
    last_attempt_at = Column(DateTime, nullable=True)
    
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    lesson = relationship("LearningLesson", back_populates="quiz")


class UserPreference(Base):
    __tablename__ = "user_preferences"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    key = Column(String(100), unique=True, nullable=False, index=True)
    value = Column(JSON, nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)
