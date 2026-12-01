from sqlalchemy import Column, Integer, String, Text, Boolean, Float, DateTime, ForeignKey, func
from sqlalchemy.dialects.mysql import MEDIUMTEXT
from sqlalchemy.orm import relationship
from app.database.session import Base


class PythonWorkspace(Base):
    __tablename__ = "python_workspaces"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    # Nullable owner_id reserved for future multi-user authentication & ownership
    owner_id = Column(Integer, nullable=True, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    is_default = Column(Boolean, default=False, nullable=False)

    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    files = relationship(
        "PythonWorkspaceFile",
        back_populates="workspace",
        cascade="all, delete-orphan",
        order_by="PythonWorkspaceFile.file_path",
    )
    executions = relationship(
        "PythonExecution",
        back_populates="workspace",
        cascade="all, delete-orphan",
        order_by="PythonExecution.created_at.desc()",
    )


class PythonWorkspaceFile(Base):
    __tablename__ = "python_workspace_files"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    workspace_id = Column(
        Integer,
        ForeignKey("python_workspaces.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(512), nullable=False, index=True)
    content = Column(Text().with_variant(MEDIUMTEXT, "mysql"), nullable=False, default="")
    is_entry_point = Column(Boolean, default=False, nullable=False)

    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    workspace = relationship("PythonWorkspace", back_populates="files")


class PythonExecution(Base):
    __tablename__ = "python_executions"

    id = Column(String(64), primary_key=True, index=True)
    workspace_id = Column(
        Integer,
        ForeignKey("python_workspaces.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    entry_file = Column(String(512), nullable=False)
    mode = Column(String(50), default="independent", nullable=False)
    runtime_used = Column(String(100), nullable=False)
    status = Column(String(50), default="queued", nullable=False, index=True)
    exit_code = Column(Integer, nullable=True)
    execution_duration = Column(Float, nullable=True)
    timed_out = Column(Boolean, default=False, nullable=False)
    # Bounded brief summary only (never stores unbounded logs or credentials)
    error_summary = Column(String(1000), nullable=True)

    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    finished_at = Column(DateTime, nullable=True)

    workspace = relationship("PythonWorkspace", back_populates="executions")


class PythonLearningDraft(Base):
    """Stores per-lesson exercise/challenge code drafts without touching independent workspace files."""

    __tablename__ = "python_learning_drafts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    owner_id = Column(Integer, nullable=True, index=True)
    learning_path_id = Column(
        Integer,
        ForeignKey("learning_paths.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    lesson_id = Column(
        Integer,
        ForeignKey("learning_lessons.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    exercise_type = Column(String(50), default="exercise", nullable=False)  # exercise | mini_challenge
    file_name = Column(String(255), default="solution.py", nullable=False)
    code = Column(Text().with_variant(MEDIUMTEXT, "mysql"), nullable=False, default="")
    last_score = Column(Float, nullable=True)
    is_passed = Column(Boolean, default=False, nullable=False)

    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)
