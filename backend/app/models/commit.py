from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, func, UniqueConstraint
from sqlalchemy.orm import relationship
from app.database.session import Base

class GitCommit(Base):
    __tablename__ = "commits"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True)
    
    commit_hash = Column(String(64), nullable=False, index=True)
    short_hash = Column(String(16), nullable=True, index=True)
    author_name = Column(String(255), nullable=False, index=True)
    author_email = Column(String(255), nullable=True, index=True)
    commit_date = Column(DateTime, nullable=False, index=True)
    message = Column(Text, nullable=False)
    parent_hash = Column(String(64), nullable=True)
    
    changed_files_count = Column(Integer, default=0, nullable=False)
    insertions = Column(Integer, default=0, nullable=False)
    deletions = Column(Integer, default=0, nullable=False)
    total_lines_changed = Column(Integer, default=0, nullable=False)
    
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    __table_args__ = (
        UniqueConstraint("repository_id", "commit_hash", name="uq_repo_commit_hash"),
    )

    # Relationships
    repository = relationship("Repository", back_populates="commits")
    file_changes = relationship("CommitFileChange", back_populates="commit", cascade="all, delete-orphan")


class CommitFileChange(Base):
    __tablename__ = "commit_files"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    commit_id = Column(Integer, ForeignKey("commits.id", ondelete="CASCADE"), nullable=False, index=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True)
    
    file_path = Column(String(512), nullable=False, index=True)
    change_type = Column(String(20), default="modified", nullable=False) # added, modified, deleted, renamed
    old_path = Column(String(512), nullable=True) # for renamed files
    insertions = Column(Integer, default=0, nullable=False)
    deletions = Column(Integer, default=0, nullable=False)

    commit = relationship("GitCommit", back_populates="file_changes")
    repository = relationship("Repository")
