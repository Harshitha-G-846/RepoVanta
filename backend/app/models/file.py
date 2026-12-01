from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship
from app.database.session import Base

class RepositoryFile(Base):
    __tablename__ = "repository_files"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True)
    
    file_path = Column(String(512), nullable=False, index=True) # relative path from repo root
    file_name = Column(String(255), nullable=False, index=True)
    file_type = Column(String(50), default="python", nullable=False)
    file_size = Column(Integer, default=0, nullable=False) # bytes
    line_count = Column(Integer, default=0, nullable=False)
    is_parsed = Column(Boolean, default=False, nullable=False)
    
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    # Relationships
    repository = relationship("Repository", back_populates="files")
    symbols = relationship("CodeSymbol", back_populates="file", cascade="all, delete-orphan")
