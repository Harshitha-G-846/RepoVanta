from sqlalchemy import Column, Integer, String, Text, Float, DateTime, func
from sqlalchemy.orm import relationship
from app.database.session import Base

class Repository(Base):
    __tablename__ = "repositories"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(255), nullable=False, index=True)
    owner = Column(String(255), nullable=False, index=True)
    url = Column(String(512), nullable=False, unique=True, index=True)
    description = Column(Text, nullable=True)
    primary_language = Column(String(100), default="Python", nullable=False)
    default_branch = Column(String(100), default="main", nullable=False)
    clone_path = Column(String(512), nullable=True)
    chroma_collection = Column(String(255), nullable=True)
    
    # Status: pending, cloning, scanning, parsing, indexing, ready, failed
    status = Column(String(50), default="pending", nullable=False, index=True)
    status_message = Column(Text, nullable=True)

    # Repository Purpose Classification (Phase 8)
    repository_type = Column(String(100), default="software_project", nullable=False, index=True)
    type_confidence = Column(Float, default=1.0, nullable=False)
    type_explanation = Column(Text, nullable=True)
    custom_type = Column(String(100), nullable=True)
    
    file_count = Column(Integer, default=0, nullable=False)
    total_lines = Column(Integer, default=0, nullable=False)
    last_git_sync = Column(DateTime, nullable=True)
    
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships with CASCADE delete
    files = relationship("RepositoryFile", back_populates="repository", cascade="all, delete-orphan")
    symbols = relationship("CodeSymbol", back_populates="repository", cascade="all, delete-orphan")
    findings = relationship("AnalysisFinding", back_populates="repository", cascade="all, delete-orphan")
    commits = relationship("GitCommit", back_populates="repository", cascade="all, delete-orphan")
    conversations = relationship("Conversation", back_populates="repository", cascade="all, delete-orphan")
    learning_items = relationship("LearningProgress", back_populates="repository", cascade="all, delete-orphan")
    learning_paths = relationship("LearningPath", back_populates="repository", cascade="all, delete-orphan")
