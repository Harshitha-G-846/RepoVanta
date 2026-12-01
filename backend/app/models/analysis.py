from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship
from app.database.session import Base

class AnalysisFinding(Base):
    __tablename__ = "analysis_findings"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True)
    
    tool = Column(String(50), nullable=False, index=True) # ruff, bandit
    finding_type = Column(String(50), nullable=False, index=True) # quality, security
    rule_code = Column(String(100), nullable=False, index=True)
    rule_name = Column(String(255), nullable=True) # e.g. unused-import, assert_used
    category = Column(String(100), nullable=True, index=True) # e.g. Modernization, Bug Prevention
    file_path = Column(String(512), nullable=False, index=True)
    line_number = Column(Integer, nullable=True) # start line
    end_line_number = Column(Integer, nullable=True) # end line
    column_number = Column(Integer, nullable=True)
    severity = Column(String(50), default="medium", nullable=False) # low, medium, high, error
    confidence = Column(String(50), nullable=True) # high, medium, low (Bandit)
    message = Column(Text, nullable=False)
    code_snippet = Column(Text, nullable=True) # redacted code snippet
    
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    # Relationships
    repository = relationship("Repository", back_populates="findings")
